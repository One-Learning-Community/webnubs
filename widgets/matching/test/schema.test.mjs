// What the studio can author, and what the FORM dialect allows. The studio's repeat field edits
// the properties of an item OBJECT and renders nothing for a scalar item (F-75), so every repeat
// has object items.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const schema = JSON.parse(readFileSync(new URL('../form-schema.json', import.meta.url), 'utf8'));

function* walk(node, path = '#') {
  if (node === null || typeof node !== 'object') return;
  yield [path, node];
  for (const [key, value] of Object.entries(node)) yield* walk(value, `${path}/${key}`);
}

test('every repeat field has object items that allow nothing extra', () => {
  const repeats = [...walk(schema)].filter(([, node]) => node['x-grout']?.field === 'repeat');
  assert.deepEqual(repeats.map(([path]) => path).sort(), [
    '#/properties/distractors',
    '#/properties/pairs',
  ]);
  for (const [path, node] of repeats) {
    assert.equal(node.items?.type, 'object', `${path}'s items are objects`);
    assert.equal(node.items.additionalProperties, false, `${path}'s items allow nothing extra`);
    assert.ok(Object.keys(node.items.properties ?? {}).length > 0);
  }
});

test('every object allows nothing extra, and every required string is non-empty', () => {
  for (const [path, node] of walk(schema)) {
    if (node.type === 'object') assert.equal(node.additionalProperties, false, path);
    for (const name of node.required ?? []) {
      const property = node.properties[name];
      if (property.type === 'string') assert.equal(property.minLength, 1, `${path}/${name}`);
    }
  }
});

test('no pattern anywhere', () => {
  assert.equal(JSON.stringify(schema).includes('"pattern"'), false);
});

test('pairs are required, at least two, each {prompt, answer}', () => {
  assert.deepEqual(schema.required, ['pairs']);
  const pairs = schema.properties.pairs;
  assert.equal(pairs.minItems, 2);
  assert.deepEqual(pairs.items.required, ['prompt', 'answer']);
  assert.equal(pairs.items.properties.prompt['x-grout'].field, 'markdown-inline');
  assert.equal(pairs.items.properties.answer['x-grout'].field, 'string');
});

test('a distractor is {text}', () => {
  const item = schema.properties.distractors.items;
  assert.deepEqual(item.required, ['text']);
  assert.equal(item.properties.text.type, 'string');
});
