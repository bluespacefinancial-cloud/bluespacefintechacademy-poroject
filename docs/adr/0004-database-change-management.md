# 0004. Ordered SQL now, migration ledger as the target

- Status: Accepted (transitional)
- Date: 2026-12-02

## Context

The schema is a set of numbered SQL files applied by hand in filename order.
This is reproducible on an empty database, but it has no record of what has been
applied to a shared environment, no checksums, and known footguns: two files
share the `11_` prefix, and `13_demo_data_consolidation.sql` must never run on a
fresh database.

## Decision

Short term, keep the ordered SQL files, but make the process executable and
verified:

- `database/apply.sh` applies every file in version order and skips the legacy
  consolidation file.
- `database/test.sh` runs the policy/workflow checks.
- CI builds a fresh PostgreSQL 17 database and runs both on every pull request.
- Applied files are immutable; changes are new sequential files.

The target state is a migration tool with a `schema_migrations` ledger (Supabase
CLI migrations, or Flyway/sqitch) that records version, checksum, and applied
timestamp per environment. Cut over by baselining the current schema as the
first migration, then adding ledger-tracked migrations.

## Consequences

- CI catches a broken bootstrap or a failing policy before merge.
- Shared environments still rely on an operator applying the correct files until
  the ledger lands.
- Do not renumber existing files; the duplicate `11_` ordering is part of the
  applied history.
