// webnubs-matching: each prompt has a slot, a native <select> styled as a slot over a shuffled bank
// of the pairs' answers plus distractors. Choosing an answer already used moves it. Check judges
// every pair, scores the share right, marks each row, and says the total once through announce.

import { afterEach, describe, expect, test, vi } from 'vitest';
import { suggestedTagName } from '../../src/index.js';
import {
  DEADLINE_MS,
  DISCARD_EVENT,
  LIVE_SELECTOR,
  PAIRS,
  TWO,
  bankWords,
  check,
  entryOf,
  mount,
  nameOf,
  one,
  pick,
  recordingHost,
  retry,
  settle,
  slots,
  teardown,
  text,
  verbs,
  wait,
} from './fixture.js';

afterEach(teardown);

const all = (element, selector) => [...element.renderRoot.querySelectorAll(selector)];
const words = (element) => bankWords(element).map((word) => word.replace(' (used)', ''));
const usedWords = (element) => all(element, '.bank li[data-used]').map((li) => li.dataset.word);
const values = (element) => slots(element).map((select) => select.value);

/** Place each named answer in its slot, in order. */
async function answer(element, ...answers) {
  for (const [index, word] of answers.entries()) {
    if (word !== null) await pick(element, index, entryOf(element, word));
  }
}

describe('before and without a usable config', () => {
  test('nothing interactive and nothing emitted before config (LIFECYCLE-010)', async () => {
    const host = recordingHost();
    const element = await mount(null);
    expect(all(element, 'select, button, input')).toEqual([]);
    expect(one(element, '.notice')).not.toBeNull();
    expect(host.events).toEqual([]);
  });

  // The pairs list is the one thing the widget insists on itself. The rest of the settings (a
  // single pair, an undeclared member, an empty answer) are the host's to refuse when it accepts
  // the content (FORM-055), so they are not cases here.
  for (const [name, config] of [
    ['pairs that are not a list', { pairs: 'France: Paris' }],
    ['no pairs at all', { instructions: 'Match them.' }],
  ]) {
    test(`a config with ${name} shows the notice and no activity`, async () => {
      recordingHost();
      const element = await mount(config);
      expect(one(element, '.notice')).not.toBeNull();
      expect(all(element, 'select')).toEqual([]);
    });
  }
});

describe('the notices the base draws', () => {
  const noticeText = (element) => ({
    heading: one(element, '.notice-heading')?.textContent.trim(),
    body: one(element, '.notice-body')?.textContent.trim(),
    parts: [...element.renderRoot.querySelectorAll('.notice [part]')].map((node) =>
      node.getAttribute('part'),
    ),
  });

  test("no config: the empty notice, in the widget's own words, with its parts", async () => {
    recordingHost();
    const element = await mount(null);
    expect(noticeText(element)).toEqual({
      heading: text('empty.heading'),
      body: text('empty.body'),
      parts: ['notice-heading', 'notice-body'],
    });
    expect(one(element, '.notice').getAttribute('part')).toBe('notice');
  });

  test("an unusable config: the error notice, in the widget's own words", async () => {
    recordingHost();
    const element = await mount({ pairs: 'France: Paris' });
    expect(noticeText(element).heading).toBe(text('error.heading'));
    expect(noticeText(element).body).toBe(text('error.body'));
  });

  test('a discarded record writes the console line operators already grep for', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    recordingHost({ stored: 'not a record' });
    await mount(PAIRS);
    expect(warn).toHaveBeenCalledWith(
      '[webnubs-matching] Stored learner state was discarded (uninterpretable). The activity has started from a clean state.',
    );
  });
});

describe('rendering', () => {
  test('a group named by the default text, or by authored instructions as Markdown', async () => {
    recordingHost();
    const plain = await mount(TWO);
    const group = one(plain, '[role="group"]');
    expect(one(plain, `#${group.getAttribute('aria-labelledby')}`).textContent.trim()).toBe(
      'Match each item',
    );
    teardown();
    recordingHost();
    const authored = await mount({ ...TWO, instructions: 'Match the *capitals*.' });
    expect(one(authored, '.instructions em').textContent).toBe('capitals');
  });

  test('the bank is a list named "Answers": every answer and distractor, no controls', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    const list = one(element, '.bank');
    expect(list.tagName).toBe('UL');
    expect(list.getAttribute('aria-label')).toBe('Answers');
    expect([...words(element)].sort()).toEqual(['Madrid', 'Oslo', 'Paris', 'Rome']);
    expect(list.querySelector('button, input, select, [tabindex]')).toBeNull();
  });

  test('the bank keeps its order on every mount', async () => {
    recordingHost();
    const first = words(await mount(PAIRS));
    teardown();
    recordingHost();
    expect(words(await mount(PAIRS))).toEqual(first);
  });

  test('one row per pair: its prompt as Markdown, then a select named and described', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    const rows = all(element, '.pairs > li');
    expect(one(element, '.pairs').tagName).toBe('OL');
    expect(rows).toHaveLength(3);
    expect(rows[0].querySelector('.prompt em').textContent).toBe('France');
    const selects = slots(element);
    expect(selects.map(nameOf)).toEqual([
      'Match for item 1 of 3',
      'Match for item 2 of 3',
      'Match for item 3 of 3',
    ]);
    const described = one(element, `#${selects[1].getAttribute('aria-describedby')}`);
    expect(described.textContent.trim()).toBe('Italy');
    const options = [...selects[0].options].map((option) => option.textContent.trim());
    expect(options[0]).toBe('Choose an answer');
    expect(options.slice(1)).toEqual(words(element));
    expect(values(element)).toEqual(['', '', '']);
  });

  test('an HTML string in a prompt stays literal text', async () => {
    recordingHost();
    const element = await mount({
      pairs: [{ prompt: '<b>France</b>', answer: 'Paris' }, TWO.pairs[1]],
    });
    expect(one(element, '.prompt b')).toBeNull();
    expect(one(element, '.prompt').textContent).toContain('<b>France</b>');
  });
});

