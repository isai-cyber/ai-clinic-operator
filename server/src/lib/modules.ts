/**
 * Módulos funcionales por clínica. El súper administrador los activa o desactiva
 * desde el panel; el backend los hace cumplir con `requireFeature` y el frontend
 * oculta la navegación correspondiente. Para agregar un módulo nuevo basta con
 * declararlo aquí y proteger sus rutas con requireFeature('<id>').
 */
export const CLINIC_MODULES = [
  { id: 'patients', name: 'Pacientes', description: 'Expedientes demográficos y estado', core: true },
  { id: 'appointments', name: 'Agenda', description: 'Citas y agenda digital', core: true },
  { id: 'medical_records', name: 'Historias clínicas', description: 'Consultas, diagnósticos y recetas', core: false },
  { id: 'analytics', name: 'Analíticas', description: 'Tendencias y demografía', core: false },
  { id: 'ai_assistant', name: 'Asistente IA', description: 'Agente LangGraph + DeepSeek por profesional', core: false },
  { id: 'team', name: 'Equipo', description: 'Invitar miembros y asignar roles', core: false },
] as const;

export type ModuleId = (typeof CLINIC_MODULES)[number]['id'];

/** Combina los valores por defecto (todo activo) con los ajustes de la clínica. */
export function resolveFeatures(stored: Record<string, boolean> | null | undefined): Record<ModuleId, boolean> {
  const result = {} as Record<ModuleId, boolean>;
  for (const m of CLINIC_MODULES) {
    result[m.id] = m.core ? true : stored?.[m.id] !== false;
  }
  return result;
}
