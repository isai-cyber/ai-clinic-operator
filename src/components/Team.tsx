import { useEffect, useState } from 'react';
import { UserPlus, Copy, Check, Trash2, Building2, ShieldCheck, ArrowUpRight, LogOut } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth, ROLE_LABELS, type Role } from '../contexts/AuthContext';

interface Member {
  id: string;
  email: string;
  full_name: string;
  specialty?: string;
  role: Role;
  joined_at: string;
  patient_count: number;
  today_appointments: number;
}

interface Invitation {
  id: string;
  email: string;
  role: Role;
  token: string;
  expires_at: string;
}

interface TeamData {
  members: Member[];
  invitations: Invitation[];
  seats: { used: number; limit: number; members: number };
  myRole: Role;
}

const ROLE_HELP: Record<Exclude<Role, 'owner'>, string> = {
  admin: 'Gestiona equipo y plan; ve toda la clínica',
  doctor: 'Ve sólo sus propios pacientes, citas e historias',
  assistant: 'Agenda y pacientes de la clínica; sin historias clínicas',
};

const ROLE_STYLE: Record<Role, string> = {
  owner: 'bg-ink text-white',
  admin: 'bg-violet-100 text-violet-700',
  doctor: 'bg-accent-soft text-accent',
  assistant: 'bg-apricot-soft text-orange-700',
};

function inviteLink(token: string) {
  return `${window.location.origin}/?invite=${token}`;
}

