import { Router } from 'express';
import { pool } from '../db/pool.js';
import {
  assertPatientInScope,
  requireFeature,
  requireRole,
  requireTenant,
  scope,
  sendError,
  type AuthedRequest,
} from '../middleware/auth.js';

/** Historias clínicas, recetas, notas y alertas. Los asistentes no acceden a información clínica. */
export const medicalRecordsRouter = Router();
export const prescriptionsRouter = Router();
export const notesRouter = Router();
export const alertsRouter = Router();

const clinicalRoles = [requireFeature('medical_records'), requireRole('owner', 'admin', 'doctor')];

// ---------------------------------------------------------------- Historias clínicas
medicalRecordsRouter.get('/', requireTenant, ...clinicalRoles, async (req: AuthedRequest, res) => {
  const s = scope(req, 'r');
  const conditions = [s.where];
  if (req.query.patient_id) {
    s.params.push(req.query.patient_id);
    conditions.push(`r.patient_id = $${s.params.length}`);
  }
  try {
    const result = await pool.query(
      `SELECT r.*, p.full_name AS patient_name, pr.full_name AS doctor_name
       FROM medical_records r
       LEFT JOIN patients p ON p.id = r.patient_id
       LEFT JOIN profiles pr ON pr.id = r.user_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY r.consultation_date DESC LIMIT 200`,
      s.params
    );
    res.json(result.rows);
  } catch (err) {
    sendError(res, err);
  }
});

medicalRecordsRouter.post('/', requireTenant, ...clinicalRoles, async (req: AuthedRequest, res) => {
  const b = req.body as Record<string, unknown>;
  if (!b.patient_id) return res.status(400).json({ error: 'patient_id es requerido' });
  try {
    await assertPatientInScope(req, b.patient_id as string);
    const result = await pool.query(
      `INSERT INTO medical_records (organization_id, user_id, patient_id, consultation_date, reason_for_visit, vital_signs,
                                    examination_notes, diagnosis, treatment)
       VALUES ($1,$2,$3,coalesce($4::timestamptz, now()),$5,$6,$7,$8,$9) RETURNING *`,
      [
        req.orgId,
        req.userId,
        b.patient_id,
        b.consultation_date || null,
        b.reason_for_visit || null,
        JSON.stringify(b.vital_signs || {}),
        b.examination_notes || null,
        b.diagnosis || null,
        b.treatment || null,
      ]
    );
    res.json(result.rows[0]);
  } catch (err) {
    sendError(res, err);
  }
});

medicalRecordsRouter.delete('/:id', requireTenant, ...clinicalRoles, async (req: AuthedRequest, res) => {
  const s = scope(req, '', [req.params.id]);
  try {
    const result = await pool.query(`DELETE FROM medical_records WHERE id = $1 AND ${s.where} RETURNING id`, s.params);
    if (!result.rows[0]) return res.status(404).json({ error: 'Registro no encontrado' });
    res.json({ success: true });
  } catch (err) {
    sendError(res, err);
  }
});

// ---------------------------------------------------------------- Recetas
prescriptionsRouter.get('/', requireTenant, ...clinicalRoles, async (req: AuthedRequest, res) => {
  const s = scope(req, 'rx');
  try {
    const result = await pool.query(
      `SELECT rx.*, p.full_name AS patient_name FROM prescriptions rx
       LEFT JOIN patients p ON p.id = rx.patient_id
       WHERE ${s.where} ORDER BY rx.issued_date DESC LIMIT 200`,
      s.params
    );
    res.json(result.rows);
  } catch (err) {
    sendError(res, err);
  }
});

prescriptionsRouter.post('/', requireTenant, ...clinicalRoles, async (req: AuthedRequest, res) => {
  const { patient_id, medications, instructions, valid_until } = req.body as {
    patient_id?: string;
    medications?: unknown[];
    instructions?: string;
    valid_until?: string;
  };
  if (!patient_id) return res.status(400).json({ error: 'patient_id es requerido' });
  const meds = (Array.isArray(medications) ? medications : []).filter(
    (m) => m && typeof m === 'object' && String((m as { name?: string }).name || '').trim()
  );
  if (meds.length === 0) return res.status(400).json({ error: 'Agrega al menos un medicamento' });
  try {
    await assertPatientInScope(req, patient_id);
    const result = await pool.query(
      `INSERT INTO prescriptions (organization_id, user_id, patient_id, medications, instructions, valid_until)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [req.orgId, req.userId, patient_id, JSON.stringify(meds), instructions || null, valid_until || null]
    );
    res.json(result.rows[0]);
  } catch (err) {
    sendError(res, err);
  }
});

// ---------------------------------------------------------------- Notas (siempre personales)
notesRouter.get('/', requireTenant, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT n.*, p.full_name AS patient_name FROM notes n
       LEFT JOIN patients p ON p.id = n.patient_id
       WHERE n.organization_id = $1 AND n.user_id = $2 ORDER BY n.created_at DESC LIMIT 100`,
      [req.orgId, req.userId]
    );
    res.json(result.rows);
  } catch (err) {
    sendError(res, err);
  }
});

notesRouter.post('/', requireTenant, async (req: AuthedRequest, res) => {
  const { title, content, category, patient_id } = req.body as {
    title?: string;
    content?: string;
    category?: string;
    patient_id?: string;
  };
  if (!content?.trim()) return res.status(400).json({ error: 'La nota está vacía' });
  try {
    if (patient_id) await assertPatientInScope(req, patient_id);
    const result = await pool.query(
      `INSERT INTO notes (organization_id, user_id, patient_id, title, content, category)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [req.orgId, req.userId, patient_id || null, title || null, content.trim(), category || 'general']
    );
    res.json(result.rows[0]);
  } catch (err) {
    sendError(res, err);
  }
});

notesRouter.delete('/:id', requireTenant, async (req: AuthedRequest, res) => {
  try {
    await pool.query('DELETE FROM notes WHERE id = $1 AND organization_id = $2 AND user_id = $3', [
      req.params.id,
      req.orgId,
      req.userId,
    ]);
    res.json({ success: true });
  } catch (err) {
    sendError(res, err);
  }
});

// ---------------------------------------------------------------- Alertas
alertsRouter.patch('/:id', requireTenant, async (req: AuthedRequest, res) => {
  const { status } = req.body as { status?: string };
  if (!status || !['pendiente', 'completada', 'vencida'].includes(status)) {
    return res.status(400).json({ error: 'status inválido' });
  }
  const s = scope(req, '', [status, req.params.id]);
  try {
    const result = await pool.query(
      `UPDATE medical_alerts SET status = $1 WHERE id = $2 AND ${s.where} RETURNING *`,
      s.params
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Alerta no encontrada' });
    res.json(result.rows[0]);
  } catch (err) {
    sendError(res, err);
  }
});
