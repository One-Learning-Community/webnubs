---
'@webnubs/widget-mcq': minor
---

The stored record is now `{ stateVersion, payload }`, written and read through the shared helpers in
`@webnubs/widget-base/state`, with the same short payload keys as before (`s`, `a`, `d`, `h`). A
record saved by an earlier version, the flat `{ v: 1, … }` shape, is discarded as `uninterpretable`
and the learner starts clean. A record of another version is now reported as `unknown-version`.
