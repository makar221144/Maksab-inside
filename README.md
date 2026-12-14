# Maksab Inside — نظام الإدارة الداخلية لشركة التوظيف

Internal management web app for a recruitment agency: employers, jobs, candidate
forms with strict opportunity quotas, employer call tracking (anti-duplication),
QR lookup/cards, audit logs, and offline-first sync to Supabase.

> **Zero impact guarantee:** every database object created by this project uses
> the dedicated `internal_` prefix. The public website's existing tables
> (`profiles`, `audit_logs`, `conversations`, `messages`, `projects`, `images`,
> `settings`, …) are never dropped, altered, renamed or overwritten.
>
> **Dedicated project (current setup):** the internal system now runs on its
> **own separate Supabase project** — `supabase/migration_internal.sql` is run
> there cleanly from scratch, and the primary `VITE_SUPABASE_*` variables point
> to that new project. All `internal_*` objects were removed from the first
> (public website) database with `supabase/cleanup_internal_from_first_db.sql`
> and verified gone, with the 7 original tables and their rows intact.

## جدول المحتويات

- [Features](#features)
- [Tech stack](#tech-stack)
- [Quick start (demo mode — no setup)](#quick-start-demo-mode--no-setup)
- [Connect Supabase (production)](#connect-supabase-production)
  - [1. Run the isolated migration](#1-run-the-isolated-migration-supabasemigration_internalsql)
  - [2. Create team users](#2-create-team-users)
  - [3. Promote the first manager](#3-promote-the-first-manager)
  - [4. Environment variables](#4-environment-variables)
- [Public read-only job feed → maksab-iq.com](#public-read-only-job-feed--maksab-iqcom-one-way-sync)
- [Offline behaviour](#offline-behaviour)
- [Data model](#data-model-internal_)
- [Scripts](#scripts)
- [Project layout](#project-layout)

## Features

- **Roles & auth** — Supabase Auth login; `manager` / `employee` roles stored in
  `internal_profiles`. Deletes and role changes are manager-only and audit-logged.
- **Offline-first** — cached data + an IndexedDB sync queue. New records/edits made
  offline are saved locally and pushed automatically when the internet returns
  (guarded by `updated_at` so a newer server row is never overwritten blindly).
  Header pill shows `متصل ومتزامن` / `أوفلاين - محفوظ محلياً` / `جاري المزامنة...`
  with a manual retry button.
- **Employer call tracking** — every call is an `internal_call_logs` row (caller,
  time, outcome, notes). `last_contacted_at` and a this-month counter update
  automatically (client + DB trigger). Opening the call form for an employer
  contacted this month shows `تم الاتصال به هذا الشهر - X مرات`; employers/jobs
  with **0 calls this month are highlighted** as the priority list.
- **Forms** — auto codes `FRM-2026-0001`, instant search by code/name/phone,
  employee, status, package and **date range** (e.g. last month's forms in
  seconds), CSV export, and a printable single-form sheet.
- **Opportunity quota** — each form has `allowed / used / remaining`
  opportunities. Assigning a job (including a second chance after a rejection)
  consumes quota and updates the counters everywhere
  (`المتبقي: 2 من 5 فرص` / `مكتملة 0/5`). At `remaining <= 0` assignment is
  hard-blocked in the UI **and** by a DB trigger. Only a `manager` may override,
  with a mandatory reason that is permanently written to `internal_audit_logs`.
- **Jobs + employer location** — job code `JOB-1001`, salary/hours, requirements,
  employer name/phone, full address, status (`متاحة / مشغولة / موقوفة`), plus a
  Google Maps link **or** latitude/longitude, with one-click
  `فتح اللوكيشن في الخرائط` and `نسخ اللوكيشن والتفاصيل` buttons.
- **QR codes** — auto-generated QR for every job and form, a print-friendly QR
  card modal, and a header **QR / Code Lookup** bar (`JOB-1001`, `FRM-2026-0001`).
- **Filtering everywhere** — jobs (status, area, has-location نعم/لا, calls this
  month, date range), forms (remaining, package, employee, month range, status),
  call & audit logs (employee, employer/job, outcome/action, date range).
- **Professional RTL UI** — Arabic RTL, dark/light theme, responsive tables/cards
  for mobile & desktop, high-contrast status badges.

## Tech stack

Vite + React + TypeScript, `@supabase/supabase-js`, `qrcode`.
No other runtime services — the system keeps working even if the public website
is down; it only needs Supabase (or nothing at all in demo/offline mode).

## Quick start (demo mode — no setup)

```bash
npm install
npm run dev        # http://localhost:5173  (bound to 0.0.0.0 for previews)
```

Without `.env.local` the app runs in **local demo mode** with seeded Arabic data:
use the **دخول تجريبي كمدير** / **دخول تجريبي كموظف** buttons. Demo data persists
in your browser (`localStorage` + IndexedDB queue) so refresh/offline still work.

## Connect Supabase (production)

### 1. Run the isolated migration — in the NEW dedicated project

> **Status (2026-12-13): applied ✅** on project **Maksab inside**
> (`bojtattdueuoysfwmwfv`, eu-central-1/Frankfurt,
> `https://bojtattdueuoysfwmwfv.supabase.co`). Verified after applying:
> 7 `internal_*` tables + 1 view, 8 internal functions, 26 RLS policies
> (RLS enabled on all 7 tables), 2 sequences, and a rolled-back smoke test
> confirming the quota + call-counter triggers. All tables start empty.
> To reproduce on a fresh project, run the file as follows:

`supabase/migration_internal.sql` is run **cleanly in the dedicated
Supabase project** (not the first/public-website database):

1. Open the **new dedicated** Supabase project → **SQL Editor** → New query.
2. Paste the whole file → **Run**.

(The first database was already cleaned with
`supabase/cleanup_internal_from_first_db.sql` — it drops only `internal_*`
objects and was verified to leave the 7 original public tables and all
their rows 100% intact. Do not run the migration there again.)

Safety properties (review the file — it is commented in Arabic/English):

- Only `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` /
  `ADD COLUMN IF NOT EXISTS` on brand-new `internal_*` tables.
- `CREATE OR REPLACE` functions and `DROP TRIGGER/POLICY IF EXISTS` **only** for
  `internal_*` objects — re-running the file is safe and preserves all data.
- RLS is enabled **only** on the new `internal_*` tables.
- No statement references any pre-existing table except `auth.users` (read-only
  trigger target so a profile is auto-created per new login).

### 2. Create team users

In the **Maksab inside** project: Supabase Dashboard → **Authentication →
Users → Add user** (email + password, confirm the user) for each team
member. The migration's `internal_on_auth_user_created` trigger
auto-creates an `employee` row in `internal_profiles` for every new Auth
user — you will find each user in the app's **الفريق والأدوار** tab
immediately after their first login (or right away).

### 3. Promote the first manager (bootstrap — required before first login)

Role changes inside the app need an existing manager, so the **first**
manager is promoted once from SQL Editor in the **Maksab inside** project
(replace the UUID — copy it from Authentication → Users — and email):

```sql
INSERT INTO public.internal_profiles (id, email, full_name, role)
VALUES ('<auth-user-uuid>', 'manager@example.com', 'المدير', 'manager')
ON CONFLICT (id) DO UPDATE SET role = 'manager', email = EXCLUDED.email;
```

Further role changes are done from the app's **الفريق والأدوار** tab (manager-only,
audit-logged).

### 4. Environment variables

Copy `.env.example` to `.env.local`. The **primary** variables point to the
**new dedicated** Supabase project (Project Settings → API there):

```ini
# PRIMARY — new dedicated internal-system project (run migration_internal.sql here)
VITE_SUPABASE_URL=https://bojtattdueuoysfwmwfv.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_NEW_PROJECT_PUBLISHABLE_OR_ANON_KEY

# FOR THE PUBLIC SITE (maksab-iq.com) DEPLOYMENT ONLY — not used by this app:
# VITE_INTERNAL_JOBS_SUPABASE_URL=https://bojtattdueuoysfwmwfv.supabase.co
# VITE_INTERNAL_JOBS_SUPABASE_ANON_KEY=<same publishable key as above>
```


- `VITE_SUPABASE_ANON_KEY` accepts the new publishable key or the legacy anon key.
- Never commit `.env.local` (already git-ignored). The anon/publishable key is
  safe in the browser **only** because RLS protects the `internal_*` tables.

Restart `npm run dev` — the login screen switches to real Supabase Auth.

## Public read-only job feed → maksab-iq.com (one-way sync)

The public website (`maksab-iq.com`, project `Abu-Ali-Agent` /
`hqrprutdylqjjhceprxk`) **pulls** available jobs from this internal system.
The flow is strictly one-way — this internal app has **zero dependency** on
the public site, so if the public site goes down or is shut off,
**Maksab inside keeps operating normally (online and offline)**.

**Backend (this repo, already applied & verified on Maksab inside):**
`supabase/internal_public_jobs_view.sql` creates `public.internal_public_jobs`:

- `CREATE OR REPLACE VIEW` filtered to `status = 'متاحة'`, newest first
- Live columns (expanded during the platform integration so public job
  cards can render salary ranges, photo, gender, shift, interview place and
  the company map link): `id, job_code, title, category, salary`
  (alias of `salary_text`), `salary_min, salary_max, working_hours,
  requirements, area, governorate, employer_name, employer_phone,
  address_text, interview_location, location_url, latitude, longitude,
  image_url, gender, shift, vacancies, status, created_at, updated_at`
- `GRANT SELECT` to `anon` + `authenticated` only; all write privileges
  revoked (verified live: INSERT as `anon` is denied)
- **Column sync:** the internal app writes `salary_text / working_hours /
  gender_required / interview_place`; DB triggers mirror them into the
  platform columns (`salary_min/max` via `trg_salary_sync`,
  `shift / gender / interview_location` via `trg_job_fill` — see
  `supabase/job_public_sync.sql`). Verified end-to-end with a rolled-back
  test job read back as `anon` through this view.

**Public-site deployment env vars** (set in the *public* site's host, e.g.
Cloudflare — not in this app):

```ini
VITE_INTERNAL_JOBS_SUPABASE_URL=https://bojtattdueuoysfwmwfv.supabase.co
VITE_INTERNAL_JOBS_SUPABASE_ANON_KEY=<Maksab inside publishable key — same value as this app's VITE_SUPABASE_ANON_KEY>
```

**Drop-in fetch with offline cache for the public site** (fault-tolerant:
on any network error it falls back to the last cached jobs instead of
breaking the page):

```ts
import { createClient } from '@supabase/supabase-js';

const jobsClient = createClient(
  import.meta.env.VITE_INTERNAL_JOBS_SUPABASE_URL,
  import.meta.env.VITE_INTERNAL_JOBS_SUPABASE_ANON_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const CACHE_KEY = 'maksab.internalPublicJobs.v1';

export async function fetchPublicJobs() {
  try {
    const { data, error } = await jobsClient
      .from('internal_public_jobs')
      .select('id,job_code,title,category,salary,salary_min,salary_max,working_hours,requirements,area,governorate,employer_name,employer_phone,address_text,interview_location,location_url,latitude,longitude,image_url,gender,shift,vacancies,status,created_at,updated_at')
      .order('created_at', { ascending: false });
    if (error) throw error;
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), jobs: data ?? [] }));
    return data ?? [];
  } catch {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      return raw ? JSON.parse(raw).jobs : [];
    } catch { return []; }
  }
}
```

Render the returned rows with the public site's existing job-card layout
(map `salary` → its salary field). The first database
(`hqrprutdylqjjhceprxk`) receives **no writes** from this sync — it only
reads this view through the internal project's publishable key.

## Offline behaviour

| Situation | Behaviour |
|---|---|
| Online, queue empty | Header: `متصل ومتزامن` |
| Offline, or edits queued | Header: `أوفلاين - محفوظ محلياً (N)` — everything above stays usable from cache |
| Push in progress | Header: `جاري المزامنة...` |
| Internet returns | Queue drains automatically (also via `مزامنة الآن`) |
| Conflict (`updated_at`) | Newer server row wins; the stale local op is dropped and data reloads — no silent overwrite |

Queue storage: IndexedDB (`maksab-internal` DB) with a `localStorage` mirror;
record cache: `localStorage`. See `src/lib/offline.ts`.

## Data model (`internal_`)

| Table | Purpose |
|---|---|
| `internal_profiles` | Team members, `role` = `manager` / `employee` |
| `internal_employers` | Employers (+ location, `last_contacted_at`, `calls_this_month`) |
| `internal_jobs` | Jobs `JOB-1001`, status, salary/hours, employer snapshot + location |
| `internal_forms` | Candidate forms `FRM-2026-0001`, package, `allowed/used/remaining_opportunities` |
| `internal_form_opportunities` | Each assignment; quota guard trigger + override flag/reason |
| `internal_call_logs` | Call history; trigger stamps employer/job counters |
| `internal_audit_logs` | Append-only audit (deletes, quota overrides, role changes…) |
| `internal_v_call_counters` | View: accurate this-month counts from the logs themselves |

Triggers keep `remaining = allowed − used` and the call counters consistent
server-side even if a client is offline/stale.

## Scripts

```bash
npm run dev      # development server (0.0.0.0:5173)
npm run build    # type-check + production build → dist/
npm run preview  # preview the production build
```

## Project layout

```
supabase/migration_internal.sql   # isolated, idempotent SQL — run in NEW dedicated project
supabase/cleanup_internal_from_first_db.sql  # drops ONLY internal_* from FIRST db (non-destructive)
supabase/internal_public_jobs_view.sql       # read-only public job feed view (applied on Maksab inside)
supabase/job_public_sync.sql               # app<->platform column mirror trigger (applied on Maksab inside)
src/
  App.tsx                         # auth, views, QR lookup, print sheets, toasts
  lib/types.ts                    # domain types (mirror of internal_* tables)
  lib/supabase.ts                 # client from VITE_SUPABASE_* (null = demo mode)
  lib/offline.ts                  # IndexedDB sync queue + localStorage cache
  lib/seed.ts                     # demo dataset (demo mode only)
  lib/utils.ts                    # dates, codes, CSV, maps/copy helpers
  hooks/useInternalData.ts        # state, mutations, quota/call counters, sync engine
  components/                     # Header, Dashboard, Jobs, Employers, Forms,
                                  # Logs (calls/audit/team), CallModal, QrModal, Login, ui
.env.example                      # copy to .env.local
```
