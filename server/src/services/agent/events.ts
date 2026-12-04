import { EventEmitter } from 'node:events';

/**
 * Bus de eventos en memoria por usuario: el endpoint SSE se suscribe y el
 * agente publica respuestas/estado. Para varias instancias del servidor
 * reemplázalo por Redis pub/sub o Postgres LISTEN/NOTIFY.
 */
const bus = new EventEmitter();
bus.setMaxListeners(0);

export type AgentEvent =
  | { type: 'thinking' }
  | { type: 'tool'; name: string }
  | { type: 'reply'; text: string }
  | { type: 'error'; message: string };

export function publish(userId: string, event: AgentEvent) {
  bus.emit(userId, event);
}

export function subscribe(userId: string, listener: (event: AgentEvent) => void) {
  bus.on(userId, listener);
  return () => bus.off(userId, listener);
}
