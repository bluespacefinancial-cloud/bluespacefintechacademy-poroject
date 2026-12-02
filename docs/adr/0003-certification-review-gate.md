# 0003. Certification requires a passed capstone review

- Status: Accepted
- Date: 2026-12-02

## Context

Lesson completion and quiz scores are signals, not evidence that a Fellow can
do the work. Certifying on completion alone would let a learner who never
submitted a capstone receive an academy credential.

## Decision

Academy certification requires a passed capstone review for the same learner,
cohort, and track. The rule is enforced in the database
(`database/15_certification_review_gate.sql`), not only in the UI. Lesson
completion is displayed separately from assessment and certification state.

## Consequences

- The student "next action" logic must never claim certification from lesson
  completion alone; this is covered by `client/tests/academyFlow.test.js`.
- Panel review is a required operational step before certificates are issued.
- Changing the gate is a schema change and needs its own policy test in
  `database/tests/certification_gate.sql`.
