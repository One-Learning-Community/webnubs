// The adapter's four behavioural claims: it covers the vocabulary, it is
// deterministic, it orders stably, and it refuses a name it does not know instead
// of indexing with it.
//
// The structural claims — which node kinds it emits, which positions its strings
// land in, and what it imports — are `./no-plugin-nodes.test.js`. The split is
// deliberate: this file can be read by someone who wants to know what the adapter
// does, and that one by someone who wants to know what it cannot do.

import { deepStrictEqual } from 'node:assert';
import { describe, expect, it } from 'vitest';
import { FIELD_TYPES } from '@webnubs/form-schema/vocabulary';
import { adapt } from '../src/adapt/layout.js';
import {
  BUILTIN_COMPONENTS,
  DIAGNOSTIC_COMPONENT,
  DIAGNOSTIC_REASONS,
  RAW,
  assertTotalOverVocabulary,
} from '../src/adapt/builtins.js';
import {
  EXERCISED_FIELDS,
  brokenRefSchema,
  completeSchema,
  thirteenthFieldTypeSchema,
} from './fixtures/schema.js';

/** Every node in an emitted tree, in document order. */
function flatten(nodes, out = []) {
  for (const node of nodes) {
    out.push(node);
    if (Array.isArray(node.children)) flatten(node.children, out);
  }
  return out;
}

/** The field nodes of a tree, skipping the stack element and any diagnostic. */
const fieldsOf = (tree) =>
  flatten(tree).filter(
    (node) => typeof node.$cmp === 'string' && node.$cmp !== DIAGNOSTIC_COMPONENT,
  );

const diagnosticsOf = (tree) => flatten(tree).filter((node) => node.$cmp === DIAGNOSTIC_COMPONENT);

/** Collect every `x-grout.field` a schema document declares, at any depth. */
function declaredFieldTypes(value, found = new Set()) {
  if (value === null || typeof value !== 'object') return found;
  if (Array.isArray(value)) {
    for (const entry of value) declaredFieldTypes(entry, found);
    return found;
  }
  const field = value['x-grout']?.field;
  if (typeof field === 'string') found.add(field);
  for (const entry of Object.values(value)) declaredFieldTypes(entry, found);
  return found;
}

describe('the fixture exercises the whole vocabulary', () => {
  // ANTI-VACUITY, FIRST AND NOT OPTIONAL. Every claim in this file is a claim
  // about what the adapter does with each of twelve field types, and a fixture
  // that quietly covered nine of them would satisfy all of those claims while
  // leaving three field types untested forever. The set is collected from the
  // fixture document itself rather than from a list beside it, so a field deleted
  // from the schema fails here rather than reducing coverage silently.

  it('declares all thirteen field types, collected from the fixture document', () => {
    const declared = declaredFieldTypes(completeSchema());
    expect([...declared].sort()).toEqual([...FIELD_TYPES].sort());
  });

  it('states the same thirteen in its own exported list, so vocabulary drift fails here', () => {
    expect([...EXERCISED_FIELDS].sort()).toEqual([...FIELD_TYPES].sort());
  });
});

describe('the built-in map is closed and total over the vocabulary', () => {
  // The map's own enforcement runs at module load, which is the right place for it
  // and the wrong place to observe it: watching it fire would mean breaking the
  // file it guards. `assertTotalOverVocabulary` is exported so the check can be
  // handed a deliberately wrong map instead, which proves it fires without touching
  // the thing it protects.

  it('accepts the real map against the real vocabulary', () => {
    // Anti-vacuity for the two refusals below: a checker that threw on everything
    // would satisfy both of them.
    expect(() => assertTotalOverVocabulary(BUILTIN_COMPONENTS, FIELD_TYPES)).not.toThrow();
  });

  it('refuses a map missing a field type, naming the field type', () => {
    expect(() => assertTotalOverVocabulary({ string: 'WnStringField' }, FIELD_TYPES)).toThrow(
      /Field types with no component: text, markdown/,
    );
  });

  it('refuses a map carrying a component for a name outside the vocabulary', () => {
    const withExtra = { ...BUILTIN_COMPONENTS, 'colour-picker': 'WnColourField' };

    expect(() => assertTotalOverVocabulary(withExtra, FIELD_TYPES)).toThrow(
      /Components for no field type: colour-picker/,
    );
  });

  it('resolves nothing through the prototype chain', () => {
    // Defence in depth behind the membership test, and worth asserting rather than
    // assuming: with an ordinary prototype, `BUILTIN_COMPONENTS.constructor` is a
    // function, and a missing membership test would emit it as a component name.
    expect(Object.getPrototypeOf(BUILTIN_COMPONENTS)).toBe(null);
    expect(BUILTIN_COMPONENTS.constructor).toBe(undefined);
    expect(Object.isFrozen(BUILTIN_COMPONENTS)).toBe(true);
  });
});

