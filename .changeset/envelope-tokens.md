---
'@webnubs/protocol-types': minor
'@webnubs/demo-host': minor
---

A widget entry in the content envelope may carry `tokens`, the author's theme values (ENVELOPE-036). demo-host's `installWidget` records the element manifest's digest and the tokens it declares (`tokensFromManifest`), so a viewer reads declarations from the install record.
