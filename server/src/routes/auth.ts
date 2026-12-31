import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db/pool.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';
import { createOrganization, getOrgSubscription } from '../lib/tenancy.js';
import { resolveFeatures } from '../lib/modules.js';
import {
  consumeEmailToken,
  mailEnabled,
  sendPasswordChangedEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from '../lib/mailer.js';

export const authRouter = Router();

/** Correos que se promueven automáticamente a súper administrador (variable SUPERADMIN_EMAILS). */
function isBootstrapSuperAdmin(email: string) {
  return (process.env.SUPERADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

function signToken(userId: string) {
  return jwt.sign({ userId }, process.env.JWT_SECRET!, { expiresIn: '30d' });
}

/**
 * Registro. Dos modos:
 *  - Sin invitación: crea el usuario y su propia clínica (rol owner).
 *  - Con `inviteToken`: crea el usuario y lo une a la clínica que lo invitó con el rol de la invitación.
 */
authRouter.post('/register', async (req, res) => {
  const { email, password, fullName, specialty, clinicName, inviteToken } = req.body as {
    email?: string;
    password?: string;
    fullName?: string;
    specialty?: string;
    clinicName?: string;
    inviteToken?: string;
  };

  if (!email || !password || !fullName) {
    return res.status(400).json({ error: 'email, password y fullName son requeridos' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres' });
  }
  const normalizedEmail = email.trim().toLowerCase();

  const client = await pool.connect();
  try {
    const existing = await client.query('SELECT id FROM users WHERE lower(email) = $1', [normalizedEmail]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Ya existe una cuenta con ese email' });
    }

    let invitation: { id: string; organization_id: string; role: string; email: string } | undefined;
    if (inviteToken) {
      const inv = await client.query(
        'SELECT * FROM invitations WHERE token = $1 AND accepted_at IS NULL AND expires_at > now()',
        [inviteToken]
      );
      invitation = inv.rows[0];
      if (!invitation) return res.status(400).json({ error: 'La invitación no es válida o ya expiró' });
      if (invitation.email.toLowerCase() !== normalizedEmail) {
        return res.status(400).json({ error: 'La invitación fue enviada a otro email' });
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);

    await client.query('BEGIN');
    const userResult = await client.query(
      'INSERT INTO users (email, password_hash, is_superadmin, last_login_at) VALUES ($1, $2, $3, now()) RETURNING id',
      [normalizedEmail, passwordHash, isBootstrapSuperAdmin(normalizedEmail)]
    );
    const userId = userResult.rows[0].id as string;

    await client.query('INSERT INTO profiles (id, full_name, specialty) VALUES ($1, $2, $3)', [
      userId,
      fullName,
      specialty || 'Medicina General',
    ]);

    let organizationId: string;
    if (invitation) {
      await client.query('INSERT INTO memberships (organization_id, user_id, role) VALUES ($1, $2, $3)', [
        invitation.organization_id,
        userId,
        invitation.role,
      ]);
      await client.query('UPDATE invitations SET accepted_at = now() WHERE id = $1', [invitation.id]);
      organizationId = invitation.organization_id;
    } else {
      const org = await createOrganization(client, userId, clinicName?.trim() || `Consultorio de ${fullName}`);
      organizationId = org.id;
    }
    await client.query('COMMIT');

    // Correo de bienvenida + verificación (no bloquea el registro si el SMTP falla).
    // Quien llega por invitación ya demostró que controla su correo.
    if (invitation) {
      await pool.query('UPDATE users SET email_verified_at = now() WHERE id = $1', [userId]);
    } else {
      sendVerificationEmail(userId, normalizedEmail, fullName).catch(() => {});
    }

    res.json({ token: signToken(userId), organizationId });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(400).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    return res.status(400).json({ error: 'email y password son requeridos' });
  }

  try {
    const result = await pool.query('SELECT id, email, password_hash, disabled_at FROM users WHERE lower(email) = $1', [
      email.trim().toLowerCase(),
    ]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }
    if (user.disabled_at) {
      return res.status(403).json({ error: 'Tu cuenta está desactivada. Contacta al administrador.' });
    }
    await pool.query(
      'UPDATE users SET last_login_at = now(), is_superadmin = is_superadmin OR $2 WHERE id = $1',
      [user.id, isBootstrapSuperAdmin(user.email)]
    );
    res.json({ token: signToken(user.id) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Sesión: usuario, perfil individual, clínicas a las que pertenece y la clínica activa con su suscripción. */
authRouter.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const [profileResult, userResult, orgsResult] = await Promise.all([
      pool.query('SELECT * FROM profiles WHERE id = $1', [req.userId]),
      pool.query('SELECT id, email, is_superadmin, disabled_at, email_verified_at FROM users WHERE id = $1', [req.userId]),
      pool.query(
        `SELECT o.id, o.name, o.status, o.features, m.role,
                (SELECT count(*) FROM memberships mm WHERE mm.organization_id = o.id)::int AS member_count
         FROM memberships m JOIN organizations o ON o.id = m.organization_id
         WHERE m.user_id = $1 ORDER BY m.created_at ASC`,
        [req.userId]
      ),
    ]);

    if (!userResult.rows[0] || userResult.rows[0].disabled_at) return res.status(401).json({ error: 'Unauthorized' });
    for (const o of orgsResult.rows) o.features = resolveFeatures(o.features);

    // Clínica activa: la solicitada si el usuario es miembro; si no, la primera.
    const requested = req.headers['x-organization-id'] as string | undefined;
    const organization =
      orgsResult.rows.find((o) => o.id === requested) || orgsResult.rows[0] || null;
    const subscription = organization ? await getOrgSubscription(organization.id) : null;

    const { disabled_at: _disabled, ...user } = userResult.rows[0];
    res.json({
      user,
      profile: profileResult.rows[0] || null,
      organizations: orgsResult.rows,
      organization,
      role: organization?.role ?? null,
      subscription,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Confirma el correo con el token del enlace enviado al registrarse. */
authRouter.post('/verify-email', async (req, res) => {
  const { token } = req.body as { token?: string };
  if (!token) return res.status(400).json({ error: 'token requerido' });
  try {
    const userId = await consumeEmailToken(token, 'verify_email');
    if (!userId) return res.status(400).json({ error: 'El enlace de verificación no es válido o ya expiró' });
    await pool.query('UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1', [userId]);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Reenvía el correo de verificación al usuario con sesión. */
authRouter.post('/resend-verification', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT u.email, u.email_verified_at, p.full_name FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = $1`,
      [req.userId]
    );
    const user = result.rows[0];
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
    if (user.email_verified_at) return res.json({ success: true, alreadyVerified: true });
    if (!mailEnabled()) return res.status(503).json({ error: 'El envío de correos no está configurado' });
    const sent = await sendVerificationEmail(req.userId!, user.email, user.full_name || user.email);
    if (!sent) return res.status(502).json({ error: 'No se pudo enviar el correo. Intenta más tarde.' });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Solicita un enlace para restablecer la contraseña. Siempre responde igual para no revelar qué correos existen. */
authRouter.post('/forgot-password', async (req, res) => {
  const { email } = req.body as { email?: string };
  if (!email) return res.status(400).json({ error: 'email requerido' });
  try {
    const result = await pool.query(
      `SELECT u.id, u.email, u.disabled_at, p.full_name FROM users u LEFT JOIN profiles p ON p.id = u.id
       WHERE lower(u.email) = $1`,
      [email.trim().toLowerCase()]
    );
    const user = result.rows[0];
    if (user && !user.disabled_at) {
      sendPasswordResetEmail(user.id, user.email, user.full_name || user.email).catch(() => {});
    }
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Cambia la contraseña usando el token del correo de recuperación. */
authRouter.post('/reset-password', async (req, res) => {
  const { token, password } = req.body as { token?: string; password?: string };
  if (!token || !password) return res.status(400).json({ error: 'token y password son requeridos' });
  if (password.length < 8) return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres' });
  try {
    const userId = await consumeEmailToken(token, 'reset_password');
    if (!userId) return res.status(400).json({ error: 'El enlace no es válido o ya expiró. Solicita uno nuevo.' });
    const passwordHash = await bcrypt.hash(password, 10);
    // Abrir el enlace del correo también demuestra que el correo es suyo.
    const result = await pool.query(
      `UPDATE users SET password_hash = $2, email_verified_at = COALESCE(email_verified_at, now())
       WHERE id = $1 RETURNING email, (SELECT full_name FROM profiles WHERE id = $1) AS full_name`,
      [userId, passwordHash]
    );
    const user = result.rows[0];
    if (user) sendPasswordChangedEmail(user.email, user.full_name || user.email).catch(() => {});
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Un usuario ya registrado acepta una invitación a otra clínica. */
authRouter.post('/accept-invite', requireAuth, async (req: AuthedRequest, res) => {
  const { token } = req.body as { token?: string };
  if (!token) return res.status(400).json({ error: 'token requerido' });
  const client = await pool.connect();
  try {
    const inv = await client.query(
      'SELECT * FROM invitations WHERE token = $1 AND accepted_at IS NULL AND expires_at > now()',
      [token]
    );
    const invitation = inv.rows[0];
    if (!invitation) return res.status(400).json({ error: 'La invitación no es válida o ya expiró' });
    const user = await client.query('SELECT email FROM users WHERE id = $1', [req.userId]);
    if (user.rows[0].email.toLowerCase() !== invitation.email.toLowerCase()) {
      return res.status(403).json({ error: 'La invitación fue enviada a otro email' });
    }
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO memberships (organization_id, user_id, role) VALUES ($1, $2, $3)
       ON CONFLICT (organization_id, user_id) DO NOTHING`,
      [invitation.organization_id, req.userId, invitation.role]
    );
    await client.query('UPDATE invitations SET accepted_at = now() WHERE id = $1', [invitation.id]);
    await client.query('COMMIT');
    res.json({ organizationId: invitation.organization_id });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(400).json({ error: (err as Error).message });
  } finally {
    client.release();
  }
});

/** Vista previa pública de una invitación (para la pantalla de registro). */
authRouter.get('/invite/:token', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT i.email, i.role, o.name AS organization_name, i.expires_at
       FROM invitations i JOIN organizations o ON o.id = i.organization_id
       WHERE i.token = $1 AND i.accepted_at IS NULL AND i.expires_at > now()`,
      [req.params.token]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Invitación no válida o expirada' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
