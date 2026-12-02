# Security Policy

## Reporting a vulnerability

Report security issues privately through
[GitHub Security Advisories](https://github.com/bluespacefinancial-cloud/bluespacefintechacademy-poroject/security/advisories/new)
or directly to the repository maintainers. Do not open a public issue, and do
not include learner personal data or production credentials in a report.

Include the affected role/portal, reproduction steps, impact, and any proof of
concept. We will acknowledge the report and coordinate a fix and disclosure
timeline.

## Scope

In scope: authentication and session handling, row-level security and grants,
privileged RPCs, Edge Functions, media access, certificate verification,
application/admissions data, and anything that exposes personal data or allows
role escalation.

## Handling secrets

- The browser only ever receives `VITE_SUPABASE_URL` and the anon/publishable
  key. Never place a `service_role` key or a database password in a `VITE_*`
  variable or in the repository.
- If a credential is exposed — committed, pasted, screenshotted, or embedded in
  a remote URL — **rotate it first**, then remove it. Removing it without
  rotating leaves it valid.
- Local demo accounts and the shared demo password in `database/03_demo_passwords.sql`
  must be disabled before any external user can sign in. See the deployment
  checklist in [DOCUMENTATION.md](DOCUMENTATION.md).

## Residual risks to track

- Sessions are persisted in browser `localStorage` by Supabase Auth. This is
  mitigated by a strict Content-Security-Policy and inactivity logout; a public
  launch should move to `HttpOnly` cookies and a shorter access-token TTL.
- Staff MFA and real transactional mail delivery must be configured in Supabase
  Auth before launch.
