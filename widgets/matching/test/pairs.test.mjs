// webnubs-matching's pure rules: the pairs as authored, the shuffled answer bank, judging, and the
// key a stored record is made against.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAnswerBank, isMatch, readDistractors, readPairs, stateKeyFor } from '../src/pairs.js';

test('the bank holds every answer and distractor, in an order fixed by them', () => {
  const bank = buildAnswerBank(['Paris', 'Rome'], ['Oslo']);
  assert.deepEqual([...bank].sort(), ['Oslo', 'Paris', 'Rome']);
  assert.deepEqual(buildAnswerBank(['Paris', 'Rome'], ['Oslo']), bank);
});

test('changing a distractor or an answer can change the order; prompts are not an input', () => {
  const answers = ['Paris', 'Rome', 'Madrid', 'Oslo', 'Berlin'];
  const orders = new Set(
    ['Lisbon', 'Vienna', 'Prague', 'Dublin', 'Warsaw'].map((extra) =>
      JSON.stringify(buildAnswerBank(answers, [extra]).filter((a) => answers.includes(a))),
    ),
  );
  assert.ok(orders.size > 1, 'the distractors take part in the seed');
  assert.equal(buildAnswerBank.length, 2, 'the bank is built from answers and distractors only');
});

test('judging compares text after NFC, and case counts', () => {
  assert.equal(isMatch('París', 'París'), true);
  assert.equal(isMatch('paris', 'Paris'), false);
  assert.equal(isMatch('Paris', 'Paris'), true);
});

test('two pairs with the same answer: either entry is right for either prompt', () => {
  const answers = ['Paris', 'Paris'];
  const bank = buildAnswerBank(answers, []);
  for (const entry of [0, 1]) {
    for (const pair of [0, 1]) assert.equal(isMatch(bank[entry], answers[pair]), true);
  }
});

test('the pairs and distractors are read as own members only', () => {
  const inherited = Object.create({ prompt: 'x', answer: 'y' });
  const config = {
    pairs: [{ prompt: 'France', answer: 'Paris' }, inherited, 'nope'],
    distractors: [{ text: 'Oslo' }, Object.create({ text: 'Rome' }), { text: '' }],
  };
  assert.deepEqual(readPairs(config), [
    { prompt: 'France', answer: 'Paris' },
    { prompt: '', answer: '' },
    { prompt: '', answer: '' },
  ]);
  assert.deepEqual(readDistractors(config), ['Oslo']);
  assert.deepEqual(readPairs(null), []);
  assert.deepEqual(readDistractors({}), []);
});

test('the state key changes when answers swap between pairs, not when prompts change', () => {
  const bank = buildAnswerBank(['Paris', 'Rome'], []);
  assert.notEqual(stateKeyFor(['Paris', 'Rome'], bank), stateKeyFor(['Rome', 'Paris'], bank));
  assert.equal(stateKeyFor(['Paris', 'Rome'], bank), stateKeyFor(['Paris', 'Rome'], [...bank]));
});
