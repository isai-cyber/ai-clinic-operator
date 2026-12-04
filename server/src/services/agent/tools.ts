import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { scope, seesWholeClinic, type AuthedRequest, type Role } from '../../middleware/auth.js';

export interface AgentContext {
  userId: string;
  orgId: string;
  role: Role;
}

/**
 * Herramientas del agente. Todas reutilizan `scope()`: el agente sólo puede ver
 * lo mismo que el usuario que lo usa (su clínica y, si es doctor, sólo sus datos).
 */
export function makeClinicTools(ctx: AgentContext) {
  const req = { userId: ctx.userId, orgId: ctx.orgId, role: ctx.role, query: {} } as unknown as AuthedRequest;
  const clinical = ctx.role !== 'assistant';

  const buscarPacientes = tool(
    async ({ texto }) => {
      const s = scope(req, 'p', [`%${texto}%`]);
      const r = await pool.query(
        `SELECT p.id, p.full_name, p.date_of_birth, p.status, p.phone, p.allergies, p.chronic_conditions, pr.full_name AS doctor
         FROM patients p LEFT JOIN profiles pr ON pr.id = p.user_id
         WHERE p.full_name ILIKE $1 AND ${s.where} ORDER BY p.full_name LIMIT 10`,
        s.params
      );
      return r.rows.length ? JSON.stringify(r.rows) : 'No se encontraron pacientes con ese nombre.';
    },
    {
      name: 'buscar_pacientes',
      description: 'Busca pacientes por nombre (parcial). Devuelve id, edad, estado, alergias y condiciones crónicas.',
      schema: z.object({ texto: z.string().describe('Nombre o parte del nombre del paciente') }),
    }
  );

  const resumenPaciente = tool(
    async ({ paciente_id }) => {
      const s = scope(req, 'p', [paciente_id]);
      const p = await pool.query(`SELECT p.* FROM patients p WHERE p.id = $1 AND ${s.where}`, s.params);
      if (!p.rows[0]) return 'Paciente no encontrado en tu alcance.';
      const [records, rx, appts, alerts] = await Promise.all([
        clinical
          ? pool.query(
              `SELECT consultation_date, reason_for_visit, diagnosis, treatment, vital_signs FROM medical_records
               WHERE patient_id = $1 AND organization_id = $2 ORDER BY consultation_date DESC LIMIT 5`,
              [paciente_id, ctx.orgId]
            )
          : Promise.resolve({ rows: [] }),
        clinical
          ? pool.query(
              `SELECT issued_date, medications, instructions FROM prescriptions
               WHERE patient_id = $1 AND organization_id = $2 ORDER BY issued_date DESC LIMIT 3`,
              [paciente_id, ctx.orgId]
            )
          : Promise.resolve({ rows: [] }),
        pool.query(
          `SELECT appointment_date, status, reason FROM appointments
           WHERE patient_id = $1 AND organization_id = $2 ORDER BY appointment_date DESC LIMIT 5`,
          [paciente_id, ctx.orgId]
        ),
        pool.query(
          `SELECT title, description, priority FROM medical_alerts
           WHERE patient_id = $1 AND organization_id = $2 AND status = 'pendiente'`,
          [paciente_id, ctx.orgId]
        ),
      ]);
      return JSON.stringify({
        paciente: p.rows[0],
        historias: records.rows,
        recetas: rx.rows,
        citas: appts.rows,
        alertas: alerts.rows,
        nota: clinical ? undefined : 'Tu rol (asistente) no tiene acceso a historias clínicas ni recetas.',
      });
    },
    {
      name: 'resumen_paciente',
      description: 'Expediente resumido de un paciente: datos, últimas consultas, recetas, citas y alertas. Requiere el id (usa buscar_pacientes primero).',
      schema: z.object({ paciente_id: z.string().describe('UUID del paciente') }),
    }
  );

  const agenda = tool(
    async ({ desde, dias }) => {
      const start = desde ? new Date(`${desde}T00:00:00`) : new Date(new Date().setHours(0, 0, 0, 0));
      const end = new Date(start);
      end.setDate(end.getDate() + (dias ?? 1));
      const s = scope(req, 'a', [start.toISOString(), end.toISOString()]);
      const r = await pool.query(
        `SELECT a.appointment_date, a.status, a.type, a.reason, pa.full_name AS paciente, pr.full_name AS doctor
         FROM appointments a LEFT JOIN patients pa ON pa.id = a.patient_id LEFT JOIN profiles pr ON pr.id = a.user_id
         WHERE a.appointment_date >= $1 AND a.appointment_date < $2 AND ${s.where}
         ORDER BY a.appointment_date`,
        s.params
      );
      return r.rows.length ? JSON.stringify(r.rows) : 'No hay citas en ese periodo.';
    },
    {
      name: 'consultar_agenda',
      description: 'Lista las citas desde una fecha (YYYY-MM-DD, por defecto hoy) durante N días (por defecto 1).',
      schema: z.object({
        desde: z.string().optional().describe('Fecha inicial YYYY-MM-DD'),
        dias: z.number().int().min(1).max(31).optional().describe('Número de días a consultar'),
      }),
    }
  );

  const alertas = tool(
    async () => {
      const s = scope(req, 'al');
      const r = await pool.query(
        `SELECT al.title, al.description, al.priority, al.due_date, pa.full_name AS paciente
         FROM medical_alerts al LEFT JOIN patients pa ON pa.id = al.patient_id
         WHERE al.status = 'pendiente' AND ${s.where} ORDER BY al.due_date NULLS LAST LIMIT 20`,
        s.params
      );
      return r.rows.length ? JSON.stringify(r.rows) : 'No hay alertas pendientes.';
    },
    { name: 'alertas_pendientes', description: 'Alertas médicas pendientes (recetas por renovar, estudios, controles).', schema: z.object({}) }
  );

  const estadisticas = tool(
    async () => {
      const sp = scope(req, 'p');
      const sa = scope(req, 'a');
      const [p, a] = await Promise.all([
        pool.query(`SELECT p.status, count(*)::int AS total FROM patients p WHERE ${sp.where} GROUP BY 1`, sp.params),
        pool.query(
          `SELECT a.status, count(*)::int AS total FROM appointments a
           WHERE ${sa.where} AND a.appointment_date >= date_trunc('month', now()) GROUP BY 1`,
          sa.params
        ),
      ]);
      return JSON.stringify({
        alcance: seesWholeClinic(ctx.role) ? 'toda la clínica' : 'sólo tus pacientes',
        pacientes_por_estado: p.rows,
        citas_del_mes_por_estado: a.rows,
      });
    },
    { name: 'estadisticas', description: 'Métricas rápidas: pacientes por estado y citas del mes por estado.', schema: z.object({}) }
  );

  const crearNota = tool(
    async ({ contenido, titulo, paciente_id }) => {
      if (paciente_id) {
        const s = scope(req, 'p', [paciente_id]);
        const ok = await pool.query(`SELECT 1 FROM patients p WHERE p.id = $1 AND ${s.where}`, s.params);
        if (!ok.rows[0]) return 'Paciente no encontrado; la nota no se guardó.';
      }
      await pool.query(
        `INSERT INTO notes (organization_id, user_id, patient_id, title, content, category) VALUES ($1,$2,$3,$4,$5,'asistente')`,
        [ctx.orgId, ctx.userId, paciente_id || null, titulo || null, contenido]
      );
      return 'Nota guardada en tus notas personales.';
    },
    {
      name: 'crear_nota',
      description: 'Guarda una nota personal del usuario (opcionalmente ligada a un paciente). Úsala sólo si el usuario lo pide.',
      schema: z.object({
        contenido: z.string(),
        titulo: z.string().optional(),
        paciente_id: z.string().optional(),
      }),
    }
  );

  return [buscarPacientes, resumenPaciente, agenda, alertas, estadisticas, crearNota];
}
