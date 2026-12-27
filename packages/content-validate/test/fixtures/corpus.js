// One corpus, shared by every test that needs to exercise the validator over a
// realistic schema rather than a two-line one.
//
// It is a module rather than a literal inside a test because the parity claim is
// about ONE validator run over ONE body of cases: two copies of the corpus would
// let the determinism check and the anti-vacuity count drift apart, which is the
// same class of mistake the package itself exists to prevent one level down.
//
// The degenerate cases are deliberate and are the reason the list is as long as
// it is. An absent value, a null, and a value of the wrong JSON type for its
// subschema are where two implementations most often quietly disagree — they are
// the inputs nobody writes a case for, because they are not what anybody means
// to author.

/**
 * A form schema exercising every constraint-bearing field type, plus the two
 * structural types and a scalar, so the walk has somewhere to descend.
 *
 * `x-grout.label` values are catalog keys rather than display strings
 * (FORM-027); nothing here resolves them, and nothing should — a verdict must
 * not depend on display language.
 */
export const FORM_SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    site: { type: 'string', 'x-grout': { field: 'url', label: 'k.site' } },
    hero: {
      type: 'object',
      required: ['src'],
      properties: { src: { type: 'string', 'x-grout': { field: 'url', label: 'k.hero' } } },
      'x-grout': { field: 'asset-ref', label: 'k.hero' },
    },
    body: { type: 'string', 'x-grout': { field: 'markdown', label: 'k.body' } },
    title: { type: 'string', 'x-grout': { field: 'markdown-inline', label: 'k.title' } },
    count: { type: 'integer', minimum: 1, 'x-grout': { field: 'number', label: 'k.count' } },
    author: {
      type: 'object',
      'x-grout': { field: 'group', label: 'k.author' },
      properties: {
        homepage: { type: 'string', 'x-grout': { field: 'url', label: 'k.homepage' } },
      },
    },
    cards: {
      type: 'array',
      'x-grout': { field: 'repeat', label: 'k.cards' },
      items: {
        type: 'object',
        properties: {
          image: {
            type: 'object',
            required: ['src'],
            properties: { src: { type: 'string', 'x-grout': { field: 'url', label: 'k.image' } } },
            'x-grout': { field: 'asset-ref', label: 'k.image' },
          },
        },
      },
    },
  },
});

/** The two attributed assets. ENVELOPE-030 pins `source` to an absolute https URL. */
export const ATTRIBUTED_A = 'https://cdn.example.org/img/a.png';
export const ATTRIBUTED_B = 'https://cdn.example.org/img/b.png';

/** The envelope's `metadata` block, with two attribution entries. */
export const ENVELOPE_METADATA = Object.freeze({
  metadata: {
    title: 'A lesson',
    assets: [
      { source: ATTRIBUTED_A, license: 'CC-BY-4.0', author: 'A. Person' },
      { source: ATTRIBUTED_B, license: 'CC0-1.0' },
    ],
  },
});

/**
 * Every case: a value, the JSON pointer it sits at, and the expected verdict.
 *
 * The pointer locates the field within the schema's `properties`, which is also
 * where the value sits in the config. `''` is the whole config object.
 *
 * @type {ReadonlyArray<{name: string, pointer: string, value: unknown, valid: boolean}>}
 */
