// webnubs-fill-blanks' behaviour tests for the typed presentation, and the rules both
// presentations share: LIFECYCLE-010, the telemetry shapes (TELEMETRY-006..014), the stored
// record and its discard (STATE-001, STATE-006, STATE-020), the widget-owned deadline
// (CHANNEL-014) and the absence of a live region (A11Y-005). The word bank is
// `word-bank.test.js`'s.

import { afterEach, describe, expect, test, vi } from 'vitest';
import { suggestedTagName } from '../../src/index.js';
import {
  DEADLINE_MS,
  BANK,
  DISCARD_EVENT,
  LIVE_SELECTOR,
  VALID,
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
  text,
  type,
  verbs,
  wait,
} from './fixture.js';

afterEach(teardown);

const scored = (host) => host.events.filter((event) => event.verb === 'result.scored');
const responded = (host) => host.events.filter((event) => event.verb === 'item.responded');

describe('before and without a usable config', () => {
  test('nothing interactive and nothing emitted before config (LIFECYCLE-010)', async () => {
    const host = recordingHost();
    const element = await mount(null);
    expect(blanks(element)).toEqual([]);
    expect(one(element, '.check')).toBeNull();
    expect(host.events).toEqual([]);
  });

  for (const passage of ['No blanks here.', 'Open {{Paris and never closed', 'Empty {{ }} one']) {
    test(`a passage the nub cannot use (${passage}) shows the notice and no activity`, async () => {
      recordingHost();
      const element = await mount({ passage });
      expect(blanks(element)).toEqual([]);
      expect(one(element, '.notice')).not.toBeNull();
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

  test("an unusable passage: the error notice, in the widget's own words", async () => {
    recordingHost();
    const element = await mount({ passage: 'No blanks here.' });
    expect(noticeText(element).heading).toBe(text('error.heading'));
    expect(noticeText(element).body).toBe(text('error.body'));
  });

  test('a discarded record writes the console line operators already grep for', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    recordingHost({ stored: 'not a record' });
    await mount(VALID);
    expect(warn).toHaveBeenCalledWith(
      '[webnubs-fill-blanks] Stored learner state was discarded (uninterpretable). The activity has started from a clean state.',
    );
  });
});

describe('rendering', () => {
  test('one named input per blank, inside a group named by the default text', async () => {
    recordingHost();
    const element = await mount(VALID);
    const inputs = blanks(element);
    expect(inputs.map((input) => input.tagName)).toEqual(['INPUT', 'INPUT']);
    expect(inputs.map(nameOf)).toEqual(['Blank 1 of 2', 'Blank 2 of 2']);
    const group = one(element, '[role="group"]');
    const labelId = group.getAttribute('aria-labelledby');
    expect(element.renderRoot.getElementById(labelId).textContent.trim()).toBe(
      text('group.default'),
    );
  });

  test('authored instructions render as Markdown and name the group', async () => {
    recordingHost();
    const element = await mount({ ...VALID, instructions: 'Fill in the *missing* words.' });
    const group = one(element, '[role="group"]');
    const label = element.renderRoot.getElementById(group.getAttribute('aria-labelledby'));
    expect(label.textContent.trim()).toBe('Fill in the missing words.');
    expect(label.querySelector('em')).not.toBeNull();
  });

  test('the text between blanks renders as Markdown, and an HTML string stays literal', async () => {
    recordingHost();
    const element = await mount({ passage: 'A **bold** claim: {{x}} and <b>raw</b>.' });
    const passage = one(element, '.passage');
    expect(passage.querySelector('strong')?.textContent).toBe('bold');
    expect(passage.querySelector('b')).toBeNull();
    expect(passage.textContent).toContain('<b>raw</b>');
  });

  test('the passage flows as one sentence: text and blanks share a line, with the spaces kept', async () => {
    recordingHost();
    const element = await mount(VALID);
    const passage = one(element, '.passage');
    const [first] = blanks(element);
    const lead = passage.querySelector('.segment');
    // Same line: the blank's vertical centre falls inside the text before it.
    const text = lead.getBoundingClientRect();
    const blank = first.getBoundingClientRect();
    const middle = blank.top + blank.height / 2;
    expect(middle).toBeGreaterThan(text.top);
    expect(middle).toBeLessThan(text.bottom);
    // The space an author wrote before a blank survives the renderer's trimming.
    expect(passage.textContent.replace(/\s+/g, ' ')).toContain('France is ');
  });

  test('each input is sized from its longest answer', async () => {
    recordingHost();
    const element = await mount({ passage: '{{Paris|Lutetia Parisiorum}} {{Seine}}' });
    expect(blanks(element).map((input) => input.size)).toEqual([20, 7]);
  });
});

describe('typing and checking', () => {
  test('typing starts the attempt once and records nothing else', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await type(element, 0, 'Par');
    await type(element, 0, 'Paris');
    await type(element, 1, 'Sei');
    expect(verbs(host)).toEqual(['attempt.started']);
  });

  test('a forgiving check: one judgement per blank, then the score, one announcement, and marks', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await type(element, 0, '  paris ');
    await type(element, 1, 'seine');
    await check(element);

    expect(verbs(host)).toEqual([
      'attempt.started',
      'item.responded',
      'item.responded',
      'result.scored',
    ]);
    expect(responded(host).map((event) => event.payload)).toEqual([
      { itemId: 'blank-1', itemKind: 'text-entry', response: '  paris ', judgement: 'correct' },
      { itemId: 'blank-2', itemKind: 'text-entry', response: 'seine', judgement: 'correct' },
    ]);
    expect(scored(host)[0].payload).toEqual({ score: 1, complete: true });
    expect(host.announcements).toEqual(['2 of 2 correct']);
    const marks = [...element.renderRoot.querySelectorAll('.mark')].map((mark) => mark.textContent);
    expect(marks.every((mark) => mark.includes('Correct'))).toBe(true);
    // Each mark describes its own input, in the same root.
    for (const input of blanks(element)) {
      const described = element.renderRoot.getElementById(input.getAttribute('aria-describedby'));
      expect(described?.textContent).toContain('Correct');
    }
  });

  test('a whitespace-only answer counts as empty and wrong, and the field keeps what was typed', async () => {
    const host = recordingHost();
    const element = await mount({ ...VALID, maxAttempts: 2 });
    await type(element, 0, 'Paris');
    await type(element, 1, '   ');
    await check(element);

    expect(responded(host)[1].payload.judgement).toBe('incorrect');
    expect(scored(host)[0].payload).toEqual({ score: 0.5, complete: false });
    expect(blanks(element)[1].value).toBe('   ');
    expect(host.announcements).toEqual(['1 of 2 correct']);
  });

  test('caseSensitive makes a lower-case answer wrong', async () => {
    const host = recordingHost();
    const element = await mount({ passage: 'Salt is {{NaCl}}.', caseSensitive: true });
    await type(element, 0, 'nacl');
    await check(element);
    expect(responded(host)[0].payload.judgement).toBe('incorrect');
  });

  test('inputs are read-only once checked', async () => {
    recordingHost();
    const element = await mount({ ...VALID, maxAttempts: 2 });
    await type(element, 0, 'x');
    await check(element);
    expect(blanks(element).every((input) => input.readOnly)).toBe(true);
  });

  test("the learner's markup is text in the field, never an element", async () => {
    recordingHost();
    const element = await mount(VALID);
    await type(element, 0, '<b>x</b>');
    await check(element);
    expect(blanks(element)[0].value).toBe('<b>x</b>');
    expect(element.renderRoot.querySelector('b')).toBeNull();
  });
});

