import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { X, User, FileText, Plus, Trash2, Pill } from 'lucide-react';

interface QuickPrescriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface Medication {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
}

export function QuickPrescriptionModal({ isOpen, onClose }: QuickPrescriptionModalProps) {
  const [patient, setPatient] = useState('');
  const [instructions, setInstructions] = useState('');
  const [medications, setMedications] = useState<Medication[]>([
    { name: '', dosage: '', frequency: '', duration: '' }
  ]);

  const [patients, setPatients] = useState<{ id: string; full_name: string }[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) api.get('/api/patients').then(setPatients).catch(() => setPatients([]));
  }, [isOpen]);

  if (!isOpen) return null;

  const addMedication = () => {
    setMedications([...medications, { name: '', dosage: '', frequency: '', duration: '' }]);
  };

  const removeMedication = (index: number) => {
    setMedications(medications.filter((_, i) => i !== index));
  };

  const updateMedication = (index: number, field: keyof Medication, value: string) => {
    const newMedications = [...medications];
    newMedications[index][field] = value;
    setMedications(newMedications);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/api/prescriptions', { patient_id: patient, medications, instructions });
      setPatient('');
      setInstructions('');
      setMedications([{ name: '', dosage: '', frequency: '', duration: '' }]);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-panel max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-xl border-b border-white/80 p-6 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-medium text-slate-900">Receta Rápida</h2>
            <p className="text-sm text-slate-500 mt-1">Generar receta médica electrónica</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-slate-600" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              <User className="w-4 h-4 inline mr-2" />
              Paciente *
            </label>
            <select
              value={patient}
              onChange={(e) => setPatient(e.target.value)}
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

          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                <Pill className="w-5 h-5 text-purple-500" />
                Medicamentos
              </h3>
              <button
                type="button"
                onClick={addMedication}
                className="flex items-center gap-2 px-3 py-2 bg-blue-100 text-accent rounded-lg hover:bg-blue-200 transition-colors text-sm font-medium"
              >
                <Plus className="w-4 h-4" />
                Agregar
              </button>
            </div>

            <div className="space-y-4">
              {medications.map((med, index) => (
                <div key={index} className="p-4 bg-white/50 rounded-xl border border-white/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-700">Medicamento {index + 1}</span>
                    {medications.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeMedication(index)}
                        className="p-1.5 hover:bg-red-100 text-red-600 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Nombre del Medicamento *
                      </label>
                      <input
                        type="text"
                        value={med.name}
                        onChange={(e) => updateMedication(index, 'name', e.target.value)}
                        placeholder="Ej: Amoxicilina"
                        required
                        className="w-full px-3 py-2 bg-white rounded-lg border border-white/80 focus:border-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-all text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Dosis *
                      </label>
                      <input
                        type="text"
                        value={med.dosage}
                        onChange={(e) => updateMedication(index, 'dosage', e.target.value)}
                        placeholder="Ej: 500mg"
                        required
                        className="w-full px-3 py-2 bg-white rounded-lg border border-white/80 focus:border-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-all text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Frecuencia *
                      </label>
                      <select
                        value={med.frequency}
                        onChange={(e) => updateMedication(index, 'frequency', e.target.value)}
                        required
                        className="w-full px-3 py-2 bg-white rounded-lg border border-white/80 focus:border-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-all text-sm"
                      >
                        <option value="">Seleccionar</option>
                        <option value="cada 4 horas">Cada 4 horas</option>
                        <option value="cada 6 horas">Cada 6 horas</option>
                        <option value="cada 8 horas">Cada 8 horas</option>
                        <option value="cada 12 horas">Cada 12 horas</option>
                        <option value="cada 24 horas">Cada 24 horas (1 vez al día)</option>
                        <option value="2 veces al día">2 veces al día</option>
                        <option value="3 veces al día">3 veces al día</option>
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Duración *
                      </label>
                      <input
                        type="text"
                        value={med.duration}
                        onChange={(e) => updateMedication(index, 'duration', e.target.value)}
                        placeholder="Ej: 7 días, 2 semanas"
                        required
                        className="w-full px-3 py-2 bg-white rounded-lg border border-white/80 focus:border-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-all text-sm"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              <FileText className="w-4 h-4 inline mr-2" />
              Instrucciones Generales
            </label>
            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Indicaciones adicionales para el paciente..."
              rows={4}
              className="field resize-none"
            />
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
            <p className="text-sm text-blue-800">
              <strong>Nota:</strong> Esta receta será firmada digitalmente y se enviará automáticamente al paciente por email.
            </p>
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
              className="flex-1 px-6 py-3 bg-ink text-white rounded-full font-medium hover:bg-ink-soft hover:shadow-float transition-all"
            >
              Generar Receta
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
