// webnubs-fill-blanks' stored record: strict, and discarded whole when it cannot be what this
// passage and presentation produce.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeState, encodeState } from '../src/state.js';

const typed = { blankCount: 2, presentation: 'typed', bankSize: 0, key: 'K' };
const bank = { blankCount: 2, presentation: 'word-bank', bankSize: 3, key: 'K' };
const record = (payload) => ({ stateVersion: 1, payload: { key: 'K', ...payload } });

test('round trip, typed and word-bank', () => {
  const t = { responses: ['Paris', null], attempts: 1, checked: false, best: null, key: 'K' };
  assert.deepEqual(decodeState(encodeState(t), typed), { discarded: false, model: t });
  const w = { responses: [2, 0], attempts: 2, checked: true, best: 0.5, key: 'K' };
  assert.deepEqual(decodeState(encodeState(w), bank), { discarded: false, model: w });
});

test('a blank-count change discards (the passage was edited)', () => {
  const r = record({ responses: ['a'], attempts: 1, checked: false, best: null });
  assert.equal(decodeState(r, typed).discarded, true);
});

test('responses of the wrong kind for the presentation, or outside the bank, discard', () => {
  const base = { attempts: 1, checked: false, best: null };
  assert.equal(decodeState(record({ ...base, responses: [0, 1] }), typed).discarded, true);
  assert.equal(decodeState(record({ ...base, responses: ['a', null] }), bank).discarded, true);
  assert.equal(decodeState(record({ ...base, responses: [3, null] }), bank).discarded, true);
  assert.equal(decodeState(record({ ...base, responses: [1.5, null] }), bank).discarded, true);
});

test('impossible combinations and unknown shapes discard', () => {
  const responses = ['a', 'b'];
  assert.equal(
    decodeState(record({ responses, attempts: 0, checked: false, best: null }), typed).discarded,
    true,
  );
  assert.equal(
    decodeState(record({ responses, attempts: 1, checked: true, best: null }), typed).discarded,
    true,
  );
  assert.equal(
    decodeState(record({ responses, attempts: 1, checked: false, best: 2 }), typed).discarded,
    true,
  );
  assert.equal(
    decodeState(record({ responses, attempts: 1, checked: false, best: null, extra: 1 }), typed)
      .discarded,
    true,
  );
  assert.equal(decodeState({ stateVersion: 2, payload: {} }, typed).reason, 'unknown-version');
});

test('a record made for other answers or another bank (another key) discards', () => {
  const r = {
    stateVersion: 1,
    payload: { responses: [0, 1], attempts: 1, checked: false, best: null, key: 'OLD' },
  };
  assert.equal(decodeState(r, bank).discarded, true);
});
