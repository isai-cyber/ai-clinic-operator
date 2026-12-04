import { Router } from 'express';
import { pool } from '../db/pool.js';
import { assertPatientInScope, requireTenant, scope, sendError, type AuthedRequest } from '../middleware/auth.js';
import { resolveAssignee } from '../lib/tenancy.js';

export const appointmentsRouter = Router();

appointmentsRouter.get('/', requireTenant, async (req: AuthedRequest, res) => {
  const s = scope(req, 'a');
  try {
    const result = await pool.query(
      `SELECT a.*, row_to_json(p.*) AS patient, pr.full_name AS doctor_name
       FROM appointments a
       LEFT JOIN patients p ON p.id = a.patient_id
       LEFT JOIN profiles pr ON pr.id = a.user_id
       WHERE ${s.where}
       ORDER BY a.appointment_date ASC`,
      s.params
    );
    res.json(result.rows);
  } catch (err) {
    sendError(res, err);
  }
});

appointmentsRouter.post('/', requireTenant, async (req: AuthedRequest, res) => {
  const { patient_id, appointment_date, duration_minutes, type, reason, notes, doctor_id } = req.body as {
    patient_id?: string;
    appointment_date?: string;
    duration_minutes?: number;
    type?: string;
    reason?: string;
    notes?: string;
    doctor_id?: string;
  };

  if (!patient_id || !appointment_date) {
    return res.status(400).json({ error: 'patient_id y appointment_date son requeridos' });
  }

  try {
    const patient = await assertPatientInScope(req, patient_id);
    // Por defecto la cita es del profesional que atiende al paciente.
    const ownerId = await resolveAssignee(req, doctor_id || patient.user_id);
    const result = await pool.query(
      `INSERT INTO appointments (organization_id, user_id, patient_id, appointment_date, duration_minutes, type, reason, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [req.orgId, ownerId, patient_id, appointment_date, duration_minutes || 30, type || 'presencial', reason || null, notes || null]
    );
    res.json(result.rows[0]);
  } catch (err) {
    sendError(res, err);
  }
});

appointmentsRouter.patch('/:id', requireTenant, async (req: AuthedRequest, res) => {
  const { status } = req.body as { status?: string };
  const validStatuses = ['programada', 'confirmada', 'completada', 'cancelada'];

  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({ error: `status debe ser uno de: ${validStatuses.join(', ')}` });
  }

  const s = scope(req, '', [status, req.params.id]);
  try {
    const result = await pool.query(
      `UPDATE appointments SET status = $1 WHERE id = $2 AND ${s.where} RETURNING *`,
      s.params
    );
    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    sendError(res, err);
  }
});
