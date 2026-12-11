# TeamFlow v1 Scope — first build (trimmed, 4-week solo plan)

| Field | Value |
|---|---|
| Status | Active build scope (2026-12-11) |
| Parent docs | `docs/PRD.md`, `docs/SRS.md` |
| Rule | If this file and the PRD disagree about **v1**, this file wins. Deferred items stay in the PRD backlog — they are not dropped forever. |

## 1. Goal of the v1 build

Ship a **thin vertical slice** its owner uses daily: login → quick capture
(under ~10 seconds) → inbox → today view with waiting/follow-ups.
Everything else is later. One project evolving over time beats four
separate toy projects, and beats a schema-first big-bang build.

## 2. In scope for v1

### Backend (hard gate: frontend waits for Task 9 PASS)
| # | Task | Acceptance check |
|---|---|---|
| 0 | Repo + `AGENTS.md` + git init | 1 commit on main; AGENTS.md exists |
| 1 | Express + TypeScript skeleton, `GET /health`, env config, error handler | ✅ Done & merged to `main` (PR #2): `npm run build` passes; `curl /health` 200 exact shape. Task 1b fix committed: errors always present (404/500 proven) |
| 2 | PostgreSQL (Docker Compose, DB only) + Prisma init + connection check in `/health` | `prisma validate` ok; compose `postgres` running; health 200 `db:"up"`, and 503 shape (server alive) when DB stopped |
| 3 | Schema **User, Requester, Task only** + enums + first migration | Migrates on fresh DB; `prisma validate` passes; every Requester/Task row has `userId`; unique email + unique `(userId,name)`; indexes `(userId,status)`, `(userId,deadline)`, `(userId,followUpAt)`, `(requesterId)` |
| 4 | `POST /auth/register` (zod, bcrypt, no password in response; malformed JSON + validation errors → 400) | 201 valid · 409 duplicate · password never in response |
| 5 | Login + JWT httpOnly cookie, logout, `GET /auth/me`, auth middleware | Cookie HttpOnly; me works with cookie, 401 without |
| 6 | `POST/GET /requesters` scoped by userId | User A cannot see user B's requesters |
| 7 | `POST /tasks` (title+source required; priority/deadline/receivedAt/rawText optional, optional requesterId) | 201 minimal (title+source, status INBOX) and 201 full; other's requesterId → 404; userId from token only; UI preselects last-used source |
| 8 | `GET /tasks`, `GET /tasks/:id`, `PATCH /tasks/:id` (status incl. `waitingOn`/`followUpAt`), `DELETE` | Cross-user access always 404 |
| 9 | Review checkpoint: scoping test sweep + README | One test file proves every route is userId-scoped |

### Frontend (only after Task 9 PASS)
Next.js skeleton + login → quick capture (keyboard-first) → inbox
(filter by requester/source/priority/status) → task edit + waiting status →
today view (due today, overdue, follow-ups due) → waiting/follow-ups list →
start daily real use and fix annoyances → simple daily summary (query +
page; weekly after) → Dockerfile/deploy/seed demo data.

### Schema v1 decisions (deliberate simplifications)
- `userId` only — no `workspaceId` yet (adding workspace later is a migration).
- **No DailyPlan table:** “Today” = query (`deadline <= today` OR
  `followUpAt <= today`, or a `plannedFor` column if needed). Add the
  table only if ordering/per-day reporting actually hurts.
- **No FollowUp table:** `waitingOn` + `followUpAt` fields on Task cover
  v1. Add the table only when one task needs multiple follow-ups/history.
- Requester is an entity, minimal: `id, userId, name, level, notes?`.
  `level` ∈ `SENIOR_MANAGEMENT | MANAGER | COLLEAGUE | EXTERNAL | OTHER`
  (who asked) — Task `source` is channel only (see decision below).
- Original request text kept as one nullable `rawText` column on Task
  (simple TaskSource table only if tracing needs grow). `rawText` is
  owner-only, never written to logs, and deleted with its task.
- **Source = channel only:** `EMAIL | PHONE_CALL | VERBAL | MEETING | MESSAGING | OTHER` on Task; people/roles live on Requester.level.
- **Dates/timezone:** `deadline` is date-only in v1; `User.timezone`
  defaults to `Asia/Dhaka` and drives today/overdue (`deadline < today`);
  `receivedAt` on Task (editable, default now) differs from `createdAt`.
- **No Category in v1:** no Category table or column. Add it as one small
  migration after the core loop works (Task 3 schema is User/Requester/Task only).
- **Pending (definition):** `INBOX + PLANNED + IN_PROGRESS + WAITING`.
- **Final v1 schema (Task 3):** User(`id, email unique, passwordHash, name, timezone, createdAt`), Requester(`id, userId, name, level, notes, createdAt`; unique `(userId,name)`), Task(`id, userId, requesterId?, title, description?, rawText?, source, priority LOW/MEDIUM/HIGH, status, receivedAt, deadline? date, waitingOn?, followUpAt?, completedAt?, createdAt, updatedAt`); indexes `(userId,status)`, `(userId,deadline)`, `(userId,followUpAt)`, `(requesterId)`; Requester delete restricted if tasks exist, User delete cascades. Full lists in SRS §6.
- Raw source requirements (PRD §6.2–6.3) are captured manually in v1;
  email/AI capture is a later phase behind the same Task shape.

## 3. Out of scope for v1 (deferred — see PRD backlog)

| Deferred item | Revisit when |
|---|---|
| DailyPlan + FollowUp tables | Query/column approach hurts in real use (week 3+) |
| Weekly report | After daily summary proves useful (week 4+) |
| Reminder jobs/notifications (Redis/BullMQ) | After a “follow-ups due” list is used daily; Postgres scheduled job first if needed |
| Gmail connection + AI extraction | After manual core loop is used daily; AI draft→approve only, never auto-save |
| Category (table/column) | One small migration after the core loop works |
| Notes, attachments | After inbox/today loop is solid |
| Docker for API / production deploy polish | Week 4, after tests + README |
| Teams/workspaces, assignments, RBAC, billing | Release 3 (SaaS) — schema already owner-scoped to allow it |
| GraphQL, NestJS | Not planned for v1 (REST + Express per SRS); revisit only with a concrete need |

## 4. Cut order if falling behind

Cut, in this order: deploy polish → weekly report → daily summary →
requester filters.
**Never cut:** auth, quick capture, today view, waiting/follow-up.
Ideas that arrive mid-build go to `BACKLOG.md` (one line each), not into code.

## 5. Definition of done (every task, per `AGENTS.md`)

Branch `task-<n>-<name>` (never commit to main) → implement only the task →
run its acceptance checks with real output → commit small/clear → print
REPORT (branch/commits, files, real command output, own decisions,
skipped items) → guide review PASS/FIX/STOP → **user approves merge**.
No merge/push without the user's explicit instruction.

Requirement traceability (IDs defined in `docs/SRS.md` §3): Task 1 →
FR-001–003; Task 2 → FR-001, FR-003; Task 3 schema supports FR-004–008;
Task 4 → FR-004; Task 5 → FR-005; Task 6 → FR-006; Task 7 → FR-007;
Task 8 → FR-008; Task 9 → FR-004–008 scoping tests; frontend → FR-009–012.
Every task REPORT names the FR(s) it covers.

## 6. Current status snapshot (2026-12-11)

- ✅ Task 0+1+1b + PRD/SRS/v1-scope docs implemented and **merged to
  `main`** (GitHub PR #2 skeleton, PR #1 docs; main at `4c0186f`).
  Claude re-review verdict was **PASS**. Ownership fix is still pending
  (files are root-owned; user runs `sudo chown -R nshakib:nshakib …/teamflow`).
- ⏭️ Next per Claude: **Task 2 from `main`** on branch `task-2-database` —
  Postgres (Docker Compose, DB only) + Prisma init (no models),
  `DATABASE_URL` in env, `src/config/db.ts`, `/health` DB up/503 checks.
- Job-search tracker and this repo are separate projects; this scope
  file governs only the TeamFlow build.
