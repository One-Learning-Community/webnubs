// The form-schema model: the field list the Form tab shows, and the edits it makes. Every edit
// is text in, text out, through json-edit, so the developer's formatting survives.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  RULES_BY_FIELD,
  addField,
  keptAsWritten,
  labelPrefix,
  listFields,
  moveField,
  removeField,
  renameField,
  setRequired,
  setRule,
} from '../src/model/schema-model.js';

const read = (rel) => readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8');

const BASE = `{
  "configVersion": 1,
  "type": "object",
  "additionalProperties": false,
  "required": ["statement"],
  "properties": {
    "statement": {
      "type": "string",
      "minLength": 1,
      "x-grout": { "label": "acme-w.statement.label", "field": "markdown-inline", "order": 10 }
    },
    "answer": {
      "type": "string",
      "enum": ["fact", "opinion"],
      "x-grout": { "label": "acme-w.answer.label", "field": "enum", "order": 20 }
    }
  }
}
`;

const keys = (text) => listFields(JSON.parse(text)).map((row) => row.key);

describe('listFields', () => {
  it('lists top-level fields by order, with type, depth and required', () => {
    expect(listFields(JSON.parse(BASE))).toEqual([
      {
        pointer: '/properties/statement',
        path: ['properties', 'statement'],
        key: 'statement',
        field: 'markdown-inline',
        depth: 0,
        order: 10,
        required: true,
        parentPointer: '',
      },
      {
        pointer: '/properties/answer',
        path: ['properties', 'answer'],
        key: 'answer',
        field: 'enum',
        depth: 0,
        order: 20,
        required: false,
        parentPointer: '',
      },
    ]);
  });

  it("follows a repeat's items and $defs references", () => {
    const rows = listFields(JSON.parse(read('widgets/mcq/form-schema.json')));
    const options = rows.find((row) => row.key === 'options');
    expect(options.field).toBe('repeat');
    const children = rows.filter((row) => row.parentPointer === options.pointer);
    expect(children.map((row) => row.key)).toEqual(['id', 'label', 'correct']);
    expect(children.every((row) => row.depth === 1)).toBe(true);
  });

  it('escapes / and ~ in pointers', () => {
    const text = setAt('a/b~c');
    expect(listFields(JSON.parse(text)).at(-1).pointer).toBe('/properties/a~1b~0c');
  });
});

/** BASE with one extra field under a key that needs escaping. */
function setAt(key) {
  return addField(BASE, '', { key, field: 'string' }, 'acme-w');
}

describe('addField', () => {
  it('appends a field with the next order, a label key and nothing required', () => {
    const after = addField(BASE, '', { key: 'explanation', field: 'markdown' }, 'acme-w');
    const added = JSON.parse(after).properties.explanation;
    expect(added).toEqual({
      type: 'string',
      'x-grout': {
        label: 'acme-w.explanation.label',
        description: 'acme-w.explanation.description',
        field: 'markdown',
        order: 30,
      },
    });
    expect(keys(after)).toEqual(['statement', 'answer', 'explanation']);
  });

  it('adds inside a repeat under its items', () => {
    const withList = addField(BASE, '', { key: 'rows', field: 'repeat' }, 'acme-w');
    const after = addField(
      withList,
      '/properties/rows',
      { key: 'text', field: 'string' },
      'acme-w',
    );
    const rows = JSON.parse(after).properties.rows;
    expect(rows.items.properties.text['x-grout'].label).toBe('acme-w.rows.text.label');
  });

  it('refuses a duplicate key', () => {
    expect(() => addField(BASE, '', { key: 'answer', field: 'string' }, 'acme-w')).toThrow(
      /already has a field called "answer"/,
    );
  });

  it('refuses an empty key', () => {
    expect(() => addField(BASE, '', { key: '  ', field: 'string' }, 'acme-w')).toThrow(
      /needs a name/,
    );
  });

  it('refuses a type outside the twelve', () => {
    expect(() => addField(BASE, '', { key: 'x', field: 'date' }, 'acme-w')).toThrow(/date/);
  });
});

describe('setRequired', () => {
  it('adds minLength 1 to a required text field that has none', () => {
    const withField = addField(BASE, '', { key: 'note', field: 'text' }, 'acme-w');
    const after = setRequired(withField, '/properties/note', true);
    const doc = JSON.parse(after);
    expect(doc.required).toEqual(['statement', 'note']);
    expect(doc.properties.note.minLength).toBe(1);
  });

  it('adds no minLength to a required enum: its choices already rule out ""', () => {
    const doc = JSON.parse(setRequired(BASE, '/properties/answer', true));
    expect(doc.required).toEqual(['statement', 'answer']);
    expect(doc.properties.answer.minLength).toBeUndefined();
  });

  it('removes a key from required and leaves minLength alone', () => {
    const doc = JSON.parse(setRequired(BASE, '/properties/statement', false));
    expect(doc.required).toEqual([]);
    expect(doc.properties.statement.minLength).toBe(1);
  });
});

