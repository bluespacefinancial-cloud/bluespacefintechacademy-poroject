# BlueSPACE Fintech Academy LMS

Learning management system for the BlueSPACE Fintech Academy, training Finsoft
and FinOps Fellows across the AI Fintech Factory domains: **FaaS**,
**FinCore**, **FinOps** and **FinInfra**.

## What it does

The academy runs cohort-based programmes with separate portals for every role:

- **Students** work through modules and lessons, track progress, submit labs
  and assessments, complete a capstone, earn certificates, and browse the
  partner course catalogue.
- **Instructors** review submissions, run live classes and mentor clinics, and
  follow cohort progress.
- **Administrators** manage applications, accounts, cohorts, squads and
  programme content.
- **Partners** manage their organisation's courses and lessons in the partner
  catalogue.

Modules, lessons and progress are organised by cohort, stage and domain on the
student learning page.

## How it works

The React client uses Supabase Auth, PostgREST, Storage and Edge Functions.
Database row-level policies and workflow triggers enforce ownership and review
transitions. The browser uses only the public/anon key; the service-role key
belongs exclusively in server-side function secrets.

The Laravel application in `backend/` is the legacy API and is not called by
the current client. The standalone PostgreSQL/PostgREST Docker Compose setup
supports that legacy architecture; it does not start Supabase Auth or Storage.

## Academy workflow

- Administrators review applications and assign approved students to a cohort
  and track. Instructors and partners receive their respective workspaces.
- Students follow published, track-specific lessons, submit practical work and
  quizzes, and respond to instructor feedback.
- Quiz attempts move from draft to submitted to graded. Submitted answers are
  locked; only staff can record results. Failed attempts may be retried, with
  previous results retained.
- Capstone submissions go to the panel queue. Academy certification requires
  a passed capstone review for the same learner, cohort and track.
- Optional partner courses remain separate from the academy learning path.

The student overview derives its next action from these records. Lesson
completion is shown separately from assessment and certification decisions.

## Local development

```bash
nvm use                 # Node 22 (see .nvmrc)
cd client
npm ci
cp .env.example .env
# Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for your development project.
npm run dev
```

The Supabase project must have the academy schema and policies installed.
For a fresh database, `database/apply.sh` applies every file in version order;
for an existing development database, apply only the new files in `database/`
without resetting data. Updates 14 and 15 add quiz review protections and the
capstone certification gate; updates 16–19 harden shared academy access, uploads,
partner review locks and internal visibility. Update 20 re-asserts lesson
visibility, removes anonymous learning-table grants and makes media buckets
private. Apply them to the hosted project before deploying the matching client,
and deploy the tracked `supabase/functions/auth-handler` and `email-service`
sources with them.

`13_demo_data_consolidation.sql` targets an older seed (cohort 33 and user IDs
117–130) and must not be applied to a fresh database built from `01_schema.sql`;
the checked-in seed is already consolidated. `apply.sh` skips it automatically.

Validation:

```bash
cd client
npm run lint && npm test && npm run build

cd ..
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres ./database/apply.sh
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres ./database/test.sh
```

CI runs the same checks on every pull request, plus a credential scan. The
database tests run in rolled-back transactions against a seeded development
database; they are not production health checks.

## Documentation

- [`DOCUMENTATION.md`](DOCUMENTATION.md) — local setup, architecture, database,
  security model, provisioning, test logins and deployment.
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — setup, branch/commit rules, database and
  security requirements.
- [`SECURITY.md`](SECURITY.md) — private vulnerability reporting and secret
  handling.
- [`docs/OPERATIONS.md`](docs/OPERATIONS.md) — release, rollback, backups,
  monitoring and launch checklist.
- [`docs/adr/`](docs/adr/README.md) — architecture decisions.
- [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) — visual language, layout
  rules and component conventions.
- [`CHANGELOG.md`](CHANGELOG.md) — releases and notable changes.

Never commit real credentials. See the security notes in `DOCUMENTATION.md` and
[`SECURITY.md`](SECURITY.md) before deploying.

## License

Private — BlueSPACE Internal.

## Shared academy and partner access

The platform operates as one BlueSPACE academy. Partner companies supply
courses; they do not have separate company learning academies or company
administrator roles. Each supplier's course studio and learner enrolment
visibility are scoped to that supplier. Suppliers edit drafts and requested
revisions; submitted or published content requires academy review.

Updates 16–20 add atomic application persistence, fail-closed privileged RPCs,
scoped author uploads, partner review locks, internal learning visibility and
private media. Deploy these database updates with the updated `auth-handler`
and `email-service` functions. Apply updates in numeric order; Storage steps
are skipped on the standalone Laravel database when Storage is absent.

Supabase Auth is the single identity authority for the academy. The Laravel
API in `backend/` is retained as a legacy reference only and is not deployed
or called by the browser; its password/token store is deliberately not
synchronised with Supabase Auth. Configure real mail delivery and staff MFA in
Supabase before launch.

Course media buckets are private. Uploads return a `storage://bucket/path`
reference that is stored on course and lesson rows, and the client resolves
it to a short-lived signed URL at display time. Legacy public object URLs are
resolved the same way. Upload ownership policies do not make public buckets
private, so do not revert update 20.

Backend auth tests use temporary PostgreSQL tables and roll back their fixtures.
Run them with a development PostgreSQL connection (`DB_CONNECTION=pgsql`) via
`backend/bin/artisan test --compact`. Default SQLite runs skip the
PostgreSQL-specific auth cases; they must be run against PostgreSQL for validation.
