# Fixture specification index — a prefix owned by the wrong document

`SAMPLE` is declared here as belonging to `elsewhere.md`, but its requirements
are written in `valid.md`. Both the index and the prose are internally
consistent; only the relationship between them is wrong, so nothing else in the
toolchain notices. The index points a reader at a document that does not contain
the requirement they went looking for.

## Document index

| #   | Document                 | Requirement ID prefixes | Covers                                          |
| --- | ------------------------ | ----------------------- | ----------------------------------------------- |
| 00  | [`valid.md`](./valid.md) | `FIXTURE`               | Correctly attributed                            |
| 01  | `elsewhere.md`           | `SAMPLE`                | Attributed to a document that does not carry it |
