// The form schema's two closed name sets. No behaviour, no dependencies.
//
// THESE SETS ARE CLOSED. ADDING A MEMBER TO `FIELD_TYPES` OR TO
// `IMPLEMENTED_FORMATS` IS A SPECIFICATION MINOR AND NOT AN EDIT TO THIS FILE.
// They are frozen so that the edit fails at the point it is attempted rather
// than at the point a host and a widget turn out to disagree about what is
// legal. The concrete failure this prevents: a name added here and nowhere else
// is a name a widget author may write, an install gate will accept, and no other
// host has ever heard of — so the widget renders in one editor and not in the
// next, and the author has no way to find out in advance.
//
// The two sets are closed for different reasons and the difference matters, so
// it is written down beside each of them rather than assumed to be the same
// argument twice.
//
// This module has no imports. The meta-schema, the verifier, and the render-time
// validator all read from it, so anything it depended on would be a dependency
// of all three.

/**
 * The twelve names `x-grout.field` may take (FORM-013, FORM-014).
 *
 * Twelve, and the absences are the interesting part. Four are scalars a form has
 * always needed — `string`, `number`, `boolean`, `enum`. Two are longer text
 * with no markup: `text` is the multi-line counterpart of `string`. Two are the
 * rich-text tiers TEXT-005 already fixed, named here with exactly the names the
 * tokenizer configuration uses so that a field type and a parser configuration
 * cannot drift apart. Two are constrained references — `url` and `asset-ref`.
 * Two are structure: `group` for an object, `repeat` for an array of them. One,
 * `custom`, is the escape hatch, and it is the only member that requires a
 * widget to ship code.
 *
 * `date` and `color` are absent because each is a `string` with a `format`, and
 * both formats are in `IMPLEMENTED_FORMATS` below — a host that wants a date
 * picker for such a field may render one. Adding them here would create two ways
 * to say one thing and the two ways would then be validated differently.
 * `richtext` is absent because it is what `markdown` is. `file` and `image` are
 * absent because both are `asset-ref` narrowed by the standard keywords beside
 * it.
 *
 * Order is significant: it is the order of the `enum` in
 * `schemas/x-grout.schema.json` and the order the specification lists in
 * FORM-013. A test asserts that, so a reordering here is a failing test rather
 * than a diff nobody can review.
 */
export const FIELD_TYPES = Object.freeze([
  'string',
  'text',
  'markdown',
  'markdown-inline',
  'number',
  'boolean',
  'enum',
  'url',
  'asset-ref',
  'group',
  'repeat',
  'custom',
]);

/**
 * The seventeen `format` names a form schema may declare (FORM-020, §8.1).
 *
 * WHERE THIS LIST COMES FROM: it is the render-time validator's hard-coded
 * format table, read from `@cfworker/json-schema`'s published source rather than
 * from its documentation. That validator holds formats in a closed map and
 * guards every assertion on membership of it, so the table is the whole of what
 * a browser can enforce. The specification then enumerates those same seventeen
 * names in a normative table (§8.1) rather than describing them, because "the
 * formats the render-time validator implements" is not a sentence an implementer
 * in another language can act on. All seventeen are also implemented by
 * `ajv-formats`, which is what lets the install tier assert the same names.
 *
 * WHAT HAPPENS IF THE TWO DRIFT, and why this constant exists rather than two
 * literal lists: the render-time validator **skips** a `format` it does not
 * recognise. It does not reject it, and the value validates clean. So a name
 * present in the meta-schema and absent from the render-time table is a value
 * that passes in a browser and refuses at install; a name present in the table
 * and absent from the meta-schema is a constraint an author may write, that
 * installs, and that nothing enforces. Both are the author-time versus
 * render-time divergence FORM-026 exists to forbid, arriving through the
 * keyword that looks most like the standard one.
 *
 * `@webnubs/content-validate` imports this constant rather than restating it.
 * That is what keeps the two lists one list: a set the two tiers must agree on
 * cannot be written down twice, because two copies is precisely the arrangement
 * in which they come to disagree.
 *
 * Note the contrast with `requiredCapabilities` in the content envelope, which
 * is deliberately an OPEN set with no `enum`. The reasoning there runs the other
 * way and produces the opposite answer: an unknown capability name is refused by
 * the host at render time, so leaving the set open costs nothing and buys
 * forward compatibility. An unknown `format` is skipped rather than refused, so
 * leaving this set open would buy nothing and cost the guarantee.
 *
 * Order is the specification's §8.1 reading order, and a test asserts it.
 */
