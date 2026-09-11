import { useState, useEffect } from 'react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Users,
  CalendarDays,
  TrendingUp,
  HeartPulse,
  LucideIcon,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';

const CHROME = {
  grid: '#e2e8f0',
  axis: '#94a3b8',
  text: '#64748b',
};

const SERIES = {
  blue: '#2a78d6',
  orange: '#eb6834',
  aqua: '#1baf7a',
  yellow: '#eda100',
};

const STATUS_COLOR: Record<string, string> = {
  good: '#0ca30c',
  warning: '#fab219',
  serious: '#ec835a',
  critical: '#d03b3b',
};

const APPOINTMENT_STATUS_COLOR: Record<string, string> = {
  programada: SERIES.blue,
  confirmada: SERIES.aqua,
  completada: SERIES.orange,
  cancelada: SERIES.yellow,
};

const STATUS_LABEL: Record<string, string> = {
  programada: 'Programada',
  confirmada: 'Confirmada',
  completada: 'Completada',
  cancelada: 'Cancelada',
};

interface PatientsAppointmentsData {
  patientsByMonth: { month: string; count: number }[];
  appointmentsByMonth: { month: string; status: string; count: number }[];
  statusDistribution: { status: string; count: number }[];
}

interface SubscriptionData {
  plan: string;
  status: string;
  current_period_start: string | null;
  current_period_end: string | null;
}

interface DemographicsData {
  ageBuckets: { bucket: string; count: number }[];
  byGender: { gender: string; count: number }[];
  byBloodType: { bloodType: string; count: number }[];
  topConditions: { condition: string; count: number }[];
}

function ChartCard({
  title,
  subtitle,
  icon: Icon,
  color,
  children,
}: {
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl p-5 lg:p-6 shadow-sm hover:shadow-lg transition-all duration-300 border border-slate-100">
      <div className="flex items-center gap-3 mb-1">
        <div className={`${color} w-9 h-9 rounded-lg flex items-center justify-center shadow-sm flex-shrink-0`}>
          <Icon className="w-4.5 h-4.5 text-white" />
        </div>
        <h3 className="text-base font-bold text-slate-800">{title}</h3>
      </div>
      {subtitle && <p className="text-sm text-slate-500 mb-4 ml-12">{subtitle}</p>}
      <div className={subtitle ? '' : 'mt-4'}>{children}</div>
    </div>
  );
}

function KpiTile({ icon: Icon, color, value, label }: { icon: LucideIcon; color: string; value: string; label: string }) {
  return (
    <div className="bg-white rounded-2xl p-5 lg:p-6 shadow-sm hover:shadow-lg transition-all duration-300 border border-slate-100 group">
      <div className={`${color} w-12 h-12 rounded-xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform mb-4`}>
        <Icon className="w-6 h-6 text-white" />
      </div>
      <div className="text-3xl font-bold text-slate-800 mb-1">{value}</div>
      <div className="text-sm text-slate-500">{label}</div>
    </div>
  );
}

function pivotAppointmentsByMonth(rows: { month: string; status: string; count: number }[]) {
  const months = Array.from(new Set(rows.map((r) => r.month))).sort();
  return months.map((month) => {
    const entry: Record<string, string | number> = { month };
    for (const status of Object.keys(APPOINTMENT_STATUS_COLOR)) {
      entry[status] = rows.find((r) => r.month === month && r.status === status)?.count ?? 0;
    }
    return entry;
  });
}

function subscriptionStatusVisual(status: string) {
  if (status === 'active' || status === 'trialing') {
    return { color: STATUS_COLOR.good, icon: CheckCircle2, label: 'Activa' };
  }
  if (status === 'past_due') {
    return { color: STATUS_COLOR.warning, icon: AlertTriangle, label: 'Pago pendiente' };
  }
  if (status === 'canceled') {
    return { color: STATUS_COLOR.critical, icon: XCircle, label: 'Cancelada' };
  }
  return { color: STATUS_COLOR.serious, icon: AlertTriangle, label: 'Inactiva' };
}

