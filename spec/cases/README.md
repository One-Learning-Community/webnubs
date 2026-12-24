# Validation cases

Plain JSON test cases for the four checks a Grout host runs on authored and distributed material. Run them
against your implementation, in any language, and you can show that it reaches the verdicts
this specification requires — and the same verdicts as any other implementation that passes
them. That is how "the same verdict at author time and at render time" (FORM-026) becomes
something you can test rather than something you assert.

The cases are part of the specification and are versioned with it. Every test names the
requirements it exercises; the expected verdicts were set from the requirement text, not from
running any implementation.

## The four checks

| Folder          | What the check decides                                                                                                                                                                                                                                                                                                                                                                                                        | Its input                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `settings/`     | Whether a widget's settings value satisfies the widget's form subschema: the JSON Schema 2020-12 keywords, plus the protocol's own field checks (`url`, `asset-ref`, `markdown`, `markdown-inline`).                                                                                                                                                                                                                          | a form subschema, a value, and optionally the content document's `metadata` block |
| `envelope/`     | Whether a content document's container structure holds together: identifiers unique, every slot naming exactly one other entry, no widget claimed twice, no cycle of claims, every gate naming its own container's slots, each governed once, and each container's config naming the same slots as its entry, in the same order. Shape is not checked here; every case document is valid against the content-envelope schema. | a whole content document                                                          |
| `form-schema/`  | Whether a host may install a widget's `form-schema.json`: a valid 2020-12 document using only the keywords, `format` values and presentation vocabulary this specification permits.                                                                                                                                                                                                                                           | a whole form-schema document                                                      |
| `distribution/` | Whether a host may read a widget distribution's `grout.json` descriptor, or a listed install manifest: the members, paths, name, title, language tags, externals and integrity values that §8.7 of the module-topology chapter permits.                                                                                                                                                                                       | a whole descriptor, or a whole listed manifest                                    |

## The file format

Every file is a JSON array of **groups**, in the manner of the official JSON Schema test
suite. A group has a `description`, whatever input its tests share, and `tests`. Every test
has a `description`, `requirement` (one or more requirement identifiers), its own input,
`valid`, and — when `valid` is `false` — the errors it expects. `cases.schema.json` is the
format, and every file validates against it; the folder a file sits in says which of its four
group shapes applies.

### settings

```json
[
  {
    "description": "a url field accepts only an allowed scheme",
    "schema": { "type": "string", "x-grout": { "field": "url", "label": "w.site" } },
    "tests": [
      {
        "description": "an https url",
        "requirement": ["FORM-022"],
        "value": "https://example.org/a",
        "valid": true
      },
      {
        "description": "an http url",
        "requirement": ["FORM-022"],
        "value": "http://example.org/a",
        "valid": false,
        "errors": [{ "pointer": "", "check": "url" }]
      }
    ]
  }
]
```

A group gives `schema` and, where asset references need it, `metadata`. A test gives `value`.
An error is `{ "pointer": "<JSON Pointer into the value>" }`, plus `"check": "<name>"` when one
of the protocol's own field checks reported it. A location with a plain JSON Schema error is
listed without `check`; a location where a protocol check fired is listed once per check.

### envelope

```json
{
  "description": "a slot naming a widget no entry carries",
  "requirement": ["ENVELOPE-031"],
  "envelope": { "schemaVersion": 1, "contentInstanceId": "instance-1", "widgets": ["…"] },
  "valid": false,
  "faults": [{ "pointer": "/widgets/0/slots/0/childWidgetId", "code": "dangling-slot" }]
}
```

A test gives `envelope`. A fault is a pointer into the document and one of the codes this
specification names, at the location it assigns them: the structural contradictions of
ENVELOPE-042, the gate faults of ENVELOPE-043, and the agreement faults of ENVELOPE-048.

The agreement check needs to know where each module keeps its slot ids. A group that tests it
gives `slotFields`, keyed by module URL, each value the list a host records at install
(FORM-058): `[{ "pattern": "/steps/*/slot", "containers": true }]`, an empty list for a module
with no slot field. An entry whose module the group does not list is not judged by it.

### form-schema

```json
{
  "description": "a string field constrained with pattern",
  "requirement": ["FORM-041"],
  "schema": {
    "configVersion": 1,
    "type": "object",
    "properties": {
      "title": {
        "type": "string",
        "pattern": "^a",
        "x-grout": { "label": "w.title", "field": "string" }
      }
    }
  },
  "valid": false,
  "errors": [{ "pointer": "/properties/title/pattern" }]
}
```

