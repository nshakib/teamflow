# TeamFlow — ERD (Entity-Relationship Diagram)

| Field | Value |
|---|---|
| Version | Draft v1.0 (2026-12-11) |
| Canonical source | `docs/SRS.md` §6 (this file is the visual companion — if they ever differ, SRS §6 wins) |
| Summary copy | `docs/system-design.md` §7 (same v1 diagram, shorter) |
| Status | **Planned schema.** No Prisma models or migrations exist yet (Task 2 = init only, Task 3 = first migration with exactly the v1 entities below). |

## 1. How to read this diagram

- `PK` primary key · `FK` foreign key · `UK` unique constraint.
- Attribute types in the Mermaid diagram (`string`, `date`, `datetime`)
  are **presentational**. Real Prisma/DB types are decided in Task 2/3
  from the installed Prisma version's current docs — they do not change
  the field lists, nullability, or constraints below.
- `?` in the field tables = optional/nullable. Validation rules that
  sometimes require a field (e.g. WAITING) are noted per field.

## 2. V1 ERD — the first migration (User, Requester, Task only)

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

`Task.requesterId` is optional (unknown requester is valid), hence `|o`
on the Requester side: zero-or-one Requester to zero-or-many Tasks.

### Field tables (v1)

**User** — account + profile; timezone drives today/overdue/report days.

| Field | Nullable | Constraints / notes |
|---|---|---|
| `id` | no | PK |
| `email` | no | **Unique**; login identity (Task 4) |
| `passwordHash` | no | bcrypt hash; never returned in any response |
| `name` | no | display name |
| `timezone` | no | default `Asia/Dhaka` |
| `createdAt` | no | generated |

**Requester** — who asked; scoped to one owner.

| Field | Nullable | Constraints / notes |
|---|---|---|
| `id` | no | PK |
| `userId` | no | FK → User; every query scoped by it |
| `name` | no | **Unique pair `(userId, name)`** |
| `level` | no | Enum `RequesterLevel` (below) — who, not channel |
| `notes` | yes | free text, may be empty |
| `createdAt` | no | generated |

**Task** — the main work item; the only entity the v1 UI reads/writes daily.

| Field | Nullable | Constraints / notes |
|---|---|---|
| `id` | no | PK |
| `userId` | no | FK → User (owner; from token, never body) |
| `requesterId` | **yes** | FK → Requester, same user only; null = unknown requester |
| `title` | no | required (API requires title + source) |
| `description` | yes | detailed capture |
| `rawText` | yes | original request text; owner-only, never logged, deleted with task |
| `source` | no | Enum `Source` (channel); no DB/API default (UI preselects last-used) |
| `priority` | no | Enum `Priority`; **DEFAULT MEDIUM at the database level** (not nullable) |
| `status` | no | Enum `Status`; defaults `INBOX` on create |
| `receivedAt` | no | when the request arrived; editable; default now; ≠ `createdAt` |
| `deadline` | yes | **date only** in v1 (no time component) |
| `waitingOn` | yes* | *required by validation when status = `WAITING`; cleared on leaving |
| `followUpAt` | yes* | *required by validation when status = `WAITING`; cleared on leaving |
| `completedAt` | yes | set on COMPLETED; cleared on reopen to any open status |
| `createdAt` | no | generated at capture/save time |
| `updatedAt` | no | maintained on every update |

### Enums (final names/values — one source of truth)

| Enum | Values |
|---|---|
| `RequesterLevel` | `SENIOR_MANAGEMENT`, `MANAGER`, `COLLEAGUE`, `EXTERNAL`, `OTHER` |
| `Source` (channel only) | `EMAIL`, `PHONE_CALL`, `VERBAL`, `MEETING`, `MESSAGING`, `OTHER` |
| `Priority` | `LOW`, `MEDIUM`, `HIGH` (not nullable; **DEFAULT MEDIUM at database level**; no auto algorithm claimed) |
| `Status` | `INBOX`, `PLANNED`, `IN_PROGRESS`, `WAITING`, `COMPLETED`, `CANCELLED` |

Status transitions and WAITING validation: PRD §6.5 / SRS §6 table
(`INBOX→…`, reopen from COMPLETED/CANCELLED clears `completedAt`).
`OVERDUE` is derived (`deadline < today` in user timezone, open tasks
only), never stored.

### Relationships, constraints, indexes, deletes

