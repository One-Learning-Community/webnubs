// Edits that change one value and leave every other byte of the file alone. The files are the
// developer's: one-line arrays, blank lines between groups, `$comment`s and keywords the
// workbench has no control for all survive.
import { describe, expect, it } from 'vitest';

import { removeAt, renameKey, setAt } from '../src/model/json-edit.js';

const SCHEMA = `{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "configVersion": 1,
  "type": "object",
  "required": ["statement", "answer"],

  "properties": {
    "statement": {
      "$comment": "Kept as written.",
      "type": "string",
      "minLength": 1,
      "x-grout": { "label": "w.statement.label", "field": "string", "order": 10 }
    },
    "answer": {
      "type": "string",
      "enum": ["fact", "opinion"],
      "x-grout": { "label": "w.answer.label", "field": "enum", "order": 20 }
    }
  },
  "if": { "properties": { "answer": { "const": "fact" } } },
  "then": { "required": ["statement"] }
}
`;

/** Lines of `after` that are not in `before`, and the reverse. */
function changedLines(before, after) {
  const a = before.split('\n');
  const b = after.split('\n');
  return {
    added: b.filter((line) => !a.includes(line)),
    removed: a.filter((line) => !b.includes(line)),
  };
}

describe('setAt', () => {
  it('changes only the line holding the value', () => {
    const after = setAt(SCHEMA, ['properties', 'statement', 'minLength'], 3);
    expect(changedLines(SCHEMA, after)).toEqual({
      added: ['      "minLength": 3,'],
      removed: ['      "minLength": 1,'],
    });
  });

  it('adds a key and keeps the one-line arrays, the blank line, $comment and if/then', () => {
    const after = setAt(SCHEMA, ['properties', 'statement', 'maxLength'], 200);
    // The one line that changes is the old last property's, which gains the comma before the
    // new one; the new key is the only other line.
    const xGrout =
      '      "x-grout": { "label": "w.statement.label", "field": "string", "order": 10 }';
    expect(changedLines(SCHEMA, after)).toEqual({
      added: [`${xGrout},`, '      "maxLength": 200'],
      removed: [xGrout],
    });
    expect(after).toContain('"required": ["statement", "answer"],\n\n  "properties"');
    expect(after).toContain('"$comment": "Kept as written."');
    expect(after).toContain('"if": { "properties": { "answer": { "const": "fact" } } }');
    expect(JSON.parse(after).properties.statement.maxLength).toBe(200);
  });

  it('keeps a tab-indented file tabbed', () => {
    const tabbed = '{\n\t"a": 1\n}\n';
    expect(setAt(tabbed, ['b'], 2)).toBe('{\n\t"a": 1,\n\t"b": 2\n}\n');
  });
});

describe('removeAt', () => {
  it('removes one key and keeps everything else', () => {
    const after = removeAt(SCHEMA, ['properties', 'statement', 'minLength']);
    expect(changedLines(SCHEMA, after).removed).toEqual(['      "minLength": 1,']);
    expect(JSON.parse(after).properties.statement.minLength).toBeUndefined();
  });

  it('is a no-op for a key that is not there', () => {
    expect(removeAt(SCHEMA, ['properties', 'statement', 'maxLength'])).toBe(SCHEMA);
  });
});

describe('renameKey', () => {
  it('renames in place, keeping the property where it was', () => {
    const after = renameKey(SCHEMA, ['properties'], 'statement', 'claim');
    expect(Object.keys(JSON.parse(after).properties)).toEqual(['claim', 'answer']);
    expect(changedLines(SCHEMA, after)).toEqual({
      added: ['    "claim": {'],
      removed: ['    "statement": {'],
    });
  });

  it('refuses to rename onto a key that exists', () => {
    expect(() => renameKey(SCHEMA, ['properties'], 'statement', 'answer')).toThrow(
      /already has "answer"/,
    );
  });

  it('refuses a key that is not there', () => {
    expect(() => renameKey(SCHEMA, ['properties'], 'nope', 'other')).toThrow(/no "nope"/);
  });
});