describe('choosing', () => {
  test('choosing starts the attempt once, announces the placement and marks the answer used', async () => {
    const host = recordingHost();
    const element = await mount(PAIRS);
    await pick(element, 0, entryOf(element, 'Paris'));
    expect(host.announcements).toEqual(['Paris placed in item 1.']);
    expect(usedWords(element)).toEqual(['Paris']);
    expect(one(element, '.bank li[data-used]').textContent).toContain('(used)');
    await pick(element, 1, entryOf(element, 'Rome'));
    expect(verbs(host)).toEqual(['attempt.started']);
  });

  test('choosing an answer already used in another row moves it there', async () => {
    const host = recordingHost();
    const element = await mount(PAIRS);
    const paris = entryOf(element, 'Paris');
    await pick(element, 0, paris);
    await pick(element, 2, paris);
    expect(values(element)).toEqual(['', '', String(paris)]);
    expect(host.announcements.at(-1)).toBe('Paris moved from item 1 to item 3.');
  });

  test('choosing "Choose an answer" empties the slot and frees the answer', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    await pick(element, 0, entryOf(element, 'Paris'));
    await pick(element, 0, '');
    expect(values(element)).toEqual(['', '', '']);
    expect(usedWords(element)).toEqual([]);
  });
});

describe('checking', () => {
  test('one judgement per pair, then the score, one announcement, marks and focus', async () => {
    const host = recordingHost();
    const element = await mount(PAIRS);
    await answer(element, 'Paris', 'Madrid');
    await check(element);
    expect(host.events.slice(1)).toEqual([
      {
        verb: 'item.responded',
        payload: {
          itemId: 'pair-1',
          itemKind: 'matching',
          response: 'Paris',
          judgement: 'correct',
        },
      },
      {
        verb: 'item.responded',
        payload: {
          itemId: 'pair-2',
          itemKind: 'matching',
          response: 'Madrid',
          judgement: 'incorrect',
        },
      },
      {
        verb: 'item.responded',
        payload: { itemId: 'pair-3', itemKind: 'matching', response: '', judgement: 'incorrect' },
      },
      { verb: 'result.scored', payload: { score: 1 / 3, complete: false } },
    ]);
    expect(host.announcements.at(-1)).toBe('1 of 3 correct');
    const marks = all(element, '.mark').map((mark) => mark.textContent.trim());
    expect(marks).toEqual(['Correct', 'Incorrect', 'Incorrect']);
    expect(slots(element)[1].getAttribute('aria-describedby')).toBe('prompt-1 mark-1');
    expect(slots(element).every((select) => select.disabled)).toBe(true);
    expect(element.renderRoot.activeElement).toBe(one(element, '.summary'));
  });

  test('two pairs with the same answer, placed crosswise, both score', async () => {
    recordingHost();
    const element = await mount({
      pairs: [
        { prompt: 'Capital of France', answer: 'Paris' },
        { prompt: 'City of Light', answer: 'Paris' },
      ],
    });
    await pick(element, 0, entryOf(element, 'Paris', 1));
    await pick(element, 1, entryOf(element, 'Paris', 0));
    await check(element);
    expect(one(element, '.summary').textContent.trim()).toBe('2 of 2 correct');
  });
});

