// The mode flag and the attempt boundary, against a real element in a real engine.
//
// WHY THIS FILE EARNS THE BROWSER COST. Both claims are about things only an engine
// produces. The mode flag's observable consequence is a rendered control kind and a tab
// order, and the tab order is a property of a live document rather than of an attribute
// somebody wrote down. The attempt boundary's is a lifecycle callback firing at the moment
// an element is inserted into a document, which is precisely the event an approximation
// replaces with a function call.
//
// THE TWO REPEAT CASES LIVE HERE TOO, and they belong with the attempt boundary rather than
// beside the scoring arithmetic, because both are about this element's own idempotence: what
// happens when the same thing arrives twice. `TELEMETRY-024` and `TELEMETRY-025` make a host
// record two identical events as two and forbid it de-duplicating them, so a widget that
// emits a second scored event has caused a second result to be recorded — the tidying that
// would have hidden it is prohibited on the other side of the boundary.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  all,
  chosenIndexes,
  mount,
  multipleAnswerConfig,
  one,
  recordingHost,
  settle,
  singleAnswerConfig,
} from './fixture.js';

let host = null;
const mounted = [];

/** @param {HTMLElement} element */
function track(element) {
  mounted.push(element);
  return element;
}

afterEach(() => {
  host?.detach();
  host = null;
  while (mounted.length > 0) mounted.pop().remove();
  vi.restoreAllMocks();
});

/** @param {object[]} events */
const startEvents = (events) => events.filter((event) => event.verb === 'attempt.started');

/** @param {object[]} events */
const scoredEvents = (events) => events.filter((event) => event.verb === 'result.scored');

