import nodemailer, { type Transporter } from 'nodemailer';
import { createHash, randomBytes } from 'node:crypto';
import { pool } from '../db/pool.js';

/**
 * Envío de correo por SMTP (por defecto Hostinger: smtp.hostinger.com:465 SSL).
 * Si SMTP_USER/SMTP_PASS no están configurados, los correos se registran en consola y no se envían.
 */
let transporter: Transporter | null = null;

export function mailEnabled() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 465;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.hostinger.com',
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

export function appUrl(path = '') {
  const base = (process.env.APP_URL || process.env.CORS_ORIGIN || 'http://localhost:5173').replace(/\/$/, '');
  return `${base}${path}`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Plantilla sencilla: título, párrafos y un botón. */
function layout(title: string, paragraphs: string[], button?: { label: string; url: string }, footer?: string) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;color:#475569;font-size:15px;line-height:1.6">${p}</p>`).join('');
  const btn = button
    ? `<p style="margin:24px 0"><a href="${button.url}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-size:15px">${escapeHtml(button.label)}</a></p>
       <p style="margin:0 0 14px;color:#94a3b8;font-size:12px;line-height:1.5">Si el botón no funciona, copia este enlace:<br><a href="${button.url}" style="color:#64748b;word-break:break-all">${button.url}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:32px 16px">
    <div style="background:#fff;border-radius:24px;padding:32px">
      <p style="margin:0 0 4px;color:#94a3b8;font-size:13px">AI Clinic Operator</p>
      <h1 style="margin:0 0 20px;color:#0f172a;font-size:22px">${escapeHtml(title)}</h1>
      ${body}${btn}
    </div>
    <p style="text-align:center;color:#94a3b8;font-size:12px;margin-top:16px">${footer ?? 'Si no esperabas este correo, puedes ignorarlo.'}</p>
  </div></body></html>`;
}

export async function sendMail(to: string, subject: string, html: string, text: string) {
  if (!mailEnabled()) {
    console.warn(`[mail] SMTP no configurado; no se envió "${subject}" a ${to}`);
    return false;
  }
  try {
    await getTransporter().sendMail({
      from: process.env.SMTP_FROM || `AI Clinic Operator <${process.env.SMTP_USER}>`,
      to,
      subject,
      html,
      text,
    });
    return true;
  } catch (err) {
    console.error(`[mail] Error al enviar "${subject}" a ${to}:`, (err as Error).message);
    return false;
  }
}

// ---------- Tokens de un solo uso (verificación de correo y recuperación de contraseña) ----------

export type EmailTokenPurpose = 'verify_email' | 'reset_password';

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

/** Crea un token nuevo (invalida los anteriores del mismo tipo) y devuelve el valor en claro. */
export async function createEmailToken(userId: string, purpose: EmailTokenPurpose, ttlMinutes: number) {
  const token = randomBytes(32).toString('hex');
  await pool.query('DELETE FROM email_tokens WHERE user_id = $1 AND purpose = $2', [userId, purpose]);
  await pool.query(
    `INSERT INTO email_tokens (user_id, purpose, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(mins => $4))`,
    [userId, purpose, hashToken(token), ttlMinutes]
  );
  return token;
}

/** Marca el token como usado y devuelve el user_id, o null si no es válido / expiró. */
export async function consumeEmailToken(token: string, purpose: EmailTokenPurpose) {
  const result = await pool.query(
    `UPDATE email_tokens SET used_at = now()
     WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()
     RETURNING user_id`,
    [hashToken(token), purpose]
  );
  return (result.rows[0]?.user_id as string | undefined) ?? null;
}

// ---------- Correos de la aplicación ----------

export async function sendVerificationEmail(userId: string, email: string, fullName: string) {
  const token = await createEmailToken(userId, 'verify_email', 60 * 48);
  const url = appUrl(`/?verify=${token}`);
  const name = escapeHtml(fullName);
  return sendMail(
    email,
    'Confirma tu correo — AI Clinic Operator',
    layout(
      `¡Bienvenido, ${fullName}!`,
      [`Hola ${name}, gracias por registrarte en AI Clinic Operator.`, 'Confirma tu correo electrónico para asegurar tu cuenta. El enlace es válido por 48 horas.'],
      { label: 'Confirmar mi correo', url }
    ),
    `Hola ${fullName}, confirma tu correo en AI Clinic Operator: ${url} (válido 48 horas).`
  );
}

export async function sendPasswordResetEmail(userId: string, email: string, fullName: string) {
  const token = await createEmailToken(userId, 'reset_password', 60);
  const url = appUrl(`/?reset=${token}`);
  return sendMail(
    email,
    'Restablece tu contraseña — AI Clinic Operator',
    layout(
      'Restablece tu contraseña',
      [`Hola ${escapeHtml(fullName)}, recibimos una solicitud para cambiar la contraseña de tu cuenta.`, 'El enlace es válido por 1 hora y sólo se puede usar una vez.'],
      { label: 'Cambiar contraseña', url },
      'Si no pediste este cambio, ignora este correo: tu contraseña sigue igual.'
    ),
    `Restablece tu contraseña de AI Clinic Operator: ${url} (válido 1 hora). Si no lo pediste, ignora este correo.`
  );
}

export async function sendInvitationEmail(email: string, token: string, orgName: string, inviterName: string, roleLabel: string) {
  const url = appUrl(`/?invite=${token}`);
  return sendMail(
    email,
    `${inviterName} te invitó a ${orgName} — AI Clinic Operator`,
    layout(
      `Te invitaron a ${orgName}`,
      [
        `<strong>${escapeHtml(inviterName)}</strong> te invitó a unirte a <strong>${escapeHtml(orgName)}</strong> en AI Clinic Operator como ${escapeHtml(roleLabel)}.`,
        'Crea tu cuenta (o inicia sesión si ya tienes una) desde el enlace. La invitación vence en 7 días.',
      ],
      { label: 'Aceptar invitación', url }
    ),
    `${inviterName} te invitó a ${orgName} en AI Clinic Operator como ${roleLabel}: ${url} (vence en 7 días).`
  );
}

export async function sendPasswordChangedEmail(email: string, fullName: string) {
  return sendMail(
    email,
    'Tu contraseña cambió — AI Clinic Operator',
    layout('Tu contraseña cambió', [
      `Hola ${escapeHtml(fullName)}, la contraseña de tu cuenta se cambió correctamente.`,
      'Si no fuiste tú, restablécela de inmediato desde la pantalla de inicio de sesión.',
    ]),
    `Hola ${fullName}, la contraseña de tu cuenta de AI Clinic Operator cambió. Si no fuiste tú, restablécela de inmediato.`
  );
}
