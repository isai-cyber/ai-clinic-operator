import { X, Search, User, Phone, Calendar } from 'lucide-react';
import { useState } from 'react';

interface AllPatientsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AllPatientsModal({ isOpen, onClose }: AllPatientsModalProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const allPatients = [
    { name: 'María González', age: 45, phone: '+1 (555) 123-4567', lastVisit: '10 Nov 2025', status: 'activo' },
    { name: 'Carlos Rodríguez', age: 58, phone: '+1 (555) 234-5678', lastVisit: '08 Nov 2025', status: 'seguimiento' },
    { name: 'Ana Martínez', age: 62, phone: '+1 (555) 345-6789', lastVisit: '05 Nov 2025', status: 'activo' },
    { name: 'Luis Fernández', age: 34, phone: '+1 (555) 456-7890', lastVisit: '03 Nov 2025', status: 'activo' },
    { name: 'Rosa Silva', age: 52, phone: '+1 (555) 567-8901', lastVisit: '01 Nov 2025', status: 'revision' },
    { name: 'Pedro López', age: 47, phone: '+1 (555) 678-9012', lastVisit: '28 Oct 2025', status: 'activo' },
    { name: 'Juan Pérez', age: 65, phone: '+1 (555) 789-0123', lastVisit: '25 Oct 2025', status: 'seguimiento' }
  ];

  const filteredPatients = allPatients.filter(patient =>
    patient.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const statusColors = {
    activo: 'bg-green-100 text-green-700',
    seguimiento: 'bg-blue-100 text-blue-700',
    emergencia: 'bg-red-100 text-red-700',
    revision: 'bg-amber-100 text-amber-700'
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="bg-white border-b border-slate-200 p-6 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-slate-800">Todos los Pacientes</h2>
            <p className="text-sm text-slate-500 mt-1">{filteredPatients.length} pacientes registrados</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-slate-600" />
          </button>
        </div>

        <div className="p-6 border-b border-slate-200">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar pacientes..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="space-y-3">
            {filteredPatients.map((patient, index) => (
              <div
                key={index}
                className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/50 transition-all cursor-pointer"
              >
                <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-green-100 rounded-full flex items-center justify-center text-blue-600 font-semibold">
                  {patient.name.split(' ').map(n => n[0]).join('')}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="font-semibold text-slate-800">{patient.name}</h4>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColors[patient.status as keyof typeof statusColors]}`}>
                      {patient.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-slate-600">
                    <span className="flex items-center gap-1">
                      <User className="w-3 h-3" />
                      {patient.age} años
                    </span>
                    <span className="flex items-center gap-1">
                      <Phone className="w-3 h-3" />
                      {patient.phone}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {patient.lastVisit}
                    </span>
                  </div>
                </div>

                <button className="px-4 py-2 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200 transition-colors text-sm font-medium">
                  Ver Detalles
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-200 p-6 bg-slate-50">
          <button
            onClick={onClose}
            className="w-full px-6 py-3 bg-slate-200 text-slate-700 rounded-xl font-medium hover:bg-slate-300 transition-all"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
