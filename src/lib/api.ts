const API_URL = import.meta.env.VITE_API_URL;

if (!API_URL) {
  throw new Error('Missing VITE_API_URL environment variable');
}

const TOKEN_KEY = 'drmedical_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

/** Clínica (tenant) activa. Se envía en cada petición como `X-Organization-Id`. */
const ORG_KEY = 'drmedical_org';

export function getOrgId() {
  return localStorage.getItem(ORG_KEY);
}

export function setOrgId(id: string | null) {
  if (id) localStorage.setItem(ORG_KEY, id);
  else localStorage.removeItem(ORG_KEY);
}

function authHeaders(): Record<string, string> {
  const token = getToken();
  const org = getOrgId();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(org ? { 'X-Organization-Id': org } : {}),
  };
}

async function request(path: string, options: RequestInit = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...options.headers,
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

export const api = {
  get: (path: string) => request(path),
  post: (path: string, body?: unknown) =>
    request(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined }),
  patch: (path: string, body?: unknown) =>
    request(path, { method: 'PATCH', body: body !== undefined ? JSON.stringify(body) : undefined }),
  delete: (path: string) => request(path, { method: 'DELETE' }),
};

/**
 * Subscribes to a server-sent-events endpoint via fetch (not EventSource, so the
 * Authorization header can be attached). Returns an unsubscribe function.
 */
export function streamEvents(
  path: string,
  onEvent: (event: Record<string, unknown>) => void,
  onError?: (err: Error) => void
): () => void {
  const controller = new AbortController();

  (async () => {
    try {
      const res = await fetch(`${API_URL}${path}`, {
        headers: authHeaders(),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw new Error('No se pudo conectar con el asistente');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';
        for (const frame of frames) {
          const dataLine = frame.split('\n').find((l) => l.startsWith('data:'));
          if (!dataLine) continue;
          try {
            onEvent(JSON.parse(dataLine.slice(5).trim()));
          } catch {
            // Ignore malformed frames.
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') onError?.(err as Error);
    }
  })();

  return () => controller.abort();
}
