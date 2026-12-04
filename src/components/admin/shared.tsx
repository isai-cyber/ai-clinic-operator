import type { ReactNode } from 'react';

export function Kpi({ label, value, hint, tint = 'from-white to-white' }: { label: string; value: ReactNode; hint?: string; tint?: string }) {
  return (
    <div className={`card p-5 bg-gradient-to-br ${tint}`}>
      <p className="muted">{label}</p>
      <p className="mt-2 text-3xl font-light text-slate-900">{value}</p>
      {hint && <p className="text-xs text-slate-400 mt-1">{hint}</p>}
    </div>
  );
}

export const PLAN_LABEL: Record<string, string> = { free: 'Gratis', monthly: 'Mensual', yearly: 'Anual' };

export const PLAN_STYLE: Record<string, string> = {
  free: 'bg-white/80 text-slate-500',
  monthly: 'bg-accent-soft text-accent',
  yearly: 'bg-apricot-soft text-orange-700',
};

export function fmtDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
}

export function money(n: number) {
  return n.toLocaleString('es-MX', { style: 'currency', currency: 'USD' });
}