describe('answer-mode', () => {
  beforeEach(() => {
    host = recordingHost();
  });

  it('renders check controls for a multiple-answer configuration', async () => {
    const element = track(await mount(multipleAnswerConfig()));

    expect(one(element, '.options').getAttribute('role')).toBe('group');
    expect(all(element, '.option').map((option) => option.getAttribute('role'))).toEqual([
      'checkbox',
      'checkbox',
      'checkbox',
      'checkbox',
    ]);
  });

  it('makes every multiple-answer option its own stop in the tab order', async () => {
    // The control kind and the tab-order shape are the two observable halves of one
    // decision, so they are asserted together: a group of checkboxes with one roving stop
    // would satisfy the first assertion and be the audit finding A11Y-014 names.
    const element = track(await mount(multipleAnswerConfig()));

    expect(all(element, '.option').map((option) => option.tabIndex)).toEqual([0, 0, 0, 0]);
  });

  it('renders a single-select group with exactly one stop for a single-answer configuration', async () => {
    const element = track(await mount(singleAnswerConfig()));

    expect(one(element, '.options').getAttribute('role')).toBe('radiogroup');
    expect(all(element, '.option').map((option) => option.getAttribute('role'))).toEqual([
      'radio',
      'radio',
      'radio',
    ]);
    expect(all(element, '.option').filter((option) => option.tabIndex === 0)).toHaveLength(1);
  });

  it('does not change the control kind when a key is added to a multiple-answer question', async () => {
    // THE FLAG DECIDES AND THE KEY NEVER DOES. This is the same configuration with a third
    // correct answer: if the mode were derived from the key, nothing here would move — but
    // the derivation would already have flipped the two-key case, which the case above
    // covers. The pair together is what says the key is not consulted at either end.
    const withThirdKey = multipleAnswerConfig();
    withThirdKey.options[2] = { id: 'c', label: 'Gamma', correct: true };
    const element = track(await mount(withThirdKey));

    expect(all(element, '.option').map((option) => option.getAttribute('role'))).toEqual([
      'checkbox',
      'checkbox',
      'checkbox',
      'checkbox',
    ]);
    expect(all(element, '.option').map((option) => option.tabIndex)).toEqual([0, 0, 0, 0]);
  });

  it('stays a single-select group when the question has one option', async () => {
    // UI-SPEC E1 `zero-one-many`. One option is still the single-answer pattern, degenerated
    // to a group of one rather than promoted to something else.
    const element = track(
      await mount(singleAnswerConfig({ options: [{ id: 'a', label: 'Alpha', correct: true }] })),
    );

    expect(one(element, '.options').getAttribute('role')).toBe('radiogroup');
    expect(all(element, '.option').map((option) => option.getAttribute('role'))).toEqual(['radio']);
    expect(all(element, '.option').filter((option) => option.tabIndex === 0)).toHaveLength(1);
  });

  it('renders the error state when the key disagrees with the flag, rather than the wrong pattern', async () => {
    // Both directions, because the two failures are different mistakes: a multiple-answer
    // flag over a single key is a single-answer question wearing the wrong interaction
    // model, and a single-answer flag over two keys is an author who believes they authored
    // two correct answers and would have had one of them marked wrong.
    const oneKeyUnderMultiple = multipleAnswerConfig();
    oneKeyUnderMultiple.options[1] = { id: 'b', label: 'Beta', correct: false };

    const twoKeysUnderSingle = singleAnswerConfig();
    twoKeysUnderSingle.options[1] = { id: 'b', label: 'Beta', correct: true };

    for (const config of [oneKeyUnderMultiple, twoKeysUnderSingle]) {
      const element = track(await mount(config));
      expect(one(element, '.notice')).not.toBeNull();
      expect(one(element, '.options')).toBeNull();
      expect(all(element, '.option')).toHaveLength(0);
    }
  });

  it('renders the stated empty state rather than an empty group', async () => {
    const element = track(await mount(singleAnswerConfig({ options: [] })));

    expect(one(element, '.notice')).not.toBeNull();
    expect(one(element, '.notice-heading').textContent.trim()).toBe(
      'This question has no answer options',
    );
  });

  it('renders the stem and the labels as real text through the closed-set renderer', async () => {
    // The templates were asserted at the node tier when the renderer landed; that they commit
    // as real elements with real text nodes inside a shadow root is only assertable here.
    const element = track(await mount(singleAnswerConfig()));

    expect(one(element, '.question').textContent).toContain('Which one is');
    expect(one(element, '.question strong').textContent).toBe('true');
    expect(all(element, '.option-label').map((label) => label.textContent.trim())).toEqual([
      'Alpha',
      'Beta',
      'Gamma',
    ]);
  });

  it('renders an empty stem as empty content rather than as an error', async () => {
    // TEXT-008. An optional rich-text field left blank is the most common input a renderer
    // ever receives, and treating it as a parse failure turns an authoring decision into a
    // broken page.
    const element = track(await mount(singleAnswerConfig({ stem: '   ' })));

    expect(one(element, '.notice')).toBeNull();
    expect(one(element, '.question').textContent.trim()).toBe('');
    expect(all(element, '.option')).toHaveLength(3);
  });

  it('associates the group with the stem inside its own root', async () => {
    // A11Y-001 bans an IDREF CROSSING a root; it does not ban association inside one. The
    // misreading pushes an implementer toward duplicating the stem into an attribute, which
    // is strictly worse — invisible to sighted learners and free to drift.
    const element = track(await mount(singleAnswerConfig()));
    const group = one(element, '.options');

    expect(group.getAttribute('aria-labelledby')).toBe('stem');
    expect(element.renderRoot.getElementById('stem')).toBe(one(element, '.question'));
    expect(group.hasAttribute('aria-label')).toBe(false);
  });
});

