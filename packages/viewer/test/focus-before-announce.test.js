// A11Y-008, asserted on the ORDER of one log and never on a duration.
//
// "Focus first, then speak" is a claim about sequence, and the tempting way to test a
// sequence is to do one thing, wait, do the other, and look. That test is a test about
// how fast the machine it ran on happened to be. A11Y-022 records that the absence of
// numeric bounds in the accessibility document is deliberate, and a millisecond in a test
// is the same guess as a millisecond in a requirement — it is simply a guess nobody
// reviews. So both paths write into ONE ordered array through the observers they already
// expose, the scheduler is driven by hand, and the assertion is `toEqual` on that array.
// Nothing here sleeps and nothing here reads a clock.
//
// ── WHICH CASE IS ACTUALLY EVIDENCE ABOUT THE GATE ──
//
// The design notes write the scenario as: request focus, then announce, then assert
// focus-then-announce. That case is true and it is NOT evidence, because the announcer
// defers every write by a task anyway — a focus move requested first is scheduled first
// and would run first with no gate in the drain at all. It is kept below as the
// specified scenario, labelled as what it is.
//
// The case that carries the property is the REVERSED one: announce first, request focus
// second, and still require focus to complete first. That is the only ordering a viewer
// cannot get for free, it is the ordering a real page produces constantly — a widget
// announces a verdict and the host then moves focus to what the learner asked to see —
// and removing the gate from the drain makes it, and only it, fail.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createAnnouncer } from '../src/announce.js';
import { createFocusQueue } from '../src/focus-queue.js';

/**
 * One scheduler, one log, both sides wired into them.
 *
 * The two modules do not know about each other: the announcer takes a `focusPending`
 * predicate and the caller hands it this queue's `pending`. Building that join here, in
 * the test, is the same join a viewer makes.
 */
function wired(focusOptions = {}) {
  /** @type {Array<() => void>} */
  const pending = [];
  const schedule = (run) => pending.push(run);

  /** @type {Array<[string, unknown]>} */
  const operations = [];

  const focus = createFocusQueue({
    schedule,
    onMove: ({ target, moved }) => operations.push(['focus', target.id, moved]),
    ...focusOptions,
  });

  const region = { textContent: '' };
  const announcer = createAnnouncer(region, { schedule, focusPending: focus.pending });
  announcer.onWrite((text) => operations.push(['announce', text]));

  function runToQuiescence() {
    for (let guard = 0; pending.length > 0; guard += 1) {
      if (guard > 200) throw new Error('the queue did not settle: it is rescheduling forever');
      pending.shift()();
    }
    return operations;
  }

  return { announcer, focus, region, operations, pending, runToQuiescence };
}

/** A widget that takes focus, answering FOCUS-001's boolean. */
function acceptingWidget(id) {
  let calls = 0;
  return {
    id,
    calls: () => calls,
    focus() {
      calls += 1;
      return true;
    },
  };
}

/**
 * A widget that refuses focus without moving it — FOCUS-002's shape.
 *
 * Any of its four cases produces this: no focusable content, a hidden or collapsed
 * region, not yet hydrated, or not connected to the document.
 */
function refusingWidget(id) {
  let calls = 0;
  return {
    id,
    calls: () => calls,
    focus() {
      calls += 1;
      return false;
    },
  };
}

