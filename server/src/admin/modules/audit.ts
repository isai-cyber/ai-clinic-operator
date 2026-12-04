import { Router } from 'express';
import { pool } from '../../db/pool.js';
import type { AdminModule } from '../types.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT l.*, u.email AS admin_email FROM admin_audit_log l
       LEFT JOIN users u ON u.id = l.admin_id ORDER BY l.created_at DESC LIMIT 200`
    );
    res.json(result.rows);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export const auditModule: AdminModule = {
  id: 'audit',
  name: 'Auditoría',
  description: 'Bitácora de acciones administrativas',
  icon: 'ScrollText',
  router,
};