export function Team() {
  const { user, organization, canManage, refreshProfile, switchOrganization, organizations } = useAuth();
  const [data, setData] = useState<TeamData | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Exclude<Role, 'owner'>>('doctor');
  const [clinicName, setClinicName] = useState(organization?.name || '');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inviteNotice, setInviteNotice] = useState<string | null>(null);

  async function load() {
    try {
      setData(await api.get('/api/team'));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInviteNotice(null);
    try {
      const inv: Invitation & { email_sent?: boolean } = await api.post('/api/team/invitations', { email, role });
      setInviteNotice(
        inv.email_sent
          ? `Invitación enviada por correo a ${inv.email}. El enlace también se copió al portapapeles.`
          : 'No se pudo enviar el correo; el enlace se copió al portapapeles para que lo compartas.'
      );
      setEmail('');
      await load();
      await copy(inv.token);
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  async function copy(token: string) {
    await navigator.clipboard.writeText(inviteLink(token)).catch(() => {});
    setCopied(token);
    setTimeout(() => setCopied(null), 2000);
  }

  async function changeRole(memberId: string, newRole: Role) {
    try {
      await api.patch(`/api/team/members/${memberId}`, { role: newRole });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function removeMember(member: Member) {
    const self = member.id === user?.id;
    const msg = self
      ? `¿Salir de ${organization?.name}?`
      : `¿Quitar a ${member.full_name}? Sus pacientes y registros pasarán al dueño de la clínica.`;
    if (!confirm(msg)) return;
    try {
      await api.delete(`/api/team/members/${member.id}`);
      if (self) {
        const other = organizations.find((o) => o.id !== organization?.id);
        if (other) await switchOrganization(other.id);
        else await refreshProfile();
      } else await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function revoke(id: string) {
    await api.delete(`/api/team/invitations/${id}`).catch(() => {});
    load();
  }

  async function saveClinicName() {
    if (!clinicName.trim() || clinicName === organization?.name) return;
    try {
      await api.patch('/api/organizations/current', { name: clinicName });
      await refreshProfile();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!data) {
    return <div className="card p-8 text-center muted">{error || 'Cargando equipo…'}</div>;
  }

  const seatPct = Math.min(100, Math.round((data.seats.used / data.seats.limit) * 100));

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <div className="xl:col-span-8 card p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="section-title">Miembros</h3>
            <p className="muted">Cada miembro tiene su propio perfil, agenda e información.</p>
          </div>
          <span className="badge bg-white/80 text-slate-600">{data.members.length}</span>
        </div>
        <div className="space-y-2">
          {data.members.map((m) => {
            const editable = canManage && m.role !== 'owner' && m.id !== user?.id && !(m.role === 'admin' && data.myRole !== 'owner');
            return (
              <div key={m.id} className="flex flex-wrap items-center gap-3 rounded-3xl bg-white/60 border border-white p-3">
                <div className="w-11 h-11 rounded-full bg-gradient-to-br from-indigo-100 to-pink-100 flex items-center justify-center text-slate-700 font-medium">
                  {(m.full_name || m.email).replace(/^(Dr\.|Dra\.)\s*/i, '').split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-[160px]">
                  <p className="text-sm text-slate-900">
                    {m.full_name || m.email}
                    {m.id === user?.id && <span className="text-slate-400"> (tú)</span>}
                  </p>
                  <p className="text-xs text-slate-500">
                    {m.email} · {m.specialty || '—'}
                  </p>
                </div>
                <div className="hidden sm:flex gap-4 text-center">
                  <div>
                    <p className="text-lg font-light text-slate-900">{m.patient_count}</p>
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">pacientes</p>
                  </div>
                  <div>
                    <p className="text-lg font-light text-slate-900">{m.today_appointments}</p>
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">citas hoy</p>
                  </div>
                </div>
                {editable ? (
                  <select
                    value={m.role}
                    onChange={(e) => changeRole(m.id, e.target.value as Role)}
                    className="rounded-full bg-white border border-white px-3 py-1.5 text-xs text-slate-700 outline-none"
                  >
                    {(data.myRole === 'owner' ? ['admin', 'doctor', 'assistant'] : ['doctor', 'assistant']).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r as Role]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className={`badge ${ROLE_STYLE[m.role]}`}>{ROLE_LABELS[m.role]}</span>
                )}
                {(editable || (m.id === user?.id && m.role !== 'owner')) && (
                  <button
                    onClick={() => removeMember(m)}
                    className="icon-btn w-9 h-9 hover:text-red-600"
                    title={m.id === user?.id ? 'Salir de la clínica' : 'Quitar'}
                  >
                    {m.id === user?.id ? <LogOut className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {canManage && data.invitations.length > 0 && (
          <>
            <h4 className="text-sm font-medium text-slate-700 mt-6 mb-2">Invitaciones pendientes</h4>
            <div className="space-y-2">
              {data.invitations.map((inv) => (
                <div key={inv.id} className="flex items-center gap-3 rounded-full bg-white/50 border border-dashed border-slate-300 pl-4 pr-1.5 py-1.5">
                  <span className="flex-1 text-sm text-slate-700 truncate">{inv.email}</span>
                  <span className={`badge ${ROLE_STYLE[inv.role]}`}>{ROLE_LABELS[inv.role]}</span>
                  <span className="hidden sm:inline text-xs text-slate-400">
                    vence {new Date(inv.expires_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}
                  </span>
                  <button onClick={() => copy(inv.token)} className="icon-btn w-9 h-9" title="Copiar enlace">
                    {copied === inv.token ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                  <button onClick={() => revoke(inv.id)} className="icon-btn w-9 h-9 hover:text-red-600" title="Revocar">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="xl:col-span-4 flex flex-col gap-4">
        <div className="card p-5">
          <div className="flex items-center gap-3 mb-4">
            <span className="w-10 h-10 rounded-full bg-ink text-white flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </span>
            <div>
              <h3 className="section-title">Clínica</h3>
              <p className="muted">Espacio de trabajo compartido</p>
            </div>
          </div>
          {canManage ? (
            <div className="flex gap-2">
              <input className="field py-2.5" value={clinicName} onChange={(e) => setClinicName(e.target.value)} onBlur={saveClinicName} />
            </div>
          ) : (
            <p className="text-lg text-slate-900">{organization?.name}</p>
          )}
          <div className="mt-5">
            <div className="flex justify-between text-xs text-slate-500 mb-1.5">
              <span>Usuarios del plan</span>
              <span>
                {data.seats.used} / {data.seats.limit}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-white/80 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-apricot to-orange-400" style={{ width: `${seatPct}%` }} />
            </div>
          </div>
        </div>

        {canManage ? (
          <form onSubmit={invite} className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="section-title">Invitar miembro</h3>
              <UserPlus className="w-5 h-5 text-slate-400" />
            </div>
            <input
              type="email"
              required
              className="field"
              placeholder="correo@clinica.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <div className="grid grid-cols-3 gap-2">
              {(['doctor', 'assistant', 'admin'] as const)
                .filter((r) => r !== 'admin' || data.myRole === 'owner')
                .map((r) => (
                  <button
                    type="button"
                    key={r}
                    onClick={() => setRole(r)}
                    className={`chip justify-center ${role === r ? 'chip-active' : ''}`}
                  >
                    {ROLE_LABELS[r]}
                  </button>
                ))}
            </div>
            <p className="text-xs text-slate-500 flex gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              {ROLE_HELP[role]}
            </p>
            {error && <p className="text-xs text-red-600">{error}</p>}
            {inviteNotice && <p className="text-xs text-emerald-700">{inviteNotice}</p>}
            <button disabled={busy} className="btn-ink w-full py-3">
              Enviar invitación
              <ArrowUpRight className="w-4 h-4" />
            </button>
            <p className="text-[11px] text-slate-400 text-center">Se envía por correo y el enlace se copia al portapapeles. Vence en 7 días.</p>
          </form>
        ) : (
          <div className="card p-5">
            <h3 className="section-title mb-2">Tu acceso</h3>
            <p className="muted">
              Sólo el dueño o un administrador pueden invitar miembros o cambiar roles.
            </p>
            {error && <p className="text-xs text-red-600 mt-2">{error}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
