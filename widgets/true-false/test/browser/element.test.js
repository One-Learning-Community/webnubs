// webnubs-true-false's behaviour tests, run in Chromium by `vitest.config.ts` beside this package.
//
// The statement-judgement nub: one authored statement, the learner judges it True or False,
// checks, and may try again within `maxAttempts`. These cases cover LIFECYCLE-010, the
// telemetry shapes (TELEMETRY-006..014), the stored record and its discard (STATE-001,
// STATE-006, STATE-020), the widget-owned deadline (CHANNEL-014) and the absence of a live
// region (A11Y-005). The radio keyboard is `keyboard.test.js`'s.

import { afterEach, describe, expect, test, vi } from 'vitest';
import { preferenceClasses, preferenceStyleSheet } from '@webnubs/widget-base';
import { suggestedTagName } from 'widget-under-test';
import {
  DEADLINE_MS,
  DISCARD_EVENT,
  LIVE_SELECTOR,
  VALID,
  check,
  checkedStates,
  choose,
  mount,
  one,
  options,
  recordingHost,
  retry,
  settle,
  teardown,
  text,
  verbs,
  wait,
} from './fixture.js';

afterEach(teardown);

const TRUE = 0;
const FALSE = 1;

describe('before and without a usable config (LIFECYCLE-010)', () => {
  test('no config: a notice, no control, no tab stop, no state read, no telemetry', async () => {
    const host = recordingHost();
    const element = await mount(null);

    expect(options(element)).toEqual([]);
    expect(one(element, 'button')).toBeNull();
    expect(one(element, '[tabindex]')).toBeNull();
    expect(one(element, '.notice')?.textContent).toContain(text('empty.heading'));
    expect(host.reads).toEqual([]);
    expect(host.events).toEqual([]);
    expect(host.announcements).toEqual([]);
  });

  // The statement is the one thing the widget insists on itself. The rest of the settings (a
  // missing answer, an undeclared key, a zero attempt limit) are the host's to refuse when it
  // accepts the content (FORM-055), so they are not cases here.
  const invalid = [
    ['an empty statement', { statement: '', answer: 'true' }],
    ['a missing statement', { answer: 'true' }],
  ];

  for (const [label, config] of invalid) {
    test(`${label} shows the error notice and no control`, async () => {
      const host = recordingHost();
      const element = await mount(config);

      expect(options(element)).toEqual([]);
      expect(one(element, 'button')).toBeNull();
      expect(one(element, '[tabindex]')).toBeNull();
      expect(one(element, '.notice')?.textContent).toContain(text('error.heading'));
      expect(host.reads).toEqual([]);
      expect(host.events).toEqual([]);
    });
  }
});

describe('the shared look (widget polish, 2026-12-14)', () => {
  test('rows, radios, buttons and a coloured feedback line with an icon', async () => {
    recordingHost();
    const element = await mount(VALID);
    const rows = options(element);
    expect(rows.every((row) => row.classList.contains('wn-option'))).toBe(true);
    expect(rows.every((row) => row.querySelector('.wn-mark.wn-mark--radio'))).toBe(true);
    expect(one(element, '.check').classList.contains('wn-btn--primary')).toBe(true);

    await choose(element, 1);
    expect(options(element)[1].classList.contains('is-selected')).toBe(true);
    expect(options(element)[1].querySelector('.wn-mark.is-on')).not.toBeNull();
    expect(options(element)[0].querySelector('.wn-mark.is-on')).toBeNull();

    await check(element);
    await wait(250);
    const wrong = options(element)[1];
    expect(wrong.classList.contains('is-incorrect')).toBe(true);
    expect(getComputedStyle(wrong).borderTopColor).toBe('rgb(143, 30, 24)');
    const feedback = one(element, '.feedback');
    expect(feedback.classList.contains('wn-feedback')).toBe(true);
    expect(feedback.classList.contains('wn-feedback--danger')).toBe(true);
    expect(feedback.querySelector('svg.wn-icon')).not.toBeNull();
    expect(one(element, '.verdict').classList.contains('wn-feedback__title')).toBe(true);
    const retry = one(element, '.retry');
    expect(retry.classList.contains('wn-btn--secondary')).toBe(true);
    expect(retry.querySelector('svg.wn-icon')).not.toBeNull();
  });

  test('a right answer turns its row and the feedback line the success colour', async () => {
    recordingHost();
    const element = await mount(VALID);
    await choose(element, 0);
    await check(element);
    await wait(250);
    expect(options(element)[0].classList.contains('is-correct')).toBe(true);
    expect(getComputedStyle(options(element)[0]).borderTopColor).toBe('rgb(3, 88, 124)');
    expect(one(element, '.feedback').classList.contains('wn-feedback--success')).toBe(true);
  });
});

