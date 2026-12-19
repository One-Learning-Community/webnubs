---
'@webnubs/player': minor
---

The player keeps the viewer's record of what it observed and reports each placement's result,
inline and in frame mode. `createGroutHostAdapter` takes `hostRecordUrl` and `resultUrl`, and
offers `readHostRecord`, `writeHostRecord` and `recordResult` when they are given. The frame
offers the record across the port when its block says `frame.hostRecord`, and
`measureRecordFraming(ids, {hostRecord})` counts the record as one more entry keyed `host`.
