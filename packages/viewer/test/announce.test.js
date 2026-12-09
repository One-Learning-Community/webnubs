// The announcement queue, asserted against the function rather than through a document.
//
// A11Y-006 (the ORDER of a burst) and A11Y-007 (the SEPARATION of consecutive writes)
// are properties of `src/announce.js`, and they are cheaper and sharper to assert here
// than through a rendered page. The browser tier's job is the things a function cannot
// show — that the region is singular in a real tree, that it is hidden the way that
// keeps it audible, and that a repeat mutates the DOM twice — and that is what
// `test/browser/live-region.test.js` does.
//
// THE MICROTASK CASE IS THE ONE WORTH READING. "A later task" is easy to write and easy
// to get wrong: a microtask callback and a resolved promise both look like deferral and
// both run in the SAME task, so both coalesce exactly as an immediate write does.
// Draining the microtask queue and finding the region still empty is what distinguishes
// a real task boundary from something that merely looks like one.
//
// AND THE DEFAULT IS ASSERTED SEPARATELY FROM THE INJECTED ONE. Every other case here
// installs a `schedule` the test drives by hand, which is the only way to look between
// two writes. That seam is also a hole: an implementation whose DEFAULT ran its argument
// synchronously would pass every one of those cases, because none of them uses the
// default. So the first block below uses the real one.

import { describe, expect, it } from 'vitest';
import { createAnnouncer } from '../src/announce.js';

/** One turn of the task queue — the boundary A11Y-007 is specified in terms of. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * A region stand-in: the queue touches `textContent` and nothing else.
 *
 * This is the seam `LiveRegion.vue` keeps between the component and the queue, carried
 * across. The queue does not know what a document is, which is what lets its ordering
 * property be asserted under Node.
 */
const fakeRegion = () => ({ textContent: '' });

/**
 * An announcer whose turns the test takes one at a time.
 *
 * Running the scheduled callback synchronously here would write the coalescing bug into
 * the test, which is why the real default is not replaceable by accident.
 */
function harness(options = {}) {
  /** @type {Array<() => void>} */
  const pending = [];
  const schedule = (run) => pending.push(run);
  const region = fakeRegion();
  const announcer = createAnnouncer(region, { schedule, ...options });

  /** Every write, with the turn it landed on. The blank is a write and is recorded. */
  const writes = [];
  let turn = -1;
  announcer.onWrite((text) => writes.push({ turn, text }));

  /** Run exactly one scheduled turn. */
  function step() {
    turn += 1;
    pending.shift()();
  }

  /** Run turns until the queue stops scheduling. */
  function runToQuiescence() {
    // Bounded so a spin fails as a test rather than as a hung run.
    for (let guard = 0; pending.length > 0; guard += 1) {
      if (guard > 200) throw new Error('the queue did not settle: it is rescheduling forever');
      step();
    }
    return writes;
  }

  return { announcer, region, pending, writes, step, runToQuiescence };
}

describe('the default scheduler', () => {
  it('writes the message after a task, and not before', async () => {
    // ANTI-VACUITY FIRST. Every ordering and dropping assertion below is satisfied by an
    // announcer that never writes anything at all, which is also the commonest way this
    // feature is broken.
    const region = fakeRegion();
    const announcer = createAnnouncer(region);
    announcer.announce('widget-a', 'the first thing');

    expect(region.textContent).toBe('');
    await nextTask();
    expect(region.textContent).toBe('the first thing');
  });

  it('is not a synchronous scheduler wearing a deferral’s clothes', () => {
    // THE HOLE THE INJECTED `schedule` OPENS, CLOSED. A default that ran its argument
    // synchronously would satisfy every case in this file that installs its own
    // scheduler — which is all of them but this block.
    const region = fakeRegion();
    const announcer = createAnnouncer(region);
    announcer.announce('widget-a', 'the first thing');
    expect(region.textContent).toBe('');
  });

  it('is not reached by draining the microtask queue', async () => {
    // A11Y-007 SAYS TASK, AND THIS IS THE DIFFERENCE. A microtask callback and an
    // awaited resolved promise both run before the browser does anything else, so an
    // implementation built on either would coalesce two writes exactly as an immediate
    // write does — while looking, in every other test, like deferral.
    const region = fakeRegion();
    const announcer = createAnnouncer(region);
    announcer.announce('widget-a', 'the first thing');

    await Promise.resolve();
    await Promise.resolve();
    expect(region.textContent).toBe('');

    await nextTask();
    expect(region.textContent).toBe('the first thing');
  });

  it('separates two messages by a task under the real scheduler too', async () => {
    const region = fakeRegion();
    const announcer = createAnnouncer(region);
    announcer.announce('widget-a', 'one');
    announcer.announce('widget-a', 'two');

    await nextTask();
    // ONE, not two. Under a coalescing implementation this reads 'two' and 'one' was
    // never spoken.
    expect(region.textContent).toBe('one');

    await nextTask();
    expect(region.textContent).toBe('two');
  });
});

