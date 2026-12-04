import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireTenant, type AuthedRequest } from '../middleware/auth.js';

export const notificationsRouter = Router();

async function syncNotifications(userId: string, orgId: string, role: string) {
  // Un asistente recibe avisos de toda la agenda de la clínica; los demás sólo de lo suyo.
  const ownerFilter = role === 'assistant' ? 'AND $1::uuid IS NOT NULL' : 'AND a.user_id = $1';
  const alertOwnerFilter = role === 'assistant' ? 'AND $1::uuid IS NOT NULL' : 'AND ma.user_id = $1';
  const [appointments, alerts] = await Promise.all([
    pool.query(
      `SELECT a.id, a.appointment_date, p.full_name AS patient_name
       FROM appointments a
       LEFT JOIN patients p ON p.id = a.patient_id
       WHERE a.organization_id = $2 ${ownerFilter}
         AND a.status IN ('programada', 'confirmada')
         AND a.appointment_date >= now()
         AND a.appointment_date < now() + interval '48 hours'`,
      [userId, orgId]
    ),
    pool.query(
      `SELECT ma.id, ma.title, ma.description, p.full_name AS patient_name
       FROM medical_alerts ma
       LEFT JOIN patients p ON p.id = ma.patient_id
       WHERE ma.organization_id = $2 ${alertOwnerFilter} AND ma.status = 'pendiente'`,
      [userId, orgId]
    ),
  ]);

  for (const a of appointments.rows) {
    await pool.query(
      `INSERT INTO notifications (user_id, organization_id, type, title, message, dedupe_key)
       VALUES ($1, $4, 'appointment', 'Cita próxima', $2, $3)
       ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
      [
        userId,
        `${a.patient_name || 'Paciente'} — ${new Date(a.appointment_date).toLocaleString('es-ES', {
          weekday: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })}`,
        `appointment-${a.id}`,
        orgId,
      ]
    );
  }

  for (const a of alerts.rows) {
    await pool.query(
      `INSERT INTO notifications (user_id, organization_id, type, title, message, dedupe_key)
       VALUES ($1, $5, 'alert', $2, $3, $4)
       ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
      [userId, a.title, a.patient_name ? `${a.patient_name} — ${a.description || ''}`.trim() : a.description || '', `alert-${a.id}`, orgId]
    );
  }
}

notificationsRouter.get('/', requireTenant, async (req: AuthedRequest, res) => {
  try {
    await syncNotifications(req.userId!, req.orgId!, req.role!);
    const result = await pool.query(
      `SELECT id, type, title, message, read_at, created_at
       FROM notifications WHERE user_id = $1 AND (organization_id = $2 OR organization_id IS NULL)
       ORDER BY created_at DESC LIMIT 30`,
      [req.userId, req.orgId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

notificationsRouter.patch('/:id/read', requireTenant, async (req: AuthedRequest, res) => {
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

notificationsRouter.patch('/read-all', requireTenant, async (req: AuthedRequest, res) => {
  try {
    await pool.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND organization_id = $2 AND read_at IS NULL',
      [req.userId, req.orgId]);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
