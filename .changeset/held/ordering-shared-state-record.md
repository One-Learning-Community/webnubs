---
'@webnubs/widget-ordering': minor
---

The stored record is now `{ stateVersion: 1, payload: { o: [item ids] } }`, written and read
through the shared helpers in `@webnubs/widget-base/state`, in place of the widget's own flat
`{ v: 1, o: [item ids] }`. A record saved by an earlier version is discarded as `uninterpretable`
and the learner sees the starting order. The discard reasons are now `unknown-version` and
`uninterpretable` (the shared helper's, replacing `unrecognised-version` and `not-a-record`) plus
the widget's own `duplicate-item`, `unknown-item` and `missing-item`, unchanged.
