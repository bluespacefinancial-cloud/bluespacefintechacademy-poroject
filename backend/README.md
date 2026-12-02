# Legacy Laravel backend

> **Not deployed. Not called by the browser.**
>
> The live application is the React client in `../client/`, which talks directly
> to Supabase Auth, PostgREST, Storage, and Edge Functions. This Laravel app is
> retained as historical reference for the earlier auth/proxy architecture and
> for a small set of support classes. Its token store is deliberately not
> synchronised with Supabase Auth.

Do not add features here. Do not deploy it. Do not expect its migrations to
describe the production schema — the authoritative schema is in `../database/`.

If a piece of logic here is still needed (for example the certificate generator
script), move it to a supported location instead of reviving the API.

The legacy tests can be run for reference against PostgreSQL with:

```bash
DB_CONNECTION=pgsql ./bin/artisan test --compact
```

See [`../DOCUMENTATION.md`](../DOCUMENTATION.md) §5 for the historical API
surface, and [`../docs/adr/0001-supabase-as-the-backend.md`](../docs/adr/0001-supabase-as-the-backend.md)
for why the tier was retired.
