// Fixtures for the install gate.
//
// Every document below is `baseline()` with exactly one thing changed, and each
// is a named export. The discipline is what makes a failing test readable: a
// test that fails names the property under test rather than "the fixture", and
// nothing in a refusal case can accidentally be caused by a second difference
// nobody noticed.
//
// `baseline()` returns a fresh deep copy on every call, so a mutation made to
// build one variant cannot reach another. A shared frozen constant would be the
// alternative; a factory is simpler to read at the mutation site and costs
// nothing at this size.

/**
 * A well-formed form schema exercising all thirteen field-type names.
 *
 * The twelve are load-bearing rather than decorative. `test/meta-schema.test.js`
 * asserts the count before it asserts anything else, so a fixture that quietly
 * shrank — a field removed while chasing an unrelated failure — cannot leave the
 * suite looking thorough while covering nine names.
 *
 * `additionalProperties: false` appears twice on purpose. It is the commonest
 * boolean subschema anybody writes, and the meta-schema's first draft refused
 * it: `{"required": ["$dynamicRef"]}` is vacuously SATISFIED by a non-object, so
 * an unguarded `not` inverted into a refusal of every boolean subschema in the
 * document. Its presence in the baseline is what keeps that fixed.
 *
 * @returns {Record<string, unknown>}
 */
export function baseline() {
  return structuredClone({
    configVersion: 4,
    type: 'object',
    additionalProperties: false,
    properties: {
      title: {
        type: 'string',
        'x-grout': { label: 'flashcard.title.label', field: 'string', order: 10 },
      },
      notes: {
        type: 'string',
        'x-grout': { label: 'flashcard.notes.label', field: 'text', order: 20 },
      },
      body: {
        type: 'string',
        'x-grout': { label: 'flashcard.body.label', field: 'markdown', order: 30 },
      },
      caption: {
        type: 'string',
        'x-grout': { label: 'flashcard.caption.label', field: 'markdown-inline', order: 40 },
      },
      weight: {
        type: 'number',
        'x-grout': { label: 'flashcard.weight.label', field: 'number', order: 50 },
      },
      shuffle: {
        type: 'boolean',
        'x-grout': { label: 'flashcard.shuffle.label', field: 'boolean', order: 60 },
      },
      difficulty: {
        type: 'string',
        enum: ['easy', 'hard'],
        'x-grout': { label: 'flashcard.difficulty.label', field: 'enum', order: 70 },
      },
      homepage: {
        type: 'string',
        // A standard `format` used for its standard meaning, within the closed
        // seventeen. FORM-018 is scoped to constraints the specification defines
        // and does not reach this, and the baseline says so by containing one.
        format: 'uri',
        'x-grout': { label: 'flashcard.homepage.label', field: 'url', order: 80 },
      },
      illustration: {
        type: 'object',
        additionalProperties: false,
        required: ['src'],
        properties: {
          src: {
            type: 'string',
            'x-grout': { label: 'flashcard.illustration.label', field: 'url' },
          },
        },
        'x-grout': { label: 'flashcard.illustration.label', field: 'asset-ref', order: 90 },
      },
      attribution: {
        type: 'object',
        additionalProperties: false,
        properties: {
          author: {
            type: 'string',
            'x-grout': { label: 'flashcard.author.label', field: 'string' },
          },
        },
        'x-grout': {
          label: 'flashcard.attribution.label',
          description: 'flashcard.attribution.description',
          field: 'group',
          order: 100,
        },
      },
      cards: {
        type: 'array',
        'x-grout': { label: 'flashcard.cards.label', field: 'repeat', order: 110 },
        items: {
          type: 'object',
          properties: {
            front: {
              type: 'string',
              'x-grout': { label: 'flashcard.front.label', field: 'markdown' },
            },
            hotspot: {
              type: 'object',
              'x-grout': {
                label: 'flashcard.hotspot.label',
                field: 'custom',
                element: 'acme-hotspot-field',
              },
            },
            followUp: {
              type: 'string',
              'x-grout': { label: 'flashcard.followUp.label', field: 'slot' },
            },
          },
        },
      },
    },
  });
}

