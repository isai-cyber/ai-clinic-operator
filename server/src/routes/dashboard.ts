import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const dashboardRouter = Router();

dashboardRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.userId;
  const today = new Date().toISOString().split('T')[0];
  const todayStart = `${today}T00:00:00`;
  const todayEnd = `${today}T23:59:59`;

  try {
    const [patientCount, todayAppointments, followUps, completedToday, recentPatients, alerts] =
      await Promise.all([
        pool.query('SELECT count(*) FROM patients WHERE user_id = $1', [userId]),
        pool.query(
          'SELECT count(*) FROM appointments WHERE user_id = $1 AND appointment_date >= $2 AND appointment_date < $3',
          [userId, todayStart, todayEnd]
        ),
        pool.query("SELECT count(*) FROM patients WHERE user_id = $1 AND status = 'seguimiento'", [userId]),
        pool.query(
          "SELECT count(*) FROM appointments WHERE user_id = $1 AND status = 'completada' AND appointment_date >= $2 AND appointment_date < $3",
          [userId, todayStart, todayEnd]
        ),
        pool.query('SELECT * FROM patients WHERE user_id = $1 ORDER BY created_at DESC LIMIT 4', [userId]),
        pool.query(
          "SELECT * FROM medical_alerts WHERE user_id = $1 AND status = 'pendiente' ORDER BY priority LIMIT 3",
          [userId]
        ),
      ]);

    res.json({
      patientCount: Number(patientCount.rows[0].count),
      todayAppointments: Number(todayAppointments.rows[0].count),
      followUps: Number(followUps.rows[0].count),
      completedToday: Number(completedToday.rows[0].count),
      recentPatients: recentPatients.rows,
      alerts: alerts.rows,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