describe('the adapter is a deterministic function of its input', () => {
  it('produces deeply equal trees from two structurally identical schemas', () => {
    // TWO INDEPENDENT BUILDS, and the independence is the whole assertion. The
    // adapter memoises on schema identity, so `adapt(s)` twice would return the
    // same object and `deepStrictEqual` would pass against a completely broken
    // adapter. Two distinct documents that happen to be equal defeat the cache and
    // make the comparison mean something.
    const first = adapt(completeSchema());
    const second = adapt(completeSchema());

    expect(first).not.toBe(second);
    // `deepStrictEqual` rather than comparing two `JSON.stringify` outputs: a
    // serialisation comparison is sensitive to key order, silently drops
    // `undefined`, and would report two trees as equal that differ in a value JSON
    // cannot express.
    deepStrictEqual(first, second);
  });

  it('returns the identical tree for the identical schema and context', () => {
    const schema = completeSchema();
    expect(adapt(schema)).toBe(adapt(schema));
  });

  it('rebuilds when the context changes, so a locale switch is not served a cached form', () => {
    const schema = completeSchema();
    const shouty = { resolve: (key) => key.toUpperCase() };

    const plain = adapt(schema);
    const loud = adapt(schema, shouty);

    expect(plain).not.toBe(loud);
    expect(fieldsOf(plain)[0].props[`${RAW}label`]).toBe('deck.title.label');
    expect(fieldsOf(loud)[0].props[`${RAW}label`]).toBe('DECK.TITLE.LABEL');
    // And the cache is still a cache for each of them.
    expect(adapt(schema, shouty)).toBe(loud);
  });

  it('leaves the caller’s schema exactly as it found it', () => {
    // The tree is deeply frozen. A value lifted out of the schema by reference
    // rather than copied would be frozen along with it, which is a side effect on
    // the caller's document that surfaces later as an assignment that silently
    // does nothing.
    const schema = completeSchema();
    const pristine = completeSchema();

    adapt(schema);

    deepStrictEqual(schema, pristine);
    expect(Object.isFrozen(schema.properties.difficulty.enum)).toBe(false);
  });
});

describe('sibling fields come out in a stated order', () => {
  const pointersOf = (tree) => fieldsOf(tree).map((node) => node.props[`${RAW}pointer`]);

  it('sorts by the order annotation ascending, unannotated fields last', () => {
    const tree = adapt(completeSchema());

    expect(pointersOf(tree).slice(0, 16)).toEqual([
      '/title',
      '/subtitle',
      '/summary',
      '/intro',
      '/strapline',
      '/passMark',
      '/published',
      '/difficulty',
      '/homepage',
      '/cover',
      '/cover/src',
      '/cover/alt',
      '/attribution',
      '/attribution/holder',
      '/attribution/licence',
      '/cards',
    ]);
  });

  it('breaks a tie on equal order values by declaration order, in both directions', () => {
    // ONE FIXTURE WOULD NOT PROVE THIS. A schema declaring `title` before
    // `subtitle` comes out in that order under a comparator that respects
    // declaration order, under one that sorts by key name, and under one that does
    // nothing at all. The second document below declares the same two fields in the
    // opposite order with the same `order` value, so only a comparator that
    // actually consults declaration order gets both of these right.
    const declaredTitleFirst = {
      type: 'object',
      properties: {
        title: { type: 'string', 'x-grout': { field: 'string', label: 'a', order: 10 } },
        subtitle: { type: 'string', 'x-grout': { field: 'string', label: 'b', order: 10 } },
      },
    };
    const declaredSubtitleFirst = {
      type: 'object',
      properties: {
        subtitle: { type: 'string', 'x-grout': { field: 'string', label: 'b', order: 10 } },
        title: { type: 'string', 'x-grout': { field: 'string', label: 'a', order: 10 } },
      },
    };

    expect(pointersOf(adapt(declaredTitleFirst))).toEqual(['/title', '/subtitle']);
    expect(pointersOf(adapt(declaredSubtitleFirst))).toEqual(['/subtitle', '/title']);
  });

  it('keeps unannotated siblings in declaration order among themselves', () => {
    const schema = {
      type: 'object',
      properties: {
        zebra: { type: 'string', 'x-grout': { field: 'string', label: 'z' } },
        alpha: { type: 'string', 'x-grout': { field: 'string', label: 'a' } },
        middle: { type: 'string', 'x-grout': { field: 'string', label: 'm', order: 5 } },
      },
    };

    expect(pointersOf(adapt(schema))).toEqual(['/middle', '/zebra', '/alpha']);
  });
});

