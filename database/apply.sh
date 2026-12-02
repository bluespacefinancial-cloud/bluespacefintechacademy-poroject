#!/usr/bin/env bash
#
# Apply the academy schema to an empty PostgreSQL/Supabase database.
#
# Usage:
#   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres \
#     ./database/apply.sh
#
# Files run in version order. 13_demo_data_consolidation.sql is legacy: it
# targets an older seed and must never run against a database built from
# 01_schema.sql. On a managed Supabase project, review 00_bootstrap.sql first
# (it creates the anon/authenticated/service_role roles and local passwords).
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to the target PostgreSQL connection string}"

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

for file in $(find "$here" -maxdepth 1 -name '*.sql' -print | sort); do
  name="$(basename "$file")"
  if [[ "$name" == "13_demo_data_consolidation.sql" ]]; then
    echo "skip  $name (legacy seed consolidation)"
    continue
  fi
  echo "apply $name"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$file"
done

echo "Schema applied."
