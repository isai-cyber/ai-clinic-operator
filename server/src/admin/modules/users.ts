import { Router } from 'express';
import { pool } from '../../db/pool.js';
import type { AuthedRequest } from '../../middleware/auth.js';
import { audit } from '../audit.js';
import type { AdminModule } from '../types.js';

const router = Router();

router.get('/', async (req, res) => {
  const { q, role } = req.query as { q?: string; role?: string };
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (q) {
    params.push(`%${q}%`);
    conditions.push(`(u.email ILIKE $${params.length} OR p.full_name ILIKE $${params.length})`);
  }
  if (role === 'superadmin') conditions.push('u.is_superadmin');
  else if (role) {
    params.push(role);
    conditions.push(`EXISTS (SELECT 1 FROM memberships mm WHERE mm.user_id = u.id AND mm.role = $${params.length})`);
  }
  try {
    const result = await pool.query(
      `SELECT u.id, u.email, u.is_superadmin, u.disabled_at, u.last_login_at, u.created_at, p.full_name, p.specialty,
              coalesce(json_agg(json_build_object('id', o.id, 'name', o.name, 'role', m.role))
                       FILTER (WHERE o.id IS NOT NULL), '[]') AS organizations
       FROM users u
       LEFT JOIN profiles p ON p.id = u.id
       LEFT JOIN memberships m ON m.user_id = u.id
       LEFT JOIN organizations o ON o.id = m.organization_id
       ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
       GROUP BY u.id, p.full_name, p.specialty
       ORDER BY u.created_at DESC LIMIT 500`,
      params
    );
    res.json(result.rows);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Activar/desactivar una cuenta o conceder/quitar el rol de súper administrador. */
router.patch('/:id', async (req: AuthedRequest, res) => {
  const { disabled, is_superadmin } = req.body as { disabled?: boolean; is_superadmin?: boolean };
  if (req.params.id === req.userId && (disabled === true || is_superadmin === false)) {
    return res.status(400).json({ error: 'No puedes desactivarte ni quitarte el rol a ti mismo' });
  }
  const sets: string[] = [];
  const params: unknown[] = [];
  if (typeof disabled === 'boolean') sets.push(disabled ? 'disabled_at = now()' : 'disabled_at = NULL');
  if (typeof is_superadmin === 'boolean') {
    params.push(is_superadmin);
    sets.push(`is_superadmin = $${params.length}`);
  }
  if (!sets.length) return res.status(400).json({ error: 'Nada que actualizar' });
  params.push(req.params.id);
  try {
    const result = await pool.query(
      `UPDATE users SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id, email, is_superadmin, disabled_at`,
      params
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Usuario no encontrado' });
    await audit(req.userId!, 'user.update', 'user', req.params.id, { disabled, is_superadmin });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export const usersModule: AdminModule = {
  id: 'users',
  name: 'Usuarios',
  description: 'Cuentas, roles y accesos',
  icon: 'Users',
  router,
};