describe('Try again', () => {
  test('keeps the right rows, clears the wrong ones, frees their answers and focuses the first', async () => {
    recordingHost();
    const element = await mount({ ...PAIRS, maxAttempts: 3 });
    await answer(element, 'Paris', 'Madrid', 'Rome');
    await check(element);
    await retry(element);
    expect(values(element)).toEqual([String(entryOf(element, 'Paris')), '', '']);
    expect(usedWords(element)).toEqual(['Paris']);
    expect(element.renderRoot.activeElement).toBe(slots(element)[1]);
    expect(one(element, '.attempts').textContent.trim()).toBe('Attempt 2 of 3');
  });

  test('when attempts run out there is no retry, and showAnswers reveals each wrong answer', async () => {
    const host = recordingHost();
    const element = await mount({ ...TWO, maxAttempts: 1, showAnswers: true });
    await answer(element, 'Paris');
    await check(element);
    expect(one(element, '.retry')).toBeNull();
    const marks = all(element, '.mark').map((mark) => mark.textContent.replace(/\s+/g, ' ').trim());
    expect(marks).toEqual(['Correct', 'Incorrect. Answer: Rome']);
    expect(host.events.at(-1)).toEqual({
      verb: 'result.scored',
      payload: { score: 0.5, complete: true },
    });
  });

  test('without showAnswers nothing is revealed', async () => {
    recordingHost();
    const element = await mount({ ...TWO, maxAttempts: 1 });
    await check(element);
    expect(one(element, '.mark').textContent).not.toContain('Answer');
  });
});

describe('learner state', () => {
  test('a round trip restores the choices, the marks and the attempt, silently', async () => {
    const first = recordingHost();
    const before = await mount({ ...PAIRS, maxAttempts: 3 });
    await answer(before, 'Paris', 'Madrid');
    await check(before);
    const stored = first.stored;
    expect(stored.stateVersion).toBe(1);
    expect(stored.payload.responses).toHaveLength(3);
    expect(stored.payload).toMatchObject({ attempts: 1, checked: true, best: 1 / 3 });
    teardown();

    const host = recordingHost({ stored });
    const element = await mount({ ...PAIRS, maxAttempts: 3 });
    expect(values(element)[0]).toBe(String(entryOf(element, 'Paris')));
    expect(all(element, '.mark')).toHaveLength(3);
    expect(one(element, '.retry')).not.toBeNull();
    expect(host.events).toEqual([]);
  });

  test('a prompt edit keeps the work; an answer edit discards it and reports it', async () => {
    const first = recordingHost();
    const before = await mount(PAIRS);
    await answer(before, 'Paris');
    const stored = first.stored;
    teardown();

    recordingHost({ stored });
    const edited = structuredClone(PAIRS);
    edited.pairs[1].prompt = 'The Italian Republic';
    const kept = await mount(edited);
    expect(values(kept)[0]).toBe(String(entryOf(kept, 'Paris')));
    teardown();

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const reported = [];
    const listener = (event) => reported.push(event.detail);
    document.addEventListener(DISCARD_EVENT, listener);
    try {
      recordingHost({ stored });
      const changed = structuredClone(PAIRS);
      changed.pairs[2].answer = 'Barcelona';
      const element = await mount(changed);
      expect(reported).toHaveLength(1);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(`[${suggestedTagName}]`));
      expect(values(element)).toEqual(['', '', '']);
    } finally {
      document.removeEventListener(DISCARD_EVENT, listener);
    }
  });

  test('the same config pushed again keeps the work on screen', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    await answer(element, 'Paris');
    element.config = structuredClone(PAIRS);
    await settle(element);
    expect(values(element)[0]).toBe(String(entryOf(element, 'Paris')));
  });

  test('a record arriving after the learner chose does not overwrite their choice', async () => {
    const first = recordingHost();
    const before = await mount(PAIRS);
    await answer(before, null, 'Rome');
    const stored = first.stored;
    teardown();

    const host = recordingHost({ stored, read: 'held' });
    const element = await mount(PAIRS);
    await pick(element, 0, entryOf(element, 'Paris'));
    host.release();
    await settle(element);
    expect(values(element)[0]).toBe(String(entryOf(element, 'Paris')));
    expect(values(element)[1]).toBe('');
  });

  test('a write that never settles is reported as not saved; a read that never settles is harmless', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    recordingHost({ write: 'never', read: 'never' });
    const element = await mount(PAIRS);
    await pick(element, 0, entryOf(element, 'Paris'));
    await wait(DEADLINE_MS * 3);
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`^\\[${suggestedTagName}\\] .*not saved \\(timeout\\)`)),
    );
    await pick(element, 1, entryOf(element, 'Rome'));
    expect(values(element)[1]).toBe(String(entryOf(element, 'Rome')));
  });
});

