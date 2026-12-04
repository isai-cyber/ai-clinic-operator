import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../db/pool.js';
import { resolveFeatures, type ModuleId } from '../lib/modules.js';

export type Role = 'owner' | 'admin' | 'doctor' | 'assistant';

export interface AuthedRequest extends Request {
  userId?: string;
  /** Clínica (tenant) activa para esta petición. */
  orgId?: string;
  /** Rol del usuario dentro de la clínica activa. */
  role?: Role;
  /** Módulos activos de la clínica. */
  features?: Record<ModuleId, boolean>;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET!) as { userId: string };
    req.userId = payload.userId;
    next();
  } catch {
    return res.status(401).json({ error: 'Unauthorized' });
  }
}

/**
 * Autentica y resuelve la clínica activa. El cliente la indica con la cabecera
 * `X-Organization-Id` (o `?org=` para SSE); si no la envía se usa la primera
 * clínica del usuario. Siempre se verifica la membresía: nunca se confía en el
 * id enviado por el cliente.
 */
export function requireTenant(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, async () => {
    try {
      const requested =
        (req.headers['x-organization-id'] as string | undefined) || (req.query.org as string | undefined);
      const base = `SELECT m.organization_id, m.role, o.status, o.features, u.disabled_at
                    FROM memberships m
                    JOIN organizations o ON o.id = m.organization_id
                    JOIN users u ON u.id = m.user_id
                    WHERE m.user_id = $1`;
      const result = requested
        ? await pool.query(`${base} AND m.organization_id = $2`, [req.userId, requested])
        : await pool.query(`${base} ORDER BY m.created_at ASC LIMIT 1`, [req.userId]);
      const membership = result.rows[0];
      if (!membership) {
        return res.status(403).json({ error: 'No perteneces a esta clínica' });
      }
      if (membership.disabled_at) {
        return res.status(403).json({ error: 'Tu cuenta está desactivada. Contacta al administrador.' });
      }
      if (membership.status === 'suspended') {
        return res.status(403).json({ error: 'Esta clínica está suspendida. Contacta al administrador de la plataforma.', code: 'ORG_SUSPENDED' });
      }
      req.orgId = membership.organization_id;
      req.role = membership.role;
      req.features = resolveFeatures(membership.features);
      next();
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });
}

export function requireRole(...roles: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.role || !roles.includes(req.role)) {
      return res.status(403).json({ error: 'No tienes permisos para esta acción' });
    }
    next();
  };
}

/** Bloquea rutas de un módulo que el súper administrador desactivó para la clínica. */
export function requireFeature(feature: ModuleId) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (req.features && req.features[feature] === false) {
      return res.status(403).json({ error: 'Este módulo no está habilitado para tu clínica', code: 'FEATURE_DISABLED' });
    }
    next();
  };
}

/** Súper administrador de la plataforma (dueño del Micro SaaS). Se verifica en BD en cada petición. */
export function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, async () => {
    try {
      const r = await pool.query('SELECT is_superadmin, disabled_at FROM users WHERE id = $1', [req.userId]);
      if (!r.rows[0]?.is_superadmin || r.rows[0].disabled_at) {
        return res.status(403).json({ error: 'Acceso exclusivo del súper administrador' });
      }
      next();
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });
}

/** owner/admin ven toda la clínica; doctor sólo lo suyo; assistant agenda/pacientes de la clínica. */
export function seesWholeClinic(role?: Role) {
  return role === 'owner' || role === 'admin' || role === 'assistant';
}

/**
 * Construye el filtro de aislamiento de datos para una tabla.
 * Devuelve la condición SQL y los parámetros, empezando en $1.
 *
 * - Siempre filtra por la clínica activa.
 * - Un doctor sólo ve sus propios registros (información individual).
 * - owner/admin/assistant pueden filtrar por profesional con `?doctor=me|<uuid>`.
 */
export function scope(req: AuthedRequest, alias = '', params: unknown[] = []) {
  const p = alias ? `${alias}.` : '';
  params.push(req.orgId);
  const conditions = [`${p}organization_id = $${params.length}`];

  const doctorFilter = req.query.doctor as string | undefined;
  if (!seesWholeClinic(req.role)) {
    params.push(req.userId);
    conditions.push(`${p}user_id = $${params.length}`);
  } else if (doctorFilter && doctorFilter !== 'all') {
    params.push(doctorFilter === 'me' ? req.userId : doctorFilter);
    conditions.push(`${p}user_id = $${params.length}`);
  }

  return { where: conditions.join(' AND '), params };
}

/** Comprueba que un paciente pertenezca al alcance del usuario (evita referencias cruzadas entre clínicas). */
export async function assertPatientInScope(req: AuthedRequest, patientId: string) {
  const s = scope(req, '', [patientId]);
  const result = await pool.query(`SELECT id, user_id FROM patients WHERE id = $1 AND ${s.where}`, s.params);
  if (!result.rows[0]) {
    const err = new Error('Paciente no encontrado en tu clínica');
    (err as Error & { status: number }).status = 404;
    throw err;
  }
  return result.rows[0] as { id: string; user_id: string };
}

export function sendError(res: Response, err: unknown) {
  const status = (err as { status?: number }).status || 400;
  res.status(status).json({ error: (err as Error).message });
}
