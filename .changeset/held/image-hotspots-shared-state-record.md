---
'@webnubs/widget-image-hotspots': minor
---

The saved record is now `{ stateVersion, payload }`, written and read through the shared helpers
in `@webnubs/widget-base/state`: `{ "stateVersion": 1, "payload": { "o": [0, 2] } }`, with
`"c": 1` in the payload once completion has been reported. A record saved by an earlier version
(`{ "v": 1, "o": [...] }`) is discarded and the learner starts with no regions marked as opened.
