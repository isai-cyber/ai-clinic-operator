import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pool } from '../db/pool.js';

const execFileAsync = promisify(execFile);

const NANOCLAW_PATH = process.env.NANOCLAW_PATH || '';
const LOCAL_WEB_URL = process.env.NANOCLAW_LOCAL_WEB_URL || 'http://127.0.0.1:3210';

function getToken(): string {
  if (process.env.NANOCLAW_LOCAL_WEB_TOKEN) return process.env.NANOCLAW_LOCAL_WEB_TOKEN;
  return readFileSync(join(NANOCLAW_PATH, 'data', 'local-web', 'token'), 'utf-8').trim();
}

interface NclResult {
  ok: boolean;
  data: { id: string; [key: string]: unknown };
}

async function ncl(args: string[]): Promise<NclResult> {
  const { stdout } = await execFileAsync('npx', ['tsx', 'src/cli/client.ts', ...args, '--json'], {
    cwd: NANOCLAW_PATH,
  });
  return JSON.parse(stdout);
}

interface DoctorConversation {
  agentGroupId: string;
  conversationId: string;
  provider: string;
}

export async function ensureDoctorConversation(userId: string, fullName: string): Promise<DoctorConversation> {
  const existing = await pool.query(
    'SELECT nanoclaw_agent_group_id, nanoclaw_conversation_id, provider FROM doctor_agent_conversations WHERE user_id = $1',
    [userId]
  );
  if (existing.rows[0]) {
    return {
      agentGroupId: existing.rows[0].nanoclaw_agent_group_id,
      conversationId: existing.rows[0].nanoclaw_conversation_id,
      provider: existing.rows[0].provider,
    };
  }

  const folder = `doctor-${userId}`.slice(0, 63);
  const groupResult = await ncl(['groups', 'create', '--folder', folder, '--name', `${fullName} — Asistente Clínico`]);
  const agentGroupId = groupResult.data.id;

  const platformId = `local-web:${folder}`;
  const mgResult = await ncl([
    'messaging-groups',
    'create',
    '--channel-type',
    'local-web',
    '--platform-id',
    platformId,
    '--name',
    `${fullName} — Chat`,
    '--is-group',
    '0',
    '--unknown-sender-policy',
    'public',
  ]);
  const conversationId = mgResult.data.id;

  await ncl([
    'wirings',
    'create',
    '--messaging-group-id',
    conversationId,
    '--agent-group-id',
    agentGroupId,
    '--engage-mode',
    'pattern',
    '--engage-pattern',
    '.',
    '--session-mode',
    'shared',
    '--sender-scope',
    'all',
  ]);

  await pool.query(
    `INSERT INTO doctor_agent_conversations (user_id, nanoclaw_agent_group_id, nanoclaw_conversation_id, provider)
     VALUES ($1, $2, $3, 'claude')`,
    [userId, agentGroupId, conversationId]
  );

  return { agentGroupId, conversationId, provider: 'claude' };
}

export async function sendToAgent(conversationId: string, text: string): Promise<void> {
  const res = await fetch(`${LOCAL_WEB_URL}/api/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-nanoclaw-local-web-token': getToken(),
      Origin: LOCAL_WEB_URL,
    },
    body: JSON.stringify({ conversationId, text }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `NanoClaw returned ${res.status}`);
  }
}

export function eventsUrl(conversationId: string): string {
  return `${LOCAL_WEB_URL}/events?conversationId=${encodeURIComponent(conversationId)}`;
}

export function localWebToken(): string {
  return getToken();
}
