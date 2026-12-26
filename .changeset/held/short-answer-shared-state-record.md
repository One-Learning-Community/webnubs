---
'@webnubs/widget-short-answer': minor
---

The stored record is now `{ stateVersion, payload }`, written and read through the shared helpers
in `@webnubs/widget-base/state`, with the draft in the payload as `{ a }`. A record saved by an
earlier version (`{ v, a }`) is discarded, and the field starts empty. The discard reasons are now
`unknown-version`, `uninterpretable` and this widget's own `compressed`; `not-a-record` and
`unrecognised-version` are gone. A record adds 23 bytes to every draft: 37 bytes around the answer,
where it was 14.