| Relationship | Delete behavior |
|---|---|
| User → Requester | **Cascade** |
| User → Task | **Cascade** |
| Requester → Task | **Blocked while tasks exist** — Prisma `onDelete: NoAction` (not Restrict), so deleting a user can cascade cleanly |

Constraints (SRS §6): every Task has owner + title; a linked Requester must
belong to the same user (cross-user `requesterId` → 404 at the API);
`User.email` unique; Requester unique `(userId, name)`; FKs prevent orphans;
completion records `completedAt`.

Indexes (v1 — chosen from the actual queries: inbox list, today/overdue,
follow-ups due, tasks-by-requester; add more only on measured need):

| Index | Serves |
|---|---|
| `(userId, status)` | Inbox/today lists scoped to owner + status (incl. Pending = INBOX+PLANNED+IN_PROGRESS+WAITING) |
| `(userId, deadline)` | Today/overdue queries (`deadline < today`, user tz) |
| `(userId, followUpAt)` | Follow-ups-due list (before start of tomorrow, user tz) |
| `(requesterId)` | Tasks-by-requester (incl. level reporting via Requester join) |

## 3. Future target entities (deferred — not in the v1 migration)

These exist in the PRD/SRS target design (SRS §6 full entity set) but are
**not** built in v1. Each lands only when its feature task arrives.

```mermaid
erDiagram
    TASK ||--o{ TASK_NOTE : has
    TASK ||--o{ TASK_ATTACHMENT : has
    TASK ||--o{ TASK_ACTIVITY : records
    TASK ||--o{ FOLLOW_UP : has
    USER ||--o{ DAILY_PLAN : owns
    DAILY_PLAN ||--o{ DAILY_PLAN_TASK : includes
    TASK ||--o{ DAILY_PLAN_TASK : scheduled_in
    USER ||--o{ EMAIL_CONNECTION : owns
    EMAIL_CONNECTION ||--o{ EMAIL_IMPORT : imports
    TASK ||--o{ AI_EXTRACTION : proposed_from
    USER ||--o{ NOTIFICATION : receives
    TASK ||--o{ REMINDER : schedules
    CATEGORY ||--o{ TASK_CATEGORY : classifies
    TASK ||--o{ TASK_CATEGORY : categorized_via
```

| Deferred entity | Lands when |
|---|---|
| `Category`, `TaskCategory` | One small migration after the core loop works |
| `DailyPlan`, `DailyPlanTask` | Query-based Today hurts (ordering/per-day reports) |
| `FollowUp` | One task needs multiple follow-ups with history |
| `TaskNote`, `TaskAttachment` | After inbox/today loop is solid |
| `TaskActivity` | Status/history audit is needed (v1 keeps no history table) |
| `Reminder`, `Notification` | After “follow-ups due” list is used daily (Postgres job first) |
| `EmailConnection`, `EmailImport`, `AIExtraction` | Email/AI phase (draft→approve only, later) |

Ownership rules above apply unchanged when these land: every row is
owner-scoped, FKs prevent orphans, and email provider message IDs are
unique per connection.

## 4. Migration plan (smallest safe steps)

1. **Task 2:** `prisma init` only — generator + datasource blocks, **no
   models, no migration**. DB check in `/health` (up/503).
2. **Task 3:** add exactly User/Requester/Task + the four enums above;
   first migration applies on a fresh DB; review generated SQL (no
   destructive/locking surprises); `prisma validate` passes.
3. Later entities arrive **one small migration at a time**, each with its
   feature task — never edit applied migration history casually.

### Notes for Task 3

- **Acceptance test (deletes):** deleting a user with requesters and
  tasks succeeds (cascades); deleting a requester that has tasks fails.
- `deadline` uses Prisma `@db.Date` and is sent/received as a
  `YYYY-MM-DD` string.
- Requester name uniqueness is **case-sensitive**; the service **trims
  names** before save/lookup.
- `timezone` must be a valid **IANA** name — validated at register in Task 4.

## 5. Talking through this ERD (30 seconds)

“Three tables for v1: a User owns everything; Requesters are the people
who ask — with a level, so ‘everything senior management asked’ is one
filter; Tasks carry both the channel it arrived through and who asked it.
Overdue isn't stored, it's derived from the date-only deadline in my
timezone. The indexes match the three lists I actually open every day:
inbox by status, today by deadline, and follow-ups by follow-up date —
plus tasks-by-requester. Everything else you see in the second diagram
is deliberately deferred until the core loop is proven.”
