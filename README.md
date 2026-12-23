# GSSSB Study Tracker

A multi-user study planner for the GSSSB Technical Assistant exam. It includes a nested syllabus tracker, a dated study roadmap, attendance, study sessions, revisions, mock tests, reports, privacy-controlled profiles, and opt-in study challenges.

The app uses Next.js, TypeScript, Prisma, and PostgreSQL. Personal study records are scoped to the signed-in user; social features expose only the information allowed by connection status and privacy settings.

## Requirements

- Node.js 20.9 or later
- npm
- Docker Desktop (or another PostgreSQL 15+ server)
- Python 3 for regenerating the bundled reference data

## Local setup

1. Install dependencies:

   ```powershell
   npm install
   ```

2. Start PostgreSQL with Docker Compose:

   ```powershell
   docker compose up -d postgres
   ```

   The included local database uses `gsssb` / `gsssb` and database `gsssb_study_tracker`. Change those values in `docker-compose.yml` and `.env` if needed.

3. Copy `.env.example` to `.env` and set `DATABASE_URL` to match your PostgreSQL server. The defaults connect to the included local container. Set `APP_URL` to the app's public origin.

4. Generate the Prisma client, create the local schema, and load the syllabus and roadmap:

   ```powershell
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```

   `db:seed` first parses `reference/syllabus.md` and `reference/roadmap.md` into `prisma/reference-data.json`, then imports them into PostgreSQL. The importer validates all 18 main topics, 142 subtopics, 376 detail nodes, and the 98 roadmap days.

5. Configure SMTP in `.env` to send verification and password-reset emails. Without SMTP, development mode prints the generated links to the server console; configure a real mail provider before deployment.

6. Start the app:

   ```powershell
   npm run dev
   ```

   Visit [http://localhost:3000](http://localhost:3000), create an account, and verify its email before signing in.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string used by Prisma |
| `APP_URL` | Public app origin for links in verification and reset emails |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | SMTP server connection |
| `SMTP_USER`, `SMTP_PASSWORD` | SMTP credentials |
| `SMTP_FROM` | Sender name and address |

Use secrets from your hosting provider for SMTP credentials. Do not commit `.env` files.

## Data and privacy

- The reference syllabus and the 24 December 2026–31 March 2027 roadmap live under `reference/`.
- `scripts/import-reference-data.py` is the reproducible source-to-JSON importer.
- `prisma/seed.ts` loads the generated syllabus hierarchy and roadmap into the database.
- Study notes, attendance, timer records, revisions, mock tests, and reports are private to their owner.
- Friends, leaderboards, activity sharing, and challenge progress are subject to connection status and the user's privacy settings.
- The app uses `Asia/Kolkata` for study-day boundaries.

## Validation

```powershell
npm run typecheck
npm run lint
npm run build
```

There is not yet a configured automated test suite. A database-backed run requires a reachable PostgreSQL instance and a seeded database.

## Deployment notes

- Set `DATABASE_URL`, `APP_URL`, and production SMTP values in the hosting environment.
- Use HTTPS in production; session cookies are HTTP-only, SameSite=Lax, and marked Secure in production.
- Apply database schema changes with Prisma migrations in production. `db:push` is intended for local development.
- Do not use the example PostgreSQL username/password on a public server.