describe('attempt-start', () => {
  it('emits nothing when the element is merely connected', async () => {
    // TELEMETRY-007, which the specification calls the most likely implementation mistake in
    // the whole document. Connection happens on a reload, on a lazy render and on any DOM
    // move; an attempt begins when the learner starts working.
    host = recordingHost();
    const element = track(await mount(singleAnswerConfig()));

    expect(startEvents(host.events)).toHaveLength(0);
    expect(element.isConnected).toBe(true);
  });

  it('emits exactly one on the first learner interaction, and none on the second', async () => {
    host = recordingHost();
    const element = track(await mount(singleAnswerConfig()));

    all(element, '.option')[0].click();
    await settle(element);
    expect(startEvents(host.events)).toHaveLength(1);
    expect(startEvents(host.events)[0].payload).toEqual({});

    all(element, '.option')[1].click();
    await settle(element);
    expect(startEvents(host.events)).toHaveLength(1);
    expect(chosenIndexes(element)).toEqual([1]);
  });

  it('emits a second only after a retry and another interaction', async () => {
    host = recordingHost();
    const element = track(await mount(singleAnswerConfig()));

    all(element, '.option')[0].click();
    await settle(element);
    one(element, '.submit').click();
    await settle(element);
    expect(startEvents(host.events)).toHaveLength(1);

    one(element, '.retry').click();
    await settle(element);
    // Pressing retry ENDS the previous attempt; it does not begin the next one. A start
    // event here would count an attempt the learner has not made yet, and a learner who
    // pressed retry and walked away would have made one attempt more than they made.
    expect(startEvents(host.events)).toHaveLength(1);

    all(element, '.option')[1].click();
    await settle(element);
    expect(startEvents(host.events)).toHaveLength(2);
  });

  it('emits none when an attempt is restored from saved state', async () => {
    // The case TELEMETRY-007's rationale is written about: a widget restoring saved state has
    // CONNECTED and has not started a new attempt. Treating the two as one inflates every
    // attempt count in every report built on this stream, invisibly, because nothing failed.
    // A VALUE RATHER THAN A STRING NOW: the host performs the only encoding on
    // the path, so what a widget reads back is a parsed record. A string fixture
    // here would be discarded as `not-a-record` and this case would then pass for the wrong
    // reason — no attempt-start event, because nothing was restored at all.
    host = recordingHost({ stored: { v: 1, s: ['b'], a: 1 } });
    const element = track(await mount(singleAnswerConfig()));

    expect(chosenIndexes(element)).toEqual([1]);
    expect(startEvents(host.events)).toHaveLength(0);
  });

  it('treats a committed empty selection as a real attempt', async () => {
    // The control is never made unavailable, so this is reachable by design rather than by
    // accident: committing nothing is a valid attempt that scores zero.
    host = recordingHost();
    const element = track(await mount(singleAnswerConfig()));

    expect(one(element, '.submit').hasAttribute('disabled')).toBe(false);
    one(element, '.submit').click();
    await settle(element);

    expect(startEvents(host.events)).toHaveLength(1);
    expect(scoredEvents(host.events)).toHaveLength(1);
    expect(scoredEvents(host.events)[0].payload).toEqual({ score: 0, complete: true });
  });

  it('renders the verdict in the same turn it scores, without waiting on the host', async () => {
    // A-10. The recording service returns nothing precisely so there is nothing to wait for,
    // which is why there is no loading state on this control and no spinner anywhere.
    host = recordingHost();
    const element = track(await mount(singleAnswerConfig({ passThreshold: 0.5 })));

    all(element, '.option')[0].click();
    await settle(element);
    one(element, '.submit').click();
    await element.updateComplete;

    expect(one(element, '.feedback')).not.toBeNull();
    expect(one(element, '.verdict').textContent.trim()).toBe('Passed');
    expect(host.announcements).toHaveLength(1);
  });

  it('keeps the options visible and stops them answering after a commit', async () => {
    // A-11. They are not replaced and not hidden: partial credit is meaningless if the
    // learner cannot see which options produced it.
    host = recordingHost();
    const element = track(await mount(multipleAnswerConfig()));

    all(element, '.option')[0].click();
    await settle(element);
    one(element, '.submit').click();
    await settle(element);

    const options = all(element, '.option');
    expect(options).toHaveLength(4);
    expect(options.map((option) => option.getAttribute('aria-disabled'))).toEqual([
      'true',
      'true',
      'true',
      'true',
    ]);

    options[1].click();
    await settle(element);
    expect(chosenIndexes(element)).toEqual([0]);
  });

  it('marks a missed key with visible text and not with colour alone', async () => {
    // A-13 and C-3. The third marker is the one implementations forget and the one a learner
    // most needs, and the label is visible text rather than an accessible-name attribute.
    host = recordingHost();
    const element = track(await mount(multipleAnswerConfig()));

    all(element, '.option')[0].click();
    await settle(element);
    all(element, '.option')[2].click();
    await settle(element);
    one(element, '.submit').click();
    await settle(element);

    expect(all(element, '.marker').map((marker) => marker.textContent.trim())).toEqual([
      'Correct',
      'Correct answer you missed',
      'Incorrect',
    ]);
    for (const marker of all(element, '.marker')) {
      expect(marker.hasAttribute('aria-label')).toBe(false);
      expect(marker.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('draws the shared rows, marks, statuses, buttons and feedback line', async () => {
    // The widget polish (2026-12-14): one look across the widgets, from widget-base's UI sheet.
    host = recordingHost();
    const element = track(await mount(multipleAnswerConfig()));

    const rows = all(element, '.option');
    expect(rows.every((row) => row.classList.contains('wn-option'))).toBe(true);
    expect(rows.every((row) => row.querySelector('.wn-mark.wn-mark--check'))).toBe(true);
    expect(one(element, '.submit').classList.contains('wn-btn--primary')).toBe(true);

    rows[0].click();
    await settle(element);
    expect(all(element, '.option')[0].classList.contains('is-selected')).toBe(true);
    expect(all(element, '.option')[0].querySelector('.wn-mark.is-on .wn-icon')).not.toBeNull();

    all(element, '.option')[2].click();
    await settle(element);
    one(element, '.submit').click();
    await settle(element);

    // Colours fade over the motion duration (120ms); read them once the fade has ended.
    await new Promise((done) => setTimeout(done, 250));
    const [right, missed, wrong] = [0, 1, 2].map((i) => all(element, '.option')[i]);
    expect(right.classList.contains('is-correct')).toBe(true);
    expect(missed.classList.contains('is-missed')).toBe(true);
    expect(wrong.classList.contains('is-incorrect')).toBe(true);
    expect(right.querySelector('.wn-status.wn-status--success')).not.toBeNull();
    expect(missed.querySelector('.wn-status.wn-status--success')).not.toBeNull();
    expect(wrong.querySelector('.wn-status.wn-status--danger')).not.toBeNull();
    expect(getComputedStyle(right).borderTopColor).toBe('rgb(3, 88, 124)');
    expect(one(element, '.feedback').classList.contains('wn-feedback')).toBe(true);
    expect(element.shadowRoot.adoptedStyleSheets.length).toBeGreaterThanOrEqual(3);
  });

  it('renders no feedback region at all before the first commit', async () => {
    // E5 `empty`, and A-9: not an empty box and not a placeholder.
    host = recordingHost();
    const element = track(await mount(singleAnswerConfig()));

    expect(one(element, '.feedback')).toBeNull();
    expect(one(element, '.options').hasAttribute('aria-describedby')).toBe(false);
  });

  describe('idempotency', () => {
    it('is inert on a second commit of an already-scored attempt', async () => {
      // WIDG-01's repeat probe. Two presses in one frame is the real shape of this: the
      // control is still in the document until the render that replaces it lands.
      host = recordingHost({});
      const element = track(
        await mount(singleAnswerConfig({ maxAttempts: 3, passThreshold: 0.5 })),
      );

      all(element, '.option')[0].click();
      await settle(element);

      const submit = one(element, '.submit');
      submit.click();
      submit.click();
      await settle(element);

      expect(scoredEvents(host.events)).toHaveLength(1);
      expect(one(element, '.verdict').textContent.trim()).toBe('Passed');
      expect(one(element, '.meta').textContent).toContain('Attempt 1 of 3');
      expect(host.announcements).toHaveLength(1);
    });
  });

  describe('concurrency', () => {
    it('applies a late write failure to the attempt it belongs to', async () => {
      // A rejection that arrived after the learner moved on must not roll back what they can
      // see. Nothing visible changes on a failed write in any case — the answer was scored
      // correctly and only the saving of it failed — so the property under test is that the
      // report names the attempt the write was issued for rather than the current one.
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      host = recordingHost({ deferWrites: true });
      const element = track(await mount(multipleAnswerConfig({ maxAttempts: 3 })));

      all(element, '.option')[0].click();
      await settle(element);
      one(element, '.submit').click();
      await settle(element);

      const attemptOneWrites = [...host.pending];
      expect(attemptOneWrites.length).toBeGreaterThanOrEqual(2);

      one(element, '.retry').click();
      await settle(element);
      all(element, '.option')[1].click();
      await settle(element);

      // Everything the learner can see belongs to attempt 2 before the late failures land.
      expect(one(element, '.meta').textContent).toContain('Attempt 2 of 3');
      expect(chosenIndexes(element)).toEqual([1]);
      expect(one(element, '.feedback')).toBeNull();

      for (const gate of attemptOneWrites) gate.settle({ ok: false, code: 'budget' });
      await settle(element);

      expect(chosenIndexes(element)).toEqual([1]);
      expect(one(element, '.feedback')).toBeNull();
      expect(one(element, '.meta').textContent).toContain('Attempt 2 of 3');

      const reports = warn.mock.calls.map(([message]) => String(message));
      expect(reports.some((message) => message.includes('Attempt 1'))).toBe(true);
      expect(reports.some((message) => message.includes('Attempt 2'))).toBe(false);
      expect(reports.some((message) => message.includes('budget'))).toBe(true);
    });
  });
});

describe('the widget-owned deadline (CHANNEL-014, F-18)', () => {
  // A HOST THAT NEVER ANSWERS IS THE CASE A DEADLINE EXISTS FOR. CHANNEL-014 puts the deadline
  // on the caller because a host that never resolves is also a host that never fires a timeout
  // of its own. `stateDeadlineMs` is shortened on the case class so the deadline is reached in
  // milliseconds; three of them is the wait, so the assertion is not a race with the timer.
  const DEADLINE_MS = 50;
  const wait = () => new Promise((resolve) => setTimeout(resolve, DEADLINE_MS * 3));

  it('settles a write the host never answers, and reports it against its attempt', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    host = recordingHost({ write: 'never' });
    const element = track(await mount(singleAnswerConfig(), {}, { deadlineMs: DEADLINE_MS }));

    all(element, '.option')[0].click();
    await settle(element);
    expect(host.writes.length).toBeGreaterThanOrEqual(1);
    const writeSignal = host.signals.at(-1);
    await wait();
    await settle(element);

    const reports = warn.mock.calls.map(([message]) => String(message));
    expect(
      reports.some((message) =>
        /\[webnubs-mcq\] Attempt 1: learner state was not saved \(timeout\)/.test(message),
      ),
    ).toBe(true);
    expect(writeSignal?.aborted).toBe(true);
    // Nothing visible changes on a failed write: the answer stands.
    expect(chosenIndexes(element)).toEqual([0]);
  });

  it('settles a read the host never answers, and leaves the question answerable', async () => {
    host = recordingHost({ read: 'never' });
    const element = track(await mount(singleAnswerConfig(), {}, { deadlineMs: DEADLINE_MS }));
    expect(host.reads.length).toBe(1);
    const readSignal = host.signals[0];
    await wait();
    await settle(element);

    expect(readSignal?.aborted).toBe(true);

    all(element, '.option')[0].click();
    await settle(element);
    expect(chosenIndexes(element)).toEqual([0]);
    expect(startEvents(host.events)).toHaveLength(1);
  });
});

describe('score-policy', () => {
  // WHAT `result.scored` NAMES, OBSERVED AT THE EMIT SITE RATHER THAN IN THE ARITHMETIC.
  //
  // `widgets/mcq/test/policy.test.js` sweeps `applyScorePolicy` exhaustively and is green,
  // and its greenness said nothing for a whole phase: the function's output reached learner
  // state and one line of confirmation copy, and never reached the event a host records.
  // These cases assert the payload a host is actually handed, which is the only place the
  // configured policy becomes a fact about the platform's record.
  //
  // THE `latest` CASE IS NOT REDUNDANT AND MUST NOT BE FOLDED INTO THE `highest` ONE. Under
  // `latest` the retained value IS the attempt's value, so the two policies disagree on the
  // second event and agree on the first. An implementation that ignored the policy and
  // always emitted the larger of the two numbers would satisfy the `highest` case alone.
  // The pair is what distinguishes "the policy is applied" from "the bigger number wins".

  /**
   * Two attempts against one question under one policy: the first correct, the second wrong.
   *
   * The host is built and detached inside this helper rather than shared through the
   * module-level one, because the case that runs both policies needs two of them and two
   * listeners on `document` at once would have the second answer the first's discovery.
   *
   * @param {string} policy Either `'highest'` or `'latest'`.
   * @returns {Promise<{element: HTMLElement, events: object[]}>}
   */
  async function twoAttempts(policy) {
    const local = recordingHost();
    const element = track(await mount(singleAnswerConfig({ scorePolicy: policy })));

    all(element, '.option')[0].click();
    await settle(element);
    one(element, '.submit').click();
    await settle(element);

    one(element, '.retry').click();
    await settle(element);

    // Under `latest` the retry can take something away and is gated by a confirmation;
    // under `highest` it cannot and there is nothing to answer. Answering the gate where it
    // exists is what makes the two sequences the same interaction rather than two different
    // ones, and asserting on its presence is the destructive-retry case's job, not this one.
    const proceed = one(element, '.confirm-proceed');
    if (proceed !== null) {
      proceed.click();
      await settle(element);
    }

    all(element, '.option')[1].click();
    await settle(element);
    one(element, '.submit').click();
    await settle(element);

    local.detach();
    return { element, events: local.events };
  }

  it('emits the retained score under `highest`, so a worse retry cannot lower the record', async () => {
    const { events } = await twoAttempts('highest');
    const scored = scoredEvents(events);

    expect(scored).toHaveLength(2);
    expect(scored[0].payload.score).toBe(1);
    // THE ASSERTION D4-10 WAS ABOUT. The second attempt earned zero and the record holds
    // one, because `highest` is the configured policy and this event carries the result of
    // record rather than the outcome of the attempt that triggered it.
    expect(scored[1].payload.score).toBe(1);
    expect(scored[1].payload.complete).toBe(true);

    // ONE SCORE FIELD AND NOT TWO. Carrying the attempt's own value alongside the retained
    // one would put a target-specific choice back in the neutral surface, which is the
    // thing TELEMETRY-017 exists to prevent.
    expect(Object.keys(scored[1].payload).sort()).toEqual(['complete', 'score']);
  });

  it('emits the attempt’s own score under `latest`, where the retained value is that attempt', async () => {
    const { events } = await twoAttempts('latest');
    const scored = scoredEvents(events);

    expect(scored).toHaveLength(2);
    expect(scored.map((event) => event.payload.score)).toEqual([1, 0]);
  });

  it('leaves `complete` true on every scored event under both policies', async () => {
    // TELEMETRY-014 makes the two dimensions independent and TELEMETRY-015 forbids
    // collapsing them. Changing what `score` names must not quietly couple them: a learner
    // who committed a worse answer finished an attempt just as much as one who improved.
    for (const policy of ['highest', 'latest']) {
      const { events } = await twoAttempts(policy);
      expect(scoredEvents(events).map((event) => event.payload.complete)).toEqual([true, true]);
    }
  });

  it('still holds the attempt’s own score on the element after a worse retry', async () => {
    // The attempt's value is still computed and still drives the verdict and the feedback
    // band the learner reads. What changed is which of the two numbers leaves the widget.
    const { element } = await twoAttempts('highest');

    expect(element.attemptScore).toBe(0);
    expect(element.retainedScore).toBe(1);
  });
});

// ── Authored Markdown is built once, and every learner-driven focus move lands ──

describe('authored-text', () => {
  const linked = () =>
    singleAnswerConfig({
      stem: 'Which is **true**? See [the guide](https://example.org/guide).',
      options: [
        { id: 'a', label: '*Alpha* [one](https://example.org/one)', correct: true },
        { id: 'b', label: '*Beta*', correct: false },
        { id: 'c', label: '*Beta*', correct: false },
      ],
      feedbackBands: [
        { from: 0, feedback: 'Try the **basics** again.' },
        { from: 0.5, feedback: 'Well on your way, see [more](https://example.org/more).' },
      ],
    });

  beforeEach(() => {
    host = recordingHost();
  });

  it('keeps the stem and option nodes across a selection and a pushed preference change', async () => {
    const element = track(await mount(linked()));
    const stem = one(element, '.question strong');
    const stemLink = one(element, '.question a');
    const alphaLink = one(element, '.option a');
    expect(stem).not.toBeNull();
    expect(stemLink).not.toBeNull();
    expect(alphaLink).not.toBeNull();

    all(element, '.option')[1].click();
    await settle(element);
    expect(one(element, '.question strong')).toBe(stem);
    expect(one(element, '.question a')).toBe(stemLink);
    expect(one(element, '.option a')).toBe(alphaLink);

    element.contrast = 'more';
    await settle(element);
    expect(one(element, '.question strong')).toBe(stem);
    expect(one(element, '.question a')).toBe(stemLink);
    expect(one(element, '.option a')).toBe(alphaLink);
  });

  it('keeps focus on a link in the stem and in an option through a re-render', async () => {
    const element = track(await mount(linked()));
    const stemLink = one(element, '.question a');
    stemLink.focus();
    expect(element.renderRoot.activeElement).toBe(stemLink);
    element.reducedMotion = true;
    await settle(element);
    expect(one(element, '.question a')).toBe(stemLink);
    expect(element.renderRoot.activeElement).toBe(stemLink);

    const optionLink = one(element, '.option a');
    optionLink.focus();
    all(element, '.option')[2].click();
    await settle(element);
    expect(one(element, '.option a')).toBe(optionLink);
    expect(element.renderRoot.activeElement).toBe(optionLink);
  });

  it('gives two options with the same text a node each', async () => {
    const element = track(await mount(linked()));
    const labels = all(element, '.option-label');
    const [, beta, gamma] = labels.map((label) => label.querySelector('em'));
    expect(beta).not.toBeNull();
    expect(gamma).not.toBeNull();
    expect(beta).not.toBe(gamma);
    expect(labels[1].textContent.trim()).toBe('Beta');
    expect(labels[2].textContent.trim()).toBe('Beta');
    // …and they stay two after a re-render.
    all(element, '.option')[2].click();
    await settle(element);
    expect(all(element, '.option-label')[1].textContent.trim()).toBe('Beta');
    expect(all(element, '.option-label')[2].textContent.trim()).toBe('Beta');
  });

  it('keeps the band feedback node while shown, and shows the band the score falls in', async () => {
    const element = track(await mount(linked()));
    all(element, '.option')[1].click();
    await settle(element);
    one(element, '.submit').click();
    await settle(element);
    expect(one(element, '.feedback').textContent).toContain('Try the basics again.');
    const strong = one(element, '.feedback strong');
    expect(strong).not.toBeNull();

    element.contrast = 'more';
    await settle(element);
    expect(one(element, '.feedback strong')).toBe(strong);

    one(element, '.retry').click();
    await settle(element);
    all(element, '.option')[0].click();
    await settle(element);
    one(element, '.submit').click();
    await settle(element);
    expect(one(element, '.feedback').textContent).toContain('Well on your way');
    expect(one(element, '.feedback a')).not.toBeNull();
    expect(one(element, '.feedback strong')).toBeNull();
  });
});

describe('learner-driven focus', () => {
  const active = (element) => element.renderRoot.activeElement;

  beforeEach(() => {
    host = recordingHost();
  });

  async function pressKey(element, target, key) {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true }),
    );
    await settle(element);
  }

  it('keeps focus on a single-answer option through the selection the activation key makes', async () => {
    const element = track(await mount(singleAnswerConfig()));
    const options = all(element, '.option');
    options[0].focus();
    await pressKey(element, options[0], 'ArrowDown');
    expect(active(element)).toBe(options[1]);
    expect(options.filter((option) => option.tabIndex === 0)).toEqual([options[1]]);

    await pressKey(element, options[1], ' ');
    expect(chosenIndexes(element)).toEqual([1]);
    expect(active(element)).toBe(options[1]);
    expect(all(element, '.option')[1]).toBe(options[1]);
  });

  it('keeps focus on a multiple-answer option through the selection the activation key makes', async () => {
    const element = track(await mount(multipleAnswerConfig()));
    const options = all(element, '.option');
    options[2].focus();
    await pressKey(element, options[2], ' ');
    expect(chosenIndexes(element)).toEqual([2]);
    expect(active(element)).toBe(options[2]);
    expect(options.every((option) => option.tabIndex === 0)).toBe(true);
  });

  it('draws the destructive proceed control in danger, border and fill, over the shared button', async () => {
    // The shared sheet is adopted BEFORE the widget's own, so a widget's own rule refines a
    // shared one at equal specificity (review, 2026-12-15: the border had turned accent).
    const element = track(await mount(singleAnswerConfig({ scorePolicy: 'latest' })));
    all(element, '.option')[0].click();
    await settle(element);
    one(element, '.submit').click();
    await settle(element);
    one(element, '.retry').click();
    await settle(element);
    const proceed = getComputedStyle(one(element, '.confirm-proceed'));
    expect(proceed.backgroundColor).toBe('rgb(143, 30, 24)');
    expect(proceed.borderTopColor).toBe('rgb(143, 30, 24)');
  });

  it('moves focus to the confirmation, and back to the retry control on Escape', async () => {
    const element = track(await mount(singleAnswerConfig({ scorePolicy: 'latest' })));
    all(element, '.option')[0].click();
    await settle(element);
    one(element, '.submit').click();
    await settle(element);
    one(element, '.retry').click();
    await settle(element);

    expect(active(element)).toBe(one(element, '.confirm-proceed'));
    await pressKey(element, one(element, '.confirm-proceed'), 'Escape');
    expect(one(element, '.confirm')).toBeNull();
    expect(active(element)).toBe(one(element, '.retry'));
  });

  it('returns focus to the retry control when the learner keeps their score', async () => {
    const element = track(await mount(singleAnswerConfig({ scorePolicy: 'latest' })));
    all(element, '.option')[0].click();
    await settle(element);
    one(element, '.submit').click();
    await settle(element);
    one(element, '.retry').click();
    await settle(element);
    one(element, '.confirm-cancel').click();
    await settle(element);
    expect(active(element)).toBe(one(element, '.retry'));
  });

  it('moves focus nowhere on selection, scoring or a retry that needs no confirmation', async () => {
    const element = track(await mount(singleAnswerConfig()));
    all(element, '.option')[0].click();
    await settle(element);
    expect(active(element)).toBeNull();
    one(element, '.submit').click();
    await settle(element);
    expect(active(element)).toBeNull();
    one(element, '.retry').click();
    await settle(element);
    expect(active(element)).toBeNull();
  });
});