export const CASES = Object.freeze([
  // --- accepted -----------------------------------------------------------
  { name: 'an https url', pointer: '/site', value: 'https://example.org/a', valid: true },
  { name: 'an attributed asset', pointer: '/hero', value: { src: ATTRIBUTED_A }, valid: true },
  {
    name: 'the second attributed asset',
    pointer: '/hero',
    value: { src: ATTRIBUTED_B },
    valid: true,
  },
  {
    name: 'markdown with an https link',
    pointer: '/body',
    value: '[a](https://x.example)',
    valid: true,
  },
  {
    name: 'markdown with no links at all',
    pointer: '/body',
    value: 'Just **prose**.',
    valid: true,
  },
  {
    name: 'block syntax in an inline-tier field (FORM-023)',
    pointer: '/title',
    value: '# not a heading',
    valid: true,
  },
  { name: 'an integer at its minimum', pointer: '/count', value: 1, valid: true },
  {
    name: 'a whole valid config',
    pointer: '',
    value: {
      site: 'https://example.org/a',
      hero: { src: ATTRIBUTED_A },
      body: 'Prose with [a link](https://x.example).',
      title: 'A title',
      count: 3,
      author: { homepage: 'https://example.org/me' },
      cards: [{ image: { src: ATTRIBUTED_B } }],
    },
    valid: true,
  },

  // --- refused ------------------------------------------------------------
  { name: 'a non-https url', pointer: '/site', value: 'http://example.org/a', valid: false },
  {
    name: 'a url whose scheme is character-encoded',
    pointer: '/site',
    value: '&#104;ttp://example.org/a',
    valid: false,
  },
  {
    name: 'an asset with no attribution entry',
    pointer: '/hero',
    value: { src: 'https://cdn.example.org/img/unattributed.png' },
    valid: false,
  },
  {
    name: 'an attribution near-miss differing by a trailing slash',
    pointer: '/hero',
    value: { src: `${ATTRIBUTED_A}/` },
    valid: false,
  },
  {
    name: 'markdown carrying a character-encoded scheme',
    pointer: '/body',
    value: '[x](&#106;avascript:alert(1))',
    valid: false,
  },
  {
    name: 'markdown carrying the target in a link reference definition',
    pointer: '/body',
    value: '[x][ref]\n\n[ref]: &#106;avascript:alert(1)',
    valid: false,
  },
  {
    name: 'an inline-tier field carrying a disallowed link',
    pointer: '/title',
    value: '[x](http://example.org)',
    valid: false,
  },
  { name: 'an integer below its minimum', pointer: '/count', value: 0, valid: false },
  {
    name: 'a nested group field with a bad url',
    pointer: '/author',
    value: { homepage: 'http://example.org/me' },
    valid: false,
  },
  {
    name: 'a repeat item with an unattributed asset',
    pointer: '/cards',
    value: [
      { image: { src: ATTRIBUTED_A } },
      { image: { src: 'https://cdn.example.org/img/nope.png' } },
    ],
    valid: false,
  },

  // --- degenerate ---------------------------------------------------------
  // Where two implementations most often quietly disagree.
  { name: 'an absent value', pointer: '/site', value: undefined, valid: false },
  { name: 'a null', pointer: '/site', value: null, valid: false },
  {
    name: 'the wrong JSON type for the subschema',
    pointer: '/count',
    value: 'three',
    valid: false,
  },
  { name: 'a number where a url string belongs', pointer: '/site', value: 42, valid: false },
  {
    name: 'an object carrying a non-representable member',
    pointer: '/author',
    value: { homepage: 'https://example.org/me', extra: () => {} },
    valid: true,
  },
  {
    name: 'an unset optional field inside a group',
    pointer: '/author',
    value: { homepage: undefined },
    valid: true,
  },
  { name: 'an empty config object', pointer: '', value: {}, valid: true },
]);

/**
 * Resolve the subschema a case's pointer names.
 *
 * Own data properties only, for the reason every read of authored data in this
 * package gives: a pointer token is a string, and indexing with one reaches
 * through the prototype chain.
 *
 * @param {string} pointer `''` for the whole schema, `'/name'` for a property.
 * @returns {unknown}
 */
export function subschemaAt(pointer) {
  if (pointer === '') return FORM_SCHEMA;

  const name = pointer.slice(1);
  const properties = FORM_SCHEMA.properties;
  const descriptor = Object.getOwnPropertyDescriptor(properties, name);
  if (descriptor === undefined || !('value' in descriptor)) {
    throw new Error(`The corpus names a pointer with no subschema behind it: ${pointer}`);
  }
  return descriptor.value;
}
