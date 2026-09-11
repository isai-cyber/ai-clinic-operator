import { useState, useEffect } from 'react';
import { Search, Filter, Plus, Phone, Mail, AlertTriangle, Heart, FileText, ChevronRight, User, MapPin, Calendar, Edit, Trash2, Download } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import type { Patient } from '../types';
import { NewPatientModal } from './modals/NewPatientModal';
import { NewAppointmentModal } from './modals/NewAppointmentModal';
import { QuickPrescriptionModal } from './modals/QuickPrescriptionModal';

export function Patients() {
  const { user } = useAuth();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [showNewPatient, setShowNewPatient] = useState(false);
  const [showNewAppointment, setShowNewAppointment] = useState(false);
  const [showQuickPrescription, setShowQuickPrescription] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [showEditPatient, setShowEditPatient] = useState(false);

  useEffect(() => {
    if (user) loadPatients();
  }, [user]);

  async function loadPatients() {
    try {
      const data = await api.get('/api/patients');
      setPatients(data);
    } catch (err) {
      console.error('Failed to load patients:', err);
    }
  }

  const filteredPatients = patients.filter(patient => {
    const matchesSearch = patient.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         patient.email?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = filterStatus === 'all' || patient.status === filterStatus;
    return matchesSearch && matchesFilter;
  });

  const statusColors = {
    activo: 'bg-green-100 text-green-700',
    seguimiento: 'bg-blue-100 text-blue-700',
    emergencia: 'bg-red-100 text-red-700',
    revision: 'bg-amber-100 text-amber-700'
  };

  if (selectedPatient) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => setSelectedPatient(null)}
            className="text-slate-600 hover:text-slate-800 font-medium"
          >
            ← Volver
          </button>
          <h2 className="text-2xl font-bold text-slate-800">Ficha de Paciente</h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            <div className="text-center mb-6">
              <div className="w-24 h-24 bg-gradient-to-br from-blue-400 to-green-400 rounded-full flex items-center justify-center text-white text-3xl font-bold mx-auto mb-4">
                {selectedPatient.full_name.split(' ').map(n => n[0]).join('')}
              </div>
              <h3 className="text-xl font-bold text-slate-800">{selectedPatient.full_name}</h3>
              <p className="text-sm text-slate-500 mt-1">
                {selectedPatient.date_of_birth ? new Date().getFullYear() - new Date(selectedPatient.date_of_birth).getFullYear() : 'N/A'} años
              </p>
              <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium mt-2 ${statusColors[selectedPatient.status]}`}>
                {selectedPatient.status}
              </span>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-3 text-sm">
                <Phone className="w-4 h-4 text-slate-400" />
                <span className="text-slate-600">{selectedPatient.phone || 'No registrado'}</span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <Mail className="w-4 h-4 text-slate-400" />
                <span className="text-slate-600">{selectedPatient.email || 'No registrado'}</span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <MapPin className="w-4 h-4 text-slate-400" />
                <span className="text-slate-600">{selectedPatient.address || 'No registrado'}</span>
              </div>
            </div>

            <div className="mt-6 pt-6 border-t border-slate-100">
              <h4 className="font-semibold text-slate-800 mb-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Contacto de Emergencia
              </h4>
              <p className="text-sm text-slate-600">{selectedPatient.emergency_contact_name || 'No registrado'}</p>
              <p className="text-sm text-slate-500">{selectedPatient.emergency_contact_phone || 'N/A'}</p>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
              <h4 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                <Heart className="w-5 h-5 text-red-500" />
                Información Médica
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-500">Tipo de Sangre</label>
                  <p className="text-slate-800 font-semibold mt-1">{selectedPatient.blood_type || 'No registrado'}</p>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500">Género</label>
                  <p className="text-slate-800 font-semibold mt-1">{selectedPatient.gender || 'No registrado'}</p>
                </div>
              </div>

              <div className="mt-4">
                <label className="text-xs font-medium text-slate-500">Alergias</label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {selectedPatient.allergies?.length > 0 ? (
                    selectedPatient.allergies.map((allergy, index) => (
                      <span key={index} className="px-3 py-1 bg-red-50 text-red-700 rounded-full text-sm">
                        {allergy}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-500 text-sm">Sin alergias registradas</span>
                  )}
                </div>
              </div>

              <div className="mt-4">
                <label className="text-xs font-medium text-slate-500">Condiciones Crónicas</label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {selectedPatient.chronic_conditions?.length > 0 ? (
                    selectedPatient.chronic_conditions.map((condition, index) => (
                      <span key={index} className="px-3 py-1 bg-amber-50 text-amber-700 rounded-full text-sm">
                        {condition}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-500 text-sm">Sin condiciones crónicas registradas</span>
                  )}
                </div>
              </div>

              <div className="mt-4">
                <label className="text-xs font-medium text-slate-500">Medicación Actual</label>
                <div className="mt-2 space-y-2">
                  {Array.isArray(selectedPatient.current_medications) && selectedPatient.current_medications.length > 0 ? (
                    selectedPatient.current_medications.map((med, index) => (
                      <div key={index} className="p-3 bg-blue-50 rounded-lg">
                        <p className="font-semibold text-slate-800 text-sm">{med.name}</p>
                        <p className="text-xs text-slate-600 mt-1">{med.dosage} - {med.frequency}</p>
                      </div>
                    ))
                  ) : (
                    <span className="text-slate-500 text-sm">Sin medicación registrada</span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button
                onClick={() => setShowNewAppointment(true)}
                className="bg-gradient-to-r from-blue-500 to-green-500 text-white py-3 px-4 rounded-xl font-medium hover:shadow-lg transition-all flex items-center justify-center gap-2"
              >
                <Calendar className="w-5 h-5" />
                Nueva Cita
              </button>
              <button className="bg-white border-2 border-blue-500 text-blue-600 py-3 px-4 rounded-xl font-medium hover:bg-blue-50 transition-all flex items-center justify-center gap-2">
                <FileText className="w-5 h-5" />
                Ver Historia
              </button>
              <button
                onClick={() => setShowQuickPrescription(true)}
                className="bg-white border-2 border-green-500 text-green-600 py-3 px-4 rounded-xl font-medium hover:bg-green-50 transition-all flex items-center justify-center gap-2"
              >
                <FileText className="w-5 h-5" />
                Generar Receta
              </button>
            </div>

            <div className="flex gap-3 mt-4">
              <button
                onClick={() => setShowEditPatient(true)}
                className="flex-1 px-4 py-3 bg-slate-100 text-slate-700 rounded-xl font-medium hover:bg-slate-200 transition-all flex items-center justify-center gap-2"
              >
                <Edit className="w-4 h-4" />
                Editar Paciente
              </button>
              <button className="flex-1 px-4 py-3 bg-blue-100 text-blue-700 rounded-xl font-medium hover:bg-blue-200 transition-all flex items-center justify-center gap-2">
                <Download className="w-4 h-4" />
                Exportar Ficha
              </button>
              <button className="px-4 py-3 bg-red-100 text-red-700 rounded-xl font-medium hover:bg-red-200 transition-all flex items-center justify-center gap-2">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const patientStats = {
    total: patients.length,
    activo: patients.filter(p => p.status === 'activo').length,
    seguimiento: patients.filter(p => p.status === 'seguimiento').length,
    nuevosEsteMes: patients.filter(p => {
      const createdDate = new Date(p.created_at);
      const now = new Date();
      return createdDate.getMonth() === now.getMonth() && createdDate.getFullYear() === now.getFullYear();
    }).length
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Pacientes</h2>
          <p className="text-sm text-slate-500 mt-1">{filteredPatients.length} pacientes registrados</p>
        </div>
        <button
          onClick={() => setShowNewPatient(true)}
          className="bg-gradient-to-r from-blue-500 to-green-500 text-white py-3 px-6 rounded-xl font-medium hover:shadow-lg transition-all flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Nuevo Paciente
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
              <User className="w-6 h-6 text-blue-600" />
            </div>
          </div>
          <p className="text-3xl font-bold text-slate-800">{patientStats.total}</p>
          <p className="text-sm text-slate-500 mt-1">Total Pacientes</p>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center">
              <ChevronRight className="w-6 h-6 text-green-600" />
            </div>
          </div>
          <p className="text-3xl font-bold text-slate-800">{patientStats.activo}</p>
          <p className="text-sm text-slate-500 mt-1">Activos</p>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <div className="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center">
              <Heart className="w-6 h-6 text-amber-600" />
            </div>
          </div>
          <p className="text-3xl font-bold text-slate-800">{patientStats.seguimiento}</p>
          <p className="text-sm text-slate-500 mt-1">En Seguimiento</p>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center">
              <Plus className="w-6 h-6 text-purple-600" />
            </div>
          </div>
          <p className="text-3xl font-bold text-slate-800">{patientStats.nuevosEsteMes}</p>
          <p className="text-sm text-slate-500 mt-1">Nuevos Este Mes</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por nombre, email o ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
            />
          </div>
          <div className="flex gap-2">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none transition-all"
            >
              <option value="all">Todos</option>
              <option value="activo">Activo</option>
              <option value="seguimiento">Seguimiento</option>
              <option value="emergencia">Emergencia</option>
              <option value="revision">Revisión</option>
            </select>
            <div className="relative">
              <button
                onClick={() => setShowFilterMenu(!showFilterMenu)}
                className="px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 hover:bg-slate-100 transition-all"
              >
                <Filter className="w-5 h-5 text-slate-600" />
              </button>
              {showFilterMenu && (
                <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-xl shadow-lg border border-slate-200 z-10 p-4">
                  <h4 className="font-semibold text-slate-800 mb-3">Filtros Avanzados</h4>
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-medium text-slate-600 block mb-1">Edad</label>
                      <div className="flex gap-2">
                        <input type="number" placeholder="Min" className="w-full px-3 py-2 bg-slate-50 rounded-lg border border-slate-200 text-sm" />
                        <input type="number" placeholder="Max" className="w-full px-3 py-2 bg-slate-50 rounded-lg border border-slate-200 text-sm" />
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 block mb-1">Tipo de Sangre</label>
                      <select className="w-full px-3 py-2 bg-slate-50 rounded-lg border border-slate-200 text-sm">
                        <option value="">Todos</option>
                        <option value="A+">A+</option>
                        <option value="A-">A-</option>
                        <option value="B+">B+</option>
                        <option value="B-">B-</option>
                        <option value="O+">O+</option>
                        <option value="O-">O-</option>
                        <option value="AB+">AB+</option>
                        <option value="AB-">AB-</option>
                      </select>
                    </div>
                    <button className="w-full bg-blue-500 text-white py-2 rounded-lg hover:bg-blue-600 transition-colors text-sm font-medium">
                      Aplicar Filtros
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredPatients.map((patient) => (
          <div
            key={patient.id}
            onClick={() => setSelectedPatient(patient)}
            className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 hover:shadow-lg transition-all cursor-pointer group"
          >
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 bg-gradient-to-br from-blue-100 to-green-100 rounded-full flex items-center justify-center text-blue-600 font-semibold">
                {patient.full_name.split(' ').map(n => n[0]).join('')}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">
                  {patient.full_name}
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  {patient.date_of_birth ? new Date().getFullYear() - new Date(patient.date_of_birth).getFullYear() : 'N/A'} años
                </p>
                <span className={`inline-block px-2 py-1 rounded-full text-xs font-medium mt-2 ${statusColors[patient.status]}`}>
                  {patient.status}
                </span>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-blue-500 transition-colors" />
            </div>
          </div>
        ))}
      </div>

      {filteredPatients.length === 0 && (
        <div className="text-center py-12">
          <User className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-slate-600 mb-2">No se encontraron pacientes</h3>
          <p className="text-sm text-slate-500 mb-4">Intenta con otros términos de búsqueda</p>
          <button
            onClick={() => setShowNewPatient(true)}
            className="bg-gradient-to-r from-blue-500 to-green-500 text-white py-3 px-6 rounded-xl font-medium hover:shadow-lg transition-all inline-flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            Agregar Primer Paciente
          </button>
        </div>
      )}

      <NewPatientModal isOpen={showNewPatient} onClose={() => setShowNewPatient(false)} />
      <NewAppointmentModal isOpen={showNewAppointment} onClose={() => setShowNewAppointment(false)} />
      <QuickPrescriptionModal isOpen={showQuickPrescription} onClose={() => setShowQuickPrescription(false)} />
    </div>
  );
}