describe('several announcements enqueued in one task', () => {
  it('land one per turn, in the order they were enqueued', () => {
    const { announcer, runToQuiescence } = harness();

    announcer.announce('widget-a', 'one');
    announcer.announce('widget-b', 'two');
    announcer.announce('widget-a', 'three');

    // A11Y-006 (the order) and A11Y-007 (the separation) in one assertion. An
    // implementation that wrote immediately produces a single entry — `three` — and the
    // first two are never spoken; one that wrote a burst in a single turn produces three
    // entries sharing a turn number.
    expect(runToQuiescence()).toEqual([
      { turn: 0, text: 'one' },
      { turn: 1, text: 'two' },
      { turn: 2, text: 'three' },
    ]);
  });

  it('keeps the separation for a message enqueued while the queue is draining', () => {
    // The case a naive implementation gets wrong in the other direction: it defers the
    // first write, then writes the second one immediately because the queue was already
    // running.
    const { announcer, region, step } = harness();

    announcer.announce('widget-a', 'one');
    step();
    expect(region.textContent).toBe('one');

    announcer.announce('widget-a', 'two');
    // Still `one`: the arrival of a second message must not write it.
    expect(region.textContent).toBe('one');

    step();
    expect(region.textContent).toBe('two');
  });

  it('defers the first write, so a message announced before the region is in the tree lands', () => {
    // A live region has to exist in the document before text is put into it, or the
    // platform has nothing to observe a change against. Deferring EVERY write removes the
    // first-write special case rather than leaving one for somebody to get wrong.
    const { announcer, region, pending } = harness();
    announcer.announce('widget-a', 'announced during mount');
    expect(region.textContent).toBe('');
    expect(pending).toHaveLength(1);
  });
});

describe('the same message twice', () => {
  // THE CASE DISTINCT STRINGS CANNOT SEE, AND THAT IS NOT AN ACCIDENT OF COVERAGE.
  // Writing a string a node already holds mutates nothing: the text node is not touched
  // and the accessibility tree sees no change, which is the entire mechanism a live
  // region announces by. Two attempts scored the same is a routine MCQ event.

  it('writes it twice, with the region blanked between', () => {
    const { announcer, runToQuiescence } = harness();

    announcer.announce('widget-a', 'Passed. 3 of 4 correct.');
    announcer.announce('widget-a', 'Passed. 3 of 4 correct.');

    // THE BLANK IS ASSERTED RATHER THAN TOLERATED. Without it in the expected sequence, a
    // future change that removed the blanking would not fail here — it would quietly
    // collapse two announcements into one, which is the failure this file exists to make
    // loud.
    expect(runToQuiescence()).toEqual([
      { turn: 0, text: 'Passed. 3 of 4 correct.' },
      { turn: 1, text: '' },
      { turn: 2, text: 'Passed. 3 of 4 correct.' },
    ]);
  });

  it('separates the blank from the rewrite by a task, like every other pair', () => {
    // THE PAIR MUST NOT COALESCE, and one task is exactly where it would. A blank and a
    // rewrite inside ONE task leave the node holding the string it already held and the
    // DOM is never mutated at all. The turn boundary below is what makes the two writes
    // two events.
    const { announcer, region, step } = harness();

    announcer.announce('widget-a', 'the same verdict');
    announcer.announce('widget-a', 'the same verdict');

    step();
    expect(region.textContent).toBe('the same verdict');

    step();
    // A separate turn, and the region is empty in it. An implementation that blanked and
    // rewrote in one turn reads 'the same verdict' here and is indistinguishable from one
    // that never blanked.
    expect(region.textContent).toBe('');

    step();
    expect(region.textContent).toBe('the same verdict');
  });

  it('leaves the order and the separation of what follows untouched', () => {
    // The repair costs one extra turn and must cost nothing else. A message queued behind
    // an identical pair still lands, in order, one per turn — so the blank is an insertion
    // into the sequence rather than a reordering of it.
    const { announcer, runToQuiescence } = harness();

    announcer.announce('widget-a', 'one');
    announcer.announce('widget-a', 'one');
    announcer.announce('widget-b', 'two');

    expect(runToQuiescence()).toEqual([
      { turn: 0, text: 'one' },
      { turn: 1, text: '' },
      { turn: 2, text: 'one' },
      { turn: 3, text: 'two' },
    ]);
  });

  it('repairs a repeat from a different origin too, because the region holds one string', () => {
    // The repeat check is against what the REGION holds, not against who said it. Two
    // widgets reporting the same verdict is the same swallow, and the learner is owed
    // both.
    const { announcer, runToQuiescence } = harness();

    announcer.announce('widget-a', 'Passed.');
    announcer.announce('widget-b', 'Passed.');

    expect(runToQuiescence().map((entry) => entry.text)).toEqual(['Passed.', '', 'Passed.']);
  });
});

