import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const appointmentsRouter = Router();

appointmentsRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT a.*, row_to_json(p.*) AS patient
       FROM appointments a
       LEFT JOIN patients p ON p.id = a.patient_id
       WHERE a.user_id = $1
       ORDER BY a.appointment_date ASC`,
      [req.userId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

appointmentsRouter.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const { patient_id, appointment_date, duration_minutes, type, reason, notes } = req.body as {
    patient_id?: string;
    appointment_date?: string;
    duration_minutes?: number;
    type?: string;
    reason?: string;
    notes?: string;
  };

  if (!patient_id || !appointment_date) {
    return res.status(400).json({ error: 'patient_id y appointment_date son requeridos' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO appointments (user_id, patient_id, appointment_date, duration_minutes, type, reason, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [req.userId, patient_id, appointment_date, duration_minutes || 30, type || 'presencial', reason || null, notes || null]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

appointmentsRouter.patch('/:id', requireAuth, async (req: AuthedRequest, res) => {
  const { status } = req.body as { status?: string };
  const validStatuses = ['programada', 'confirmada', 'completada', 'cancelada'];

  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({ error: `status debe ser uno de: ${validStatuses.join(', ')}` });
  }

  try {
    const result = await pool.query(
      `UPDATE appointments SET status = $1 WHERE id = $2 AND user_id = $3 RETURNING *`,
      [status, req.params.id, req.userId]
    );
    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
