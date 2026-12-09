# Fixture specification index — fully populated

This document mirrors the shape of `spec/README.md` closely enough that a change
which breaks the real index breaks this fixture too.

Prose before the table deliberately mentions `NOTAPREFIX` inside a code span. A
parser that scanned the whole document for backticked uppercase tokens would
declare it a required section, and the gate would then demand requirements for a
section nobody ever intended to write.

## Document index

| #   | Document                 | Requirement ID prefixes | Covers                                  |
| --- | ------------------------ | ----------------------- | --------------------------------------- |
| 00  | [`valid.md`](./valid.md) | `FIXTURE`, `SAMPLE`     | Both prefixes the valid fixture carries |

### A note on the `ALSONOT` prefix

This section exists for the same reason the real index has one about the `DIST`
prefix: to prove that a backticked uppercase token in explanatory prose after the
table is not read as a declaration.

## An example index, written inside a fence

The block below is a well-formed index table with both header cells. It is inside
a code fence, so it is a single `code` node in the tree and the region locator
cannot see it. If it were ever read, `FENCED` would appear as a declared section
and the failure would be unmistakable.

```markdown
| #   | Document    | Requirement ID prefixes | Covers                            |
| --- | ----------- | ----------------------- | --------------------------------- |
| 00  | `fenced.md` | `FENCED`                | A table that must never be parsed |
```
