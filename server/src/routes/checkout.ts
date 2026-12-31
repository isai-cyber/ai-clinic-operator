import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { pool } from '../db/pool.js';
import { PLAN_PRICES, PLAN_SEATS } from '../lib/tenancy.js';
import { requireTenant, requireRole, type AuthedRequest } from '../middleware/auth.js';
import {
  cleanAffiliate,
  createCheckout,
  eventMembershipId,
  findMembership,
  getMembership,
  isEnding,
  isPaid,
  membershipInterval,
  membershipRef,
  periodEnd,
  stopRenewal,
  verifyWebhook,
  type WhopEvent,
  type WhopMembership,
} from '../lib/whop.js';

export const checkoutRouter = Router();

const GOAFFPRO_SHOP = 'uxwauiqdyl';
type Plan = 'monthly' | 'yearly';
const isPlan = (p: unknown): p is Plan => p === 'monthly' || p === 'yearly';

/** ref = "<orgId>:<userId>:<uuid de la compra>". Viaja en los metadatos de Whop. */
function parseRef(ref: string | null): { orgId: string; userId: string } | null {
  const [orgId, userId] = (ref || '').split(':');
  return orgId && userId ? { orgId, userId } : null;
}

/** Guarda en la clínica el estado de su suscripción de Whop (columnas stripe_* reutilizadas). */
async function syncSubscription(m: WhopMembership): Promise<{ orgId: string; plan: Plan; periodEnd: Date; isNew: boolean } | null> {
  const ref = parseRef(membershipRef(m));
  const interval = membershipInterval(m);
  if (!ref || !interval) return null;
  if (!isPaid(m) && !['past_due', 'canceled', 'expired'].includes(m.status)) return null;
  const plan: Plan = interval === 'year' ? 'yearly' : 'monthly';

  const prev = await pool.query('SELECT stripe_subscription_id FROM subscriptions WHERE organization_id = $1', [ref.orgId]);
  const prevId: string | undefined = prev.rows[0]?.stripe_subscription_id || undefined;
  // Una suscripción anterior (terminada o que ya no se renueva) no debe pisar a la vigente.
  if (prevId && prevId !== m.id && (!isPaid(m) || isEnding(m))) return null;

  const end = periodEnd(m, interval);
  await pool.query(
    `INSERT INTO subscriptions (user_id, organization_id, plan, status, stripe_customer_id, stripe_subscription_id, stripe_price_id, current_period_start, current_period_end, seats, cancel_at_period_end, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now(), $8, $9, $10, now())
     ON CONFLICT (organization_id) DO UPDATE SET
       user_id = EXCLUDED.user_id,
       plan = EXCLUDED.plan,
       status = EXCLUDED.status,
       seats = EXCLUDED.seats,
       stripe_customer_id = EXCLUDED.stripe_customer_id,
       stripe_subscription_id = EXCLUDED.stripe_subscription_id,
       stripe_price_id = EXCLUDED.stripe_price_id,
       current_period_start = CASE WHEN subscriptions.stripe_subscription_id = EXCLUDED.stripe_subscription_id
                                   THEN subscriptions.current_period_start ELSE now() END,
       current_period_end = EXCLUDED.current_period_end,
       cancel_at_period_end = EXCLUDED.cancel_at_period_end,
       updated_at = now()`,
    [
      ref.userId,
      ref.orgId,
      plan,
      // past_due: Whop reintenta el cobro; conserva el acceso durante los días de gracia.
      isPaid(m) || m.status === 'past_due' ? 'active' : 'canceled',
      m.user_id || '',
      m.id,
      m.variant_id,
      end.toISOString(),
      PLAN_SEATS[plan],
      isEnding(m),
    ]
  );
  // Cambio de plan: la anterior deja de renovarse para no cobrar dos veces.
  if (prevId?.startsWith('mem_') && prevId !== m.id) {
    await stopRenewal(prevId).catch((e) => console.error(`No se pudo detener la suscripción anterior ${prevId}:`, e));
  }
  return { orgId: ref.orgId, plan, periodEnd: end, isNew: prevId !== m.id };
}

