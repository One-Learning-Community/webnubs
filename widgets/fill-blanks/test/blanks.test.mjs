// The passage's blank markers, answer matching and the word bank: pure rules, tested in node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBank, matches, normalise, parsePassage, seededShuffle } from '../src/blanks.js';

test('a passage splits into text segments and numbered blanks', () => {
  const parsed = parsePassage('The capital of France is {{Paris|paris}}, on the {{Seine}}.');
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.segments, [
    { kind: 'text', text: 'The capital of France is ' },
    { kind: 'blank', index: 0, answers: ['Paris', 'paris'] },
    { kind: 'text', text: ', on the ' },
    { kind: 'blank', index: 1, answers: ['Seine'] },
    { kind: 'text', text: '.' },
  ]);
  assert.deepEqual(parsed.blanks, [['Paris', 'paris'], ['Seine']]);
});

test('adjacent blanks and a passage that is only a blank produce no empty text segments', () => {
  assert.deepEqual(parsePassage('{{a}}{{b}}').segments, [
    { kind: 'blank', index: 0, answers: ['a'] },
    { kind: 'blank', index: 1, answers: ['b'] },
  ]);
  assert.deepEqual(parsePassage('{{a}}').segments, [{ kind: 'blank', index: 0, answers: ['a'] }]);
});

test('alternatives are trimmed, empty ones dropped, and marker contents are plain text', () => {
  assert.deepEqual(parsePassage('{{ Paris | |paris }}').blanks, [['Paris', 'paris']]);
  assert.deepEqual(parsePassage('{{*bold*}}').blanks, [['*bold*']]);
  // `\|` is not an escape inside a marker (a documented limit): it splits.
  assert.deepEqual(parsePassage('{{a\\|b}}').blanks, [['a\\', 'b']]);
});

test('\\{{ is a literal {{ in the text', () => {
  const parsed = parsePassage('Write \\{{ here: {{x}}');
  assert.deepEqual(parsed.segments[0], { kind: 'text', text: 'Write {{ here: ' });
});

test('invalid passages say why', () => {
  assert.deepEqual(parsePassage('No blanks at all.'), { ok: false, reason: 'no-blanks' });
  assert.deepEqual(parsePassage('Open {{Paris and never closed'), {
    ok: false,
    reason: 'unclosed',
  });
  assert.deepEqual(parsePassage('Empty {{ | }} blank'), { ok: false, reason: 'empty-blank' });
  assert.deepEqual(parsePassage('Empty {{}} blank'), { ok: false, reason: 'empty-blank' });
});

test('normalise: NFC, trim, collapse whitespace, fold case unless caseSensitive', () => {
  assert.equal(normalise('  Montréal  ', { caseSensitive: true }), 'Montréal');
  assert.equal(normalise('New \t  York', { caseSensitive: false }), 'new york');
  assert.equal(normalise('NaCl', { caseSensitive: true }), 'NaCl');
});

test('matches: forgiving by default, accents always count, empty never matches', () => {
  assert.equal(matches('  paris ', ['Paris'], { caseSensitive: false }), true);
  assert.equal(matches('paris', ['Paris'], { caseSensitive: true }), false);
  assert.equal(matches('Montreal', ['Montréal'], { caseSensitive: false }), false);
  assert.equal(matches('Lutetia', ['Paris', 'Lutetia'], { caseSensitive: false }), true);
  assert.equal(matches('   ', ['Paris'], { caseSensitive: false }), false);
});

test("the bank takes only each blank's first answer, plus distractors, in a stable order", () => {
  const blanks = [['Paris', 'paris', 'Lutetia'], ['Seine'], ['the'], ['the']];
  const bank = buildBank(blanks, ['Loire'], 'seed text');
  assert.deepEqual([...bank].sort(), ['Loire', 'Paris', 'Seine', 'the', 'the']);
  assert.ok(!bank.includes('Lutetia') && !bank.includes('paris'));
  assert.deepEqual(buildBank(blanks, ['Loire'], 'seed text'), bank, 'deterministic');
});

test('seededShuffle is a permutation and depends on the seed', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const one = seededShuffle(items, 'one');
  assert.deepEqual([...one].sort(), items);
  assert.notDeepEqual(seededShuffle(items, 'one'), seededShuffle(items, 'two'));
  assert.deepEqual(items, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], 'input untouched');
});
