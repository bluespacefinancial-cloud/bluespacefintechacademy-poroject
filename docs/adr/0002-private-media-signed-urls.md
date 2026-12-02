# 0002. Course media is private and served by signed URLs

- Status: Accepted
- Date: 2026-12-02

## Context

Course videos, audio, thumbnails, and caption tracks were previously stored in
public buckets and referenced by public object URLs. A public URL works for
anyone who has it, cannot be revoked per learner, and defeats attempts to keep
internal curriculum out of search engines and shared links.

## Decision

Media buckets are private. Uploads return a `storage://bucket/path` reference
that is stored on the course or lesson row; the client resolves it to a
short-lived signed URL at display time. Legacy public object URLs are
normalized to the same reference form. Upload and read policies scope access by
role and path ownership.

## Consequences

- Links expire; the client must cache signed URLs slightly below their TTL and
  refresh them (see `resolveMediaUrl` in `client/src/lib/supabase.js`).
- Media cannot be embedded by third parties without a fresh signed URL.
- Bucket policies are part of the security model and must be reviewed with
  schema changes.
- Never make the buckets public again to "fix" a playback issue; fix the signing
  path instead.