checkoutRouter.post('/create-session', requireTenant, requireRole('owner', 'admin'), async (req: AuthedRequest, res) => {
  const { plan } = req.body as { plan?: string };
  if (!isPlan(plan)) return res.status(400).json({ error: 'Invalid plan. Must be monthly or yearly.' });

  try {
    const origin = (process.env.APP_URL || process.env.CORS_ORIGIN || 'http://localhost:5173').replace(/\/$/, '');
    const purchase = randomUUID();
    const affiliate = cleanAffiliate(/(?:^|;\s*)whop_aff=([^;]+)/.exec(req.headers.cookie || '')?.[1]);
    const checkout = await createCheckout({
      interval: plan === 'yearly' ? 'year' : 'month',
      ref: `${req.orgId}:${req.userId}:${purchase}`,
      redirectUrl: `${origin}/?whop=${purchase}&plan=${plan}`,
      affiliate,
    });
    res.json({ url: checkout.url, sessionId: purchase });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Al volver de Whop (redirect_url trae ?whop=<uuid de la compra>). */
checkoutRouter.post('/verify-session', requireTenant, requireRole('owner', 'admin'), async (req: AuthedRequest, res) => {
  const { sessionId } = req.body as { sessionId?: string };
  if (!sessionId) return res.status(400).json({ error: 'Missing sessionId' });

  try {
    const m = await findMembership((ref) => ref.startsWith(`${req.orgId}:`) && ref.endsWith(`:${sessionId}`));
    if (!m || !isPaid(m)) throw new Error('El pago aún no se completa en Whop. Si ya pagaste, tu plan se activará en unos minutos.');

    // Si el webhook llegó antes, la sincronización repite el mismo resultado.
    const synced = await syncSubscription(m);
    if (!synced) throw new Error('No se pudo activar la suscripción');
    const amount = PLAN_PRICES[synced.plan];

    if (synced.isNew) {
      try {
        const goaffproToken = process.env.GOAFFPRO_ACCESS_TOKEN;
        if (goaffproToken) {
          const userResult = await pool.query(
            `SELECT u.email, p.full_name FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = $1`,
            [req.userId]
          );
          const { email, full_name } = userResult.rows[0] || {};
          await fetch(`https://api.goaffpro.com/v1/shop/${GOAFFPRO_SHOP}/conversions`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${goaffproToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ order_id: m.id, total: amount, email: email || '', customer_name: full_name || '' }),
          });
        }
      } catch (e) {
        console.error('GoAffPro conversion error:', e);
      }
    }

    res.json({
      success: true,
      plan: synced.plan,
      status: 'active',
      current_period_end: synced.periodEnd.toISOString(),
      orderID: m.id,
      amount,
      isRenewal: !synced.isNew,
      conversionId: m.id,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Cancela la renovación: la clínica conserva el plan hasta el fin del periodo ya pagado. */
checkoutRouter.post('/cancel', requireTenant, requireRole('owner', 'admin'), async (req: AuthedRequest, res) => {
  try {
    const { rows } = await pool.query('SELECT stripe_subscription_id FROM subscriptions WHERE organization_id = $1', [req.orgId]);
    const id: string = rows[0]?.stripe_subscription_id || '';
    if (!id.startsWith('mem_')) return res.status(400).json({ error: 'Esta clínica no tiene una suscripción de Whop que cancelar.' });

    let m = await getMembership(id);
    if (parseRef(membershipRef(m))?.orgId !== req.orgId) return res.status(403).json({ error: 'La suscripción no pertenece a esta clínica.' });
    if (!isEnding(m) && !['canceled', 'expired'].includes(m.status)) {
      await stopRenewal(id);
      m = await getMembership(id);
    }
    if (!isEnding(m) && !['canceled', 'expired'].includes(m.status)) {
      throw new Error('Whop aún no confirma la cancelación. Inténtalo de nuevo en unos minutos.');
    }
    const synced = await syncSubscription(m);
    if (!synced) throw new Error('No se pudo actualizar la suscripción.');
    res.json({ success: true, current_period_end: synced.periodEnd.toISOString() });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/**
 * Webhook de Whop: https://clinic.isaihub.pro/api/checkout/webhook (eventos membership.* y payment.*).
 * La cuenta de Whop avisa de todos sus productos: syncSubscription descarta los que no son de esta app.
 */
checkoutRouter.post('/webhook', async (req, res) => {
  const raw = (req as typeof req & { rawBody?: Buffer }).rawBody;
  if (!raw || !verifyWebhook((h) => req.get(h), raw)) return res.sendStatus(401);
  try {
    const id = eventMembershipId(req.body as WhopEvent);
    if (id) await syncSubscription(await getMembership(id));
    res.sendStatus(200);
  } catch (err) {
    console.error('Whop webhook error:', err);
    res.sendStatus(500); // Whop reintenta
  }
});
