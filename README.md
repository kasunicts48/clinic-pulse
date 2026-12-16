# ClinicPulse

Multi-tenant dispensary clinic software for Sri Lankan private clinics. Each clinic is an isolated **tenant** workspace: patients, queue, prescriptions, stock, and bills never mix across clinics.

ClinicPulse covers the full day-to-day loop — reception queue and vitals, doctor consultation and prescriptions, in-house or outside-pharmacy dispensing, inventory with batch/expiry tracking, integrated billing (LKR), subscription SaaS controls, and a Super Admin console for platform operators.

For day-to-day product behaviour, edge cases, and role differences, see **[user-manual.md](./user-manual.md)**.

---

## Features

- **Queue & patients** — search/register patients, today’s tokens, vitals, soft-archive
- **Consultation** — clinical notes, diagnoses, Rx builder, quick/repeat prescriptions, templates, finalize to dispensing
- **Dispensing** — in-house stock deduction or outside pharmacy; substitutions and bill completion
- **Inventory** — pack↔loose conversion, batches, expiry, master catalog import
- **Billing & subscription** — consultation/procedure fees, trial → active → grace → expired/suspended write locks
- **Summary & PDPA export** — ops KPIs, stock alerts, clinic data export with audit trail
- **Staff** — assistant seats from the plan; optional per-assistant revenue restriction
- **Super Admin** — tenants, plans, payments approval, master drug catalog

---

## Stack

| Layer | Technology |
|-------|------------|
| API | NestJS 11, Prisma 6, PostgreSQL, JWT auth |
| Web | React 19, Vite, TypeScript, Tailwind CSS v4, TanStack Query |
| Roles | `SUPER_ADMIN`, `CLINIC_DOCTOR`, `CLINIC_ASSISTANT` |

Node.js **≥ 20.11** is required for the API.

---

## Repository layout

```
clinic-pulse/
├── apps/
│   ├── api/          # NestJS + Prisma backend
│   └── web/          # React + Vite frontend
├── docs/             # Design notes (e.g. offline sync)
├── user-manual.md    # Product manual for clinic users
└── README.md
```

There is no root workspace package — install and run each app separately.

---

## Quick start

### 1. Database

Provision PostgreSQL (local or Supabase). You need:

- `DATABASE_URL` — app runtime (transaction pooler OK for Supabase)
- `DIRECT_URL` — migrations (session/direct connection)

### 2. API

```bash
cd apps/api
cp .env.example .env
# Edit .env: DATABASE_URL, DIRECT_URL, JWT_SECRET, PORT (default 3001)
npm install
npx prisma migrate deploy   # or: npm run prisma:migrate
npm run start:dev
```

API listens on `PORT` (default **3001**).

### 3. Web

```bash
cd apps/web
cp .env.example .env
# Set VITE_API_BASE_URL=http://localhost:3001
npm install
npm run dev
```

Vite serves the UI at **http://localhost:5173**.

### Environment (summary)

**API** (`apps/api/.env`):

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` / `DIRECT_URL` | PostgreSQL |
| `PORT` | HTTP port (e.g. `3001`) |
| `JWT_SECRET` / `JWT_EXPIRES_IN` | Access tokens |
| `REFRESH_TOKEN_IDLE_DAYS` / `REFRESH_TOKEN_MAX_DAYS` | Session refresh window |
| `TRIAL_DAYS` / `SUBSCRIPTION_GRACE_DAYS` | SaaS trial & grace |
| `PAYMENT_GATEWAY_*` | Checkout stub URLs |
| `NODE_ENV` | `development` \| `production` |

**Web** (`apps/web/.env`):

| Variable | Purpose |
|----------|---------|
| `VITE_API_BASE_URL` | API origin (required) |
| `VITE_AUTH_TOKEN` / `VITE_TENANT_ID` | Optional local bootstrap only — prefer Login/Register |

Do not commit real secrets. Prefer placeholders in `.env.example` and keep credentials in local `.env` only.

---

## Roles at a glance

| Role | Access |
|------|--------|
| **Clinic Doctor** | Full clinic workspace; staff; templates; exports |
| **Clinic Assistant** | Same clinical screens; revenue may be hidden |
| **Super Admin** | Platform console only (no clinic queue) |

Every clinic-owned query and mutation is scoped by `tenant_id`. Consultation/bill finalization runs inside a Prisma `$transaction` so stock and billing stay consistent (in-house dispense decrements stock; outside pharmacy does not).

---

## Scripts

**API** (`apps/api`):

```bash
npm run start:dev       # watch mode
npm run build
npm run start:prod
npm run prisma:migrate  # prisma migrate dev
npm run prisma:studio
npm test
```

**Web** (`apps/web`):

```bash
npm run dev
npm run build
npm run preview
npm run lint
```

---

## Documentation

| Doc | Description |
|-----|-------------|
| [user-manual.md](./user-manual.md) | Product behaviour, roles, happy path, edge cases |
| [docs/offline-sync.md](./docs/offline-sync.md) | Offline IndexedDB outbox design |
| [docs/clinic-pulse-feature-requests.md](./docs/clinic-pulse-feature-requests.md) | Feature / architecture notes |
| [apps/web/src/README.md](./apps/web/src/README.md) | Frontend `src/` layout (types → services → hooks → UI) |

Contributor contracts for agents/devs live under [`.cursor/rules/`](./.cursor/rules/) (frontend clean architecture; backend multi-tenancy and finalize `$transaction`).

---

## License

Private / unlicensed — not published as open source.
