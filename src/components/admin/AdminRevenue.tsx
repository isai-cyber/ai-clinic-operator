import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { Kpi, PLAN_LABEL, PLAN_STYLE, fmtDate, money } from './shared';

interface Revenue {
  mrr: number;
  arr: number;
  byPlan: { plan: string; active: number }[];
  expiringSoon: { organization_id: string; organization: string; plan: string; current_period_end: string }[];
  subscriptions: {
    organization_id: string;
    organization: string;
    payer?: string;
    plan: string;
    status: string;
    seats: number;
    current_period_end?: string;
    updated_at: string;
  }[];
}

export function AdminRevenue() {
  const [data, setData] = useState<Revenue | null>(null);
  useEffect(() => {
    api.get('/api/admin/revenue').then(setData).catch(console.error);
  }, []);
  if (!data) return <div className="card p-8 text-center muted">Cargando…</div>;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <div className="xl:col-span-12 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label="MRR" value={money(data.mrr)} tint="from-amber-50 to-white" />
        <Kpi label="ARR" value={money(data.arr)} tint="from-emerald-50 to-white" />
        {data.byPlan.map((p) => (
          <Kpi key={p.plan} label={`Plan ${PLAN_LABEL[p.plan]}`} value={p.active} hint="clínicas activas" />
        ))}
      </div>
      <div className="xl:col-span-8 card p-5 overflow-x-auto">
        <h3 className="section-title mb-3">Suscripciones</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
              <th className="pb-2 font-normal">Clínica</th>
              <th className="pb-2 font-normal">Plan</th>
              <th className="pb-2 font-normal">Estado</th>
              <th className="pb-2 font-normal text-right">Vence</th>
            </tr>
          </thead>
          <tbody>
            {data.subscriptions.map((s) => (
              <tr key={s.organization_id} className="border-t border-white/80">
                <td className="py-3">
                  <p className="text-slate-900">{s.organization}</p>
                  <p className="text-xs text-slate-500">{s.payer}</p>
                </td>
                <td className="py-3">
                  <span className={`badge ${PLAN_STYLE[s.plan]}`}>{PLAN_LABEL[s.plan]}</span>
                </td>
                <td className="py-3 capitalize text-slate-600">{s.status}</td>
                <td className="py-3 text-right text-slate-600">{fmtDate(s.current_period_end)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.subscriptions.length === 0 && <p className="muted text-center py-8">Aún no hay suscripciones</p>}
      </div>
      <div className="xl:col-span-4 card p-5">
        <h3 className="section-title mb-3">Vencen en 14 días</h3>
        {data.expiringSoon.length === 0 && <p className="muted">Ninguna por ahora</p>}
        <div className="space-y-2">
          {data.expiringSoon.map((s) => (
            <div key={s.organization_id} className="flex items-center justify-between rounded-full bg-white/60 border border-white px-4 py-2 text-sm">
              <span className="truncate">{s.organization}</span>
              <span className="text-xs text-orange-600">{fmtDate(s.current_period_end)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
