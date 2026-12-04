# AI Clinic Operator

**Micro SaaS multiusuario para clínicas y consultorios, con un operador clínico de IA (LangGraph + DeepSeek).**

Cada clínica es un espacio de trabajo (tenant) aislado. Dentro de ella, cada profesional tiene su propio perfil, pacientes, agenda, notas y asistente de IA; el dueño y los administradores ven la clínica completa. Por encima de todos, un **súper administrador** de plataforma gestiona clínicas, usuarios, planes y módulos desde un panel modular.

> ⚠️ **No es un dispositivo médico certificado.** Ayuda a gestionar el flujo administrativo e informativo de una práctica. No ofrece diagnóstico ni tratamiento y no ha sido evaluado por ninguna autoridad regulatoria. Úsalo cumpliendo la normativa de datos de salud que te aplique (NOM-024, LFPDPPP, HIPAA, GDPR…). Ver [Datos y cumplimiento](#datos-y-cumplimiento).

## Capturas

| Dashboard | Asistente IA |
|---|---|
| ![Dashboard](docs/screenshots/01-dashboard.png) | ![Asistente IA](docs/screenshots/02-asistente-ia.png) |

| Equipo (multiusuario) | Historias clínicas |
|---|---|
| ![Equipo](docs/screenshots/03-equipo.png) | ![Historias](docs/screenshots/04-historias-clinicas.png) |

| Súper admin · Dashboard global | Súper admin · Clínicas y módulos |
|---|---|
| ![Súper admin](docs/screenshots/06-superadmin-dashboard.png) | ![Clínicas](docs/screenshots/07-superadmin-clinicas.png) |

| Acceso | Móvil |
|---|---|
| ![Login](docs/screenshots/09-login.png) | ![Móvil](docs/screenshots/10-movil.png) |

## Modelo multiusuario

| Rol | Alcance |
|---|---|
| **Súper administrador** (plataforma) | Dashboard global (MRR, clínicas, usuarios, crecimiento), clínicas (suspender/reactivar, asignar plan, activar/desactivar módulos), usuarios (desactivar, nombrar súper admins), suscripciones y bitácora de auditoría. Sólo métricas agregadas: **no lee expedientes**. |
| **Dueño** (clínica) | Toda la clínica, equipo, plan y facturación. |
| **Administrador** | Toda la clínica y el equipo (no puede nombrar otros administradores). |
| **Doctor** | Sólo **sus** pacientes, citas, historias, recetas y notas. |
| **Asistente** | Agenda y pacientes de toda la clínica; sin historias clínicas ni recetas. |

- El aislamiento se aplica en el backend (`scope()` en `server/src/middleware/auth.ts`): toda consulta filtra por `organization_id` y, para doctores, por `user_id`. La clínica activa llega en la cabecera `X-Organization-Id` y siempre se valida contra la membresía.
- Un usuario puede pertenecer a varias clínicas y cambiar entre ellas desde el selector superior.
- Invitaciones por enlace (7 días). Los asientos dependen del plan (`PLAN_SEATS_*`).
- La suscripción es **por clínica**; todos sus miembros la heredan.
- Al quitar a un miembro, sus registros pasan al dueño para que la clínica no pierda información.

### Súper administrador

Promueve una cuenta de cualquiera de estas formas:

```bash
# 1) Variable de entorno: se aplica al registrarse o iniciar sesión
SUPERADMIN_EMAILS=tu@correo.com

# 2) Script
cd server && npm run superadmin -- tu@correo.com
```

El panel es **modular**: cada módulo vive en `server/src/admin/modules/<id>.ts` y se registra en `server/src/admin/index.ts`; el frontend asocia el id con su vista en `src/components/admin/AdminPanel.tsx`. Con `ADMIN_MODULES=overview,organizations` habilitas sólo un subconjunto.

Los **módulos por clínica** (Historias clínicas, Analíticas, Asistente IA, Equipo) se declaran en `server/src/lib/modules.ts`; el súper admin los activa por clínica y el backend los hace cumplir con `requireFeature()`.

## Asistente IA: LangGraph + DeepSeek

`server/src/services/agent/` contiene un grafo **LangGraph** (`StateGraph` con nodos `agent` → `tools` → `agent`) que usa **DeepSeek** (`@langchain/deepseek`) como modelo. El agente tiene herramientas que consultan la base de datos con el mismo aislamiento que el usuario:

| Herramienta | Qué hace |
|---|---|
| `buscar_pacientes` | Busca pacientes por nombre |
| `resumen_paciente` | Expediente resumido (consultas, recetas, citas, alertas) |
| `consultar_agenda` | Citas por fecha/rango |
| `alertas_pendientes` | Recetas por renovar, estudios, controles |
| `estadisticas` | Pacientes por estado y citas del mes |
| `crear_nota` | Guarda una nota personal (sólo si el usuario lo pide) |

Cada profesional tiene su propio historial de conversación (`agent_messages`). Las respuestas y el estado ("Consultando agenda…") llegan al navegador por SSE. Para agregar herramientas, añádelas en `tools.ts`.

## Arquitectura

```
React + Vite (src/)  ──HTTP/SSE──►  Express (server/)  ──SQL──►  PostgreSQL
                                        │
                                        └── LangGraph agent ──► API de DeepSeek
```

## Puesta en marcha

Requisitos: Node.js 20+, Docker (para PostgreSQL) y una API key de [DeepSeek](https://platform.deepseek.com).

```bash
git clone https://github.com/isai-cyber/ai-clinic-operator.git
cd ai-clinic-operator
docker compose up -d                 # PostgreSQL en el puerto 5434
```

Backend:

```bash
cd server
cp .env.example .env                 # completa DATABASE_URL, JWT_SECRET, DEEPSEEK_API_KEY, SUPERADMIN_EMAILS
npm install
npm run db:migrate                   # idempotente: también migra bases existentes a multi-clínica
npm run dev                          # http://localhost:3001
```

Frontend (otra terminal, en la raíz):

```bash
cp .env.example .env                 # VITE_API_URL=http://localhost:3001
npm install
npm run dev                          # http://localhost:5173
```

Variables principales de `server/.env`:

| Variable | Descripción |
|---|---|
| `DATABASE_URL`, `JWT_SECRET` | Base de datos y firma de sesiones |
| `DEEPSEEK_API_KEY` | API key de DeepSeek (requerida para el asistente) |
| `DEEPSEEK_MODEL` | Por defecto `deepseek-chat` |
| `DEEPSEEK_BASE_URL` | Opcional, endpoint compatible con OpenAI |
| `SUPERADMIN_EMAILS` | Correos promovidos a súper administrador |
| `ADMIN_MODULES` | Módulos del panel de súper admin (vacío = todos) |
| `PLAN_SEATS_FREE/MONTHLY/YEARLY` | Usuarios incluidos por plan (1/5/10) |
| `STRIPE_SECRET_KEY` | Opcional, cobro con Stripe Checkout |

### Migrar una instalación existente

`npm run db:migrate` crea una clínica propia para cada usuario existente, lo nombra dueño y mueve ahí sus pacientes, citas, historias y suscripción. Se puede correr varias veces sin efectos duplicados.

## Diseño

Interfaz "glass": fondo pastel (lavanda, menta, rosa), tarjetas de vidrio esmerilado, botones tipo píldora en negro, rail de iconos lateral y acentos azul/durazno. Tipografía Outfit (autoalojada vía `@fontsource/outfit`). Los estilos base están en `src/index.css` (`.card`, `.btn-ink`, `.chip`, `.field`, `.arrow-btn`…).

## Datos y cumplimiento

Los datos de pacientes viven en tu PostgreSQL. Salen de tu infraestructura sólo: (a) a Stripe si activas cobros y (b) a DeepSeek, que recibe el contenido de la conversación y los resultados de las herramientas que el agente consulte. Evalúa si eso es compatible con tu normativa antes de usar datos reales, y configura respaldos, cifrado y control de acceso.

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Recharts, lucide-react |
| Backend | Node.js, Express, TypeScript, `pg` |
| IA | LangGraph (`@langchain/langgraph`), DeepSeek (`@langchain/deepseek`) |
| Base de datos | PostgreSQL 15 |
| Auth | JWT + bcrypt |
| Pagos | Stripe Checkout |

## Licencia

**GNU Affero General Public License v3.0 o posterior** (AGPL-3.0-or-later) — ver [LICENSE](LICENSE). Si modificas el software y lo ofreces como servicio de red, debes poner tu código modificado a disposición de esos usuarios.
