---
'@webnubs/form-schema': minor
---

A form schema's root may name the widget: `"x-grout": { "name": "<catalog key>" }` (FORM-042).
The root's `x-grout` holds `name` and nothing else; every nested `x-grout` keeps the field shape,
which refuses `name`. The new shape is published as `./schemas/x-grout-root.schema.json`.
