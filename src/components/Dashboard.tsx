import { useState, useEffect } from 'react';
import {
  Users,
  CalendarDays,
  Clock,
  CheckCircle2,
  Plus,
  Pill,
  StickyNote,
  Mic,
  Sparkles,
  ArrowUpRight,
  Video,
  MapPin,
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import type { SectionProps } from '../App';
import { NewAppointmentModal } from './modals/NewAppointmentModal';
import { NewPatientModal } from './modals/NewPatientModal';
import { QuickPrescriptionModal } from './modals/QuickPrescriptionModal';
import { QuickNoteModal } from './modals/QuickNoteModal';
import { AllPatientsModal } from './modals/AllPatientsModal';
import { AlertDetailsModal } from './modals/AlertDetailsModal';

interface DashboardData {
  patientCount: number;
  todayAppointments: number;
  followUps: number;
  completedToday: number;
  recentPatients: { id: string; full_name: string; status: string; date_of_birth?: string; doctor_name?: string }[];
  alerts: { id: string; title: string; description?: string; priority: string; patient_name?: string }[];
  todaySchedule: {
    id: string;
    appointment_date: string;
    type: string;
    status: string;
    reason?: string;
    patient_name?: string;
    doctor_name?: string;
  }[];
  statusDistribution: { status: string; count: number }[];
  weeklyAppointments: { day: string; count: number }[];
}

const STATUS_COLORS: Record<string, string> = {
  programada: '#ff9f5a',
  confirmada: '#3b82f6',
  completada: '#34d399',
  cancelada: '#d4d0de',
};

const WAVE = [6, 14, 9, 22, 12, 28, 16, 10, 24, 8, 18, 30, 12, 20, 9, 26, 14, 7, 19, 11, 25, 9, 15, 6];

export function Dashboard({ onNavigate }: SectionProps) {
  const { user, profile, canManage, hasFeature, role } = useAuth();
  const [scopeFilter, setScopeFilter] = useState<'all' | 'me'>('all');
  const [showNewAppointment, setShowNewAppointment] = useState(false);
  const [showNewPatient, setShowNewPatient] = useState(false);
  const [showQuickPrescription, setShowQuickPrescription] = useState(false);
  const [showQuickNote, setShowQuickNote] = useState(false);
  const [showAllPatients, setShowAllPatients] = useState(false);
  const [selectedAlert, setSelectedAlert] = useState<DashboardData['alerts'][number] | null>(null);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const seesClinic = role === 'owner' || role === 'admin' || role === 'assistant';

  useEffect(() => {
    if (user) loadDashboardData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, scopeFilter]);

  async function loadDashboardData() {
    setLoading(true);
    try {
      setData(await api.get(`/api/dashboard${scopeFilter === 'me' ? '?doctor=me' : ''}`));
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    }
    setLoading(false);
  }

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-[3px] border-white border-t-ink rounded-full animate-spin" />
      </div>
    );
  }

  const d = data!;
  const totalAppointments = d.statusDistribution.reduce((s, x) => s + x.count, 0);
  const completedPct = totalAppointments
    ? Math.round(((d.statusDistribution.find((s) => s.status === 'completada')?.count || 0) / totalAppointments) * 100)
    : 0;
  const maxWeek = Math.max(1, ...d.weeklyAppointments.map((w) => w.count));
  const nextAppointment = d.todaySchedule.find((a) => new Date(a.appointment_date) >= new Date() && a.status !== 'cancelada');

  const stats = [
    { label: 'Pacientes', value: d.patientCount, icon: Users, tint: 'from-indigo-100 to-white' },
    { label: 'Citas hoy', value: d.todayAppointments, icon: CalendarDays, tint: 'from-sky-100 to-white' },
    { label: 'Seguimientos', value: d.followUps, icon: Clock, tint: 'from-amber-100 to-white' },
    { label: 'Completadas hoy', value: d.completedToday, icon: CheckCircle2, tint: 'from-emerald-100 to-white' },
  ];

  const canClinical = role !== 'assistant' && hasFeature('medical_records');
  const quickChips = [
    { label: 'Cita', icon: CalendarDays, onClick: () => setShowNewAppointment(true) },
    { label: 'Paciente', icon: Plus, onClick: () => setShowNewPatient(true) },
    ...(canClinical ? [{ label: 'Receta', icon: Pill, onClick: () => setShowQuickPrescription(true) }] : []),
    { label: 'Nota', icon: StickyNote, onClick: () => setShowQuickNote(true) },
  ];

  return (
    <div className="space-y-4">
      {seesClinic && (
        <div className="flex items-center gap-2">
          {(
            [
              ['all', 'Toda la clínica'],
              ['me', 'Sólo mis datos'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setScopeFilter(value)}
              className={`chip ${scopeFilter === value ? 'chip-active' : ''}`}
            >
              {label}
            </button>
          ))}
          {loading && <span className="w-4 h-4 border-2 border-white border-t-ink rounded-full animate-spin" />}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Columna izquierda: asistente + próxima cita */}
        <div className="xl:col-span-4 flex flex-col gap-4">
          <div className="card p-5 flex flex-col">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/80 pl-1 pr-3 py-1 text-sm text-slate-700 border border-white">
                <span className="w-7 h-7 rounded-full bg-ink text-white flex items-center justify-center">
                  <Sparkles className="w-3.5 h-3.5" />
                </span>
                Asistente IA
              </span>
              {hasFeature('ai_assistant') && (
                <button onClick={() => onNavigate('Asistente IA')} className="arrow-btn" aria-label="Abrir asistente">
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              )}
            </div>
            <h2 className="mt-5 text-2xl font-normal leading-snug text-slate-900">
              ¡Hola!
              <br />
              ¿En qué te ayudo hoy?
            </h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {quickChips.map((c) => (
                <button key={c.label} onClick={c.onClick} className="chip">
                  <c.icon className="w-3.5 h-3.5" />
                  {c.label}
                </button>
              ))}
            </div>
            {hasFeature('ai_assistant') && (
              <div className="mt-6 flex items-center justify-center gap-[3px]">
                {WAVE.slice(0, 11).map((h, i) => (
                  <span key={i} className="w-[3px] rounded-full bg-apricot" style={{ height: h }} />
                ))}
                <button
                  onClick={() => onNavigate('Asistente IA')}
                  className="mx-2 w-12 h-12 rounded-full bg-ink text-white flex items-center justify-center shadow-float hover:scale-105 transition"
                  aria-label="Hablar con el asistente"
                >
                  <Mic className="w-5 h-5" />
                </button>
                {WAVE.slice(11, 22).map((h, i) => (
                  <span key={i} className="w-[3px] rounded-full bg-apricot" style={{ height: h }} />
                ))}
              </div>
            )}
            <p className="text-center text-xs text-slate-400 mt-3">
              {profile?.specialty || 'Tu práctica'} · tus conversaciones son privadas
            </p>
          </div>

          <div className="card p-5">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="section-title">Próxima cita</h3>
                <p className="muted">
                  {nextAppointment ? 'Hoy' : 'No hay más citas hoy'}
                </p>
              </div>
              <button onClick={() => onNavigate('Citas')} className="arrow-btn" aria-label="Ver agenda">
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>
            {nextAppointment && (
              <div className="mt-4 space-y-2 text-sm text-slate-600">
                <p className="text-lg text-slate-900">{nextAppointment.patient_name || 'Paciente'}</p>
                <p className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-400" />
                  {new Date(nextAppointment.appointment_date).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })} h
                </p>
                <p className="flex items-center gap-2">
                  {nextAppointment.type === 'teleconsulta' ? (
                    <Video className="w-4 h-4 text-slate-400" />
                  ) : (
                    <MapPin className="w-4 h-4 text-slate-400" />
                  )}
                  {nextAppointment.type}
                  {nextAppointment.reason ? ` · ${nextAppointment.reason}` : ''}
                </p>
                {seesClinic && nextAppointment.doctor_name && <p className="text-xs">con {nextAppointment.doctor_name}</p>}
              </div>
            )}
            <button onClick={() => setShowNewAppointment(true)} className="btn-ink w-full mt-5 py-3">
              Agendar cita
            </button>
          </div>
        </div>

        {/* Columna central: métricas + actividad semanal */}
        <div className="xl:col-span-5 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            {stats.map((s) => (
              <div key={s.label} className={`card p-5 bg-gradient-to-br ${s.tint}`}>
                <div className="flex items-center justify-between">
                  <span className="w-10 h-10 rounded-full bg-white/90 flex items-center justify-center shadow-sm">
                    <s.icon className="w-[18px] h-[18px] text-slate-700" />
                  </span>
                </div>
                <div className="mt-4 text-4xl font-light text-slate-900">{s.value}</div>
                <div className="muted">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="card p-5 flex-1">
            <div className="flex items-center justify-between">
              <h3 className="section-title">Actividad de la semana</h3>
              <span className="muted">citas por día</span>
            </div>
            <div className="mt-6 flex items-stretch justify-between gap-3 h-44">
              {d.weeklyAppointments.map((w, i) => {
                const isToday = i === d.weeklyAppointments.length - 1;
                const height = Math.max(10, (w.count / maxWeek) * 100);
                return (
                  <div key={w.day} className="flex-1 h-full flex flex-col items-center gap-2">
                    <span className="text-xs text-slate-500">{w.count || ''}</span>
                    <div className="flex-1 w-full flex items-end">
                    <div
                      className={`w-full rounded-2xl ${isToday ? 'bg-ink' : 'bg-white/90 border border-white'}`}
                      style={{
                        height: `${height}%`,
                        backgroundImage: isToday
                          ? undefined
                          : 'repeating-linear-gradient(135deg, rgba(148,163,184,.18) 0 2px, transparent 2px 7px)',
                      }}
                    />
                    </div>
                    <span className={`text-xs ${isToday ? 'text-slate-900 font-medium' : 'text-slate-400'}`}>
                      {new Date(`${w.day}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'short' })}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Columna derecha: estado de citas + agenda de hoy */}
        <div className="xl:col-span-3 flex flex-col gap-4">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h3 className="section-title">Estado de citas</h3>
              {hasFeature('analytics') && (
                <button onClick={() => onNavigate('Analíticas')} className="arrow-btn" aria-label="Ver analíticas">
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="relative h-48 mt-2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={totalAppointments ? d.statusDistribution : [{ status: 'vacío', count: 1 }]}
                    dataKey="count"
                    nameKey="status"
                    innerRadius="74%"
                    outerRadius="95%"
                    paddingAngle={totalAppointments ? 3 : 0}
                    stroke="none"
                    cornerRadius={8}
                  >
                    {(totalAppointments ? d.statusDistribution : [{ status: 'vacío', count: 1 }]).map((s) => (
                      <Cell key={s.status} fill={STATUS_COLORS[s.status] || '#ece8f3'} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xs text-slate-400">Total</span>
                <span className="text-3xl font-light text-slate-900">{totalAppointments}</span>
                <span className="text-[11px] text-slate-500">{completedPct}% hechas</span>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              {Object.entries(STATUS_COLORS).map(([status, color]) => (
                <span key={status} className="flex items-center gap-2 text-xs text-slate-600 capitalize">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: color }} />
                  {status}
                </span>
              ))}
            </div>
          </div>

          <div className="card p-5 flex-1">
            <div className="flex items-center justify-between mb-3">
              <h3 className="section-title">Agenda de hoy</h3>
              <button onClick={() => onNavigate('Citas')} className="arrow-btn" aria-label="Abrir agenda">
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>
            {d.todaySchedule.length === 0 && <p className="muted py-6 text-center">Día libre 🎉</p>}
            <div className="space-y-2">
              {d.todaySchedule.map((a) => (
                <div key={a.id} className="flex items-center gap-3">
                  <span className="w-11 text-xs text-slate-400 shrink-0">
                    {new Date(a.appointment_date).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}
                  </span>
                  <span
                    className={`flex-1 truncate rounded-full border border-white bg-white/80 px-3 py-2 text-center text-sm ${
                      a.status === 'cancelada' ? 'line-through text-slate-400' : 'text-slate-800'
                    }`}
                  >
                    {a.patient_name || 'Paciente'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Fila inferior */}
        <div className="xl:col-span-7 card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="section-title">Pacientes recientes</h3>
              <p className="muted">Últimos agregados</p>
            </div>
            <button onClick={() => setShowAllPatients(true)} className="arrow-btn" aria-label="Ver todos">
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
          {d.recentPatients.length > 0 ? (
            <div className="grid sm:grid-cols-2 gap-3">
              {d.recentPatients.map((patient) => (
                <div key={patient.id} className="flex items-center gap-3 rounded-2xl bg-white/60 border border-white p-3">
                  <div className="w-11 h-11 rounded-full bg-gradient-to-br from-indigo-100 to-pink-100 flex items-center justify-center text-slate-700 font-medium">
                    {patient.full_name?.split(' ').map((n) => n[0]).join('').slice(0, 2) || '?'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm text-slate-900 truncate">{patient.full_name}</h4>
                    <p className="text-xs text-slate-500 truncate capitalize">
                      {patient.status}
                      {patient.date_of_birth
                        ? ` · ${new Date().getFullYear() - new Date(patient.date_of_birth).getFullYear()} años`
                        : ''}
                      {seesClinic && patient.doctor_name ? ` · ${patient.doctor_name}` : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="muted">No hay pacientes aún</p>
              <button onClick={() => setShowNewPatient(true)} className="btn-ink mt-4">
                Agregar primer paciente
              </button>
            </div>
          )}
        </div>

        <div className="xl:col-span-5 card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="section-title">Alertas médicas</h3>
              <p className="muted">Requieren atención</p>
            </div>
            {canManage && <span className="badge bg-white/80 text-slate-500">{d.alerts.length}</span>}
          </div>
          <div className="space-y-2">
            {d.alerts.length > 0 ? (
              d.alerts.map((alert) => (
                <button
                  key={alert.id}
                  onClick={() => setSelectedAlert(alert)}
                  className="w-full text-left flex items-start gap-3 rounded-2xl bg-white/60 border border-white p-3 hover:bg-white transition"
                >
                  <span
                    className={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${
                      alert.priority === 'alta' || alert.priority === 'urgente'
                        ? 'bg-red-400'
                        : alert.priority === 'media'
                        ? 'bg-apricot'
                        : 'bg-accent'
                    }`}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm text-slate-900">{alert.title}</span>
                    <span className="block text-xs text-slate-500 truncate">
                      {alert.patient_name ? `${alert.patient_name} · ` : ''}
                      {alert.description}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <div className="text-center py-6">
                <CheckCircle2 className="w-9 h-9 text-emerald-300 mx-auto mb-2" />
                <p className="muted">Sin alertas pendientes</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <NewAppointmentModal isOpen={showNewAppointment} onClose={() => setShowNewAppointment(false)} onCreated={loadDashboardData} />
      <NewPatientModal isOpen={showNewPatient} onClose={() => setShowNewPatient(false)} onCreated={loadDashboardData} />
      <QuickPrescriptionModal isOpen={showQuickPrescription} onClose={() => setShowQuickPrescription(false)} />
      <QuickNoteModal isOpen={showQuickNote} onClose={() => setShowQuickNote(false)} />
      <AllPatientsModal isOpen={showAllPatients} onClose={() => setShowAllPatients(false)} />
      <AlertDetailsModal isOpen={!!selectedAlert} onClose={() => setSelectedAlert(null)} alert={selectedAlert} />
    </div>
  );
}