export const IMPLEMENTED_FORMATS = Object.freeze([
  'date',
  'time',
  'date-time',
  'duration',
  'uri',
  'uri-reference',
  'uri-template',
  'url',
  'email',
  'hostname',
  'ipv4',
  'ipv6',
  'regex',
  'uuid',
  'json-pointer',
  'json-pointer-uri-fragment',
  'relative-json-pointer',
]);

/**
 * The keywords a form schema may not use, at any depth, each carrying the
 * requirement that forbids it and the reason that applies to it.
 *
 * THE REASON IS A PROPERTY OF THE KEYWORD, NOT A CONSTANT OF THE LIST. There are
 * two prohibitions here and they are refused for unrelated reasons: a dynamic
 * reference keyword is refused because the render-time validator silently fails
 * OPEN on it, and a pattern keyword is refused because it puts an unbounded
 * evaluator over widget-supplied input into the browser tier. A single message
 * covering both would tell an administrator who wrote `pattern` that the
 * render-time validator does not resolve their keyword and that they should
 * express it with `$ref` — every clause of which is false, and the instruction
 * useless. A refusal an administrator cannot act on is a refusal that gets
 * worked around.
 *
 * Two keywords share a reason exactly when they share a requirement, because
 * then they are one prohibition stated over two spellings: FORM-019 names both
 * dynamic keywords in one sentence, and FORM-041 names both pattern keywords in
 * one sentence. `test/forbidden-keywords.test.js` asserts that correspondence is
 * a bijection, which is what goes red the day a keyword is appended with no
 * reason or with a reason copied from the prohibition above it.
 *
 * Frozen and named here rather than spelled twice, because the verifier's total
 * key walk and the meta-schema's recursive `not` are two independent
 * enforcements of one rule, and a rule enforced in two places has to be written
 * in one.
 */
export const FORBIDDEN_KEYWORDS = Object.freeze([
  Object.freeze({
    keyword: '$dynamicRef',
    requirement: 'FORM-019',
    reason:
      'The render-time validator implements neither dynamic reference keyword: ' +
      'it does not resolve them and does not error on them, so the subschema ' +
      'they point at is never applied and the value validates clean in a ' +
      'browser. Express the reference with $ref.',
  }),
  Object.freeze({
    keyword: '$dynamicAnchor',
    requirement: 'FORM-019',
    reason:
      'The render-time validator implements neither dynamic reference keyword: ' +
      'it does not resolve them and does not error on them, so the subschema ' +
      'they point at is never applied and the value validates clean in a ' +
      'browser. Express the reference with $ref.',
  }),
  Object.freeze({
    keyword: 'pattern',
    requirement: 'FORM-041',
    reason:
      'A regular expression is a program. The render-time validator compiles ' +
      "this one from the widget's own string and runs it — against the " +
      "author's value, or against every property name of the author's object " +
      '— on each revalidation, and a field already carrying an error is ' +
      'revalidated on every keystroke. A pattern whose backtracking is ' +
      'catastrophic therefore stops the authoring tool rather than rejecting a ' +
      'value. Constrain a string with one of the seventeen permitted format ' +
      "values, or enforce the constraint in the widget's own code, where it is " +
      'reviewed as code.',
  }),
  Object.freeze({
    keyword: 'patternProperties',
    requirement: 'FORM-041',
    reason:
      'A regular expression is a program. The render-time validator compiles ' +
      "this one from the widget's own string and runs it — against the " +
      "author's value, or against every property name of the author's object " +
      '— on each revalidation, and a field already carrying an error is ' +
      'revalidated on every keystroke. A pattern whose backtracking is ' +
      'catastrophic therefore stops the authoring tool rather than rejecting a ' +
      'value. Constrain a string with one of the seventeen permitted format ' +
      "values, or enforce the constraint in the widget's own code, where it is " +
      'reviewed as code.',
  }),
]);

