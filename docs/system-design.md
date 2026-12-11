# TeamFlow — System Design

| Field | Value |
|---|---|
| Version | Draft v1.0 (2026-12-11) |
| Companion docs | `docs/PRD.md`, `docs/SRS.md`, `docs/v1-scope.md` |
| Status legend | **Implemented** = merged skeleton code on `main` today. **Planned** = designed, not yet built. Diagrams mark planned parts dashed. |

## 1. Purpose and how to use this document

This document explains **how TeamFlow is put together and why** — for
building it task by task, for discussing it today, and for a new agent
session picking the work up. Product *what/why* lives in the PRD;
requirement-level detail (FR-001…, fields, rules) lives in the SRS;
first-build trimming lives in v1-scope. This file is the architecture
view that ties them together. Where they conflict, SRS §6 (data) and
v1-scope (build order) win for implementation; record any change here as
a new ADR (§4).

## 2. Current state snapshot (verified against this repo)

**Implemented on `main`** (PR #2 skeleton, PR #1 docs):

- `apps/api` Express + TypeScript (strict) skeleton: `src/server.ts`,
  `src/app.ts`, `src/config/env.ts` (zod-validated `PORT`/`NODE_ENV`),
  `src/common/response.ts` (envelope helpers, `errors` always present),
  `src/common/errorHandler.ts` (404 catch-all + leak-free 500),
  `src/modules/health/` (`GET /health` → 200 `{status:"up"}`)
- Scripts (verified in `apps/api/package.json`): `dev` (`tsx watch`),
  `build` (`tsc`), `start` (`node dist/server.js`)

**Not yet built:** database/Prisma, auth, requesters, tasks, frontend,
Docker, tests, email/AI, teams. **Pending user action:** folder ownership
fix (`sudo chown -R nshakib:nshakib …/teamflow`) — agent-created files are
root-owned while git runs as the user; run it before Task 2.

## 3. System context

**Actors:** one personal user in v1 (receives work from many requesters);
future team members/managers in Release 3.
**Trust boundaries:** (1) browser ↔ API — authenticated session only;
(2) API ↔ PostgreSQL — owner-scoped queries are the security invariant;
(3) API ↔ external AI/email providers (later) — draft/proposal boundary
only, user approves, rawText never logged.

```mermaid
flowchart LR
    U["Personal user (browser)"] --> WEB["Next.js web app<br/>(planned)"]
    WEB -->|"REST, httpOnly cookie session (planned)"| API["Express API<br/>modular monolith (skeleton implemented)"]
    API --> DB[("PostgreSQL via Prisma<br/>(planned)")]
    API -.->|"draft only, user approves (later)"| AI["AI provider"]
    API -.->|"Gmail import (later)"| MAIL["Gmail"]
    API -.-> JOB["Reminder job<br/>(Postgres first, Redis later)"]
```

Only the Express API skeleton exists. Anything labelled (planned) is not built. Dashed arrows are later phases.

## 4. Architecture decisions (ADRs)

### ADR-001 — Two deployables: Next.js frontend + separate Express API
- **Context:** Solo junior developer, 4-week goal, needs visible backend
  skill for interviews; personal-first product.
- **Decision:** Keep Approach B (current plan): Next.js web app + standalone
  Express/TypeScript API (modular monolith), PostgreSQL via Prisma.
- **Alternatives:** A) Next.js-only route handlers — honestly the fastest
  pure-engineering choice for 4 weeks solo, but hides backend design;
  C) NestJS backend — framework-learning cost on top of product cost, skip for v1.
- **Consequences:** Extra setup (CORS/cookies across origins — mitigated in
  dev by proxying API calls through Next.js rewrites; SameSite=Lax, Secure
  in prod) and two deploys. Say the trade-off honestly in discussion.

### ADR-002 — Modular monolith first, split only on evidence
- **Context:** One developer, one product, no measured scaling need.
- **Decision:** Single API deployable split into modules (auth, requesters,
  tasks, reports, …). Modules talk through service interfaces, never each
  other's tables. Extract a service only when a measured need appears.
- **Consequences:** Simple transactions and deploys now; clear seams later.
  No microservices, no speculative abstractions.

### ADR-003 — Session auth: JWT in httpOnly cookie + userId scoping
- **Context:** Browser app + separate API origin; every personal-data query
  must be owner-scoped.
- **Decision:** JWT stored only in an httpOnly cookie (never localStorage);
  auth middleware derives `userId` from the token (never body/URL); every
  Requester/Task query filters by it; cross-user access returns 404.
