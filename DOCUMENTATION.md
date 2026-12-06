# BlueSPACE Fintech Academy LMS — Documentation

> Current architecture: the React client calls Supabase (Auth, PostgREST,
> Storage, Edge Functions) directly. Supabase Auth is the single identity
> authority. Laravel and the standalone Docker Compose stack described below
> are retained as legacy reference only and are not deployed or called by the
> browser. See README.md for the active workflow and for deployment of updates
> 14–20. Course media is private and served through short-lived signed URLs.
> Architecture decisions are recorded in [`docs/adr/`](docs/adr/README.md);
> deploy, rollback, backup, and launch steps live in
> [`docs/OPERATIONS.md`](docs/OPERATIONS.md).

The single technical reference for developers, operators, and contributors.
It covers the architecture, database, security model, API, client integration,
design system, test logins, and deployment.

---

## Test Logins

Demo data is seeded by `database/01_schema.sql`; password hashes come from
`database/03_demo_passwords.sql`. Every demo account uses the same password:

```
BlueSpace2026!
```

Start the client at <http://localhost:3000> and open the portal for the role.

| Role | Email | Sign-in |
|------|-------|---------|
| Student | `student@bluespacefintechacademy.com` | `/login` |
| Instructor | `fin.core@bluespacefintechacademy.com` | `/login` |
| Administrator | `academy.lead@bluespacefintechacademy.com` | `/login` |
| Partner | `partner@bluespacefintechacademy.com` | `/login` |

All roles use one sign-in route; the account's role determines the landing
dashboard. The former `/student-login`, `/instructor-login`, `/partner-login`
and `/admin-login` URLs redirect to `/login` so existing bookmarks keep working.

These are local demo credentials seeded by `01_schema.sql` and
`03_demo_passwords.sql`. They must be disabled or removed before staging or
production: the password is public in this repository, so an active demo
administrator is a known-credential login. See the launch checklist in
[`docs/OPERATIONS.md`](docs/OPERATIONS.md).

`01_schema.sql` seeds additional student and instructor demo accounts for
richer class data. `12_trim_demo_accounts.sql` removes those extra accounts
and their dependent demo rows, leaving exactly one login per role. It is
re-runnable: once the accounts are gone, every statement is a no-op.

---

## Local Setup

### Prerequisites

- Node.js 22+ (see `.nvmrc`)
- A Supabase project with the `database/*.sql` schema applied
- (Optional) Docker + Docker Compose for a local PostgreSQL/PostgREST stack

### 1. Configure the environment

Copy the example files:

```bash
cd lms
cp client/.env.example client/.env
```

Set the following in `client/.env`:

| Variable | Purpose |
|----------|---------|
| `VITE_SUPABASE_URL` | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase anon (publishable) key |

Never commit a populated `.env` file. The repository ignores `.env` variants.

### 2. Apply the database schema

Run `database/*.sql` against your Supabase PostgreSQL database in filename order:

```bash
psql "postgresql://postgres:<password>@db.<ref>.supabase.co:5432/postgres" \
  -v ON_ERROR_STOP=1 -f database/00_bootstrap.sql
psql "postgresql://postgres:<password>@db.<ref>.supabase.co:5432/postgres" \
  -v ON_ERROR_STOP=1 -f database/01_schema.sql
# …etc for remaining files
```

Or use the Supabase SQL Editor in the dashboard to apply each file.

### 3. Start the client

```bash
cd client
npm install
npm run dev
```

Open <http://localhost:3000>.

### Local services

| Service | Address | Notes |
|---------|---------|-------|
| Supabase API | `http://127.0.0.1:54321` | Local Supabase REST + Auth |
| Supabase Studio | `http://127.0.0.1:54323` | Database GUI |
| Supabase PostgreSQL | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` | Direct DB access |
| Vite client | `localhost:3000` | Development server |

### Local Supabase development

```bash
# From lms/
supabase start          # Start local Supabase stack
supabase stop           # Stop the stack

# Apply schema (run once after a fresh start)
docker run --rm -i --network host postgres:17 psql \
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
  -v ON_ERROR_STOP=1 -f database/00_bootstrap.sql
docker run --rm -i --network host postgres:17 psql \
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
  -v ON_ERROR_STOP=1 -f database/01_schema.sql
# ...etc for remaining database/*.sql files

# Grant table-level access for Supabase client roles
# (needed once after schema apply)
docker run --rm -i --network host postgres:17 psql \
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres" <<'SQL'
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
SQL

# Create media storage bucket
docker run --rm -i --network host postgres:17 psql \
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres" <<'SQL'
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('media', 'media', true, 524288000,
  '{"video/mp4","video/webm","audio/mpeg","audio/mp4","audio/wav","audio/ogg",
    "image/jpeg","image/png","image/webp","text/vtt","application/x-subrip"}')
ON CONFLICT (id) DO NOTHING;
SQL

# Link Supabase Auth users to academy users (run once)
docker run --rm -i --network host postgres:17 psql \
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres" <<'SQL'
UPDATE public.users u
SET auth_user_id = au.id
FROM auth.users au
WHERE u.email = au.email AND u.auth_user_id IS NULL;
SQL

# Start the client
cd client
npm run dev     # http://localhost:3000

# Demo logins (password: BlueSpace2026!)
# Student:    student@bluespacefintechacademy.com
# Instructor: fin.core@bluespacefintechacademy.com
# Admin:      academy.lead@bluespacefintechacademy.com
# Partner:    partner@bluespacefintechacademy.com
```


### Environment variables

`client/.env`:

| Variable | Purpose |
|----------|---------|
| `VITE_SUPABASE_URL` | Supabase project URL, e.g. `https://dsipoxbmztvlgowyznkl.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon key for client-side access |

Vite variables are compiled into the browser bundle. Never place a secret in a
`VITE_*` variable.

### Available scripts

From `lms/client/`:

- `npm run dev` — start the Vite client
- `npm run build` — build the client
- `npm run lint` — run ESLint
- `npm run format` — format with Prettier

### PWA

The client is a Progressive Web App. Build it once and it installs on devices:

- `client/public/manifest.json` — app metadata, icons, standalone display, shortcuts to My Learning and Dashboard
- `client/public/sw.js` — service worker: caches the SPA shell (`index.html`, `theme-init.js`, favicons, logos), serves `index.html` for offline navigation, cache-first for static assets. It never caches authenticated API, auth, RPC, or function responses
- `client/src/main.jsx` — registers the service worker on load, **production only**.
  In dev it unregisters any existing worker and clears its caches, because the
  worker's cache-first static-asset strategy would otherwise serve stale Vite
  output (and mask CSS/theme changes).
- `client/index.html` — `manifest` link, `apple-touch-icon`, `theme-color`, `apple-mobile-web-app-capable`, `mobile-web-app-capable` meta tags