describe('Try again', () => {
  test('keeps the correct blanks, clears the wrong one and focuses it', async () => {
    const host = recordingHost();
    const element = await mount({ ...VALID, maxAttempts: 3 });
    await type(element, 0, 'Paris');
    await type(element, 1, 'Thames');
    await check(element);
    await retry(element);

    expect(blanks(element).map((input) => input.value)).toEqual(['Paris', '']);
    expect(element.renderRoot.activeElement).toBe(blanks(element)[1]);
    expect(blanks(element).some((input) => input.readOnly)).toBe(false);
    await type(element, 1, 'Seine');
    await check(element);
    expect(verbs(host).filter((verb) => verb === 'attempt.started')).toHaveLength(2);
    expect(scored(host).at(-1).payload).toEqual({ score: 1, complete: true });
  });

  test('maxAttempts 1 offers no retry', async () => {
    recordingHost();
    const element = await mount({ ...VALID, maxAttempts: 1 });
    await type(element, 0, 'x');
    await check(element);
    expect(one(element, '.retry')).toBeNull();
  });

  test('showAnswers reveals the first answer of each wrong blank only when attempts run out', async () => {
    recordingHost();
    const element = await mount({ ...VALID, maxAttempts: 2, showAnswers: true });
    await type(element, 0, 'Paris');
    await check(element);
    expect(element.renderRoot.textContent).not.toContain('Answer: Seine');
    await retry(element);
    await check(element);
    expect(element.renderRoot.textContent).toContain('Answer: Seine');
    expect(element.renderRoot.textContent).not.toContain('Answer: Paris');
  });
});

