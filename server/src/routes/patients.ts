import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const patientsRouter = Router();

patientsRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const { status, limit } = req.query as { status?: string; limit?: string };

  const conditions = ['user_id = $1'];
  const params: unknown[] = [req.userId];

  if (status) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }

  let query = `SELECT * FROM patients WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC`;
  if (limit) {
    params.push(Number(limit));
    query += ` LIMIT $${params.length}`;
  }

  try {
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
