import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireTenant, requireFeature, type AuthedRequest } from '../middleware/auth.js';
import { buildClinicAgent, messageText, toLangChainHistory } from '../services/agent/graph.js';
import { publish, subscribe } from '../services/agent/events.js';

export const agentChatRouter = Router();

const HISTORY_WINDOW = 20;

agentChatRouter.get('/history', requireTenant, requireFeature('ai_assistant'), async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      'SELECT role, content, created_at FROM agent_messages WHERE user_id = $1 ORDER BY created_at ASC',
      [req.userId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Ejecuta el grafo LangGraph en segundo plano y publica la respuesta por SSE. */
async function runAgent(req: AuthedRequest) {
  const userId = req.userId!;
  try {
    const [profile, org, history] = await Promise.all([
      pool.query('SELECT full_name FROM profiles WHERE id = $1', [userId]),
      pool.query('SELECT name FROM organizations WHERE id = $1', [req.orgId]),
      pool.query(
        `SELECT role, content FROM (
           SELECT role, content, created_at FROM agent_messages WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2
         ) t ORDER BY created_at ASC`,
        [userId, HISTORY_WINDOW]
      ),
    ]);

    const agent = buildClinicAgent(
      {
        userId,
        orgId: req.orgId!,
        role: req.role!,
        fullName: profile.rows[0]?.full_name || 'Doctor',
        clinicName: org.rows[0]?.name || 'tu clínica',
      },
      (name) => publish(userId, { type: 'tool', name })
    );

    const result = await agent.invoke(
      { messages: toLangChainHistory(history.rows) },
      { recursionLimit: 12 }
    );
    const text = messageText(result.messages[result.messages.length - 1]).trim() || 'No tengo una respuesta para eso.';

    await pool.query(`INSERT INTO agent_messages (user_id, role, content) VALUES ($1, 'assistant', $2)`, [userId, text]);
    await pool.query(
      `INSERT INTO notifications (user_id, organization_id, type, title, message) VALUES ($1, $2, 'agent', 'Asistente IA', $3)`,
      [userId, req.orgId, text.slice(0, 140)]
    );
    publish(userId, { type: 'reply', text });
  } catch (err) {
    console.error('Agent error:', err);
    publish(userId, { type: 'error', message: (err as Error).message });
  }
}

agentChatRouter.post('/message', requireTenant, requireFeature('ai_assistant'), async (req: AuthedRequest, res) => {
  const { text } = req.body as { text?: string };
  if (!text || !text.trim()) {
    return res.status(400).json({ error: 'text es requerido' });
  }
  if (!process.env.DEEPSEEK_API_KEY) {
    return res.status(503).json({ error: 'El asistente no está configurado: falta DEEPSEEK_API_KEY en el servidor.' });
  }

  try {
    await pool.query(`INSERT INTO agent_messages (user_id, role, content) VALUES ($1, 'user', $2)`, [req.userId, text.trim()]);
    res.json({ success: true });
    publish(req.userId!, { type: 'thinking' });
    void runAgent(req);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

agentChatRouter.get('/stream', requireTenant, requireFeature('ai_assistant'), (req: AuthedRequest, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const unsubscribe = subscribe(req.userId!, (event) => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  });
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});
