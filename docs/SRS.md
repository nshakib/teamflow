# TeamFlow — Software Requirements Specification (SRS)

| Field | Value |
|---|---|
| Version | Draft v1.0 (materialized 2026-12-11) |
| Companion docs | `docs/PRD.md`, `docs/v1-scope.md` |
| Status legend | **Implemented** = exists in this repo today (backend skeleton + docs merged to `main` via PRs #2/#1). **Planned** = specified, not yet built. Never read “Planned” as done. |

## 1. Introduction

### 1.1 Purpose
Specify the software system for TeamFlow (see PRD) at implementation level:
architecture, modules, data model, API contract, business rules,
security, and non-functional requirements.

### 1.2 Scope
Personal-first work intake and task coordination system. First build is
the trimmed v1 in `docs/v1-scope.md`; this SRS also records the fuller
target design (entities, endpoints, rules) so later releases do not
paint the schema into a corner.

## 2. Overall description

### 2.1 Product perspective
Modular monolith backend + web frontend (two deployables in the approved
plan). Each backend module owns its routes, validation, service logic,
and data access; modules interact through service interfaces, not each
other's tables.

```mermaid
flowchart LR
    WEB["Next.js web app (planned)"] -->|REST /api/v1 (planned)| API["Express API (skeleton implemented)"]
    API --> DB[("PostgreSQL via Prisma (planned)")]
    API --> JOB["Reminder scheduler (planned, Postgres job first)"]
    API -.-> AI["AI extraction draft only (later)"]
```

### 2.2 User classes
Personal user (v1) → team members/admins (later releases, workspaces/RBAC).

### 2.3 Operating environment
Modern web browser (desktop-first, mobile-friendly quick capture later).
Developer/CI runtimes: Node.js LTS, PostgreSQL in Docker Compose (Task 2).

### 2.4 Design constraints
- Fixed stack (see §4) — no substitutions without approval.
- API response shape is fixed (see §5.1) for every endpoint.
- Every personal-data query is scoped by the authenticated owner.
- v1 scope limits in `docs/v1-scope.md` override fuller PRD ambitions
  when they conflict (e.g., no DailyPlan/FollowUp tables, Redis, or AI in v1).

## 3. Functional requirements

### 3.1 Foundation, health, and envelope (Implemented — Tasks 1–2)
FR-001 `GET /health` returns the standard envelope (200 `{success:true,message:"OK",data:{status:"up"}}` today; Task 2 adds DB up/down: 200 with `"db":"up"`, or 503 error shape with no crash/leak).
FR-002 Every response uses the standard envelope; central 404/500 handling never leaks err.message/stack to the client — Implemented in skeleton.
FR-003 Environment is zod-validated at startup (`PORT`, `NODE_ENV` today; `DATABASE_URL` required from Task 2).

### 3.2 Authentication and profile (Planned — Tasks 4–5)
FR-004 Register with zod validation + bcrypt hash; never return password/hash; malformed JSON and validation errors return 400.
FR-005 Login issues JWT in an **httpOnly cookie**; logout clears it; `GET /auth/me` returns current user; auth middleware sets `userId` from token only (never body/URL); unauthenticated protected routes return 401.

### 3.3 Requesters (Planned — Task 6)
FR-006 Create/list/get/update requesters scoped to owner. Requester entity: `id, userId, name, level, notes?` where `level` ∈ `SENIOR_MANAGEMENT | MANAGER | COLLEAGUE | EXTERNAL | OTHER`. A requester with tasks cannot be deleted (archive later).

### 3.4 Tasks — core (Planned — Tasks 7–8)
FR-007 Create task (`POST /tasks`): API requires **title and source** (channel enum §6); status defaults `INBOX`; requester optional (must belong to same user), deadline optional (date only), `receivedAt` defaults to now and is editable, `rawText` optional.
FR-008 List/filter/get/update/delete tasks (status, requester, source channel, priority, overdue); status changes follow PRD §6.5/SRS §6 transitions incl. WAITING validation and reopen clearing `completedAt`; cross-user access always returns **404**.

### 3.5 Today, follow-ups, and reports (trimmed v1)
FR-009 Today view and waiting/follow-ups-due lists are queries over Task (deadline date + `followUpAt`, in the user's timezone); no DailyPlan/FollowUp tables in v1.
FR-010 Daily summary report (simple query + page, week 4); weekly report later. **Pending** = `INBOX+PLANNED+IN_PROGRESS+WAITING`; report days use the user's timezone.

### 3.6 Later phases
FR-011 Quick-capture UI (prominent source/requester fields, API requires title+source with last-used-source preselection in the UI, ~10-second target) — after Task 9.
FR-012 Task Inbox UI with filters — after Task 9.
FR-013 Email connection + AI draft extraction (approve-before-save) — later.
FR-014 Reminders/notifications (Postgres scheduled job first; Redis later if needed) — later.
FR-015 Team workspaces, assignments, RBAC — Release 3.

Requirement traceability: Task 1 → FR-001–003; Task 2 → FR-001, FR-003;
Task 3 schema supports FR-004–008; Task 4 → FR-004; Task 5 → FR-005;
Task 6 → FR-006; Task 7 → FR-007; Task 8 → FR-008; Task 9 → FR-004–008
scoping tests; frontend → FR-009–012. Each task REPORT names its FR(s).

## 4. Technology stack

| Layer | Choice | Status |
|---|---|---|
| API runtime | Node.js + Express + TypeScript (strict) | Implemented (Express 5, TS 7) |
| Validation | zod (env now; requests from Task 4) | Implemented (env) / Planned (API) |
| Database | PostgreSQL via Prisma | Planned (Task 2: init, no models; Task 3: schema) |
| Auth | JWT in httpOnly cookie; bcrypt; cookie-parser | Planned (Tasks 4–5) |
| Frontend | Next.js (App Router) + React + TypeScript | Planned (after backend Task 9) |
| Cache/jobs | Redis/BullMQ only if volume needs it | Deferred |
| AI extraction | Structured draft via validated schema → user approval | Deferred (later phase) |

Current repo scripts (`apps/api/package.json`): `dev` = `tsx watch src/server.ts`,
`build` = `tsc`, `start` = `node dist/server.js`. Current env vars:
`PORT` (default 4000), `NODE_ENV` (development|test|production, default
development) — see `apps/api/.env.example`. Planned env (Task 2):
root `.env` with `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`,
`DATABASE_URL` (placeholders in `.env.example`; real `.env` never committed,
never printed in reports).

## 5. External interfaces

### 5.1 HTTP contract (Implemented shape, Planned routes)
Base path planned: `/api/v1`. **Today only `GET /health` exists**, mounted
at `/health` in `apps/api/src/app.ts`. Whether health stays at `/health`
or moves under `/api/v1` must be decided at Task 2 and kept consistent.

Every response uses exactly one of:

```json
// success
{ "success": true, "message": "OK", "data": { } }
// error — errors is ALWAYS present (null when no details)
{ "success": false, "message": "...", "errors": null }
```

Helpers: `sendSuccess` / `sendError` in `apps/api/src/common/response.ts`
(`errors: unknown = null` default). Unknown routes → 404 “Not found” via
catch-all handler. Unhandled errors → 500 “Internal server error” via
central `errorHandler` (in `common/errorHandler.ts`); the client never
receives `err.message` or a stack trace, in any `NODE_ENV`. Server-side
`console.error` logging is allowed and expected.

### 5.2 Planned API endpoints (target design, not yet implemented)
Auth: `POST /auth/register|login|logout`, `GET /auth/me`, `PATCH /users/me`.
Tasks: `POST /tasks`, `GET /tasks`, `GET /tasks/:id`, `PATCH /tasks/:id`
(incl. status), `DELETE /tasks/:id` (deletion per §7: CANCELLED normally; hard delete mistaken entries only).
Requesters: `POST/GET /requesters`, `GET/PATCH /requesters/:id`.
Later modules: categories (deferred beyond v1 — no table/column), daily-plans (deferred in v1), follow-ups
(deferred as table in v1), notes/attachments, `GET /reports/daily|weekly`,
email connections/imports/extractions (approve/reject), notifications.
Create-task flow: authenticate → zod-validate → verify requester belongs
to caller → validate status/priority → save → record activity → return task.

### 5.3 Security interface
Passwords hashed (bcrypt); JWT only in httpOnly cookie (`SameSite=Lax`,
`Secure` in production; dev API calls proxied through Next.js rewrites to
avoid cross-origin cookie pain); CSRF risk addressed via SameSite + custom
header check in v1; per-user scoping on every query; input validation
(zod); rate limiting later. Known backlog: malformed JSON bodies must
return **400** (not 500) — scheduled with Task 4 register validation.

## 6. Data model (Planned target; v1 subset first)

Full PRD/SRS entity set (16): User, Requester, Task, Category,
TaskCategory, TaskNote, TaskAttachment, TaskActivity, DailyPlan,
DailyPlanTask, FollowUp, Reminder, EmailConnection, EmailImport,
AIExtraction, Notification.

**v1 first migration (Tasks 2–3): only `User`, `Requester`, `Task`**
(+ enums). Task 2 itself creates **no models and no migration** — Prisma
init with generator+datasource only. Everything else is added by later
tasks only when a feature needs it.

**Final v1 schema (for Task 3) — exact field lists:**
- `User`: `id, email (unique), passwordHash, name, timezone, createdAt`
  (`timezone` defaults to `Asia/Dhaka` per the dates decision below).
- `Requester`: `id, userId, name, level, notes, createdAt`;
  unique `(userId, name)`.
- `Task`: `id, userId, requesterId?, title, description?, rawText?, source, priority (LOW, MEDIUM, HIGH), status, receivedAt, deadline? (date), waitingOn?, followUpAt?, completedAt?, createdAt, updatedAt`.
- Indexes (v1): `(userId, status)`, `(userId, deadline)`,
  `(userId, followUpAt)`, `(requesterId)`.
- Delete behavior: Requester delete is **restricted if tasks exist**;
  User delete **cascades** (deletes all their data).

Key relationships: User 1—N Task; User 1—N Requester; Requester 1—N Task
(task requester optional); Task 1—N notes/attachments/activity/follow-ups
(later). Task status lifecycle:
`INBOX | PLANNED | IN_PROGRESS | WAITING | COMPLETED | CANCELLED`.
`OVERDUE` is derived (deadline passed AND status not COMPLETED/CANCELLED),
never stored.

Status transitions (single source of truth — the PRD enum above; never
use `TODO` or `DONE` as status names in docs, code, or API):

| From | Allowed to |
|---|---|
| `INBOX` | `PLANNED`, `IN_PROGRESS`, `WAITING`, `COMPLETED`, `CANCELLED` |
| `PLANNED` | `IN_PROGRESS`, `WAITING`, `COMPLETED`, `CANCELLED`, `INBOX` |
| `IN_PROGRESS` | `WAITING`, `PLANNED`, `COMPLETED`, `CANCELLED` |
| `WAITING` | `IN_PROGRESS`, `PLANNED`, `COMPLETED`, `CANCELLED` |
| `COMPLETED` / `CANCELLED` | any open status (reopen), which clears `completedAt` |

Validation: entering `WAITING` requires `waitingOn` and `followUpAt`.
Leaving `WAITING` clears them in v1 (keeping them as history is a later
refinement).

Core constraints: every Task has owner + title; linked Requester must
belong to same user; `User.email` unique; Requester unique `(userId, name)`;
completion records `completedAt`; FKs prevent orphans; provider message
IDs unique per email connection (later). Requester delete is restricted
if tasks exist; User delete cascades.
V1 indexes are `(userId, status)`, `(userId, deadline)`,
`(userId, followUpAt)`, and `(requesterId)` (see final schema above);
add more only with a measured query need.

**Resolved — source vs requester:** `Task.source` is the channel only:
`EMAIL | PHONE_CALL | VERBAL | MEETING | MESSAGING | OTHER`
(MESSAGING covers WhatsApp/similar). Who asked lives on Requester:
`level` ∈ `SENIOR_MANAGEMENT | MANAGER | COLLEAGUE | EXTERNAL | OTHER`
(plus name/notes). This closes the earlier open question and keeps
“everything senior management asked” a level filter, not a channel.

**Dates/timezone (v1 decisions):** `Task.deadline` is **date only**.
`User.timezone` defaults to `Asia/Dhaka`. “Today”/overdue use the user's
timezone (`deadline < today` in user tz, open tasks only).
`Task.receivedAt` (editable, default now) records arrival time, distinct
from `createdAt`. `rawText` is owner-only, never logged, deleted with task.
Category: **no Category table/column in v1** — add as one small migration
after the core loop works.

**Resolved — ERD foreign keys:** defined by the relationships/constraints
above (owner scoping; linked Requester must belong to the same user; FKs
prevent orphans) — no separate pending ERD decision.

## 7. Business rules

- Creation: API requires `title` and `source`; status defaults `INBOX`; requester/deadline optional; `receivedAt` defaults now (editable); deadline is date-only in v1. (UI preselects the last-used source; the API itself never defaults source.)
- Priority (`LOW|MEDIUM|HIGH`, default MEDIUM on organize) aids
  ordering (HIGH first) with deadline/overdue state; **no automatic
  priority algorithm is claimed** in v1 — users can override order manually.
- Entering `WAITING` requires `waitingOn` and `followUpAt`; leaving
  `WAITING` clears them in v1 (history retention is a later refinement).
- Recurring tasks: later phase (Release 2 direction), not v1.
- Duplicates: same request arriving via two channels should be linkable/
  dedupable by the user; no silent auto-merge in v1.
- Timezones/dates: `User.timezone` (default `Asia/Dhaka`); deadline is a
  **date only** in v1; today/overdue compare `deadline < today` in the
  user's timezone (open tasks only); relative AI dates (“by Thursday”)
  resolve against the message timestamp + user timezone, shown for confirmation.
- AI extraction (later): output is a validated structured draft only —
  no write access, no auto-save; user edits + approves; manual entry
  always works; prompt-injection text in a message must never cause actions.
- Privacy: `rawText` is owner-only, never written to logs, and deleted
  with its task. Only explicitly submitted text goes to an AI provider
  later, with redaction options; check provider terms + employer policy.
- Authorization: owner scoping is a correctness/security invariant —
  cross-user access returns 404 everywhere (proven by Task 9 sweep).
- Deletion: `CANCELLED` is normal removal; hard delete only for mistaken
  entries; a requester with tasks cannot be deleted (archive later);
  deleting a user deletes all their data.

## 8. Non-functional requirements

- **Security:** as §5.3; never log secrets; never commit `.env`; never
  change global/system config without asking (repo `AGENTS.md` rule).
- **Reliability:** `/health` must report DB state honestly (Task 2: 503
  shape, process stays alive) without leaking connection details.
- **Maintainability:** modular monolith (`src/modules/<name>/` per module),
  small files, arrow functions, strict TypeScript, no `any` by default.
- **Testing:** starts at Task 4 (first real logic); Task 9 is a dedicated
  userId-scoping sweep. This skeleton task has build/curl proof only.
- **Performance:** indexes in §6; measure before adding Redis/caching.

## 9. Build order and acceptance (summary)

Backend Tasks 0–9 (repo → skeleton → Postgres/Prisma → schema →
register → login/cookie auth → requesters → create-task → task CRUD →
scoping sweep), frontend only after Task 9 PASS. Each task: branch
`task-<n>-<name>`, real-output checks, REPORT in `AGENTS.md` format,
guide review PASS/FIX/STOP, user-approved merge. Details and cut order:
`docs/v1-scope.md`.

## 10. Implemented vs planned — at a glance

| Area | Implemented today | Planned next |
|---|---|---|
| API skeleton | Express+TS app, `/health`, env validation, response/error helpers, 404 catch-all | Task 2: Prisma + Postgres + DB health |
| Auth | — | Tasks 4–5 (register/login/JWT cookie) |
| Domain | — | Tasks 6–8 (requesters, tasks, waiting/follow-up fields) |
| Frontend | — | After Task 9 (Next.js login, quick capture, inbox, today) |
| Ops | local build/run only | Docker Compose (Postgres only, Task 2), deploy (week 4) |

## 11. Open issues

1. Health route placement (`/health` vs `/api/v1/health`) — decide in Task 2.
2. **Resolved:** source vs requester-role — channel-only `source` + Requester `level` (§6).
3. Prisma version specifics under CommonJS+TS (driver adapter / `prisma.config.ts`?) — follow current docs in Task 2, STOP if incompatible.
4. **Resolved:** deletion policy — CANCELLED normally, hard delete mistaken only, requester-with-tasks protected, user deletion cascades (§7).
5. **Resolved:** exact ERD foreign keys — defined by §6 relationships/constraints (owner + same-user requester FK rules); no separate pending ERD decision.
6. Gmail multi-account support and AI provider/privacy terms (later phases).
7. Success metric method: test the PRD §8 two-week target after real daily use begins.
