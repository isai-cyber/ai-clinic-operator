import { useEffect, useRef, useState } from 'react';
import { MailCheck, Mail } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';

/**
 * - Si la URL trae `?verify=<token>`, confirma el correo y muestra el resultado.
 * - Si hay sesión y el correo no está confirmado, muestra un aviso con "Reenviar".
 */
export function EmailVerification() {
  const { user, refreshProfile } = useAuth();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem('verify_banner_dismissed') === '1');
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [resendError, setResendError] = useState<string | null>(null);
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    const token = new URLSearchParams(window.location.search).get('verify');
    if (!token) return;
    handled.current = true;
    window.history.replaceState({}, '', window.location.pathname);
    api
      .post('/api/auth/verify-email', { token })
      .then(async () => {
        setResult({ ok: true, text: '¡Listo! Tu correo quedó confirmado.' });
        if (user) await refreshProfile();
      })
      .catch((err: Error) => setResult({ ok: false, text: err.message }));
  }, [user, refreshProfile]);

  async function resend() {
    setResendState('sending');
    setResendError(null);
    try {
      await api.post('/api/auth/resend-verification');
      setResendState('sent');
    } catch (err) {
      setResendError((err as Error).message);
      setResendState('error');
    }
  }

  const pill =
    'fixed top-4 left-1/2 -translate-x-1/2 z-50 glass-strong rounded-full pl-5 pr-2 py-2 flex items-center gap-3 shadow-float fade-up max-w-[95vw]';

  if (result) {
    return (
      <div className={pill}>
        <MailCheck className={`w-4 h-4 shrink-0 ${result.ok ? 'text-emerald-600' : 'text-red-600'}`} />
        <span className="text-sm text-slate-700">{result.text}</span>
        <button onClick={() => setResult(null)} className="btn-soft py-2">
          Cerrar
        </button>
      </div>
    );
  }

  if (!user || user.email_verified_at || dismissed) return null;

  return (
    <div className={pill}>
      <Mail className="w-4 h-4 shrink-0 text-slate-600" />
      <span className="text-sm text-slate-700">
        {resendState === 'sent'
          ? `Te enviamos un enlace a ${user.email}`
          : resendState === 'error'
            ? resendError
            : 'Confirma tu correo electrónico'}
      </span>
      {resendState !== 'sent' && (
        <button onClick={resend} disabled={resendState === 'sending'} className="btn-ink py-2 whitespace-nowrap">
          {resendState === 'sending' ? 'Enviando…' : 'Reenviar enlace'}
        </button>
      )}
      <button
        onClick={() => {
          sessionStorage.setItem('verify_banner_dismissed', '1');
          setDismissed(true);
        }}
        className="btn-soft py-2"
      >
        Cerrar
      </button>
    </div>
  );
}