describe('protocol-focus', () => {
  beforeEach(() => {
    host = recordingHost();
  });

  it('lands on the option carrying the tab stop for a single-answer question', async () => {
    const element = track(await mount(singleAnswerConfig()));
    const stop = all(element, '.option').find((option) => option.tabIndex === 0);
    expect(element.focus()).toBe(true);
    expect(element.renderRoot.activeElement).toBe(stop);
  });

  it('lands on the first option for a multiple-answer question', async () => {
    const element = track(await mount(multipleAnswerConfig()));
    expect(element.focus()).toBe(true);
    expect(element.renderRoot.activeElement).toBe(all(element, '.option')[0]);
  });

  it('lands on the feedback region once the attempt is scored', async () => {
    const element = track(await mount(singleAnswerConfig()));
    all(element, '.option')[0].click();
    await settle(element);
    one(element, '.submit').click();
    await settle(element);
    expect(element.focus()).toBe(true);
    expect(element.renderRoot.activeElement).toBe(one(element, '.feedback'));
  });

  it('reports false with no configuration, an empty question or an unreadable one', async () => {
    expect(track(await mount(undefined)).focus()).toBe(false);
    expect(track(await mount(singleAnswerConfig({ options: [] }))).focus()).toBe(false);
    expect(track(await mount({ stem: 5 })).focus()).toBe(false);
  });
});
