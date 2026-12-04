import { useEffect, useState } from 'react';
import { Search, X, Ban, CheckCircle2, ArrowUpRight, Gift } from 'lucide-react';
import { api } from '../../lib/api';
import { ROLE_LABELS, type Role } from '../../contexts/AuthContext';
import { PLAN_LABEL, PLAN_STYLE, fmtDate } from './shared';

interface ClinicModule {
  id: string;
  name: string;
  description: string;
  core: boolean;
}

interface Org {
  id: string;
  name: string;
  status: 'active' | 'suspended';
  features: Record<string, boolean>;
  created_at: string;
  owner_email: string;
  owner_name?: string;
  plan: string;
  subscription_status: string;
  current_period_end?: string;
  members: number;
  patients: number;
  appointments: number;
}

interface OrgDetail {
  organization: Org;
  members: { id: string; email: string; full_name?: string; role: Role; last_login_at?: string; patients: number; disabled_at?: string }[];
  usage: { month: string; appointments: number; patients: number }[];
  modules: ClinicModule[];
}

export function AdminOrganizations() {
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [modules, setModules] = useState<ClinicModule[]>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<OrgDetail | null>(null);
  const [grant, setGrant] = useState({ plan: 'monthly', days: 30 });
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status) params.set('status', status);
    const data = await api.get(`/api/admin/organizations?${params}`);
    setOrgs(data.organizations);
    setModules(data.modules);
  }

  useEffect(() => {
    const h = setTimeout(() => load().catch(console.error), 250);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status]);

  async function open(id: string) {
    setMsg(null);
    setSelected(await api.get(`/api/admin/organizations/${id}`));
  }

  async function update(body: object) {
    if (!selected) return;
    await api.patch(`/api/admin/organizations/${selected.organization.id}`, body);
    await open(selected.organization.id);
    load();
  }

  async function grantPlan() {
    if (!selected) return;
    try {
      const r = await api.post(`/api/admin/organizations/${selected.organization.id}/subscription`, grant);
      setMsg(`Plan ${PLAN_LABEL[r.plan]} activo${r.current_period_end ? ` hasta ${fmtDate(r.current_period_end)}` : ''}`);
      await open(selected.organization.id);
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <div className={`${selected ? 'xl:col-span-7' : 'xl:col-span-12'} card p-5`}>
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <div className="flex items-center gap-2 rounded-full bg-white/70 border border-white px-4 py-2 flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar clínica o dueño…" className="bg-transparent outline-none text-sm flex-1" />
          </div>
          {[
            ['', 'Todas'],
            ['active', 'Activas'],
            ['suspended', 'Suspendidas'],
          ].map(([v, l]) => (
            <button key={v} onClick={() => setStatus(v)} className={`chip ${status === v ? 'chip-active' : ''}`}>
              {l}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                <th className="pb-2 font-normal">Clínica</th>
                <th className="pb-2 font-normal">Plan</th>
                <th className="pb-2 font-normal text-right">Miembros</th>
                <th className="pb-2 font-normal text-right hidden md:table-cell">Pacientes</th>
                <th className="pb-2 font-normal text-right hidden md:table-cell">Citas</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {orgs.map((o) => (
                <tr key={o.id} className={`border-t border-white/80 ${selected?.organization.id === o.id ? 'bg-white/60' : ''}`}>
                  <td className="py-3 pr-2">
                    <p className="text-slate-900 flex items-center gap-2">
                      {o.name}
                      {o.status === 'suspended' && <span className="badge bg-red-100 text-red-600">Suspendida</span>}
                    </p>
                    <p className="text-xs text-slate-500">{o.owner_email}</p>
                  </td>
                  <td className="py-3">
                    <span className={`badge ${PLAN_STYLE[o.plan]}`}>{PLAN_LABEL[o.plan]}</span>
                  </td>
                  <td className="py-3 text-right">{o.members}</td>
                  <td className="py-3 text-right hidden md:table-cell">{o.patients}</td>
                  <td className="py-3 text-right hidden md:table-cell">{o.appointments}</td>
                  <td className="py-3 text-right">
                    <button onClick={() => open(o.id)} className="arrow-btn" aria-label="Detalle">
                      <ArrowUpRight className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {orgs.length === 0 && <p className="muted text-center py-8">Sin clínicas</p>}
        </div>
      </div>

      {selected && (
        <div className="xl:col-span-5 card p-5 space-y-5 fade-up">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-2xl font-normal text-slate-900">{selected.organization.name}</h3>
              <p className="muted">
                Desde {fmtDate(selected.organization.created_at)} · {PLAN_LABEL[selected.organization.plan]}
                {selected.organization.current_period_end ? ` hasta ${fmtDate(selected.organization.current_period_end)}` : ''}
              </p>
            </div>
            <button onClick={() => setSelected(null)} className="icon-btn w-9 h-9">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-stretch gap-2 h-24">
            {selected.usage.map((u) => {
              const max = Math.max(1, ...selected.usage.map((x) => x.appointments));
              return (
                <div key={u.month} className="flex-1 h-full flex flex-col items-center gap-1">
                  <div className="flex-1 w-full flex items-end">
                    <div className="w-full rounded-xl bg-ink/85" style={{ height: `${Math.max(6, (u.appointments / max) * 100)}%` }} title={`${u.appointments} citas`} />
                  </div>
                  <span className="text-[10px] text-slate-400">{new Date(`${u.month}-15`).toLocaleDateString('es-MX', { month: 'short' })}</span>
                </div>
              );
            })}
          </div>

          <div>
            <h4 className="label">Módulos habilitados</h4>
            <div className="space-y-2">
              {modules.map((m) => {
                const on = selected.organization.features[m.id] !== false;
                return (
                  <label key={m.id} className={`flex items-center gap-3 rounded-2xl bg-white/60 border border-white px-3 py-2.5 ${m.core ? 'opacity-60' : 'cursor-pointer'}`}>
                    <span className="flex-1">
                      <span className="block text-sm text-slate-800">{m.name}</span>
                      <span className="block text-xs text-slate-500">{m.core ? 'Módulo base' : m.description}</span>
                    </span>
                    <button
                      type="button"
                      disabled={m.core}
                      onClick={() => update({ features: { [m.id]: !on } })}
                      className={`relative w-11 h-6 rounded-full transition ${on ? 'bg-ink' : 'bg-slate-300'}`}
                      aria-label={`${on ? 'Desactivar' : 'Activar'} ${m.name}`}
                    >
                      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
                    </button>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <h4 className="label">Asignar plan manualmente</h4>
            <div className="flex gap-2">
              <select value={grant.plan} onChange={(e) => setGrant({ ...grant, plan: e.target.value })} className="field py-2.5">
                <option value="monthly">Mensual</option>
                <option value="yearly">Anual</option>
                <option value="free">Gratis</option>
              </select>
              <input type="number" min={1} value={grant.days} onChange={(e) => setGrant({ ...grant, days: Number(e.target.value) })} className="field py-2.5 w-24" />
              <button onClick={grantPlan} className="btn-ink shrink-0">
                <Gift className="w-4 h-4" />
                Aplicar
              </button>
            </div>
            {msg && <p className="text-xs text-slate-500 mt-2">{msg}</p>}
          </div>

          <div>
            <h4 className="label">Miembros ({selected.members.length})</h4>
            <div className="space-y-1.5">
              {selected.members.map((m) => (
                <div key={m.id} className="flex items-center justify-between text-sm">
                  <span className="truncate text-slate-700">{m.full_name || m.email}</span>
                  <span className="text-xs text-slate-500 shrink-0">
                    {ROLE_LABELS[m.role]} · {m.patients} pac.
                  </span>
                </div>
              ))}
            </div>
          </div>

          {selected.organization.status === 'active' ? (
            <button onClick={() => confirm('¿Suspender esta clínica? Sus miembros perderán acceso.') && update({ status: 'suspended' })} className="btn-soft w-full text-red-600">
              <Ban className="w-4 h-4" />
              Suspender clínica
            </button>
          ) : (
            <button onClick={() => update({ status: 'active' })} className="btn-ink w-full">
              <CheckCircle2 className="w-4 h-4" />
              Reactivar clínica
            </button>
          )}
        </div>
      )}
    </div>
  );
}
