---
'@webnubs/content-validate': minor
'@webnubs/grout-spec': patch
---

The `url`, `asset-ref`, `markdown` and `markdown-inline` checks now follow a same-document
`$ref`, so a field defined once under `$defs` and used by reference is checked like any other
(FORM-050). They still don't look inside `allOf`, `anyOf`, `oneOf` or the other applicators,
where the form draws no field. A recursive group is checked at every level of the value. New
shared cases: `spec/cases/settings/references.json`.
