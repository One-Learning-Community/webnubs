// What the container says out loud, and the four things it must never say.
//
// ── WHY THIS FILE EARNS THE BROWSER COST ──
//
// Every claim here is about a shared, ordered, spaced queue that only exists once a real host
// has mounted a real region on a real page. `A11Y-004` fixes the count of live regions at one,
// `A11Y-006` orders the writes and `A11Y-007` spaces them one task apart — so "the container
// announced once" is a statement about a sequence of turns in an engine, not about a function
// having been called. A unit test that spied on a method would say the method ran and would be
// silent on all three properties that make the announcement audible.
//
// ── THE ANNOUNCEMENTS ARE READ FROM THE HOST'S WRITE LOG, NOT FROM THE DOM ──
//
// `packages/viewer/src/announce.js` exports `onWrite` for exactly this: an ordered log of every
// write to the region, including the blanks the repeat-repair makes. Reading
// `region.textContent` instead would see only the LAST thing written and would be blind to the
// case this file exists to catch — two announcements where there should be one, the first of
// which is gone by the time anybody looks.
//
// THIS IS THE CONTAINER FIXTURE'S EQUIVALENT OF THE FIVE EARLIER WIDGETS' RECORDING HOST, AND
// THE DIFFERENCE IS WORTH NAMING. Those fixtures build a four-function object and record what
// the widget passed it; `./fixture.js` boots the REAL viewer, for the reason its header states
// at length, so there is no recording object to read. The write log is the closest true
// equivalent, and it differs in one way that is checked rather than assumed: it records what
// was WRITTEN, and an enqueued message could in principle be dropped by `A11Y-009`'s depth cap
// and never appear. So every case that counts announcements also asserts the queue drained to
// zero, which makes "written" and "enqueued" the same set for the whole of this file.
//
// AND NOTHING ELSE ON THESE PAGES ANNOUNCES. The stub leaves declare `recordEvent` and never
// touch `announce`, so a write in this log came from the container. The mount, aggregate and
// availability cases below assert an EMPTY log, which is only meaningful because a step change
// on the same page fills it — every negative case here is paired with the positive that proves
// the instrument works.

import { afterEach, describe, expect, it } from 'vitest';

import {
  boot,
  containerElement,
  containerEnvelope,
  leafElements,
  settle,
  teardown,
} from './fixture.js';

afterEach(teardown);

/**
 * Every write to the host's one live region, in order, with the blanks separated out.
 *
 * The repeat-repair writes an empty string before re-writing an identical message, which is a
 * mutation of the region rather than an announcement — `announce.js` drops the empty string at
 * the door, so a blank in this log is never something a widget asked for. Counting it as an
 * announcement would make "announced once" arithmetic that depends on what was said last.
 *
 * @param {any} viewer
 * @returns {{said: string[], blanks: number, pending: () => number}}
 */
function announcements(viewer) {
  /** @type {string[]} */
  const said = [];
  const log = { said, blanks: 0, pending: () => viewer.internals.announcer.size() };
  viewer.internals.announcer.onWrite((text) => {
    if (text === '') log.blanks += 1;
    else said.push(text);
  });
  return log;
}

/** The container's two controls, by the parts the stylesheet and the contract name. */
const control = (container, which) => container.renderRoot.querySelector(`[part="${which}"]`);

/** The deepest focused node, across every open shadow root on the way down. */
function deepActive() {
  let node = document.activeElement;
  while (node?.shadowRoot?.activeElement != null) node = node.shadowRoot.activeElement;
  return node;
}

/** A two-slot container whose slots carry no authored label (ENVELOPE-032 permits it). */
const unlabelledEnvelope = () =>
  containerEnvelope({
    slots: [
      { slotId: 'intro', childWidgetId: 'child-alpha' },
      { slotId: 'finale', childWidgetId: 'child-beta' },
    ],
  });

