import { useState, useEffect, useRef, useMemo } from 'react';
import {
  Sparkles,
  ArrowUp,
  AlertCircle,
  ArrowUpRight,
  FileText,
  Pill,
  Languages,
  Mic,
  Copy,
  PenLine,
  MoreHorizontal,
  Check,
  MessageSquare,
} from 'lucide-react';
import { api, streamEvents } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useDictation } from '../lib/useDictation';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  created_at?: string;
}

const NO_REPLY_TIMEOUT_MS = 90_000;

const TOOL_LABELS: Record<string, string> = {
  buscar_pacientes: 'Buscando pacientes…',
  resumen_paciente: 'Revisando expediente…',
  consultar_agenda: 'Consultando agenda…',
  alertas_pendientes: 'Revisando alertas…',
  estadisticas: 'Calculando métricas…',
  crear_nota: 'Guardando nota…',
};

/** Atajos tipo "tile" (como en las capturas) que precargan un prompt clínico. */
const TILES = [
  {
    id: 'summary',
    label: 'Resumen de paciente',
    icon: FileText,
    gradient: 'from-rose-100 via-white to-sky-100',
    iconColor: 'text-rose-500',
    prompt: 'Imagina que eres mi asistente clínico y hazme una lista de puntos clave del historial del paciente: ',
  },
  {
    id: 'rx',
    label: 'Redactar receta',
    icon: Pill,
    gradient: 'from-emerald-100 via-white to-amber-100',
    iconColor: 'text-emerald-600',
    prompt: 'Redacta una receta clara con dosis, frecuencia y duración para: ',
  },
  {
    id: 'translate',
    label: 'Traducir indicaciones',
    icon: Languages,
    gradient: 'from-sky-100 via-white to-indigo-100',
    iconColor: 'text-accent',
    prompt: 'Traduce al inglés, en lenguaje sencillo para el paciente, estas indicaciones: ',
  },
  {
    id: 'voice',
    label: 'Dictado por voz',
    icon: Mic,
    gradient: 'from-slate-100 via-white to-violet-100',
    iconColor: 'text-slate-600',
    prompt: '',
  },
] as const;

function dayLabel(date: Date) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Hoy';
  if (date.toDateString() === yesterday.toDateString()) return 'Ayer';
  return date.toLocaleDateString('es-MX', { day: 'numeric', month: 'long' });
}

