// MIGRATE-038 through MIGRATE-043, and the two ways this derivation goes quietly
// wrong.
//
// BOTH MISTAKES PASS EVERY TEST WRITTEN AGAINST A FLAT FIXTURE HOLDING ORDINARY
// VALUES, which is why the fixtures here are neither flat nor ordinary. A falsy
// absence test agrees with an own-property test on every value except `false`, `0`
// and `""` — so those three are asserted separately, because a fix for one does
// not fix the others and a single combined assertion would go green on the first
// of them. A top-level-only walk reports nothing on a hole inside a repeated item,
// which is the case the whole section exists for — so the repeat fixture puts the
// hole in the second item and the assertion is on the containing item, not only on
// the field.
//
// MUTATION-CHECKED. Swapping the own-property test for `!value` fails the three
// value cases and nothing else; removing the descent into repeat items fails the
// nested case and leaves every top-level case green; reading `key in config`
// instead of an own-property descriptor fails the prototype-named field. All three
// were run, observed to fail naming the cause, and restored.

import { describe, expect, it } from 'vitest';
import { deriveNeedsAttention } from '../src/needs-attention.js';
import { completeSchema } from './fixtures/schema.js';

const pointers = (entries) => entries.map((entry) => entry.pointer);

/** A schema with one required defaultless field of each scalar type. */
function scalarSchema() {
  return {
    type: 'object',
    required: ['flag', 'count', 'note', 'withDefault'],
    properties: {
      flag: { type: 'boolean', 'x-grout': { field: 'boolean', label: 'flag.label', order: 10 } },
      count: { type: 'number', 'x-grout': { field: 'number', label: 'count.label', order: 20 } },
      note: { type: 'string', 'x-grout': { field: 'string', label: 'note.label', order: 30 } },
      withDefault: {
        type: 'string',
        default: 'a default',
        'x-grout': { field: 'string', label: 'withDefault.label', order: 40 },
      },
      optional: {
        type: 'string',
        'x-grout': { field: 'string', label: 'optional.label', order: 50 },
      },
    },
  };
}

/** A group whose `properties` include itself — an outline, a nested menu. */
function recursiveSchema() {
  const schema = {
    type: 'object',
    required: ['tree'],
    properties: {
      tree: {
        type: 'object',
        required: ['child'],
        'x-grout': { field: 'group', label: 'tree.label' },
        properties: {},
      },
    },
  };
  schema.properties.tree.properties.child = schema.properties.tree;
  return schema;
}

describe('the derivation reports something before anything is concluded from silence', () => {
  // ANTI-VACUITY, FIRST AND NOT OPTIONAL. Almost every assertion in this file is
  // that something is NOT reported, and an implementation that reported nothing for
  // anything would satisfy all of them — while letting an author publish content
  // that cannot render, which is the exact failure MIGRATE-044 exists to prevent.

  it('reports every required defaultless top-level field of an empty config', () => {
    const found = deriveNeedsAttention({}, completeSchema());

    expect(pointers(found)).toEqual([
      '/title',
      '/summary',
      '/published',
      '/difficulty',
      '/homepage',
      '/cover',
      '/cards',
    ]);
  });

  it('reports them in the order the form presents them, not in declaration order', () => {
    // `/published` carries `order: 60` and is declared seventh; `/summary` carries
    // `order: 20` and is declared third. A walk that reported in `Object.keys` order
    // would put them in the same relative order here by coincidence, so the
    // assertion above is over the whole sequence rather than over a pair.
    const found = deriveNeedsAttention({}, completeSchema());

    expect(found[0].labelKey).toBe('deck.title.label');
    expect(found.at(-1).labelKey).toBe('deck.cards.label');
  });

  it('carries the label key unresolved, with no locale anywhere in the signature', () => {
    // Display is the studio's job, which has catalogs and a locale; a derivation
    // that returned display text would have to be re-run when a preference changed.
    expect(deriveNeedsAttention.length).toBe(2);
    expect(deriveNeedsAttention({}, completeSchema())[0]).toEqual({
      pointer: '/title',
      labelKey: 'deck.title.label',
      field: 'string',
      itemPointer: null,
      itemIndex: null,
    });
  });
});

