---
'@webnubs/editor': patch
---

A custom field whose value is an object or a list now shows "<label> is not valid." when the
value fails its schema, in place of the validator's sentence about a JSON property the author
never saw.