describe('a focus move and an announcement pending together', () => {
  it('completes the focus move first even when the announcement was enqueued first', () => {
    // THE CASE THE GATE EXISTS FOR. Remove the `focusPending` check from the announcer's
    // drain and this is the assertion that fails.
    const { announcer, focus, runToQuiescence } = wired();
    const heading = acceptingWidget('notice-heading');

    announcer.announce('widget-a', 'Passed. 3 of 4 correct.');
    focus.requestFocus(heading);

    expect(runToQuiescence()).toEqual([
      ['focus', 'notice-heading', true],
      ['announce', 'Passed. 3 of 4 correct.'],
    ]);
  });

  it('completes the focus move first when it was requested first — the specified scenario', () => {
    // The scenario as first written. True, and true with or without the gate, which is why the case
    // above is the one that carries the property.
    const { announcer, focus, runToQuiescence } = wired();
    const heading = acceptingWidget('notice-heading');

    focus.requestFocus(heading);
    announcer.announce('widget-a', 'Passed. 3 of 4 correct.');

    expect(runToQuiescence()).toEqual([
      ['focus', 'notice-heading', true],
      ['announce', 'Passed. 3 of 4 correct.'],
    ]);
  });

  it('writes the announcement at all, and writes it once', () => {
    // ANTI-VACUITY. "Focus came before the announcement" is satisfied outright by an
    // announcer that never announces, which is also how this subsystem usually breaks.
    const { announcer, focus, region, runToQuiescence } = wired();

    announcer.announce('widget-a', 'Passed.');
    focus.requestFocus(acceptingWidget('notice-heading'));
    const operations = runToQuiescence();

    expect(operations.filter(([kind]) => kind === 'announce')).toEqual([['announce', 'Passed.']]);
    expect(region.textContent).toBe('Passed.');
  });

  it('does not drop or reorder the messages waiting behind the move', () => {
    // A given-back turn dequeues nothing. Three verdicts enqueued before the move still
    // arrive, in order, one per turn, after it.
    const { announcer, focus, runToQuiescence } = wired();

    announcer.announce('widget-a', 'one');
    announcer.announce('widget-b', 'two');
    announcer.announce('widget-a', 'three');
    focus.requestFocus(acceptingWidget('notice-heading'));

    expect(runToQuiescence()).toEqual([
      ['focus', 'notice-heading', true],
      ['announce', 'one'],
      ['announce', 'two'],
      ['announce', 'three'],
    ]);
  });
});

describe('a refused focus move', () => {
  it('settles rather than blocking the queue forever', () => {
    // A BLOCKED QUEUE IS SILENCE, which is this subsystem's failure mode rather than a
    // degradation of it. FOCUS-001 lets a widget answer `false`, and FOCUS-002 enumerates
    // four ordinary states in which it must — so a viewer that treated a refusal as an
    // unfinished operation would go quiet for the rest of the page's life the first time
    // a widget was asked for focus before it had hydrated.
    const { announcer, focus, runToQuiescence } = wired();
    const widget = refusingWidget('unhydrated-widget');

    announcer.announce('widget-a', 'Passed.');
    focus.requestFocus(widget);

    expect(runToQuiescence()).toEqual([
      ['focus', 'unhydrated-widget', false],
      ['announce', 'Passed.'],
    ]);
    expect(focus.pending()).toBe(false);
    expect(focus.settled()).toBe(1);
  });

  it('is asked exactly once, because FOCUS-004 forbids a second call', () => {
    // FOCUS-002's four states are all states a widget cannot leave inside the same task,
    // so a retry cannot succeed and a retry loop cannot terminate. FOCUS-003's "move on
    // to the next candidate" is the caller's move to make, and `onMove` is what reports
    // the refusal to it.
    const { announcer, focus, runToQuiescence } = wired();
    const widget = refusingWidget('unhydrated-widget');

    announcer.announce('widget-a', 'Passed.');
    focus.requestFocus(widget);
    runToQuiescence();

    expect(widget.calls()).toBe(1);
  });

  it('settles even when the target throws', () => {
    // A target whose `focus` throws is a bug in the target. It must not become permanent
    // silence in the live region.
    const { announcer, focus, pending, region } = wired();
    const exploding = {
      id: 'exploding',
      focus() {
        throw new Error('this widget is broken');
      },
    };

    announcer.announce('widget-a', 'Passed.');
    focus.requestFocus(exploding);

    pending.shift()(); // the drain, which gives its turn back
    expect(() => pending.shift()()).toThrow('this widget is broken');

    // The throw escaped — it is not swallowed — and the move settled anyway.
    expect(focus.pending()).toBe(false);
    expect(focus.settled()).toBe(1);

    for (let guard = 0; pending.length > 0; guard += 1) {
      if (guard > 200) throw new Error('the queue did not settle');
      pending.shift()();
    }
    expect(region.textContent).toBe('Passed.');
  });
});

