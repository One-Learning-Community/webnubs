# @webnubs/form-schema

The executable form of [`spec/protocol/11-form-schema.md`](../../spec/protocol/11-form-schema.md).
Two JSON Schema 2020-12 documents and a Node-only verifier that compiles them.

| Subpath | Contents |
|---|---|
| `.` | `createInstallVerifier()` and `verifyFormSchema(document)` — the install-time gate. **Node only.** |
| `./vocabulary` | `FIELD_TYPES` and `IMPLEMENTED_FORMATS`, the two closed name sets, plus `FORBIDDEN_KEYWORDS` and the derived `FORBIDDEN_KEYWORD_NAMES` — all frozen |
| `./schemas/form-schema.meta.schema.json` | The meta-schema a widget's `form-schema.json` is validated against |
| `./schemas/x-grout.schema.json` | The shape of one presentation-annotation object |
| `./schemas/x-grout-root.schema.json` | The root's own annotation: the widget's name (FORM-042) |

The two schemas are exported by path because they are the artifact. An
implementer writing a host in another language fetches those two files and hands
them to whatever JSON Schema library their ecosystem already has; nothing in
`src/` is a prerequisite for consuming this package's contract.

## There is no browser entry point, and that is the point

Ajv compiles a schema by generating JavaScript and calling `new Function` on it.
That is safe in Node, where install-time verification runs as a deliberate
administrative action on a machine an administrator controls, and it is exactly
what this project's security model refuses in a browser: CSP-constrained LMS
embeddings do not grant `script-src 'unsafe-eval'`, and the repository's own lint
config bans `new Function` by name.

So the separation is a package boundary rather than a comment. `src/verify.js`
is the only module here that imports Ajv, this package publishes no browser
subpath, and no browser package depends on it. A
dependency-cruiser rule turns that arrangement from a convention into
something a gate can check.

The render-time counterpart is `@webnubs/content-validate`, which validates
content against a widget-supplied schema in the browser with
`@cfworker/json-schema` and no code generation at all.

## Ajv is a `devDependency`, and what that costs you

`ajv` and `ajv-formats` are declared under `devDependencies` and under no other
key. Stating the consequence plainly rather than leaving it to be discovered:

**A consumer who installs this package and imports `.` must install `ajv@8.20.0`
and `ajv-formats@3.0.1` themselves.** They are not installed transitively, and
the import will fail to resolve if they are absent.

That is deliberate. The artifact this package exists to publish is the pair of
schema documents; `src/verify.js` is the reference wiring of them, useful mostly
because getting the Ajv configuration wrong is easy and silent (see the strict-mode
note in that file). A host that already has a validator configured should read
that file and validate against the schemas with its own, which is what an
implementer in another language has to do anyway.

The alternative — a real `dependency`, or an optional peer — would put a code
generator into the dependency graph of every consumer of this package, including
consumers that only ever wanted the JSON. Making the dependency explicit at the
install boundary is a smaller cost than making it invisible.

## What the gate refuses from the standard vocabulary

Four keywords, at any depth, each with the reason that applies to it rather than
one message for the list:

| Keyword | Requirement | Refused because |
|---|---|---|
| `$dynamicRef`, `$dynamicAnchor` | FORM-019 | The render-time validator resolves neither and errors on neither, so the subschema fails **open** in a browser |
| `pattern`, `patternProperties` | FORM-041 | A regular expression is a program, and this one would be compiled from the widget's string and run against author input on every keystroke |

**The compatibility consequence: a widget may no longer constrain a string field
with a regular expression.** Use one of the seventeen `format` values FORM-020
permits, or enforce the constraint in the widget's own code, where it is code and
is reviewed as code. The rationale — including why the prohibition is total
rather than a bounded-complexity check on the pattern's shape — is in
[`11-form-schema.md` §8](../../spec/protocol/11-form-schema.md) and is not
restated here.

**This is the only tier that refuses.** `@webnubs/content-validate` does not
re-check the schema in the browser, deliberately: a second opinion about the same
document, from a different validator, is the author-time versus render-time
divergence FORM-026 exists to prevent. The residual exposure follows and is
stated rather than left implicit — **a host that embeds an authoring tool without
running this gate can still hand its render-time validator a widget-supplied
`pattern`.** Such a host has declined the check FORM-021 and FORM-041 require of
it and is not conformant. Run the gate at install; nothing downstream compensates
for skipping it.

## What the meta-schema cannot say

`FORM-025` requires an `asset-ref` field value to join to a `metadata.assets`
entry in the **content envelope**. That is a cross-document constraint between a
widget's schema and an author's content, and no meta-schema can express it: the
envelope does not exist at install time. It is enforced by
`@webnubs/content-validate` at author time and at render time, on both sides of
`FORM-026`, and it is raised here so the gap is found rather than discovered.
