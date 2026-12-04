import { useEffect, useState } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, Tooltip, PieChart, Pie, Cell } from 'recharts';
import { api } from '../../lib/api';
import { Kpi, PLAN_LABEL, PLAN_STYLE, money, fmtDate } from './shared';
import { ROLE_LABELS, type Role } from '../../contexts/AuthContext';

interface Overview {
  totals: Record<string, number>;
  mrr: number;
  plans: { plan: string; status: string; count: number }[];
  signups: { month: string; users: number; organizations: number }[];
  topClinics: { id: string; name: string; plan: string; status: string; members: number; patients: number; appointments_30d: number }[];
  recentUsers: { id: string; email: string; full_name?: string; created_at: string; organization?: string }[];
  roles: { role: Role; count: number }[];
}

const PLAN_COLORS: Record<string, string> = { free: '#d4d0de', monthly: '#3b82f6', yearly: '#ff9f5a' };

export function AdminOverview() {
  const [data, setData] = useState<Overview | null>(null);

  useEffect(() => {
    api.get('/api/admin/overview').then(setData).catch(console.error);
  }, []);

  if (!data) return <div className="card p-8 text-center muted">Cargando métricas…</div>;
  const t = data.totals;
  const planAgg = Object.entries(
    data.plans.reduce<Record<string, number>>((acc, p) => {
      const key = p.status === 'active' ? p.plan : 'free';
      acc[key] = (acc[key] || 0) + p.count;
      return acc;
    }, {})
  ).map(([plan, count]) => ({ plan, count }));
  const paying = planAgg.filter((p) => p.plan !== 'free').reduce((s, p) => s + p.count, 0);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <div className="xl:col-span-12 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label="MRR estimado" value={money(data.mrr)} hint={`${paying} clínica(s) de pago`} tint="from-amber-50 to-white" />
        <Kpi label="Clínicas" value={t.organizations} hint={`${t.suspended} suspendida(s)`} tint="from-indigo-50 to-white" />
        <Kpi label="Usuarios" value={t.users} hint={`${t.active_users_30d} activos · ${t.new_users_30d} nuevos (30 d)`} tint="from-sky-50 to-white" />
        <Kpi label="Citas este mes" value={t.appointments_month} hint={`${t.patients} pacientes · ${t.ai_messages_30d} msgs IA`} tint="from-emerald-50 to-white" />
      </div>

      <div className="xl:col-span-8 card p-5">
        <div className="flex items-center justify-between">
          <h3 className="section-title">Crecimiento</h3>
          <div className="flex gap-3 text-xs text-slate-500">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-accent" />Usuarios</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-apricot" />Clínicas</span>
          </div>
        </div>
        <div className="h-60 mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.signups.map((s) => ({ ...s, label: new Date(`${s.month}-15`).toLocaleDateString('es-MX', { month: 'short' }) }))}>
              <defs>
                <linearGradient id="gUsers" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gOrgs" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ff9f5a" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#ff9f5a" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <Tooltip contentStyle={{ borderRadius: 16, border: 'none', boxShadow: '0 10px 30px -10px rgba(0,0,0,.2)' }} />
              <Area type="monotone" dataKey="users" name="Usuarios" stroke="#3b82f6" strokeWidth={2} fill="url(#gUsers)" />
              <Area type="monotone" dataKey="organizations" name="Clínicas" stroke="#ff9f5a" strokeWidth={2} fill="url(#gOrgs)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="xl:col-span-4 card p-5">
        <h3 className="section-title">Planes activos</h3>
        <div className="relative h-44 mt-2">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={planAgg} dataKey="count" nameKey="plan" innerRadius="66%" outerRadius="95%" paddingAngle={3} stroke="none" cornerRadius={8}>
                {planAgg.map((p) => (
                  <Cell key={p.plan} fill={PLAN_COLORS[p.plan]} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-3xl font-light text-slate-900">{t.organizations}</span>
            <span className="text-xs text-slate-500">clínicas</span>
          </div>
        </div>
        <div className="mt-3 space-y-1.5">
          {planAgg.map((p) => (
            <div key={p.plan} className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: PLAN_COLORS[p.plan] }} />
                {PLAN_LABEL[p.plan]}
              </span>
              <span className="text-slate-900">{p.count}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 pt-4 border-t border-white/80 flex flex-wrap gap-2">
          {data.roles.map((r) => (
            <span key={r.role} className="badge bg-white/80 text-slate-600">
              {ROLE_LABELS[r.role]}: {r.count}
            </span>
          ))}
        </div>
      </div>

      <div className="xl:col-span-7 card p-5">
        <h3 className="section-title mb-3">Clínicas más activas (30 días)</h3>
        <div className="space-y-2">
          {data.topClinics.map((c, i) => (
            <div key={c.id} className="flex items-center gap-3 rounded-full bg-white/60 border border-white pl-2 pr-4 py-2">
              <span className="w-8 h-8 rounded-full bg-ink text-white text-xs flex items-center justify-center">{i + 1}</span>
              <span className="flex-1 text-sm text-slate-800 truncate">{c.name}</span>
              <span className={`badge ${PLAN_STYLE[c.plan]}`}>{PLAN_LABEL[c.plan]}</span>
              <span className="hidden sm:inline text-xs text-slate-500 w-24 text-right">{c.members} miembros</span>
              <span className="text-xs text-slate-500 w-20 text-right">{c.appointments_30d} citas</span>
            </div>
          ))}
        </div>
      </div>

      <div className="xl:col-span-5 card p-5">
        <h3 className="section-title mb-3">Registros recientes</h3>
        <div className="space-y-3">
          {data.recentUsers.map((u) => (
            <div key={u.id} className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-100 to-pink-100 flex items-center justify-center text-xs text-slate-700">
                {(u.full_name || u.email).slice(0, 2).toUpperCase()}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm text-slate-800 truncate">{u.full_name || u.email}</span>
                <span className="block text-xs text-slate-500 truncate">{u.organization || 'Sin clínica'}</span>
              </span>
              <span className="text-xs text-slate-400">{fmtDate(u.created_at)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
