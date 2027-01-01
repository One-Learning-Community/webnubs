---
'@webnubs/studio-editor': minor
---

`fieldMessage` answers with one plain sentence that does not name the field, and `explainConfig` does the same for a whole widget's settings. `FormRoot` takes `listErrors`, shown under the headings of the lists they are about. `firstMessage` and the old `studio.error.*` templates are gone. Spoken errors start with the field's label, through the new `studio.error.announce`. A custom field holding an object or a list still gets one sentence of its own, "This is not valid."