describe('accessibility and preferences', () => {
  test('no state contains a live region of its own (A11Y-005)', async () => {
    recordingHost();
    const element = await mount(TWO);
    expect(element.renderRoot.querySelector(LIVE_SELECTOR)).toBeNull();
    await check(element);
    expect(element.renderRoot.querySelector(LIVE_SELECTOR)).toBeNull();
  });

  test('focus() lands on the first enabled slot, and on Try again once checked', async () => {
    recordingHost();
    const element = await mount(TWO);
    expect(element.focus()).toBe(true);
    expect(element.renderRoot.activeElement).toBe(slots(element)[0]);
    await check(element);
    expect(element.focus()).toBe(true);
    expect(element.renderRoot.activeElement).toBe(one(element, '.retry'));
  });

  test('reduced motion and more contrast arrive as classes on the root', async () => {
    recordingHost();
    const element = await mount(TWO, { reducedMotion: true, contrast: 'more' });
    const root = one(element, '.root');
    expect(root.hasAttribute('style')).toBe(false);
    expect(root.classList.contains('reduced-motion')).toBe(true);
    expect(root.classList.contains('contrast-more')).toBe(true);
    const computed = getComputedStyle(root);
    expect(computed.getPropertyValue('--wn-motion-duration').trim()).toBe('0ms');
    expect(computed.getPropertyValue('--wn-border-width').trim()).toBe('2px');
    expect(computed.getPropertyValue('--wn-fg').trim().toLowerCase()).toBe('#000000');
  });
});

describe('layout', () => {
  test('each prompt and its select share a line at a comfortable width', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    element.style.width = '600px';
    await settle(element);
    for (const row of all(element, '.pair')) {
      const prompt = row.querySelector('.prompt').getBoundingClientRect();
      const select = row.querySelector('select').getBoundingClientRect();
      const middle = (box) => box.top + box.height / 2;
      expect(Math.abs(middle(prompt) - middle(select))).toBeLessThan(select.height / 2);
      expect(select.left).toBeGreaterThan(prompt.left);
    }
  });

  test('at 320 px nothing overflows, and a long bank wraps', async () => {
    recordingHost();
    const element = await mount({
      pairs: [
        { prompt: 'The capital city of the French Republic', answer: 'Paris, on the Seine' },
        { prompt: 'Italy', answer: 'Rome' },
        { prompt: 'Spain', answer: 'Madrid' },
      ],
      distractors: [{ text: 'Lisbon' }, { text: 'Oslo' }, { text: 'Vienna' }],
    });
    element.style.display = 'block';
    element.style.width = '320px';
    await settle(element);
    const right = element.getBoundingClientRect().right;
    for (const node of all(element, '*')) {
      expect(node.getBoundingClientRect().right).toBeLessThanOrEqual(right + 1);
    }
    const tops = new Set(
      all(element, '.bank li').map((li) => Math.round(li.getBoundingClientRect().top)),
    );
    expect(tops.size).toBeGreaterThan(1);
  });
});

describe('authored text: the Markdown nodes survive an unrelated render', () => {
  const AUTHORED = {
    instructions: 'Read the [guide](https://example.com/guide) first.',
    pairs: [
      { prompt: 'The *capital* of [France](https://example.com/f)', answer: 'Paris' },
      { prompt: 'Italy', answer: 'Rome' },
    ],
  };

  test('the instructions link and the prompt nodes are the same nodes after choosing and a preference push', async () => {
    recordingHost();
    const element = await mount(AUTHORED);
    const link = one(element, '.instructions a');
    const emphasis = one(element, '.prompt em');
    const france = one(element, '.prompt a');
    expect(link.getAttribute('href')).toBe('https://example.com/guide');
    expect(emphasis.textContent).toBe('capital');
    expect(france.getAttribute('href')).toBe('https://example.com/f');

    await pick(element, 0, entryOf(element, 'Paris'));
    element.reducedMotion = true;
    element.contrast = 'more';
    await element.updateComplete;
    await check(element);

    expect(one(element, '.instructions a')).toBe(link);
    expect(one(element, '.prompt em')).toBe(emphasis);
    expect(one(element, '.prompt a')).toBe(france);
  });

  test('focus on an authored link survives a re-render', async () => {
    recordingHost();
    const element = await mount(AUTHORED);
    const link = one(element, '.prompt a');
    link.focus();
    expect(element.renderRoot.activeElement).toBe(link);
    element.reducedMotion = true;
    await element.updateComplete;
    element.contentLanguage = 'en-GB';
    await element.updateComplete;
    expect(element.renderRoot.activeElement).toBe(link);
  });
});

describe('where focus goes', () => {
  test('choosing from the keyboard leaves focus on the select that was changed', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    const select = slots(element)[0];
    select.focus();
    await pick(element, 0, entryOf(element, 'Paris'));
    expect(slots(element)[0]).toBe(select);
    expect(element.renderRoot.activeElement).toBe(select);
  });

  test('focus() says false without a config, for an unusable one, and true for a usable one', async () => {
    recordingHost();
    expect((await mount(null)).focus()).toBe(false);
    expect((await mount({ pairs: 'France: Paris' })).focus()).toBe(false);
    const element = await mount(TWO);
    expect(element.focus()).toBe(true);
  });
});
