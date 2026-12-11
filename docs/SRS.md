# TeamFlow — Software Requirements Specification (SRS)

| Field | Value |
|---|---|
| Version | Draft v1.0 (materialized 2026-12-11) |
| Companion docs | `docs/PRD.md`, `docs/v1-scope.md` |
| Status legend | **Implemented** = exists in this repo today (backend skeleton, branches `main`/`task-1-skeleton`). **Planned** = specified, not yet built. Never read “Planned” as done. |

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

### 3.1 Authentication and profile (Planned — Tasks 4–5 in build plan)
FR-A1 Register with zod validation + bcrypt password hash; never return password/hash.
FR-A2 Login issues JWT in an **httpOnly cookie**; logout clears it; `GET /auth/me` returns current user; unauthenticated protected routes return 401.
FR-A3 Auth middleware populates `userId` from token — never from body/URL.

### 3.2 Requesters (Planned — Task 6)
FR-R1 Create/list requesters scoped to owner. Requester is an entity
(`id, userId, name, notes?` in v1; organization/role later).

### 3.3 Tasks — core (Planned — Tasks 7–8)
FR-T1 Create task (`POST /tasks`): title required; source required;
requester optional (must belong to same user); priority, deadline,
status, `rawText` (original request text) optional.
FR-T2 List/filter tasks (status, requester, source, priority, overdue).
FR-T3 Get/update/delete a task; update includes status transitions with
`waitingOn`, `followUpAt`, and `completedAt` handling.
FR-T4 Cross-user access always returns **404** (never leak existence).

### 3.4 Follow-ups, planner, reports, notes, email/AI, notifications
Planned per PRD §6.4–6.10. In trimmed v1: waiting/follow-up is via Task
columns (not a FollowUp table); “Today” is a query/view (not DailyPlan
table); daily summary is a simple query+page in week 4; weekly reports,
reminders, notes/attachments, Gmail/AI, and notifications are deferred
phases (see `docs/v1-scope.md`).

### 3.5 Health endpoint (Implemented, evolving)
`GET /health` currently returns 200 `{success:true,message:"OK",data:{status:"up"}}`.
Task 2 extends it: DB reachable → 200 with `"db":"up"`; DB unreachable →
503 error shape, no crash, no connection details leaked.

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
(incl. status), `DELETE /tasks/:id` (deletion policy TBD — soft delete preferred).
Requesters: `POST/GET /requesters`, `GET/PATCH /requesters/:id`.
Later modules: categories, daily-plans (deferred in v1), follow-ups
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
belong to same user; completion records `completedAt`; FKs prevent
orphans; provider message IDs unique per email connection (later).
Useful indexes: `Task(userId)`, `(userId,status)`, `(userId,deadline)`,
`(requesterId)`; later `(userId,scheduledAt)` for follow-ups/reminders.

Open modeling decision: whether `source` is purely the channel and
requester role (e.g. senior management) is stored separately — settle
before the first Task migration (Task 3).

## 7. Business rules

- New manual tasks enter `INBOX`; title + source required; requester/deadline optional.
- Priority (`HIGH|MEDIUM|LOW`, default MEDIUM on organize) aids ordering
  with deadline/overdue state; **no automatic priority algorithm is claimed**
  in v1 — users can override order manually.
- Entering `WAITING` requires `waitingOn` and `followUpAt`; leaving
  `WAITING` clears them in v1 (history retention is a later refinement).
- Recurring tasks: later phase (Release 2 direction), not v1.
- Duplicates: same request arriving via two channels should be linkable/
  dedupable by the user; no silent auto-merge in v1.
- Timezones: store deadlines as instants; “today/overdue” computed in the
  user's timezone; relative dates from AI (“by Thursday”) resolve against
  the message timestamp + user timezone and are shown for confirmation.
- AI extraction (later): output is a validated structured draft only —
  no write access, no auto-save; user edits + approves; manual entry
  always works; prompt-injection text in a message must never cause actions.
- Privacy: only explicitly submitted text goes to an AI provider, with
  redaction options; check provider terms + employer policy for work content.
- Authorization: owner scoping is a correctness/security invariant —
  cross-user access returns 404 everywhere (proven by Task 9 sweep).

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
2. Source enum refinement (channel vs requester role) — decide before Task 3 migration.
3. Prisma version specifics under CommonJS+TS (driver adapter / `prisma.config.ts`?) — follow current docs in Task 2, STOP if incompatible.
4. Deletion policy (hard vs soft delete) for tasks/requesters.
5. Gmail multi-account support and AI provider/privacy terms (later phases).
6. Success metric definition after real daily use begins.