describe('learner state', () => {
  test('a round trip restores the typed work, the marks and the attempt, silently', async () => {
    const first = recordingHost();
    const before = await mount({ ...VALID, maxAttempts: 3 });
    await type(before, 0, 'Paris');
    await type(before, 1, 'Thames');
    await check(before);
    const stored = first.stored;
    expect(stored).toEqual({
      stateVersion: 1,
      payload: {
        responses: ['Paris', 'Thames'],
        attempts: 1,
        checked: true,
        best: 0.5,
        key: `typed:${JSON.stringify([['Paris', 'paris'], ['Seine']])}`,
      },
    });
    teardown();

    const host = recordingHost({ stored });
    const element = await mount({ ...VALID, maxAttempts: 3 });
    expect(blanks(element).map((input) => input.value)).toEqual(['Paris', 'Thames']);
    expect(one(element, '.retry')).not.toBeNull();
    expect(host.events).toEqual([]);
  });

  test('a record from an edited passage (another blank count) is discarded and reported', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const reported = [];
    const listener = (event) => reported.push(event.detail);
    document.addEventListener(DISCARD_EVENT, listener);
    try {
      const stored = {
        stateVersion: 1,
        payload: { responses: ['a', 'b', 'c'], attempts: 1, checked: false, best: null },
      };
      const host = recordingHost({ stored });
      const element = await mount(VALID);
      expect(reported).toEqual([{ reason: 'uninterpretable' }]);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(`[${suggestedTagName}]`));
      expect(blanks(element).map((input) => input.value)).toEqual(['', '']);
      expect(host.events).toEqual([]);
    } finally {
      document.removeEventListener(DISCARD_EVENT, listener);
    }
  });

  test('a record arriving after the learner typed does not overwrite their work', async () => {
    const stored = {
      stateVersion: 1,
      payload: { responses: ['old', 'old'], attempts: 1, checked: false, best: null },
    };
    const host = recordingHost({ stored, read: 'held' });
    const element = await mount(VALID);
    await type(element, 0, 'new');
    host.release();
    await wait(0);
    await element.updateComplete;
    expect(blanks(element)[0].value).toBe('new');
  });
});

describe('review fixes', () => {
  test('a prose edit that keeps the answers keeps the typed work', async () => {
    const first = recordingHost();
    const before = await mount(VALID);
    await type(before, 0, 'Paris');
    const stored = first.stored;
    teardown();

    recordingHost({ stored });
    const element = await mount({ passage: VALID.passage.replace('capital', 'capitol') });
    expect(blanks(element)[0].value).toBe('Paris');
  });

  test('the same config pushed again keeps the work on screen and in the record', async () => {
    const host = recordingHost();
    const element = await mount({ ...VALID, maxAttempts: 3 });
    await type(element, 0, 'Paris');
    await type(element, 1, 'Thames');
    await check(element);
    element.config = { ...VALID, maxAttempts: 3 };
    await element.updateComplete;
    expect(blanks(element).map((input) => input.value)).toEqual(['Paris', 'Thames']);
    expect(one(element, '.summary')).not.toBeNull();
    expect(host.stored.payload.best).toBe(0.5);
  });

  test('a different passage starts a fresh activity and reads its own record', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await type(element, 0, 'Paris');
    const reads = host.reads.length;
    element.config = { passage: 'Salt is {{NaCl}}.' };
    await element.updateComplete;
    await wait(0);
    await element.updateComplete;
    expect(blanks(element).map((input) => input.value)).toEqual(['']);
    expect(host.reads.length).toBe(reads + 1);
  });
});

describe('the widget-owned deadline (CHANNEL-014)', () => {
  test('a write that never settles is reported as not saved (timeout)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    recordingHost({ write: 'never' });
    const element = await mount(VALID);
    await type(element, 0, 'Paris');
    await wait(DEADLINE_MS * 3);
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`^\\[${suggestedTagName}\\] .*not saved \\(timeout\\)`)),
    );
  });

  test('a read that never settles leaves the nub usable', async () => {
    recordingHost({ read: 'never' });
    const element = await mount(VALID);
    await wait(DEADLINE_MS * 3);
    await type(element, 0, 'Paris');
    expect(blanks(element)[0].value).toBe('Paris');
  });
});

