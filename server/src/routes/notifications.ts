import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const notificationsRouter = Router();

async function syncNotifications(userId: string) {
  const [appointments, alerts] = await Promise.all([
    pool.query(
      `SELECT a.id, a.appointment_date, p.full_name AS patient_name
       FROM appointments a
       LEFT JOIN patients p ON p.id = a.patient_id
       WHERE a.user_id = $1
         AND a.status IN ('programada', 'confirmada')
         AND a.appointment_date >= now()
         AND a.appointment_date < now() + interval '48 hours'`,
      [userId]
    ),
    pool.query(
      `SELECT ma.id, ma.title, ma.description, p.full_name AS patient_name
       FROM medical_alerts ma
       LEFT JOIN patients p ON p.id = ma.patient_id
       WHERE ma.user_id = $1 AND ma.status = 'pendiente'`,
      [userId]
    ),
  ]);

  for (const a of appointments.rows) {
    await pool.query(
      `INSERT INTO notifications (user_id, type, title, message, dedupe_key)
       VALUES ($1, 'appointment', 'Cita próxima', $2, $3)
       ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
      [
        userId,
        `${a.patient_name || 'Paciente'} — ${new Date(a.appointment_date).toLocaleString('es-ES', {
          weekday: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })}`,
        `appointment-${a.id}`,
      ]
    );
  }

  for (const a of alerts.rows) {
    await pool.query(
      `INSERT INTO notifications (user_id, type, title, message, dedupe_key)
       VALUES ($1, 'alert', $2, $3, $4)
       ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
      [userId, a.title, a.patient_name ? `${a.patient_name} — ${a.description || ''}`.trim() : a.description || '', `alert-${a.id}`]
    );
  }
}

notificationsRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await syncNotifications(req.userId!);
    const result = await pool.query(
      `SELECT id, type, title, message, read_at, created_at
       FROM notifications WHERE user_id = $1
       ORDER BY created_at DESC LIMIT 30`,
      [req.userId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

notificationsRouter.patch('/:id/read', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await pool.query('UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2', [
      req.params.id,
      req.userId,
    ]);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

notificationsRouter.patch('/read-all', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await pool.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [
      req.userId,
    ]);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
