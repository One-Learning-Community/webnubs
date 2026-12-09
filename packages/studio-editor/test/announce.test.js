// The announcement queue, asserted directly — because the browser test cannot.
//
// WHY THIS FILE EXISTS, STATED PLAINLY, BECAUSE IT WAS WRITTEN IN RESPONSE TO A
// VACUOUS CHECK RATHER THAN IN ANTICIPATION OF ONE.
//
// `test/live-region.test.js` has a case asserting that a busy form announces nothing.
// The `enabled` gate was then deliberately removed from `src/announce.js` to confirm
// that case would notice — and it did not. It passes whether the gate is there or
// not, because a busy form renders no fields, so a publish attempt validates nothing
// and there is nothing to announce either way. The case is TRUE and it is worth
// keeping; it is simply not evidence about the gate, and the phase's standing
// correction is that a check returning something is not a check that verified
// something.
//
// So the gate is asserted here, against the function, where it can be exercised
// without a form in the way. The same applies to the two properties A11Y-006 and
// A11Y-007 name: the ORDER of a burst and the SEPARATION of consecutive writes are
// properties of this module, and they are cheaper and sharper to assert here than
// through a rendered document.
//
// The microtask case is the one worth reading. "A later task" is easy to write and
// easy to get wrong: `queueMicrotask` and a resolved promise both look like
// deferral and both run in the SAME task, so both coalesce exactly as an immediate
// write does. Draining the microtask queue and finding the region still empty is
// what distinguishes a real task boundary from something that merely looks like one.

import { describe, expect, it } from 'vitest';
import { createAnnouncer } from '../src/announce.js';

/** One turn of the task queue — the boundary A11Y-007 is specified in terms of. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * A schedule that defers but hands the turn back, so a test can look between writes.
 *
 * Running the callback synchronously here would write the coalescing bug into the
 * test, which is why the real default is not replaceable by accident.
 */
function manualSchedule() {
  /** @type {Array<() => void>} */
  const pending = [];
  const schedule = (run) => pending.push(run);

  /**
   * Drain one turn at a time, recording the message WHEN IT CHANGES and which turn
   * changed it. On change rather than every turn, because the queue schedules one
   * final turn that finds nothing left — a reading taken unconditionally would report
   * the last message twice and say nothing about either property.
   */
  function drainRecording(announcer) {
    const seen = [];
    let last = '';
    for (let turn = 0; pending.length > 0; turn += 1) {
      pending.shift()();
      if (announcer.message.value !== last) {
        last = announcer.message.value;
        seen.push({ turn, text: last });
      }
    }
    return seen;
  }

  return { schedule, drainRecording, pending };
}

describe('one announcement', () => {
  it('reaches the message after a task, and not before', async () => {
    // ANTI-VACUITY FIRST. Every ordering and gating assertion below is satisfied by
    // an announcer that never writes anything at all.
    const announcer = createAnnouncer();
    announcer.announce('the first thing');

    expect(announcer.message.value).toBe('');
    await nextTask();
    expect(announcer.message.value).toBe('the first thing');
  });

  it('is not written by draining the microtask queue', async () => {
    // A11Y-007 SAYS TASK, AND THIS IS THE DIFFERENCE. `queueMicrotask` and an awaited
    // resolved promise both run before the browser does anything else, so an
    // implementation built on either would coalesce two writes exactly as an
    // immediate write does — while looking, in every other test, like deferral.
    const announcer = createAnnouncer();
    announcer.announce('the first thing');

    await Promise.resolve();
    await Promise.resolve();
    expect(announcer.message.value).toBe('');

    await nextTask();
    expect(announcer.message.value).toBe('the first thing');
  });
});

describe('several announcements enqueued in one task', () => {
  it('land one per turn, in the order they were enqueued', () => {
    const { schedule, drainRecording } = manualSchedule();
    const announcer = createAnnouncer({ schedule });

    announcer.announce('one');
    announcer.announce('two');
    announcer.announce('three');

    // Nothing yet: the FIRST write is deferred too, so that a message announced in
    // the same turn that mounts the region still has a region to be observed in.
    expect(announcer.message.value).toBe('');

    // A11Y-006 (the order) and A11Y-007 (the separation) in one assertion. An
    // implementation that wrote immediately produces a single entry — `three` — and
    // the first two are never spoken.
    expect(drainRecording(announcer)).toEqual([
      { turn: 0, text: 'one' },
      { turn: 1, text: 'two' },
      { turn: 2, text: 'three' },
    ]);
  });

  it('keeps the separation for a message enqueued while the queue is draining', () => {
    // The case a naive implementation gets wrong in the other direction: it defers
    // the first write, then writes the second one immediately because the queue was
    // already running.
    const { schedule, pending } = manualSchedule();
    const announcer = createAnnouncer({ schedule });

    announcer.announce('one');
    pending.shift()();
    expect(announcer.message.value).toBe('one');

    announcer.announce('two');
    // Still `one`: the arrival of a second message must not write it.
    expect(announcer.message.value).toBe('one');

    pending.shift()();
    expect(announcer.message.value).toBe('two');
  });
});

