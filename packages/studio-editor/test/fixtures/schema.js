// One form schema that exercises every member of the vocabulary, and the hostile
// ones that exercise the refusals.
//
// The fixtures are FUNCTIONS rather than exported objects, and that is not a
// style choice. The adapter memoises on the identity of the schema it is given,
// so a shared object would make the second test in a file a cache hit and every
// assertion after the first one an assertion about a cached tree. A factory hands
// each test a fresh document, which is also what lets the determinism test compare
// two independent builds of one schema rather than one build fetched twice.
//
// Every label and description below is a CATALOG KEY, per FORM-027, and none of
// them is a display string. The i18n fixtures in `./catalogs.js` translate some of
// them and deliberately do not translate others.

/** The thirteen field types, so a test can assert this fixture covers all of them. */
export const EXERCISED_FIELDS = Object.freeze([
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
  'slot',
]);

/**
 * A flashcard-deck-shaped schema: twelve field types, a nested object group, and a
 * repeatable group whose items carry their own required fields and reach their
 * item subschema through an internal reference.
 *
 * The `order` annotations are deliberately sparse and deliberately collide.
 * `title` and `subtitle` both carry `order: 10`, which is the FORM-012 tie-break
 * case; `notes` and `licence` carry none at all, which is the other one.
 *
 * @returns {object}
 */
export function completeSchema() {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    configVersion: 3,
    type: 'object',
    required: ['title', 'summary', 'published', 'difficulty', 'homepage', 'cover', 'cards'],
    properties: {
      // Two fields at one order value. Declared title-then-subtitle, and FORM-012
      // requires them to come out in that order.
      title: {
        type: 'string',
        'x-grout': { field: 'string', label: 'deck.title.label', order: 10 },
      },
      subtitle: {
        type: 'string',
        'x-grout': {
          field: 'string',
          label: 'deck.subtitle.label',
          description: 'deck.subtitle.description',
          order: 10,
        },
      },
      summary: {
        type: 'string',
        'x-grout': { field: 'text', label: 'deck.summary.label', order: 20 },
      },
      intro: {
        type: 'string',
        'x-grout': { field: 'markdown', label: 'deck.intro.label', order: 30 },
      },
      strapline: {
        type: 'string',
        'x-grout': { field: 'markdown-inline', label: 'deck.strapline.label', order: 40 },
      },
      passMark: {
        type: 'number',
        default: 0.6,
        'x-grout': { field: 'number', label: 'deck.passMark.label', order: 50 },
      },
      published: {
        type: 'boolean',
        'x-grout': { field: 'boolean', label: 'deck.published.label', order: 60 },
      },
      difficulty: {
        type: 'string',
        enum: ['gentle', 'ordinary', 'stiff'],
        'x-grout': { field: 'enum', label: 'deck.difficulty.label', order: 70 },
      },
      homepage: {
        type: 'string',
        'x-grout': { field: 'url', label: 'deck.homepage.label', order: 80 },
      },
      cover: {
        type: 'object',
        additionalProperties: false,
        required: ['src', 'alt'],
        'x-grout': { field: 'asset-ref', label: 'deck.cover.label', order: 90 },
        properties: {
          src: { type: 'string', 'x-grout': { field: 'url', label: 'deck.cover.src.label' } },
          alt: { type: 'string', 'x-grout': { field: 'string', label: 'deck.cover.alt.label' } },
        },
      },
      attribution: {
        type: 'object',
        required: ['holder'],
        'x-grout': { field: 'group', label: 'deck.attribution.label', order: 100 },
        properties: {
          holder: {
            type: 'string',
            'x-grout': { field: 'string', label: 'deck.attribution.holder.label', order: 10 },
          },
          licence: {
            type: 'string',
            default: 'CC-BY-4.0',
            'x-grout': { field: 'string', label: 'deck.attribution.licence.label' },
          },
        },
      },
      cards: {
        type: 'array',
        // Reached through an internal reference on purpose: it is the shape a
        // widget uses to describe one item once, and it is the shape a walk that
        // does not resolve references misses entirely.
        items: { $ref: '#/$defs/card' },
        'x-grout': { field: 'repeat', label: 'deck.cards.label', order: 110 },
      },
      hotspots: {
        type: 'array',
        'x-grout': {
          field: 'custom',
          label: 'deck.hotspots.label',
          element: 'wn-hotspot-canvas',
          order: 120,
        },
      },
      feature: {
        type: 'string',
        'x-grout': { field: 'slot', label: 'deck.feature.label', order: 130 },
      },
      // No `order` at all, declared last of the unannotated pair.
      notes: {
        type: 'string',
        'x-grout': { field: 'text', label: 'deck.notes.label' },
      },
    },
    $defs: {
      card: {
        type: 'object',
        required: ['term', 'definition'],
        properties: {
          term: {
            type: 'string',
            'x-grout': { field: 'string', label: 'card.term.label', order: 10 },
          },
          definition: {
            type: 'string',
            'x-grout': { field: 'markdown', label: 'card.definition.label', order: 20 },
          },
          hint: {
            type: 'string',
            default: '',
            'x-grout': { field: 'string', label: 'card.hint.label', order: 30 },
          },
          starred: {
            type: 'boolean',
            'x-grout': { field: 'boolean', label: 'card.starred.label', order: 40 },
          },
        },
      },
    },
  };
}