describe('a target that is not a widget', () => {
  it('is reported as moved, because the DOM’s own focus() returns undefined', () => {
    // FOCUS-001's boolean is a WIDGET contract. A host-owned notice heading is an
    // ordinary element whose `focus()` returns `undefined`, and reading that as a refusal
    // would misreport every host-owned target on the page.
    const { announcer, focus, runToQuiescence } = wired();
    const headingElement = {
      id: 'over-budget-notice',
      focus() {
        return undefined;
      },
    };

    announcer.announce('widget-a', 'Passed.');
    focus.requestFocus(headingElement);

    expect(runToQuiescence()).toEqual([
      ['focus', 'over-budget-notice', true],
      ['announce', 'Passed.'],
    ]);
  });
});

describe('a learner-initiated focus change (D-19)', () => {
  it('does not delay a queued announcement', () => {
    // A learner pressing Tab is not a host operation and is not predictable, so it is not
    // a pending operation. The announcement lands on the FIRST turn — the same turn it
    // would land on with no focus queue in the picture at all — rather than waiting on a
    // focus change the host neither asked for nor can sequence against.
    const { announcer, focus, operations, pending } = wired();
    const widget = acceptingWidget('some-widget');

    announcer.announce('widget-a', 'Passed.');

    // The learner's own focus change: the element is focused directly, not through the
    // queue. Nothing about this reaches the host as a pending operation.
    widget.focus();

    expect(focus.pending()).toBe(false);
    pending.shift()();

    expect(operations).toEqual([['announce', 'Passed.']]);
    // And the queue is not merely quiet: it never saw a move at all, which is a different
    // fact from a move having finished.
    expect(focus.settled()).toBe(0);
  });

  it('is impossible to observe, because the module registers no focus listener', () => {
    // THE RULE ASSERTED STRUCTURALLY AS WELL AS BEHAVIOURALLY. The case above holds for a
    // queue that listened for `focusin` and simply had not heard one yet. Reading the
    // source is what makes "this module does not watch the learner" the thing under test
    // — the same move `packages/widget-base/test/no-lit-in-main.test.js` makes, and for
    // the same reason: an import or a call resolves and reports success, so the specifier
    // has to be read rather than executed.
    const source = readFileSync(new URL('../src/focus-queue.js', import.meta.url), 'utf8');

    // Anti-vacuity: a path that read nothing would satisfy every absence below.
    expect(source).toContain('export function createFocusQueue');
    expect(source.length).toBeGreaterThan(2000);

    expect(source).not.toMatch(/addEventListener\s*\(\s*['"`]focus/);
    expect(source).not.toMatch(/addEventListener\s*\(\s*['"`]blur/);
    expect(source).not.toMatch(/\bonfocusin\b|\bonfocusout\b/);
  });
});

describe('the assertions in this file', () => {
  it('never wait on a duration', () => {
    // A11Y-022's discipline applied to the test file itself: the absence of numeric
    // bounds is deliberate, and a sleep here would reintroduce one where nobody reviews
    // it. Every case above drives a hand-held scheduler instead.
    const source = readFileSync(
      new URL('./focus-before-announce.test.js', import.meta.url),
      'utf8',
    );

    // THE FRAGMENTS ARE SPLIT SO THIS FILE DOES NOT MATCH ITSELF. Written whole, each
    // name below would appear in this file's own source and the check would fail on the
    // very line that performs it — a self-scan's standing hazard, and the reason the
    // split is here rather than a cleverness to be tidied away later.
    const timers = new RegExp(
      ['set' + 'Timeout', 'set' + 'Interval', 'requestAnimation' + 'Frame'].join('|'),
    );
    const clocks = new RegExp(['performance' + '\\.now', 'Date' + '\\.now'].join('|'));

    // Anti-vacuity: a read that returned nothing satisfies both absences.
    expect(source.length).toBeGreaterThan(2000);
    expect(source).not.toMatch(timers);
    expect(source).not.toMatch(clocks);
  });
});