export function AgentChat() {
  const { user, profile } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const dictation = useDictation();
  const listening = dictation.listening;
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const messageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const firstName = (profile?.full_name || 'Doctor').replace(/^(Dr\.|Dra\.)\s*/i, '').split(' ')[0];
  const initials = (profile?.full_name || 'D')
    .replace(/^(Dr\.|Dra\.)\s*/i, '')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    if (!user) return;

    api
      .get('/api/agent-chat/history')
      .then((rows: ChatMessage[]) => setMessages(rows))
      .catch((err) => console.error('Failed to load chat history:', err));

    const unsubscribe = streamEvents(
      '/api/agent-chat/stream',
      (event) => {
        if (event.type === 'thinking') setStatus('Pensando…');
        if (event.type === 'tool' && typeof event.name === 'string') setStatus(TOOL_LABELS[event.name] || 'Trabajando…');
        if (event.type === 'error') {
          if (timeoutRef.current) clearTimeout(timeoutRef.current);
          setStatus(null);
          setNotice('El asistente tuvo un problema: ' + String(event.message || 'error desconocido'));
        }
        if (event.type === 'reply' && typeof event.text === 'string') {
          if (timeoutRef.current) clearTimeout(timeoutRef.current);
          setStatus(null);
          setNotice(null);
          setMessages((prev) => [...prev, { role: 'assistant', content: event.text as string, created_at: new Date().toISOString() }]);
        }
      },
      (err) => console.error('Agent stream error:', err)
    );

    return unsubscribe;
  }, [user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Historial agrupado por día: cada pregunta del usuario es una tarjeta.
  const history = useMemo(() => {
    const groups: { label: string; items: { index: number; text: string; reply?: string; time: Date }[] }[] = [];
    messages.forEach((m, index) => {
      if (m.role !== 'user') return;
      const time = m.created_at ? new Date(m.created_at) : new Date();
      const label = dayLabel(time);
      let group = groups.find((g) => g.label === label);
      if (!group) {
        group = { label, items: [] };
        groups.push(group);
      }
      const reply = messages.slice(index + 1).find((x) => x.role === 'assistant')?.content;
      group.items.unshift({ index, text: m.content, reply, time });
    });
    return groups.reverse();
  }, [messages]);

  async function handleSend(textOverride?: string) {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;

    setMessages((prev) => [...prev, { role: 'user', content: text, created_at: new Date().toISOString() }]);
    setInput('');
    setSending(true);
    setNotice(null);

    try {
      await api.post('/api/agent-chat/message', { text });
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => {
        setStatus(null);
        setNotice('El asistente no respondió a tiempo. Revisa la configuración de DEEPSEEK_API_KEY en el servidor.');
      }, NO_REPLY_TIMEOUT_MS);
    } catch (err) {
      setNotice('Error al enviar el mensaje: ' + (err as Error).message);
    }
    setSending(false);
  }

  // Mientras se dicta, el texto reconocido va llenando el campo de mensaje.
  useEffect(() => {
    if (listening) setInput(dictation.interim ? `${dictation.text} ${dictation.interim}`.trim() : dictation.text);
  }, [listening, dictation.text, dictation.interim]);

  useEffect(() => {
    if (dictation.error) setNotice(dictation.error);
  }, [dictation.error]);

  // Texto transcrito desde la tarjeta del inicio.
  useEffect(() => {
    const draft = sessionStorage.getItem('assistant_draft');
    if (!draft) return;
    sessionStorage.removeItem('assistant_draft');
    setInput(draft);
    inputRef.current?.focus();
  }, []);

  function toggleVoice() {
    if (!dictation.supported) {
      // Sin reconocimiento en el navegador: el dictado del teclado del celular escribe en el campo.
      inputRef.current?.focus();
      setNotice('Toca el micrófono de tu teclado para dictar tu mensaje.');
      return;
    }
    if (listening) {
      dictation.stop();
      return;
    }
    setNotice(null);
    dictation.setText(input);
    dictation.start();
  }

  function applyTile(tile: (typeof TILES)[number]) {
    if (tile.id === 'voice') {
      toggleVoice();
      return;
    }
    setInput(tile.prompt);
    inputRef.current?.focus();
  }

  async function copyLastReply() {
    const last = [...messages].reverse().find((m) => m.role === 'assistant');
    if (!last) return;
    await navigator.clipboard.writeText(last.content).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(260px,360px)_1fr] gap-4 h-[calc(100vh-170px)] lg:h-[calc(100vh-150px)]">
      {/* Historial */}
      <section className="hidden lg:flex flex-col card p-5 overflow-hidden">
        <h2 className="text-2xl font-normal text-slate-900 mb-4">Historial</h2>
        <div className="flex-1 overflow-y-auto no-scrollbar space-y-6 pr-1">
          {history.length === 0 && (
            <div className="text-center mt-10">
              <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="muted">Tus conversaciones aparecerán aquí</p>
            </div>
          )}
          {history.map((group) => (
            <div key={group.label}>
              <h3 className="text-lg font-normal text-slate-700 mb-3">{group.label}</h3>
              <div className="space-y-3">
                {group.items.map((item, i) => (
                  <div
                    key={item.index}
                    className={`rounded-3xl p-3 border border-white ${
                      i === 0 && group.label === 'Hoy'
                        ? 'bg-gradient-to-b from-white/80 to-emerald-50/80'
                        : 'bg-white/55'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center shadow-sm shrink-0">
                        <Sparkles className="w-4 h-4 text-slate-700" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-slate-800 truncate">{item.text}</p>
                        <p className="text-[11px] text-slate-400">
                          {group.label} · {item.time.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                      <button
                        onClick={() => messageRefs.current[item.index]?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                        className="arrow-btn shrink-0"
                        aria-label="Ir al mensaje"
                      >
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                    </div>
                    {item.reply && (
                      <p className="mt-2 mx-1 rounded-2xl bg-white/80 px-3 py-2 text-xs text-slate-500 line-clamp-2">{item.reply}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Conversación */}
      <section className="relative flex flex-col glass-tint rounded-3xl overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-5">
          <span className="icon-btn">
            <Sparkles className="w-4 h-4" />
          </span>
          <h2 className="text-2xl font-normal text-slate-900">Nuevo chat</h2>
          <span className="w-10" />
        </div>

        {/* Acciones laterales (como en la captura) */}
        <div className="hidden md:flex absolute right-5 top-24 flex-col gap-3 z-10">
          <button onClick={() => inputRef.current?.focus()} className="icon-btn" title="Escribir">
            <PenLine className="w-4 h-4" />
          </button>
          <button onClick={copyLastReply} className="icon-btn" title="Copiar última respuesta">
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
          </button>
          <button onClick={() => setInput('')} className="icon-btn" title="Limpiar">
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 md:pr-20 pt-6 pb-4 space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-full bg-gradient-to-br from-indigo-200 via-pink-200 to-amber-100 ring-4 ring-white flex items-center justify-center text-xl font-medium text-slate-700 shadow-sm">
              {initials}
            </div>
            <div>
              <p className="text-xl md:text-2xl font-light text-slate-700">Hola, {firstName}!</p>
              <p className="text-xl md:text-2xl font-semibold text-slate-900">¿Cómo puedo ayudarte?</p>
            </div>
          </div>

          {messages.map((msg, i) =>
            msg.role === 'user' ? (
              <div
                key={i}
                ref={(el) => (messageRefs.current[i] = el)}
                className="ml-auto md:ml-16 max-w-xl rounded-3xl bg-white/75 border border-white px-5 py-4 text-sm text-slate-700 whitespace-pre-wrap shadow-sm fade-up"
              >
                {msg.content}
              </div>
            ) : (
              <div key={i} className="flex gap-3 items-start fade-up">
                <span className="w-10 h-10 rounded-full bg-ink text-white flex items-center justify-center shrink-0 shadow-float">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div className="flex-1 max-w-2xl rounded-3xl bg-white/60 border border-white px-5 py-4 text-sm leading-7 text-slate-800 whitespace-pre-wrap">
                  {msg.content}
                </div>
              </div>
            )
          )}

          {(sending || status) && (
            <div className="flex items-center gap-3 ml-14">
              <span className="flex gap-1.5">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: `${i * 120}ms` }} />
                ))}
              </span>
              {status && <span className="text-xs text-slate-500">{status}</span>}
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-2xl bg-apricot-soft/80 border border-white text-orange-800 text-sm p-3">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Tiles + input */}
        <div className="px-4 md:px-5 pb-4 pt-2">
          <div className="grid grid-cols-4 gap-2 md:gap-3 mb-3">
            {TILES.map((tile) => {
              const active = tile.id === 'voice' && listening;
              return (
                <button
                  key={tile.id}
                  onClick={() => applyTile(tile)}
                  className={`group rounded-3xl p-2 text-left bg-white/50 border border-white backdrop-blur-xl hover:bg-white/80 transition shadow-sm ${
                    active ? 'ring-2 ring-apricot' : ''
                  }`}
                >
                  <div
                    className={`hidden sm:flex h-16 md:h-20 rounded-2xl bg-gradient-to-br ${tile.gradient} items-center justify-center mb-2`}
                  >
                    <tile.icon className={`w-8 h-8 ${tile.iconColor} ${active ? 'animate-pulse' : ''} group-hover:scale-110 transition`} />
                  </div>
                  <div className="flex items-center gap-2 px-1 pb-1">
                    <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center shrink-0 shadow-sm">
                      <tile.icon className="w-3.5 h-3.5 text-slate-700" />
                    </span>
                    <span className="text-[11px] md:text-sm text-slate-700 leading-tight">
                      {tile.id === 'voice' && listening ? 'Escuchando…' : tile.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2 rounded-full bg-white/70 border border-white pl-5 pr-1.5 py-1.5 shadow-sm focus-within:ring-4 focus-within:ring-indigo-100"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Pregúntame lo que sea…"
              className="flex-1 bg-transparent outline-none text-sm text-slate-800 placeholder-slate-400"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="w-10 h-10 rounded-full bg-white border border-slate-100 shadow-sm flex items-center justify-center text-slate-700 hover:bg-ink hover:text-white transition disabled:opacity-40"
              aria-label="Enviar"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
