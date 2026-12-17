# HabitFlow – Personal Habit Tracking and Productivity System

A full-stack habit tracker: React + Vite + Tailwind frontend, Django REST Framework API, PostgreSQL.
No Docker, no paid services, no background workers. Idle memory use of the API is roughly 75 MB per
gunicorn worker, so it suits a 4 GB laptop.

## Features
Registration/login (token auth, PBKDF2 hashing) · habits with categories, weekday schedules, weekly targets,
start dates and reminder times · daily checklist dashboard · yearly purple contribution heatmap (overall or per habit)
with year navigation and hover details · weekly goals with weekly/monthly performance · planned rest days and
per-habit skips · analytics (daily, weekly, monthly, category, habit consistency, most/least consistent) ·
browser reminders · light/dark/system theme (white-lavender-purple by default).

## Architecture decisions
| Decision | Why |
|---|---|
| Streaks are **computed from records** (`habits/services.py`), never stored counters | Edits, undo, backfill and deletes can't make a counter drift. |
| **Overall streak** ≠ **habit streak** | Overall = consecutive days with ≥1 completion (ten completions on one day = one day). Habit streak = consecutive scheduled days that habit was done. Both are shown separately in the UI. |
| Rest days / skips are *neutral* | They bridge a streak but never add to it and never count as completions. A scheduled, unskipped, uncompleted day breaks it. Today never breaks a streak while pending. |
| "Today" uses the **user's timezone** (`Profile.timezone`) | The server stores UTC; dates are local calendar dates. Covered by a regression test (Kolkata vs Los Angeles). |
| Deleting a habit is a **soft delete** (`deleted_on`) | Keeps history so calendars and streaks stay accurate. Its reminder is removed, its goals paused, and the name can be reused. |
| DB constraints back the rules | Unique habit+date log, unique rest day per user/date, weekly target 1–7, unique active habit name. |
| Every queryset is filtered by `request.user`; related-object fields are scoped to the user | Other users' objects return 404 (tested for habits, completion, calendar, goals, reminders, skips). |
| Reminders are polled by the open app | See "Reminders" below. |

Layout: `backend/{config,accounts,habits,goals,reminders,analytics}`, `frontend/src/{components,pages,layouts,services,context,hooks,utils,styles}`, `scripts/e2e_smoke.py`.

## Local setup on Windows 10/11
Prerequisites: Python 3.11+, Node.js 20+, PostgreSQL 15+ running as a Windows service.

**1. Database** (PowerShell; enter your `postgres` password when asked)
```powershell
psql -U postgres -c "CREATE USER habitflow WITH PASSWORD 'choose_a_password' CREATEDB;"
psql -U postgres -c "CREATE DATABASE habitflow OWNER habitflow;"
```
`CREATEDB` lets Django create its temporary test database.

**2. Backend**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env          # then edit .env: DATABASE_URL and DJANGO_SECRET_KEY
python manage.py migrate
python manage.py createsuperuser   # optional, for /admin/
python manage.py runserver
```
If your password has special characters, URL-encode them in `DATABASE_URL`.

**3. Frontend** (second terminal)
```powershell
cd frontend
npm install
npm run dev        # http://localhost:5173 (proxies /api to Django on :8000)
```

## Tests
```powershell
cd backend;  python manage.py check; python manage.py test            # 52 backend tests
cd frontend; npm test                                                   # unit tests
cd frontend; npm run build                                              # production build
cd frontend; npm run test:integration                                   # mounts the real UI against a RUNNING backend on :8000
python scripts/e2e_smoke.py http://127.0.0.1:8000/api                   # 33-check API journey against a RUNNING backend
```

## Reminders: what they do and don't do
Reminders are **in-browser only**. While HabitFlow is open in a tab, the app checks `/api/reminders/pending/`
every minute; once a reminder's time has passed and the habit is still pending (not done, not skipped), it
shows an in-app toast and, if you granted permission, a browser notification, once per habit per day.
**If the browser or tab is closed, nothing is delivered.** True background delivery needs Web Push (service worker,
VAPID keys, a scheduler) or email/SMS, none of which is implemented.

## Deployment (no Docker)
Recommended free combination: **Neon** (Postgres) + **Render** (Django API) + **Render Static Site** (frontend).
Limits below were checked against the providers' docs in December 2026; they change, so verify before relying on them.

| Service | Free-tier limits that matter |
|---|---|
| Render free web service | Spins down after 15 min idle; the next request takes about a minute. 750 free instance hours per workspace per month. Ephemeral filesystem. May restart at any time. |
| Render free Postgres | **Expires 30 days after creation**, 1 GB, no backups. Don't use it for data you want to keep. |
| Neon free Postgres | No time limit. 1 GB per project, 100 CU-hours/month, compute suspends after 5 min idle (first query wakes it in a moment). |
| Render static site | Free; counts against workspace bandwidth/build minutes. |
Other static hosts (Netlify, Cloudflare Pages, Vercel) also offer free tiers; I did not verify their current limits.

**1. Database:** create a Neon project, copy the connection string (it already requires SSL).

**2. API (Render Web Service, root directory `backend`)**
- Build: `pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate`
- Start: `gunicorn config.wsgi:application --workers 2 --bind 0.0.0.0:$PORT`
- Environment variables:
```
DJANGO_DEBUG=False
DJANGO_SECRET_KEY=<long random value>
DJANGO_ALLOWED_HOSTS=<your-api>.onrender.com
DATABASE_URL=<Neon connection string>
DATABASE_SSL=True
CORS_ALLOWED_ORIGINS=https://<your-frontend-domain>
CSRF_TRUSTED_ORIGINS=https://<your-api>.onrender.com
```
Production mode enables HTTPS redirect, secure cookies, HSTS (1 year) and refuses to start without a secret key. If HSTS is a concern while testing, set `DJANGO_HSTS_SECONDS=0`.
Running `migrate` in the build step is simple but means a failed migration fails the deploy; that is the safer failure.

**3. Frontend (Render Static Site, root directory `frontend`)**
- Build: `npm ci && npm run build`, publish directory `dist`
- Environment: `VITE_API_URL=https://<your-api>.onrender.com/api`
- Add a rewrite `/*` → `/index.html` (Render: Redirects/Rewrites tab). The included `public/_redirects` covers Netlify and Cloudflare Pages.

Create an admin user once via the Render shell: `python manage.py createsuperuser`.

## Known limitations
- Editing a habit's weekdays or start date re-evaluates **past** days under the new schedule (schedules are not versioned), which can change historical streaks.
- Completion dates can be backfilled but not set in the future; rest days can be planned in the future.
- Tokens don't expire until logout or password change.
- Free-tier cold starts: the first request after idle can take about a minute on Render.
