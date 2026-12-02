# Contributing

The active application is the React client in `client/` talking directly to
Supabase (Auth, PostgREST, Storage, Edge Functions). The Laravel app in
`backend/` is legacy reference only — do not add features to it or deploy it.

## Setup

```bash
cd lms
nvm use                 # Node 22 (see .nvmrc)
cd client
npm ci
cp .env.example .env    # set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev
```

For a local database, see the "Local Supabase development" section of
[DOCUMENTATION.md](DOCUMENTATION.md). To build and check a database from
scratch:

```bash
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres \
  ./database/apply.sh
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres \
  ./database/test.sh
```

## Before opening a pull request

Run all of these, and paste the result into the PR template:

```bash
cd client
npm run lint
npm test
npm run build
```

CI runs the same checks plus a fresh database build, the policy tests in
`database/tests/`, and a credential scan. A red CI run is not mergeable.

## Branches and commits

- Branch from `main`. Use a short prefix: `feat/`, `fix/`, `chore/`, `docs/`.
- Write imperative, conventional commit subjects: `fix(auth): clear stale
  session on inactive profile`.
- Keep commits focused. Do not mix formatting-only churn with behaviour changes.
- Tag the commit that is deployed to production so it can be rolled back.

## Database changes

- Add a **new** sequentially numbered file in `database/`; never edit a file
  that has already been applied to a shared environment.
- Never run `13_demo_data_consolidation.sql` on a fresh database.
- Every new table gets `ENABLE ROW LEVEL SECURITY` and explicit grants. Secret
  columns (`password`, `solution_code`, `correct_answer`) must stay outside
  client `SELECT` grants — see `database/08_column_grants.sql`.
- Add a rollback-style assertion to `database/tests/` for any new policy,
  trigger, or privileged RPC. Tests must run inside `BEGIN … ROLLBACK`.
- Run `./database/apply.sh` against a clean database and `./database/test.sh`
  before requesting review.

## Security rules

- Never commit `.env` files, tokens, keys, or populated credentials. CI scans
  for common token formats and tracks a tracked-env check.
- The browser may only hold the Supabase anon/publishable key. Service-role keys
  belong in Edge Function secrets.
- Keep course media buckets private. Store `storage://bucket/path` references
  and resolve them to short-lived signed URLs at display time.
- Treat RLS as the authority. Do not move authorization decisions into the
  client because a page "already hides" a control.

## Documentation

Update [DOCUMENTATION.md](DOCUMENTATION.md) when you change architecture,
schema, deploy steps, or environment variables. Record decisions with lasting
consequences as an ADR in [`docs/adr/`](docs/adr/README.md).
