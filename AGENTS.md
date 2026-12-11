You are building TeamFlow, a personal work-intake and task tracker, in this repo.
I will give you one small task at a time. Follow these rules in every task.

WORKFLOW
- Work only on the task I give you. Do not start later tasks.
- Create a git branch named task-<number>-<short-name>. Do not commit to main.
- Make small commits with clear messages. Do not merge. Do not push unless I ask.
- Before finishing, run the checks listed in the task and show the real output.
- If anything is unclear, or the task needs something not listed, STOP and ask me.

STACK (fixed, do not change or add to it without asking)
- Node.js, Express, TypeScript (strict mode), Prisma, PostgreSQL, zod for validation.
- Later: bcrypt, jsonwebtoken, cookie-parser. Do not install them until a task needs them.

CODE STYLE
- Use ES6 arrow functions, not function declarations.
- Keep files small. Keep each module in its own folder under src/modules/<name>/.
- Keep the code simple. No clever abstractions. No comments that repeat the code.

API RESPONSE SHAPE (always)
- Success: { "success": true, "message": "...", "data": ... }
- Error:   { "success": false, "message": "...", "errors": ... }

SECURITY RULES
- Every query on Requester or Task must filter by the logged-in userId.
- userId always comes from the auth token, never from the request body or URL.
- Never return passwordHash. Never log secrets. Never commit .env.
- Never change global or system config (git config --global, npm -g, etc.) without asking me first.

DO NOT BUILD (not allowed until I say so)
- No frontend, no Next.js, no Redis, no AI or LLM code, no teams or workspaces,
  no DailyPlan table, no FollowUp table, no reports, no reminders, no Docker
  (unless the task says so), no extra libraries.

When you finish a task, print a REPORT in this format:
1. Branch name and commit list (git log --oneline)
2. Files created or changed (git diff --stat)
3. Commands you ran and their real output (build, tests, curl)
4. Anything you decided on your own, or anything you were unsure about
5. Anything you skipped or did not finish
Do not summarize the output. Paste it.