describe('rendering', () => {
  test('a radiogroup labelled by the statement in the same root, and nothing emitted', async () => {
    const host = recordingHost();
    const element = await mount(VALID);

    const group = one(element, '[role="radiogroup"]');
    expect(group).not.toBeNull();
    const labelledBy = group.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    const label = element.shadowRoot.getElementById(labelledBy);
    expect(label).not.toBeNull();
    expect(label.classList.contains('statement')).toBe(true);
    expect(host.events).toEqual([]);
    expect(host.announcements).toEqual([]);
  });

  test('two radios, True then False, labelled from the runtime catalog, neither chosen', async () => {
    recordingHost();
    const element = await mount(VALID);

    expect(options(element).map((option) => option.textContent.trim())).toEqual([
      text('option.true'),
      text('option.false'),
    ]);
    expect(checkedStates(element)).toEqual(['false', 'false']);
    expect(one(element, '.check')?.textContent.trim()).toBe(text('action.check'));
    expect(one(element, '.retry')).toBeNull();
    expect(one(element, '.feedback')).toBeNull();
  });

  test('the statement renders Markdown, and an HTML string renders as literal text', async () => {
    recordingHost();
    const element = await mount({ statement: 'Water is **wet**. <em>not</em>', answer: 'true' });

    expect(one(element, '.statement strong')?.textContent).toBe('wet');
    expect(one(element, '.statement em')).toBeNull();
    expect(one(element, '.statement')?.textContent).toContain('<em>not</em>');
  });

  test('the attempt counter shows only when maxAttempts is authored', async () => {
    recordingHost();
    const unlimited = await mount(VALID);
    expect(one(unlimited, '.attempts')).toBeNull();

    const limited = await mount({ ...VALID, maxAttempts: 2 });
    expect(one(limited, '.attempts')?.textContent.trim()).toBe(
      text('attempt.counter').replace('{n}', '1').replace('{max}', '2'),
    );
  });
});

describe('choosing', () => {
  test('the first choice emits attempt.started once, and never a response', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await choose(element, FALSE);
    await choose(element, TRUE);

    expect(host.events).toEqual([{ verb: 'attempt.started', payload: {} }]);
    expect(checkedStates(element)).toEqual(['true', 'false']);
    expect(host.announcements).toEqual([]);
  });

  test('each choice writes the record', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await choose(element, TRUE);

    expect(host.writes).toEqual([
      { stateVersion: 1, payload: { attempt: 1, response: true, checked: false, best: null } },
    ]);
  });
});