/**
 * The JSON Pointer the two dynamic-keyword fixtures plant their keyword at.
 *
 * Five levels below the document root, inside an array item's property — not at
 * the root, where the meta-schema's recursion is not exercised at all and a
 * broken recursion would still produce a refusal. Exported so the tests assert
 * the depth rather than trusting the prose.
 */
export const NESTED_POINTER = '/properties/cards/items/properties/front';

/** `$dynamicRef` five levels down, inside an array item's property (FORM-019). */
export function dynamicRefNested() {
  const document = baseline();
  document.properties.cards.items.properties.front.$dynamicRef = '#node';
  return document;
}

/** `$dynamicAnchor` at the same depth (FORM-019). */
export function dynamicAnchorNested() {
  const document = baseline();
  document.properties.cards.items.properties.front.$dynamicAnchor = 'node';
  return document;
}

/**
 * `$dynamicRef` inside `definitions`.
 *
 * `definitions` is draft-07's name for `$defs` and is not an applicator position
 * in 2020-12, so the meta-schema's recursion does not reach it by construction.
 * It is a position a widget author genuinely arrives at, by carrying a schema
 * forward from an older draft. This fixture is the mutation check on the keyword
 * walk: `definitions` is not a 2020-12 keyword, so the walk refuses it where it
 * sits (FORM-045); if the walk were removed, the meta-schema alone would pass it.
 */
export function dynamicRefOutsideApplicators() {
  const document = baseline();
  document.definitions = { legacy: { $dynamicRef: '#node' } };
  return document;
}

/**
 * `pattern` five levels down, on the same string field (FORM-041).
 *
 * The value is the canonical catastrophic-backtracking shape. It is inert in
 * this file — nothing here compiles or runs it, and the gate refuses the keyword
 * without looking at the string — but writing the hazardous form rather than a
 * harmless `^a$` keeps the fixture honest about what the prohibition is for.
 */
export function patternNested() {
  const document = baseline();
  document.properties.cards.items.properties.front.pattern = '^(a+)+$';
  return document;
}

/** `pattern` at the document root, where no recursion is needed to find it (FORM-041). */
export function patternAtRoot() {
  const document = baseline();
  document.pattern = '^(a+)+$';
  return document;
}

/**
 * `patternProperties` five levels down (FORM-041).
 *
 * Note what this fixture would be without the prohibition: a legal document. The
 * meta-schema recurses THROUGH `patternProperties` as one of its twenty
 * applicator positions, so the subschema inside it is checked and passes. The
 * keyword is refused by the walk, not by the meta-schema.
 */
export function patternPropertiesNested() {
  const document = baseline();
  document.properties.cards.items.properties.front.patternProperties = {
    '^(x-)+$': { type: 'string' },
  };
  return document;
}

/** `patternProperties` at the document root (FORM-041). */
export function patternPropertiesAtRoot() {
  const document = baseline();
  document.patternProperties = { '^(x-)+$': { type: 'string' } };
  return document;
}

/** A `format` outside the closed seventeen (FORM-020). */
export function unimplementedFormat() {
  const document = baseline();
  document.properties.illustration.format = 'asset-ref';
  return document;
}

/** A presentation annotation carrying a member the vocabulary does not define (FORM-006). */
export function unknownAnnotationMember() {
  const document = baseline();
  document.properties.title['x-grout'].labl = 'flashcard.title.label';
  return document;
}

/** A thirteenth field-type name (FORM-013, FORM-014). */
export function thirteenthFieldName() {
  const document = baseline();
  document.properties.title['x-grout'].field = 'datepicker';
  return document;
}

/** A presentation annotation with no `label` (FORM-008). */
export function annotationMissingLabel() {
  const document = baseline();
  delete document.properties.title['x-grout'].label;
  return document;
}

/** No top-level config revision (FORM-004). */
export function missingConfigVersion() {
  const document = baseline();
  delete document.configVersion;
  return document;
}

/**
 * An ordinary misspelling of a standard keyword.
 *
 * `mininum` is invisible to the meta-schema — it is an unknown member of an
 * object nothing constrains — and invisible to the total walk, which looks for
 * four specific names. It is caught only by compiling the document as a schema
 * with strict checking on, which is why this fixture is the proof that strict
 * checking was not quietly disabled to make `x-grout` compile.
 */
export function misspelledStandardKeyword() {
  const document = baseline();
  document.properties.weight.mininum = 0;
  return document;
}
