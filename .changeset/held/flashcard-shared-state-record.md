---
'@webnubs/widget-flashcard': minor
---

The flashcard's saved record is now `{ stateVersion, payload }`, written and read through the
shared helpers in `@webnubs/widget-base/state`: `{ stateVersion: 1, payload: { i: <card index> } }`.
A record saved by an earlier version (`{ v: 1, i }`) is discarded as `uninterpretable` and the
learner starts at the first card. The discard reasons are now `unknown-version`,
`uninterpretable` and `index-out-of-range`.
