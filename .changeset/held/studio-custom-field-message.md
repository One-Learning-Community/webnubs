---
'@webnubs/studio-editor': patch
---

`fieldMessage` answers a custom field holding an object or a list with the studio's own
`studio.error.customValue` ("{label} is not valid.") when the value fails its schema. The
validator's first sentence named a JSON property the author never saw. Other field types, a
custom field holding one plain value, and the required sentence are unchanged.
