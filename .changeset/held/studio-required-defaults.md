---
'@webnubs/studio-editor': minor
---

`fillDefaults(value, formSchema, pointer?)` writes in the defaults of required, absent fields (FORM-068). `FormRoot` does this for a new list item and for a group given its first value. An embedder calls it on the settings it hands to `FormRoot`.
