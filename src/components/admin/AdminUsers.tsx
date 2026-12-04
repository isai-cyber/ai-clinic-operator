import { useEffect, useState } from 'react';
import { Search, Crown, Ban, CheckCircle2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth, ROLE_LABELS, type Role } from '../../contexts/AuthContext';
import { fmtDate } from './shared';

interface AdminUser {
  id: string;
  email: string;
  full_name?: string;
  specialty?: string;
  is_superadmin: boolean;
  disabled_at?: string | null;
  last_login_at?: string | null;
  created_at: string;
  organizations: { id: string; name: string; role: Role }[];
}

export function AdminUsers() {
  const { user } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (role) params.set('role', role);
    setUsers(await api.get(`/api/admin/users?${params}`));
  }

  useEffect(() => {
    const h = setTimeout(() => load().catch(console.error), 250);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, role]);

  async function update(id: string, body: object) {
    setError(null);
    try {
      await api.patch(`/api/admin/users/${id}`, body);
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="flex items-center gap-2 rounded-full bg-white/70 border border-white px-4 py-2 flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o correo…" className="bg-transparent outline-none text-sm flex-1" />
        </div>
        {[
          ['', 'Todos'],
          ['owner', 'Dueños'],
          ['doctor', 'Doctores'],
          ['assistant', 'Asistentes'],
          ['superadmin', 'Súper admins'],
        ].map(([v, l]) => (
          <button key={v} onClick={() => setRole(v)} className={`chip ${role === v ? 'chip-active' : ''}`}>
            {l}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
      <div className="space-y-2">
        {users.map((u) => (
          <div key={u.id} className={`flex flex-wrap items-center gap-3 rounded-3xl bg-white/60 border border-white p-3 ${u.disabled_at ? 'opacity-60' : ''}`}>
            <span className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-100 to-pink-100 flex items-center justify-center text-xs text-slate-700">
              {(u.full_name || u.email).replace(/^(Dr\.|Dra\.)\s*/i, '').slice(0, 2).toUpperCase()}
            </span>
            <div className="flex-1 min-w-[180px]">
              <p className="text-sm text-slate-900 flex items-center gap-2">
                {u.full_name || u.email}
                {u.is_superadmin && <Crown className="w-3.5 h-3.5 text-orange-500" />}
                {u.disabled_at && <span className="badge bg-red-100 text-red-600">Desactivado</span>}
              </p>
              <p className="text-xs text-slate-500">
                {u.email} · último acceso {fmtDate(u.last_login_at)}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 max-w-xs">
              {u.organizations.map((o) => (
                <span key={o.id} className="badge bg-white/90 text-slate-600">
                  {o.name} · {ROLE_LABELS[o.role]}
                </span>
              ))}
            </div>
            {u.id !== user?.id && (
              <div className="flex gap-2">
                <button
                  onClick={() => update(u.id, { is_superadmin: !u.is_superadmin })}
                  className={`icon-btn w-9 h-9 ${u.is_superadmin ? 'text-orange-500' : ''}`}
                  title={u.is_superadmin ? 'Quitar súper admin' : 'Hacer súper admin'}
                >
                  <Crown className="w-4 h-4" />
                </button>
                <button
                  onClick={() => update(u.id, { disabled: !u.disabled_at })}
                  className="icon-btn w-9 h-9"
                  title={u.disabled_at ? 'Reactivar cuenta' : 'Desactivar cuenta'}
                >
                  {u.disabled_at ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Ban className="w-4 h-4 text-red-500" />}
                </button>
              </div>
            )}
          </div>
        ))}
        {users.length === 0 && <p className="muted text-center py-8">Sin usuarios</p>}
      </div>
    </div>
  );
}
