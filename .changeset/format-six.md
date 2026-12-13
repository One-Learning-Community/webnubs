---
'@webnubs/form-schema': minor
'@webnubs/content-validate': minor
'@webnubs/grout-spec': patch
---

`format` is narrowed to six names, each defined by its standard (§8.1, FORM-049): `date`,
`time`, `date-time`, `email`, `uri` and `uuid`. The install gate refuses the other eleven,
`regex` included. The render-time validator checks the six with the protocol's own patterns
(`formats.js`, exported as `FORMAT_PATTERNS` and `FORMAT_CHECKS`) in place of
`@cfworker/json-schema`'s, which accepted a time with no offset, a space between date and
time, and a `urn:uuid:` prefix. `email` takes an ordinary address only: no quoted local part
and no address literal. New shared cases: `spec/cases/settings/format.json`.