describe('structure descends, and a repeat emits one item template', () => {
  it('nests an object group’s fields as the group node’s children', () => {
    const group = fieldsOf(adapt(completeSchema())).find(
      (node) => node.props[`${RAW}pointer`] === '/attribution',
    );

    expect(group.$cmp).toBe(BUILTIN_COMPONENTS.group);
    expect(group.children.map((child) => child.props[`${RAW}pointer`])).toEqual([
      '/attribution/holder',
      '/attribution/licence',
    ]);
  });

  it('resolves a repeat’s items through an internal reference and restarts its pointers', () => {
    const repeat = fieldsOf(adapt(completeSchema())).find(
      (node) => node.props[`${RAW}pointer`] === '/cards',
    );

    expect(repeat.$cmp).toBe(BUILTIN_COMPONENTS.repeat);
    // Item-relative, because the adapter has never seen a config and cannot know
    // how many items there are. A walk that did not resolve `$ref` would find no
    // children here at all.
    expect(repeat.children.map((child) => child.props[`${RAW}pointer`])).toEqual([
      '/term',
      '/definition',
      '/hint',
      '/starred',
    ]);
  });

  it('marks a field required from its parent’s required list, not from its own subschema', () => {
    const byPointer = new Map(
      fieldsOf(adapt(completeSchema())).map((node) => [node.props[`${RAW}pointer`], node]),
    );

    expect(byPointer.get('/title').props[`${RAW}required`]).toBe(true);
    expect(byPointer.get('/subtitle').props[`${RAW}required`]).toBe(false);
    expect(byPointer.get('/attribution/holder').props[`${RAW}required`]).toBe(true);
    expect(byPointer.get('/term').props[`${RAW}required`]).toBe(true);
    expect(byPointer.get('/hint').props[`${RAW}required`]).toBe(false);
  });

  it('carries a custom field’s element name verbatim and resolves nothing', () => {
    const custom = fieldsOf(adapt(completeSchema())).find(
      (node) => node.props[`${RAW}pointer`] === '/hotspots',
    );

    expect(custom.$cmp).toBe(BUILTIN_COMPONENTS.custom);
    expect(custom.props[`${RAW}element`]).toBe('wn-hotspot-canvas');
  });
});

