# AI Clinic Operator

**An AI Operator System for single-doctor medical practices.**

AI Clinic Operator combines a full practice-management app (patients, appointments, medical alerts, analytics) with a private, self-hosted AI assistant that can be automated to act on your behalf — reachable through its own chat, and extensible to other tools via [MCP](https://modelcontextprotocol.io) servers.

It is built for the solo practitioner who wants the leverage of a clinic staff — scheduling, reminders, record-keeping, and an AI operator that can be wired into the rest of their toolchain — without adopting a bloated, multi-tenant SaaS platform.

> ⚠️ **Not a certified medical device.** This software helps a doctor manage their own practice's administrative and informational workflow. It does not provide medical advice, diagnosis, or treatment, and has not been evaluated by any regulatory body (FDA, EMA, etc.). Use it at your own discretion and in compliance with your local health-data regulations (HIPAA, GDPR, etc.) — see [Data & Compliance](#data--compliance) below.

## Screenshots

| Dashboard | Patients |
|---|---|
| ![Dashboard](docs/screenshots/01-dashboard.png) | ![Patients](docs/screenshots/02-patients.png) |

| Appointments / Agenda | Analytics |
|---|---|
| ![Appointments](docs/screenshots/03-appointments.png) | ![Analytics](docs/screenshots/04-analytics.png) |

| AI Assistant | Settings |
|---|---|
| ![AI Assistant](docs/screenshots/05-ai-assistant.png) | ![Settings](docs/screenshots/06-settings.png) |

## Features

- **Patients** — full patient records: demographics, allergies, chronic conditions, current medications, status tracking.
- **Appointments / Digital Agenda** — day/week/month views, create/confirm/cancel/complete a visit, filtered search.
- **Medical alerts** — pending-action reminders (e.g. a prescription due for renewal) surfaced on the dashboard and in notifications.
- **Analytics** — patient and appointment trends, subscription status, demographics (age, gender, blood type, top chronic conditions), built with an accessible, colorblind-safe chart palette.
- **Real notifications** — a persistent notification feed (upcoming appointments, pending alerts, AI assistant replies) with read/unread state and browser push notifications, not a decorative badge.
- **AI Assistant, self-hosted** — a per-doctor AI agent running on [NanoClaw](https://github.com/nanocoai/nanoclaw), an open-source, container-isolated agent runtime. Your data and conversations stay on your own machine; the only external call is to whichever model provider you choose (Anthropic Claude or OpenCode).
- **MCP-extensible** — the AI assistant's agent runtime can be wired to external tools (calendars, messaging apps, EHR exports, etc.) through the [Model Context Protocol](https://modelcontextprotocol.io). See [Automating with MCP](#automating-with-mcp) below.
- **Subscriptions & billing** — Stripe Checkout integration for monthly/annual plans.

## Architecture

```
┌──────────────────┐      ┌───────────────────┐      ┌──────────────────┐
│  React + Vite     │◄────►│  Express + Node    │◄────►│  PostgreSQL       │
│  (src/)            │ HTTP │  (server/)         │  SQL │  (Docker Compose) │
└──────────────────┘      └─────────┬──────────┘      └──────────────────┘
                                      │ HTTP + SSE (local bridge)
                                      ▼
                            ┌───────────────────────┐
                            │  NanoClaw agent host    │  ← self-hosted, separate
                            │  (one agent per doctor) │     process, own repo
                            └──────────┬─────────────┘
                                       │ MCP (optional)
                                       ▼
                         External tools: calendars, messaging,
                         EHR exports, custom internal APIs, ...
```

- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS, no server-side rendering.
- **Backend**: Node.js + Express + TypeScript, plain SQL via `pg` (no ORM).
- **Database**: PostgreSQL 15, run locally via Docker Compose for development.
- **AI runtime**: [NanoClaw](https://github.com/nanocoai/nanoclaw) v2, run as its own local process (optionally a persistent `launchd`/`systemd` service), bridged to the app through NanoClaw's `local-web` channel adapter over HTTP + Server-Sent Events.
- **Auth**: self-issued JWTs, bcrypt-hashed passwords — no third-party auth dependency.

## Quick Start

### Prerequisites

- Node.js 20+ and npm
- Docker (Desktop or Engine) — for the local PostgreSQL database
- (Optional, for the AI Assistant) Node.js 22+, pnpm 10+, and an Anthropic or OpenCode-compatible API credential

### 1. Clone and start the database

```bash
git clone https://github.com/isai-cyber/ai-clinic-operator.git
cd ai-clinic-operator
docker compose up -d
```

This starts a local PostgreSQL 15 container on port `5434` (chosen to avoid clashing with a default local Postgres install on `5432`). Credentials are defined in `docker-compose.yml` — change them before deploying anywhere beyond your own machine.

### 2. Set up the backend

```bash
cd server
cp .env.example .env
```

Edit `server/.env`:

```bash
DATABASE_URL=postgresql://drmedical:<password-from-docker-compose.yml>@localhost:5434/drmedicalsoft
JWT_SECRET=<generate one: openssl rand -hex 32>
PORT=3001
CORS_ORIGIN=http://localhost:5173
STRIPE_SECRET_KEY=            # optional, only needed for the billing flow
GOAFFPRO_ACCESS_TOKEN=        # optional, affiliate tracking
NANOCLAW_PATH=                # optional, see "AI Assistant Setup" below
NANOCLAW_LOCAL_WEB_URL=http://127.0.0.1:3210
```

Install dependencies, apply the schema, and start the API:

```bash
npm install
npm run db:migrate
npm run dev
```

The API listens on `http://localhost:3001`.

### 3. Set up the frontend

From the project root (a separate terminal):

```bash
cp .env.example .env
# VITE_API_URL=http://localhost:3001

npm install
npm run dev
```

Open `http://localhost:5173`, register a doctor account, and you're in.

## AI Assistant Setup (NanoClaw)

The AI Assistant is an optional add-on. The app runs fully without it (every other feature works standalone); the "AI Assistant" tab will simply have nothing to talk to until you complete this section.

### 1. Install NanoClaw

NanoClaw is a separate, independent project — it is **not** vendored into this repo, and it manages its own containers, credentials, and data directory.

```bash
git clone https://github.com/nanocoai/nanoclaw.git ~/nanoclaw
cd ~/nanoclaw
pnpm install
```

### 2. Add the local-web channel adapter

NanoClaw ships channel adapters (WhatsApp, Telegram, Slack, a local web bridge, ...) on a separate `channels` git branch, so a fresh install stays minimal. Pull in the one this app uses to bridge chat into its own UI:

```bash
git fetch origin channels
git show origin/channels:src/channels/local-web.ts > src/channels/local-web.ts
git show origin/channels:src/channels/local-web-conversations.ts > src/channels/local-web-conversations.ts
git show origin/channels:src/channels/local-web-page.html > src/channels/local-web-page.html
git show origin/channels:src/channels/local-web-page.js > src/channels/local-web-page.js
git show origin/channels:src/channels/local-web-page.css > src/channels/local-web-page.css
git show origin/channels:src/channels/local-web-chat.css > src/channels/local-web-chat.css
git show origin/channels:src/channels/local-web-conversation-ui.js > src/channels/local-web-conversation-ui.js
git show origin/channels:src/channels/local-web-conversations.css > src/channels/local-web-conversations.css

echo "import './local-web.js';" >> src/channels/index.ts
pnpm add markdown-it@15.0.0
pnpm run build
```

### 3. Run the host and register your credential

```bash
pnpm exec tsx setup/index.ts --step environment
pnpm exec tsx setup/index.ts --step container
pnpm run dev   # starts the host; leave it running, or install as a service (step 4)
```

In another terminal, register your own Anthropic API key (create one at [console.anthropic.com](https://console.anthropic.com/settings/keys) — this project never sees or stores it):

```bash
export PATH="$HOME/.local/bin:$PATH"
onecli secrets create --name "Anthropic" --type anthropic --value "YOUR_API_KEY" --host-pattern "api.anthropic.com"
```

Prefer OpenCode (OpenRouter/OpenAI-compatible models) instead of Claude? NanoClaw supports it as a per-agent-group provider — see `/add-opencode` in NanoClaw's own docs.

### 4. (Recommended) run NanoClaw as a persistent service

So it survives reboots without a terminal open:

```bash
cd ~/nanoclaw
pnpm exec tsx setup/index.ts --step service
```

### 5. Point the backend at it

In `server/.env`:

```bash
NANOCLAW_PATH=/absolute/path/to/nanoclaw
NANOCLAW_LOCAL_WEB_URL=http://127.0.0.1:3210
```

Restart the backend (`npm run dev` in `server/`). The backend auto-provisions one NanoClaw agent group per doctor on first message — no manual per-user setup required.

## Automating with MCP

NanoClaw's agent runtime accepts [MCP](https://modelcontextprotocol.io) servers **per agent group**, so your clinic's AI assistant can call out to other tools during a conversation — not just answer from its own memory.

Attach an MCP server to a doctor's agent group with the `ncl` CLI (from inside the NanoClaw checkout):

```bash
cd ~/nanoclaw
npx tsx src/cli/client.ts groups config add-mcp-server \
  --id <agent-group-id> \
  --name google-calendar \
  --command npx \
  --args '["-y", "@your-org/google-calendar-mcp"]' \
  --env '{"GOOGLE_CALENDAR_CREDENTIALS": "..."}'

npx tsx src/cli/client.ts groups restart --id <agent-group-id>
```

(Find `<agent-group-id>` with `npx tsx src/cli/client.ts groups list`, or read it from the `doctor_agent_conversations` table in this app's own database.)

Once wired, a doctor can ask the assistant things like "move tomorrow's 3pm to Friday and update my calendar" or "send today's follow-up list to our clinic's Slack channel" — the assistant reasons over your practice's data via this app, and takes action in the connected tool via MCP.

Ideas for a first integration:
- **Calendar sync** — a calendar MCP server so the assistant can read/write your personal calendar alongside the in-app agenda.
- **Messaging** — a Slack/Telegram MCP server so the assistant can notify staff or relay reminders.
- **Document generation** — an MCP server that renders a prescription or referral letter as a PDF from data the assistant already has.

MCP servers run inside NanoClaw's own container sandbox, one process per session — they never get direct access to this app's database or credentials unless you explicitly wire that yourself.

## Data & Compliance

This project stores patient data in your own PostgreSQL instance — nothing leaves your infrastructure except: (a) Stripe, if you enable billing, and (b) whichever AI model provider (Anthropic, OpenRouter, etc.) you configure for the assistant, which only receives what a conversation explicitly sends it. You are responsible for configuring backups, encryption at rest, access control, and compliance with the regulations that apply to you (HIPAA, GDPR, or your local equivalent) before using this with real patient data.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Recharts |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL 15 |
| Auth | JWT + bcrypt |
| AI runtime | [NanoClaw](https://github.com/nanocoai/nanoclaw) (Claude Agent SDK / Codex / OpenCode / Ollama) |
| Payments | Stripe Checkout |

## License

Licensed under the **GNU Affero General Public License v3.0 or later** (AGPL-3.0-or-later) — see [LICENSE](LICENSE).

In short: you're free to use, modify, and self-host this software. If you modify it and offer it as a network service to others, the AGPL requires you to make your modified source available to those users as well.
