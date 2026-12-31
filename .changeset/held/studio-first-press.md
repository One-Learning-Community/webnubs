---
'@webnubs/studio-editor': patch
---

Pressing a button straight after leaving a field no longer misses. Leaving an empty required field shows an error, which moved everything below it between the press and the release, so the first press of Save could do nothing. The error now appears once the press is over.
