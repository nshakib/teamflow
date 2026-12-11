# TeamFlow — Product Requirements Document (PRD)

| Field | Value |
|---|---|
| Version | Draft v1.0 (materialized 2026-12-11) |
| Status | **Planning stage.** Backend skeleton (Task 1/1b) and these docs are merged to `main` (PRs #2/#1). Everything beyond the skeleton is planned, not built. |
| Sources | Finalized requirements discussion in ChatGPT conversation “Portfolio Project Ideas” (2026-12-10/11), reviewed with Claude (2026-12-10/11) |
| Companion docs | `docs/SRS.md` (system/software requirements), `docs/v1-scope.md` (trimmed first-build scope) |

> **Honesty note:** Do not describe TeamFlow as a finished product. The
> correct status is: *requirements, business rules, architecture, and
> roadmap are defined; development has started with the backend skeleton.*

## 1. Overview

TeamFlow is a **personal-first work intake and task management platform**.
It helps one person collect work requests from many people and channels,
organize them in one place, decide what to do next, track pending and
waiting work, and follow up without forgetting anything.

One-sentence summary:

> TeamFlow turns scattered work requests into organized, trackable tasks,
> with clear priorities, deadlines, and follow-ups.

## 2. Problem

During a working day, requests arrive from many sources:

| Channel (`source`) | Example |
|---|---|
| Email (`EMAIL`) | “Please investigate the internet connectivity issue.” |
| Phone call (`PHONE_CALL`) | “Can you contact the vendor about the pending issue?” |
| Verbal instruction (`VERBAL`) | A manager asks for a report in person. |
| Meeting (`MEETING`) | Someone assigns an action item. |
| Messaging (`MESSAGING`) | Someone sends a quick work request (e.g. WhatsApp). |
| Other (`OTHER`) | Any channel not listed above. |

**People are not channels:** who asked is stored on the Requester with a
level (`SENIOR_MANAGEMENT`, `MANAGER`, `COLLEAGUE`, `EXTERNAL`, `OTHER`)
— see §6.4. `source` on Task is the channel only.

This creates recurring problems:

- **Scattered requests** — work information lives in inboxes, chats, notebooks, and memory.
- **Missed tasks** — some requests are forgotten completely.
- **Unclear priorities** — it is not obvious what to do first.
- **Missed deadlines** — important work finishes late.
- **Poor follow-up** — work waiting on another person/vendor is not chased.
- **No central history** — “who asked for what, and what happened?” is hard to answer.
- **Difficult reporting** — end-of-day/week summaries take manual effort.

## 3. Goals and non-goals

### Goals

1. One central workspace for all incoming work requests.
2. Capture a request in seconds, at the moment it arrives.
3. Organize by requester (incl. level), source channel, priority, deadline, and status. (Category is deferred beyond v1 — see `docs/v1-scope.md`.)
4. Make “waiting on someone” and follow-ups first-class, visible work.
5. Produce trustworthy daily and weekly work summaries from the captured data.
6. Keep personal v1 small and shippable by one developer; design the data
   model so team use can be added later without a rewrite.

### Non-goals (v1 / personal release)

- Not a full project-management platform (no complex team collaboration yet).
- No automatic capture of phone calls or meeting transcription.
- No direct WhatsApp synchronization in the first release.
- No subscription billing.
- No AI that creates tasks without human approval.

## 4. Users

### Phase 1 — Personal user (first release)

An individual professional who receives work requests from multiple people.
They can create and manage their own tasks, record requesters, organize by
source channel/requester/priority/deadline, plan daily work, track pending tasks and
follow-ups, and review a simple daily summary. Later in
Release 1 or Release 2: connect email and optionally use AI-assisted
capture with approval.

### Future — Team users (later releases)

Employees, managers, and team leaders in organizations that need shared
task intake: organizations/workspaces, invitations, assignments, shared
inboxes, role-based access, and team dashboards.

## 5. Core workflow

```mermaid
flowchart LR
    A["Receive request"] --> B["Capture request"]
    B --> C["Organize task"]
    C --> D["Prioritize"]
    D --> E["Plan day"]
    E --> F["Do work"]
    F --> G["Follow up"] --> F
    F --> H["Complete"]
    H --> I["Daily / weekly report"]
```

Example: a manager calls about an internet issue. Instead of relying on
memory, the user captures it in seconds — title, requester (Operations
Manager), source (phone call), priority (high), deadline (tomorrow),
status (inbox), note — and it can then be planned, tracked, and reported.

## 6. Functional requirements

### 6.1 Authentication and user profile
Registration, login, logout, current-user profile, and per-user data
scoping. In the personal version each user sees only their own data.
(Planned; backend skeleton currently has no auth.)

### 6.2 Quick Task Capture (most important feature)
- **Capture first, organize later (API rule):** the API requires
  **title and source** (source is the channel). Status defaults to
  `INBOX`; requester and deadline are optional. `receivedAt` defaults to
  now and is editable — it records when the request arrived, which may
  differ from `createdAt` when captured later, and powers “how long has
  this waited?”.
- **Quick capture UI:** prominently shows source (channel) and requester
  so they are usually filled in quickly; the UI **preselects the last-used
  source** (preselection is convenience only — the API still requires
  source). Designed to take seconds; target under ~10 seconds.
  Deadline is a **date only** in v1.
- **Detailed capture:** description, priority (`LOW|MEDIUM|HIGH`, default MEDIUM), deadline, notes, attachments.
  (Category is deferred beyond v1 — no Category table/column in v1.)
- New manual tasks enter the **Inbox**. Every channel above is supported
  as a manual capture source. Phone/verbal requests are captured manually
  (no auto-recording).

### 6.3 AI-assisted capture (planned, later phase)
For email/messages, AI may propose a structured task draft (title,
requester, deadline, priority) from text the user pastes/submits.
**The user reviews, edits, and approves before anything is saved.**
Manual entry must always work if AI fails.

`rawText` privacy (manual and AI capture alike): owner-only, never
written to logs, and deleted with its task.

In v1 scope this is deferred until the manual core loop is proven
(see `docs/v1-scope.md`).

### 6.4 Requester Management
Requesters are first-class records (not free text), scoped to their owner,
so questions like “everything senior management asked this month” can be
answered and reported by person.

Each Requester has a **level** — `SENIOR_MANAGEMENT`, `MANAGER`,
`COLLEAGUE`, `EXTERNAL`, or `OTHER` — who-asked information that lives
here, never in Task `source`. Filtering by level keeps “everything
senior management asked” accurate.

### 6.5 Task Inbox and organization
List/filter tasks by status, requester, source channel, priority, and
deadline. (Category filtering arrives with the deferred Category migration.) Task lifecycle:

`INBOX → PLANNED → IN_PROGRESS → WAITING → COMPLETED | CANCELLED`

`OVERDUE` is **not** a status — it is derived when the date-only deadline
is before today in the user's timezone and the task is not
completed/cancelled.

Status names have **one source of truth — this PRD enum**: `INBOX`,
`PLANNED`, `IN_PROGRESS`, `WAITING`, `COMPLETED`, `CANCELLED`. Do not use
`TODO` or `DONE` as status names anywhere (docs, code, or API).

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

**Deletion policy:** use `CANCELLED` for normal removal. Hard delete is
only for mistaken entries. A requester with tasks cannot be deleted
(archive later). Deleting a user deletes all their data.

### 6.6 Daily Work Planner
Plan today's work: which tasks to do today, in what order. In the trimmed
v1 build this is a “Today” query/view first; a separate DailyPlan entity
is deferred until ordering/reporting per day actually needs it.

### 6.7 Follow-up Tracker
Tasks can be **WAITING** (blocked on a person/event) with a recorded
reason and follow-up date. Multiple follow-up attempts per task should be
remembered (full FollowUp history is a later refinement; v1 starts with
`waitingOn` + `followUpAt` fields on Task).

### 6.8 Notes and attachments
Task notes and file attachments with metadata. (Later phase in the trimmed
v1 scope.)

### 6.9 Dashboard and reports
Dashboard: total, completed, **pending**, overdue, today's tasks,
follow-ups due. **Pending** means status in `INBOX`, `PLANNED`,
`IN_PROGRESS`, or `WAITING` (explicit definition — not completed or
cancelled). Daily report: completed/pending/overdue summary for a day.
Weekly report: the same over a week. **A “day” in reports uses the user's
timezone.** Reports are only as good as capture — incomplete capture
makes reports misleading.

### 6.10 Email integration and notifications (later phases)
Optional Gmail connection to select messages and propose tasks (with AI
approval flow). Reminder notifications before deadlines/follow-ups.
Neither is in the trimmed v1 backend slice.

## 7. UX principles

- **Capture speed beats completeness.** If adding a request takes more
  than ~10 seconds, users will stop using it. Optimize the quick path.
- **Keyboard-first** for capture and inbox triage.
- **Human-approved AI.** AI proposes; the user decides.
- **Visible waiting work.** Blocked/follow-up state is never hidden.
- Simple English UI copy; no busywork fields at capture time.

## 8. Success criteria (qualitative — no metrics invented)

TeamFlow v1 is useful when its owner uses it daily because:

- fewer requests are forgotten (capture happens at arrival time);
- overdue and waiting items are visible without searching chats/email;
- end-of-day status can be answered from the Today view/reports;
- capture stays fast enough that manual entry is not skipped.

Quantitative targets (e.g., missed-deadline reduction) are **not yet
defined** and must be measured from real use, not claimed in advance.
One self-measurable **target** (not a claim of achievement): *“After 2
weeks of daily use, no request I received is missing from TeamFlow.”*
Test it by reviewing the week's incoming requests against Task Inbox.

## 9. Release direction

| Release | Direction |
|---|---|
| Release 1 — Personal Work Manager | Personal-first task intake (see `docs/v1-scope.md` for the trimmed first build) |
| Release 2 — Smart Work Management | Advanced email/AI processing, recurring tasks, calendar, richer reminders/analytics, export, mobile improvements |
| Release 3 — TeamFlow SaaS | Organizations/workspaces, invitations, assignments, shared inboxes, RBAC, team dashboards, subscriptions |

## 10. Constraints, risks, and open questions

- **Capture friction is the main product risk.** Calls/verbal requests
  cannot be auto-captured; fast manual entry + a daily review habit are the answer.
- **Crowded market** (Todoist, Notion, Linear, etc.): differentiation must
  stay requester/source/follow-up modeling, not generic task lists.
- **Personal → team trap:** keep owner scoping (`userId`) on every record
  from day one so team features can be added by migration.
- **AI privacy:** work messages sent to a model provider need redaction
  options, provider data-terms checks, and employer-policy awareness.
  AI must never auto-save or act on instructions inside messages.
- **Resolved since first draft:** source vs requester role (channel-only
  `source` + Requester `level`, §2/§6.4), ERD foreign keys (SRS §6), and
  deletion policy (§6.5).
- **Still open:** whether multiple email accounts are supported in v1;
  health-route placement and Prisma version specifics (decided in Task 2,
  SRS §11); how the §8 two-week success target will be measured after
  real daily use.

## 11. Terminology

- **Requester** — person/role who asked for the work.
- **Source** — communication channel a request arrived through.
- **Inbox** — newly captured, not yet organized tasks.
- **Waiting** — task blocked on another person/event, with reason + follow-up date.
- **Overdue** — derived state (deadline passed, not completed/cancelled), never stored as a status.
