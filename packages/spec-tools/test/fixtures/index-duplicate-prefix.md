# Fixture specification index — one prefix owned by two documents

The real index states that no prefix is used by more than one document. This
fixture violates it. Left unchecked, `FIXTURE-001` would be ambiguous about which
document it is written in, which is the one thing an identifier is supposed to
settle.

## Document index

| #   | Document                 | Requirement ID prefixes | Covers                                 |
| --- | ------------------------ | ----------------------- | -------------------------------------- |
| 00  | [`valid.md`](./valid.md) | `FIXTURE`, `SAMPLE`     | Both prefixes                          |
| 01  | `second.md`              | `FIXTURE`               | The same prefix, claimed a second time |
