import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useAuth, ROLE_LABELS, type Role } from '../../contexts/AuthContext';

interface Props {
  value: string;
  onChange: (id: string) => void;
  isOpen: boolean;
  hint?: string;
}

/**
 * Selector de profesional responsable. Sólo aparece para quienes ven toda la clínica
 * (dueño, administrador y asistente); un doctor siempre registra a su nombre.
 */
export function DoctorSelect({ value, onChange, isOpen, hint }: Props) {
  const { role, user } = useAuth();
  const [doctors, setDoctors] = useState<{ id: string; full_name: string; role: Role }[]>([]);
  const visible = role === 'owner' || role === 'admin' || role === 'assistant';

  useEffect(() => {
    if (!isOpen || !visible) return;
    api
      .get('/api/team')
      .then((d) => setDoctors(d.members.filter((m: { role: Role }) => m.role !== 'assistant')))
      .catch(() => setDoctors([]));
  }, [isOpen, visible]);

  if (!visible || doctors.length <= 1) return null;

  return (
    <div>
      <label className="label">Profesional responsable</label>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="field">
        <option value="">{role === 'assistant' ? 'Automático' : 'Yo'}</option>
        {doctors
          .filter((d) => d.id !== user?.id)
          .map((d) => (
            <option key={d.id} value={d.id}>
              {d.full_name} · {ROLE_LABELS[d.role]}
            </option>
          ))}
      </select>
      {hint && <p className="text-xs text-slate-400 mt-1">{hint}</p>}
    </div>
  );
}
