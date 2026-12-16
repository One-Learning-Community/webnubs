---
'@webnubs/studio-editor': minor
---

`FormRoot` exposes `check()` and `announce(text)` through a template ref. An embedder that saves
on its own, with `publish: null` and so no Publish bar, can run the publish gates (fields that
need a value, invalid values, the widget's own check), see the same refusal on screen, and get
the verdict back. `announce` speaks through the form's one live region.
