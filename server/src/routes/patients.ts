import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireTenant, scope, sendError, type AuthedRequest } from '../middleware/auth.js';
import { resolveAssignee } from '../lib/tenancy.js';

export const patientsRouter = Router();

const PATIENT_STATUSES = ['activo', 'seguimiento', 'emergencia', 'revision'];

function toArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).map((v) => v.trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(',').map((v) => v.trim()).filter(Boolean);
  return [];
}

patientsRouter.get('/', requireTenant, async (req: AuthedRequest, res) => {
  const { status, limit, q } = req.query as { status?: string; limit?: string; q?: string };
  const s = scope(req, 'p');
  const conditions = [s.where];
  const params = s.params;

  if (status) {
    params.push(status);
    conditions.push(`p.status = $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    conditions.push(`(p.full_name ILIKE $${params.length} OR p.email ILIKE $${params.length} OR p.phone ILIKE $${params.length})`);
  }

  let query = `SELECT p.*, pr.full_name AS doctor_name
               FROM patients p LEFT JOIN profiles pr ON pr.id = p.user_id
               WHERE ${conditions.join(' AND ')} ORDER BY p.created_at DESC`;
  if (limit) {
    params.push(Math.min(Number(limit) || 50, 500));
    query += ` LIMIT $${params.length}`;
  }

  try {
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    sendError(res, err);
  }
});

patientsRouter.post('/', requireTenant, async (req: AuthedRequest, res) => {
  const b = req.body as Record<string, unknown>;
  const fullName = (b.full_name ?? b.fullName) as string | undefined;
  const dob = (b.date_of_birth ?? b.dateOfBirth) as string | undefined;
  if (!fullName?.trim() || !dob) {
    return res.status(400).json({ error: 'Nombre y fecha de nacimiento son requeridos' });
  }
  try {
    const ownerId = await resolveAssignee(req, b.doctor_id as string | undefined);
    const result = await pool.query(
      `INSERT INTO patients (organization_id, user_id, full_name, date_of_birth, gender, blood_type, email, phone, address,
                             emergency_contact_name, emergency_contact_phone, allergies, chronic_conditions, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [
        req.orgId,
        ownerId,
        fullName.trim(),
        dob,
        b.gender || null,
        (b.blood_type ?? b.bloodType) || null,
        b.email || null,
        b.phone || null,
        b.address || null,
        (b.emergency_contact_name ?? b.emergencyContactName) || null,
        (b.emergency_contact_phone ?? b.emergencyContactPhone) || null,
        toArray(b.allergies),
        toArray(b.chronic_conditions ?? b.chronicConditions),
        PATIENT_STATUSES.includes(b.status as string) ? b.status : 'activo',
      ]
    );
    res.json(result.rows[0]);
  } catch (err) {
    sendError(res, err);
  }
});

patientsRouter.patch('/:id', requireTenant, async (req: AuthedRequest, res) => {
  const b = req.body as Record<string, unknown>;
  const fields: Record<string, unknown> = {};
  for (const key of ['full_name', 'date_of_birth', 'gender', 'blood_type', 'email', 'phone', 'address',
    'emergency_contact_name', 'emergency_contact_phone']) {
    if (key in b) fields[key] = b[key] || null;
  }
  if ('allergies' in b) fields.allergies = toArray(b.allergies);
  if ('chronic_conditions' in b) fields.chronic_conditions = toArray(b.chronic_conditions);
  if ('status' in b) {
    if (!PATIENT_STATUSES.includes(b.status as string)) return res.status(400).json({ error: 'status inválido' });
    fields.status = b.status;
  }
  const keys = Object.keys(fields);
  if (keys.length === 0) return res.status(400).json({ error: 'Nada que actualizar' });

  const params: unknown[] = keys.map((k) => fields[k]);
  params.push(req.params.id);
  const idParam = params.length;
  const s = scope(req, '', params);
  try {
    const result = await pool.query(
      `UPDATE patients SET ${keys.map((k, i) => `${k} = $${i + 1}`).join(', ')}
       WHERE id = $${idParam} AND ${s.where} RETURNING *`,
      s.params
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Paciente no encontrado' });
    res.json(result.rows[0]);
  } catch (err) {
    sendError(res, err);
  }
});

patientsRouter.delete('/:id', requireTenant, async (req: AuthedRequest, res) => {
  if (req.role === 'assistant') return res.status(403).json({ error: 'No tienes permisos para esta acción' });
  const s = scope(req, '', [req.params.id]);
  try {
    const result = await pool.query(`DELETE FROM patients WHERE id = $1 AND ${s.where} RETURNING id`, s.params);
    if (!result.rows[0]) return res.status(404).json({ error: 'Paciente no encontrado' });
    res.json({ success: true });
  } catch (err) {
    sendError(res, err);
  }
});
