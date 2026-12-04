import { useEffect, useState } from 'react';
import { FileText, Search, Plus, X, Calendar, User, Printer, Trash2, Activity, Thermometer, Weight, Ruler, HeartPulse } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';

interface RecordRow {
  id: string;
  patient_id: string;
  patient_name?: string;
  doctor_name?: string;
  consultation_date: string;
  reason_for_visit?: string;
  diagnosis?: string;
  treatment?: string;
  examination_notes?: string;
  vital_signs: { blood_pressure?: string; temperature?: number; weight?: number; height?: number; heart_rate?: number };
}

const EMPTY = {
  patient_id: '',
  reason_for_visit: '',
  diagnosis: '',
  treatment: '',
  examination_notes: '',
  blood_pressure: '',
  temperature: '',
  weight: '',
  height: '',
  heart_rate: '',
};

export function MedicalRecords() {
  const { role } = useAuth();
  const [records, setRecords] = useState<RecordRow[]>([]);
  const [patients, setPatients] = useState<{ id: string; full_name: string }[]>([]);
  const [selected, setSelected] = useState<RecordRow | null>(null);
  const [search, setSearch] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seesClinic = role === 'owner' || role === 'admin';

  async function load() {
    setLoading(true);
    try {
      const rows: RecordRow[] = await api.get('/api/medical-records');
      setRecords(rows);
      setSelected((cur) => rows.find((r) => r.id === cur?.id) || rows[0] || null);
    } catch (err) {
      setError((err as Error).message);
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
    api.get('/api/patients').then(setPatients).catch(() => {});
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const num = (v: string) => (v ? Number(v) : undefined);
    try {
      await api.post('/api/medical-records', {
        patient_id: form.patient_id,
        reason_for_visit: form.reason_for_visit,
        diagnosis: form.diagnosis,
        treatment: form.treatment,
        examination_notes: form.examination_notes,
        vital_signs: {
          blood_pressure: form.blood_pressure || undefined,
          temperature: num(form.temperature),
          weight: num(form.weight),
          height: num(form.height),
          heart_rate: num(form.heart_rate),
        },
      });
      setForm(EMPTY);
      setShowNew(false);
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function remove(id: string) {
    if (!confirm('¿Eliminar este registro clínico?')) return;
    await api.delete(`/api/medical-records/${id}`).catch((err) => alert(err.message));
    load();
  }

  const filtered = records.filter((r) =>
    [r.patient_name, r.diagnosis, r.reason_for_visit].some((v) => v?.toLowerCase().includes(search.toLowerCase()))
  );

  const vitals = selected
    ? [
        { label: 'Presión', value: selected.vital_signs?.blood_pressure, unit: 'mmHg', icon: Activity, tint: 'from-sky-100' },
        { label: 'Temperatura', value: selected.vital_signs?.temperature, unit: '°C', icon: Thermometer, tint: 'from-amber-100' },
        { label: 'Peso', value: selected.vital_signs?.weight, unit: 'kg', icon: Weight, tint: 'from-violet-100' },
        { label: 'Altura', value: selected.vital_signs?.height, unit: 'cm', icon: Ruler, tint: 'from-emerald-100' },
        { label: 'Pulso', value: selected.vital_signs?.heart_rate, unit: 'lpm', icon: HeartPulse, tint: 'from-rose-100' },
      ]
    : [];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <div className="xl:col-span-5 card p-5 flex flex-col max-h-[calc(100vh-170px)]">
        <div className="flex items-center gap-2 mb-4">
          <div className="flex items-center gap-2 rounded-full bg-white/70 border border-white px-4 py-2 flex-1">
            <Search className="w-4 h-4 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Paciente o diagnóstico…" className="bg-transparent outline-none text-sm flex-1" />
          </div>
          <button onClick={() => setShowNew(true)} className="btn-ink px-4" aria-label="Nueva historia">
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Nueva</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {loading && <p className="muted text-center py-8">Cargando…</p>}
          {!loading && filtered.length === 0 && (
            <div className="text-center py-10">
              <FileText className="w-9 h-9 text-slate-300 mx-auto mb-2" />
              <p className="muted">Aún no hay historias clínicas</p>
            </div>
          )}
          {filtered.map((r) => (
            <button
              key={r.id}
              onClick={() => setSelected(r)}
              className={`w-full text-left rounded-3xl border p-3 transition ${
                selected?.id === r.id ? 'bg-white border-white shadow-sm' : 'bg-white/50 border-white/70 hover:bg-white/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-slate-900 truncate">{r.patient_name}</span>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {new Date(r.consultation_date).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate mt-0.5">{r.diagnosis || r.reason_for_visit || 'Sin diagnóstico'}</p>
              {seesClinic && r.doctor_name && <p className="text-[11px] text-slate-400 mt-0.5">{r.doctor_name}</p>}
            </button>
          ))}
        </div>
      </div>

      <div className="xl:col-span-7 card p-6">
        {!selected ? (
          <p className="muted text-center py-16">Selecciona un registro</p>
        ) : (
          <div className="space-y-6 fade-up">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-normal text-slate-900">{selected.patient_name}</h2>
                <div className="flex flex-wrap gap-4 muted mt-1">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-4 h-4" />
                    {new Date(selected.consultation_date).toLocaleDateString('es-MX', { dateStyle: 'long' })}
                  </span>
                  {selected.doctor_name && (
                    <span className="flex items-center gap-1.5">
                      <User className="w-4 h-4" />
                      {selected.doctor_name}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => window.print()} className="icon-btn" title="Imprimir">
                  <Printer className="w-4 h-4" />
                </button>
                <button onClick={() => remove(selected.id)} className="icon-btn hover:text-red-600" title="Eliminar">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {vitals.map((v) => (
                <div key={v.label} className={`rounded-3xl bg-gradient-to-br ${v.tint} to-white/70 border border-white p-3`}>
                  <v.icon className="w-4 h-4 text-slate-500" />
                  <p className="mt-2 text-xl font-light text-slate-900">{v.value ?? '—'}</p>
                  <p className="text-[11px] text-slate-500">
                    {v.label} {v.value != null ? `· ${v.unit}` : ''}
                  </p>
                </div>
              ))}
            </div>

            {[
              ['Motivo de consulta', selected.reason_for_visit],
              ['Exploración', selected.examination_notes],
              ['Diagnóstico', selected.diagnosis],
              ['Tratamiento', selected.treatment],
            ].map(([label, value]) => (
              <div key={label}>
                <h3 className="label">{label}</h3>
                <p className="text-sm text-slate-800 whitespace-pre-wrap rounded-2xl bg-white/60 border border-white px-4 py-3">{value || '—'}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {showNew && (
        <div className="modal-backdrop">
          <form onSubmit={save} className="modal-panel max-w-2xl max-h-[90vh] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-normal text-slate-900">Nueva historia clínica</h2>
              <button type="button" onClick={() => setShowNew(false)} className="icon-btn">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="label">Paciente</label>
              <select required className="field" value={form.patient_id} onChange={(e) => setForm({ ...form, patient_id: e.target.value })}>
                <option value="">Seleccionar…</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {(
                [
                  ['blood_pressure', 'Presión', '120/80'],
                  ['temperature', 'Temp °C', '36.5'],
                  ['weight', 'Peso kg', '70'],
                  ['height', 'Altura cm', '170'],
                  ['heart_rate', 'Pulso', '72'],
                ] as const
              ).map(([key, label, ph]) => (
                <div key={key}>
                  <label className="label">{label}</label>
                  <input className="field py-2.5" placeholder={ph} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
                </div>
              ))}
            </div>
            {(
              [
                ['reason_for_visit', 'Motivo de consulta'],
                ['examination_notes', 'Exploración'],
                ['diagnosis', 'Diagnóstico'],
                ['treatment', 'Tratamiento'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className="label">{label}</label>
                <textarea rows={2} className="field resize-none" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              </div>
            ))}
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setShowNew(false)} className="btn-soft">
                Cancelar
              </button>
              <button className="btn-ink">Guardar historia</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