/**
 * The forbidden keyword names alone, in the order above.
 *
 * Derived rather than spelled a second time, so the two cannot drift. This is
 * the list a membership test runs against: the walk in `verify.js` tests a key
 * that arrived from widget-supplied JSON for membership here BEFORE it looks
 * anything up, which is the same discipline `@webnubs/content-validate` applies
 * to its checker dispatch and the reason neither ever indexes an object with an
 * attacker-chosen string.
 */
export const FORBIDDEN_KEYWORD_NAMES = Object.freeze(
  FORBIDDEN_KEYWORDS.map((entry) => entry.keyword),
);

/**
 * Every keyword a form schema may use (FORM-045): the JSON Schema 2020-12 vocabularies —
 * Core, Applicator, Unevaluated, Validation, Format Annotation, Content, Meta-Data — and
 * the two this specification adds. A key outside this set, in a position where a subschema
 * is expected, is refused at install. Without this, a misspelling such as `mininum` is an
 * unknown keyword that every conformant validator skips: the constraint the author meant is
 * enforced nowhere, in a schema that reads as though it were.
 *
 * The four FORBIDDEN_KEYWORDS are members: they are real 2020-12 keywords, refused for
 * their own reasons by their own requirements, and reporting them twice would name one
 * mistake with two causes.
 *
 * @type {ReadonlySet<string>}
 */
export const KNOWN_KEYWORDS = Object.freeze(
  new Set([
    // Core
    '$schema',
    '$id',
    '$ref',
    '$anchor',
    '$dynamicRef',
    '$dynamicAnchor',
    '$vocabulary',
    '$comment',
    '$defs',
    // Applicator
    'prefixItems',
    'items',
    'contains',
    'additionalProperties',
    'properties',
    'patternProperties',
    'dependentSchemas',
    'propertyNames',
    'if',
    'then',
    'else',
    'allOf',
    'anyOf',
    'oneOf',
    'not',
    // Unevaluated
    'unevaluatedItems',
    'unevaluatedProperties',
    // Validation
    'type',
    'const',
    'enum',
    'multipleOf',
    'maximum',
    'exclusiveMaximum',
    'minimum',
    'exclusiveMinimum',
    'maxLength',
    'minLength',
    'pattern',
    'maxItems',
    'minItems',
    'uniqueItems',
    'maxContains',
    'minContains',
    'maxProperties',
    'minProperties',
    'required',
    'dependentRequired',
    // Format Annotation
    'format',
    // Content
    'contentEncoding',
    'contentMediaType',
    'contentSchema',
    // Meta-Data
    'title',
    'description',
    'default',
    'deprecated',
    'readOnly',
    'writeOnly',
    'examples',
    // This specification
    'x-grout',
    'configVersion',
  ]),
);

/**
 * Where a subschema can sit, by the shape that holds it. These are the only places the
 * install walks descend, which is what makes a property NAME under `properties` a name and
 * not a keyword, and keeps the values of `const`, `default`, `enum` and `examples` data.
 *
 * - `map`: an object whose every value is a subschema;
 * - `array`: an array whose every member is a subschema;
 * - `single`: the value is itself a subschema.
 */
export const SUBSCHEMA_POSITIONS = Object.freeze({
  map: Object.freeze(['properties', 'patternProperties', 'dependentSchemas', '$defs']),
  array: Object.freeze(['prefixItems', 'allOf', 'anyOf', 'oneOf']),
  single: Object.freeze([
    'items',
    'contains',
    'additionalProperties',
    'propertyNames',
    'if',
    'then',
    'else',
    'not',
    'unevaluatedItems',
    'unevaluatedProperties',
    'contentSchema',
  ]),
});
