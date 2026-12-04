import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireTenant, scope, sendError, type AuthedRequest } from '../middleware/auth.js';

export const dashboardRouter = Router();

const TODAY = `date_trunc('day', now())`;
const TOMORROW = `date_trunc('day', now()) + interval '1 day'`;

dashboardRouter.get('/', requireTenant, async (req: AuthedRequest, res) => {
  // Cada consulta recibe su propio arreglo de parámetros con el filtro de clínica/profesional.
  const p = () => scope(req, 'p');
  const a = () => scope(req, 'a');
  const al = () => scope(req, 'al');

  try {
    const sp = p(), sa1 = a(), sf = p(), sa2 = a(), sr = p(), sal = al(), ssched = a(), sstat = a(), sweek = a();
    const [patientCount, todayAppointments, followUps, completedToday, recentPatients, alerts, schedule, status, week] =
      await Promise.all([
        pool.query(`SELECT count(*) FROM patients p WHERE ${sp.where}`, sp.params),
        pool.query(
          `SELECT count(*) FROM appointments a WHERE ${sa1.where} AND a.appointment_date >= ${TODAY} AND a.appointment_date < ${TOMORROW}`,
          sa1.params
        ),
        pool.query(`SELECT count(*) FROM patients p WHERE ${sf.where} AND p.status = 'seguimiento'`, sf.params),
        pool.query(
          `SELECT count(*) FROM appointments a WHERE ${sa2.where} AND a.status = 'completada' AND a.appointment_date >= ${TODAY} AND a.appointment_date < ${TOMORROW}`,
          sa2.params
        ),
        pool.query(
          `SELECT p.*, pr.full_name AS doctor_name FROM patients p LEFT JOIN profiles pr ON pr.id = p.user_id
           WHERE ${sr.where} ORDER BY p.created_at DESC LIMIT 4`,
          sr.params
        ),
        pool.query(
          `SELECT al.*, pa.full_name AS patient_name FROM medical_alerts al LEFT JOIN patients pa ON pa.id = al.patient_id
           WHERE ${sal.where} AND al.status = 'pendiente'
           ORDER BY CASE al.priority WHEN 'urgente' THEN 0 WHEN 'alta' THEN 1 WHEN 'media' THEN 2 ELSE 3 END LIMIT 3`,
          sal.params
        ),
        pool.query(
          `SELECT a.id, a.appointment_date, a.duration_minutes, a.type, a.status, a.reason,
                  pa.full_name AS patient_name, pr.full_name AS doctor_name
           FROM appointments a
           LEFT JOIN patients pa ON pa.id = a.patient_id
           LEFT JOIN profiles pr ON pr.id = a.user_id
           WHERE ${ssched.where} AND a.appointment_date >= ${TODAY} AND a.appointment_date < ${TOMORROW}
           ORDER BY a.appointment_date ASC LIMIT 8`,
          ssched.params
        ),
        pool.query(`SELECT a.status, count(*)::int AS count FROM appointments a WHERE ${sstat.where} GROUP BY a.status`, sstat.params),
        pool.query(
          `SELECT to_char(d, 'YYYY-MM-DD') AS day, coalesce(c.count, 0)::int AS count
           FROM generate_series(${TODAY} - interval '6 days', ${TODAY}, interval '1 day') d
           LEFT JOIN (
             SELECT date_trunc('day', a.appointment_date) AS day, count(*) AS count
             FROM appointments a WHERE ${sweek.where} GROUP BY 1
           ) c ON c.day = d
           ORDER BY d`,
          sweek.params
        ),
      ]);

    res.json({
      patientCount: Number(patientCount.rows[0].count),
      todayAppointments: Number(todayAppointments.rows[0].count),
      followUps: Number(followUps.rows[0].count),
      completedToday: Number(completedToday.rows[0].count),
      recentPatients: recentPatients.rows,
      alerts: alerts.rows,
      todaySchedule: schedule.rows,
      statusDistribution: status.rows,
      weeklyAppointments: week.rows,
    });
  } catch (err) {
    sendError(res, err);
  }
});
