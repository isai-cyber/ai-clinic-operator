import { useEffect, useState, type ComponentType } from 'react';
import { LayoutDashboard, Building2, Users, CreditCard, ScrollText, Puzzle } from 'lucide-react';
import { api } from '../../lib/api';
import { AdminOverview } from './AdminOverview';
import { AdminOrganizations } from './AdminOrganizations';
import { AdminUsers } from './AdminUsers';
import { AdminRevenue } from './AdminRevenue';
import { AdminAudit } from './AdminAudit';

interface AdminModuleInfo {
  id: string;
  name: string;
  description: string;
  icon: string;
}

/**
 * Registro de vistas del panel de súper administrador. El backend decide qué
 * módulos están habilitados (GET /api/admin/modules); aquí sólo se asocia cada
 * id con su componente. Para un módulo nuevo: crea el componente y regístralo aquí.
 */
const VIEWS: Record<string, ComponentType> = {
  overview: AdminOverview,
  organizations: AdminOrganizations,
  users: AdminUsers,
  revenue: AdminRevenue,
  audit: AdminAudit,
};

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Building2,
  Users,
  CreditCard,
  ScrollText,
};

export function AdminPanel() {
  const [modules, setModules] = useState<AdminModuleInfo[]>([]);
  const [active, setActive] = useState<string>('overview');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get('/api/admin/modules')
      .then((m: AdminModuleInfo[]) => {
        setModules(m);
        if (m.length && !m.find((x) => x.id === active)) setActive(m[0].id);
      })
      .catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) return <div className="card p-8 text-center muted">{error}</div>;

  const View = VIEWS[active];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar glass rounded-full p-1.5 w-fit max-w-full">
        {modules.map((m) => {
          const Icon = ICONS[m.icon] || Puzzle;
          return (
            <button
              key={m.id}
              onClick={() => setActive(m.id)}
              title={m.description}
              className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm whitespace-nowrap transition ${
                active === m.id ? 'bg-ink text-white shadow-float' : 'text-slate-600 hover:bg-white/80'
              }`}
            >
              <Icon className="w-4 h-4" />
              {m.name}
            </button>
          );
        })}
      </div>
      {View ? <View /> : <div className="card p-8 muted text-center">Módulo sin vista en el frontend.</div>}
    </div>
  );
}
