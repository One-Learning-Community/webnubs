---
'@webnubs/widget-true-false': minor
'@webnubs/widget-true-false-solid': minor
---

`answer` is now a choice between `"true"` and `"false"` with no default, instead of a boolean with
no default, so an author who has not chosen sees that nothing is chosen. `configVersion` is 2 and
a migration record converts a stored `true` or `false`; an absent answer stays absent.