describe('container-step-announcement', () => {
  it('container-step-announcement says the position, the total and the label, once (AN-1)', async () => {
    const { root, viewer } = await boot(containerEnvelope());
    const container = containerElement(root);
    const log = announcements(viewer);

    control(container, 'next').click();
    await settle();

    // ONE SENTENCE, WHOLE. Not a position announcement followed by a label announcement, which
    // is what a concatenating implementation produces and what `A11Y-007` forbids: two writes in
    // two turns for one thing that happened, the second displacing whatever was behind it.
    expect(log.said).toEqual(['Step 2 of 2: The real question']);
    expect(log.pending()).toBe(0);
    expect(log.blanks).toBe(0);
  });

  it('container-step-announcement carries the lock in the SAME sentence (AN-2)', async () => {
    const { root, viewer } = await boot(containerEnvelope());
    const container = containerElement(root);

    container.slotAvailability = { intro: true, finale: false };
    await settle();

    // THE AVAILABILITY PUSH ITSELF SAID NOTHING — the recorder is attached after it, and the
    // dedicated case below asserts the same thing with the recorder attached before.
    const log = announcements(viewer);
    control(container, 'next').click();
    await settle();

    // ONE announcement for one fact: where the learner now is, and that it is locked. A second
    // announcement saying `Locked.` would be the same fact arriving in a separate turn, and the
    // learner would have no way to know the two belonged together.
    expect(log.said).toEqual(['Step 2 of 2: The real question. Locked.']);
    expect(log.pending()).toBe(0);
  });

  it('container-step-announcement resolves the unlabelled-and-locked family rather than a gap', async () => {
    // THE AUTHOR-ADDED KEY FAMILY, EXERCISED. The Copywriting Contract's table gives `.step`,
    // `.step.unlabelled` and `.step.locked` and stops; the fourth combination was added
    // because resolving it through `.step.locked` would leave `{label}` standing on screen and
    // resolving it through `.step.unlabelled` would drop the word `Locked` in exactly the case a
    // learner most needs it. This is the case that would have been silently lost.
    const { root, viewer } = await boot(unlabelledEnvelope());
    const container = containerElement(root);

    container.slotAvailability = { intro: true, finale: false };
    await settle();

    const log = announcements(viewer);
    control(container, 'next').click();
    await settle();

    expect(log.said).toEqual(['Step 2 of 2. Locked.']);
    // Neither degraded form: no dangling placeholder, and the lock is not missing.
    expect(log.said[0]).not.toContain('{');
    expect(log.said[0]).toContain('Locked');
  });

  it('container-step-announcement moves focus BEFORE it enqueues anything (A11Y-008)', async () => {
    // ── THE MECHANISM, NAMED: STATEMENT ORDER IN ONE TASK ──
    //
    // Inside `move()` the order is `performUpdate()`, then `focus()`, then `announce()`, all in
    // a single task, with no timer and no second queue. The host has a mechanism of its own —
    // `announce.js` defers every write to a later task and gives that turn back while
    // `focus-queue.js` reports a HOST-initiated move outstanding — but that one is not what
    // carries this case: a widget moving focus inside its own click handler is invisible to the
    // host's focus queue, so the widget's statement order is the whole of the guarantee here.
    //
    // ── AND THAT IS WHY THE OBSERVATION IS THE QUEUE DEPTH AND NOT THE WRITE LOG ──
    //
    // The write always lands in a later task, so a container that announced FIRST and focused
    // second would produce an identical write log, an identical region and an identical final
    // focus. Every end-state assertion is blind to the swap. What is not blind to it is the
    // depth of the host's queue AT THE INSTANT FOCUS MOVES: `focusin` fires synchronously
    // inside `focus()`, and `announce()` pushes onto the queue synchronously before scheduling
    // the drain — so focus-first observes an EMPTY queue and announce-first observes one entry.
    // Verified by mutation: swapping the two statements in `move()` fails this case and no
    // other in this file.
    //
    // Moving focus interrupts speech in progress, so an announcement written first is not
    // delayed by the focus move — it is cut off mid-word by the accessible name of whatever just
    // received focus, and the learner never hears it.
    const { root, viewer } = await boot(containerEnvelope());
    const container = containerElement(root);
    const log = announcements(viewer);

    /** @type {number[]} */
    const queuedWhenFocusMoved = [];
    const record = () => queuedWhenFocusMoved.push(viewer.internals.announcer.size());
    document.addEventListener('focusin', record, true);

    const before = deepActive();
    control(container, 'next').click();
    document.removeEventListener('focusin', record, true);

    // FOCUS MOVED, ONCE, AND NOTHING WAS ENQUEUED WHEN IT DID.
    expect(queuedWhenFocusMoved).toEqual([0]);

    // SYNCHRONOUS, WITH NO `await` BETWEEN THE CLICK AND THESE LINES.
    const focusedImmediately = deepActive();
    expect(log.said).toEqual([]);
    expect(focusedImmediately).not.toBe(before);
    expect(container.renderRoot.contains(focusedImmediately)).toBe(true);

    await settle();

    // AND THE ANNOUNCEMENT REALLY ARRIVED, so the emptiness above is an ordering result rather
    // than a container that never announces at all.
    expect(log.said).toEqual(['Step 2 of 2: The real question']);
    expect(deepActive()).toBe(focusedImmediately);
  });

  it('container-step-announcement says nothing at mount (AN-5)', async () => {
    // A page of containers announcing themselves as they boot is `04-UI-SPEC.md` M-4's page of
    // widgets narrating its own construction.
    //
    // THE ASSERTION IS MADE WITHOUT A RECORDER, AND IT HAS TO BE. `announce.js`'s log can only
    // be subscribed to once `createViewer` has built the announcer, which is inside `boot()` —
    // so a recorder attached afterwards is attached too late to see a mount-time write. The two
    // lines below close that gap completely instead: a mount announcement has exactly two places
    // it can be by the time `boot()` returns, WRITTEN to the region or still QUEUED, and both
    // are checked. There is no third.
    const { root, viewer } = await boot(containerEnvelope());
    const container = containerElement(root);
    const region = document.querySelector('[data-wn-live-region]');
    expect(region).not.toBeNull();
    expect(region.textContent).toBe('');
    expect(viewer.internals.announcer.size()).toBe(0);

    // ANTI-VACUITY. The region is empty because nothing was said, not because the container was
    // never wired to the queue — one step change fills it.
    const log = announcements(viewer);
    control(container, 'next').click();
    await settle();
    expect(log.said).toHaveLength(1);
  });

  it('container-step-announcement says nothing for an aggregate, an availability push or a child result (AN-4)', async () => {
    const { root, viewer } = await boot(containerEnvelope());
    const container = containerElement(root);
    const log = announcements(viewer);

    // ── THREE PUSHES AND ONE CHILD EVENT, EACH DRIVEN THROUGH ITS REAL PATH ──
    //
    // The child's score goes through the host's real ledger, which computes the aggregate and
    // pushes it back, so this is the aggregate arriving the way it arrives on a real page rather
    // than a property assignment standing in for it.
    leafElements(root)[0].score(0.5);
    await settle();
    expect(container.aggregate).toEqual({ state: 'scored', value: 0.5 });
    expect(log.said).toEqual([]);

    container.slotAvailability = { intro: true, finale: false };
    await settle();
    expect(log.said).toEqual([]);

    container.slotAvailability = { intro: false, finale: false };
    await settle();
    expect(log.said).toEqual([]);

    leafElements(root)[1].score(1);
    await settle();
    expect(log.said).toEqual([]);
    expect(log.pending()).toBe(0);

    // ANTI-VACUITY, AND IT MATTERS MOST HERE. Four negative assertions in a row would all pass
    // against a recorder attached to the wrong viewer, a queue that never drains, or a container
    // with no `announce` capability at all.
    //
    // THE SENTENCE IS THE UNLOCKED ONE, AND THAT IS A FACT ABOUT WHO OWNS `slotAvailability`.
    // The map is a HOST push, and the host recomputes and re-pushes it whenever a
    // child records a result — so the second `score` above overwrote the locked map this test
    // assigned by hand two statements earlier. Asserting the locked form here would be
    // asserting that a hand-assigned host property survives the host, which it does not and
    // should not. The lock's own announcement is `container-step-announcement carries the lock
    // in the SAME sentence`, where nothing intervenes between the push and the move.
    control(container, 'next').click();
    await settle();
    expect(log.said).toEqual(['Step 2 of 2: The real question']);
  });
});

