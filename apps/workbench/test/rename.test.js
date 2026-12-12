// A rename is worked out in full before anything is written: the schema and every catalog
// change together, or none of them does.
import { describe, expect, it } from 'vitest';

import { planRename } from '../src/model/rename.js';

const schema = `{
  "properties": {
    "statement": {
      "type": "string",
      "x-grout": { "label": "w.statement.label", "field": "string" }
    }
  },
  "required": ["statement"]
}
`;

describe('planRename', () => {
  it('renames the field, its label key, and the key in every locale that has it', () => {
    const plan = planRename(
      schema,
      {
        en: '{\n  "w.statement.label": "Statement"\n}\n',
        fr: '{\n  "w.statement.label": "Énoncé"\n}\n',
        de: '{}\n',
      },
      '/properties/statement',
      'claim',
    );
    const doc = JSON.parse(plan.schema);
    expect(doc.properties.claim['x-grout'].label).toBe('w.claim.label');
    expect(doc.required).toEqual(['claim']);
    expect(plan.pointer).toBe('/properties/claim');
    expect(plan.catalogs).toEqual({
      en: '{\n  "w.claim.label": "Statement"\n}\n',
      fr: '{\n  "w.claim.label": "Énoncé"\n}\n',
    });
  });

  it('refuses when a catalog already has the new key, naming the locale', () => {
    expect(() =>
      planRename(
        schema,
        { en: '{\n  "w.statement.label": "Statement",\n  "w.claim.label": "Old"\n}\n' },
        '/properties/statement',
        'claim',
      ),
    ).toThrow(/en\.json already has "w\.claim\.label"/);
  });

  it('refuses when a catalog is not valid JSON, naming the locale', () => {
    expect(() =>
      planRename(schema, { fr: '{\n  "w.statement.label": ' }, '/properties/statement', 'claim'),
    ).toThrow(/fr\.json isn't valid JSON/);
  });

  it('leaves an unchanged rename as no change', () => {
    const plan = planRename(schema, { en: '{}\n' }, '/properties/statement', 'statement');
    expect(plan).toEqual({ schema, catalogs: {}, pointer: '/properties/statement' });
  });
});
