// webnubs-fill-blanks' word-bank presentation: every blank is a native <select> styled as a word
// slot, over a bank of each blank's first answer plus the distractors. Placing a word already
// in another blank moves it, which is what dragging it will do when drag and drop is added as
// a second interface over the same selects.

import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  BANK,
  DISCARD_EVENT,
  LIVE_SELECTOR,
  bankWords,
  blanks,
  check,
  entryOf,
  mount,
  nameOf,
  one,
  pick,
  recordingHost,
  retry,
  teardown,
} from './fixture.js';

afterEach(teardown);

const responded = (host) => host.events.filter((event) => event.verb === 'item.responded');
const scored = (host) => host.events.filter((event) => event.verb === 'result.scored');
const usedWords = (element) =>
  [...element.renderRoot.querySelectorAll('.bank li.used')].map((item) => item.dataset.word);

describe('the bank', () => {
  test("holds each blank's first answer plus the distractors, never the other alternatives", async () => {
    recordingHost();
    const element = await mount(BANK);
    const words = bankWords(element).map((word) => word.replace(' (used)', ''));
    expect([...words].sort()).toEqual(['Loire', 'Paris', 'Seine']);
    expect(words).not.toContain('Lutetia');
    expect(words).not.toContain('paris');
  });

  test('keeps the same order on every mount', async () => {
    recordingHost();
    const first = bankWords(await mount(BANK));
    expect(first).toHaveLength(3);
    teardown();
    recordingHost();
    expect(bankWords(await mount(BANK))).toEqual(first);
  });

  test('is a list named "Word bank", and nothing in it is a control', async () => {
    recordingHost();
    const element = await mount(BANK);
    const list = one(element, '.bank');
    expect(list.tagName).toBe('UL');
    expect(list.getAttribute('aria-label')).toBe('Word bank');
    expect(list.querySelector('button, input, select, [tabindex]')).toBeNull();
  });
});

describe('the blanks', () => {
  test('are native selects named "Blank n of m", starting empty with "Choose a word"', async () => {
    recordingHost();
    const element = await mount(BANK);
    const selects = blanks(element);
    expect(selects.map((select) => select.tagName)).toEqual(['SELECT', 'SELECT']);
    expect(selects.map(nameOf)).toEqual(['Blank 1 of 2', 'Blank 2 of 2']);
    expect(selects.map((select) => select.value)).toEqual(['', '']);
    const options = [...selects[0].options].map((option) => option.textContent.trim());
    expect(options[0]).toBe('Choose a word');
    expect(options.slice(1)).toEqual(bankWords(element).map((word) => word.replace(' (used)', '')));
  });

  test('placing a word announces it and marks it used in the bank', async () => {
    const host = recordingHost();
    const element = await mount(BANK);
    await pick(element, 0, entryOf(element, 'Paris'));
    expect(host.announcements).toEqual(['Paris placed in blank 1.']);
    expect(usedWords(element)).toEqual(['Paris']);
    expect(one(element, '.bank li.used').textContent).toContain('(used)');
    expect(host.events.map((event) => event.verb)).toEqual(['attempt.started']);
  });

  test('placing a word already in another blank moves it there', async () => {
    const host = recordingHost();
    const element = await mount(BANK);
    const paris = entryOf(element, 'Paris');
    await pick(element, 0, paris);
    await pick(element, 1, paris);
    expect(blanks(element).map((select) => select.value)).toEqual(['', String(paris)]);
    expect(host.announcements.at(-1)).toBe('Paris moved from blank 1 to blank 2.');
    expect(usedWords(element)).toEqual(['Paris']);
  });

  test('choosing "Choose a word" empties a blank and frees its word', async () => {
    recordingHost();
    const element = await mount(BANK);
    await pick(element, 0, entryOf(element, 'Paris'));
    await pick(element, 0, '');
    expect(usedWords(element)).toEqual([]);
  });
});

