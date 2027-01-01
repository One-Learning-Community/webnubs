# `@webnubs/content-validate`

One validator, imported by both the studio and the viewer, that produces a
verdict for a config value against a widget-supplied form schema and the content
envelope it lives in. It is one module rather than two configurations because
FORM-026 requires the author-time and render-time verdicts to be identical, and
two validators that agree today are two validators — the failure they eventually
produce is an author being told a value is fine that a learner's browser refuses,
or the reverse, which is the failure this package exists to prevent. Sameness by
construction is checkable; sameness by discipline is a promise.

## The two tiers are one module

The package has exactly one importable entry point to the validator. That
is not tidiness — it is the mechanism. With one entry there is no configuration
for the two consumers to diverge on, and `test/parity.test.js` asserts the export
surface so that adding a second door fails a test rather than passing review.

The underlying validator constructor is **not** re-exported, because its two
optional arguments both default wrong for this job: the dialect defaults to the
draft before 2020-12, and short-circuiting defaults to on so only the first error
is reported. Fixing them in a wrapper and refusing to export the constructor is
what makes the mistake unavailable rather than merely discouraged.

## Why this validator and not the install gate's

`@webnubs/form-schema` runs at install time, in Node, and uses Ajv — which
compiles schemas with `new Function` and is the better tool where that is safe.
This package runs at **render time, in a browser, against a schema known only at
runtime**, so precompilation is impossible and code generation is unavailable:
the deployment target is a CSP-constrained LMS iframe, and requiring
`script-src 'unsafe-eval'` would contradict the privilege separation this
project is built on. `@cfworker/json-schema` uses no `eval` and no `new Function`.

The two tiers share the one list they must agree on rather than restating it:
`IMPLEMENTED_FORMATS` is imported from `@webnubs/form-schema/vocabulary`. A
`format` name in one list and not the other is a value that validates in a
browser and refuses at install.

## The verdict

```js
import { validate } from '@webnubs/content-validate';

const { valid, errors } = validate(value, subschema, { metadata: envelope.metadata });
```

`validate` does not throw. Every error in the value is reported, not just the
first. Each error carries four keys:

| Key            | Meaning                                                              |
| -------------- | -------------------------------------------------------------------- |
| `instancePath` | RFC 6901 pointer to the offending location; `''` is the value itself |
| `keyword`      | The JSON Schema keyword, or the constraint name for a protocol check |
| `value`        | The raw authored value at that path, **unrepaired**                  |
| `message`      | What the validator said, for a log. Not for an author: see below     |

The absences are deliberate. There is no stack, no exception object, and no
schema path: everything in a verdict is rendered to a person, and a diagnostic
that carries an implementation's internals into a screenshot is a diagnostic that
says more than it should.

`value` is read from the original input rather than the normalised copy so the
studio's chrome can name what the author actually typed.

## What to tell an author

```js
import { explain } from '@webnubs/content-validate/explain';

explain(config, formSchema, { metadata, resolve }); // [{ pointer, message }]
```

`explain` says what is wrong with a value `validate` refuses: one plain sentence for each place,
such as "Add at least 2 items.", and nothing for a value it accepts. Where a rule carries the
widget's own sentence (`x-grout.messages`, FORM-067), `resolve` turns its key into text. The host's
sentences are in `src/sentences.en.json`. It is an entry of its own so that a learner's page never
loads it, and it calls `validate` rather than deciding anything itself. The Laravel package has the
same explainer in PHP, and `test/fixtures/explanations.json` holds the two together.

## Degenerate input returns a verdict

The underlying library **throws** on a value whose type has no JSON counterpart —
including `{a: undefined}`, which is an unset optional field and therefore the
studio's hottest path. `src/normalise.js` walks the value first and replaces
anything JSON cannot represent with an explicit absence, following JSON's own
rules so that a config checked in memory gets the same verdict as the same config
after a round trip through storage. It does not call `toJSON` and does not read
accessor properties: both execute code supplied with the config, and content is
inert JSON, never a code carrier.

## Where the field checks reach

The constraint walk descends through `properties`, `items` and `prefixItems`, and
follows a same-document `$ref` to its target, which is every place a form draws a
field (FORM-050). It does not look inside `allOf`, `anyOf`, `oneOf`,
`if`/`then`/`else`, `not`, `dependentSchemas`, `contains` or
`additionalProperties`: a value there is judged by its JSON Schema keywords only.
