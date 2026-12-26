---
'@webnubs/widget-audio': minor
---

The stored record is now `{ stateVersion, payload }`, written and read through the shared helpers
in `@webnubs/widget-base/state`. The payload carries the same keys as before (`p`, and `c`, `t`,
`l` when there is something to say); a payload with any other key is refused. A record saved by
an earlier version is discarded, and that learner starts the recording fresh.
