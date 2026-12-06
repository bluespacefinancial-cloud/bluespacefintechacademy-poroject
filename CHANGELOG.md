# Changelog

All notable changes to the BlueSPACE Fintech Academy LMS. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

Record the commit or tag deployed to production. Dates are ISO-8601.

## [Unreleased]

### Added

- GitHub Actions CI: client lint/test/build, a fresh PostgreSQL build with the
  database policy checks, and a credential scan.
- `database/apply.sh` and `database/test.sh` for reproducible local and CI runs.
- Security headers (CSP, HSTS, nosniff, referrer and permissions policy) on the
  Vercel deployment, with the pre-paint theme script moved to an external file.
- ADRs for Supabase-direct architecture, private media, the certification gate,
  and database change management.
- `CONTRIBUTING.md`, `SECURITY.md`, operations runbook, PR and issue templates,
  Dependabot, and a pinned Node version.

### Fixed

- Lesson playback now reports missing, unsupported, and network media failures
  accurately instead of treating every failure as a connection problem. Local
  demo references that were never shipped are repaired by
  `database/21_repair_missing_lesson_media.sql`, and a database constraint now
  rejects app-local media paths at write time.
- Repeated demo imports no longer leave duplicate practicals, submissions, or
  dashboard cards. `database/22_deduplicate_academy_records.sql` removes exact
  duplicates and enforces one practical per lesson.
- Signed-out deep links now return to the requested page after sign-in instead
  of always landing on the dashboard.
- `database/tests/company_access.sql` now skips the Storage upload assertions
  when `storage.objects` does not exist, instead of failing on a standalone
  PostgreSQL instance.
- `database/tests/internal_visibility.sql` treats an outright `permission
  denied` for `anon` as a pass, matching the grants introduced by update 20.
- Upgraded `react-router-dom` 6.x to 7.18.7 to address multiple high-severity
  advisories (open redirect, ReDoS, SSR hydration). The app uses only the
  declarative API, which is unchanged in v7; `npm audit --omit=dev` now reports
  zero vulnerabilities.
- Removed duplicate access-token mirroring in `client/src/lib/supabase.js`; the
  Supabase SDK already owns session persistence, so the extra `localStorage`
  copies were an unnecessary XSS target.

### Changed

- All academy roles now sign in through `/login`. The former role-specific
  sign-in URLs redirect to it, and the account's role determines the landing
  dashboard.
- `DOCUMENTATION.md` architecture, hosting, and deployment sections now describe
  the live Supabase client rather than the retired Laravel/PostgREST tier.
- CI also enforces `npm run format:check`.

## [1.0.0] - 2026-11-30

### Added

- Role-based portals for Students, Instructors, Partners, and Administrators.
- Cohort, track, squad, curriculum, lab, quiz, capstone, and certificate
  workflows with row-level security.
- Partner course studio with academy review and publication locks.
- Private course media with signed-URL playback and upload ownership policies.
- Admissions application review with atomic profile/application creation.
- Audit trail, announcements, notifications, live classes, mentor clinics, and
  reports.
- Progressive web app shell with offline navigation and dark mode.
