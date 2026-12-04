import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireTenant, requireFeature, scope, type AuthedRequest } from '../middleware/auth.js';
import { getOrgSubscription } from '../lib/tenancy.js';

export const analyticsRouter = Router();

analyticsRouter.get('/patients-appointments', requireTenant, requireFeature('analytics'), async (req: AuthedRequest, res) => {
  const s = scope(req);
  try {
    const [patientsByMonth, appointmentsByMonth, statusDistribution] = await Promise.all([
      pool.query(
        `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*) AS count
         FROM patients WHERE ${s.where}
         GROUP BY 1 ORDER BY 1`,
        s.params
      ),
      pool.query(
        `SELECT to_char(date_trunc('month', appointment_date), 'YYYY-MM') AS month, status, count(*) AS count
         FROM appointments WHERE ${s.where}
         GROUP BY 1, 2 ORDER BY 1`,
        s.params
      ),
      pool.query(
        `SELECT status, count(*) AS count FROM appointments WHERE ${s.where} GROUP BY status`,
        s.params
      ),
    ]);

    res.json({
      patientsByMonth: patientsByMonth.rows.map((r) => ({ month: r.month, count: Number(r.count) })),
      appointmentsByMonth: appointmentsByMonth.rows.map((r) => ({
        month: r.month,
        status: r.status,
        count: Number(r.count),
      })),
      statusDistribution: statusDistribution.rows.map((r) => ({ status: r.status, count: Number(r.count) })),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

analyticsRouter.get('/subscription', requireTenant, requireFeature('analytics'), async (req: AuthedRequest, res) => {
  try {
    res.json(await getOrgSubscription(req.orgId!));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

analyticsRouter.get('/demographics', requireTenant, requireFeature('analytics'), async (req: AuthedRequest, res) => {
  const s = scope(req);
  try {
    const [ageBuckets, byGender, byBloodType, topConditions] = await Promise.all([
      pool.query(
        `SELECT
           CASE
             WHEN age(date_of_birth) < interval '18 years' THEN '0-17'
             WHEN age(date_of_birth) < interval '30 years' THEN '18-29'
             WHEN age(date_of_birth) < interval '45 years' THEN '30-44'
             WHEN age(date_of_birth) < interval '60 years' THEN '45-59'
             ELSE '60+'
           END AS bucket,
           count(*) AS count
         FROM patients WHERE ${s.where}
         GROUP BY 1`,
        s.params
      ),
      pool.query(
        `SELECT coalesce(gender, 'No especificado') AS gender, count(*) AS count
         FROM patients WHERE ${s.where} GROUP BY 1`,
        s.params
      ),
      pool.query(
        `SELECT coalesce(blood_type, 'No especificado') AS blood_type, count(*) AS count
         FROM patients WHERE ${s.where} GROUP BY 1`,
        s.params
      ),
      pool.query(
        `SELECT c AS condition, count(*) AS count
         FROM patients, unnest(chronic_conditions) AS c
         WHERE ${s.where}
         GROUP BY 1 ORDER BY count(*) DESC LIMIT 10`,
        s.params
      ),
    ]);

    const bucketOrder = ['0-17', '18-29', '30-44', '45-59', '60+'];

    res.json({
      ageBuckets: bucketOrder
        .map((bucket) => {
          const row = ageBuckets.rows.find((r) => r.bucket === bucket);
          return { bucket, count: row ? Number(row.count) : 0 };
        })
        .filter((b) => b.count > 0),
      byGender: byGender.rows.map((r) => ({ gender: r.gender, count: Number(r.count) })),
      byBloodType: byBloodType.rows.map((r) => ({ bloodType: r.blood_type, count: Number(r.count) })),
      topConditions: topConditions.rows.map((r) => ({ condition: r.condition, count: Number(r.count) })),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
