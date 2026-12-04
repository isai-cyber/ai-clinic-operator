import { api } from '../../lib/api';
import { X, User, Calendar, AlertCircle, CheckCircle2, Clock } from 'lucide-react';

interface AlertDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  alert: {
    id?: string;
    title?: string;
    description?: string;
    patient_name?: string;
    patient?: string;
    type?: string;
    priority: string;
    time?: string;
  } | null;
}

export function AlertDetailsModal({ isOpen, onClose, alert }: AlertDetailsModalProps) {
  if (!isOpen || !alert) return null;

  const priorityConfig = {
    alta: { color: 'bg-red-500', textColor: 'text-red-700', bgColor: 'bg-red-50', label: 'Alta Prioridad' },
    media: { color: 'bg-amber-500', textColor: 'text-amber-700', bgColor: 'bg-amber-50', label: 'Prioridad Media' },
    baja: { color: 'bg-accent', textColor: 'text-blue-700', bgColor: 'bg-blue-50', label: 'Prioridad Baja' }
  };

  const config = priorityConfig[alert.priority as keyof typeof priorityConfig] || priorityConfig.alta;

  const handleMarkAsCompleted = async () => {
    if (alert.id) await api.patch(`/api/alerts/${alert.id}`, { status: 'completada' }).catch(() => {});
    onClose();
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-panel max-w-2xl w-full">
        <div className="bg-ink text-white p-6 rounded-t-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-2xl font-normal">Alerta Médica</h2>
                <p className="text-blue-100 text-sm mt-1">{config.label}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/20 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div className={`p-4 ${config.bgColor} border-l-4 ${config.color} rounded-lg`}>
            <div className="flex items-center gap-3 mb-2">
              <User className={`w-5 h-5 ${config.textColor}`} />
              <h3 className="font-medium text-slate-900 text-lg">{alert.patient_name || alert.patient || 'Paciente'}</h3>
            </div>
            <p className={`text-sm ${config.textColor} font-medium`}>{alert.title || alert.type}</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-white/50 rounded-xl">
              <div className="flex items-center gap-2 mb-2">
                <Calendar className="w-4 h-4 text-slate-500" />
                <span className="text-xs font-medium text-slate-500 uppercase">Fecha Límite</span>
              </div>
              <p className="text-lg font-semibold text-slate-800">{alert.description || alert.time || '—'}</p>
            </div>

            <div className="p-4 bg-white/50 rounded-xl">
              <div className="flex items-center gap-2 mb-2">
                <Clock className="w-4 h-4 text-slate-500" />
                <span className="text-xs font-medium text-slate-500 uppercase">Estado</span>
              </div>
              <p className="text-lg font-semibold text-amber-600">Pendiente</p>
            </div>
          </div>

          <div>
            <h4 className="font-semibold text-slate-800 mb-3">Acciones Recomendadas</h4>
            <div className="space-y-2">
              {(alert.title || alert.type || '').toLowerCase().includes('medicación') && (
                <>
                  <div className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg">
                    <CheckCircle2 className="w-5 h-5 text-accent mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-slate-800">Revisar receta actual</p>
                      <p className="text-xs text-slate-600 mt-1">Verificar dosis y medicamentos activos</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg">
                    <CheckCircle2 className="w-5 h-5 text-accent mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-slate-800">Generar nueva receta</p>
                      <p className="text-xs text-slate-600 mt-1">Crear prescripción actualizada para el paciente</p>
                    </div>
                  </div>
                </>
              )}
              {(alert.title || alert.type || '').toLowerCase().includes('laboratorio') && (
                <>
                  <div className="flex items-start gap-3 p-3 bg-green-50 rounded-lg">
                    <CheckCircle2 className="w-5 h-5 text-green-600 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-slate-800">Revisar resultados</p>
                      <p className="text-xs text-slate-600 mt-1">Analizar estudios de laboratorio</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-green-50 rounded-lg">
                    <CheckCircle2 className="w-5 h-5 text-green-600 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-slate-800">Contactar al paciente</p>
                      <p className="text-xs text-slate-600 mt-1">Informar resultados y próximos pasos</p>
                    </div>
                  </div>
                </>
              )}
              {(alert.title || alert.type || '').toLowerCase().includes('control') && (
                <>
                  <div className="flex items-start gap-3 p-3 bg-purple-50 rounded-lg">
                    <CheckCircle2 className="w-5 h-5 text-purple-600 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-slate-800">Agendar cita de control</p>
                      <p className="text-xs text-slate-600 mt-1">Programar revisión médica</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-purple-50 rounded-lg">
                    <CheckCircle2 className="w-5 h-5 text-purple-600 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-slate-800">Enviar recordatorio</p>
                      <p className="text-xs text-slate-600 mt-1">Notificar al paciente sobre control pendiente</p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <button
              onClick={onClose}
              className="flex-1 px-6 py-3 bg-white/70 border border-white text-slate-700 rounded-full font-medium hover:bg-white transition-all"
            >
              Cerrar
            </button>
            <button
              onClick={handleMarkAsCompleted}
              className="flex-1 px-6 py-3 bg-ink text-white rounded-full font-medium hover:bg-ink-soft hover:shadow-float transition-all flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-5 h-5" />
              Marcar como Completada
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
