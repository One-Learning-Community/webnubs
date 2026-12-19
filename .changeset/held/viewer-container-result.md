---
'@webnubs/viewer': minor
---

The page learns each placement's result, and it survives a reload.

- `createViewer({onResult})` reports each top-level entry's score, `ungradable` and aspects,
  for a single widget or a container at any depth. A score is never reported as 0 when it is
  absent.
- Two optional adapter members, `readHostRecord` and `writeHostRecord`, keep the viewer's own
  record of what it observed. At boot the viewer replays it, so a container's running score,
  its open gates and the reported result come back after a reload. With them present, a result
  is reported only once the record holding it is stored.
- `hostBookkeepingBytes` is called with a second argument, `{hostRecord}`.