describe('absence is the key being missing, never the value being falsy', () => {
  // MIGRATE-041 and MIGRATE-042. THREE SEPARATE ASSERTIONS, because a fix for one
  // does not fix the others: an implementation could special-case `false` and still
  // gate on `0`, and one combined assertion would report the first failure and hide
  // the rest.

  it('does not report a required defaultless boolean holding false', () => {
    const found = deriveNeedsAttention({ flag: false, count: 1, note: 'x' }, scalarSchema());

    expect(pointers(found)).not.toContain('/flag');
  });

  it('does not report a required defaultless number holding zero', () => {
    const found = deriveNeedsAttention({ flag: true, count: 0, note: 'x' }, scalarSchema());

    expect(pointers(found)).not.toContain('/count');
  });

  it('does not report a required defaultless string holding the empty string', () => {
    const found = deriveNeedsAttention({ flag: true, count: 1, note: '' }, scalarSchema());

    expect(pointers(found)).not.toContain('/note');
  });

  it('reports all three when the keys are genuinely absent, so the cases above mean something', () => {
    // The other half of each assertion above. Without it, an implementation that
    // reported nothing at all would pass all three.
    expect(pointers(deriveNeedsAttention({}, scalarSchema()))).toEqual([
      '/flag',
      '/count',
      '/note',
    ]);
  });

  it('treats an own key holding undefined as absent', () => {
    // `undefined` is not a JSON value and cannot have survived the round trip that
    // produced a stored config, so a key holding one was assigned by a migration
    // record rather than by an author.
    const found = deriveNeedsAttention({ flag: undefined, count: 1, note: 'x' }, scalarSchema());

    expect(pointers(found)).toEqual(['/flag']);
  });

  it('reports a required field whose name is an inherited member of every object', () => {
    // `key in config` answers true for all three of these against any plain object,
    // so an implementation using it would report them as filled in when they are
    // missing — a hole in the gate, reachable by naming a field `toString`.
    const schema = {
      type: 'object',
      required: ['toString', 'constructor', 'valueOf'],
      properties: {
        toString: { type: 'string', 'x-grout': { field: 'string', label: 'a', order: 10 } },
        constructor: { type: 'string', 'x-grout': { field: 'string', label: 'b', order: 20 } },
        valueOf: { type: 'string', 'x-grout': { field: 'string', label: 'c', order: 30 } },
      },
    };

    expect(pointers(deriveNeedsAttention({}, schema))).toEqual([
      '/toString',
      '/constructor',
      '/valueOf',
    ]);
  });
});

describe('a field the schema describes is not a field an author must supply', () => {
  it('does not report a required field that has a default', () => {
    // MIGRATE-040: the schema says what the value is, so it is not a hole.
    expect(pointers(deriveNeedsAttention({}, scalarSchema()))).not.toContain('/withDefault');
  });

  it('does not report an optional field that is absent', () => {
    expect(pointers(deriveNeedsAttention({}, scalarSchema()))).not.toContain('/optional');
  });

  it('does not report a required field whose default is itself falsy', () => {
    // `default: false` and `default: 0` are defaults. Presence of the keyword is the
    // test, not its value — the same distinction as absence, one level over.
    const schema = {
      type: 'object',
      required: ['flag', 'count'],
      properties: {
        flag: {
          type: 'boolean',
          default: false,
          'x-grout': { field: 'boolean', label: 'a', order: 10 },
        },
        count: {
          type: 'number',
          default: 0,
          'x-grout': { field: 'number', label: 'b', order: 20 },
        },
      },
    };

    expect(deriveNeedsAttention({}, schema)).toEqual([]);
  });
});