- **Consequences:** CSRF must be considered (SameSite + custom header check
  in v1); refresh/revocation stays simple for v1 scale. Proven by the
  Task 9 scoping sweep before the frontend is built on top.

### ADR-004 — Thin vertical slice before wide schema
- **Context:** Claude review: schema-first plans waste week 1 on tables
  unused until week 3. Biggest v1 risk is capture friction, not architecture.
- **Decision:** Build order is backend Tasks 0–9 (walking skeleton →
  schema User/Requester/Task only → auth → requesters → create-task → CRUD →
  scoping sweep), frontend only after Task 9 PASS. No DailyPlan/FollowUp
  tables, Category, Redis, AI, or teams in v1 (see v1-scope deferrals).
- **Consequences:** “Today”/follow-ups are Task-field queries; DailyPlan and
  FollowUp tables are added only if query/column approaches hurt in real use.

### ADR-005 — Data decisions: channels, levels, dates, derived overdue
- **Context:** Claude corrections (2026-12-11) closing source/date questions.
- **Decision:** `Task.source` is channel-only
  (`EMAIL|PHONE_CALL|VERBAL|MEETING|MESSAGING|OTHER`); who-asked is
  `Requester.level` (`SENIOR_MANAGEMENT|MANAGER|COLLEAGUE|EXTERNAL|OTHER`).
  `deadline` is **date-only** in v1; `User.timezone` (default `Asia/Dhaka`)
  drives today/overdue (`deadline < today`, open tasks only); `OVERDUE` is
  derived, never stored; `receivedAt` (editable, default now) ≠ `createdAt`.
  Priority is `LOW|MEDIUM|HIGH` (default MEDIUM, no auto algorithm claimed).
- **Consequences:** “Everything senior management asked” = level filter;
  waiting-time reporting can use `receivedAt`; date-only deadlines avoid
  false precision for day-level work.

### ADR-006 — AI extraction is draft-only, later phase
- **Context:** Email/message text can contain instructions; work text is private.
- **Decision:** Future AI step may only return a validated structured draft;
  the user edits/approves before saving; no write access, no auto inbox
  access in v1, manual entry always works as fallback. `rawText` is
  owner-only, never logged, deleted with its task.
- **Consequences:** Prompt-injection and wrong-extraction risks are bounded
  by human approval + schema validation; accuracy must be measured on a
  small test set before trusting suggestions.

## 5. Module map

Backend (`apps/api/src/modules/<name>/`, one folder per module):

| Module | Responsibilities | Owns data | Status |
|---|---|---|---|
| health | liveness + DB reachability (Task 2) | — | Implemented (no DB yet) |
| auth | register/login/logout/me, middleware, cookie session | User | Planned Tasks 4–5 |
| requesters | requester CRUD scoped by owner | Requester | Planned Task 6 |
| tasks | create/list/detail/update/delete, status transitions, waiting fields | Task | Planned Tasks 7–8 |
| reports | today view queries + daily summary | read-only over Task | Planned (week 3–4) |
| email/ai | Gmail import + draft extraction approval | Email*, AIExtraction* | Later (*entities deferred) |
| notifications | reminders/follow-up-due delivery | Reminder/Notification* | Later (Postgres job first) |

Frontend (planned, after Task 9): login → quick capture → inbox →
today view → waiting/follow-ups list → daily summary. Pages call the API
only; they never access the database.

Dependency rules: modules depend on shared `common/` helpers (response,
errors, env, db client) and on each other's **services**, never on each
other's tables. `config/db.ts` (Task 2) exports one Prisma client instance.

### Layering rules (all modules)

- Call chain: **routes → controller → service → Prisma**. Routes only
  parse/validate input and shape the envelope; controllers orchestrate;
  services hold business logic.
- Prisma is called **only in services** — never in routes, controllers,
  or other modules' code.
- Every service function takes **`userId` as its first argument**
  (owner scoping is structural, not remembered per query).
- Status transitions go through **one pure function `canTransition(from, to)`**
  (single source: SRS §6 Status transitions table) — no ad-hoc status checks
  scattered in routes/services.
- Modules call other modules' **services**, never their tables/Prisma
  models directly.

## 6. Key data flows

1. **Authenticated create-task (Tasks 5+7, planned):** browser (cookie) →
   auth middleware resolves `userId` → zod validates (**title and source
   required**; status defaults to `INBOX`) → service verifies optional
   `requesterId` belongs to `userId` → insert Task (`receivedAt` now unless
   edited, deadline date) → record activity (later) → 201 envelope with
   the task. The UI preselects the last-used source (preselection is UI
   convenience only — the API itself never defaults source).