Users can "Add to Home Screen" on mobile/desktop and the app loads offline for cached routes.

---

## 1. System Overview

BlueSPACE Fintech Academy LMS is a learning management system training Finsoft and Finops Fellows on the AI Fintech Factory domains (FaaS, FinCore, FinOps, FinInfra). It provides role-based portals for Students, Instructors, Partners, and Administrators.

**Tech stack:**
- **Frontend:** React 18 + Vite + Tailwind CSS + shadcn/ui + Framer Motion + recharts
- **Auth:** Supabase Auth (GoTrue)
- **Data API:** Supabase PostgREST, called directly by the browser with the anon key
- **Database:** Supabase-managed PostgreSQL with row-level security
- **Storage:** private Supabase Storage buckets with short-lived signed URLs
- **Server logic:** Supabase Edge Functions (`auth-handler`, `email-service`)
- **Local stack:** Supabase CLI (`supabase start`), or the legacy Docker Compose `db` + `rest`
- **Icons:** Lucide React
- **Notifications:** React Hot Toast
- **PWA:** Web app manifest + service worker (offline shell; authenticated API responses are never cached)
- **Deployment:** Vercel (static SPA) + Supabase (Auth, database, storage, functions)
- **Legacy (not deployed):** Laravel 13 in `backend/`

---

## 2. Architecture

```
┌───────────────────────────┐  HTTPS + user JWT   ┌──────────────────────────────┐
│ Vercel (static SPA)       │◄───────────────────►│ Supabase project             │
│ React 18 + Vite + PWA     │  anon key + JWT     │  Auth (GoTrue)               │
│ Tailwind + shadcn/ui      │                     │  PostgREST ──RLS──► Postgres │
└───────────────────────────┘                     │  Storage (private, signed)   │
                                                   │  Edge Functions              │
                                                   │    auth-handler              │
                                                   │    email-service             │
                                                   └──────────────────────────────┘
```

### Auth model

- Supabase Auth is the single identity authority. `public.users` stores the
  academy profile and links to `auth.users` through `auth_user_id`.
- `client/src/lib/supabase.js` calls `supabase.auth.signInWithPassword`. The SDK
  persists the session and refreshes the access token automatically.
- Every PostgREST, Storage, and Edge Function request carries the Supabase user
  JWT. The database resolves the caller through `auth.uid()` and the helper
  functions (`current_profile_id()`, `current_profile_role()`).
- `ProtectedRoute` gates routes by `public.users.type`, but that is convenience
  only; RLS is the authorization boundary.
- Edge Functions hold the only `service_role` key. It never reaches the browser.

### Authorization

PostgreSQL row-level security is the authority for every table read and write.
Browser requests run as `authenticated` (or `anon`) with the caller's JWT, so RLS
applies unchanged. `SECURITY DEFINER` functions set an explicit `search_path` and
fail closed.

Column-level grants hide `users.password`, `labs.solution_code`, and
`assessment_questions.correct_answer` from `anon` and `authenticated`.

---

## 3. Database Schema & Files

The reproducible database lives in `lms/database/`. Files run in version order.
`database/apply.sh` applies them to an empty database and skips the legacy
consolidation file; CI runs it on every pull request. Docker Compose still
applies them once, in filename order, when it creates the volume:

| File | Purpose |
|------|---------|
| `00_bootstrap.sql` | API roles, `auth` schema helpers, extensions (local/self-hosted; see note below) |
| `01_schema.sql` | Tables, indexes, triggers, grants, RLS policies, demo data |
| `02_auth_tokens.sql` | `auth_tokens` and `password_resets` (service-role only) |
| `03_demo_passwords.sql` | Demo account bcrypt hashes (see Test Logins) |
| `04_partner_review_guard.sql` | Partner review guard triggers, notification and audit-log grants, instructor content scope |
| `05_announcement_admin_reach.sql` | Administrators can edit, pin and delete any announcement (instructors stay author-only) |
| `06_media_provider.sql` | `media_provider` on `lessons` and `partner_course_lessons` (`auto`/`youtube`/`self`/`none`) |
| `07_audit_spine.sql` | Trigger-written audit trail on 14 core tables, `administrators manage users` policy, credential-takeover guard |
| `08_column_grants.sql` | Re-asserts column-level grants lost to `ALTER DEFAULT PRIVILEGES`: hidden `users.password`, `labs.solution_code`, `assessment_questions.correct_answer` |
| `09_media_assets.sql` | Service-only `media_assets` upload index; `type`, `audio_url`, `duration_seconds`, `thumbnail_url`, `caption_url` on `partner_course_lessons` |
| `10_partner_enrolment_scope.sql` | Scopes Partner access on `partner_course_enrolments` to courses owned by the caller's organisation (students stay self-only, Administrators stay global) |
| `11_partner_media_and_lessons.sql` | Adds partner lesson media columns and private Storage buckets/policies (skipped when Storage is absent) |
| `11_partner_profile_update.sql` | Partners can update their own organisation profile; a guard trigger freezes identity, slug and review/approval columns |
| `12_trim_demo_accounts.sql` | Removes the extra seeded demo accounts and their dependent demo rows, leaving one login per role (see Test Logins) |
| `13_demo_data_consolidation.sql` | Legacy data consolidation for an older seed; do **not** apply to a fresh database built from `01_schema.sql` |
| `14_assessment_workflow.sql` | Draft/submitted/graded quiz attempts and locked submitted answers |
| `15_certification_review_gate.sql` | Certification requires a passed capstone review |
| `16_shared_academy_access.sql` | Atomic applications and fail-closed privileged RPCs |
| `17_author_upload_access.sql` | Scopes author uploads to role and path ownership |
| `18_partner_review_lock.sql` | Locks partner review/approval columns |
| `19_internal_learning_visibility.sql` | Internal-only visibility for modules, lessons, assessments, announcements and partners |
| `20_private_media_and_learning_scope.sql` | Re-asserts lesson visibility, revokes anonymous learning grants, makes media buckets private with authenticated reads |

Two files share the number `11`; apply them in the order listed above. On a
managed Supabase project, do **not** run `00_bootstrap.sql` wholesale — it sets
hard-coded role passwords and `ALTER ROLE` statements. Create the project with
Supabase's standard roles and apply only the academy schema/policy files.

`00_bootstrap.sql` creates these API roles:

- `anon` — unauthenticated PostgREST requests (RLS denies data).
- `authenticated` — all signed-in users.
- `service_role` — `BYPASSRLS`, used only by Edge Functions (server-side).
- `authenticator` — PostgREST's login role; switches to the role above.
- `lms_service` — legacy Laravel login; unused by the live application.

The `auth` schema provides `auth.uid()`, `auth.email()`, `auth.role()`, and
`auth.jwt()`, which read `request.jwt.claims`. Existing policies use these
helpers, so the schema and policies carried over unchanged.