describe('accessibility', () => {
  test('no state contains a live region of its own (A11Y-005)', async () => {
    recordingHost();
    const element = await mount({ ...VALID, maxAttempts: 2, showAnswers: true });
    expect(element.renderRoot.querySelector(LIVE_SELECTOR)).toBeNull();
    await type(element, 0, 'x');
    await check(element);
    expect(element.renderRoot.querySelector(LIVE_SELECTOR)).toBeNull();
    await retry(element);
    await check(element);
    expect(element.renderRoot.querySelector(LIVE_SELECTOR)).toBeNull();
  });

  test('focus() lands on the first blank', async () => {
    recordingHost();
    const element = await mount(VALID);
    expect(element.focus()).toBe(true);
    expect(element.renderRoot.activeElement).toBe(blanks(element)[0]);
  });
});

describe('authored text: the Markdown nodes survive an unrelated render', () => {
  const AUTHORED = {
    instructions: 'Read the [guide](https://example.com/guide) first.',
    passage:
      'The *capital* of France is {{Paris}}, on the [river](https://example.com/r) {{Seine}}.',
  };

  test('the instructions link and the passage nodes are the same nodes after typing and a preference push', async () => {
    recordingHost();
    const element = await mount(AUTHORED);
    const link = element.renderRoot.querySelector('.instructions a');
    const emphasis = element.renderRoot.querySelector('.passage em');
    const river = element.renderRoot.querySelector('.passage a');
    expect(link.getAttribute('href')).toBe('https://example.com/guide');
    expect(emphasis.textContent).toBe('capital');
    expect(river.getAttribute('href')).toBe('https://example.com/r');

    await type(element, 0, 'Paris');
    element.reducedMotion = true;
    element.contrast = 'more';
    await element.updateComplete;
    await check(element);

    expect(element.renderRoot.querySelector('.instructions a')).toBe(link);
    expect(element.renderRoot.querySelector('.passage em')).toBe(emphasis);
    expect(element.renderRoot.querySelector('.passage a')).toBe(river);
  });

  test('focus on an authored link survives a re-render', async () => {
    recordingHost();
    const element = await mount(AUTHORED);
    const link = element.renderRoot.querySelector('.passage a');
    link.focus();
    expect(element.renderRoot.activeElement).toBe(link);
    element.reducedMotion = true;
    await element.updateComplete;
    element.contentLanguage = 'en-GB';
    await element.updateComplete;
    expect(element.renderRoot.activeElement).toBe(link);
  });

  test('an address that is not https is not made a link', async () => {
    recordingHost();
    const element = await mount({
      instructions: 'See [this](http://example.com) and [that](javascript:alert(1)).',
      passage: 'A {{blank}}.',
    });
    const hrefs = [...element.renderRoot.querySelectorAll('.instructions a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(hrefs.filter((href) => href !== null)).toEqual([]);
  });
});

describe('where focus goes', () => {
  test('typing keeps focus in the same input across the renders it causes', async () => {
    recordingHost();
    const element = await mount(VALID);
    const input = blanks(element)[0];
    input.focus();
    await type(element, 0, 'P');
    await type(element, 0, 'Pa');
    expect(blanks(element)[0]).toBe(input);
    expect(element.renderRoot.activeElement).toBe(input);
  });

  test('Check puts focus on the verdict, and Try again on the first blank it cleared', async () => {
    recordingHost();
    const element = await mount({ ...VALID, maxAttempts: 3 });
    await type(element, 0, 'Paris');
    await type(element, 1, 'Thames');
    await check(element);
    expect(element.renderRoot.activeElement).toBe(one(element, '.summary'));
    await retry(element);
    expect(element.renderRoot.activeElement).toBe(blanks(element)[1]);
    expect(blanks(element).map((input) => input.value)).toEqual(['Paris', '']);
  });

  test('placing a word from the keyboard leaves focus on the select that was changed', async () => {
    recordingHost();
    const element = await mount(BANK);
    const select = blanks(element)[0];
    select.focus();
    await pick(element, 0, entryOf(element, 'Paris'));
    expect(blanks(element)[0]).toBe(select);
    expect(element.renderRoot.activeElement).toBe(select);
  });

  test('focus() says false without a config, for an unusable one, and true for a usable one', async () => {
    recordingHost();
    expect((await mount(null)).focus()).toBe(false);
    expect((await mount({ passage: 'No blanks here.' })).focus()).toBe(false);
    const element = await mount(VALID);
    expect(element.focus()).toBe(true);
    await type(element, 0, 'Paris');
    await check(element);
    expect(element.focus()).toBe(true);
  });
});