2. **Today / overdue / follow-ups due (planned query):** open means status
   in `INBOX, PLANNED, IN_PROGRESS, WAITING`. The service computes dates in
   `User.timezone`: **overdue** = open tasks with `deadline < today` (user
   tz); **today** = open tasks with `deadline = today` (user tz);
   **follow-ups due today** = open tasks with `followUpAt` before the
   start of tomorrow in the user's timezone (includes already-due ones).
   All scoped by `userId`, using the §7 indexes. No stored flags.
3. **Health now → Task 2:** today `GET /health` returns static up. Task 2:
   `SELECT 1` via Prisma → 200 `db:"up"`; failure → 503 envelope
   (`Database unavailable`, errors null), process stays alive, no leak.
4. **AI draft (later):** pasted/submitted text → AI returns validated JSON
   draft → UI shows draft for edit → user approves → normal create-task
   path (flow 1). The AI step itself writes nothing.

## 7. Data model (summary — canonical detail in SRS §6)

```mermaid
erDiagram
    USER ||--o{ REQUESTER : owns
    USER ||--o{ TASK : owns
    REQUESTER |o--o{ TASK : requests
    USER {
        string id PK
        string email UK
        string passwordHash
        string name
        string timezone "default Asia/Dhaka"
        datetime createdAt
    }
    REQUESTER {
        string id PK
        string userId FK
        string name "unique with userId"
        string level
        string notes
        datetime createdAt
    }
    TASK {
        string id PK
        string userId FK
        string requesterId FK "optional"
        string title
        string description "optional"
        string rawText "optional, owner-only"
        string source
        string priority
        string status
        datetime receivedAt "default now, editable"
        date deadline "optional, date-only"
        string waitingOn "required if WAITING"
        datetime followUpAt "required if WAITING"
        datetime completedAt "optional, cleared on reopen"
        datetime createdAt
        datetime updatedAt
    }
```

Task `requesterId` is optional, hence `|o` on the Requester side above.
Diagram attribute types are presentational — canonical fields/types are
SRS §6 / the Task 3 Prisma schema. Standalone version with field tables,
enums, indexes, delete rules, and future entities: `docs/erd.md`.

**Enums (final names/values):** `RequesterLevel` =
`SENIOR_MANAGEMENT|MANAGER|COLLEAGUE|EXTERNAL|OTHER`; `Source` =
`EMAIL|PHONE_CALL|VERBAL|MEETING|MESSAGING|OTHER`; `Priority` =
`LOW|MEDIUM|HIGH`; `Status` =
`INBOX|PLANNED|IN_PROGRESS|WAITING|COMPLETED|CANCELLED`.

- **User:** `id, email (unique), passwordHash, name, timezone, createdAt`
- **Requester:** `id, userId, name, level, notes, createdAt`; unique `(userId, name)`
- **Task:** `id, userId, requesterId?, title, description?, rawText?, source, priority (LOW|MEDIUM|HIGH), status, receivedAt, deadline? (date), waitingOn?, followUpAt?, completedAt?, createdAt, updatedAt`
- **Indexes (v1):** `(userId,status)`, `(userId,deadline)`, `(userId,followUpAt)`, `(requesterId)` — chosen from the actual inbox/today/follow-up queries; add more only on measured need.
- **Deletes:** Requester restricted while tasks exist; User delete cascades. Normal task removal is `CANCELLED`; hard delete only for mistaken entries.
- **Naming:** API/Prisma field names are camelCase (`waitingOn`, `followUpAt`, `receivedAt`, `rawText`); DB column mapping (if snake_case via `@map`) is a Task 3 migration detail, not a docs divergence.
- Migrations are production code: small, reviewed, generated SQL inspected; applied history is never edited casually.

## 8. API design summary

- **Contract today:** only `GET /health` exists (mounted at `/health`).
  **Decided:** health stays at `/health` (unversioned) permanently;
  feature routes mount under `/api/v1` from Task 4 (first feature route
  is register). Do not move health under the version prefix.
- **Envelope (implemented):** success `{success,message,data}`; error
  `{success:false,message,errors}` with `errors` always present (null by default).
- **Error mapping:** 400 validation/malformed-JSON — **400 carries the zod `errors` array** (from Task 4) · 401 unauthenticated · 404 unknown route **and** cross-user access · **409 conflict: duplicate email or requester name; illegal status transition** · 500 generic leak-free · 503 DB unavailable on health (Task 2).
- **Endpoint groups:** auth, requesters, tasks (incl. status PATCH with
  PRD/SRS transition table + WAITING validation), reports, then later
  categories/daily-plans/follow-ups/notes/email/notifications per SRS §5.2.
  Full endpoint list and FR mapping: SRS §3/§5.2, v1-scope §2/§5.

