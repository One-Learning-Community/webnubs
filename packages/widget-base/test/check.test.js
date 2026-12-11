// The config check a widget answers a host with (LIFECYCLE-027..030), and that its own render
// gate is built from. No DOM and no element: the check is asked before either exists.
import { describe, expect, it } from 'vitest';
import { createConfigCheck } from '../src/check.js';

const schema = {
  type: 'object',
  required: ['prompt'],
  properties: {
    prompt: { type: 'string', minLength: 1 },
    image: { type: 'string', 'x-grout': { field: 'asset' } },
    items: { type: 'array', items: { type: 'string' } },
  },
};

/** A stand-in for @webnubs/content-validate's `validate`, in its verdict shape. */
function validate(config) {
  const errors = [];
  if (typeof config?.prompt !== 'string') {
    errors.push({
      instancePath: '/prompt',
      keyword: 'type',
      value: config?.prompt,
      message: 'expected string',
    });
  } else if (config.prompt === '') {
    errors.push({
      instancePath: '/prompt',
      keyword: 'minLength',
      value: '',
      message: 'must not be empty',
    });
  }
  return { valid: errors.length === 0, errors };
}

const catalog = {
  'acme-tally.check.empty': 'Add at least two items.',
  'acme-tally.check.items.duplicate': 'Item {n} repeats an earlier one.',
};

const base = { name: 'acme-tally', schema, validate, catalog };

describe('createConfigCheck', () => {
  it('accepts a config the schema accepts', () => {
    expect(createConfigCheck(base)({ prompt: 'Count' })).toEqual([]);
  });

  it('reports a schema error at its pointer', () => {
    const problems = createConfigCheck(base)({ prompt: '' });
    expect(problems).toHaveLength(1);
    expect(problems[0].pointer).toBe('/prompt');
    expect(problems[0].message).toEqual(expect.any(String));
    expect(problems[0].message).not.toBe('');
  });

  it('reports a missing config at the root', () => {
    for (const config of [null, undefined]) {
      expect(createConfigCheck(base)(config)).toEqual([
        { pointer: '', message: expect.stringMatching(/\S/) },
      ]);
    }
  });

  it('accepts a missing config for a widget that shows its activity without one', () => {
    const check = createConfigCheck({ ...base, unconfigured: 'ready' });
    expect(check(null)).toEqual([]);
    expect(check(undefined)).toEqual([]);
  });

  it('drops schema errors the widget leaves to the host', () => {
    const judged = (config) => ({
      valid: false,
      errors: [
        { instancePath: '/image', keyword: 'asset-ref', value: 'x', message: 'unresolved' },
        ...(validate(config, schema).errors ?? []),
      ],
    });
    const check = createConfigCheck({
      ...base,
      validate: judged,
      hostDecidedKeywords: ['asset-ref'],
    });
    expect(check({ prompt: 'Count' })).toEqual([]);
    expect(check({ prompt: '' }).map((p) => p.pointer)).toEqual(['/prompt']);
  });

  it('reports empty content once, at the widget pointer, before the schema', () => {
    const check = createConfigCheck({
      ...base,
      empty: (config) => (config.items ?? []).length < 2,
      emptyPointer: '/items',
    });
    expect(check({ prompt: '', items: [] })).toEqual([
      { pointer: '/items', message: 'Add at least two items.' },
    ]);
  });

  it('resolves extra checks through the catalog with values', () => {
    const check = createConfigCheck({
      ...base,
      extraChecks: () => [{ pointer: '/items/1', key: 'check.items.duplicate', values: { n: 2 } }],
    });
    expect(check({ prompt: 'Count', items: ['a', 'a'] })).toEqual([
      { pointer: '/items/1', message: 'Item 2 repeats an earlier one.' },
    ]);
  });

  it('runs extra checks only once the schema passes', () => {
    let called = 0;
    const check = createConfigCheck({
      ...base,
      extraChecks: () => {
        called += 1;
        return [];
      },
    });
    check({ prompt: 3 });
    expect(called).toBe(0);
  });

  it('reports an extra check that throws as one problem', () => {
    const check = createConfigCheck({
      ...base,
      extraChecks: () => {
        throw new Error('boom');
      },
    });
    expect(check({ prompt: 'Count' })).toEqual([
      { pointer: '', message: expect.stringMatching(/\S/) },
    ]);
  });

  it('reports an old-style verdict with no errors as one problem at the root', () => {
    const check = createConfigCheck({ ...base, validate: () => ({ valid: false }) });
    expect(check({ prompt: 'Count' })).toEqual([
      { pointer: '', message: expect.stringMatching(/\S/) },
    ]);
  });

  it('accepts any config when there is no schema', () => {
    expect(createConfigCheck({ name: 'acme-tally' })({})).toEqual([]);
  });
});
