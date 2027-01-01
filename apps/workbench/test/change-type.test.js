// Changing a field's type: the new type's shape, the rules the new type still has, and
// everything else (labels, order, $comment) kept.
import { describe, expect, it } from 'vitest';

import { changeFieldType } from '../src/model/schema-model.js';

const BASE = `{
  "type": "object",
  "properties": {
    "note": {
      "$comment": "Kept.",
      "type": "string",
      "minLength": 1,
      "maxLength": 80,
      "x-grout": { "label": "w.note.label", "field": "text", "order": 10 }
    }
  }
}
`;

const note = (text) => JSON.parse(text).properties.note;

describe('changeFieldType', () => {
  it('to a number: number type, text rules dropped, the rest kept', () => {
    expect(note(changeFieldType(BASE, '/properties/note', 'number'))).toEqual({
      $comment: 'Kept.',
      type: 'number',
      'x-grout': { label: 'w.note.label', field: 'number', order: 10 },
    });
  });

  it('drops a rule’s own sentence with the rule', () => {
    const doc = JSON.parse(BASE);
    doc.properties.note['x-grout'].messages = { maxLength: 'w.note.long' };
    const text = JSON.stringify(doc);
    expect(note(changeFieldType(text, '/properties/note', 'number'))['x-grout']).not.toHaveProperty(
      'messages',
    );
    expect(note(changeFieldType(text, '/properties/note', 'markdown'))['x-grout'].messages).toEqual(
      {
        maxLength: 'w.note.long',
      },
    );
  });

  it('between text kinds: the rules carry over', () => {
    const after = note(changeFieldType(BASE, '/properties/note', 'markdown'));
    expect(after.minLength).toBe(1);
    expect(after.maxLength).toBe(80);
    expect(after['x-grout'].field).toBe('markdown');
  });

  it('to an enum: string type with starter choices', () => {
    const after = note(changeFieldType(BASE, '/properties/note', 'enum'));
    expect(after.type).toBe('string');
    expect(after.enum).toEqual(['first', 'second']);
    expect(after.minLength).toBeUndefined();
  });

  it('to a url: a uri format', () => {
    expect(note(changeFieldType(BASE, '/properties/note', 'url')).format).toBe('uri');
  });

  it('to a group: an object with no fields yet', () => {
    const after = note(changeFieldType(BASE, '/properties/note', 'group'));
    expect(after).toMatchObject({ type: 'object', additionalProperties: false, properties: {} });
  });

  it('refuses a type outside the twelve', () => {
    expect(() => changeFieldType(BASE, '/properties/note', 'date')).toThrow(/date/);
  });
});
