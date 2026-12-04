import { useEffect, useState } from 'react';
import { Sparkles, ArrowUp, Users, CalendarDays, ShieldCheck, Building2, Mail } from 'lucide-react';
import { useAuth, ROLE_LABELS, type Role } from '../contexts/AuthContext';
import { api } from '../lib/api';

interface InvitePreview {
  email: string;
  role: Role;
  organization_name: string;
}

export function AuthPage() {
  const { signIn, signUp } = useAuth();
  const inviteToken = new URLSearchParams(window.location.search).get('invite');
  const [mode, setMode] = useState<'login' | 'register'>(inviteToken ? 'register' : 'login');
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [form, setForm] = useState({ email: '', password: '', fullName: '', specialty: 'Medicina General', clinicName: '' });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!inviteToken) return;
    api
      .get(`/api/auth/invite/${inviteToken}`)
      .then((data: InvitePreview) => {
        setInvite(data);
        setForm((f) => ({ ...f, email: data.email }));
      })
      .catch(() => setError('La invitación no es válida o ya expiró'));
  }, [inviteToken]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const result =
      mode === 'login'
        ? await signIn(form.email, form.password)
        : await signUp({
            email: form.email,
            password: form.password,
            fullName: form.fullName,
            specialty: form.specialty,
            clinicName: invite ? undefined : form.clinicName,
            inviteToken: invite ? inviteToken! : undefined,
          });
    if (result.error) setError(result.error);
    else if (invite) window.history.replaceState({}, '', window.location.pathname);
    setLoading(false);
  }

  return (
    <div className="min-h-screen p-3 lg:p-6 flex">
      <div className="flex-1 grid lg:grid-cols-2 gap-4 max-w-6xl mx-auto w-full">
        {/* Presentación */}
        <section className="hidden lg:flex flex-col glass-tint rounded-[40px] p-10 relative overflow-hidden">
          <span className="icon-btn">
            <Sparkles className="w-4 h-4" />
          </span>
          <div className="mt-auto">
            <p className="text-3xl font-light text-slate-600">Tu clínica,</p>
            <h1 className="text-5xl font-semibold text-slate-900 leading-tight">operada con IA.</h1>
            <p className="mt-4 max-w-md text-slate-500">
              Micro SaaS para consultorios y clínicas: cada profesional con su propia información, agenda y asistente
              clínico, todos bajo un mismo espacio de trabajo.
            </p>
          </div>
          <div className="mt-10 grid grid-cols-3 gap-3">
            {[
              { icon: Users, label: 'Multiusuario', tint: 'from-indigo-100' },
              { icon: CalendarDays, label: 'Agenda', tint: 'from-amber-100' },
              { icon: ShieldCheck, label: 'Datos aislados', tint: 'from-emerald-100' },
            ].map((f) => (
              <div key={f.label} className="rounded-3xl bg-white/50 border border-white p-2">
                <div className={`h-20 rounded-2xl bg-gradient-to-br ${f.tint} to-white flex items-center justify-center`}>
                  <f.icon className="w-7 h-7 text-slate-700" />
                </div>
                <p className="text-sm text-slate-700 px-1 pt-2 pb-1">{f.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Formulario */}
        <section className="glass-strong rounded-[40px] p-6 sm:p-10 flex flex-col justify-center">
          <div className="max-w-sm w-full mx-auto">
            <div className="lg:hidden icon-btn mb-6">
              <Sparkles className="w-4 h-4" />
            </div>
            <p className="text-2xl font-light text-slate-600">{mode === 'login' ? '¡Hola de nuevo!' : 'Bienvenido'}</p>
            <h2 className="text-3xl font-semibold text-slate-900 mb-6">
              {mode === 'login' ? 'Inicia sesión' : invite ? 'Únete a tu equipo' : 'Crea tu clínica'}
            </h2>

            {invite && (
              <div className="mb-5 flex items-center gap-3 rounded-3xl bg-white/80 border border-white p-3">
                <span className="w-10 h-10 rounded-full bg-ink text-white flex items-center justify-center">
                  <Mail className="w-4 h-4" />
                </span>
                <p className="text-sm text-slate-600">
                  Te invitaron a <strong className="text-slate-900">{invite.organization_name}</strong> como{' '}
                  {ROLE_LABELS[invite.role].toLowerCase()}.
                </p>
              </div>
            )}

            <div className="flex gap-1 rounded-full bg-white/70 border border-white p-1 mb-6">
              {(['login', 'register'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    setError(null);
                  }}
                  className={`flex-1 rounded-full py-2 text-sm transition ${mode === m ? 'bg-ink text-white' : 'text-slate-600'}`}
                >
                  {m === 'login' ? 'Entrar' : 'Registrarse'}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'register' && (
                <>
                  <input
                    required
                    className="field"
                    placeholder="Nombre completo (ej. Dra. Ana López)"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  />
                  <input
                    className="field"
                    placeholder="Especialidad"
                    value={form.specialty}
                    onChange={(e) => setForm({ ...form, specialty: e.target.value })}
                  />
                  {!invite && (
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        className="field pl-10"
                        placeholder="Nombre de tu clínica o consultorio"
                        value={form.clinicName}
                        onChange={(e) => setForm({ ...form, clinicName: e.target.value })}
                      />
                    </div>
                  )}
                </>
              )}
              <input
                required
                type="email"
                className="field"
                placeholder="Correo electrónico"
                value={form.email}
                readOnly={!!invite && mode === 'register'}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
              <input
                required
                type="password"
                minLength={mode === 'register' ? 8 : undefined}
                className="field"
                placeholder={mode === 'register' ? 'Contraseña (mín. 8 caracteres)' : 'Contraseña'}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              {error && <p className="text-sm text-red-600 px-1">{error}</p>}
              <button disabled={loading} className="btn-ink w-full py-3.5 mt-2">
                {loading ? (
                  <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    {mode === 'login' ? 'Entrar' : 'Crear cuenta'}
                    <ArrowUp className="w-4 h-4 rotate-45" />
                  </>
                )}
              </button>
            </form>
            {invite && mode === 'login' && (
              <p className="text-xs text-slate-500 mt-4 text-center">
                ¿Ya tienes cuenta? Inicia sesión y acepta la invitación desde el aviso inferior.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