describe('checking', () => {
  test("one 'matching' judgement per blank, with the word as the response", async () => {
    const host = recordingHost();
    const element = await mount(BANK);
    await pick(element, 0, entryOf(element, 'Paris'));
    await pick(element, 1, entryOf(element, 'Loire'));
    await check(element);
    expect(responded(host).map((event) => event.payload)).toEqual([
      { itemId: 'blank-1', itemKind: 'matching', response: 'Paris', judgement: 'correct' },
      { itemId: 'blank-2', itemKind: 'matching', response: 'Loire', judgement: 'incorrect' },
    ]);
    expect(scored(host)[0].payload.score).toBe(0.5);
    expect(blanks(element).every((select) => select.disabled)).toBe(true);
  });

  test('two blanks with the same answer are both right when their entries are placed crosswise', async () => {
    const host = recordingHost();
    const element = await mount({
      passage: '{{the}} cat and {{the}} dog',
      presentation: 'word-bank',
    });
    await pick(element, 0, entryOf(element, 'the', 1));
    await pick(element, 1, entryOf(element, 'the', 0));
    await check(element);
    expect(scored(host)[0].payload).toEqual({ score: 1, complete: true });
  });

  test('Try again empties the wrong blanks and frees their words', async () => {
    recordingHost();
    const element = await mount({ ...BANK, maxAttempts: 2 });
    await pick(element, 0, entryOf(element, 'Paris'));
    await pick(element, 1, entryOf(element, 'Loire'));
    await check(element);
    await retry(element);
    expect(blanks(element).map((select) => select.value)).toEqual([
      String(entryOf(element, 'Paris')),
      '',
    ]);
    expect(usedWords(element)).toEqual(['Paris']);
    expect(element.renderRoot.activeElement).toBe(blanks(element)[1]);
  });
});

describe('the slot chevron', () => {
  // The shared chevron icon, a direct child of the slot (widget polish, 2026-12-14).
  const chevron = (element, index) =>
    blanks(element)[index].parentElement.querySelector(':scope > svg.wn-icon');

  test('sits on the select alone, and is gone once the blank is checked', async () => {
    recordingHost();
    const element = await mount({ ...BANK, maxAttempts: 2 });
    expect(blanks(element)[0].parentElement.classList.contains('slot')).toBe(true);
    expect(chevron(element, 0)).not.toBeNull();
    expect(chevron(element, 0).getAttribute('aria-hidden')).toBe('true');
    await pick(element, 0, entryOf(element, 'Paris'));
    await check(element);
    expect(chevron(element, 0)).toBeNull();
  });
});

describe('review fixes', () => {
  test('a record made against a reshuffled bank is discarded, not re-read as other words', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const first = recordingHost();
    const before = await mount(BANK);
    const originalBank = bankWords(before);
    await pick(before, 0, entryOf(before, 'Paris'));
    const stored = first.stored;
    teardown();

    // A prose typo: same blanks, same bank words, but the passage seeds another order.
    const edited = { ...BANK, passage: BANK.passage.replace('capital', 'capitol') };
    const reported = [];
    const listener = (event) => reported.push(event.detail);
    document.addEventListener(DISCARD_EVENT, listener);
    try {
      recordingHost({ stored });
      const element = await mount(edited);
      expect(bankWords(element)).not.toEqual(originalBank);
      expect(reported).toEqual([{ reason: 'uninterpretable' }]);
      expect(blanks(element).map((select) => select.value)).toEqual(['', '']);
    } finally {
      document.removeEventListener(DISCARD_EVENT, listener);
    }
  });

  test('focus() lands in a checked word bank, whose selects are disabled', async () => {
    recordingHost();
    const element = await mount({ ...BANK, maxAttempts: 1 });
    await pick(element, 0, entryOf(element, 'Paris'));
    await check(element);
    expect(element.focus()).toBe(true);
  });
});

describe('state and accessibility', () => {
  test('a round trip restores the placed entries', async () => {
    const first = recordingHost();
    const before = await mount(BANK);
    const seine = entryOf(before, 'Seine');
    await pick(before, 1, seine);
    const stored = first.stored;
    expect(stored.payload.responses).toEqual([null, seine]);
    teardown();

    const host = recordingHost({ stored });
    const element = await mount(BANK);
    expect(blanks(element).map((select) => select.value)).toEqual(['', String(seine)]);
    expect(host.events).toEqual([]);
  });

  test('a record placing an entry outside the bank is discarded and reported', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const reported = [];
    const listener = (event) => reported.push(event.detail);
    document.addEventListener(DISCARD_EVENT, listener);
    try {
      const stored = {
        stateVersion: 1,
        payload: { responses: [7, null], attempts: 1, checked: false, best: null },
      };
      recordingHost({ stored });
      const element = await mount(BANK);
      expect(reported).toEqual([{ reason: 'uninterpretable' }]);
      expect(blanks(element).map((select) => select.value)).toEqual(['', '']);
    } finally {
      document.removeEventListener(DISCARD_EVENT, listener);
    }
  });

  test('no state contains a live region of its own (A11Y-005)', async () => {
    recordingHost();
    const element = await mount({ ...BANK, maxAttempts: 2 });
    expect(element.renderRoot.querySelector(LIVE_SELECTOR)).toBeNull();
    await pick(element, 0, entryOf(element, 'Paris'));
    await check(element);
    expect(element.renderRoot.querySelector(LIVE_SELECTOR)).toBeNull();
  });
});