## 9. Security design

- Passwords: bcrypt hash, never returned/logged. JWT: httpOnly cookie only.
- **Authorization invariant:** `userId` from token on every query; cross-user
  → 404; proven by Task 9 sweep (frontend work is gated on it).
- Validation: zod at the boundary (env today; requests from Task 4);
  WAITING requires `waitingOn`+`followUpAt`; priority/status enums server-checked.
- Secrets: root `.env` (ignored, never printed in reports); placeholders only
  in `.env.example`; repo-local SSH/config changes disclosed, global/system
  config changes need ask-first (AGENTS.md rule).
- Privacy: `rawText` owner-only, never logged, deleted with task; status
  history (TaskActivity) is a later entity, not v1.

## 10. Reliability, observability, scaling

- **Reliability:** central error handler (no client leaks); health honestly
  reports DB state from Task 2 (503 ≠ crash). No retries/queues in v1.
- **Observability today:** server-side `console.error` for unhandled errors
  only. Structured logging, request logging, metrics, and rate limiting are
  backlog items (Claude B-notes) — do not claim them as built.
- **Scaling path:** modular monolith → split a module only on measured
  pressure; Postgres scheduled job for reminders → Redis/BullMQ only when
  volume/reliability needs a queue; indexes above cover v1 query patterns.

### Testing design

- **Unit tests:** pure logic first — `canTransition(from, to)` for every
  transition-table row, plus date helpers (today/overdue in user timezone,
  follow-ups-due boundary at start of tomorrow).
- **Integration tests:** supertest against the Express app with a **separate
  test database**, from **Task 4** (first real logic: register validation,
  400 `errors` array, 409 duplicates).
- **Task 9 sweep:** dedicated userId-scoping tests proving every route is
  owner-scoped (frontend gate).

## 11. Deployment and environments

**Today (verified locally):** in `apps/api` — `npm install`, `npm run dev`
(tsx watch), `npm run build` (tsc → `dist/`), `npm start`
(`node dist/server.js`), `curl localhost:4000/health`.
Current env: `PORT` (4000), `NODE_ENV` — see `apps/api/.env.example`.

**Planned:** root `docker-compose.yml` with **PostgreSQL only** (Task 2:
pinned postgres major, `127.0.0.1:5432`, named volume, credentials from root
`.env`); API Dockerfile + real deployment only in week 4 after tests/README.
No production deployment exists yet; never run production migrations without
explicit authorization.

## 12. Build sequence and traceability

Backend Tasks 0–9 then frontend (see v1-scope for the table): skeleton →
Postgres/Prisma (no models) → schema (final field lists above) → register →
login/cookie auth → requesters → create-task → task CRUD → scoping sweep →
frontend (login, quick capture, inbox, today). Every task cites its
FR-001–FR-015 IDs (SRS §3), ends with real-output acceptance checks, gets a
guide PASS/FIX/STOP review, and merges only with user approval. Cut order if
behind: deploy polish → weekly report → daily summary → requester filters
(never auth/capture/today/waiting).

## 13. Risks and open decisions

| Risk / decision | Handling |
|---|---|
| Capture friction (product dies if >~10s) | Fast preselected-source UI over title+source API, keyboard-first UI, daily-use test in week 3 |
| Two-deployable overhead (CORS/cookies) | Next rewrites proxy in dev; honest interview trade-off (ADR-001) |
| Prisma + CommonJS/TS7 specifics (Task 2) | Follow current official docs for the installed version; driver adapter/`prisma.config.ts` only if docs require; STOP if incompatible |
| Health route placement | **Decided:** `/health` stays unversioned; feature routes mount under `/api/v1` from Task 4 (§8) |
| AI privacy/prompt injection | Draft-only + approval + redaction + policy checks (ADR-006), later phase |
| Agent-created files are root-owned | User-run `chown` (pending); re-check after later tasks |
| Success measurement | PRD §8 two-week target is a target to test, not a claim |

## 14. Discussion talk track

- **60-second pitch:** start from the PRD §5 workflow and worked example,
  then PRD §6.9 dashboard/reports and §8 success criteria.
- **Whiteboard four diagrams:** product workflow, this architecture,
  User–Requester–Task relations, AI draft→approve flow.
- **Honest line:** “Designed with a PRD/SRS. Building the backend with an AI
  coding agent under my review; each step is branch-based and tested. I
  decide scope and review the diffs; the agent types the code.”
  Say only what is merged and passing — today that is the skeleton.