describe('renameField', () => {
  it('renames the property and its required entry', () => {
    const doc = JSON.parse(renameField(BASE, '/properties/statement', 'claim'));
    expect(Object.keys(doc.properties)).toEqual(['claim', 'answer']);
    expect(doc.required).toEqual(['claim']);
  });

  it('refuses a name a sibling has', () => {
    expect(() => renameField(BASE, '/properties/statement', 'answer')).toThrow(/already/);
  });
});

describe('moveField and removeField', () => {
  it('moving down swaps order with the next sibling', () => {
    expect(keys(moveField(BASE, '/properties/statement', 1))).toEqual(['answer', 'statement']);
  });

  it('moving the first field up changes nothing', () => {
    expect(moveField(BASE, '/properties/statement', -1)).toBe(BASE);
  });

  it('removing takes the field and its required entry', () => {
    const doc = JSON.parse(removeField(BASE, '/properties/statement'));
    expect(Object.keys(doc.properties)).toEqual(['answer']);
    expect(doc.required).toEqual([]);
  });
});

describe('rules', () => {
  it('setRule sets and, with undefined, removes a keyword', () => {
    const set = setRule(BASE, '/properties/statement', 'maxLength', 80);
    expect(JSON.parse(set).properties.statement.maxLength).toBe(80);
    const unset = setRule(set, '/properties/statement', 'maxLength', undefined);
    expect(JSON.parse(unset).properties.statement.maxLength).toBeUndefined();
  });

  it('setRule takes a rule’s own sentence away with the rule, and leaves the others', () => {
    const at = '/properties/statement';
    const annotation = (text) => JSON.parse(text).properties.statement['x-grout'];
    const doc = JSON.parse(BASE);
    Object.assign(doc.properties.statement, { minLength: 2, maxLength: 80 });
    doc.properties.statement['x-grout'].messages = { minLength: 'w.short', maxLength: 'w.long' };
    const one = setRule(JSON.stringify(doc), at, 'maxLength', undefined);
    expect(annotation(one).messages).toEqual({ minLength: 'w.short' });
    expect(annotation(setRule(one, at, 'minLength', undefined))).not.toHaveProperty('messages');
  });

  it('has controls for every one of the twelve field types', () => {
    expect(Object.keys(RULES_BY_FIELD).sort()).toEqual(
      [
        'asset-ref',
        'boolean',
        'custom',
        'enum',
        'group',
        'markdown',
        'markdown-inline',
        'number',
        'repeat',
        'string',
        'text',
        'url',
      ].sort(),
    );
  });

  it('keptAsWritten lists what the editor has no control for', () => {
    const subschema = {
      $comment: 'note',
      type: 'string',
      minLength: 1,
      if: {},
      'x-grout': { label: 'k', field: 'string' },
    };
    expect(keptAsWritten(subschema, 'string')).toEqual(['$comment', 'if']);
  });
});

describe('labelPrefix', () => {
  it("reads the catalog prefix the schema's labels already use", () => {
    expect(labelPrefix(JSON.parse(read('widgets/mcq/form-schema.json')), 'fallback')).toBe('mcq');
  });

  it('falls back when the schema has no labels yet', () => {
    expect(labelPrefix({ properties: {} }, 'acme-new')).toBe('acme-new');
  });
});

describe('$ref', () => {
  const SHARED = `{
  "type": "object",
  "$defs": { "t": { "type": "string", "x-grout": { "label": "w.t.label", "field": "string" } } },
  "properties": {
    "a": { "$ref": "#/$defs/t" },
    "b": { "$ref": "#/$defs/t" }
  }
}
`;

  it('gives two fields that share a definition their own pointers', () => {
    const rows = listFields(JSON.parse(SHARED));
    expect(rows.map((row) => row.pointer)).toEqual(['/properties/a', '/properties/b']);
    expect(rows.every((row) => row.path.join('/') === '$defs/t')).toBe(true);
  });

  it('removes and renames the field asked for, not the first one sharing its definition', () => {
    expect(Object.keys(JSON.parse(removeField(SHARED, '/properties/b')).properties)).toEqual(['a']);
    expect(Object.keys(JSON.parse(renameField(SHARED, '/properties/b', 'c')).properties)).toEqual([
      'a',
      'c',
    ]);
  });

  it('stops at a definition that refers back to itself', () => {
    const recursive = {
      type: 'object',
      $defs: {
        node: {
          type: 'object',
          'x-grout': { label: 'w.node.label', field: 'group' },
          properties: { child: { $ref: '#/$defs/node' } },
        },
      },
      properties: { root: { $ref: '#/$defs/node' } },
    };
    expect(listFields(recursive).map((row) => row.pointer)).toEqual([
      '/properties/root',
      '/properties/root/properties/child',
    ]);
  });
});