describe('what is never written', () => {
  it('drops a non-string and the empty string at enqueue', () => {
    const { announcer, pending, writes } = harness();

    for (const value of ['', null, undefined, 0, false, {}, ['a']]) {
      announcer.announce('widget-a', value);
    }

    // An empty announcement is a mutation of the region with nothing in it: it costs a
    // screen-reader user a pause and tells them nothing. Nothing was even scheduled,
    // which is the stronger statement — the message is DROPPED rather than held.
    expect(pending).toHaveLength(0);
    expect(announcer.size()).toBe(0);
    expect(writes).toEqual([]);

    // THE COMPLEMENT, without which the case above is satisfied by an announcer that
    // drops everything.
    announcer.announce('widget-a', 'a real one');
    expect(pending).toHaveLength(1);
    expect(announcer.size()).toBe(1);
  });

  it('cannot spin on the repair, because the empty string never reaches the queue', () => {
    // The blank makes the region's text differ from the pending message, so the turn
    // after a repair always takes the write branch. If `announce` ever admitted `''`, a
    // blanked region and an empty pending message would match forever.
    const { announcer, runToQuiescence } = harness();

    announcer.announce('widget-a', 'x');
    announcer.announce('widget-a', 'x');
    announcer.announce('widget-a', 'x');

    // Three identical messages, two repairs, and it terminates. `runToQuiescence` throws
    // rather than hanging if it does not.
    expect(runToQuiescence().map((entry) => entry.text)).toEqual(['x', '', 'x', '', 'x']);
  });
});

describe('the write observer', () => {
  it('reports the blank as well as the message', () => {
    // An observer that hid the blank would be a filtered view of the writes, and the
    // repair could then be removed without any observer noticing.
    const { announcer, runToQuiescence } = harness();
    announcer.announce('widget-a', 'same');
    announcer.announce('widget-a', 'same');

    expect(runToQuiescence().filter((entry) => entry.text === '')).toHaveLength(1);
  });

  it('stops reporting once removed', () => {
    const region = fakeRegion();
    /** @type {Array<() => void>} */
    const pending = [];
    const announcer = createAnnouncer(region, { schedule: (run) => pending.push(run) });

    const seen = [];
    const off = announcer.onWrite((text) => seen.push(text));
    announcer.announce('widget-a', 'one');
    pending.shift()();
    expect(seen).toEqual(['one']);

    off();
    announcer.announce('widget-a', 'two');
    pending.shift()();
    // The write still happened — the observer is what stopped, not the queue.
    expect(region.textContent).toBe('two');
    expect(seen).toEqual(['one']);
  });
});