A test gives `schema`. An error is a pointer into that document. A valid schema with slot fields
also gives `slotFields`, the list a host records for it at install (FORM-058).

### distribution

```json
{
  "description": "a path that is not a path inside the distribution",
  "requirement": ["MODULE-035"],
  "descriptor": {
    "descriptorVersion": 1,
    "name": "widget-mcq",
    "title": "Multiple choice question",
    "module": "../x.js",
    "externals": []
  },
  "valid": false,
  "faults": [{ "pointer": "/module", "code": "bad-path" }]
}
```

A test gives exactly one of `descriptor` (a whole `grout.json`) or `manifest` (a whole listed
install manifest). A fault is a pointer and one of these codes, at the deepest location that
is wrong:

| Code                  | When                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| `missing-member`      | a required member is absent, at the member's own pointer; an empty `modules` list, at `/modules` |
| `unknown-member`      | a member the section does not define, at that member                                             |
| `wrong-type`          | a value of the wrong JSON type, including a document that is not an object                       |
| `bad-path`            | a path that breaks MODULE-035, at the path                                                       |
| `bad-name`            | a `name` that breaks MODULE-036                                                                  |
| `bad-title`           | a `title` that breaks MODULE-036                                                                 |
| `bad-locale`          | a `catalogs` key that is not a language tag, at `/catalogs/<key>`                                |
| `bad-specifier`       | an `externals` entry that is not a bare specifier, at that entry                                 |
| `bad-integrity`       | an integrity value that is not INTEGRITY-014's, at the value                                     |
| `bad-element`         | an `authoring.elements` entry that is not a custom element name or is repeated; an empty list    |
| `unsupported-version` | a `descriptorVersion` other than `1`; the other members of that document are not judged          |

A manifest entry's file members are objects, so their pointers run through the object:
`/modules/0/module/integrity`. The cases take an integrity value in lowercase hex as valid,
which INTEGRITY-014 lets a host accept and does not require; a host that refuses hex fails
those tests by choice. The archive form (INTEGRITY-012) has no cases here.

## When an implementation agrees with a case

1. `valid` matches.
2. Collect the locations your implementation reported, as JSON Pointers (RFC 6901). Keep only
   the **deepest**: drop every pointer that is an ancestor of another one (`""` is the ancestor
   of everything; `/a` is the ancestor of `/a/b` but not of `/ab`). The result must equal the
   case's pointers **as a set**.

   A JSON Schema keyword's error sits at the location JSON Schema 2020-12's output format
   gives it (its `instanceLocation`): `required`, `additionalProperties` and
   `unevaluatedProperties` at the object that lacks or carries the member, and `type`,
   `minimum`, `enum` and the rest at the value they judge. A protocol check sits at the value
   it judges. Pointers are plain RFC 6901, not URI-encoded: a property named `a b` is `/a b`.

3. For `settings`, the protocol check names reported at each kept pointer must equal the case's
   as a set. For `envelope` and `distribution`, the fault codes at each pointer must equal the case's as a set.

Nothing else counts: not message wording, not order, not repeats, and not which JSON Schema
keyword produced an error. Libraries legitimately differ on those, and on the wrapper errors
they add above the real one, which is why only the deepest locations are compared.

## What the cases leave out

- Settings checked against a schema an install gate would refuse. Every subschema in
  `settings/` is one a conformant gate accepts, because a schema that fails install never
  reaches a settings check on a conformant host.

- Inputs JSON cannot express (an absent top-level value, functions, cycles). Those are about a
  particular language's API, not about the protocol.
- Gate faults the content-envelope schema already refuses: a `gates` that is not an array, a
  condition that is not an object, a key outside the four, a missing key, an aspect that is not
  observable, and a value outside the aspect's domain. A shape-valid document cannot carry
  them. An implementation still refuses them (the reference one uses the codes
  `gates-not-an-array`, `gate-condition-not-an-object`, `gate-condition-key-not-in-the-grammar`,
  `gate-condition-key-missing`, `gate-aspect-not-observable` and
  `gate-value-not-in-the-aspect-domain`), but nothing here compares how.
- The content document's shape. `content-envelope.schema.json` is an ordinary JSON Schema
  2020-12 document, and any conformant library runs it.
- Message wording, error order, and display language. A verdict never depends on any of them.
