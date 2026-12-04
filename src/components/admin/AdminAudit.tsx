import { useEffect, useState } from 'react';
import { api } from '../../lib/api';

interface Entry {
  id: string;
  action: string;
  target_type: string;
  target_id: string;
  details: Record<string, unknown>;
  admin_email?: string;
  created_at: string;
}

const ACTION_LABEL: Record<string, string> = {
  'organization.update': 'Clínica actualizada',
  'subscription.grant': 'Plan asignado',
  'user.update': 'Usuario actualizado',
};

export function AdminAudit() {
  const [entries, setEntries] = useState<Entry[]>([]);
  useEffect(() => {
    api.get('/api/admin/audit').then(setEntries).catch(console.error);
  }, []);

  return (
    <div className="card p-5">
      <h3 className="section-title mb-4">Bitácora de acciones</h3>
      {entries.length === 0 && <p className="muted">Sin acciones registradas</p>}
      <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-1 before:bottom-1 before:w-px before:bg-white">
        {entries.map((e) => (
          <div key={e.id} className="relative">
            <span className="absolute -left-[21px] top-1.5 w-3 h-3 rounded-full bg-ink ring-4 ring-white/80" />
            <p className="text-sm text-slate-900">{ACTION_LABEL[e.action] || e.action}</p>
            <p className="text-xs text-slate-500">
              {e.admin_email} · {new Date(e.created_at).toLocaleString('es-MX')}
            </p>
            <code className="mt-1 block text-[11px] text-slate-500 bg-white/60 rounded-xl px-2 py-1 overflow-x-auto">
              {JSON.stringify(Object.fromEntries(Object.entries(e.details).filter(([, v]) => v !== undefined && v !== null)))}
            </code>
          </div>
        ))}
      </div>
    </div>
  );
}