### Core tables

| Table | Description |
|-------|-------------|
| `users` | Academy profiles (name, email, type, is_active, partner_id) |
| `cohorts` | Quarterly intakes |
| `enrolments` | Links users to cohorts with track and status |
| `squads` | Mixed-track groups within cohorts |
| `modules` | Course modules within the 4-stage framework |
| `lessons` | Individual lessons within modules |
| `labs` | Guided lab assignments (`solution_code` hidden) |
| `assessments` | Quizzes and domain assessments (`correct_answer` hidden) |
| `submissions` | Student lab/assessment submissions |
| `lesson_progress` | Per-user lesson completion tracking |
| `use_cases` | Live Factory problems for the project stage |
| `sprints` | Two-week sprints within live projects |
| `certifications` | Fellow certification records |
| `placements` | Post-certification project placements |
| `notifications` | In-app notifications |
| `audit_logs` | Admin audit trail |
| `clinics` | Mentor office hours |
| `academy_applications` | Public applications awaiting review |
| `auth_tokens` | Legacy Laravel API tokens (unused by the live client) |
| `password_resets` | Legacy one-use recovery tokens |

### Partner tables

| Table | Description |
|-------|-------------|
| `partners` | Partner agencies (pending/approved/suspended) |
| `partner_courses` | Courses created by partners |
| `partner_course_lessons` | Lessons within partner courses |
| `partner_course_enrolments` | Student enrolments in partner courses |
| `partner_course_progress` | Per-user lesson progress in partner courses |
| `media_assets` | Legacy uploaded-asset index. No browser grants; the live client uploads to private Storage buckets and stores a `storage://` reference on the row |

### Changing the schema

Add a new sequential file, for example `database/21_add_something.sql`. Never
edit a file that has already been applied to a shared environment.

For an existing database, apply only the new file:

```bash
docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  < database/21_add_something.sql
```

For an empty database or a CI check, `database/apply.sh` applies every file in
version order and `database/test.sh` runs the policy tests:

```bash
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres ./database/apply.sh
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres ./database/test.sh
```

There is no migration ledger yet; see
[ADR 0004](docs/adr/0004-database-change-management.md).

`00_bootstrap.sql` grants `ALL` on new tables to `anon` and `authenticated`
through `ALTER DEFAULT PRIVILEGES`. A table-level grant overrides column-level
grants, so any new table holding a secret column must revoke the table grant and
re-grant the safe columns explicitly (see `08_column_grants.sql`).

For a repeatable local rebuild:

```bash
docker compose down -v
docker compose up -d
```

The Laravel migrations in `backend/database/migrations/` are legacy scaffolding
and do not describe this schema. Do not run `php artisan migrate` here.

---

## 4. Security Model

### Row-level security and grants

| Protection | Implementation |
|------------|----------------|
| Table access | RLS enabled on every public table; policies keyed to `current_profile_id()` / `current_profile_role()` |
| Deactivated accounts | Helpers return `NULL` when `is_active = 0`, so policies yield no rows |
| `users` writes | RLS limits self-service to the caller's own row; column grants allow only `name`, `avatar`, `phone` (plus administrator-managed fields); `guard_user_credentials` rejects non-administrator changes to role, email or status and blocks credential changes from any browser session |
| `users.password` | Excluded from the `SELECT`/`UPDATE` column grants on `authenticated`; authentication reads and writes it over `lms_service` |
| `labs.solution_code` | Column-level `SELECT` grant excludes it |
| `assessment_questions.correct_answer` | Column-level `SELECT` grant excludes it |
| Token tables | `REVOKE ALL` from client roles; only `service_role` may read/write |
| Partner review states | `enforce_partner_course_review` trigger: clients can only create drafts and move `draft`/`changes_requested` → `submitted`; reviewer columns and timestamps are frozen |
| Partner lesson publication | `enforce_partner_lesson_publish` trigger forces `is_published = false` for clients; `sync_partner_lesson_publication` publishes lessons when an administrator publishes the course |
| Partner enrolment scope | `10_partner_enrolment_scope.sql` limits Partner access on `partner_course_enrolments` to courses owned by the caller's organisation; students keep their own rows and Administrators stay global |
| Partner organisation profile | `11_partner_profile_update.sql` lets a Partner update its own `partners` row; `guard_partner_profile` freezes `id`, `slug`, `status`, `created_by`, `approved_by`, `approved_at` and `created_at` |
| Notification writes | `create_notification` is executable by `service_role` only; `PUBLIC`, `anon`, and `authenticated` are revoked |
| Audit log writes | `INSERT`/`UPDATE`/`DELETE`/`TRUNCATE` on `audit_logs` revoked from client roles; administrators keep `SELECT` |
| Instructor content scope | Module and lesson writes are limited to cohorts in `instructor_cohort_assignments`; Administrators stay unrestricted |

### Role-based access

| Role | Can see | Can edit | Sign-in |
|------|---------|----------|---------|
| Student | Own enrolments, squad, learning, partner catalog | Own profile, submissions, progress | `/login` |
| Instructor | Cohort data, submissions to grade, own assigned cohort content | Grading, modules and lessons for assigned cohorts, direct publish | `/login` |
| Partner | Own organization's courses and profile | Own drafts and lessons, own organisation profile, and enrolments in own courses; may submit for review, never approve or publish | `/login` |
| Administrator | Everything | All academy operations, partner review and publication | `/login` |

### Squad, enrolment, and user management

- `squads` RLS permits Instructor and Administrator writes; `SquadManagement` exposes squad creation and member assignment to both roles.
- `enrolments` management is Administrator-only.
- Administrators manage roles, activation and account deletion from
  `UserManagement`. The `administrators manage users` policy provides the write
  access; the credential guard still prevents password or auth-identity
  takeover, so those remain server-side operations.
- Zero-row updates surface an explicit permission error instead of failing
  silently.

### Audit trail

- `record_audit_row()` is an `AFTER INSERT OR UPDATE OR DELETE` trigger on 14
  core tables: `users`, `cohorts`, `enrolments`, `modules`, `lessons`, `labs`,
  `assessments`, `announcements`, `partners`, `partner_courses`,
  `partner_course_lessons`, `instructor_cohort_assignments`, `certifications`
  and `placements`.
- Triggers write the log, so entries cannot be forged or erased from the
  browser: `audit_logs` keeps `SELECT` (Administrators only) and no client write
  grant.
- Each entry snapshots the actor's id, name and role, the entity and its id, and
  the **names** of the columns that changed. Values are never copied, so
  passwords, quiz answers and lab solutions stay out of the log.
- Creates and ordinary updates are `INFO`; deletes and changes to roles,
  activation, partner ownership or enrolment status are `WARNING`.
