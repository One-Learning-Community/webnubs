---
'@webnubs/editor': patch
---

A list with no matching item no longer passes `check()` when a widget's rule has `maxContains` and no `minContains`. The Laravel package already refused it on save.
