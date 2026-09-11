import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const profileRouter = Router();

profileRouter.patch('/', requireAuth, async (req: AuthedRequest, res) => {
  const { full_name, specialty, phone, license_number } = req.body as {
    full_name?: string;
    specialty?: string;
    phone?: string;
    license_number?: string;
  };

  try {
    await pool.query(
      `UPDATE profiles SET full_name = $1, specialty = $2, phone = $3, license_number = $4, updated_at = now()
       WHERE id = $5`,
      [full_name, specialty, phone, license_number, req.userId]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
