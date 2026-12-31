import { Router } from 'express';
import { pool } from '../../db/pool.js';
import { PLAN_PRICES } from '../../lib/tenancy.js';
import type { AdminModule } from '../types.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const [subs, expiring] = await Promise.all([
      pool.query(
        `SELECT s.plan, s.status, s.current_period_start, s.current_period_end, s.updated_at, s.seats,
                o.id AS organization_id, o.name AS organization, u.email AS payer
         FROM subscriptions s
         JOIN organizations o ON o.id = s.organization_id
         LEFT JOIN users u ON u.id = s.user_id
         ORDER BY s.updated_at DESC LIMIT 500`
      ),
      pool.query(
        `SELECT o.id AS organization_id, o.name AS organization, s.plan, s.current_period_end
         FROM subscriptions s JOIN organizations o ON o.id = s.organization_id
         WHERE s.status = 'active' AND s.current_period_end BETWEEN now() AND now() + interval '14 days'
         ORDER BY s.current_period_end`
      ),
    ]);
    const active = subs.rows.filter(
      (s) => s.status === 'active' && (!s.current_period_end || new Date(s.current_period_end) > new Date())
    );
    const byPlan = ['monthly', 'yearly'].map((plan) => ({
      plan,
      active: active.filter((s) => s.plan === plan).length,
    }));
    res.json({
      mrr: Math.round((byPlan[0].active * PLAN_PRICES.monthly + byPlan[1].active * (PLAN_PRICES.yearly / 12)) * 100) / 100,
      arr: Math.round((byPlan[0].active * PLAN_PRICES.monthly * 12 + byPlan[1].active * PLAN_PRICES.yearly) * 100) / 100,
      byPlan,
      expiringSoon: expiring.rows,
      subscriptions: subs.rows,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export const revenueModule: AdminModule = {
  id: 'revenue',
  name: 'Suscripciones',
  description: 'MRR, renovaciones y vencimientos',
  icon: 'CreditCard',
  router,
};
