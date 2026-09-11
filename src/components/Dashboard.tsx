import { useState, useEffect } from 'react';
import { Users, Calendar, Clock, CheckCircle2, ChevronRight, Plus, Activity } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { NewAppointmentModal } from './modals/NewAppointmentModal';
import { NewPatientModal } from './modals/NewPatientModal';
import { QuickPrescriptionModal } from './modals/QuickPrescriptionModal';
import { QuickNoteModal } from './modals/QuickNoteModal';
import { AllPatientsModal } from './modals/AllPatientsModal';
import { AlertDetailsModal } from './modals/AlertDetailsModal';

export function Dashboard() {
  const { user } = useAuth();
  const [showNewAppointment, setShowNewAppointment] = useState(false);
  const [showNewPatient, setShowNewPatient] = useState(false);
  const [showQuickPrescription, setShowQuickPrescription] = useState(false);
  const [showQuickNote, setShowQuickNote] = useState(false);
  const [showAllPatients, setShowAllPatients] = useState(false);
  const [selectedAlert, setSelectedAlert] = useState<any>(null);

  const [patientCount, setPatientCount] = useState(0);
  const [todayAppointments, setTodayAppointments] = useState(0);
  const [followUps, setFollowUps] = useState(0);
  const [completedToday, setCompletedToday] = useState(0);
  const [recentPatients, setRecentPatients] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) loadDashboardData();
  }, [user]);

  async function loadDashboardData() {
    setLoading(true);
    try {
      const data = await api.get('/api/dashboard');
      setPatientCount(data.patientCount ?? 0);
      setTodayAppointments(data.todayAppointments ?? 0);
      setFollowUps(data.followUps ?? 0);
      setCompletedToday(data.completedToday ?? 0);
      setRecentPatients(data.recentPatients || []);
      setAlerts(data.alerts || []);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    }
    setLoading(false);
  }

  const stats = [
    { label: 'Pacientes Activos', value: patientCount.toString(), icon: Users, color: 'bg-blue-500', trend: '' },
    { label: 'Citas de Hoy', value: todayAppointments.toString(), icon: Calendar, color: 'bg-green-500', trend: '' },
    { label: 'Seguimientos', value: followUps.toString(), icon: Clock, color: 'bg-amber-500', trend: '' },
    { label: 'Completadas', value: completedToday.toString(), icon: CheckCircle2, color: 'bg-emerald-500', trend: '' },
  ];

  const quickActions = [
    { label: 'Nueva Cita', icon: Calendar, color: 'from-blue-500 to-blue-600', onClick: () => setShowNewAppointment(true) },
    { label: 'Agregar Paciente', icon: Users, color: 'from-green-500 to-green-600', onClick: () => setShowNewPatient(true) },
    { label: 'Receta Rápida', icon: Activity, color: 'from-purple-500 to-purple-600', onClick: () => setShowQuickPrescription(true) },
    { label: 'Nueva Nota', icon: Plus, color: 'from-amber-500 to-amber-600', onClick: () => setShowQuickNote(true) },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <div
              key={index}
              className="bg-white rounded-2xl p-5 lg:p-6 shadow-sm hover:shadow-lg transition-all duration-300 border border-slate-100 group cursor-pointer"
            >
              <div className="flex items-start justify-between mb-4">
                <div className={`${stat.color} w-12 h-12 rounded-xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform`}>
                  <Icon className="w-6 h-6 text-white" />
                </div>
              </div>
              <div className="text-3xl font-bold text-slate-800 mb-1">{stat.value}</div>
              <div className="text-sm text-slate-500">{stat.label}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {quickActions.map((action, index) => {
          const Icon = action.icon;
          return (
            <button
              key={index}
              onClick={action.onClick}
              className={`bg-gradient-to-br ${action.color} text-white rounded-xl p-4 flex items-center gap-3 hover:shadow-lg transition-all duration-200 hover:scale-105`}
            >
              <Icon className="w-5 h-5" />
              <span className="font-medium">{action.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-100">
          <div className="p-5 lg:p-6 border-b border-slate-100">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-800">Pacientes Recientes</h3>
                <p className="text-sm text-slate-500 mt-1">Últimos agregados</p>
              </div>
              <button
                onClick={() => setShowAllPatients(true)}
                className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1"
              >
                Ver todos
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="p-4 lg:p-6 space-y-3">
            {recentPatients.length > 0 ? recentPatients.map((patient) => (
              <div
                key={patient.id}
                className="flex items-center gap-4 p-4 rounded-xl hover:bg-slate-50 transition-colors border border-slate-100 cursor-pointer"
              >
                <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-green-100 rounded-full flex items-center justify-center text-blue-600 font-semibold">
                  {patient.full_name?.split(' ').map((n: string) => n[0]).join('') || '?'}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-slate-800">{patient.full_name}</h4>
                  </div>
                  <p className="text-sm text-slate-500">
                    {patient.status} {patient.date_of_birth ? `• ${new Date().getFullYear() - new Date(patient.date_of_birth).getFullYear()} años` : ''}
                  </p>
                </div>
              </div>
            )) : (
              <div className="text-center py-8">
                <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <p className="text-slate-500 text-sm">No hay pacientes aún</p>
                <button
                  onClick={() => setShowNewPatient(true)}
                  className="mt-3 text-blue-600 hover:text-blue-700 text-sm font-medium"
                >
                  + Agregar primer paciente
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100">
            <div className="p-5 lg:p-6 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-800">Alertas Médicas</h3>
              <p className="text-sm text-slate-500 mt-1">Requieren atención</p>
            </div>
            <div className="p-4 space-y-2">
              {alerts.length > 0 ? alerts.map((alert) => (
                <div
                  key={alert.id}
                  onClick={() => setSelectedAlert(alert)}
                  className={`p-3 rounded-lg border-l-4 cursor-pointer hover:shadow-md transition-all ${
                    alert.priority === 'alta' || alert.priority === 'urgente'
                      ? 'border-red-500 bg-red-50 hover:bg-red-100'
                      : alert.priority === 'media'
                      ? 'border-amber-500 bg-amber-50 hover:bg-amber-100'
                      : 'border-blue-500 bg-blue-50 hover:bg-blue-100'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <p className="font-semibold text-slate-800 text-sm">{alert.title}</p>
                      <p className="text-xs text-slate-600 mt-1">{alert.description}</p>
                    </div>
                  </div>
                </div>
              )) : (
                <div className="text-center py-6">
                  <CheckCircle2 className="w-10 h-10 text-green-300 mx-auto mb-2" />
                  <p className="text-sm text-slate-500">Sin alertas pendientes</p>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100">
            <div className="p-5 lg:p-6 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-800">Notas Rápidas</h3>
                <button className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
                  <Plus className="w-5 h-5 text-slate-600" />
                </button>
              </div>
            </div>
            <div className="p-4">
              <textarea
                placeholder="Escribir nota rápida..."
                className="w-full h-32 p-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all resize-none text-sm text-slate-700 placeholder-slate-400"
              ></textarea>
            </div>
          </div>
        </div>
      </div>

      <NewAppointmentModal isOpen={showNewAppointment} onClose={() => setShowNewAppointment(false)} />
      <NewPatientModal isOpen={showNewPatient} onClose={() => setShowNewPatient(false)} />
      <QuickPrescriptionModal isOpen={showQuickPrescription} onClose={() => setShowQuickPrescription(false)} />
      <QuickNoteModal isOpen={showQuickNote} onClose={() => setShowQuickNote(false)} />
      <AllPatientsModal isOpen={showAllPatients} onClose={() => setShowAllPatients(false)} />
      <AlertDetailsModal isOpen={!!selectedAlert} onClose={() => setSelectedAlert(null)} alert={selectedAlert} />
    </div>
  );
}
