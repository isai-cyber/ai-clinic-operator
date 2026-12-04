import { Router } from 'express';
import { pool } from '../../db/pool.js';
import type { AuthedRequest } from '../../middleware/auth.js';
import { CLINIC_MODULES, resolveFeatures } from '../../lib/modules.js';
import { PLAN_SEATS } from '../../lib/tenancy.js';
import { audit } from '../audit.js';
import type { AdminModule } from '../types.js';

const router = Router();

/** Listado de clínicas con uso y plan. Sólo métricas agregadas: nunca datos de pacientes. */
router.get('/', async (req, res) => {
  const { q, status, plan } = req.query as { q?: string; status?: string; plan?: string };
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (q) {
    params.push(`%${q}%`);
    conditions.push(`(o.name ILIKE $${params.length} OR ou.email ILIKE $${params.length})`);
  }
  if (status) {
    params.push(status);
    conditions.push(`o.status = $${params.length}`);
  }
  if (plan) {
    params.push(plan);
    conditions.push(`coalesce(s.plan, 'free') = $${params.length}`);
  }
  try {
    const result = await pool.query(
      `SELECT o.id, o.name, o.status, o.features, o.created_at, ou.email AS owner_email, op.full_name AS owner_name,
              coalesce(s.plan, 'free') AS plan, coalesce(s.status, 'inactive') AS subscription_status, s.current_period_end,
              (SELECT count(*) FROM memberships m WHERE m.organization_id = o.id)::int AS members,
              (SELECT count(*) FROM patients p WHERE p.organization_id = o.id)::int AS patients,
              (SELECT count(*) FROM appointments a WHERE a.organization_id = o.id)::int AS appointments
       FROM organizations o
       JOIN users ou ON ou.id = o.owner_id
       LEFT JOIN profiles op ON op.id = o.owner_id
       LEFT JOIN subscriptions s ON s.organization_id = o.id
       ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
       ORDER BY o.created_at DESC LIMIT 500`,
      params
    );
    res.json({
      modules: CLINIC_MODULES,
      organizations: result.rows.map((o) => ({ ...o, features: resolveFeatures(o.features) })),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const [org, members, usage] = await Promise.all([
      pool.query(
        `SELECT o.*, coalesce(s.plan, 'free') AS plan, coalesce(s.status, 'inactive') AS subscription_status,
                s.current_period_start, s.current_period_end
         FROM organizations o LEFT JOIN subscriptions s ON s.organization_id = o.id WHERE o.id = $1`,
        [req.params.id]
      ),
      pool.query(
        `SELECT u.id, u.email, u.last_login_at, u.disabled_at, p.full_name, p.specialty, m.role, m.created_at AS joined_at,
                (SELECT count(*) FROM patients pa WHERE pa.organization_id = m.organization_id AND pa.user_id = u.id)::int AS patients
         FROM memberships m JOIN users u ON u.id = m.user_id LEFT JOIN profiles p ON p.id = u.id
         WHERE m.organization_id = $1 ORDER BY m.created_at`,
        [req.params.id]
      ),
      pool.query(
        `SELECT to_char(m, 'YYYY-MM') AS month,
                (SELECT count(*) FROM appointments a WHERE a.organization_id = $1 AND date_trunc('month', a.appointment_date) = m)::int AS appointments,
                (SELECT count(*) FROM patients p WHERE p.organization_id = $1 AND date_trunc('month', p.created_at) = m)::int AS patients
         FROM generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m
         ORDER BY m`,
        [req.params.id]
      ),
    ]);
    if (!org.rows[0]) return res.status(404).json({ error: 'Clínica no encontrada' });
    res.json({
      organization: { ...org.rows[0], features: resolveFeatures(org.rows[0].features) },
      members: members.rows,
      usage: usage.rows,
      modules: CLINIC_MODULES,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Cambiar estado (activa/suspendida), nombre o módulos habilitados de una clínica. */
router.patch('/:id', async (req: AuthedRequest, res) => {
  const { status, name, features } = req.body as { status?: string; name?: string; features?: Record<string, boolean> };
  try {
    const current = await pool.query('SELECT * FROM organizations WHERE id = $1', [req.params.id]);
    if (!current.rows[0]) return res.status(404).json({ error: 'Clínica no encontrada' });

    const sets: string[] = [];
    const params: unknown[] = [];
    if (status) {
      if (!['active', 'suspended'].includes(status)) return res.status(400).json({ error: 'status inválido' });
      params.push(status);
      sets.push(`status = $${params.length}`);
    }
    if (name?.trim()) {
      params.push(name.trim());
      sets.push(`name = $${params.length}`);
    }
    if (features && typeof features === 'object') {
      const clean: Record<string, boolean> = { ...(current.rows[0].features || {}) };
      for (const m of CLINIC_MODULES) {
        if (!m.core && typeof features[m.id] === 'boolean') clean[m.id] = features[m.id];
      }
      params.push(JSON.stringify(clean));
      sets.push(`features = $${params.length}`);
    }
    if (!sets.length) return res.status(400).json({ error: 'Nada que actualizar' });
    params.push(req.params.id);
    const result = await pool.query(
      `UPDATE organizations SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length} RETURNING *`,
      params
    );
    await audit(req.userId!, 'organization.update', 'organization', req.params.id, { status, name, features });
    res.json({ ...result.rows[0], features: resolveFeatures(result.rows[0].features) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Asignar o extender un plan manualmente (cortesía, pago fuera de Stripe, pruebas). */
router.post('/:id/subscription', async (req: AuthedRequest, res) => {
  const { plan, days } = req.body as { plan?: string; days?: number };
  if (!plan || !['free', 'monthly', 'yearly'].includes(plan)) {
    return res.status(400).json({ error: 'plan debe ser free, monthly o yearly' });
  }
  const duration = Math.max(1, Math.min(Number(days) || (plan === 'yearly' ? 365 : 30), 3650));
  try {
    const org = await pool.query('SELECT owner_id FROM organizations WHERE id = $1', [req.params.id]);
    if (!org.rows[0]) return res.status(404).json({ error: 'Clínica no encontrada' });
    const status = plan === 'free' ? 'inactive' : 'active';
    const result = await pool.query(
      `INSERT INTO subscriptions (user_id, organization_id, plan, status, seats, current_period_start, current_period_end, updated_at)
       VALUES ($1, $2, $3, $4, $5, now(), CASE WHEN $3 = 'free' THEN NULL ELSE now() + make_interval(days => $6) END, now())
       ON CONFLICT (organization_id) DO UPDATE SET
         plan = EXCLUDED.plan, status = EXCLUDED.status, seats = EXCLUDED.seats,
         current_period_start = EXCLUDED.current_period_start,
         current_period_end = CASE
           WHEN EXCLUDED.plan = 'free' THEN NULL
           WHEN subscriptions.plan = EXCLUDED.plan AND subscriptions.current_period_end > now()
             THEN subscriptions.current_period_end + make_interval(days => $6)
           ELSE EXCLUDED.current_period_end END,
         updated_at = now()
       RETURNING plan, status, current_period_end, seats`,
      [org.rows[0].owner_id, req.params.id, plan, status, PLAN_SEATS[plan], duration]
    );
    await audit(req.userId!, 'subscription.grant', 'organization', req.params.id, { plan, days: duration });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export const organizationsModule: AdminModule = {
  id: 'organizations',
  name: 'Clínicas',
  description: 'Tenants, planes, estado y módulos',
  icon: 'Building2',
  router,
};
