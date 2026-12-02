# Architecture Decision Records

Short records of decisions with lasting consequences. Each ADR states the
context, the decision, and the trade-offs we accepted. Add a new numbered file
when a decision changes; do not rewrite history.

| ADR | Decision | Status |
|-----|----------|--------|
| [0001](0001-supabase-as-the-backend.md) | Supabase is the backend; Laravel is legacy | Accepted |
| [0002](0002-private-media-signed-urls.md) | Course media is private and served by signed URLs | Accepted |
| [0003](0003-certification-review-gate.md) | Certification requires a passed capstone review | Accepted |
| [0004](0004-database-change-management.md) | Ordered SQL now, migration ledger as the target | Accepted (transitional) |

Template:

```markdown
# NNNN. Title

- Status: Proposed | Accepted | Superseded by NNNN
- Date: YYYY-MM-DD

## Context
## Decision
## Consequences
```
