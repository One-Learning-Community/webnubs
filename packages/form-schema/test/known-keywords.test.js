// FORM-045 and FORM-046: the install gate refuses a keyword that is neither JSON Schema
// 2020-12's nor this specification's, and points at the keyword itself. Only positions
// where a subschema is expected are keyword positions: a property NAME under `properties`
// is a field name, and anything inside `const`, `default`, `enum` or `examples` is data.

import { describe, expect, it } from 'vitest';
import { verifyFormSchema } from '../src/verify.js';
import { KNOWN_KEYWORDS, SUBSCHEMA_POSITIONS } from '../src/vocabulary.js';
import { baseline } from './fixtures/schemas.js';

/** A minimal valid document with one field, `count`, whose subschema is extended. */
const withField = (/** @type {Record<string, unknown>} */ extra) => ({
  configVersion: 1,
  type: 'object',
  properties: {
    count: { type: 'integer', 'x-grout': { label: 'w.count', field: 'number' }, ...extra },
  },
});

/** @param {unknown} document */
const unknownKeywordProblems = (document) => {
  const verdict = verifyFormSchema(document);
  return verdict.ok ? [] : verdict.problems.filter((p) => p.message.includes('FORM-045'));
};

describe('an unknown keyword', () => {
  it('is refused at its own location, naming FORM-045', () => {
    const verdict = verifyFormSchema(withField({ mininum: 1 }));
    expect(verdict.ok).toBe(false);
    const problems = unknownKeywordProblems(withField({ mininum: 1 }));
    expect(problems.map((p) => p.instancePath)).toEqual(['/properties/count/mininum']);
    expect(problems[0].message).toContain('mininum');
  });

  it('is refused under every kind of subschema position', () => {
    const document = {
      configVersion: 1,
      type: 'object',
      properties: {
        list: {
          type: 'array',
          'x-grout': { label: 'w.list', field: 'repeat' },
          items: { type: 'object', propertes: {} },
        },
      },
      $defs: { thing: { tpye: 'string' } },
      allOf: [{ requird: [] }],
      not: { maxLenght: 3 },
    };
    expect(
      unknownKeywordProblems(document)
        .map((p) => p.instancePath)
        .sort(),
    ).toEqual(
      [
        '/$defs/thing/tpye',
        '/allOf/0/requird',
        '/not/maxLenght',
        '/properties/list/items/propertes',
      ].sort(),
    );
  });
});

describe('what is not a keyword position', () => {
  it('accepts a property NAMED like an unknown keyword', () => {
    const document = {
      configVersion: 1,
      type: 'object',
      properties: { mininum: { type: 'string', 'x-grout': { label: 'w.m', field: 'string' } } },
    };
    expect(verifyFormSchema(document)).toEqual({ ok: true });
  });

  it('does not read inside const, default, enum or examples', () => {
    for (const extra of [
      { const: { foo: 1 } },
      { default: { mininum: 1 } },
      { enum: [{ requird: true }] },
      { examples: [{ tpye: 'x' }] },
    ]) {
      expect(unknownKeywordProblems(withField(extra)), JSON.stringify(extra)).toEqual([]);
    }
  });
});

describe('the known set', () => {
  it('raises no unknown-keyword problem for any member', () => {
    for (const keyword of KNOWN_KEYWORDS) {
      const problems = unknownKeywordProblems(withField({ [keyword]: true })).filter(
        (p) => p.instancePath === `/properties/count/${keyword}`,
      );
      expect(problems, keyword).toEqual([]);
    }
  });

  it('names the subschema positions the walk descends through, and they are known keywords', () => {
    const positions = [
      ...SUBSCHEMA_POSITIONS.map,
      ...SUBSCHEMA_POSITIONS.array,
      ...SUBSCHEMA_POSITIONS.single,
    ];
    expect(positions.filter((k) => !KNOWN_KEYWORDS.has(k))).toEqual([]);
    expect(SUBSCHEMA_POSITIONS.map).toEqual([
      'properties',
      'patternProperties',
      'dependentSchemas',
      '$defs',
    ]);
    expect(SUBSCHEMA_POSITIONS.array).toEqual(['prefixItems', 'allOf', 'anyOf', 'oneOf']);
    expect(SUBSCHEMA_POSITIONS.single).toEqual([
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
    ]);
  });

  it('still verifies the baseline clean', () => {
    expect(verifyFormSchema(baseline())).toEqual({ ok: true });
  });
});

describe('a $ref must land on a subschema (FORM-048)', () => {
  /** @param {unknown} document */
  const refProblems = (document) => {
    const verdict = verifyFormSchema(document);
    return verdict.ok ? [] : verdict.problems.filter((p) => p.message.includes('FORM-048'));
  };

  /** A document whose `title` field takes its schema from wherever `ref` points. */
  const pointing = (
    /** @type {string} */ ref,
    /** @type {Record<string, unknown>} */ extra = {},
  ) => ({
    configVersion: 1,
    type: 'object',
    $defs: { short: { type: 'string', maxLength: 10 } },
    properties: {
      title: { $ref: ref, 'x-grout': { label: 'w.title', field: 'string' } },
      stash: {
        type: 'object',
        default: { type: 'string', pattern: '^(a+)+$' },
        const: { $dynamicRef: '#x' },
        'x-grout': { label: 'w.stash', field: 'group' },
      },
      ...extra,
    },
  });

  it('refuses a $ref into a default value, which smuggles a pattern past the walk', () => {
    const verdict = verifyFormSchema(pointing('#/properties/stash/default'));
    expect(verdict.ok).toBe(false);
    expect(refProblems(pointing('#/properties/stash/default')).map((p) => p.instancePath)).toEqual([
      '/properties/title/$ref',
    ]);
  });

  it('refuses a $ref into a const value', () => {
    expect(refProblems(pointing('#/properties/stash/const')).map((p) => p.instancePath)).toEqual([
      '/properties/title/$ref',
    ]);
  });

  it('refuses a $ref that is not a same-document fragment', () => {
    expect(refProblems(pointing('urn:somewhere#/x')).map((p) => p.instancePath)).toEqual([
      '/properties/title/$ref',
    ]);
  });

  it('accepts a $ref to $defs, to the root, and to a property subschema', () => {
    for (const ref of ['#/$defs/short', '#', '#/properties/stash']) {
      expect(refProblems(pointing(ref)), ref).toEqual([]);
    }
  });

  it('refuses a plain-name anchor and a $ref to one: pointers are the only reference form', () => {
    const document = pointing('#short');
    document.$defs.short.$anchor = 'short';
    expect(
      refProblems(document)
        .map((p) => p.instancePath)
        .sort(),
    ).toEqual(['/$defs/short/$anchor', '/properties/title/$ref']);
  });

  it('decodes a percent-encoded pointer before resolving it', () => {
    const document = pointing('#/$defs/a%20b');
    document.$defs['a b'] = { type: 'string' };
    expect(refProblems(document)).toEqual([]);
  });
});
