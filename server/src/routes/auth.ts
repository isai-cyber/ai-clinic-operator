import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db/pool.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const authRouter = Router();

function signToken(userId: string) {
  return jwt.sign({ userId }, process.env.JWT_SECRET!, { expiresIn: '30d' });
}

authRouter.post('/register', async (req, res) => {
  const { email, password, fullName, specialty } = req.body as {
    email?: string;
    password?: string;
    fullName?: string;
    specialty?: string;
  };

  if (!email || !password || !fullName) {
    return res.status(400).json({ error: 'email, password y fullName son requeridos' });
  }

  const client = await pool.connect();
  try {
    const existing = await client.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Ya existe una cuenta con ese email' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    await client.query('BEGIN');
    const userResult = await client.query(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
      [email, passwordHash]
    );
    const userId = userResult.rows[0].id as string;

    await client.query(
      'INSERT INTO profiles (id, full_name, specialty) VALUES ($1, $2, $3)',
      [userId, fullName, specialty || 'Medicina General']
    );
    await client.query('COMMIT');

    res.json({ token: signToken(userId) });
  } catch (err) {
    await client.query('ROLLBACK');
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
    const result = await pool.query('SELECT id, password_hash FROM users WHERE email = $1', [email]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }
    res.json({ token: signToken(user.id) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const profileResult = await pool.query('SELECT * FROM profiles WHERE id = $1', [req.userId]);
    const userResult = await pool.query('SELECT id, email FROM users WHERE id = $1', [req.userId]);
    const subResult = await pool.query('SELECT * FROM subscriptions WHERE user_id = $1', [req.userId]);

    const subscription = subResult.rows[0]
      ? {
          plan: subResult.rows[0].plan,
          status: subResult.rows[0].status,
          current_period_end: subResult.rows[0].current_period_end,
        }
      : { plan: 'free', status: 'inactive' };

    res.json({
      user: userResult.rows[0] || null,
      profile: profileResult.rows[0] || null,
      subscription,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