describe('a name outside the vocabulary produces a diagnostic, never an index', () => {
  it('reports a thirteenth field type and carries the offending name verbatim', () => {
    const tree = adapt(thirteenthFieldTypeSchema());
    const reported = diagnosticsOf(tree);

    // `constructor` is the interesting one: a membership test that ran after the
    // index, or no membership test at all, would resolve it to `Object` and this
    // would be a component node rather than a diagnostic.
    expect(reported.map((node) => node.props[`${RAW}offending`])).toEqual([
      'constructor',
      'colour-picker',
    ]);
    for (const node of reported) {
      expect(node.props[`${RAW}reason`]).toBe(DIAGNOSTIC_REASONS.unknownFieldType);
    }
    expect(fieldsOf(tree)).toEqual([]);
  });

  it('reports each unresolvable reference form separately, carrying the $ref verbatim', () => {
    const reported = diagnosticsOf(adapt(brokenRefSchema()));

    expect(
      reported.map((node) => [node.props[`${RAW}reason`], node.props[`${RAW}offending`]]),
    ).toEqual([
      [DIAGNOSTIC_REASONS.unresolvableRef, 'https://example.invalid/other.json#/$defs/thing'],
      [DIAGNOSTIC_REASONS.unresolvableRef, '#/$defs/absent'],
      [DIAGNOSTIC_REASONS.circularRef, '#/$defs/loop'],
    ]);
  });

  it('reports a subschema with no field annotation rather than omitting it', () => {
    const tree = adapt({
      type: 'object',
      properties: { orphan: { type: 'string', title: 'Just a title' } },
    });

    expect(diagnosticsOf(tree)).toHaveLength(1);
    expect(diagnosticsOf(tree)[0].props[`${RAW}reason`]).toBe(DIAGNOSTIC_REASONS.missingFieldType);
    expect(diagnosticsOf(tree)[0].props[`${RAW}offending`]).toBe('orphan');
  });

  it('reports a root that is not a subschema instead of throwing', () => {
    for (const root of [null, 'a string', 42, ['an', 'array']]) {
      const reported = diagnosticsOf(adapt(root));
      expect(reported).toHaveLength(1);
      expect(reported[0].props[`${RAW}reason`]).toBe(DIAGNOSTIC_REASONS.notASubschema);
    }
    expect(diagnosticsOf(adapt(['an', 'array']))[0].props[`${RAW}offending`]).toBe('array');
    expect(diagnosticsOf(adapt(null))[0].props[`${RAW}offending`]).toBe('null');
  });

  it('reports a self-containing group rather than recursing until the stack ends', () => {
    const schema = {
      type: 'object',
      $defs: {},
      properties: {
        tree: {
          type: 'object',
          'x-grout': { field: 'group', label: 'tree.label' },
          properties: {},
        },
      },
    };
    // Tie the group to itself through `properties`, which is a shape `$ref`
    // resolution alone does not catch.
    schema.properties.tree.properties.child = schema.properties.tree;

    const reported = diagnosticsOf(adapt(schema));
    expect(reported).toHaveLength(1);
    expect(reported[0].props[`${RAW}reason`]).toBe(DIAGNOSTIC_REASONS.recursive);
  });
});

describe('labels resolve through the context and fall back loudly', () => {
  it('resolves the label key through the supplied resolver into a props position', () => {
    const tree = adapt(completeSchema(), {
      resolve: (key) => (key === 'deck.title.label' ? 'Deck title' : key),
    });

    expect(fieldsOf(tree)[0].props[`${RAW}label`]).toBe('Deck title');
    expect(fieldsOf(tree)[0].props[`${RAW}labelKey`]).toBe('deck.title.label');
  });

  it('falls back to the property key, never to blank, when the annotation has no label', () => {
    const tree = adapt({
      type: 'object',
      properties: { headline: { type: 'string', 'x-grout': { field: 'string' } } },
    });

    expect(fieldsOf(tree)[0].props[`${RAW}label`]).toBe('headline');
    // Null rather than the property key, so the chrome can tell a resolved key
    // from this fallback rather than having to guess from the value.
    expect(fieldsOf(tree)[0].props[`${RAW}labelKey`]).toBe(null);
  });

  it('omits description entirely when the annotation carries none', () => {
    const byPointer = new Map(
      fieldsOf(adapt(completeSchema())).map((node) => [node.props[`${RAW}pointer`], node]),
    );

    expect(byPointer.get('/subtitle').props[`${RAW}description`]).toBe('deck.subtitle.description');
    expect(`${RAW}description` in byPointer.get('/title').props).toBe(false);
  });
});

describe('x-grout.recommended', () => {
  const schemaWith = (recommended, required = []) => ({
    configVersion: 1,
    type: 'object',
    required,
    properties: {
      note: { type: 'string', 'x-grout': { label: 'k.label', field: 'text', recommended } },
    },
  });
  const carried = (schema) =>
    fieldsOf(adapt(schema, {})).map((node) => node.props[`${RAW}recommended`]);

  it('reaches the field as a prop when it is true (FORM-061)', () => {
    expect(carried(schemaWith(true))).toEqual([true]);
  });

  it('is absent for false, for anything that is not a boolean, and on a required field', () => {
    expect(carried(schemaWith(false))).toEqual([undefined]);
    expect(carried(schemaWith('yes'))).toEqual([undefined]);
    expect(carried(schemaWith(true, ['note']))).toEqual([undefined]);
  });
});

