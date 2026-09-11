import { useState, useEffect } from 'react';
import { User, Bell, Globe, FileText, Save, Camera, Edit, Plus, Trash2, X, Check, Lock, Key } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';

export function Settings() {
  const { user, profile, refreshProfile } = useAuth();
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showImageUpload, setShowImageUpload] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    full_name: '',
    specialty: '',
    phone: '',
    license_number: '',
  });

  const [notifications, setNotifications] = useState({
    appointments: true,
    reminders: true,
    messages: true,
    alerts: true,
  });

  const [templates, setTemplates] = useState([
    { id: 1, name: 'Hipertensión Arterial', uses: 45, content: 'Diagnóstico: Hipertensión arterial leve. Tratamiento: Enalapril 10mg cada 12 horas.' },
    { id: 2, name: 'Diabetes Mellitus Tipo 2', uses: 38, content: 'Diagnóstico: Diabetes Mellitus Tipo 2. Tratamiento: Metformina 850mg dos veces al día.' },
    { id: 3, name: 'Infección Respiratoria Alta', uses: 32, content: 'Diagnóstico: Infección respiratoria alta. Tratamiento: Antihistamínico y reposo.' },
  ]);

  useEffect(() => {
    if (profile) {
      setFormData({
        full_name: profile.full_name || '',
        specialty: profile.specialty || '',
        phone: profile.phone || '',
        license_number: profile.license_number || '',
      });
    }
  }, [profile]);

  async function handleSave() {
    setSaving(true);
    setSaveMessage(null);
    try {
      await api.patch('/api/profile', {
        full_name: formData.full_name,
        specialty: formData.specialty,
        phone: formData.phone,
        license_number: formData.license_number,
      });
      setSaveMessage('Perfil actualizado correctamente');
      await refreshProfile();
    } catch (err) {
      setSaveMessage('Error al guardar: ' + (err as Error).message);
    }
    setSaving(false);
    setTimeout(() => setSaveMessage(null), 3000);
  }

  const displayName = profile?.full_name || user?.email || 'Doctor';
  const initials = displayName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Configuración</h2>
        <p className="text-sm text-slate-500 mt-1">Personaliza tu experiencia en DrMedicalSoft Pro</p>
      </div>

      {saveMessage && (
        <div className={`rounded-xl p-3 text-sm ${
          saveMessage.includes('Error') ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-green-50 text-green-700 border border-green-200'
        }`}>
          {saveMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            <div className="text-center mb-6">
              <div className="relative inline-block">
                <div className="w-24 h-24 bg-gradient-to-br from-blue-400 to-green-400 rounded-full flex items-center justify-center text-white text-3xl font-bold">
                  {initials}
                </div>
                <button
                  onClick={() => setShowImageUpload(true)}
                  className="absolute bottom-0 right-0 w-8 h-8 bg-blue-500 text-white rounded-full flex items-center justify-center hover:bg-blue-600 transition-colors shadow-lg"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>
              <h3 className="text-lg font-bold text-slate-800 mt-4">{displayName}</h3>
              <p className="text-sm text-slate-500">{profile?.specialty || 'Medicina General'}</p>
              <span className="inline-block px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-medium mt-2">
                Activo
              </span>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600">Email</span>
                <span className="font-semibold text-slate-800 text-xs">{user?.email}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600">Licencia Médica</span>
                <span className="font-semibold text-slate-800">{formData.license_number || 'N/A'}</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-slate-600">Miembro desde</span>
                <span className="font-semibold text-slate-800">
                  {profile?.created_at ? new Date(profile.created_at).toLocaleDateString('es-ES', { month: 'short', year: 'numeric' }) : 'Ahora'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                <User className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-800">Información del Perfil</h3>
                <p className="text-sm text-slate-500">Actualiza tus datos personales</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Nombre Completo</label>
                <input
                  type="text"
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Especialidad</label>
                <input
                  type="text"
                  value={formData.specialty}
                  onChange={(e) => setFormData({ ...formData, specialty: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Email</label>
                <input
                  type="email"
                  value={user?.email || ''}
                  disabled
                  className="w-full px-4 py-2.5 bg-slate-100 rounded-xl border border-slate-200 text-slate-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Teléfono</label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-2">Número de Licencia</label>
                <input
                  type="text"
                  value={formData.license_number}
                  onChange={(e) => setFormData({ ...formData, license_number: e.target.value })}
                  className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                <Bell className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-800">Notificaciones</h3>
                <p className="text-sm text-slate-500">Gestiona tus preferencias de notificaciones</p>
              </div>
            </div>

            <div className="space-y-4">
              {[
                { label: 'Nuevas citas programadas', description: 'Recibe alertas cuando se agenden nuevas citas' },
                { label: 'Recordatorios de citas', description: 'Notificaciones 1 hora antes de cada cita' },
                { label: 'Mensajes de pacientes', description: 'Alertas cuando recibas mensajes nuevos' },
                { label: 'Alertas médicas', description: 'Notificaciones de renovación de medicación y controles' },
              ].map((item, index) => {
                const keys = ['appointments', 'reminders', 'messages', 'alerts'] as const;
                const key = keys[index];
                return (
                  <div key={index} className="flex items-center justify-between p-4 bg-slate-50 rounded-xl hover:bg-slate-100 transition-colors">
                    <div className="flex-1">
                      <p className="font-medium text-slate-800">{item.label}</p>
                      <p className="text-sm text-slate-500 mt-1">{item.description}</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={notifications[key]}
                        onChange={(e) => setNotifications({ ...notifications, [key]: e.target.checked })}
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-100 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-blue-500 peer-checked:to-green-500"></div>
                    </label>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                <FileText className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-800">Plantillas Rápidas</h3>
                <p className="text-sm text-slate-500">Configura plantillas para diagnósticos frecuentes</p>
              </div>
            </div>

            <div className="space-y-3">
              {templates.map((template) => (
                <div key={template.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-xl hover:bg-slate-100 transition-colors group">
                  <div className="flex-1">
                    <p className="font-medium text-slate-800">{template.name}</p>
                    <p className="text-sm text-slate-500">{template.uses} usos</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setEditingTemplate(template); setShowTemplateModal(true); }}
                      className="px-3 py-1.5 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200 transition-colors text-sm font-medium flex items-center gap-1"
                    >
                      <Edit className="w-3 h-3" />
                      Editar
                    </button>
                    <button
                      onClick={() => setTemplates(templates.filter(t => t.id !== template.id))}
                      className="px-3 py-1.5 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors text-sm font-medium opacity-0 group-hover:opacity-100"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
              <button
                onClick={() => { setEditingTemplate(null); setShowTemplateModal(true); }}
                className="w-full py-3 border-2 border-dashed border-slate-300 rounded-xl text-slate-600 hover:border-blue-400 hover:text-blue-600 transition-all font-medium flex items-center justify-center gap-2"
              >
                <Plus className="w-5 h-5" />
                Agregar Nueva Plantilla
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
                <Globe className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-800">Preferencias Generales</h3>
                <p className="text-sm text-slate-500">Personaliza tu experiencia</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Idioma</label>
                <select className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all">
                  <option>Español</option>
                  <option>English</option>
                  <option>Português</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Zona Horaria</label>
                <select className="w-full px-4 py-2.5 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all">
                  <option>GMT-5 (Lima)</option>
                  <option>GMT-3 (Buenos Aires)</option>
                  <option>GMT-6 (Ciudad de México)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center">
                <Lock className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-800">Seguridad</h3>
                <p className="text-sm text-slate-500">Gestiona tu contraseña y seguridad</p>
              </div>
            </div>

            <div className="space-y-3">
              <button
                onClick={() => setShowPasswordModal(true)}
                className="w-full flex items-center justify-between p-4 bg-slate-50 rounded-xl hover:bg-slate-100 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                    <Key className="w-5 h-5 text-blue-600" />
                  </div>
                  <div className="text-left">
                    <p className="font-medium text-slate-800">Cambiar Contraseña</p>
                    <p className="text-sm text-slate-500">Actualiza tu contraseña</p>
                  </div>
                </div>
                <Edit className="w-5 h-5 text-slate-400" />
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-4">
            <button className="px-6 py-3 bg-slate-100 text-slate-700 rounded-xl font-medium hover:bg-slate-200 transition-all">
              Cancelar
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-6 py-3 bg-gradient-to-r from-blue-500 to-green-500 text-white rounded-xl font-medium hover:shadow-lg transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <Save className="w-5 h-5" />
                  Guardar Cambios
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {showTemplateModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full">
            <div className="bg-gradient-to-r from-blue-500 to-green-500 text-white p-6 rounded-t-2xl flex items-center justify-between">
              <h2 className="text-2xl font-bold">{editingTemplate ? 'Editar Plantilla' : 'Nueva Plantilla'}</h2>
              <button onClick={() => setShowTemplateModal(false)} className="p-2 hover:bg-white/20 rounded-lg transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Nombre de la Plantilla *</label>
                <input
                  type="text"
                  placeholder="Ej: Hipertensión Arterial"
                  defaultValue={editingTemplate?.name}
                  className="w-full px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Contenido de la Plantilla *</label>
                <textarea
                  rows={6}
                  placeholder="Escribe el contenido de la plantilla..."
                  defaultValue={editingTemplate?.content}
                  className="w-full px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all resize-none"
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button onClick={() => setShowTemplateModal(false)} className="flex-1 px-6 py-3 bg-slate-100 text-slate-700 rounded-xl font-medium hover:bg-slate-200 transition-all">
                  Cancelar
                </button>
                <button onClick={() => setShowTemplateModal(false)} className="flex-1 px-6 py-3 bg-gradient-to-r from-blue-500 to-green-500 text-white rounded-xl font-medium hover:shadow-lg transition-all flex items-center justify-center gap-2">
                  <Check className="w-5 h-5" />
                  {editingTemplate ? 'Actualizar' : 'Crear Plantilla'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showPasswordModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full">
            <div className="bg-gradient-to-r from-red-500 to-orange-500 text-white p-6 rounded-t-2xl flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
                  <Lock className="w-6 h-6" />
                </div>
                <h2 className="text-2xl font-bold">Cambiar Contraseña</h2>
              </div>
              <button onClick={() => setShowPasswordModal(false)} className="p-2 hover:bg-white/20 rounded-lg transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Nueva Contraseña *</label>
                <input type="password" placeholder="Nueva contraseña" className="w-full px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Confirmar *</label>
                <input type="password" placeholder="Confirmar contraseña" className="w-full px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all" />
              </div>
              <div className="flex gap-3 pt-4">
                <button onClick={() => setShowPasswordModal(false)} className="flex-1 px-6 py-3 bg-slate-100 text-slate-700 rounded-xl font-medium hover:bg-slate-200 transition-all">
                  Cancelar
                </button>
                <button onClick={() => setShowPasswordModal(false)} className="flex-1 px-6 py-3 bg-gradient-to-r from-red-500 to-orange-500 text-white rounded-xl font-medium hover:shadow-lg transition-all flex items-center justify-center gap-2">
                  <Key className="w-5 h-5" />
                  Cambiar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showImageUpload && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full">
            <div className="bg-gradient-to-r from-blue-500 to-green-500 text-white p-6 rounded-t-2xl flex items-center justify-between">
              <h2 className="text-2xl font-bold">Cambiar Foto de Perfil</h2>
              <button onClick={() => setShowImageUpload(false)} className="p-2 hover:bg-white/20 rounded-lg transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center hover:border-blue-400 transition-colors cursor-pointer">
                <Camera className="w-12 h-12 text-slate-400 mx-auto mb-3" />
                <p className="text-sm text-slate-600 mb-1">Arrastra una imagen o haz clic para cargar</p>
                <p className="text-xs text-slate-500">JPG, PNG o GIF hasta 5MB</p>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setShowImageUpload(false)} className="flex-1 px-6 py-3 bg-slate-100 text-slate-700 rounded-xl font-medium hover:bg-slate-200 transition-all">
                  Cancelar
                </button>
                <button onClick={() => setShowImageUpload(false)} className="flex-1 px-6 py-3 bg-gradient-to-r from-blue-500 to-green-500 text-white rounded-xl font-medium hover:shadow-lg transition-all">
                  Subir Imagen
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
