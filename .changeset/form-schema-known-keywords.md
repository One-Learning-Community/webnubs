---
'@webnubs/form-schema': minor
---

The install gate refuses a key that is neither a JSON Schema 2020-12 keyword nor `x-grout` or
`configVersion`, and names it where it sits (`/properties/weight/mininum`, not the document
root). Its keyword walk now looks only where a subschema can sit, so a field named `pattern`
and a `$dynamicRef` key inside a `default` value are no longer refused. The pre-2020-12
`definitions` and `dependencies` blocks are refused outright rather than recursed into.
A `$ref` must point, by a JSON Pointer in the same document, at the root or a subschema;
`$anchor` is refused, since a reference may not name one.
