---
'@webnubs/editor': patch
---

The editor's form fills its container instead of stopping at 720px. A host that wants a narrower
form sets `--wn-form-max-inline-size` on `.wn-studio`, for example `720px`. The preview still moves
beside the form once the editor is 1152px wide.