- No-op updates (including login `last_login_at` touches) are skipped.
- `/audit-log` is the Administrator viewer: last 300 entries, filters by
  severity, entity and free text, plus CSV export. It is read-only.

### Fail-closed behavior

- Deactivated accounts get `NULL` from the profile helpers; all RLS policies
  return no rows.
- `AuthContext` clears the session on refresh if the profile is missing,
  inactive, or the wrong role.
- Login blocks deactivated and unprovisioned accounts with explicit messages.
- The client logs out after 30 minutes of inactivity.

---

## 5. Legacy Laravel API (not deployed)

> This tier is retained for reference only. The browser does not call it, it is
> not deployed, and its token store is not synchronised with Supabase Auth. Do
> not add features here. See [`backend/README.md`](backend/README.md) and
> [ADR 0001](docs/adr/0001-supabase-as-the-backend.md).

The historical surface is in `backend/routes/api.php`.

### Controllers

| Controller | Responsibility |
|------------|----------------|
| `AuthController` | Login, session, profile, update-user, change-password, apply, admin signup, forgot/reset password |
| `DataProxyController` | Forwards table requests to PostgREST with a signed JWT |
| `RpcController` | Forwards database function calls with the same JWT |
| `FunctionsController` | `auth-handler` compatibility shim and transactional email |
| `MediaController` | Authenticated multipart upload to the public disk; validates per-kind type/size, hashes the stored name, checksums the bytes and records a `media_assets` row |

### Support classes

| Class | Responsibility |
|-------|----------------|
| `App\Support\AuthStore` | Service-role database access, opaque token creation, session lookup, user lookup |
| `App\Support\Jwt` | HS256 signing for PostgREST |
| `App\Http\Middleware\AuthenticateToken` | Reads the bearer token, validates expiry and active status, sets `auth_user` |
| `App\Http\Middleware\SecurityHeaders` | Emits CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, HSTS (HTTPS only) on every response |

### updateUser and token revocation

`POST /api/auth/update-user` accepts password, email, and profile metadata. When
the password or email changes, every bearer token issued to that account is
revoked (`AuthStore::deleteAllTokensFor`), so a stolen session cannot survive a
credential change. Profile-only updates (name, phone, avatar) do not revoke
tokens.

### Data proxy details

`DataProxyController` forwards the method, query string, `Content-Type`,
`Prefer`, and `Range` headers. It only resumes the `Content-Type`,
`Content-Range`, `Preference-Applied`, and `Location` response headers. The path
is restricted to `[A-Za-z0-9_-]` segments, so it cannot be used to reach another
host or service.

### Rate limits

`login` and `apply` are limited to 20 requests per minute per IP; the three
password-reset endpoints are limited to 10 per minute; media uploads are limited
to 30 per minute.

### Media uploads

The current client uploads directly to private Supabase Storage buckets via
`api.uploadMedia(file, kind)` (see `client/src/lib/supabase.js`). Only
`Partner`, `Instructor` and `Administrator` profiles may upload; Storage and
table policies enforce role, path ownership and MIME type. The returned value
is a `storage://bucket/path` reference, resolved to a short-lived signed URL
on read. `POST /api/media` below is the legacy Laravel endpoint.

| Kind | Accepted | Max size |
|------|----------|----------|
| `image` | JPG, JPEG, PNG, WebP | 5 MB |
| `caption` | WebVTT (`.vtt`), SRT (`.srt`) | 2 MB |
| `audio` | MP3, M4A, WAV, OGG | 50 MB |
| `video` | MP4, WebM | 200 MB |

Files are written to the public disk under `media/<kind>/` with a generated
random name (the client filename is recorded only as metadata). The response is
`{ "data": { "id", "kind", "url", "mime", "bytes", "checksum" } }`; save `url`
on the course or lesson row. `media_assets` is not client-readable — do not try
to query it from the browser.

PHP's defaults (`upload_max_filesize=2M`, `post_max_size=8M`) reject these
sizes before Laravel sees them. `backend/php/uploads.ini` raises them to 200 MB
and 210 MB and is loaded by `backend/bin/artisan`. A production PHP-FPM/Nginx
deployment must set the same values, including `client_max_body_size`.

### Local PHP requirement

`backend/bin/artisan` loads the locally extracted `pdo_pgsql` extension from
`backend/.php-ext` and the upload limits in `backend/php/uploads.ini`. On a
normal host with `php8.3-pgsql` installed, plain `php artisan` works; the
wrapper adds the project ini directory and delegates. Start the API through the
wrapper so both the parent process and the `php -S` child inherit the limits:

```bash
cd backend
./scripts/install-php-pgsql-local.sh
./bin/artisan serve --host=127.0.0.1 --port=8001
```

---

## 6. Client Integration

`client/src/lib/backend.js` is the canonical import path, kept so pages did not
need to change; it re-exports `client/src/lib/supabase.js`, which is the actual
transport. Together they expose a small query-builder API:

```js
import { api } from '../lib/backend'

const { data, error } = await api
  .from('submissions')
  .select('id, score, users!submissions_user_id_fkey(name)')
  .eq('user_id', profile.id)
  .order('submitted_at', { ascending: false })
```

Supported builder methods: `select`, `insert`, `update`, `upsert`, `delete`,
`eq`, `in`, `is`, `not`, `gte`, `lte`, `ilike`, `order`, `limit`, `single`,
`maybeSingle`.

Supported auth calls: `signInWithPassword`, `signOut`, `getSession`, `getUser`,
`updateUser`, `resetPasswordForEmail`, `resend`, `onAuthStateChange`.

Supported function calls: `functions.invoke('auth-handler' | 'email-service')`
and `rpc(name, params)`.

`api.uploadMedia(file, kind)` uploads to Supabase Storage and returns
`{ data, error }` with a `storage://` reference in `data.url`. `components/
MediaUpload.jsx` wraps it with size/type hints, upload state and inline
validation. `api.resolveMediaUrl(value)` and `useResolvedMediaUrl` convert
stored references (and legacy public URLs) into signed URLs for playback and
images.

### Password recovery

Supabase Auth sends a recovery link to `/reset-password`. The SDK detects the
recovery session from the URL hash and emits `PASSWORD_RECOVERY`; the form then
calls `api.auth.updateUser({ password })` (Supabase Auth). Password changes in
ProfileSettings first reauthenticate with the current password via
`api.auth.changePassword`. The Laravel `POST /api/auth/reset-password` flow is
legacy only.

### Authentication flow

1. User visits `/login`. Legacy role-specific sign-in URLs redirect there with
   their query string and intended destination intact.
2. `Login.jsx` calls `api.auth.signInWithPassword`.
3. `AuthContext.loadProfile()` reads `public.users` by email with an explicit
   column list.
4. Checks: `is_active === 1` and `type` is a supported academy role.
5. On success: profile is stored in context/localStorage and the user returns to
   the protected page they originally requested, or `/dashboard`.
