import { Router } from 'express';
import { pool } from '../db/pool.js';
import { PLAN_SEATS } from '../lib/tenancy.js';
import { requireTenant, requireRole, type AuthedRequest } from '../middleware/auth.js';

export const checkoutRouter = Router();

const STRIPE_API = 'https://api.stripe.com/v1';
const GOAFFPRO_SHOP = 'uxwauiqdyl';

const PRICES: Record<string, { amount: number; name: string }> = {
  monthly: { amount: 1000, name: 'DrMedicalSoft Pro - Mensual' },
  yearly: { amount: 8700, name: 'DrMedicalSoft Pro - Anual' },
};

checkoutRouter.post('/create-session', requireTenant, requireRole('owner', 'admin'), async (req: AuthedRequest, res) => {
  const { plan } = req.body as { plan?: string };
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

  if (!plan || !['monthly', 'yearly'].includes(plan)) {
    return res.status(400).json({ error: 'Invalid plan. Must be monthly or yearly.' });
  }
  if (!stripeSecretKey) {
    return res.status(400).json({ error: 'Stripe key not configured' });
  }

  try {
    const userResult = await pool.query('SELECT email FROM users WHERE id = $1', [req.userId]);
    const email = userResult.rows[0]?.email || '';
    const selected = PRICES[plan];
    const origin = process.env.CORS_ORIGIN || 'http://localhost:5173';

    const params = new URLSearchParams();
    params.append('payment_method_types[0]', 'card');
    params.append('line_items[0][price_data][currency]', 'usd');
    params.append('line_items[0][price_data][product_data][name]', selected.name);
    params.append('line_items[0][price_data][unit_amount]', String(selected.amount));
    params.append('line_items[0][quantity]', '1');
    params.append('mode', 'payment');
    params.append('success_url', `${origin}/?session_id={CHECKOUT_SESSION_ID}&plan=${plan}`);
    params.append('cancel_url', `${origin}/`);
    params.append('client_reference_id', req.orgId!);
    params.append('customer_email', email);
    params.append('metadata[user_id]', req.userId!);
    params.append('metadata[organization_id]', req.orgId!);
    params.append('metadata[plan]', plan);
    params.append('metadata[amount]', String(selected.amount));

    const sessionRes = await fetch(`${STRIPE_API}/checkout/sessions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    const sessionData = (await sessionRes.json()) as {
      error?: { message?: string };
      url?: string;
      id?: string;
    };

    if (sessionData.error) {
      throw new Error(sessionData.error.message || 'Stripe session creation failed');
    }

    res.json({ url: sessionData.url, sessionId: sessionData.id });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

checkoutRouter.post('/verify-session', requireTenant, requireRole('owner', 'admin'), async (req: AuthedRequest, res) => {
  const { sessionId, plan } = req.body as { sessionId?: string; plan?: string };
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

  if (!sessionId || !plan) {
    return res.status(400).json({ error: 'Missing sessionId or plan' });
  }
  if (!stripeSecretKey) {
    return res.status(400).json({ error: 'Stripe key not configured' });
  }

  try {
    const sessionRes = await fetch(`${STRIPE_API}/checkout/sessions/${sessionId}`, {
      headers: { Authorization: `Bearer ${stripeSecretKey}` },
    });
    const session = (await sessionRes.json()) as {
      error?: { message?: string };
      payment_status?: string;
      customer?: string;
      client_reference_id?: string;
    };

    if (session.error) {
      throw new Error(session.error.message || 'Failed to retrieve session');
    }
    if (session.payment_status !== 'paid') {
      throw new Error('Payment not completed');
    }
    // La sesión de pago debe pertenecer a la clínica activa (evita reutilizar el pago de otra clínica).
    if (session.client_reference_id && session.client_reference_id !== req.orgId) {
      throw new Error('Este pago pertenece a otra clínica');
    }

    const existing = await pool.query('SELECT plan FROM subscriptions WHERE organization_id = $1', [req.orgId]);
    const isRenewal = existing.rows[0]?.plan === plan;
    const renewalSuffix = isRenewal ? `-R${Date.now()}` : '';
    const amount = plan === 'monthly' ? 10 : 87;

    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setDate(periodEnd.getDate() + (plan === 'monthly' ? 30 : 365));

    await pool.query(
      `INSERT INTO subscriptions (user_id, organization_id, plan, status, stripe_customer_id, stripe_subscription_id, stripe_price_id, current_period_start, current_period_end, seats, updated_at)
       VALUES ($1, $8, $2, 'active', $3, $4, $5, $6, $7, $9, now())
       ON CONFLICT (organization_id) DO UPDATE SET
         user_id = EXCLUDED.user_id,
         seats = EXCLUDED.seats,
         plan = EXCLUDED.plan,
         status = 'active',
         stripe_customer_id = EXCLUDED.stripe_customer_id,
         stripe_subscription_id = EXCLUDED.stripe_subscription_id,
         stripe_price_id = EXCLUDED.stripe_price_id,
         current_period_start = EXCLUDED.current_period_start,
         current_period_end = EXCLUDED.current_period_end,
         updated_at = now()`,
      [req.userId, plan, session.customer || '', sessionId, plan, now.toISOString(), periodEnd.toISOString(), req.orgId, PLAN_SEATS[plan]]
    );

    const conversionId = `${sessionId}${renewalSuffix}`;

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
          headers: {
            Authorization: `Bearer ${goaffproToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            order_id: conversionId,
            total: amount,
            email: email || '',
            customer_name: full_name || '',
          }),
        });
      }
    } catch (e) {
      console.error('GoAffPro conversion error:', e);
    }

    res.json({
      success: true,
      plan,
      status: 'active',
      current_period_end: periodEnd.toISOString(),
      orderID: sessionId,
      amount,
      isRenewal,
      conversionId,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