describe('container-boundary-refusal-announced', () => {
  it('container-boundary-refusal-announced says why `Previous step` did nothing at step 1 (AN-3, SQ-3)', async () => {
    // `A11Y-015`'s rationale objects to the SILENCE, not to the refusal. Absence 5 in
    // `src/index.js`'s header is the other half of this decision: neither control is ever
    // disabled, because a control that cannot take focus announces nothing about why.
    const { root, viewer } = await boot(containerEnvelope());
    const container = containerElement(root);
    const log = announcements(viewer);

    expect(container.currentStep).toBe(0);
    control(container, 'previous').click();
    await settle();

    expect(log.said).toEqual(['This is the first step. Step 1 of 2.']);
    expect(container.currentStep).toBe(0);
    expect(log.pending()).toBe(0);
  });

  it('container-boundary-refusal-announced says why `Next step` did nothing at the last step (AN-3, SQ-4)', async () => {
    const { root, viewer } = await boot(containerEnvelope());
    const container = containerElement(root);
    const log = announcements(viewer);

    control(container, 'next').click();
    await settle();
    expect(container.currentStep).toBe(1);

    control(container, 'next').click();
    await settle();

    expect(log.said).toEqual([
      'Step 2 of 2: The real question',
      'This is the last step. Step 2 of 2.',
    ]);
    expect(container.currentStep).toBe(1);
    expect(log.pending()).toBe(0);
  });

  it('container-boundary-refusal-announced carries the position and the total, exactly as a move does', async () => {
    // THE TWO FACTS ARE THE SAME TWO FACTS. A refusal that said only `This is the first step.`
    // would leave a learner inside the child knowing a direction is exhausted and still not
    // knowing where they are — which is AN-1's gap reopened at the one moment the learner is
    // most likely to be lost.
    const { root, viewer } = await boot(containerEnvelope());
    const container = containerElement(root);
    const log = announcements(viewer);

    control(container, 'previous').click();
    await settle();

    expect(log.said[0]).toContain('Step 1 of 2');
    expect(log.said[0]).not.toContain('{');
  });
});
