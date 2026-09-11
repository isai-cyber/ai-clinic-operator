import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';
import { ensureDoctorConversation, sendToAgent, eventsUrl, localWebToken } from '../services/nanoclaw.js';

export const agentChatRouter = Router();

async function doctorFullName(userId: string): Promise<string> {
  const result = await pool.query('SELECT full_name FROM profiles WHERE id = $1', [userId]);
  return result.rows[0]?.full_name || 'Doctor';
}

agentChatRouter.get('/history', requireAuth, async (req: AuthedRequest, res) => {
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

agentChatRouter.post('/message', requireAuth, async (req: AuthedRequest, res) => {
  const { text } = req.body as { text?: string };
  if (!text || !text.trim()) {
    return res.status(400).json({ error: 'text es requerido' });
  }

  try {
    const fullName = await doctorFullName(req.userId!);
    const conversation = await ensureDoctorConversation(req.userId!, fullName);

    await pool.query(`INSERT INTO agent_messages (user_id, role, content) VALUES ($1, 'user', $2)`, [
      req.userId,
      text,
    ]);
    await sendToAgent(conversation.conversationId, text);

    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

agentChatRouter.get('/stream', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const fullName = await doctorFullName(req.userId!);
    const conversation = await ensureDoctorConversation(req.userId!, fullName);

    const upstream = await fetch(eventsUrl(conversation.conversationId), {
      headers: { 'x-nanoclaw-local-web-token': localWebToken() },
    });

    if (!upstream.ok || !upstream.body) {
      res.status(502).json({ error: 'No se pudo conectar con NanoClaw' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    req.on('close', () => {
      reader.cancel().catch(() => {});
    });

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      buffer += chunk;
      res.write(chunk);

      const frames = buffer.split('\n\n');
      buffer = frames.pop() || '';
      for (const frame of frames) {
        const dataLine = frame.split('\n').find((l) => l.startsWith('data:'));
        if (!dataLine) continue;
        try {
          const payload = JSON.parse(dataLine.slice(5).trim());
          if (payload.type === 'reply' && payload.text) {
            await pool.query(`INSERT INTO agent_messages (user_id, role, content) VALUES ($1, 'assistant', $2)`, [
              req.userId,
              payload.text,
            ]);
            await pool.query(
              `INSERT INTO notifications (user_id, type, title, message) VALUES ($1, 'agent', 'Asistente IA', $2)`,
              [req.userId, String(payload.text).slice(0, 140)]
            );
          }
        } catch {
          // Ignore partial/non-JSON frames.
        }
      }
    }
    res.end();
  } catch (err) {
    if (!res.headersSent) {
      res.status(400).json({ error: (err as Error).message });
    } else {
      res.end();
    }
  }
});