describe('x-grout.accept', () => {
  const schemaWith = (field, accept) => ({
    configVersion: 1,
    type: 'object',
    properties: {
      image: {
        type: 'string',
        'x-grout': { label: 'k.label', field, ...(accept === undefined ? {} : { accept }) },
      },
    },
  });
  const accepted = (schema) =>
    fieldsOf(adapt(schema, {})).map((node) => node.props[`${RAW}accept`]);

  it('reaches an asset-ref field as a prop, copied', () => {
    const accept = ['image/*', 'application/pdf'];
    const [emitted] = accepted(schemaWith('asset-ref', accept));
    expect(emitted).toEqual(['image/*', 'application/pdf']);
    expect(emitted).not.toBe(accept);
  });

  it('is absent when the field declares none, or is not an asset-ref', () => {
    expect(accepted(schemaWith('asset-ref'))).toEqual([undefined]);
    expect(accepted(schemaWith('string', ['image/*']))).toEqual([undefined]);
  });

  it('ignores a value that is not a list of strings', () => {
    expect(accepted(schemaWith('asset-ref', 'image/*'))).toEqual([undefined]);
    expect(accepted(schemaWith('asset-ref', [5]))).toEqual([undefined]);
  });
});

describe('a repeat decides its item layout', () => {
  /** A field subschema of one type. */
  const f = (field, extra = {}) => ({
    type: field === 'number' ? 'number' : field === 'group' ? 'object' : 'string',
    ...extra,
    'x-grout': { field, label: `l.${field}` },
  });

  /** The props of the one repeat in a form whose items have these properties. */
  function repeatOf(itemProperties) {
    const schema = {
      type: 'object',
      properties: {
        list: {
          type: 'array',
          items: { type: 'object', properties: itemProperties },
          'x-grout': { field: 'repeat', label: 'l.list' },
        },
      },
    };
    const node = fieldsOf(adapt(schema)).find((n) => n.$cmp === BUILTIN_COMPONENTS.repeat);
    return {
      itemLayout: node.props[`${RAW}itemLayout`],
      titlePointer: node.props[`${RAW}titlePointer`],
      titleMarkdown: node.props[`${RAW}titleMarkdown`],
    };
  }

  it('lists items that hold a markdown field', () => {
    expect(repeatOf({ front: f('markdown-inline'), back: f('markdown') }).itemLayout).toBe('list');
  });

  it('lists items that hold an asset field', () => {
    expect(repeatOf({ word: f('string'), image: f('asset-ref') }).itemLayout).toBe('list');
  });

  it('lists items with more than three fields', () => {
    expect(repeatOf({ a: f('string'), b: f('string'), c: f('string'), d: f('string') }).itemLayout).toBe('list');
    expect(repeatOf({ a: f('string'), b: f('string'), c: f('string') }).itemLayout).toBe('compact');
  });

  it('counts the fields inside a group, not the group', () => {
    const g = f('group', { properties: { b: f('string'), c: f('string'), d: f('string') } });
    expect(repeatOf({ a: f('string'), g }).itemLayout).toBe('list');
  });

  it('keeps a one-field item compact', () => {
    expect(repeatOf({ word: f('string') }).itemLayout).toBe('compact');
  });

  it('titles rows from the first markdown-inline field before any string', () => {
    const shape = repeatOf({ id: f('string'), front: f('markdown-inline') });
    expect(shape.titlePointer).toBe('/front');
    expect(shape.titleMarkdown).toBe(true);
  });

  it('falls back to the first string field', () => {
    const shape = repeatOf({ id: f('string'), label: f('string') });
    expect(shape.titlePointer).toBe('/id');
    expect(shape.titleMarkdown).toBe(false);
  });

  it('has no title when no field is text', () => {
    expect(repeatOf({ n: f('number') }).titlePointer).toBe('');
  });
});

describe('a repeat inside a repeat’s item', () => {
  it('makes the outer repeat a list', () => {
    const schema = {
      type: 'object',
      properties: {
        cards: {
          type: 'array',
          'x-grout': { field: 'repeat', label: 'l.cards' },
          items: {
            type: 'object',
            properties: {
              word: { type: 'string', 'x-grout': { field: 'string', label: 'l.word' } },
              sub: {
                type: 'array',
                'x-grout': { field: 'repeat', label: 'l.sub' },
                items: { type: 'object', properties: { x: { type: 'string', 'x-grout': { field: 'string', label: 'l.x' } } } },
              },
            },
          },
        },
      },
    };
    const repeats = fieldsOf(adapt(schema)).filter((n) => n.$cmp === BUILTIN_COMPONENTS.repeat);
    expect(repeats.map((n) => n.props[`${RAW}itemLayout`])).toEqual(['list', 'compact']);
  });
});
