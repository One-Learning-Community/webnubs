// What the studio can author. Its repeat field renders an editor for each property of an item
// OBJECT and nothing for a scalar item, so a repeat of plain strings is valid schema that no
// author can fill in (found in the 2026-09-29 walk). Every repeat here has object items.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const schema = JSON.parse(readFileSync(new URL('../form-schema.json', import.meta.url), 'utf8'));

test('every repeat field has object items with editable properties', () => {
  const repeats = Object.entries(schema.properties).filter(
    ([, property]) => property['x-grout']?.field === 'repeat',
  );
  assert.ok(repeats.length > 0, 'the schema has a repeat, so this is not vacuous');
  for (const [name, property] of repeats) {
    assert.equal(property.items?.type, 'object', `${name}'s items are objects`);
    assert.ok(
      Object.keys(property.items.properties ?? {}).length > 0,
      `${name}'s items have properties`,
    );
  }
});

test('a distractor is {word}, required and non-empty', () => {
  const item = schema.properties.distractors.items;
  assert.deepEqual(item.required, ['word']);
  assert.equal(item.additionalProperties, false);
  assert.equal(item.properties.word.type, 'string');
  assert.equal(item.properties.word.minLength, 1);
});
