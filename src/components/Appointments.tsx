import { useState, useEffect, useMemo } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus, Video, User, Clock, CheckCircle2, XCircle, AlertCircle, Search, Eye } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { NewAppointmentModal } from './modals/NewAppointmentModal';
import type { Appointment } from '../types';

const statusConfig = {
  programada: { icon: Clock, color: 'bg-amber-100 text-amber-700', label: 'Programada' },
  confirmada: { icon: CheckCircle2, color: 'bg-green-100 text-green-700', label: 'Confirmada' },
  completada: { icon: CheckCircle2, color: 'bg-blue-100 text-blue-700', label: 'Completada' },
  cancelada: { icon: XCircle, color: 'bg-red-100 text-red-700', label: 'Cancelada' },
};

function startOfWeek(date: Date) {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

function isInRange(appointmentDate: Date, currentDate: Date, viewMode: 'day' | 'week' | 'month') {
  if (viewMode === 'day') {
    return appointmentDate.toDateString() === currentDate.toDateString();
  }
  if (viewMode === 'week') {
    const start = startOfWeek(currentDate);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    return appointmentDate >= start && appointmentDate < end;
  }
  return (
    appointmentDate.getFullYear() === currentDate.getFullYear() &&
    appointmentDate.getMonth() === currentDate.getMonth()
  );
}

export function Appointments() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('day');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [showNewAppointment, setShowNewAppointment] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (user) loadAppointments();
  }, [user]);

  async function loadAppointments() {
    try {
      const data = await api.get('/api/appointments');
      setAppointments(data);
    } catch (err) {
      console.error('Failed to load appointments:', err);
    }
  }

  async function updateStatus(id: string, status: string) {
    try {
      await api.patch(`/api/appointments/${id}`, { status });
      loadAppointments();
      setSelectedAppointment(null);
    } catch (err) {
      console.error('Failed to update appointment:', err);
    }
  }

  const today = new Date();
  const todayCount = appointments.filter((a) => new Date(a.appointment_date).toDateString() === today.toDateString()).length;

  const visibleAppointments = useMemo(() => {
    return appointments.filter((a) => {
      const matchesRange = isInRange(new Date(a.appointment_date), currentDate, viewMode);
      const matchesSearch = (a.patient?.full_name || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = filterStatus === 'all' || a.status === filterStatus;
      return matchesRange && matchesSearch && matchesStatus;
    });
  }, [appointments, currentDate, viewMode, searchTerm, filterStatus]);

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  };

  const formatTime = (isoDate: string) => {
    return new Date(isoDate).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  };

  const changeDate = (direction: 'prev' | 'next') => {
    const newDate = new Date(currentDate);
    if (viewMode === 'day') {
      newDate.setDate(currentDate.getDate() + (direction === 'next' ? 1 : -1));
    } else if (viewMode === 'week') {
      newDate.setDate(currentDate.getDate() + (direction === 'next' ? 7 : -7));
    } else {
      newDate.setMonth(currentDate.getMonth() + (direction === 'next' ? 1 : -1));
    }
    setCurrentDate(newDate);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Agenda Médica</h2>
          <p className="text-sm text-slate-500 mt-1">{todayCount} citas para hoy</p>
        </div>
        <button
          onClick={() => setShowNewAppointment(true)}
          className="bg-gradient-to-r from-blue-500 to-green-500 text-white py-3 px-6 rounded-xl font-medium hover:shadow-lg transition-all flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Nueva Cita
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
        <div className="flex flex-col md:flex-row gap-4 mb-6">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por paciente..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
            />
          </div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none transition-all"
          >
            <option value="all">Todos los Estados</option>
            <option value="programada">Programadas</option>
            <option value="confirmada">Confirmadas</option>
            <option value="completada">Completadas</option>
            <option value="cancelada">Canceladas</option>
          </select>
        </div>

        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <button onClick={() => changeDate('prev')} className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
              <ChevronLeft className="w-5 h-5 text-slate-600" />
            </button>
            <div className="text-center">
              <h3 className="text-lg font-bold text-slate-800 capitalize">{formatDate(currentDate)}</h3>
            </div>
            <button onClick={() => changeDate('next')} className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
              <ChevronRight className="w-5 h-5 text-slate-600" />
            </button>
          </div>

          <div className="flex bg-slate-100 rounded-xl p-1">
            {(['day', 'week', 'month'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  viewMode === mode ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-800'
                }`}
              >
                {mode === 'day' ? 'Día' : mode === 'week' ? 'Semana' : 'Mes'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {visibleAppointments.length === 0 && (
            <p className="text-center text-slate-400 py-10">No hay citas en este período</p>
          )}
          {visibleAppointments.map((appointment) => {
            const status = statusConfig[appointment.status];
            const StatusIcon = status.icon;
            const patientName = appointment.patient?.full_name || 'Paciente';

            return (
              <div
                key={appointment.id}
                onClick={() => setSelectedAppointment(appointment)}
                className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/50 transition-all cursor-pointer group"
              >
                <div className="text-center min-w-[80px]">
                  <div className="text-lg font-bold text-slate-800">{formatTime(appointment.appointment_date)}</div>
                  <div className="text-xs text-slate-500">{appointment.duration_minutes} min</div>
                </div>

                <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-green-100 rounded-full flex items-center justify-center text-blue-600 font-semibold">
                  {patientName.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="font-semibold text-slate-800">{patientName}</h4>
                    {appointment.type === 'teleconsulta' && <Video className="w-4 h-4 text-blue-500" />}
                  </div>
                  <p className="text-sm text-slate-600">{appointment.reason}</p>
                </div>

                <div className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 ${status.color}`}>
                  <StatusIcon className="w-3.5 h-3.5" />
                  {status.label}
                </div>

                <div className="flex gap-2">
                  {appointment.status === 'programada' && (
                    <>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateStatus(appointment.id, 'confirmada');
                        }}
                        className="p-2 bg-green-100 text-green-600 rounded-lg hover:bg-green-200 transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateStatus(appointment.id, 'cancelada');
                        }}
                        className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedAppointment(appointment);
                    }}
                    className="p-2 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 transition-colors opacity-0 group-hover:opacity-100"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
              <CalendarIcon className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-800">{visibleAppointments.length}</p>
              <p className="text-sm text-slate-500">En este período</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-800">{visibleAppointments.filter((a) => a.status === 'completada').length}</p>
              <p className="text-sm text-slate-500">Completadas</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
              <Clock className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-800">
                {visibleAppointments.filter((a) => a.status === 'programada' || a.status === 'confirmada').length}
              </p>
              <p className="text-sm text-slate-500">Pendientes</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center">
              <XCircle className="w-5 h-5 text-red-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-800">{visibleAppointments.filter((a) => a.status === 'cancelada').length}</p>
              <p className="text-sm text-slate-500">Canceladas</p>
            </div>
          </div>
        </div>
      </div>

      <NewAppointmentModal
        isOpen={showNewAppointment}
        onClose={() => setShowNewAppointment(false)}
        onCreated={loadAppointments}
      />

      {selectedAppointment && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full">
            <div className="bg-gradient-to-r from-blue-500 to-green-500 text-white p-6 rounded-t-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold">Detalles de la Cita</h2>
                  <p className="text-blue-100 text-sm mt-1">
                    {formatTime(selectedAppointment.appointment_date)} - {selectedAppointment.duration_minutes} minutos
                  </p>
                </div>
                <button onClick={() => setSelectedAppointment(null)} className="p-2 hover:bg-white/20 rounded-lg transition-colors">
                  <XCircle className="w-6 h-6" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              <div className="flex items-start gap-4">
                <div className="w-16 h-16 bg-gradient-to-br from-blue-100 to-green-100 rounded-full flex items-center justify-center text-blue-600 font-bold text-xl">
                  {(selectedAppointment.patient?.full_name || 'P').split(' ').map((n) => n[0]).join('').slice(0, 2)}
                </div>
                <div className="flex-1">
                  <h3 className="text-xl font-bold text-slate-800 mb-1">{selectedAppointment.patient?.full_name || 'Paciente'}</h3>
                  <div className="flex items-center gap-2">
                    <span className={`px-3 py-1 rounded-full text-sm font-medium ${statusConfig[selectedAppointment.status].color}`}>
                      {statusConfig[selectedAppointment.status].label}
                    </span>
                    {selectedAppointment.type === 'teleconsulta' && (
                      <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium flex items-center gap-1">
                        <Video className="w-3 h-3" />
                        Teleconsulta
                      </span>
                    )}
                    {selectedAppointment.type === 'presencial' && (
                      <span className="px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm font-medium flex items-center gap-1">
                        <User className="w-3 h-3" />
                        Presencial
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 rounded-xl">
                  <div className="flex items-center gap-2 mb-2">
                    <Clock className="w-4 h-4 text-slate-500" />
                    <span className="text-xs font-medium text-slate-500 uppercase">Hora</span>
                  </div>
                  <p className="text-lg font-semibold text-slate-800">{formatTime(selectedAppointment.appointment_date)}</p>
                </div>

                <div className="p-4 bg-slate-50 rounded-xl">
                  <div className="flex items-center gap-2 mb-2">
                    <CalendarIcon className="w-4 h-4 text-slate-500" />
                    <span className="text-xs font-medium text-slate-500 uppercase">Fecha</span>
                  </div>
                  <p className="text-lg font-semibold text-slate-800">
                    {new Date(selectedAppointment.appointment_date).toLocaleDateString('es-ES')}
                  </p>
                </div>
              </div>

              {selectedAppointment.reason && (
                <div className="p-4 bg-blue-50 rounded-xl">
                  <h4 className="font-semibold text-slate-800 mb-2">Motivo de Consulta</h4>
                  <p className="text-slate-600">{selectedAppointment.reason}</p>
                </div>
              )}

              {selectedAppointment.notes && (
                <div className="p-4 bg-amber-50 rounded-xl border border-amber-200">
                  <h4 className="font-semibold text-amber-800 mb-2 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" />
                    Notas Adicionales
                  </h4>
                  <p className="text-sm text-amber-700">{selectedAppointment.notes}</p>
                </div>
              )}

              <div className="flex gap-3 pt-4">
                {selectedAppointment.status === 'programada' && (
                  <>
                    <button
                      onClick={() => updateStatus(selectedAppointment.id, 'confirmada')}
                      className="flex-1 px-6 py-3 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-all flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                      Confirmar Cita
                    </button>
                    <button
                      onClick={() => updateStatus(selectedAppointment.id, 'cancelada')}
                      className="flex-1 px-6 py-3 bg-red-500 text-white rounded-xl font-medium hover:bg-red-600 transition-all flex items-center justify-center gap-2"
                    >
                      <XCircle className="w-5 h-5" />
                      Cancelar Cita
                    </button>
                  </>
                )}
                {selectedAppointment.status === 'confirmada' && (
                  <button
                    onClick={() => updateStatus(selectedAppointment.id, 'completada')}
                    className="flex-1 px-6 py-3 bg-blue-500 text-white rounded-xl font-medium hover:bg-blue-600 transition-all flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    Marcar como Completada
                  </button>
                )}
                <button
                  onClick={() => setSelectedAppointment(null)}
                  className="flex-1 px-6 py-3 bg-slate-100 text-slate-700 rounded-xl font-medium hover:bg-slate-200 transition-all"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
