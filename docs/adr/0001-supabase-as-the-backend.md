# 0001. Supabase is the backend; Laravel is legacy

- Status: Accepted
- Date: 2026-12-02

## Context

The platform originally used a Laravel API that authenticated users and proxied
requests to PostgREST with a short-lived signed JWT. That design added a
deployment tier, a second identity store, and an opaque token lifecycle, while
PostgreSQL row-level security already made the per-row authorization decisions.

The client needed Auth, a REST data API, object storage, and a small amount of
server-side email logic. Supabase provides all four as managed services.

## Decision

The React client talks directly to Supabase Auth, PostgREST, Storage, and Edge
Functions using only the anon/publishable key. Supabase Auth is the single
identity authority. The Laravel app in `backend/` is retained as read-only
reference and is never deployed or called by the browser.

## Consequences

- One fewer deploy tier and one fewer identity store to keep in sync.
- RLS, grants, and triggers are the complete server-side authorization surface;
  reviews must treat schema changes as security changes.
- Browser sessions are held by supabase-js in `localStorage`, so a strict CSP and
  an inactivity timeout are required mitigations.
- The service-role key exists only in Edge Function secrets.
- Legacy Laravel routes and tests must not be mistaken for live behaviour. See
  `backend/README.md`.