6. On refresh: `getSession()` restores the token, the profile is reloaded, and
   blocked accounts are cleared.

### Route protection

`ProtectedRoute` checks that a user exists and that `user.type` is in the
route's `roles` array; otherwise it redirects to `/unauthorized`.

### Authoring and review flows

- `Curriculum.jsx` is the Administrator overview; it links into the shared
  editor rather than duplicating a module form.
- `MyModules.jsx` lists the modules an Instructor can edit.
- `ModuleEditor.jsx` handles both `/modules/create` and `/modules/:moduleId`:
  module fields, lesson create/edit/delete, reordering, per-lesson preview and
  publishing. Each lesson can also carry one lab (title, instructions, starter
  code, due date and max score), attached inline from the lesson row. Publishing
  requires at least one lesson. Instructors publish directly; the database
  scopes their writes to their assigned cohorts.
- `LessonPlayer.jsx` is used by Students and, with `readOnly`, by staff
  previewing a lesson. In preview mode no `lesson_progress` row is written and
  the lab call to action points at `/grading`.
- Media is provider-neutral. `lessons.media_provider` and
  `partner_course_lessons.media_provider` accept `auto` (infer from the URL),
  `youtube`, `self` or `none`. Lectures normally use unlisted YouTube links;
  audio, captions, thumbnails and short assets are the only files hosted by the
  academy. `components/YouTubeFrame.jsx` uses the YouTube IFrame Player API so
  watch time is still recorded for YouTube lectures, and `MediaPlayer.jsx`
  falls back to a native `<video>`/`<audio>` element for self-hosted files.
  Uploaded caption tracks render as a `<track>` on native video; thumbnails
  render as the poster image.
- `PartnerCourses.jsx` is the partner studio: drafts, lessons, and submission
  for review. Lessons are created unpublished and can be `video`, `audio` or
  `text`. Authors add a video by unlisted YouTube URL or by uploading a file;
  audio, thumbnails and caption tracks use the same inline upload control.
  Uploaded bytes are indexed by `POST /api/media`, and only the returned URL is
  stored on the course or lesson row.
- `PartnerCourseLearning.jsx` plays partner lessons through the shared
  `MediaPlayer` with a `partner_course_progress` adapter, so resume, speed and
  90%-watch completion match academy lessons. `text` lessons render a reading
  panel with an explicit “Mark as read” action instead of a player.
- `PartnerCourseReview.jsx` is the Administrator review queue: approve and
  publish, or return with written notes. Publishing the course publishes its
  lessons through the database trigger.
- `Announcements.jsx` is readable by every signed-in role. Instructors and
  Administrators get the composer, pin toggle and delete; an Instructor only
  manages their own posts, while an Administrator can correct anyone's. Students
  get read tracking through `announcement_reads`.
- The global search palette (`components/layout/GlobalSearch.jsx`) is opened
  with Ctrl/Cmd+K or `/` and searches only the tables the current role can read,
  including announcements.

---

## 7. Design System

The full design source of truth is [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md).
The rules below are the ones most likely to be broken by new work.

### Direction

Institutional, editorial and operational. BlueSPACE blue (`#0000FF`) is the
only brand accent; hierarchy comes from typography, spacing and borders rather
than decorative colour. Dark mode is supported: `tailwind.config.js` uses
`darkMode: 'class'`, the `dark` class is synced to `<html>` from `AuthContext`,
and a `DarkModeToggle` lives in the top bar. Saved preference persists in
`localStorage` under `bluespace-dark-mode`.

- `client/public/theme-init.js` runs **before first paint** (loaded from
  `client/index.html`) and applies the saved `dark` class and `color-scheme`, so
  dark users never see a light flash. It is a static file rather than an inline
  script so the CSP can use `script-src 'self'`. `AuthContext` then keeps the
  class and `documentElement.style.colorScheme` in sync, and mirrors changes
  across tabs via the `storage` event.
- `DarkModeToggle` is a real `role="switch"` with `aria-checked`; the knob sits
  over the inactive icon so the visible icon always shows the target mode.
  Space/Enter toggle it like any button.
- If the theme ever stops responding, check the served CSS: it must contain
  `:is(.dark *)` selectors, not `@media (prefers-color-scheme: dark)`. A stale
  Vite process or a dev-mode service worker is the usual cause.

### Layout

- Authenticated pages are **full width** inside the shell. Do not wrap a page
  in `max-w-7xl` or another page-level max width. Use the shared `PageContainer`
  (`client/src/components/layout/page-container.jsx`), which is **width-only**
  (`w-full`, or `max-w-7xl mx-auto` when `fullWidth={false}`).
- All gutters live on the shell's `<main>`
  (`px-4 sm:px-5 lg:px-6 py-6 pb-24 lg:pb-10`). The top bar uses the same
  `px-4 sm:px-5 lg:px-6`, so at `lg` the content sits **24px** from the 256px
  sidebar (280px from the viewport edge). Do not add page-level padding on top
  of `<main>`; that reintroduces the old double gutter (64px).
- The shell is a fixed 256px sidebar (`lg:pl-64`) plus a 56px sticky top bar
  (`h-14`).
- The top bar carries only global search, the current cohort name (hidden below
  `sm`), notifications and the theme toggle. Do not add date/time or student IDs there.
- Narrow widths are legitimate only for narrow content: auth cards (`max-w-sm`),
  confirmation states (`max-w-md`), short forms (`max-w-2xl`/`max-w-3xl`) and
  the certificate (`max-w-5xl`, `print:max-w-none`).

### Surfaces and status

- Cards: `rounded-xl border border-gray-200/90 bg-white shadow-sm`, with `dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100` variants.
- Badges and chips are **flat and border-only**: `border` plus text colour, no
  filled pastel pills and no gradients. Variants live in
  `client/src/components/ui/badge.jsx`.
- Dates, times, student IDs and reference codes are plain text, never badges.
- Use the shared `Badge`, `Button`, `Card`, `Input`, `EmptyState`, `Breadcrumb`,
  `DarkModeToggle`, `KeyboardShortcutsPanel` and `BackToTop` primitives rather
  than re-implementing styles per page.

### Media player

`MediaPlayer.jsx` is a self-contained light card (`max-w-[960px] mx-auto`)
so it never overstretches on ultra-wide screens. The video viewport stays dark
for contrast. Native video and YouTube have parity: play/pause (Space/K),
seek ±10s (J/L), mute (M), fullscreen (F), volume, playback rate and keyboard
shortcuts active on hover. YouTube uses the IFrame Player API with imperative
controls exposed via ref.

### Accessibility

- Skip link is the first focusable element.
- `aria-current="page"` on active navigation.
- Toasts mount with `aria-label="Notifications"`; progress percentages use
  `aria-live="polite"`.
