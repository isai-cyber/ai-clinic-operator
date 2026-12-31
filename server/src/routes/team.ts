import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth, requireTenant, requireRole, requireFeature, type AuthedRequest } from '../middleware/auth.js';
import { createOrganization, seatUsage } from '../lib/tenancy.js';
import { mailEnabled, sendInvitationEmail } from '../lib/mailer.js';

const ROLE_LABELS: Record<string, string> = { admin: 'administrador', doctor: 'médico', assistant: 'asistente' };

export const organizationsRouter = Router();
export const teamRouter = Router();

const ROLES = ['admin', 'doctor', 'assistant'] as const;

/** Crear otra clínica (el usuario queda como owner). */
organizationsRouter.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const { name } = req.body as { name?: string };
  if (!name?.trim()) return res.status(400).json({ error: 'El nombre de la clínica es requerido' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const org = await createOrganization(client, req.userId!, name.trim());
    await client.query('COMMIT');
    res.json(org);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(400).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

organizationsRouter.patch('/current', requireTenant, requireRole('owner', 'admin'), async (req: AuthedRequest, res) => {
  const { name } = req.body as { name?: string };
  if (!name?.trim()) return res.status(400).json({ error: 'El nombre es requerido' });
  try {
    const result = await pool.query('UPDATE organizations SET name = $1, updated_at = now() WHERE id = $2 RETURNING *', [
      name.trim(),
      req.orgId,
    ]);
    res.json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Miembros de la clínica, invitaciones pendientes y uso de asientos. */
teamRouter.get('/', requireTenant, async (req: AuthedRequest, res) => {
  try {
    const canManage = req.role === 'owner' || req.role === 'admin';
    const [members, invitations, seats] = await Promise.all([
      pool.query(
        `SELECT m.user_id AS id, m.role, m.created_at AS joined_at, u.email, p.full_name, p.specialty,
                (SELECT count(*) FROM patients pa WHERE pa.organization_id = m.organization_id AND pa.user_id = m.user_id)::int AS patient_count,
                (SELECT count(*) FROM appointments a WHERE a.organization_id = m.organization_id AND a.user_id = m.user_id
                   AND a.appointment_date >= date_trunc('day', now()) AND a.appointment_date < date_trunc('day', now()) + interval '1 day')::int AS today_appointments
         FROM memberships m
         JOIN users u ON u.id = m.user_id
         LEFT JOIN profiles p ON p.id = m.user_id
         WHERE m.organization_id = $1
         ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'doctor' THEN 2 ELSE 3 END, p.full_name`,
        [req.orgId]
      ),
      canManage
        ? pool.query(
            `SELECT id, email, role, token, expires_at, created_at FROM invitations
             WHERE organization_id = $1 AND accepted_at IS NULL AND expires_at > now() ORDER BY created_at DESC`,
            [req.orgId]
          )
        : Promise.resolve({ rows: [] }),
      seatUsage(req.orgId!),
    ]);
    res.json({ members: members.rows, invitations: invitations.rows, seats, myRole: req.role });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

teamRouter.post('/invitations', requireTenant, requireFeature('team'), requireRole('owner', 'admin'), async (req: AuthedRequest, res) => {
  const { email, role } = req.body as { email?: string; role?: string };
  const normalized = email?.trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return res.status(400).json({ error: 'Email inválido' });
  }
  if (!role || !(ROLES as readonly string[]).includes(role)) {
    return res.status(400).json({ error: `role debe ser uno de: ${ROLES.join(', ')}` });
  }
  if (role === 'admin' && req.role !== 'owner') {
    return res.status(403).json({ error: 'Sólo el dueño puede invitar administradores' });
  }

  try {
    const already = await pool.query(
      `SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id
       WHERE m.organization_id = $1 AND lower(u.email) = $2`,
      [req.orgId, normalized]
    );
    if (already.rows[0]) return res.status(400).json({ error: 'Esa persona ya es miembro de la clínica' });

    const seats = await seatUsage(req.orgId!);
    if (seats.used >= seats.limit) {
      return res.status(402).json({
        error: `Tu plan incluye ${seats.limit} usuario(s). Mejora el plan para invitar a más miembros.`,
      });
    }

    // Reemplaza cualquier invitación pendiente al mismo email
    await pool.query('DELETE FROM invitations WHERE organization_id = $1 AND lower(email) = $2 AND accepted_at IS NULL', [
      req.orgId,
      normalized,
    ]);
    const result = await pool.query(
      `INSERT INTO invitations (organization_id, email, role, invited_by) VALUES ($1, $2, $3, $4)
       RETURNING id, email, role, token, expires_at, created_at`,
      [req.orgId, normalized, role, req.userId]
    );
    const invitation = result.rows[0];

    let emailSent = false;
    if (mailEnabled()) {
      const meta = await pool.query(
        `SELECT o.name AS org_name, COALESCE(p.full_name, u.email) AS inviter
         FROM organizations o, users u LEFT JOIN profiles p ON p.id = u.id
         WHERE o.id = $1 AND u.id = $2`,
        [req.orgId, req.userId]
      );
      const { org_name, inviter } = meta.rows[0] || {};
      emailSent = await sendInvitationEmail(normalized, invitation.token, org_name || 'tu clínica', inviter || 'Tu equipo', ROLE_LABELS[role] || role);
    }
    res.json({ ...invitation, email_sent: emailSent });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

teamRouter.delete('/invitations/:id', requireTenant, requireRole('owner', 'admin'), async (req: AuthedRequest, res) => {
  try {
    await pool.query('DELETE FROM invitations WHERE id = $1 AND organization_id = $2', [req.params.id, req.orgId]);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

teamRouter.patch('/members/:userId', requireTenant, requireRole('owner', 'admin'), async (req: AuthedRequest, res) => {
  const { role } = req.body as { role?: string };
  if (!role || !(ROLES as readonly string[]).includes(role)) {
    return res.status(400).json({ error: `role debe ser uno de: ${ROLES.join(', ')}` });
  }
  if (role === 'admin' && req.role !== 'owner') {
    return res.status(403).json({ error: 'Sólo el dueño puede nombrar administradores' });
  }
  try {
    const target = await pool.query('SELECT role FROM memberships WHERE organization_id = $1 AND user_id = $2', [
      req.orgId,
      req.params.userId,
    ]);
    if (!target.rows[0]) return res.status(404).json({ error: 'Miembro no encontrado' });
    if (target.rows[0].role === 'owner') return res.status(400).json({ error: 'No se puede cambiar el rol del dueño' });
    if (target.rows[0].role === 'admin' && req.role !== 'owner') {
      return res.status(403).json({ error: 'Sólo el dueño puede modificar administradores' });
    }
    await pool.query('UPDATE memberships SET role = $1 WHERE organization_id = $2 AND user_id = $3', [
      role,
      req.orgId,
      req.params.userId,
    ]);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/**
 * Quitar a un miembro (o salir de la clínica uno mismo). Sus registros clínicos se
 * reasignan al dueño para que la clínica no pierda la información.
 */
teamRouter.delete('/members/:userId', requireTenant, async (req: AuthedRequest, res) => {
  const targetId = req.params.userId;
  const isSelf = targetId === req.userId;
  if (!isSelf && req.role !== 'owner' && req.role !== 'admin') {
    return res.status(403).json({ error: 'No tienes permisos para esta acción' });
  }
  const client = await pool.connect();
  try {
    const target = await client.query('SELECT role FROM memberships WHERE organization_id = $1 AND user_id = $2', [
      req.orgId,
      targetId,
    ]);
    if (!target.rows[0]) return res.status(404).json({ error: 'Miembro no encontrado' });
    if (target.rows[0].role === 'owner') return res.status(400).json({ error: 'El dueño no puede salir de su clínica' });
    if (target.rows[0].role === 'admin' && !isSelf && req.role !== 'owner') {
      return res.status(403).json({ error: 'Sólo el dueño puede quitar administradores' });
    }

    const owner = await client.query('SELECT owner_id FROM organizations WHERE id = $1', [req.orgId]);
    const ownerId = owner.rows[0].owner_id;

    await client.query('BEGIN');
    for (const table of ['patients', 'appointments', 'medical_records', 'prescriptions', 'medical_alerts', 'notes']) {
      await client.query(`UPDATE ${table} SET user_id = $1 WHERE organization_id = $2 AND user_id = $3`, [
        ownerId,
        req.orgId,
        targetId,
      ]);
    }
    await client.query('DELETE FROM memberships WHERE organization_id = $1 AND user_id = $2', [req.orgId, targetId]);
    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(400).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});