export function Analytics() {
  const { user } = useAuth();
  const [patientsAppointments, setPatientsAppointments] = useState<PatientsAppointmentsData | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [demographics, setDemographics] = useState<DemographicsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) loadAnalytics();
  }, [user]);

  async function loadAnalytics() {
    setLoading(true);
    try {
      const [pa, sub, demo] = await Promise.all([
        api.get('/api/analytics/patients-appointments'),
        api.get('/api/analytics/subscription'),
        api.get('/api/analytics/demographics'),
      ]);
      setPatientsAppointments(pa);
      setSubscription(sub);
      setDemographics(demo);
    } catch (err) {
      console.error('Failed to load analytics:', err);
    }
    setLoading(false);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-500 rounded-full animate-spin" />
      </div>
    );
  }

  const appointmentsByMonth = pivotAppointmentsByMonth(patientsAppointments?.appointmentsByMonth || []);
  const statusDistribution = (patientsAppointments?.statusDistribution || []).map((s) => ({
    ...s,
    label: STATUS_LABEL[s.status] || s.status,
  }));
  const subVisual = subscription ? subscriptionStatusVisual(subscription.status) : null;
  const SubIcon = subVisual?.icon;

  const totalPatients = (demographics?.byGender || []).reduce((sum, g) => sum + g.count, 0);
  const totalAppointments = statusDistribution.reduce((sum, s) => sum + s.count, 0);
  const completedCount = statusDistribution.find((s) => s.status === 'completada')?.count || 0;
  const completionRate = totalAppointments > 0 ? Math.round((completedCount / totalAppointments) * 100) : 0;
  const patientsThisMonth = patientsAppointments?.patientsByMonth.slice(-1)[0]?.count || 0;
  const topCondition = demographics?.topConditions[0]?.condition || 'Sin datos';

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-blue-600 via-blue-500 to-green-500 p-6 lg:p-8 shadow-lg shadow-blue-500/20 text-white">
        <h2 className="text-2xl font-bold">Panel de Analíticas</h2>
        <p className="text-blue-50/90 mt-1">Una vista completa del crecimiento y la salud de tu práctica médica</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
        <KpiTile icon={Users} color="bg-gradient-to-br from-blue-500 to-blue-600" value={String(totalPatients)} label="Pacientes Totales" />
        <KpiTile icon={CalendarDays} color="bg-gradient-to-br from-green-500 to-green-600" value={String(totalAppointments)} label="Citas Registradas" />
        <KpiTile icon={TrendingUp} color="bg-gradient-to-br from-amber-500 to-orange-500" value={`${completionRate}%`} label="Tasa de Finalización" />
        <KpiTile icon={HeartPulse} color="bg-gradient-to-br from-violet-500 to-purple-600" value={topCondition} label="Condición Más Frecuente" />
      </div>

      {subscription && subVisual && SubIcon && (
        <div className="bg-white rounded-2xl p-5 lg:p-6 shadow-sm hover:shadow-lg transition-all duration-300 border border-slate-100 flex items-center gap-4">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center shadow-lg"
            style={{ backgroundColor: subVisual.color }}
          >
            <CreditCard className="w-6 h-6 text-white" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold text-slate-800 capitalize">
                Plan {subscription.plan === 'free' ? 'Gratuito' : subscription.plan === 'monthly' ? 'Mensual' : 'Anual'}
              </span>
              <span
                className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full"
                style={{ color: subVisual.color, backgroundColor: `${subVisual.color}1a` }}
              >
                <SubIcon className="w-3.5 h-3.5" />
                {subVisual.label}
              </span>
            </div>
            {subscription.current_period_end && (
              <p className="text-sm text-slate-500 mt-1">
                Renueva el {new Date(subscription.current_period_end).toLocaleDateString('es-ES')}
              </p>
            )}
          </div>
          {patientsThisMonth > 0 && (
            <div className="hidden sm:flex flex-col items-end text-right">
              <span className="text-2xl font-bold text-slate-800">+{patientsThisMonth}</span>
              <span className="text-xs text-slate-500">pacientes este mes</span>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6">
        <ChartCard
          title="Pacientes Nuevos por Mes"
          subtitle="Crecimiento de tu cartera de pacientes"
          icon={TrendingUp}
          color="bg-gradient-to-br from-blue-500 to-blue-600"
        >
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={patientsAppointments?.patientsByMonth || []}>
              <CartesianGrid vertical={false} stroke={CHROME.grid} />
              <XAxis dataKey="month" tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} />
              <YAxis allowDecimals={false} tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} />
              <Tooltip />
              <Line type="monotone" dataKey="count" name="Pacientes nuevos" stroke={SERIES.blue} strokeWidth={2} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Citas por Mes y Estado"
          subtitle="Volumen de citas según su estado"
          icon={CalendarDays}
          color="bg-gradient-to-br from-green-500 to-green-600"
        >
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={appointmentsByMonth}>
              <CartesianGrid vertical={false} stroke={CHROME.grid} />
              <XAxis dataKey="month" tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} />
              <YAxis allowDecimals={false} tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} />
              <Tooltip />
              <Legend formatter={(value: string) => STATUS_LABEL[value] || value} />
              {Object.entries(APPOINTMENT_STATUS_COLOR).map(([status, color]) => (
                <Bar key={status} dataKey={status} name={status} stackId="a" fill={color} radius={[4, 4, 0, 0]} maxBarSize={24} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Distribución de Estados de Citas"
          subtitle="Total actual por estado"
          icon={CheckCircle2}
          color="bg-gradient-to-br from-orange-500 to-orange-600"
        >
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={statusDistribution} layout="vertical">
              <CartesianGrid horizontal={false} stroke={CHROME.grid} />
              <XAxis type="number" allowDecimals={false} tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} />
              <YAxis type="category" dataKey="label" tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} width={90} />
              <Tooltip />
              <Bar dataKey="count" name="Citas" radius={[0, 4, 4, 0]} maxBarSize={24}>
                {statusDistribution.map((entry) => (
                  <Cell key={entry.status} fill={APPOINTMENT_STATUS_COLOR[entry.status] || SERIES.blue} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Distribución por Edad"
          subtitle="Rangos de edad de tus pacientes"
          icon={Users}
          color="bg-gradient-to-br from-sky-500 to-blue-600"
        >
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={demographics?.ageBuckets || []}>
              <CartesianGrid vertical={false} stroke={CHROME.grid} />
              <XAxis dataKey="bucket" tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} />
              <YAxis allowDecimals={false} tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} />
              <Tooltip />
              <Bar dataKey="count" name="Pacientes" fill={SERIES.blue} radius={[4, 4, 0, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Género"
          subtitle="Distribución por género"
          icon={Users}
          color="bg-gradient-to-br from-pink-500 to-rose-500"
        >
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={demographics?.byGender || []}>
              <CartesianGrid vertical={false} stroke={CHROME.grid} />
              <XAxis dataKey="gender" tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} />
              <YAxis allowDecimals={false} tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} />
              <Tooltip />
              <Bar dataKey="count" name="Pacientes" fill={SERIES.blue} radius={[4, 4, 0, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Tipo de Sangre"
          subtitle="Distribución por tipo de sangre"
          icon={HeartPulse}
          color="bg-gradient-to-br from-red-500 to-red-600"
        >
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={demographics?.byBloodType || []}>
              <CartesianGrid vertical={false} stroke={CHROME.grid} />
              <XAxis dataKey="bloodType" tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} />
              <YAxis allowDecimals={false} tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} />
              <Tooltip />
              <Bar dataKey="count" name="Pacientes" fill={SERIES.blue} radius={[4, 4, 0, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <ChartCard
        title="Condiciones Crónicas Más Frecuentes"
        subtitle="Top 10 condiciones registradas en tus pacientes"
        icon={HeartPulse}
        color="bg-gradient-to-br from-violet-500 to-purple-600"
      >
        <ResponsiveContainer width="100%" height={Math.max(200, (demographics?.topConditions.length || 0) * 40)}>
          <BarChart data={demographics?.topConditions || []} layout="vertical">
            <CartesianGrid horizontal={false} stroke={CHROME.grid} />
            <XAxis type="number" allowDecimals={false} tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} />
            <YAxis type="category" dataKey="condition" tick={{ fill: CHROME.text, fontSize: 12 }} stroke={CHROME.axis} width={160} />
            <Tooltip />
            <Bar dataKey="count" name="Pacientes" fill={SERIES.blue} radius={[0, 4, 4, 0]} maxBarSize={20} />
          </BarChart>
        </ResponsiveContainer>
        {(!demographics?.topConditions || demographics.topConditions.length === 0) && (
          <p className="text-sm text-slate-400 text-center py-8">Sin condiciones crónicas registradas aún</p>
        )}
      </ChartCard>
    </div>
  );
}