describe('the same message twice', () => {
  // THE CASE THE BLOCK ABOVE CANNOT SEE, AND THAT IS NOT AN ACCIDENT OF COVERAGE. Its
  // three strings are DISTINCT, so every assertion in it holds against an implementation
  // that only ever writes when the string changes — which is what a Vue ref does on its
  // own, comparing with `Object.is` and doing nothing when the value is unchanged. No
  // effect runs, the text node is not touched, and the accessibility tree sees no
  // mutation, which is the entire mechanism a live region announces by. Two `url` fields
  // holding the same bad scheme reported one verdict; a publish refused twice with an
  // unchanged count was a refusal announced once.

  it('writes it twice, with the region blanked between', () => {
    const { schedule, drainRecording } = manualSchedule();
    const announcer = createAnnouncer({ schedule });

    announcer.announce('the same verdict');
    announcer.announce('the same verdict');

    // THE BLANK IS ASSERTED RATHER THAN TOLERATED. Without it in the expected
    // sequence, a future change that removed the blanking would not fail here — it
    // would quietly collapse two announcements into one, which is the failure this
    // whole file exists to make loud.
    expect(drainRecording(announcer)).toEqual([
      { turn: 0, text: 'the same verdict' },
      { turn: 1, text: '' },
      { turn: 2, text: 'the same verdict' },
    ]);
  });

  it('separates the blank from the rewrite by a task, like every other pair', () => {
    // THE PAIR MUST NOT COALESCE, and one task is exactly where it would. Measured
    // rather than assumed: a blank and a rewrite inside ONE task leave the ref holding
    // the string it already held, and a batched effect — which is what a component
    // render is — runs once, with the final value, so the DOM is never mutated at all.
    // The turn boundary below is what makes the two writes two events.
    const { schedule, pending } = manualSchedule();
    const announcer = createAnnouncer({ schedule });

    announcer.announce('the same verdict');
    announcer.announce('the same verdict');

    pending.shift()();
    expect(announcer.message.value).toBe('the same verdict');

    pending.shift()();
    // A separate turn, and the region is empty in it. An implementation that blanked
    // and rewrote in one turn reads 'the same verdict' here and is indistinguishable
    // from one that never blanked.
    expect(announcer.message.value).toBe('');

    pending.shift()();
    expect(announcer.message.value).toBe('the same verdict');
  });

  it('leaves the order and the separation of what follows untouched', () => {
    // The repair costs one extra turn and must cost nothing else. A message queued
    // behind an identical pair still lands, in order, one per turn — so the blank is
    // an insertion into the sequence rather than a reordering of it.
    const { schedule, drainRecording } = manualSchedule();
    const announcer = createAnnouncer({ schedule });

    announcer.announce('one');
    announcer.announce('one');
    announcer.announce('two');

    expect(drainRecording(announcer)).toEqual([
      { turn: 0, text: 'one' },
      { turn: 1, text: '' },
      { turn: 2, text: 'one' },
      { turn: 3, text: 'two' },
    ]);
  });
});

describe('the gate', () => {
  it('drops a message while announcements are disabled', () => {
    const { schedule, pending } = manualSchedule();
    const announcer = createAnnouncer({ schedule, enabled: () => false });

    announcer.announce('while busy');

    // Nothing was even scheduled, which is the stronger statement: the message is
    // DROPPED rather than held. A queue that survived the busy state would announce a
    // burst of stale verdicts the moment the form became ready.
    expect(pending).toHaveLength(0);
    expect(announcer.size()).toBe(0);
    expect(announcer.message.value).toBe('');
  });

  it('lets the same message through once announcements are enabled', () => {
    // THE COMPLEMENT, and without it the case above is satisfied by an announcer that
    // drops everything.
    const { schedule, pending } = manualSchedule();
    let ready = false;
    const announcer = createAnnouncer({ schedule, enabled: () => ready });

    announcer.announce('while busy');
    ready = true;
    announcer.announce('once ready');

    pending.shift()();
    expect(announcer.message.value).toBe('once ready');
  });
});

describe('what is never written', () => {
  it('drops a non-string and the empty string', () => {
    const { schedule, pending } = manualSchedule();
    const announcer = createAnnouncer({ schedule });

    for (const value of ['', null, undefined, 0, false, {}, ['a']]) announcer.announce(value);

    // An empty announcement is a mutation of the region with nothing in it: it costs
    // a screen-reader user a pause and tells them nothing.
    expect(pending).toHaveLength(0);

    announcer.announce('a real one');
    expect(pending).toHaveLength(1);
  });
});