- Breadcrumb trail uses `aria-label="Breadcrumb"` and `aria-current="page"`.
- Print styles (`@media print` in `index.css`) hide shell chrome and show
  dashboards/reports full-width with bordered tables.

### Typography and tokens

- Manrope (200–800) across the product; the certificate is the only exception
  and uses its own serif pairing.
- Tokens live in `client/tailwind.config.js` and `client/src/index.css`. Do not
  introduce new hex values outside those files.
- Domain colours (`domain.faas`, `domain.fincore`, `domain.finops`,
  `domain.fininfra`) identify domains only, never success/error states.

### Certificate

The certificate is a separate editorial surface
(`client/src/components/certificate/ProfessionalCertificate.jsx`): A3
landscape, formal serif hierarchy, executive palette, and self-contained
verification metadata. It must stay legible in black and white, and the public
`/verify/:token` view must be checked alongside the in-app dialog.

---

## 8. Frontend Structure

```
client/
├── public/              # logo-dark.png, logo-light.png, logo-white.png, favicon.*, manifest.json, sw.js
└── src/
    ├── App.jsx              # React router with role-gated routes
    ├── main.jsx             # Entry point (+ service worker registration)
    ├── index.css            # Global styles + design tokens + print styles
    ├── context/
    │   └── AuthContext.jsx  # Auth provider, profile loading, inactivity logout, session-expiration warning
    ├── components/
    │   ├── ui/              # shadcn/ui primitives (flat badge, button, card…)
    │   │   ├── empty-state.jsx     # shared empty-state component
    │   │   ├── breadcrumb.jsx      # accessible breadcrumb trail
    │   │   ├── dark-mode-toggle.jsx
    │   │   ├── keyboard-shortcuts-panel.jsx
    │   │   └── back-to-top.jsx
    │   ├── layout/
    │   │   ├── AppLayout.jsx
    │   │   ├── page-container.jsx  # unified full-width content wrapper
    │   │   ├── ProtectedRoute.jsx
    │   │   ├── GlobalSearch.jsx
    │   │   ├── NotificationDropdown.jsx
    │   │   └── Sidebar.jsx
    │   └── certificate/     # ProfessionalCertificate + verification view
    ├── lib/
    │   ├── backend.js       # Canonical import path; re-exports supabase.js
    │   ├── supabase.js      # Supabase transport, auth, signed media, query builder
    │   ├── mediaReferences.js # storage:// reference parsing and normalization
    │   ├── profile.js       # Profile column list and lookup
    │   ├── deadlines.js     # Deadline formatting helpers
    │   ├── csv.js           # RFC 4180 CSV export helper
    │   └── emailService.js  # Transactional email composer
    └── pages/               # Route components
```

### Repository layout (outside `client/`)

```
lms/
├── backend/        # Legacy Laravel reference — not deployed
├── database/       # Sequential SQL schema, policy tests, apply/test scripts
├── docs/           # Design system, ADRs, operations runbook
├── .github/        # CI, Dependabot, PR and issue templates
├── assets/brand/   # Brand source assets
├── README.md       # Product overview and quick start
├── DOCUMENTATION.md
└── docker-compose.yml
```

### Unused page files

These exist but are not imported by `App.jsx`:

- `LabsToReview.jsx`
- `ProjectWorkspace.jsx`
- `SkillsProfile.jsx`
- `SubmissionFeedback.jsx`

`/project-workspace` redirects to `/my-squad`, and `/my-squad` is Student-only.
`/quiz/:assessmentId` is a live student route but no page links to it.

---

## 9. Provisioning Accounts

