---
'@webnubs/widget-rating': minor
---

The stored record is now `{ stateVersion: 1, payload: { p } }`, written and read through the
shared helpers in `@webnubs/widget-base/state`. A record saved by an earlier version, the flat
`{ v: 1, p }`, is not read: it is discarded as `uninterpretable` and the question shows as
unanswered. The discard reasons are now `unknown-version`, `uninterpretable` and `unknown-point`.
