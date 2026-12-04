import { useState, useEffect } from 'react';
import { X, Calendar, Clock, User, Video, FileText } from 'lucide-react';
import { api } from '../../lib/api';
import type { Patient } from '../../types';
import { DoctorSelect } from './DoctorSelect';

interface NewAppointmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

export function NewAppointmentModal({ isOpen, onClose, onCreated }: NewAppointmentModalProps) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doctorId, setDoctorId] = useState('');
  const [formData, setFormData] = useState({
    patientId: '',
    date: '',
    time: '',
    type: 'presencial',
    reason: '',
    notes: '',
  });

  useEffect(() => {
    if (isOpen) {
      api
        .get('/api/patients')
        .then(setPatients)
        .catch((err) => console.error('Failed to load patients:', err));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const appointmentDate = new Date(`${formData.date}T${formData.time}`).toISOString();
      await api.post('/api/appointments', {
        patient_id: formData.patientId,
        appointment_date: appointmentDate,
        type: formData.type,
        reason: formData.reason,
        notes: formData.notes,
        doctor_id: doctorId || undefined,
      });
      setFormData({ patientId: '', date: '', time: '', type: 'presencial', reason: '', notes: '' });
      onCreated?.();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
    setSaving(false);
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-panel max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-xl border-b border-white/80 p-6 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-medium text-slate-900">Nueva Cita</h2>
            <p className="text-sm text-slate-500 mt-1">Programar una cita médica</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
            <X className="w-5 h-5 text-slate-600" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <DoctorSelect value={doctorId} onChange={setDoctorId} isOpen={isOpen} hint="Si lo dejas vacío, la cita queda con el doctor del paciente." />
          {error && <div className="p-3 bg-red-50 text-red-700 text-sm rounded-xl">{error}</div>}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              <User className="w-4 h-4 inline mr-2" />
              Paciente
            </label>
            <select
              value={formData.patientId}
              onChange={(e) => setFormData({ ...formData, patientId: e.target.value })}
              required
              className="field"
            >
              <option value="">Seleccionar paciente</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                <Calendar className="w-4 h-4 inline mr-2" />
                Fecha
              </label>
              <input
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                required
                className="field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                <Clock className="w-4 h-4 inline mr-2" />
                Hora
              </label>
              <input
                type="time"
                value={formData.time}
                onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                required
                className="field"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              <Video className="w-4 h-4 inline mr-2" />
              Tipo de Consulta
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, type: 'presencial' })}
                className={`p-4 rounded-xl border-2 transition-all ${
                  formData.type === 'presencial'
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-white/80 hover:border-slate-300'
                }`}
              >
                <User className="w-5 h-5 mx-auto mb-2" />
                <span className="text-sm font-medium">Presencial</span>
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, type: 'teleconsulta' })}
                className={`p-4 rounded-xl border-2 transition-all ${
                  formData.type === 'teleconsulta'
                    ? 'border-green-500 bg-green-50 text-green-700'
                    : 'border-white/80 hover:border-slate-300'
                }`}
              >
                <Video className="w-5 h-5 mx-auto mb-2" />
                <span className="text-sm font-medium">Teleconsulta</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              <FileText className="w-4 h-4 inline mr-2" />
              Motivo de Consulta
            </label>
            <input
              type="text"
              value={formData.reason}
              onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
              placeholder="Ej: Control general, Seguimiento, etc."
              required
              className="field"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Notas Adicionales (Opcional)</label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Información adicional sobre la cita..."
              rows={3}
              className="field resize-none"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-6 py-3 bg-white/70 border border-white text-slate-700 rounded-full font-medium hover:bg-white transition-all"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 px-6 py-3 bg-ink text-white rounded-full font-medium hover:bg-ink-soft hover:shadow-float transition-all disabled:opacity-50"
            >
              {saving ? 'Creando...' : 'Crear Cita'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
