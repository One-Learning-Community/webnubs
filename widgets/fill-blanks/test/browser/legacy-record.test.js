// A record a learner saved before the widget core still restores. Each record is built with the
// encoder in `src/state.js` (unchanged by the core), seeded into the recording host, and the
// visible state is read off the mounted element: what each blank holds, the verdict, the marks,
// the attempt counter and whether Try again is offered. A record that cannot be read is
// discarded, reported once, and leaves a clean activity.

import { afterEach, describe, expect, test, vi } from 'vitest';
import { buildBank, parsePassage } from '../../src/blanks.js';
import { encodeState } from '../../src/state.js';
import {
  BANK,
  DISCARD_EVENT,
  VALID,
  blanks,
  mount,
  one,
  recordingHost,
  teardown,
} from './fixture.js';

afterEach(teardown);

const TYPED_KEY = `typed:${JSON.stringify([['Paris', 'paris'], ['Seine']])}`;
const bank = buildBank(parsePassage(BANK.passage).blanks, ['Loire'], BANK.passage);
const BANK_KEY = `word-bank:${JSON.stringify(bank)}`;
const entry = (word) => bank.indexOf(word);

const model = (overrides) => ({
  responses: [null, null],
  attempts: 1,
  checked: false,
  best: null,
  key: TYPED_KEY,
  ...overrides,
});

const marks = (element) =>
  [...element.renderRoot.querySelectorAll('.mark')].map((mark) => mark.textContent.trim());
const summary = (element) => one(element, '.summary')?.textContent.trim();
const counter = (element) => one(element, '.attempts')?.textContent.trim();

describe('typed records the widget has saved', () => {
  test('one blank typed and nothing checked: the blank is back, nothing is marked', async () => {
    recordingHost({ stored: encodeState(model({ responses: ['Paris', null] })) });
    const element = await mount(VALID);
    expect(blanks(element).map((input) => input.value)).toEqual(['Paris', '']);
    expect(one(element, '.check')).not.toBeNull();
    expect(one(element, '.summary')).toBeNull();
    expect(marks(element)).toEqual([]);
  });

  test('a checked attempt with attempts left: marks, verdict and Try again, on attempt 2', async () => {
    recordingHost({
      stored: encodeState(
        model({ responses: ['Paris', 'Thames'], attempts: 2, checked: true, best: 0.5 }),
      ),
    });
    const element = await mount({ ...VALID, maxAttempts: 3 });
    expect(blanks(element).map((input) => input.value)).toEqual(['Paris', 'Thames']);
    expect(marks(element)).toEqual(['Correct', 'Incorrect']);
    expect(summary(element)).toBe('1 of 2 correct');
    expect(counter(element)).toBe('Attempt 2 of 3');
    expect(one(element, '.retry')).not.toBeNull();
    expect(blanks(element).every((input) => input.readOnly)).toBe(true);
  });

  test('a perfect checked attempt offers no retry', async () => {
    recordingHost({
      stored: encodeState(model({ responses: ['paris', 'Seine'], checked: true, best: 1 })),
    });
    const element = await mount(VALID);
    expect(summary(element)).toBe('2 of 2 correct');
    expect(marks(element)).toEqual(['Correct', 'Correct']);
    expect(one(element, '.retry')).toBeNull();
  });

  test('the last attempt, wrong, shows the answer when the author asked for it', async () => {
    recordingHost({
      stored: encodeState(
        model({ responses: ['Paris', 'Thames'], attempts: 2, checked: true, best: 0.5 }),
      ),
    });
    const element = await mount({ ...VALID, maxAttempts: 2, showAnswers: true });
    expect(element.renderRoot.textContent).toContain('Answer: Seine');
    expect(one(element, '.retry')).toBeNull();
  });

  test('restoring a record emits nothing and writes nothing', async () => {
    const host = recordingHost({ stored: encodeState(model({ responses: ['Paris', null] })) });
    await mount(VALID);
    expect(host.events).toEqual([]);
    expect(host.writes).toEqual([]);
  });
});

describe('word-bank records the widget has saved', () => {
  test('placed entries: the selects hold them and the bank marks them used', async () => {
    recordingHost({
      stored: encodeState(model({ responses: [entry('Paris'), entry('Seine')], key: BANK_KEY })),
    });
    const element = await mount(BANK);
    expect(blanks(element).map((select) => select.value)).toEqual([
      String(entry('Paris')),
      String(entry('Seine')),
    ]);
    const used = [...element.renderRoot.querySelectorAll('.bank li.used')].map(
      (item) => item.dataset.word,
    );
    expect(used).toEqual(['Paris', 'Seine'].sort((a, b) => entry(a) - entry(b)));
    expect(one(element, '.check')).not.toBeNull();
  });

  test('a checked bank: selects disabled, marks and verdict back', async () => {
    recordingHost({
      stored: encodeState(
        model({
          responses: [entry('Paris'), entry('Loire')],
          checked: true,
          best: 0.5,
          key: BANK_KEY,
        }),
      ),
    });
    const element = await mount({ ...BANK, maxAttempts: 3 });
    expect(blanks(element).every((select) => select.disabled)).toBe(true);
    expect(marks(element)).toEqual(['Correct', 'Incorrect']);
    expect(summary(element)).toBe('1 of 2 correct');
    expect(one(element, '.retry')).not.toBeNull();
  });
});

describe('records that cannot be read', () => {
  const cases = [
    ['an unknown version', { stateVersion: 2, payload: model() }, 'unknown-version'],
    ['a string', 'not a record', 'uninterpretable'],
    [
      'a blank count from another passage',
      encodeState(model({ responses: ['a', 'b', 'c'] })),
      'uninterpretable',
    ],
    [
      'a key from other answers',
      encodeState(model({ responses: ['Paris', null], key: 'typed:[["Rome"]]' })),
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
        const element = await mount(VALID);
        expect(reported).toEqual([reason]);
        expect(blanks(element).map((input) => input.value)).toEqual(['', '']);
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
      const element = await mount(VALID);
      expect(blanks(element).map((input) => input.value)).toEqual(['', '']);
      expect(reported).toEqual([]);
    } finally {
      document.removeEventListener(DISCARD_EVENT, listener);
    }
  });
});
