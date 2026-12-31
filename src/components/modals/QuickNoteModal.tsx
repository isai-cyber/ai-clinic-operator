import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { X, FileText, Tag, Save } from 'lucide-react';

interface QuickNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Texto inicial (por ejemplo, una transcripción por voz). */
  initialContent?: string;
}

export function QuickNoteModal({ isOpen, onClose, initialContent }: QuickNoteModalProps) {
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    category: '',
    tags: ''
  });

  useEffect(() => {
    if (isOpen && initialContent) {
      setFormData((f) => ({ ...f, title: f.title || 'Nota de voz', content: initialContent }));
    }
  }, [isOpen, initialContent]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/notes', {
        title: formData.title,
        content: formData.tags ? `${formData.content}\n\n#${formData.tags.split(',').map((t) => t.trim()).filter(Boolean).join(' #')}` : formData.content,
        category: formData.category || 'general',
      });
      setFormData({ title: '', content: '', category: '', tags: '' });
      onClose();
    } catch (err) {
      alert((err as Error).message);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-panel max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-xl border-b border-white/80 p-6 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-medium text-slate-900">Nueva Nota</h2>
            <p className="text-sm text-slate-500 mt-1">Crear una nota rápida del consultorio</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-slate-600" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              <FileText className="w-4 h-4 inline mr-2" />
              Título de la Nota *
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="Ej: Recordatorio de laboratorio"
              required
              className="field"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Categoría
            </label>
            <select
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              className="field"
            >
              <option value="">Seleccionar categoría</option>
              <option value="recordatorio">Recordatorio</option>
              <option value="seguimiento">Seguimiento</option>
              <option value="administrativo">Administrativo</option>
              <option value="investigacion">Investigación</option>
              <option value="personal">Personal</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Contenido de la Nota *
            </label>
            <textarea
              value={formData.content}
              onChange={(e) => setFormData({ ...formData, content: e.target.value })}
              placeholder="Escribe aquí el contenido de tu nota..."
              required
              rows={8}
              className="field resize-none"
            />
            <p className="text-xs text-slate-500 mt-2">
              {formData.content.length} caracteres
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              <Tag className="w-4 h-4 inline mr-2" />
              Etiquetas (Opcional)
            </label>
            <input
              type="text"
              value={formData.tags}
              onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
              placeholder="Separar por comas: urgente, pendiente, revisar"
              className="field"
            />
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
            <p className="text-sm text-amber-800">
              <strong>Consejo:</strong> Las notas se guardan con fecha y hora automáticamente. Puedes buscarlas más tarde por categoría o etiquetas.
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
              className="flex-1 px-6 py-3 bg-ink text-white rounded-full font-medium hover:bg-ink-soft hover:shadow-float transition-all flex items-center justify-center gap-2"
            >
              <Save className="w-5 h-5" />
              Guardar Nota
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
