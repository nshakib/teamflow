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
| 1 | Express + TypeScript skeleton, `GET /health`, env config, error handler | ✅ Done (branch `task-1-skeleton`, not yet merged): `npm run build` passes; `curl /health` 200 exact shape. Task 1b fix committed: errors always present (404/500 proven) |
| 2 | PostgreSQL (Docker Compose, DB only) + Prisma init + connection check in `/health` | `prisma validate` ok; compose `postgres` running; health 200 `db:"up"`, and 503 shape (server alive) when DB stopped |
| 3 | Schema **User, Requester, Task only** + enums + first migration | Migrates on fresh DB; `prisma validate` passes; every Requester/Task row has `userId` |
| 4 | `POST /auth/register` (zod, bcrypt, no password in response; malformed JSON + validation errors → 400) | 201 valid · 409 duplicate · password never in response |
| 5 | Login + JWT httpOnly cookie, logout, `GET /auth/me`, auth middleware | Cookie HttpOnly; me works with cookie, 401 without |
| 6 | `POST/GET /requesters` scoped by userId | User A cannot see user B's requesters |
| 7 | `POST /tasks` (source, priority, deadline, optional requesterId, rawText) | 201 valid; other's requesterId → 404; userId from token only |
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
  `follow_up_at <= today`, or a `plannedFor` column if needed). Add the
  table only if ordering/per-day reporting actually hurts.
- **No FollowUp table:** `waiting_on` + `follow_up_at` columns on Task cover
  v1. Add the table only when one task needs multiple follow-ups/history.
- Requester is an entity, minimal: `id, userId, name, notes?`.
- Original request text kept as one nullable `rawText` column on Task
  (simple TaskSource table only if tracing needs grow).
- Raw source requirements (PRD §6.2–6.3) are captured manually in v1;
  email/AI capture is a later phase behind the same Task shape.

## 3. Out of scope for v1 (deferred — see PRD backlog)

| Deferred item | Revisit when |
|---|---|
| DailyPlan + FollowUp tables | Query/column approach hurts in real use (week 3+) |
| Weekly report | After daily summary proves useful (week 4+) |
| Reminder jobs/notifications (Redis/BullMQ) | After a “follow-ups due” list is used daily; Postgres scheduled job first if needed |
| Gmail connection + AI extraction | After manual core loop is used daily; AI draft→approve only, never auto-save |
| Categories, notes, attachments | After inbox/today loop is solid |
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

## 6. Current status snapshot (2026-12-11)

- ✅ Task 0+1+1b implemented on `task-1-skeleton`
  (`0f3b4b7` chore, `40ca8b3` skeleton, `b44e3ef` errors-field fix);
  Claude re-review verdict **PASS**, with the pre-merge ownership fix
  (`sudo chown -R nshakib:nshakib …/teamflow`) and merge left for the user.
- ⏭️ Next per Claude: merge to main (user-run), then **Task 2** —
  Postgres (Docker Compose, DB only) + Prisma init (no models),
  `DATABASE_URL` in env, `src/config/db.ts`, `/health` DB up/503 checks.
- Job-search tracker and this repo are separate projects; this scope
  file governs only the TeamFlow build.
