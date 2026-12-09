// webnubs-matching's stored record: `./attempts`' payload inside `./state`'s envelope, decoded
// against the pairs and bank now configured.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATE_VERSION, decodeState, encodeState } from '../src/state.js';

const context = { pairCount: 2, bankSize: 3, key: 'k' };
const model = { responses: [2, null], attempts: 1, checked: false, best: null, key: 'k' };

test('a record round-trips, and an empty slot is null', () => {
  const record = encodeState(model);
  assert.equal(record.stateVersion, STATE_VERSION);
  const decoded = decodeState(JSON.parse(JSON.stringify(record)), context);
  assert.equal(decoded.discarded, false);
  assert.deepEqual(decoded.model, model);
});

for (const [name, change] of [
  ['another key', { key: 'other' }],
  ['a different count', { responses: [2] }],
  ['an index outside the bank', { responses: [3, null] }],
  ['a string response', { responses: ['Paris', null] }],
  ['a negative index', { responses: [-1, null] }],
]) {
  test(`a record with ${name} is discarded`, () => {
    const decoded = decodeState(encodeState({ ...model, ...change }), context);
    assert.equal(decoded.discarded, true);
  });
}

test('a record of another version or shape is discarded', () => {
  assert.equal(decodeState({ stateVersion: 2, payload: model }, context).discarded, true);
  assert.equal(decodeState('nope', context).discarded, true);
});
