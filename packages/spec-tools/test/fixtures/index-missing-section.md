# Fixture specification index — a section declared but never written

Identical to `index-complete.md` apart from one extra row. `UNWRITTEN` is
declared in the index and owned by a document that carries no requirements,
which is the exact hole the section-coverage gate exists to find: every other
gate reports this state as green.

## Document index

| #   | Document                 | Requirement ID prefixes | Covers                                       |
| --- | ------------------------ | ----------------------- | -------------------------------------------- |
| 00  | [`valid.md`](./valid.md) | `FIXTURE`, `SAMPLE`     | Both prefixes the valid fixture carries      |
| 01  | `unwritten.md`           | `UNWRITTEN`             | A section that was planned and never written |
