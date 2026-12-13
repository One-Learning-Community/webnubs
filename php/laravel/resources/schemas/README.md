# Schemas this package carries

- `form-schema.meta.schema.json`, `x-grout.schema.json`, `x-grout-root.schema.json`: copies of
  `@webnubs/form-schema`'s `schemas/`, the Grout form-schema meta-schema and its presentation
  vocabulary.
- `json-schema-2020-12/`: the JSON Schema 2020-12 meta-schema and its vocabulary meta-schemas, as
  published at `https://json-schema.org/draft/2020-12/`, copied from Ajv 8.20's `dist/refs`.

They are copies because a PHP host cannot read an npm package at run time. `SchemaCopiesTest`
fails when one of them differs from its original in this repository.
