import { Router } from 'express';
import { pool } from '../../db/pool.js';
import { PLAN_PRICES } from '../../lib/tenancy.js';
import type { AdminModule } from '../types.js';

const router = Router();

/** Precio mensual equivalente por plan (USD) para estimar el MRR. */
const MRR_BY_PLAN: Record<string, number> = { monthly: PLAN_PRICES.monthly, yearly: PLAN_PRICES.yearly / 12 };

router.get('/', async (_req, res) => {
  try {
    const [totals, plans, signups, topClinics, recent, roles] = await Promise.all([
      pool.query(`SELECT
          (SELECT count(*) FROM organizations)::int AS organizations,
          (SELECT count(*) FROM organizations WHERE status = 'suspended')::int AS suspended,
          (SELECT count(*) FROM users)::int AS users,
          (SELECT count(*) FROM users WHERE last_login_at > now() - interval '30 days')::int AS active_users_30d,
          (SELECT count(*) FROM users WHERE created_at > now() - interval '30 days')::int AS new_users_30d,
          (SELECT count(*) FROM patients)::int AS patients,
          (SELECT count(*) FROM appointments)::int AS appointments,
          (SELECT count(*) FROM appointments WHERE appointment_date >= date_trunc('month', now()))::int AS appointments_month,
          (SELECT count(*) FROM agent_messages WHERE created_at > now() - interval '30 days')::int AS ai_messages_30d`),
      pool.query(`SELECT coalesce(s.plan, 'free') AS plan,
                         CASE WHEN s.status = 'active' AND (s.current_period_end IS NULL OR s.current_period_end > now()) THEN 'active' ELSE coalesce(s.status, 'inactive') END AS status,
                         count(*)::int AS count
                  FROM organizations o LEFT JOIN subscriptions s ON s.organization_id = o.id
                  GROUP BY 1, 2`),
      pool.query(`SELECT to_char(m, 'YYYY-MM') AS month,
                         (SELECT count(*) FROM users u WHERE date_trunc('month', u.created_at) = m)::int AS users,
                         (SELECT count(*) FROM organizations o WHERE date_trunc('month', o.created_at) = m)::int AS organizations
                  FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m
                  ORDER BY m`),
      pool.query(`SELECT o.id, o.name, o.status, coalesce(s.plan, 'free') AS plan,
                         (SELECT count(*) FROM memberships m WHERE m.organization_id = o.id)::int AS members,
                         (SELECT count(*) FROM patients p WHERE p.organization_id = o.id)::int AS patients,
                         (SELECT count(*) FROM appointments a WHERE a.organization_id = o.id AND a.created_at > now() - interval '30 days')::int AS appointments_30d
                  FROM organizations o LEFT JOIN subscriptions s ON s.organization_id = o.id
                  ORDER BY appointments_30d DESC, patients DESC LIMIT 5`),
      pool.query(`SELECT u.id, u.email, p.full_name, u.created_at,
                         (SELECT o.name FROM memberships m JOIN organizations o ON o.id = m.organization_id
                          WHERE m.user_id = u.id ORDER BY m.created_at LIMIT 1) AS organization
                  FROM users u LEFT JOIN profiles p ON p.id = u.id ORDER BY u.created_at DESC LIMIT 6`),
      pool.query(`SELECT role, count(*)::int AS count FROM memberships GROUP BY role`),
    ]);

    const mrr = plans.rows
      .filter((r) => r.status === 'active')
      .reduce((sum, r) => sum + (MRR_BY_PLAN[r.plan] || 0) * r.count, 0);

    res.json({
      totals: totals.rows[0],
      mrr: Math.round(mrr * 100) / 100,
      plans: plans.rows,
      signups: signups.rows,
      topClinics: topClinics.rows,
      recentUsers: recent.rows,
      roles: roles.rows,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export const overviewModule: AdminModule = {
  id: 'overview',
  name: 'Dashboard global',
  description: 'KPIs de toda la plataforma',
  icon: 'LayoutDashboard',
  router,
};
