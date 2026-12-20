---
'@webnubs/form-schema': minor
---

The install check refuses a required boolean that has no `default` (FORM-060), reported at the
property. A checkbox cannot show that nothing is chosen, so give the field a default, or make it a
two-value `enum` with no default when the author has to decide.
