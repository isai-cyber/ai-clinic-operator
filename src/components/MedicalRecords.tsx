import { useState } from 'react';
import { FileText, Download, Calendar, User, Activity, Upload, Filter, Search, Plus, Eye, Edit, Trash2, Image, Paperclip, X } from 'lucide-react';

export function MedicalRecords() {
  const [selectedRecord, setSelectedRecord] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [showNewRecord, setShowNewRecord] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);

  const allRecords = [
    {
      id: 1,
      patient: 'María González',
      date: '2025-11-10',
      reason: 'Consulta General',
      diagnosis: 'Hipertensión Arterial Leve',
      vitalSigns: { bp: '140/90', temp: '36.5', weight: '68', height: '165', hr: '75' },
      treatment: 'Enalapril 10mg cada 12 horas',
      notes: 'Paciente con presión arterial elevada. Se inicia tratamiento antihipertensivo.',
      attachments: [
        { name: 'Electrocardiograma.pdf', type: 'pdf', size: '2.4 MB' },
        { name: 'Análisis_sangre.pdf', type: 'pdf', size: '1.8 MB' }
      ]
    },
    {
      id: 2,
      patient: 'Carlos Rodríguez',
      date: '2025-11-08',
      reason: 'Seguimiento Diabetes',
      diagnosis: 'Diabetes Mellitus Tipo 2 Controlada',
      vitalSigns: { bp: '130/85', temp: '36.8', weight: '82', height: '175', hr: '72' },
      treatment: 'Metformina 850mg dos veces al día',
      notes: 'Glucemia en ayunas: 110 mg/dL. Continuar con dieta y ejercicio.',
      attachments: [
        { name: 'Hemoglobina_glicosilada.pdf', type: 'pdf', size: '1.2 MB' },
        { name: 'Perfil_lipídico.pdf', type: 'pdf', size: '1.5 MB' },
        { name: 'Retinoscopía.jpg', type: 'image', size: '3.2 MB' }
      ]
    },
    {
      id: 3,
      patient: 'Ana Martínez',
      date: '2025-11-05',
      reason: 'Control Post-Operatorio',
      diagnosis: 'Post-operatorio de Apendicectomía',
      vitalSigns: { bp: '120/80', temp: '36.6', weight: '58', height: '160', hr: '68' },
      treatment: 'Antibiótico profiláctico completado',
      notes: 'Herida quirúrgica limpia, sin signos de infección. Evolución favorable.',
      attachments: [
        { name: 'Radiografía_abdomen.jpg', type: 'image', size: '4.1 MB' },
        { name: 'Informe_quirúrgico.pdf', type: 'pdf', size: '2.8 MB' }
      ]
    }
  ];

  const records = allRecords.filter(record => {
    const matchesSearch = record.patient.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         record.diagnosis.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         record.reason.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  if (selectedRecord) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setSelectedRecord(null)}
            className="text-slate-600 hover:text-slate-800 font-medium"
          >
            ← Volver a registros
          </button>
          <div className="flex gap-2">
            <button
              onClick={() => setShowAttachments(true)}
              className="bg-slate-100 text-slate-700 py-2 px-4 rounded-xl font-medium hover:bg-slate-200 transition-all flex items-center gap-2"
            >
              <Paperclip className="w-4 h-4" />
              Adjuntos ({selectedRecord.attachments?.length || 0})
            </button>
            <button className="bg-gradient-to-r from-blue-500 to-green-500 text-white py-2 px-4 rounded-xl font-medium hover:shadow-lg transition-all flex items-center gap-2">
              <Download className="w-4 h-4" />
              Exportar PDF
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 lg:p-8">
          <div className="flex items-start justify-between mb-6 pb-6 border-b border-slate-200">
            <div>
              <h2 className="text-2xl font-bold text-slate-800 mb-2">Historia Clínica</h2>
              <div className="flex items-center gap-4 text-sm text-slate-600">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4" />
                  {selectedRecord.patient}
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  {new Date(selectedRecord.date).toLocaleDateString('es-ES', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                  })}
                </div>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm text-slate-500">ID del Registro</p>
              <p className="font-mono text-slate-800 font-semibold">#HC-{selectedRecord.id.toString().padStart(6, '0')}</p>
            </div>
          </div>

          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">Motivo de Consulta</h3>
              <p className="text-slate-800">{selectedRecord.reason}</p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">Signos Vitales</h3>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div className="bg-blue-50 rounded-xl p-4">
                  <p className="text-xs text-slate-600 mb-1">Presión Arterial</p>
                  <p className="text-lg font-bold text-slate-800">{selectedRecord.vitalSigns.bp}</p>
                  <p className="text-xs text-slate-500">mmHg</p>
                </div>
                <div className="bg-green-50 rounded-xl p-4">
                  <p className="text-xs text-slate-600 mb-1">Temperatura</p>
                  <p className="text-lg font-bold text-slate-800">{selectedRecord.vitalSigns.temp}°</p>
                  <p className="text-xs text-slate-500">Celsius</p>
                </div>
                <div className="bg-purple-50 rounded-xl p-4">
                  <p className="text-xs text-slate-600 mb-1">Peso</p>
                  <p className="text-lg font-bold text-slate-800">{selectedRecord.vitalSigns.weight}</p>
                  <p className="text-xs text-slate-500">kg</p>
                </div>
                <div className="bg-amber-50 rounded-xl p-4">
                  <p className="text-xs text-slate-600 mb-1">Altura</p>
                  <p className="text-lg font-bold text-slate-800">{selectedRecord.vitalSigns.height}</p>
                  <p className="text-xs text-slate-500">cm</p>
                </div>
                <div className="bg-red-50 rounded-xl p-4">
                  <p className="text-xs text-slate-600 mb-1">Frecuencia Cardíaca</p>
                  <p className="text-lg font-bold text-slate-800">{selectedRecord.vitalSigns.hr}</p>
                  <p className="text-xs text-slate-500">lpm</p>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">Diagnóstico</h3>
              <div className="bg-slate-50 rounded-xl p-4">
                <p className="text-slate-800">{selectedRecord.diagnosis}</p>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">Tratamiento</h3>
              <div className="bg-slate-50 rounded-xl p-4">
                <p className="text-slate-800">{selectedRecord.treatment}</p>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">Notas de Exploración</h3>
              <div className="bg-slate-50 rounded-xl p-4">
                <p className="text-slate-800">{selectedRecord.notes}</p>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200">
            <div className="flex items-center justify-between text-sm text-slate-600">
              <div>
                <p className="font-semibold">Dr. Roberto Silva</p>
                <p className="text-slate-500">Medicina General • Lic. MED-12345</p>
              </div>
              <div className="text-right">
                <p>Firma Digital</p>
                <div className="mt-2 h-12 w-32 bg-slate-100 rounded flex items-center justify-center text-xs text-slate-400">
                  Firmado electrónicamente
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-3">
            <button className="px-4 py-3 bg-slate-100 text-slate-700 rounded-xl font-medium hover:bg-slate-200 transition-all flex items-center justify-center gap-2">
              <Edit className="w-4 h-4" />
              Editar Historia
            </button>
            <button className="px-4 py-3 bg-blue-100 text-blue-700 rounded-xl font-medium hover:bg-blue-200 transition-all flex items-center justify-center gap-2">
              <Plus className="w-4 h-4" />
              Nueva Nota
            </button>
            <button className="px-4 py-3 bg-red-100 text-red-700 rounded-xl font-medium hover:bg-red-200 transition-all flex items-center justify-center gap-2">
              <Trash2 className="w-4 h-4" />
              Eliminar
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Historias Clínicas</h2>
          <p className="text-sm text-slate-500 mt-1">{records.length} registros en el sistema</p>
        </div>
        <button
          onClick={() => setShowNewRecord(true)}
          className="bg-gradient-to-r from-blue-500 to-green-500 text-white py-3 px-6 rounded-xl font-medium hover:shadow-lg transition-all flex items-center gap-2"
        >
          <FileText className="w-5 h-5" />
          Nueva Historia
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
        <div className="flex flex-col md:flex-row gap-4 mb-6">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por paciente, diagnóstico o fecha..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
            />
          </div>
          <div className="relative">
            <button
              onClick={() => setShowFilterMenu(!showFilterMenu)}
              className="px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 hover:bg-slate-100 transition-all flex items-center gap-2"
            >
              <Filter className="w-5 h-5 text-slate-600" />
              <span className="font-medium text-slate-700">Filtros</span>
            </button>
            {showFilterMenu && (
              <div className="absolute right-0 top-full mt-2 w-72 bg-white rounded-xl shadow-lg border border-slate-200 z-10 p-4">
                <h4 className="font-semibold text-slate-800 mb-3">Filtros Avanzados</h4>
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600 block mb-1">Rango de Fechas</label>
                    <div className="flex gap-2">
                      <input type="date" className="w-full px-3 py-2 bg-slate-50 rounded-lg border border-slate-200 text-sm" />
                      <input type="date" className="w-full px-3 py-2 bg-slate-50 rounded-lg border border-slate-200 text-sm" />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 block mb-1">Tipo de Consulta</label>
                    <select className="w-full px-3 py-2 bg-slate-50 rounded-lg border border-slate-200 text-sm">
                      <option value="">Todas</option>
                      <option value="general">Consulta General</option>
                      <option value="seguimiento">Seguimiento</option>
                      <option value="emergencia">Emergencia</option>
                      <option value="postoperatorio">Post-Operatorio</option>
                    </select>
                  </div>
                  <div>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" className="rounded" />
                      <span className="text-sm text-slate-700">Solo con archivos adjuntos</span>
                    </label>
                  </div>
                  <button className="w-full bg-blue-500 text-white py-2 rounded-lg hover:bg-blue-600 transition-colors text-sm font-medium">
                    Aplicar Filtros
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-3">
          {records.map((record) => (
            <div
              key={record.id}
              onClick={() => setSelectedRecord(record)}
              className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/50 transition-all cursor-pointer group"
            >
              <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-green-100 rounded-xl flex items-center justify-center">
                <FileText className="w-6 h-6 text-blue-600" />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 mb-1">
                  <h4 className="font-semibold text-slate-800">{record.patient}</h4>
                  <span className="text-xs text-slate-500">
                    {new Date(record.date).toLocaleDateString('es-ES')}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-sm text-slate-600">
                  <span>{record.reason}</span>
                  <span className="text-slate-400">•</span>
                  <span className="text-blue-600">{record.diagnosis}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {record.attachments && record.attachments.length > 0 && (
                  <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-lg text-xs font-medium flex items-center gap-1">
                    <Paperclip className="w-3 h-3" />
                    {record.attachments.length}
                  </span>
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    console.log('Descargar PDF');
                  }}
                  className="p-2 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200 transition-colors opacity-0 group-hover:opacity-100"
                >
                  <Download className="w-4 h-4" />
                </button>
                <Activity className="w-5 h-5 text-slate-300 group-hover:text-blue-500 transition-colors" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl p-6 text-white">
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="text-blue-100 text-sm mb-1">Total de Registros</p>
              <p className="text-3xl font-bold">{records.length}</p>
            </div>
            <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
          </div>
          <p className="text-sm text-blue-100">Historias clínicas completas</p>
        </div>

        <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-2xl p-6 text-white">
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="text-green-100 text-sm mb-1">Documentos Adjuntos</p>
              <p className="text-3xl font-bold">48</p>
            </div>
            <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
              <Upload className="w-6 h-6" />
            </div>
          </div>
          <p className="text-sm text-green-100">Estudios y laboratorios</p>
        </div>

        {showNewRecord && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
              <div className="sticky top-0 bg-white border-b border-slate-200 p-6 flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-slate-800">Nueva Historia Clínica</h2>
                  <p className="text-sm text-slate-500 mt-1">Registrar consulta médica completa</p>
                </div>
                <button
                  onClick={() => setShowNewRecord(false)}
                  className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-slate-600" />
                </button>
              </div>

              <div className="p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Paciente *</label>
                    <select className="w-full px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all">
                      <option value="">Seleccionar paciente</option>
                      <option value="maria">María González</option>
                      <option value="carlos">Carlos Rodríguez</option>
                      <option value="ana">Ana Martínez</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Fecha de Consulta *</label>
                    <input type="date" className="w-full px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all" />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Motivo de Consulta *</label>
                  <input type="text" placeholder="Ej: Control anual, Dolor abdominal..." className="w-full px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all" />
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-slate-800 mb-3">Signos Vitales</h3>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Presión (mmHg)</label>
                      <input type="text" placeholder="120/80" className="w-full px-3 py-2 bg-slate-50 rounded-lg border border-slate-200 focus:border-blue-400 focus:outline-none text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Temp (°C)</label>
                      <input type="text" placeholder="36.5" className="w-full px-3 py-2 bg-slate-50 rounded-lg border border-slate-200 focus:border-blue-400 focus:outline-none text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Peso (kg)</label>
                      <input type="text" placeholder="70" className="w-full px-3 py-2 bg-slate-50 rounded-lg border border-slate-200 focus:border-blue-400 focus:outline-none text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Altura (cm)</label>
                      <input type="text" placeholder="170" className="w-full px-3 py-2 bg-slate-50 rounded-lg border border-slate-200 focus:border-blue-400 focus:outline-none text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">FC (lpm)</label>
                      <input type="text" placeholder="72" className="w-full px-3 py-2 bg-slate-50 rounded-lg border border-slate-200 focus:border-blue-400 focus:outline-none text-sm" />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Diagnóstico *</label>
                  <textarea rows={3} placeholder="Describir diagnóstico..." className="w-full px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all resize-none" />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Tratamiento *</label>
                  <textarea rows={3} placeholder="Indicaciones y medicamentos..." className="w-full px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all resize-none" />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Notas de Exploración</label>
                  <textarea rows={4} placeholder="Observaciones adicionales..." className="w-full px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all resize-none" />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Archivos Adjuntos</label>
                  <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center hover:border-blue-400 transition-colors cursor-pointer">
                    <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                    <p className="text-sm text-slate-600 mb-1">Arrastra archivos o haz clic para cargar</p>
                    <p className="text-xs text-slate-500">PDF, JPG, PNG hasta 10MB</p>
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    onClick={() => setShowNewRecord(false)}
                    className="flex-1 px-6 py-3 bg-slate-100 text-slate-700 rounded-xl font-medium hover:bg-slate-200 transition-all"
                  >
                    Cancelar
                  </button>
                  <button className="flex-1 px-6 py-3 bg-gradient-to-r from-blue-500 to-green-500 text-white rounded-xl font-medium hover:shadow-lg transition-all">
                    Guardar Historia Clínica
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {showAttachments && selectedRecord && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full">
              <div className="bg-gradient-to-r from-blue-500 to-green-500 text-white p-6 rounded-t-2xl flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold">Archivos Adjuntos</h2>
                  <p className="text-blue-100 text-sm mt-1">{selectedRecord.patient}</p>
                </div>
                <button
                  onClick={() => setShowAttachments(false)}
                  className="p-2 hover:bg-white/20 rounded-lg transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="p-6">
                <div className="space-y-3">
                  {selectedRecord.attachments?.map((file: any, index: number) => (
                    <div key={index} className="flex items-center gap-4 p-4 bg-slate-50 rounded-xl hover:bg-slate-100 transition-colors">
                      <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${file.type === 'pdf' ? 'bg-red-100' : 'bg-blue-100'}`}>
                        {file.type === 'pdf' ? (
                          <FileText className={`w-6 h-6 ${file.type === 'pdf' ? 'text-red-600' : 'text-blue-600'}`} />
                        ) : (
                          <Image className="w-6 h-6 text-blue-600" />
                        )}
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold text-slate-800">{file.name}</h4>
                        <p className="text-sm text-slate-500">{file.size}</p>
                      </div>
                      <div className="flex gap-2">
                        <button className="p-2 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200 transition-colors">
                          <Eye className="w-4 h-4" />
                        </button>
                        <button className="p-2 bg-green-100 text-green-600 rounded-lg hover:bg-green-200 transition-colors">
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  onClick={() => setShowAttachments(false)}
                  className="w-full mt-6 px-6 py-3 bg-slate-100 text-slate-700 rounded-xl font-medium hover:bg-slate-200 transition-all"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
