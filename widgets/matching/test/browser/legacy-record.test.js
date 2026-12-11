// A record a learner saved before the widget core still restores. Each record is built with the
// encoder in `src/state.js` (unchanged by the core), seeded into the recording host, and the
// visible state is read off the mounted element: what each slot holds, the verdict, the marks,
// the attempt counter and whether Try again is offered. A record that cannot be read is
// discarded, reported once, and leaves a clean activity.

import { afterEach, describe, expect, test, vi } from 'vitest';
import { buildAnswerBank, stateKeyFor } from '../../src/pairs.js';
import { encodeState } from '../../src/state.js';
import { DISCARD_EVENT, PAIRS, mount, one, recordingHost, slots, teardown } from './fixture.js';

afterEach(teardown);

const ANSWERS = PAIRS.pairs.map((pair) => pair.answer);
const bank = buildAnswerBank(
  ANSWERS,
  PAIRS.distractors.map((item) => item.text),
);
const KEY = stateKeyFor(ANSWERS, bank);
const entry = (word) => bank.indexOf(word);

const model = (overrides) => ({
  responses: [null, null, null],
  attempts: 1,
  checked: false,
  best: null,
  key: KEY,
  ...overrides,
});

const marks = (element) =>
  [...element.renderRoot.querySelectorAll('.mark')].map((mark) =>
    mark.textContent.replace(/\s+/g, ' ').trim(),
  );
const summary = (element) => one(element, '.summary')?.textContent.trim();
const counter = (element) => one(element, '.attempts')?.textContent.trim();
const values = (element) => slots(element).map((select) => select.value);

describe('records the widget has saved', () => {
  test('two slots chosen and nothing checked: the choices are back, the bank marks them used', async () => {
    recordingHost({
      stored: encodeState(model({ responses: [entry('Paris'), null, entry('Oslo')] })),
    });
    const element = await mount(PAIRS);
    expect(values(element)).toEqual([String(entry('Paris')), '', String(entry('Oslo'))]);
    const used = [...element.renderRoot.querySelectorAll('.bank li.used')].map(
      (item) => item.dataset.word,
    );
    expect(used.sort()).toEqual(['Oslo', 'Paris']);
    expect(one(element, '.check')).not.toBeNull();
    expect(one(element, '.summary')).toBeNull();
    expect(marks(element)).toEqual([]);
  });

  test('a checked attempt with attempts left: marks, verdict and Try again, on attempt 2', async () => {
    recordingHost({
      stored: encodeState(
        model({
          responses: [entry('Paris'), entry('Madrid'), null],
          attempts: 2,
          checked: true,
          best: 1 / 3,
        }),
      ),
    });
    const element = await mount({ ...PAIRS, maxAttempts: 3 });
    expect(marks(element)).toEqual(['Correct', 'Incorrect', 'Incorrect']);
    expect(summary(element)).toBe('1 of 3 correct');
    expect(counter(element)).toBe('Attempt 2 of 3');
    expect(one(element, '.retry')).not.toBeNull();
    expect(slots(element).every((select) => select.disabled)).toBe(true);
  });

  test('a perfect checked attempt offers no retry', async () => {
    recordingHost({
      stored: encodeState(
        model({
          responses: [entry('Paris'), entry('Rome'), entry('Madrid')],
          checked: true,
          best: 1,
        }),
      ),
    });
    const element = await mount(PAIRS);
    expect(summary(element)).toBe('3 of 3 correct');
    expect(marks(element)).toEqual(['Correct', 'Correct', 'Correct']);
    expect(one(element, '.retry')).toBeNull();
  });

  test('the last attempt, wrong, shows the answer when the author asked for it', async () => {
    recordingHost({
      stored: encodeState(
        model({
          responses: [entry('Paris'), entry('Oslo'), entry('Madrid')],
          attempts: 2,
          checked: true,
          best: 2 / 3,
        }),
      ),
    });
    const element = await mount({ ...PAIRS, maxAttempts: 2, showAnswers: true });
    expect(marks(element)).toEqual(['Correct', 'Incorrect. Answer: Rome', 'Correct']);
    expect(one(element, '.retry')).toBeNull();
  });

  test('restoring a record emits nothing and writes nothing', async () => {
    const host = recordingHost({
      stored: encodeState(model({ responses: [entry('Paris'), null, null] })),
    });
    await mount(PAIRS);
    expect(host.events).toEqual([]);
    expect(host.writes).toEqual([]);
  });
});

describe('records that cannot be read', () => {
  const cases = [
    ['an unknown version', { stateVersion: 2, payload: model() }, 'unknown-version'],
    ['a string', 'not a record', 'uninterpretable'],
    [
      'a pair count from other content',
      encodeState(model({ responses: [null, null] })),
      'uninterpretable',
    ],
    [
      'a bank index beyond the bank',
      encodeState(model({ responses: [99, null, null] })),
      'uninterpretable',
    ],
    [
      'a key from other answers',
      encodeState(model({ responses: [entry('Paris'), null, null], key: '[["Rome"],["Rome"]]' })),
      'uninterpretable',
    ],
  ];
  for (const [name, stored, reason] of cases) {
    test(`${name} is discarded once, reported, and leaves a clean activity`, async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const reported = [];
      const listener = (event) => reported.push(event.detail.reason);
      document.addEventListener(DISCARD_EVENT, listener);
      try {
        const host = recordingHost({ stored });
        const element = await mount(PAIRS);
        expect(reported).toEqual([reason]);
        expect(values(element)).toEqual(['', '', '']);
        expect(one(element, '.check')).not.toBeNull();
        expect(host.events).toEqual([]);
      } finally {
        document.removeEventListener(DISCARD_EVENT, listener);
      }
    });
  }

  test('no record at all starts clean and reports nothing', async () => {
    const reported = [];
    const listener = (event) => reported.push(event.detail.reason);
    document.addEventListener(DISCARD_EVENT, listener);
    try {
      recordingHost();
      const element = await mount(PAIRS);
      expect(values(element)).toEqual(['', '', '']);
      expect(reported).toEqual([]);
    } finally {
      document.removeEventListener(DISCARD_EVENT, listener);
    }
  });
});
