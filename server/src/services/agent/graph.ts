import { ChatDeepSeek } from '@langchain/deepseek';
import { StateGraph, MessagesAnnotation, START, END } from '@langchain/langgraph';
import { ToolNode, toolsCondition } from '@langchain/langgraph/prebuilt';
import { AIMessage, HumanMessage, SystemMessage, type BaseMessage } from '@langchain/core/messages';
import { makeClinicTools, type AgentContext } from './tools.js';

export interface AgentProfile extends AgentContext {
  fullName: string;
  clinicName: string;
}

function systemPrompt(p: AgentProfile) {
  const roleText: Record<string, string> = {
    owner: 'dueño de la clínica (ve toda la clínica)',
    admin: 'administrador (ve toda la clínica)',
    doctor: 'doctor (sólo ve sus propios pacientes)',
    assistant: 'asistente/recepción (agenda y pacientes; sin historias clínicas)',
  };
  return `Eres el operador clínico de IA de "${p.clinicName}". Hablas con ${p.fullName}, ${roleText[p.role]}.
Fecha y hora actual: ${new Date().toLocaleString('es-MX', { dateStyle: 'full', timeStyle: 'short' })}.

- Responde en español, breve y estructurado (listas numeradas cuando ayude).
- Usa las herramientas para consultar datos reales de la clínica; nunca inventes pacientes, citas ni resultados.
- Si necesitas un paciente, búscalo primero con buscar_pacientes y luego usa su id.
- No tienes acceso a información fuera del alcance del usuario; si algo no aparece, dilo.
- Puedes redactar recetas, indicaciones y traducciones como borrador para que el profesional las revise.
- No eres un dispositivo médico: no diagnostiques de forma definitiva; la decisión clínica es del profesional.`;
}

/**
 * Grafo LangGraph del asistente: nodo "agent" (DeepSeek con herramientas) y nodo
 * "tools" (ToolNode). El agente itera agent → tools → agent hasta dar una respuesta final.
 */
export function buildClinicAgent(profile: AgentProfile, onTool?: (name: string) => void) {
  const tools = makeClinicTools(profile);
  const model = new ChatDeepSeek({
    apiKey: process.env.DEEPSEEK_API_KEY,
    model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
    temperature: 0.3,
    ...(process.env.DEEPSEEK_BASE_URL ? { configuration: { baseURL: process.env.DEEPSEEK_BASE_URL } } : {}),
  }).bindTools(tools);

  const toolNode = new ToolNode(tools);

  async function callModel(state: typeof MessagesAnnotation.State) {
    const response = await model.invoke([new SystemMessage(systemPrompt(profile)), ...state.messages]);
    for (const call of (response as AIMessage).tool_calls ?? []) onTool?.(call.name);
    return { messages: [response] };
  }

  return new StateGraph(MessagesAnnotation)
    .addNode('agent', callModel)
    .addNode('tools', toolNode)
    .addEdge(START, 'agent')
    .addConditionalEdges('agent', toolsCondition, ['tools', END])
    .addEdge('tools', 'agent')
    .compile();
}

export function toLangChainHistory(rows: { role: 'user' | 'assistant'; content: string }[]): BaseMessage[] {
  return rows.map((r) => (r.role === 'user' ? new HumanMessage(r.content) : new AIMessage(r.content)));
}

export function messageText(message: BaseMessage): string {
  const c = message.content;
  if (typeof c === 'string') return c;
  return c
    .map((part) => (typeof part === 'string' ? part : 'text' in part ? String(part.text) : ''))
    .join('');
}
