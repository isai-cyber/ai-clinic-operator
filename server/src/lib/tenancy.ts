import type { PoolClient } from 'pg';
import { pool } from '../db/pool.js';
import { seesWholeClinic, type AuthedRequest } from '../middleware/auth.js';

type Queryable = Pick<PoolClient, 'query'>;

/** Asientos (miembros) incluidos por plan. Configurables por variables de entorno. */
export const PLAN_SEATS: Record<string, number> = {
  free: Number(process.env.PLAN_SEATS_FREE) || 1,
  monthly: Number(process.env.PLAN_SEATS_MONTHLY) || 5,
  yearly: Number(process.env.PLAN_SEATS_YEARLY) || 10,
};

/** Precio de cada plan en dólares (USD). Debe coincidir con el plan de Whop. */
export const PLAN_PRICES = { monthly: 15, yearly: 180 };

export async function createOrganization(db: Queryable, ownerId: string, name: string) {
  const org = await db.query('INSERT INTO organizations (name, owner_id) VALUES ($1, $2) RETURNING *', [
    name,
    ownerId,
  ]);
  await db.query(`INSERT INTO memberships (organization_id, user_id, role) VALUES ($1, $2, 'owner')`, [
    org.rows[0].id,
    ownerId,
  ]);
  return org.rows[0];
}

export async function getOrgSubscription(orgId: string) {
  const result = await pool.query('SELECT * FROM subscriptions WHERE organization_id = $1', [orgId]);
  const sub = result.rows[0];
  if (!sub) {
    return {
      plan: 'free',
      status: 'inactive',
      current_period_start: null,
      current_period_end: null,
      seats: PLAN_SEATS.free,
      cancel_at_period_end: false,
      can_cancel: false,
    };
  }
  return {
    plan: sub.plan,
    status: sub.status,
    current_period_start: sub.current_period_start,
    current_period_end: sub.current_period_end,
    seats: PLAN_SEATS[sub.plan] ?? sub.seats ?? 1,
    cancel_at_period_end: Boolean(sub.cancel_at_period_end),
    // Un plan asignado a mano por el súper admin no tiene membresía de Whop que cancelar.
    can_cancel: sub.status === 'active' && !sub.cancel_at_period_end && String(sub.stripe_subscription_id || '').startsWith('mem_'),
  };
}

export async function seatUsage(orgId: string) {
  const [members, pending, sub] = await Promise.all([
    pool.query('SELECT count(*) FROM memberships WHERE organization_id = $1', [orgId]),
    pool.query(
      'SELECT count(*) FROM invitations WHERE organization_id = $1 AND accepted_at IS NULL AND expires_at > now()',
      [orgId]
    ),
    getOrgSubscription(orgId),
  ]);
  const used = Number(members.rows[0].count) + Number(pending.rows[0].count);
  return { used, limit: sub.seats, members: Number(members.rows[0].count) };
}

/**
 * Determina a qué profesional se asigna un registro nuevo.
 * - doctor: siempre a sí mismo.
 * - owner/admin/assistant: al `doctor_id` indicado (si es miembro clínico de la clínica) o a sí mismo;
 *   un asistente sin doctor_id asigna al dueño de la clínica.
 */
export async function resolveAssignee(req: AuthedRequest, requested?: string | null): Promise<string> {
  if (!seesWholeClinic(req.role)) return req.userId!;
  if (requested) {
    const m = await pool.query(
      `SELECT user_id FROM memberships WHERE organization_id = $1 AND user_id = $2 AND role IN ('owner','admin','doctor')`,
      [req.orgId, requested]
    );
    if (!m.rows[0]) {
      const err = new Error('El profesional indicado no pertenece a esta clínica');
      (err as Error & { status: number }).status = 400;
      throw err;
    }
    return requested;
  }
  if (req.role === 'assistant') {
    const owner = await pool.query('SELECT owner_id FROM organizations WHERE id = $1', [req.orgId]);
    return owner.rows[0].owner_id;
  }
  return req.userId!;
}