describe('Check', () => {
  test('before any choice: the needs-an-answer message, and no scoring event', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await check(element);

    expect(one(element, '.needs-answer')?.textContent.trim()).toBe(text('needsAnswer'));
    expect(host.events).toEqual([]);
    expect(host.announcements).toEqual([text('needsAnswer')]);
    expect(one(element, '.feedback')).toBeNull();
    expect(one(element, '.check')).not.toBeNull();
  });

  test('the message clears when the learner chooses', async () => {
    recordingHost();
    const element = await mount(VALID);
    await check(element);
    await choose(element, TRUE);
    expect(one(element, '.needs-answer')).toBeNull();
  });

  test('a correct answer: started, responded, scored 1, one announcement, feedback', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await choose(element, TRUE);
    await check(element);

    expect(host.events).toEqual([
      { verb: 'attempt.started', payload: {} },
      {
        verb: 'item.responded',
        payload: { itemId: 'statement', itemKind: 'choice', response: true, judgement: 'correct' },
      },
      { verb: 'result.scored', payload: { score: 1, complete: true } },
    ]);
    expect(host.announcements).toEqual([text('verdict.correct')]);
    expect(one(element, '.verdict')?.textContent.trim()).toBe(text('verdict.correct'));
    expect(one(element, '.choice-feedback em')?.textContent).toBe('standard');
    expect(options(element).map((option) => option.getAttribute('aria-disabled'))).toEqual([
      'true',
      'true',
    ]);
    expect(one(element, '.check')).toBeNull();
    expect(host.writes.at(-1)).toEqual({
      stateVersion: 1,
      payload: { attempt: 1, response: true, checked: true, best: 1 },
    });
  });

  test('an incorrect answer: judged incorrect, scored 0, the false feedback shown', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await choose(element, FALSE);
    await check(element);

    expect(host.events.slice(1)).toEqual([
      {
        verb: 'item.responded',
        payload: {
          itemId: 'statement',
          itemKind: 'choice',
          response: false,
          judgement: 'incorrect',
        },
      },
      { verb: 'result.scored', payload: { score: 0, complete: true } },
    ]);
    expect(host.announcements).toEqual([text('verdict.incorrect.true')]);
    expect(one(element, '.verdict')?.textContent.trim()).toBe(text('verdict.incorrect.true'));
    expect(one(element, '.choice-feedback')?.textContent).toContain('it falls as altitude');
  });

  test('a false statement judged False is correct', async () => {
    const host = recordingHost();
    const element = await mount({ statement: 'Ice is hotter than steam.', answer: 'false' });
    await choose(element, FALSE);
    await check(element);

    expect(host.events.at(-1)).toEqual({
      verb: 'result.scored',
      payload: { score: 1, complete: true },
    });
    expect(host.announcements).toEqual([text('verdict.correct')]);
  });

  test('a missing answer reads as not "true" and does not crash', async () => {
    const host = recordingHost();
    const element = await mount({ statement: 'Ice is hotter than steam.' });
    await choose(element, FALSE);
    await check(element);

    expect(host.events.at(-1)).toEqual({
      verb: 'result.scored',
      payload: { score: 1, complete: true },
    });
  });

  test('with no authored feedback only the verdict is shown', async () => {
    recordingHost();
    const element = await mount({ statement: 'Ice is hotter than steam.', answer: 'false' });
    await choose(element, TRUE);
    await check(element);

    expect(one(element, '.verdict')?.textContent.trim()).toBe(text('verdict.incorrect.false'));
    expect(one(element, '.choice-feedback')).toBeNull();
  });

  test('an empty authored feedback string renders as no feedback', async () => {
    recordingHost();
    const element = await mount({ ...VALID, trueFeedback: '' });
    await choose(element, TRUE);
    await check(element);
    expect(one(element, '.choice-feedback')).toBeNull();
  });

  test('focus moves to the feedback region, because the pressed control is gone', async () => {
    recordingHost();
    const element = await mount(VALID);
    await choose(element, TRUE);
    await check(element);

    const feedback = one(element, '.feedback');
    expect(feedback.getAttribute('tabindex')).toBe('-1');
    expect(element.shadowRoot.activeElement).toBe(feedback);
  });

  test('after Check the options are inert', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await choose(element, TRUE);
    await check(element);
    const before = host.events.length;
    await choose(element, FALSE);

    expect(checkedStates(element)).toEqual(['true', 'false']);
    expect(host.events).toHaveLength(before);
  });
});

