# Operations runbook

How the academy is deployed, changed, backed up, and recovered. Keep this file
current when the deploy path changes.

## Environments

| Environment | Frontend | Data / auth | Purpose |
|-------------|----------|-------------|---------|
| Local | Vite `localhost:3000` | Local Supabase (`supabase start`) or managed dev project | Development |
| Preview | Vercel preview deployment | Shared staging Supabase project | Review before merge |
| Production | Vercel production | Production Supabase project | Live academy |

Rule of thumb: preview and production must never point at the same Supabase
project. Check `VITE_SUPABASE_URL` on the Vercel project before promoting.

## Source of truth

- Application repository: the `lms/` Git repository.
- Frontend deploy: Vercel, built from `lms/`, with the project Node version set
  to 22 (matches `.nvmrc` and `engines`).
- There are two Vercel configs: `vercel.json` (built from the repository root,
  installs and builds `client/`) and `client/vercel.json` (for a Vercel project
  whose Root Directory is `client`). **Confirm which one the project uses** and
  keep both security-header blocks identical. Do not let them drift.
- Tag every production deploy, for example `v1.0.1`, and note the deploy in
  `CHANGELOG.md`.

## Release procedure

1. Merge to `main` only with green CI.
2. For schema changes, apply the new files to **staging first** and run
   `./database/test.sh`.
3. Take a database backup before applying the same files to production.
4. Deploy the frontend. If the change depends on a new Edge Function or bucket
   policy, deploy those first; the client must tolerate the old backend during
   the rollout window.
5. Smoke test on production: sign in as Student, Instructor, Partner, and
   Administrator; open a lesson and play media; submit a lab; open the
   application review queue; verify a certificate.
6. Tag the deploy and update `CHANGELOG.md`.

## Rollback

- **Frontend:** promote the previous Vercel deployment. This is instant and does
  not require a rebuild.
- **Edge Functions:** redeploy the previous function version from the tagged
  commit.
- **Database:** forward-fix with a new SQL file is preferred. Restore from the
  pre-deploy backup only when data is corrupted; restoring rolls back every
  write since the backup.

## Backups and recovery

- Enable Supabase point-in-time recovery (or a daily backup schedule) on the
  production project and record the retention window here.
- Do a restore drill before launch and after any plan change: restore into a
  scratch project, apply `database/test.sh`, and confirm a known learner and
  certificate row exist.
- Media buckets must be included in the backup policy; database backups alone do
  not contain objects.

## Monitoring

- Add uptime checks for the marketing page, the login route, and a Supabase
  health endpoint.
- Add client error tracking (for example Sentry) and alert on new error groups.
- Watch Supabase Auth logs for failed-login spikes and Edge Function logs for
  5xx responses.
- Review the in-app audit log (`/audit-log`) after staff role changes.

## Secret rotation

Rotate immediately if a credential is exposed:

1. Rotate the credential at the provider first (GitHub token, Supabase service
   role key, database password, mail provider key).
2. Update Edge Function secrets and the Vercel/host environment.
3. Remove the value from the repository or remote URL.
4. Confirm the old value no longer works.

Git remotes must never embed credentials. Use SSH or a credential helper.

## Launch checklist

- [ ] Demo accounts disabled or removed; shared `BlueSpace2026!` no longer valid
- [ ] At least one real Administrator account, with MFA enabled
- [ ] Real transactional mail configured and tested (invite, reset, application)
- [ ] Production backups enabled and a restore drill completed
- [ ] Uptime and error monitoring live
- [ ] Security headers verified on the production domain
- [ ] Privacy notice and data-retention policy published
- [ ] Preview environment isolated from production data
- [ ] Deployed commit tagged; rollback path tested
