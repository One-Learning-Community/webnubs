---
'@webnubs/form-schema': minor
'@webnubs/grout-spec': patch
---

The install gate names where a form schema fails to be valid JSON Schema 2020-12
(`/properties/a/type`, not the document root), and refuses by name the keywords that do
nothing where they sit or that no value can satisfy (FORM-051): `if` with neither `then` nor
`else`, `then`/`else` without `if`, `minContains`/`maxContains` without `contains`,
`minContains: 0` with no `maxContains`, `minContains` above `maxContains`, and an empty `enum`.
Ajv's strict compile still runs, as a backstop, on a document every named check accepted. New
shared cases: `spec/cases/form-schema/validity.json`.
