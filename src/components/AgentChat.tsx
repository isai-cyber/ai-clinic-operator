import { useState, useEffect, useRef } from 'react';
import { Bot, Send, User, AlertCircle } from 'lucide-react';
import { api, streamEvents } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  pending?: boolean;
}

const NO_REPLY_TIMEOUT_MS = 20_000;

export function AgentChat() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!user) return;

    api
      .get('/api/agent-chat/history')
      .then((rows: { role: 'user' | 'assistant'; content: string }[]) =>
        setMessages(rows.map((r) => ({ role: r.role, content: r.content })))
      )
      .catch((err) => console.error('Failed to load chat history:', err));

    const unsubscribe = streamEvents(
      '/api/agent-chat/stream',
      (event) => {
        if (event.type === 'reply' && typeof event.text === 'string') {
          if (timeoutRef.current) clearTimeout(timeoutRef.current);
          setNotice(null);
          setMessages((prev) => [...prev, { role: 'assistant', content: event.text as string }]);
        }
      },
      (err) => console.error('Agent stream error:', err)
    );

    return unsubscribe;
  }, [user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function handleSend() {
    const text = input.trim();
    if (!text || sending) return;

    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    setInput('');
    setSending(true);
    setNotice(null);

    try {
      await api.post('/api/agent-chat/message', { text });
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => {
        setNotice(
          'El asistente no respondió a tiempo. Es probable que aún no tengas un proveedor de IA (Claude u OpenCode) configurado en NanoClaw.'
        );
      }, NO_REPLY_TIMEOUT_MS);
    } catch (err) {
      setNotice('Error al enviar el mensaje: ' + (err as Error).message);
    }
    setSending(false);
  }

  return (
    <div className="flex flex-col h-[calc(100vh-180px)] bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      <div className="flex items-center gap-3 p-4 lg:p-5 border-b border-slate-100 bg-gradient-to-r from-blue-500 to-green-500">
        <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
          <Bot className="w-5 h-5 text-white" />
        </div>
        <div>
          <h3 className="font-bold text-white">Asistente Clínico IA</h3>
          <p className="text-xs text-blue-50/90">Impulsado por NanoClaw</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-4">
        {messages.length === 0 && (
          <div className="text-center text-slate-400 mt-10">
            <Bot className="w-10 h-10 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Pregúntale algo a tu asistente clínico</p>
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {msg.role === 'assistant' && (
              <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-green-500 rounded-lg flex items-center justify-center flex-shrink-0">
                <Bot className="w-4 h-4 text-white" />
              </div>
            )}
            <div
              className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap ${
                msg.role === 'user' ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-800'
              }`}
            >
              {msg.content}
            </div>
            {msg.role === 'user' && (
              <div className="w-8 h-8 bg-slate-200 rounded-lg flex items-center justify-center flex-shrink-0">
                <User className="w-4 h-4 text-slate-600" />
              </div>
            )}
          </div>
        ))}
        {notice && (
          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl p-3">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="p-4 border-t border-slate-100 flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          placeholder="Escribe tu mensaje..."
          className="flex-1 bg-slate-100 rounded-xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-400"
        />
        <button
          onClick={handleSend}
          disabled={sending || !input.trim()}
          className="bg-gradient-to-r from-blue-500 to-green-500 text-white rounded-xl px-4 py-2.5 disabled:opacity-50 hover:shadow-lg transition-all"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
