import crypto from 'node:crypto';

/**
 * Whop: suscripciones por REST, sin SDK (https://docs.whop.com/developer/payments/sell-a-subscription).
 * Variables: WHOP_API_KEY, WHOP_WEBHOOK_SECRET, WHOP_PRODUCT_ID, WHOP_PLAN_MONTHLY, WHOP_PLAN_YEARLY.
 * Las escribe /opt/whop/setup.mjs en el servidor.
 */
const API_VERSION = '2026-12-23';

export type WhopInterval = 'month' | 'year';

export type WhopMembership = {
  id: string; // mem_...
  status: 'trialing' | 'active' | 'past_due' | 'completed' | 'canceled' | 'expired' | 'unresolved' | 'scheduled' | string;
  metadata?: Record<string, unknown> | null;
  product_id: string;
  variant_id: string;
  user_id?: string | null;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean;
  cancels_at?: string | null;
  manage_url?: string | null;
};

export type WhopPayment = {
  id: string;
  status: string;
  membership_id?: string | null;
  product_id?: string | null;
  paid_at?: string | null;
};

function required(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`Falta ${name} en las variables del servidor.`);
    throw new Error('Los pagos con Whop aún no están configurados. Intenta más tarde.');
  }
  return v;
}

export async function whop<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${process.env.WHOP_API_URL || 'https://api.whop.com/api/v1'}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${required('WHOP_API_KEY')}`,
      'Content-Type': 'application/json',
      'Api-Version-Date': API_VERSION,
    },
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string }; message?: string };
  if (!res.ok) {
    const detail = body.error?.message || body.message || `HTTP ${res.status}`;
    console.error(`Whop ${init?.method || 'GET'} ${path.split('?')[0]}: ${res.status} ${detail}`);
    throw new Error(`Whop: ${detail}`);
  }
  return body;
}

/** Intervalo contratado según el plan de Whop; null si la membresía no es de esta app. */
export function membershipInterval(m: WhopMembership): WhopInterval | null {
  if (m.product_id !== process.env.WHOP_PRODUCT_ID) return null;
  if (m.variant_id === process.env.WHOP_PLAN_MONTHLY) return 'month';
  if (m.variant_id === process.env.WHOP_PLAN_YEARLY) return 'year';
  return null;
}

/** Whop copia `ref` (de quién es la compra) a la membresía y a cada pago. */
export const membershipRef = (m: WhopMembership) => (typeof m.metadata?.ref === 'string' ? m.metadata.ref : null);

/** Código de afiliado guardado por nginx al entrar con ?a=usuario. */
export const cleanAffiliate = (v?: string | null) => (v && /^[A-Za-z0-9_.-]{2,40}$/.test(v) ? v : undefined);

export async function createCheckout(args: { interval: WhopInterval; ref: string; redirectUrl: string; affiliate?: string }) {
  const create = (affiliate?: string) =>
    whop<{ id: string; purchase_url?: string | null }>('/checkout_configurations', {
      method: 'POST',
      body: JSON.stringify({
        variant_id: required(args.interval === 'year' ? 'WHOP_PLAN_YEARLY' : 'WHOP_PLAN_MONTHLY'),
        metadata: { ref: args.ref },
        redirect_url: args.redirectUrl,
        ...(affiliate ? { affiliate_code: affiliate } : {}),
      }),
    });
  let checkout;
  try {
    checkout = await create(args.affiliate);
  } catch (err) {
    // Un código de afiliado inválido no debe impedir la compra.
    if (!args.affiliate) throw err;
    checkout = await create();
  }
  if (!checkout.purchase_url) throw new Error('Whop no devolvió el enlace de pago.');
  return { id: checkout.id, url: checkout.purchase_url };
}

export const getMembership = (id: string) => whop<WhopMembership>(`/memberships/${encodeURIComponent(id)}`);
export const getPayment = (id: string) => whop<WhopPayment>(`/payments/${encodeURIComponent(id)}`);

/** Deja de renovar, pero conserva lo ya pagado. */
export const stopRenewal = (id: string) =>
  whop(`/memberships/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ cancel_at_period_end: true }) });

export const isPaid = (m: WhopMembership) => m.status === 'active' || m.status === 'trialing';

/**
 * Ya no se va a renovar. Whop marca `cancel_at_period_end` al cancelar; `cancels_at` es aparte:
 * una fecha a partir de la cual deja de renovarse (antes de ella sigue cobrando).
 */
export const isEnding = (m: WhopMembership) =>
  Boolean(m.cancel_at_period_end) ||
  Boolean(m.cancels_at && m.current_period_end && new Date(m.cancels_at) <= new Date(m.current_period_end));

/** Busca la compra más reciente que cumpla `match` (al volver del checkout, antes de que llegue el webhook). */
export async function findMembership(match: (ref: string) => boolean): Promise<WhopMembership | null> {
  const q = new URLSearchParams({ product_id: required('WHOP_PRODUCT_ID'), first: '100', order: 'created_at', direction: 'desc' });
  const { data } = await whop<{ data: WhopMembership[] }>(`/memberships?${q}`);
  const mine = data.filter((m) => match(membershipRef(m) || ''));
  return mine.find((m) => isPaid(m) && !isEnding(m)) ?? mine[0] ?? null;
}

/** Fin del periodo pagado, con 3 días de gracia si se va a renovar. */
export function periodEnd(m: WhopMembership, interval: WhopInterval): Date {
  if (!isPaid(m) && m.status !== 'past_due') return new Date();
  const raw = m.current_period_end;
  const parsed = raw ? new Date(raw) : null;
  const end = parsed && !Number.isNaN(parsed.getTime()) ? parsed : new Date(Date.now() + (interval === 'year' ? 365 : 30) * 864e5);
  if (!isEnding(m)) end.setDate(end.getDate() + 3);
  return end;
}

export type WhopEvent = { type: string; data: { id?: string; membership_id?: string | null } };

/** Id de la membresía afectada por un evento, o null si no nos interesa. */
export function eventMembershipId(e: WhopEvent): string | null {
  if (e.type?.startsWith('membership.')) return e.data?.id ?? null;
  if (e.type?.startsWith('payment.')) return e.data?.membership_id ?? null;
  return null;
}

/** Firma Standard Webhooks: HMAC-SHA256 de "{id}.{timestamp}.{cuerpo}" con el secreto ws_... completo. */
export function verifyWebhook(header: (name: string) => string | null | undefined, raw: string | Buffer): boolean {
  const secret = process.env.WHOP_WEBHOOK_SECRET;
  const id = header('webhook-id');
  const ts = header('webhook-timestamp');
  if (!secret || !id || !ts || !(Math.abs(Date.now() / 1000 - Number(ts)) < 300)) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${id}.${ts}.`).update(raw).digest();
  return (header('webhook-signature') || '').split(' ').some((s) => {
    const [v, sig] = s.split(',');
    const got = Buffer.from(sig || '', 'base64');
    return v === 'v1' && got.length === expected.length && crypto.timingSafeEqual(got, expected);
  });
}
