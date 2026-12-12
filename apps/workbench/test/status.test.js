// The top bar's status: is the settings form sound, and which locales are behind.
import { describe, expect, it } from 'vitest';

import { catalogsOf, problemsByField, statusPills } from '../src/status.js';

const schema = {
  properties: {
    a: { 'x-grout': { label: 'w.a.label', description: 'w.a.description' } },
  },
};
const files = {
  'form-schema.json': { text: JSON.stringify(schema), hash: '1' },
  'authoring/en.json': { text: '{"w.a.label": "A", "w.a.description": "About A"}', hash: '2' },
  'authoring/fr.json': { text: '{"w.a.label": "A"}', hash: '3' },
  'examples/default.json': { text: '{}', hash: '4' },
};

describe('statusPills', () => {
  it('says the settings are sound and names each locale that is behind', () => {
    expect(statusPills({ files, problems: {}, checks: { schema: [], examples: {} } })).toEqual([
      { tone: 'ok', text: 'Settings valid' },
      { tone: 'warn', text: 'fr: 1 missing' },
    ]);
  });

  it('counts problems, and a file it cannot read', () => {
    const pills = statusPills({
      files,
      problems: { 'form-schema.json': "Can't read form-schema.json: …" },
      checks: { schema: [{ file: 'form-schema.json', pointer: '', text: 'x' }], examples: {} },
    });
    expect(pills[0]).toEqual({ tone: 'bad', text: "form-schema.json can't be read" });
  });

  it('counts settings problems in plain words', () => {
    const checks = {
      schema: [
        { file: 'form-schema.json', pointer: '/properties/a', text: 'x' },
        { file: 'form-schema.json', pointer: '/properties/b', text: 'y' },
      ],
      examples: {},
    };
    expect(statusPills({ files, problems: {}, checks })[0]).toEqual({
      tone: 'bad',
      text: '2 problems in the settings',
    });
  });
});

describe('catalogsOf', () => {
  it('parses each authoring locale, skipping one it cannot read', () => {
    expect(catalogsOf({ ...files, 'authoring/de.json': { text: '{', hash: '5' } })).toEqual({
      en: { 'w.a.label': 'A', 'w.a.description': 'About A' },
      fr: { 'w.a.label': 'A' },
    });
  });
});

describe('problemsByField', () => {
  const rows = [
    { pointer: '/properties/a' },
    { pointer: '/properties/list' },
    { pointer: '/properties/list/items/properties/text' },
  ];

  it('gives each problem to the field whose pointer is the longest that contains it', () => {
    const one = { pointer: '/properties/a/x-grout/label', text: 'one' };
    const two = { pointer: '/properties/list/items/properties/text', text: 'two' };
    const three = { pointer: '/properties/list/minItems', text: 'three' };
    const top = { pointer: '', text: 'top' };
    expect(problemsByField(rows, [one, two, three, top])).toEqual({
      byField: {
        '/properties/a': [one],
        '/properties/list/items/properties/text': [two],
        '/properties/list': [three],
      },
      unplaced: [top],
    });
  });

  it('does not give /properties/ab to /properties/a', () => {
    const problem = { pointer: '/properties/ab', text: 'x' };
    expect(problemsByField(rows, [problem]).unplaced).toEqual([problem]);
  });
});