describe('Try again', () => {
  test('is offered with unlimited attempts, clears the choice and starts attempt 2', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await choose(element, TRUE);
    await check(element);
    expect(one(element, '.retry')?.textContent.trim()).toBe(text('action.retry'));

    const eventsBefore = host.events.length;
    await retry(element);

    expect(host.events).toHaveLength(eventsBefore);
    expect(checkedStates(element)).toEqual(['false', 'false']);
    expect(one(element, '.feedback')).toBeNull();
    expect(one(element, '.check')).not.toBeNull();
    expect(host.writes.at(-1)).toEqual({
      stateVersion: 1,
      payload: { attempt: 2, response: null, checked: false, best: 1 },
    });
    // Focus goes somewhere that exists: the option carrying the tab stop.
    expect(element.shadowRoot.activeElement).toBe(options(element)[TRUE]);
  });

  test('the next choice starts a new attempt, and a worse retry does not lower the score', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await choose(element, TRUE);
    await check(element);
    await retry(element);
    await choose(element, FALSE);
    await check(element);

    expect(verbs(host)).toEqual([
      'attempt.started',
      'item.responded',
      'result.scored',
      'attempt.started',
      'item.responded',
      'result.scored',
    ]);
    expect(host.events.at(-1).payload).toEqual({ score: 1, complete: true });
    expect(host.events.at(-2).payload.judgement).toBe('incorrect');
    // The announcement speaks this attempt's own verdict, not the retained score.
    expect(host.announcements).toEqual([text('verdict.correct'), text('verdict.incorrect.true')]);
  });

  test('a better retry raises the score', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await choose(element, FALSE);
    await check(element);
    await retry(element);
    await choose(element, TRUE);
    await check(element);

    const scored = host.events.filter((event) => event.verb === 'result.scored');
    expect(scored.map((event) => event.payload.score)).toEqual([0, 1]);
  });

  test('stops being offered when maxAttempts is reached', async () => {
    recordingHost();
    const element = await mount({ ...VALID, maxAttempts: 2 });
    await choose(element, FALSE);
    await check(element);
    expect(one(element, '.retry')).not.toBeNull();

    await retry(element);
    expect(one(element, '.attempts')?.textContent.trim()).toBe(
      text('attempt.counter').replace('{n}', '2').replace('{max}', '2'),
    );
    await choose(element, FALSE);
    await check(element);
    expect(one(element, '.retry')).toBeNull();
  });

  test('maxAttempts 1 offers no retry at all', async () => {
    recordingHost();
    const element = await mount({ ...VALID, maxAttempts: 1 });
    await choose(element, FALSE);
    await check(element);
    expect(one(element, '.retry')).toBeNull();
  });
});

describe('learner state', () => {
  test('a round trip restores the choice, the feedback and the attempt, silently', async () => {
    const first = recordingHost();
    const element = await mount({ ...VALID, maxAttempts: 3 });
    await choose(element, TRUE);
    await check(element);
    await retry(element);
    await choose(element, FALSE);
    await check(element);
    const stored = first.stored;
    expect(stored).toEqual({
      stateVersion: 1,
      payload: { attempt: 2, response: false, checked: true, best: 1 },
    });
    element.remove();
    first.detach();

    const second = recordingHost({ stored });
    const again = await mount({ ...VALID, maxAttempts: 3 });

    expect(second.reads).toEqual([{ contentInstanceId: 'instance-1', widgetId: 'nub-1' }]);
    expect(checkedStates(again)).toEqual(['false', 'true']);
    expect(one(again, '.verdict')?.textContent.trim()).toBe(text('verdict.incorrect.true'));
    expect(one(again, '.choice-feedback')).not.toBeNull();
    expect(one(again, '.attempts')?.textContent.trim()).toBe(
      text('attempt.counter').replace('{n}', '2').replace('{max}', '3'),
    );
    expect(second.events).toEqual([]);
    expect(second.announcements).toEqual([]);
    expect(second.writes).toEqual([]);
  });

  test('a restored, unchecked choice continues its attempt without a second start', async () => {
    const host = recordingHost({
      stored: {
        stateVersion: 1,
        payload: { attempt: 1, response: false, checked: false, best: null },
      },
    });
    const element = await mount(VALID);
    expect(checkedStates(element)).toEqual(['false', 'true']);

    await check(element);
    expect(verbs(host)).toEqual(['item.responded', 'result.scored']);
  });

  test('a record arriving after the learner acted does not overwrite their work', async () => {
    const host = recordingHost({
      read: 'held',
      stored: {
        stateVersion: 1,
        payload: { attempt: 1, response: false, checked: true, best: 0 },
      },
    });
    const element = await mount(VALID);
    await choose(element, TRUE);
    host.release();
    await settle(element);

    expect(checkedStates(element)).toEqual(['true', 'false']);
    expect(one(element, '.feedback')).toBeNull();
  });

  const discards = [
    ['an unknown version', { stateVersion: 2, payload: {} }, 'unknown-version'],
    ['a non-object', 'true', 'uninterpretable'],
    [
      'an unknown payload key',
      {
        stateVersion: 1,
        payload: { attempt: 1, response: true, checked: false, best: null, extra: 1 },
      },
      'uninterpretable',
    ],
    [
      'a response that is not a boolean or null',
      { stateVersion: 1, payload: { attempt: 1, response: 'yes', checked: false, best: null } },
      'uninterpretable',
    ],
    [
      'a best outside 0, 1 and null',
      { stateVersion: 1, payload: { attempt: 1, response: true, checked: true, best: 0.5 } },
      'uninterpretable',
    ],
    [
      'an attempt below 1',
      { stateVersion: 1, payload: { attempt: 0, response: null, checked: false, best: null } },
      'uninterpretable',
    ],
    [
      'a checked record with no response',
      { stateVersion: 1, payload: { attempt: 1, response: null, checked: true, best: 0 } },
      'uninterpretable',
    ],
  ];

  for (const [label, stored, reason] of discards) {
    test(`${label} is discarded and reported, and the nub starts clean`, async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const reported = [];
      const listener = (event) => reported.push(event.detail);
      document.addEventListener(DISCARD_EVENT, listener);
      try {
        const host = recordingHost({ stored });
        const element = await mount(VALID);

        expect(reported).toEqual([{ reason }]);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining(`[${suggestedTagName}]`));
        expect(checkedStates(element)).toEqual(['false', 'false']);
        expect(one(element, '.feedback')).toBeNull();
        expect(host.events).toEqual([]);
      } finally {
        document.removeEventListener(DISCARD_EVENT, listener);
      }
    });
  }
});

