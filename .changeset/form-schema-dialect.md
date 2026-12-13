---
'@webnubs/form-schema': minor
'@webnubs/grout-spec': patch
---

The install gate refuses a `$schema` naming any dialect but JSON Schema 2020-12, at any depth
(FORM-052), where it used to throw. It refuses a `$ref` that, followed through `$ref` alone,
comes back to its own subschema (FORM-048), naming the reference instead of failing on a
stack overflow. `configVersion` is bounded at 2^53 − 1 (FORM-004).