/**
 * Six `enum` fields whose members are not strings, and the degenerate arities.
 *
 * A SEPARATE EXPORT RATHER THAN SIX PROPERTIES ADDED TO {@link completeSchema},
 * because `chrome-builtin.test.js` and `repeat-group.test.js` assert against that
 * fixture's field count and would move for a reason that has nothing to do with
 * them. `publish-gate.test.js` builds its own small schema for the same reason.
 *
 * WHY IT EXISTS AT ALL: the field-type vocabulary places no type restriction on
 * `enum`, and until this fixture every `enum` in the repository was a list of
 * strings — so a control that returned the DOM's string form of a selection agreed
 * with every test in the suite and destroyed a numeric or boolean enum on the way
 * back. A fixture that never exercises a non-string member proves nothing, which is
 * precisely how that defect shipped.
 *
 * The label keys are NOT in `./catalogs.js`. The suites that mount this fixture pass
 * no catalogs at all, so a key resolves to itself verbatim by design (I-2), and an
 * entry in a catalog nobody hands over would be a translation that never resolves.
 *
 * @returns {object}
 */
export function typedEnumSchema() {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {
      // The case CR-01 names. Three numbers, so a non-first selection is available
      // and a control that wrote `"2"` differs observably from one that wrote `2`.
      count: {
        type: 'number',
        enum: [1, 2, 3],
        'x-grout': { field: 'enum', label: 'enums.count.label', order: 10 },
      },
      // `false` at position one, so selecting it is distinguishable from selecting
      // the unset option — the two a falsy test collapses into each other.
      shuffle: {
        type: 'boolean',
        enum: [true, false],
        'x-grout': { field: 'enum', label: 'enums.shuffle.label', order: 20 },
      },
      // `null` is a legal JSON value and unset is the absence of one. A nullish
      // binding cannot tell them apart, and this is the property that says so.
      theme: {
        type: ['string', 'null'],
        enum: ['dark', null],
        'x-grout': { field: 'enum', label: 'enums.theme.label', order: 30 },
      },
      // Arity one: the unset option plus one, and not a blank control.
      only: {
        type: 'string',
        enum: ['sole'],
        'x-grout': { field: 'enum', label: 'enums.only.label', order: 40 },
      },
      // Arity zero. Legal JSON Schema, satisfiable by nothing, and still a control
      // an author can see rather than an empty box.
      none: {
        type: 'string',
        enum: [],
        'x-grout': { field: 'enum', label: 'enums.none.label', order: 50 },
      },
      // One value declared twice. Both positions map back to equal members, so the
      // written value is identical either way.
      twice: {
        type: 'string',
        enum: ['same', 'same'],
        'x-grout': { field: 'enum', label: 'enums.twice.label', order: 60 },
      },
    },
  };
}

/**
 * A schema naming a thirteenth field type, and naming it with a string that is
 * also a well-known member of `Object.prototype`.
 *
 * `constructor` is chosen rather than an invented name because the check under
 * test is a membership test that runs before an index operation, and a made-up
 * name would pass a membership test and an indexing bug alike. This one is a name
 * that resolves to something callable on almost any object.
 *
 * @returns {object}
 */
export function thirteenthFieldTypeSchema() {
  return {
    type: 'object',
    required: ['odd'],
    properties: {
      odd: {
        type: 'string',
        'x-grout': { field: 'constructor', label: 'odd.label', order: 10 },
      },
      alsoOdd: {
        type: 'string',
        'x-grout': { field: 'colour-picker', label: 'alsoOdd.label', order: 20 },
      },
    },
  };
}

/**
 * A schema whose author-visible strings are all expression fragments the render
 * library would compile if they reached a position it compiles.
 *
 * Every one of these is a legal JSON string and a legal catalog key. None of them
 * is legal input to an expression compiler running inside the studio.
 *
 * @returns {object}
 */
export function hostileStringSchema() {
  return {
    type: 'object',
    required: ['a'],
    properties: {
      a: {
        type: 'string',
        'x-grout': {
          field: 'string',
          label: '$__proto__.constructor',
          description: '$get(1).value',
          order: 10,
        },
      },
      b: {
        type: 'string',
        'x-grout': { field: 'string', label: '$slots.default', order: 20 },
      },
    },
  };
}

/**
 * A schema whose `$ref`s cannot be resolved: one pointing at a document that is
 * not there, one pointing at a `$defs` member that is not there, and one that
 * points at itself.
 *
 * @returns {object}
 */
export function brokenRefSchema() {
  return {
    type: 'object',
    properties: {
      remote: { $ref: 'https://example.invalid/other.json#/$defs/thing' },
      missing: { $ref: '#/$defs/absent' },
      loop: { $ref: '#/$defs/loop' },
    },
    $defs: {
      loop: { $ref: '#/$defs/loop' },
    },
  };
}