describe('the widget-owned deadline (CHANNEL-014)', () => {
  test('a read that never settles leaves the nub interactive after the deadline', async () => {
    const host = recordingHost({ read: 'never' });
    const element = await mount(VALID);
    await wait(DEADLINE_MS * 3);

    expect(host.signals[0]?.aborted).toBe(true);
    await choose(element, TRUE);
    await check(element);
    expect(verbs(host)).toEqual(['attempt.started', 'item.responded', 'result.scored']);
    expect(one(element, '.verdict')).not.toBeNull();
  });

  test('a read that throws is treated as no prior state', async () => {
    recordingHost({ read: 'throw' });
    const element = await mount(VALID);
    expect(options(element)).toHaveLength(2);
    expect(checkedStates(element)).toEqual(['false', 'false']);
  });

  test('a write that never settles is reported as not saved (timeout)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = recordingHost({ write: 'never' });
    const element = await mount(VALID);
    await choose(element, TRUE);
    await check(element);
    await wait(DEADLINE_MS * 3);

    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`^\\[${suggestedTagName}\\] .*not saved \\(timeout\\)`)),
    );
    expect(host.signals.at(-1)?.aborted).toBe(true);
    // The verdict never waited on the write.
    expect(one(element, '.verdict')).not.toBeNull();
  });
});

