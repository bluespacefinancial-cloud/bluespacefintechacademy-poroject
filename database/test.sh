#!/usr/bin/env bash
#
# Run the database policy/workflow checks.
#
# Usage:
#   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres \
#     ./database/test.sh
#
# Each check runs in its own transaction and rolls back its fixtures, so the
# database can be reused. Storage-specific assertions are skipped when the
# Supabase storage schema is absent.
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to a seeded academy database}"

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

for file in $(find "$here/tests" -maxdepth 1 -name '*.sql' -print | sort); do
  echo "test  $(basename "$file")"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$file"
done

echo "Database checks passed."
