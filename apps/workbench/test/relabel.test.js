// A renamed field's label keys follow it when they were made from its name.
import { describe, expect, it } from 'vitest';

import { relabelField } from '../src/model/schema-model.js';

const schema = (label, description) => `{
  "properties": {
    "claim": {
      "type": "string",
      "x-grout": { "label": "${label}", "description": "${description}", "field": "string" }
    }
  }
}
`;

describe('relabelField', () => {
  it('renames keys made from the old name, and says which', () => {
    const { text, renames } = relabelField(
      schema('w.statement.label', 'w.statement.description'),
      '/properties/claim',
      'statement',
      'claim',
    );
    expect(JSON.parse(text).properties.claim['x-grout']).toMatchObject({
      label: 'w.claim.label',
      description: 'w.claim.description',
    });
    expect(renames).toEqual([
      ['w.statement.label', 'w.claim.label'],
      ['w.statement.description', 'w.claim.description'],
    ]);
  });

  it('leaves keys that were not made from the name', () => {
    const before = schema('w.card.asset.label', 'w.card.asset.description');
    expect(relabelField(before, '/properties/claim', 'image', 'claim')).toEqual({
      text: before,
      renames: [],
    });
  });
});
