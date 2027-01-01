// Labels and help text per locale: which keys the schema needs, which each locale file lacks or
// carries for nothing, and edits that keep each file's formatting.
import { describe, expect, it } from 'vitest';

import { labelKeys, localeReport, setLabel } from '../src/model/labels.js';

const SCHEMA = {
  properties: {
    statement: { 'x-grout': { label: 'w.statement.label', description: 'w.statement.help' } },
    rows: {
      items: { properties: { text: { 'x-grout': { label: 'w.rows.text.label' } } } },
      'x-grout': { label: 'w.rows.label' },
    },
  },
};

describe('labelKeys', () => {
  it('collects every label and description key, nested ones included', () => {
    expect(labelKeys(SCHEMA)).toEqual([
      'w.rows.label',
      'w.rows.text.label',
      'w.statement.help',
      'w.statement.label',
    ]);
  });
});

describe('a rule with a sentence of its own', () => {
  it('uses its key, so no locale is told the key is for nothing', () => {
    const schema = {
      ...SCHEMA,
      allOf: [
        {
          properties: {
            rows: { contains: {}, 'x-grout': { messages: { contains: 'w.rows.one' } } },
          },
        },
      ],
    };
    expect(labelKeys(schema)).toContain('w.rows.one');
    expect(localeReport(schema, { en: { 'w.rows.one': 'Mark one.' } }).en.unused).toEqual([]);
  });
});

describe('localeReport', () => {
  it('lists, per locale, the keys it lacks and the keys no field uses', () => {
    const report = localeReport(SCHEMA, {
      en: {
        'w.statement.label': 'Statement',
        'w.statement.help': 'Help',
        'w.rows.label': 'Rows',
        'w.rows.text.label': 'Text',
      },
      fr: { 'w.statement.label': 'Énoncé', 'w.old.label': 'Ancien' },
    });
    expect(report).toEqual({
      en: { missing: [], unused: [] },
      fr: {
        missing: ['w.rows.label', 'w.rows.text.label', 'w.statement.help'],
        unused: ['w.old.label'],
      },
    });
  });
});

describe('setLabel', () => {
  it('sets one entry and keeps the blank lines between groups', () => {
    const text = '{\n  "w.a.label": "A",\n\n  "w.b.label": "B"\n}\n';
    expect(setLabel(text, 'w.b.label', 'Bee')).toBe(
      '{\n  "w.a.label": "A",\n\n  "w.b.label": "Bee"\n}\n',
    );
  });

  it('with an empty value, removes the entry', () => {
    expect(JSON.parse(setLabel('{\n  "w.a.label": "A"\n}\n', 'w.a.label', ''))).toEqual({});
  });
});