describe('the walk descends into groups and into repeated items', () => {
  // MIGRATE-043. A top-level-only walk passes every assertion above this block and
  // fails every one below it.

  it('reports a hole inside an object group, with the group named in the pointer', () => {
    const config = {
      title: 'T',
      summary: 'S',
      published: true,
      difficulty: 'gentle',
      homepage: 'https://example.com',
      cover: 'https://example.com/c.png',
      cards: [],
      // Present but empty: its required `holder` is missing.
      attribution: {},
    };

    const found = deriveNeedsAttention(config, completeSchema());

    expect(pointers(found)).toEqual(['/attribution/holder']);
    expect(found[0].labelKey).toBe('deck.attribution.holder.label');
    // `licence` has a default, so it is not a hole even though it is absent.
    expect(pointers(found)).not.toContain('/attribution/licence');
  });

  it('reports a hole inside the second item of a repeatable group', () => {
    const config = {
      title: 'T',
      summary: 'S',
      published: true,
      difficulty: 'gentle',
      homepage: 'https://example.com',
      cover: 'https://example.com/c.png',
      cards: [
        { term: 'one', definition: 'first' },
        // The hole a migration left: `definition` was added as required and this
        // item predates it.
        { term: 'two' },
        { term: 'three', definition: 'third' },
      ],
    };

    const found = deriveNeedsAttention(config, completeSchema());

    expect(pointers(found)).toEqual(['/cards/1/definition']);
    // THE CONTAINING ITEM, ASSERTED SEPARATELY FROM THE FIELD. This is what lets
    // the refusal summary say "the second card" rather than naming an index the
    // author cannot see, and a derivation that reported only the field pointer
    // would satisfy the assertion above while leaving the summary unable to phrase
    // itself.
    expect(found[0].itemPointer).toBe('/cards/1');
    expect(found[0].itemIndex).toBe(1);
    expect(found[0].labelKey).toBe('card.definition.label');
  });

  it('walks an item subschema reachable only through an internal reference', () => {
    // `cards.items` is `{$ref: '#/$defs/card'}`. A walk that did not resolve
    // references would find no properties on it, report nothing, and look exactly
    // like a walk finding nothing wrong. The two assertions above depend on this
    // one; it is stated in its own right so a failure names the cause.
    const withOneEmptyItem = {
      title: 'T',
      summary: 'S',
      published: true,
      difficulty: 'gentle',
      homepage: 'https://example.com',
      cover: 'https://example.com/c.png',
      cards: [{}],
    };

    expect(pointers(deriveNeedsAttention(withOneEmptyItem, completeSchema()))).toEqual([
      '/cards/0/term',
      '/cards/0/definition',
    ]);
  });

  it('reports nothing for a repeatable group with zero items', () => {
    const config = {
      title: 'T',
      summary: 'S',
      published: true,
      difficulty: 'gentle',
      homepage: 'https://example.com',
      cover: 'https://example.com/c.png',
      cards: [],
    };

    // Correct rather than a gap: there is no item, so there is no hole in one. The
    // alternative — reporting the item's required fields once — would refuse to
    // publish a group the author deliberately left empty.
    expect(deriveNeedsAttention(config, completeSchema())).toEqual([]);
  });

  it('does not descend into a group the config left absent, and reports the group instead', () => {
    const schema = {
      type: 'object',
      required: ['profile'],
      properties: {
        profile: {
          type: 'object',
          required: ['name'],
          'x-grout': { field: 'group', label: 'profile.label', order: 10 },
          properties: {
            name: { type: 'string', 'x-grout': { field: 'string', label: 'name.label' } },
          },
        },
      },
    };

    // One entry, not two. There is no object for `/profile/name` to be missing
    // from, and reporting both would give the author two things to fix for one hole.
    expect(pointers(deriveNeedsAttention({}, schema))).toEqual(['/profile']);
  });
});

describe('the derivation stays total on input nothing validated', () => {
  it('reports every required top-level field when the config is not an object', () => {
    for (const config of [null, undefined, 'a string', 7, []]) {
      expect(pointers(deriveNeedsAttention(config, scalarSchema()))).toEqual([
        '/flag',
        '/count',
        '/note',
      ]);
    }
  });

  it('returns an empty list rather than throwing when the schema is not one', () => {
    for (const schema of [null, undefined, 'a string', 7, ['an', 'array']]) {
      expect(deriveNeedsAttention({}, schema)).toEqual([]);
    }
  });

  it('walks a recursive schema to the depth the config actually reaches', () => {
    // A GROUP WHOSE PROPERTIES INCLUDE ITSELF IS LEGAL AND ORDINARY — it is how a
    // widget describes an outline or a nested menu — and its depth is bounded by
    // the config rather than by the schema. A cycle guard over schema identity
    // would stop at the first repetition and report nothing below it, so a
    // tree-shaped widget would always publish clean. The hole here is at the third
    // level, and only a walk that follows the config finds it.
    const found = deriveNeedsAttention({ tree: { child: { child: {} } } }, recursiveSchema());

    expect(pointers(found)).toEqual(['/tree/child/child/child']);
  });

  it('terminates on a config that contains itself', () => {
    // JSON cannot express this; a migration record assembling a config in memory
    // can. A walk that hung here would take the studio with it, so the guard is over
    // the config values on the current path.
    const cyclic = { tree: {} };
    cyclic.tree.child = cyclic.tree;

    const found = deriveNeedsAttention(cyclic, recursiveSchema());

    expect(pointers(found)).toEqual([]);
  });

  it('freezes what it returns, entries and all', () => {
    const found = deriveNeedsAttention({}, scalarSchema());

    expect(Object.isFrozen(found)).toBe(true);
    expect(Object.isFrozen(found[0])).toBe(true);
  });
});

describe('the barrel exports the three modules this package is made of', () => {
  it('exports adapt, both resolver factories, and the derivation', async () => {
    const barrel = await import('../src/index.js');

    expect(typeof barrel.adapt).toBe('function');
    expect(typeof barrel.createResolver).toBe('function');
    expect(typeof barrel.createResolvers).toBe('function');
    expect(typeof barrel.deriveNeedsAttention).toBe('function');
    expect(barrel.deriveNeedsAttention).toBe(deriveNeedsAttention);
  });
});
