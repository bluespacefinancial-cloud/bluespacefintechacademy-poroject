## What changed

<!-- One or two sentences. Link the issue or ticket if there is one. -->

## Why

<!-- The user problem or operational risk this addresses. -->

## How it was verified

- [ ] `npm run lint` (client)
- [ ] `npm test` (client)
- [ ] `npm run build` (client)
- [ ] `./database/apply.sh` + `./database/test.sh` (if schema/policies changed)
- [ ] Manual check of the affected role(s): Student / Instructor / Partner / Administrator
- [ ] Screenshots or a short recording for UI changes

## Risk and rollback

<!-- Data migrations, auth/RLS changes, media, or deploy-order dependencies. How do we undo this? -->

## Checklist

- [ ] No secrets, tokens, or populated `.env` files are included
- [ ] RLS/grants were not weakened; new columns carrying secrets are excluded from client grants
- [ ] `DOCUMENTATION.md` or an ADR is updated if architecture, schema, or deploy steps changed
- [ ] If `database/*.sql` changed, it is a new sequential file (never an edited, already-applied one)