The demo data lives in `database/01_schema.sql` and the password hashes in
`database/03_demo_passwords.sql`. The shared password and the complete login
list are in [Test Logins](#test-logins).

### Adding an account

1. Submit `/register`; the client calls the `auth-handler` Edge Function, which
   uses the `submit_academy_application` RPC to create the auth user and pending
   profile atomically.
2. An Administrator reviews the application at `/applications`.
3. Approval activates the matching `public.users` row and enrols students in the
   selected cohort/track.

For a manual account, create the identity in Supabase Auth (dashboard or Admin
API), then link the academy profile to it:

```sql
INSERT INTO public.users (auth_user_id, name, email, type, is_active, avatar)
VALUES (
  '<auth-user-uuid>',
  'New User',
  'new@user.com',
  'Student',
  1,
  '/avatars/student.png'
);
```

`public.users.password` is legacy: Supabase Auth owns credentials.

Without a matching `auth_user_id` the profile is unprovisioned, and without
`is_active = 1` login fails with "This account has been deactivated."

---

## 10. Common Issues & Troubleshooting

| Issue | Cause | Fix |
|-------|-------|-----|
| "Supabase is not configured" console warning | Env missing at build time | Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then rebuild |
| Login succeeds, then "not provisioned" | Auth user has no matching `public.users` row, or `type` is NULL | Link `auth_user_id`, set `type` |
| "This account has been deactivated" | `is_active = 0` | Set `is_active = 1` |
| Data request returns `[]` unexpectedly | RLS policy or wrong role | Check the caller's profile `type` and `is_active`, and inspect the policy |
| `select('*')` on `users` fails | `password` is excluded from the column grant | Use `PROFILE_COLUMNS` from `lib/profile.js` |
| Media 400/403 or a blank player | Private bucket, expired/missing signed URL, or upload policy | Check bucket policies and `resolveMediaUrl`; never make buckets public |
| Build fails on embedded selects | Column missing from the joined table | Join `enrolments` for `track`; it is not on `users` |
| Stale UI after a deploy | Old service worker or HTTP cache | Hard reload; bump `CACHE_NAME` in `sw.js`; dev unregisters workers |
| Password-reset email missing | Supabase Auth SMTP not configured | Configure SMTP in the Supabase dashboard and check Auth logs |
| Certificate not issued | Capstone has not passed panel review | Complete panel review; the gate is enforced in the database |
| Database test fails with `permission denied` | Expected for `anon` after update 20 | Treat denial as a pass; verify the grant was intentional |

---

## 11. Deployment Checklist

- [ ] Provision the production Supabase project and apply updates 14–20 in order
- [ ] Deploy the tracked `auth-handler` and `email-service` Edge Functions with their secrets
- [ ] Configure Supabase Auth SMTP, site URL, redirect URLs, and staff MFA
- [ ] Keep media buckets private (`20_private_media_and_learning_scope.sql`)
- [ ] Disable or remove demo accounts; the shared demo password must not work
- [ ] Create at least one real Administrator account with MFA
- [ ] Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel, then build
- [ ] Confirm which `vercel.json` the project uses and that security headers are live
- [ ] Tag the deployed commit and update `CHANGELOG.md`
- [ ] Take a database backup and complete a restore drill
- [ ] Never commit `.env` files, JWTs, service-role keys, or database passwords

Full release, rollback, backup, and launch procedure:
[`docs/OPERATIONS.md`](docs/OPERATIONS.md).

---

## 12. Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for setup, branch and commit
conventions, and the database rules. In short:

1. Branch from `main`.
2. Run `npm run lint`, `npm test`, and `npm run build` in `client/`.
3. For schema changes, run `./database/apply.sh` against a clean database and
   `./database/test.sh`, and add a new sequential file.
4. Open a pull request; CI must be green. Do not add features to `backend/`.

---

## 13. File Reference

| File | Purpose |
|------|---------|
| `database/00_bootstrap.sql` | Roles, auth schema/functions, extensions |
| `database/01_schema.sql` | Full academy schema, data, grants, RLS |
| `database/02_auth_tokens.sql` | Legacy Laravel token and reset tables |
| `database/03_demo_passwords.sql` | Demo bcrypt hashes |
| `docker-compose.yml` | Legacy local PostgreSQL/PostgREST stack (not on the live client path) |
| `database/apply.sh` | Apply the schema to an empty database (used by CI) |
| `database/test.sh` | Run the policy/workflow checks (used by CI) |
| `.github/workflows/ci.yml` | Client lint/test/build, fresh database build, credential scan |
| `docs/OPERATIONS.md` | Release, rollback, backup, monitoring and launch runbook |
| `docs/adr/` | Architecture decision records |
| `backend/README.md` | Legacy backend notice (not deployed) |
| `backend/routes/api.php` | Legacy Laravel API surface (not deployed) |
| `backend/app/Http/Controllers/AuthController.php` | Legacy auth, applications, password reset |
| `backend/app/Http/Controllers/DataProxyController.php` | Legacy PostgREST proxy |
| `backend/app/Http/Controllers/MediaController.php` | Legacy media upload endpoint |
| `backend/php/uploads.ini` | Legacy upload size limits |
| `database/09_media_assets.sql` | `media_assets` plus partner lesson media columns |
| `database/10_partner_enrolment_scope.sql` | Partner enrolment RLS scoped to the caller's own courses |
| `database/11_partner_profile_update.sql` | Partner organisation profile update policy and column guard |
| `backend/app/Support/AuthStore.php` | Legacy service-role sessions |
| `backend/app/Support/Jwt.php` | Legacy PostgREST JWT signing |
| `client/src/lib/backend.js` | Canonical import path; re-exports `supabase.js` |
| `client/src/lib/supabase.js` | Supabase transport, auth, uploads, signed media |
| `client/src/lib/mediaReferences.js` | `storage://` reference parsing/normalization |
| `client/src/components/MediaUpload.jsx` | Inline authoring upload control (image, caption, audio, video) |
| `client/src/context/AuthContext.jsx` | Auth provider, fail-closed guard |
| `client/src/pages/Login.jsx` | Four role-based login portals |
| `client/src/pages/PartnerOrganisation.jsx` | Partner organisation profile editor (name, description, website, logo) |
| `client/src/App.jsx` | Route definitions with role guards |
| `client/src/components/layout/ProtectedRoute.jsx` | Role-based route protection |
| `client/src/components/layout/page-container.jsx` | Unified full-width content wrapper |
| `client/src/components/layout/Sidebar.jsx` | Role-based navigation |
| `client/src/components/ui/badge.jsx` | Flat, background-free badge variants |
| `client/src/components/ui/breadcrumb.jsx` | Accessible breadcrumb trail |
| `client/src/components/ui/dark-mode-toggle.jsx` | Light/dark theme switch |
| `client/src/components/ui/empty-state.jsx` | Shared empty-state component |
| `client/src/components/ui/back-to-top.jsx` | Scroll-to-top button |
| `client/src/components/ui/keyboard-shortcuts-panel.jsx` | `Shift+/` shortcuts disclosure |
| `client/src/components/ui/book.jsx` | Bookshelf-style module cover with open animation |
| `client/src/components/ui/use-responsive.js` | Responsive width hook used by `Book` |
| `client/src/components/certificate/ProfessionalCertificate.jsx` | Print certificate and verification view |
| `client/src/lib/csv.js` | RFC 4180 CSV export helper |
| `client/public/manifest.json` | PWA app metadata, icons, shortcuts |
| `client/public/sw.js` | Service worker: offline shell for public static assets (never caches authenticated API responses) |
| `docs/DESIGN_SYSTEM.md` | Visual language and component rules |
| `README.md` | Product overview and quick start |
| `assets/brand/` | Brand source assets (logos) |
| `backend/scripts/certificate_generator.py` | Certificate PDF generator |

### Known gaps

- Dead page files: `ProjectWorkspace.jsx`, `SkillsProfile.jsx`, and the
  unrouted `LabsToReview.jsx`/`SubmissionFeedback.jsx` flows.
- There is no separate internal-staff role; Instructor and Administrator share
  the "staff" access path.
- Google Meet/Calendar automation is not enabled; meeting links are stored
  manually.
- Several lists are client-limited without pagination (notifications 50,
  audit log 300), and some clickable rows lack keyboard semantics.
- The legacy Laravel controllers for labs, submissions, placements,
  certifications and reports are unrouted and inconsistent with the current
  token auth; do not expose them without a dedicated authorization pass.
- There is no migration ledger. Ordered SQL plus CI is the current process; see
  [ADR 0004](docs/adr/0004-database-change-management.md).
- Test coverage is concentrated in the business-rule unit tests
  (`client/tests/`) and the database policy checks. There are no component or
  browser end-to-end tests yet.
- No error tracking or uptime monitoring is wired into the app; the operations
  runbook lists what to add.
- Several page components exceed 800 lines (`ModuleEditor`, `ProfileSettings`,
  `MediaPlayer`) and should be split before further feature work.
- The project is JavaScript, not TypeScript, and has no coverage threshold.

### Quality-of-life features added

- **Dark mode** — toggle in top bar, persisted to `localStorage`, `dark` class on `<html>`
- **Toast confirmations** — lesson complete, grade record, module/lab save/publish/delete, password change
- **Resume surface** — "Continue where you left off" on StudentDashboard hero card
- **Session-expiration warning** — toast at 2 minutes before 30-minute inactivity logout
- **Bulk grading** — select multiple submissions, bulk grade/remediate in Grading
- **Password strength meter** — real-time weak/fair/strong indicator in ProfileSettings
- **Keyboard shortcuts panel** — `Shift+/` disclosure with global/media/orientation shortcuts
- **Back-to-top button** — appears after 300px scroll on long pages
- **Dirty-form warning** — `beforeunload` in ModuleEditor when unsaved changes exist
- **Mac command key** — `⌘ K` hint on macOS, `Ctrl K` elsewhere
- **Breadcrumbs** — on all deep pages (LessonPlayer, ModuleEditor, Grading, PartnerCourseLearning, Announcements, Certificates, CertificateDetail, CertificateVerify, ProfileSettings, Reports, LiveClasses, MentorClinics, CapstoneSubmission, MySquad)
- **CSV export** — Reports and AuditLog pages
- **Print styles** — dashboards and reports print full-width without shell chrome
- **ARIA live regions** — toasts and progress announced to screen readers
- **PWA** — installable offline app with service worker caching
- **Admin analytics** — completion trend, cohort enrollment, lesson mix charts on AdministratorDashboard

---

## 14. Security Notes

- **Never commit `.env` files, tokens, or passwords.**
- **Never insert a password into a client-readable column.** `users.password` is
  not granted to `anon` or `authenticated`.
- **Never expose `service_role` or the PostgREST JWT secret to the browser.**
- **Use explicit column lists** on `users`, `labs`, and `assessment_questions`;
  `select('*')` is denied by the grants.
- **A table-level grant defeats column-level grants.** Any new table with a
  secret column must `REVOKE ALL` from `anon`/`authenticated` and re-grant the
  safe columns, as `08_column_grants.sql` does.
- **`media_assets` is backend-only.** `09_media_assets.sql` revokes the
  bootstrap default grants from `anon` and `authenticated`. The live client
  uploads directly to private Storage buckets; the `storage://` reference is
  stored on the course/lesson row. Stored filenames are generated
  (`crypto.randomUUID()` plus a sanitised name), never taken verbatim from the
  request, and bucket policies validate role, path and MIME type. The legacy
  Laravel `POST /api/media` endpoint is not part of the live path.
- **Audit rows are trigger-written.** Clients have `SELECT` only (Administrators)
  and cannot forge or erase history.
- **Deactivated accounts are blocked at both layers** — RLS returns no rows and
  `AuthContext` clears the session.
- **Rotate the legacy PostgREST JWT secret** if it is ever shared. The live
  client uses Supabase anon keys and user JWTs, not a shared HS256 secret.
- **CSP and related headers** are emitted by Vercel (the `headers` block in
  `vercel.json` and `client/vercel.json`): `script-src 'self'` (no inline
  scripts or eval), `style-src 'self' 'unsafe-inline'` (Tailwind/Radix inline
  styles), `frame-ancestors 'none'`, HSTS, `nosniff`, and a strict referrer
  policy. Update both configs together.
- **Failed logins** are logged at warning level (email and IP, never the
  password) for security visibility.
- **Token revocation:** changing a password or email via `updateUser` revokes
  every bearer token issued to that account, so a stolen session cannot survive
  a credential change.
- **Session lifetime** is managed by Supabase Auth. The SDK persists the
  session in `localStorage`; the app adds a 30-minute inactivity logout and a
  strict CSP. For a controlled cohort this is an accepted residual risk; for a
  public launch, move to `HttpOnly` cookies and shorten the access-token TTL.

---

## 15. Hosting Approach

The live system has two hosted parts: a static frontend on Vercel and a Supabase
project. The Laravel host described in earlier revisions is retired.

### Frontend — Vercel

The React SPA is built with Vite and served as static files. The canonical
configuration is the repository-root `vercel.json` (`npm --prefix client ci`,
`npm --prefix client run build`, output `client/dist`). `client/vercel.json`
carries the same settings for a Vercel project whose Root Directory is `client`.
Confirm which one the project uses and keep the security-header blocks identical.

`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are compiled into the bundle, so
the frontend must be rebuilt when either changes. They are public values; never
place a service-role key or database password in a `VITE_*` variable.

The security headers live in the `headers` block of both configs: CSP (no inline
scripts or eval), HSTS, `nosniff`, `DENY` framing, strict referrer policy, and a
restrictive permissions policy. `theme-init.js` is a static file so the CSP can
avoid `script-src 'unsafe-inline'`. `sw.js` and `index.html` are served with
`must-revalidate` so a deploy is picked up immediately.

If the Supabase project uses a custom domain or a non-`supabase.co` host, add it
to `connect-src` (and `wss:` for realtime) in **both** configs. Set the Vercel
project's Node version to 22 to match `.nvmrc` and the `engines` field.

### Data, auth, storage, functions — Supabase

- **Auth:** Supabase Auth owns identities. Configure SMTP and staff MFA in the
  Supabase dashboard before launch.
- **Database:** the academy schema, grants, triggers, and RLS policies from
  `database/*.sql`. Apply them in version order; see §3.
- **Storage:** private buckets (`videos`, `audio`, `captions`, `thumbnails`,
  `media`). The client uploads with the user JWT and stores `storage://` refs.
- **Edge Functions:** deploy the tracked `supabase/functions/auth-handler` and
  `supabase/functions/email-service`. Their secrets (`SUPABASE_SERVICE_ROLE_KEY`,
  `RESEND_API_KEY`, `EMAIL_FROM`, `APP_ORIGIN`, `ADMIN_NOTIFY_EMAIL`) belong in
  Supabase function secrets.

### Network topology

```
Browser ──HTTPS──▶ Vercel static SPA
   │
   └──HTTPS + user JWT──▶ Supabase ──▶ PostgREST ──▶ PostgreSQL (RLS)
                                   ├─▶ Storage (private, signed URLs)
                                   └─▶ Edge Functions (service_role, server-side)
```

### Environment variable summary

| Location | Key variables |
|----------|---------------|
| Vercel (build) | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| Supabase Edge Function secrets | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `APP_ORIGIN`, `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_NOTIFY_EMAIL` |
| Local Supabase CLI | `.env` used by `supabase start`; never commit it |
| Legacy Compose only | `PGRST_JWT_SECRET`, `LMS_DB_PORT`, `LMS_REST_PORT` |

Never commit `.env` files, JWTs, or database passwords.

---

## 14b. Pre-launch security decisions

Decided:

- **Identity:** Supabase Auth only. The Laravel token store is legacy and is
  not synchronised or deployed.
- **Media:** private Storage buckets with short-lived signed URLs (update 20).
  Do not make media buckets public again.

Still required before launch:

- **Launch type:** controlled cohort vs public. Public requires HttpOnly
  cookies, shorter token TTL, and the date moves if not done.
- **Real mail delivery and staff MFA** in Supabase Auth.
- **Partner at launch:** Student + Instructor + Administrator first; Partner
  only if Phase 2 verification passes.
- **Demo credentials:** the shared `BlueSpace2026!` password must be changed or
  removed before any external account can log in.
- **GitHub PAT:** the token previously embedded in the Git remote URL must be
  rotated at GitHub, not just removed from the URL.
- **Migrations:** apply updates 14–20 to the hosted Supabase project and deploy
  the tracked `auth-handler` and `email-service` functions before the matching
  client build.
- **CI and headers:** lint/test/build, the fresh-database policy checks, the
  credential scan, and the Vercel security headers are in the repository;
  confirm they are green on the deploy commit.