describe('accessibility', () => {
  test('no state contains a live region of its own (A11Y-005)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    // One host per mount: the recording host keeps one stored record, and a shared one would
    // restore the previous mount's checked attempt into the next.
    let host = recordingHost();
    const fresh = async (config) => {
      host.detach();
      host = recordingHost();
      return mount(config);
    };
    const states = [await fresh(null), await fresh({ statement: '', answer: 'true' })];

    states.push(await fresh(VALID));

    const needsAnswer = await fresh(VALID);
    await check(needsAnswer);
    states.push(needsAnswer);

    const checked = await fresh({ ...VALID, maxAttempts: 2 });
    await choose(checked, TRUE);
    await check(checked);
    states.push(checked);

    const retried = await fresh(VALID);
    await choose(retried, FALSE);
    await check(retried);
    await retry(retried);
    states.push(retried);

    for (const element of states) {
      expect(element.shadowRoot.querySelectorAll(LIVE_SELECTOR)).toHaveLength(0);
    }
  });

  test('contentLanguage sets lang and dir on the root region', async () => {
    recordingHost();
    const english = await mount(VALID, { contentLanguage: 'en-GB' });
    expect(one(english, '.root')?.getAttribute('lang')).toBe('en-GB');
    expect(one(english, '.root')?.getAttribute('dir')).toBe('ltr');

    const arabic = await mount(VALID, { contentLanguage: 'ar' });
    expect(one(arabic, '.root')?.getAttribute('lang')).toBe('ar');
    expect(one(arabic, '.root')?.getAttribute('dir')).toBe('rtl');
  });

  test('pushed preferences become classes on the root, and no media query is written', async () => {
    recordingHost();
    const element = await mount(VALID, { reducedMotion: true, contrast: 'more' });
    const root = one(element, '.root');
    expect(root?.hasAttribute('style')).toBe(false);
    expect(root?.classList.contains('reduced-motion')).toBe(true);
    expect(root?.classList.contains('contrast-more')).toBe(true);
    expect(token(root, '--wn-motion-duration')).toBe('0ms');

    const sheets = [...element.shadowRoot.adoptedStyleSheets]
      .map((sheet) =>
        'cssText' in sheet ? sheet.cssText : [...sheet.cssRules].map((r) => r.cssText).join('\n'),
      )
      .join('\n');
    expect(sheets).not.toMatch(/@media|prefers-/);
  });

  test('raised contrast with no theme is black on white with strong borders', async () => {
    recordingHost();
    const root = one(await mount(VALID, { contrast: 'more' }), '.root');
    expect(token(root, '--wn-fg')).toBe('#000000');
    expect(token(root, '--wn-surface')).toBe('#ffffff');
    expect(token(root, '--wn-border-width')).toBe('2px');
  });

  test('raised contrast keeps a dark theme, and raises its muted text and borders', async () => {
    recordingHost();
    await withTheme({ '--wn-fg': '#e8ebef', '--wn-surface': '#14171c' }, async () => {
      const root = one(await mount(VALID, { contrast: 'more' }), '.root');
      expect(token(root, '--wn-fg')).toBe('#e8ebef');
      expect(token(root, '--wn-surface')).toBe('#14171c');
      expect(token(root, '--wn-fg-muted-strong')).toBe('#e8ebef');
      expect(token(root, '--wn-border')).toBe('#e8ebef');
    });
  });

  test("a theme's contrast-more values win", async () => {
    recordingHost();
    await withTheme(
      { '--wn-fg': '#e8ebef', '--wn-surface': '#14171c', '--wn-contrast-more-fg': '#ffffff' },
      async () => {
        const root = one(await mount(VALID, { contrast: 'more' }), '.root');
        expect(token(root, '--wn-fg')).toBe('#ffffff');
        expect(token(root, '--wn-fg-muted-strong')).toBe('#ffffff');
        expect(token(root, '--wn-surface')).toBe('#14171c');
      },
    );
  });

  test('the shared sheet works the same for a plain HTMLElement (the README recipe)', async () => {
    class PlainWidget extends HTMLElement {
      constructor() {
        super();
        const shadow = this.attachShadow({ mode: 'open' });
        shadow.adoptedStyleSheets = [preferenceStyleSheet()];
        const root = document.createElement('div');
        root.className = `root ${preferenceClasses({ contrast: 'more', reducedMotion: true })}`;
        shadow.append(root);
      }
    }
    customElements.define('plain-preference-probe', PlainWidget);
    await withTheme({ '--wn-fg': '#e8ebef', '--wn-surface': '#14171c' }, async () => {
      const element = document.createElement('plain-preference-probe');
      document.body.append(element);
      try {
        const root = element.shadowRoot?.querySelector('.root');
        expect(token(root, '--wn-fg-muted-strong')).toBe('#e8ebef');
        expect(token(root, '--wn-surface')).toBe('#14171c');
        expect(token(root, '--wn-border-width')).toBe('2px');
        expect(token(root, '--wn-motion-duration')).toBe('0ms');
      } finally {
        element.remove();
      }
    });
  });

  test('no preference changes nothing', async () => {
    recordingHost();
    const root = one(await mount(VALID, { contrast: 'less' }), '.root');
    expect([...(root?.classList ?? [])]).toEqual(['root']);
    expect(token(root, '--wn-fg')).toBe('');
  });

  test('focus() is false before config, and lands on the option carrying the stop', async () => {
    recordingHost();
    const empty = await mount(null);
    expect(empty.focus()).toBe(false);

    const element = await mount(VALID);
    expect(element.focus()).toBe(true);
    expect(element.shadowRoot.activeElement).toBe(options(element)[TRUE]);
  });

  test('focus() is false when the nub is not connected', async () => {
    recordingHost();
    const element = await mount(VALID);
    element.remove();
    expect(element.focus()).toBe(false);
  });
});

/** A custom property's computed value on an element, trimmed and lower-cased. */
function token(element, name) {
  return getComputedStyle(/** @type {Element} */ (element))
    .getPropertyValue(name)
    .trim()
    .toLowerCase();
}

/** Run `body` with theme tokens set on the document root, removing them after. */
async function withTheme(tokens, body) {
  const style = document.documentElement.style;
  for (const [name, value] of Object.entries(tokens)) style.setProperty(name, value);
  try {
    await body();
  } finally {
    for (const name of Object.keys(tokens)) style.removeProperty(name);
  }
}
