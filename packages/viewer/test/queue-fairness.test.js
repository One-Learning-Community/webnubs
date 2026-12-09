// D-18: the queue is bounded, and the bound is per-origin rather than global.
//
// WHAT THE CAP IS FOR. The live region is shared and any widget on the page can put text
// into it (A11Y-004 — there is only the one). A widget announcing in a loop would
// otherwise starve every other widget's announcements indefinitely, and the learner would
// hear one widget forever. A11Y-009 makes dropping a MAY rather than a MUST, and the
// viewer adopts it because the viewer is multi-widget by construction — the case the
// permission exists for is the viewer's default case.
//
// WHY THE ASSERTIONS ARE ON THE DRAINED SEQUENCE. The queue's contents are not exposed
// and should not be: what a learner gets is the sequence of writes, so that is what is
// asserted. A test reading a private array could pass while the drain reordered
// everything on the way out.
//
// EVERY CASE HERE HAS ITS COMPLEMENT. "Entries were dropped" is satisfied by a queue that
// drops everything, so each dropping case is paired with a run under a cap high enough
// that nothing is dropped. The eviction has to be caused by the cap to be evidence about
// the cap.

import { describe, expect, it } from 'vitest';
import { createAnnouncer } from '../src/announce.js';

const fakeRegion = () => ({ textContent: '' });

/**
 * Announce a list of `[origin, text]` pairs into a hand-driven queue and return the texts
 * that survived, in the order they were written.
 *
 * Everything is enqueued before a single turn runs, which is the shape the cap exists
 * for: a widget in a render loop announces many times within one task.
 */
function survivorsOf(pairs, options) {
  /** @type {Array<() => void>} */
  const pending = [];
  const region = fakeRegion();
  const announcer = createAnnouncer(region, { schedule: (run) => pending.push(run), ...options });

  const written = [];
  announcer.onWrite((text) => written.push(text));

  const depths = [];
  for (const [origin, text] of pairs) {
    announcer.announce(origin, text);
    depths.push(announcer.size());
  }

  for (let guard = 0; pending.length > 0; guard += 1) {
    if (guard > 500) throw new Error('the queue did not settle');
    pending.shift()();
  }

  return { written, maxDepthSeen: Math.max(...depths) };
}

/** Six messages from one origin, distinct so the survivors are legible. */
const flood = (origin, count) =>
  Array.from({ length: count }, (_, index) => [origin, `${origin}-${index + 1}`]);

describe('one origin past its cap', () => {
  it('loses its own oldest entries first, and keeps the order of what survives', () => {
    const { written } = survivorsOf(flood('a', 6), { maxPerOrigin: 4, maxDepth: 32 });

    // ITS OWN OLDEST, and the survivors are still in enqueue order. A cap that dropped
    // the NEWEST would keep a widget's stale first verdict and discard the one that
    // describes the state the learner is actually in.
    expect(written).toEqual(['a-3', 'a-4', 'a-5', 'a-6']);
  });

  it('keeps all six when the cap is high enough — so the cap is what dropped them', () => {
    // THE COMPLEMENT. Without it the case above is satisfied by a queue that drops on
    // some other ground entirely, or by one that drops the first two of everything.
    const { written } = survivorsOf(flood('a', 6), { maxPerOrigin: 10, maxDepth: 32 });

    expect(written).toEqual(['a-1', 'a-2', 'a-3', 'a-4', 'a-5', 'a-6']);
  });

  it('never lets one origin hold more than its share', () => {
    const { maxDepthSeen } = survivorsOf(flood('a', 40), { maxPerOrigin: 4, maxDepth: 32 });

    // The depth cap is never even approached by a single origin, which is the point: the
    // per-origin cap is enforced first, so one widget cannot push the queue toward the
    // global bound however fast it announces.
    expect(maxDepthSeen).toBe(4);
  });
});

describe('a flooding origin and a quiet one', () => {
  it('does not evict the quiet origin’s entries', () => {
    // THE PROPERTY THE WHOLE MECHANISM EXISTS FOR. `b` announced twice, in the middle of
    // `a`'s flood, and both of `b`'s messages reach the learner.
    const { written } = survivorsOf(
      [
        ['a', 'a-1'],
        ['a', 'a-2'],
        ['a', 'a-3'],
        ['a', 'a-4'],
        ['b', 'b-1'],
        ['a', 'a-5'],
        ['a', 'a-6'],
        ['b', 'b-2'],
      ],
      { maxPerOrigin: 4, maxDepth: 32 },
    );

    expect(written.filter((text) => text.startsWith('b-'))).toEqual(['b-1', 'b-2']);
    // And `a` lost its own two oldest, not somebody else's anything.
    expect(written).toEqual(['a-3', 'a-4', 'b-1', 'a-5', 'a-6', 'b-2']);
  });

  it('leaves relative order untouched across an eviction', () => {
    // An eviction is a removal, not a reshuffle. `b-1` sat between `a-4` and `a-5` when
    // it was enqueued and it still does after two entries in front of it went.
    const { written } = survivorsOf(
      [
        ['a', 'a-1'],
        ['b', 'b-1'],
        ['a', 'a-2'],
        ['a', 'a-3'],
        ['a', 'a-4'],
        ['a', 'a-5'],
        ['a', 'a-6'],
      ],
      { maxPerOrigin: 3, maxDepth: 32 },
    );

    expect(written).toEqual(['b-1', 'a-4', 'a-5', 'a-6']);
  });
});

describe('the total depth', () => {
  it('is respected when many origins are each within their own cap', () => {
    // The backstop case. Five origins, each announcing once and so each inside its
    // per-origin share, still must not grow the queue past the total bound — the depth
    // cap is for MANY origins at once, which is the only way it is reachable.
    const { written, maxDepthSeen } = survivorsOf(
      [
        ['a', 'a-1'],
        ['b', 'b-1'],
        ['c', 'c-1'],
        ['d', 'd-1'],
        ['e', 'e-1'],
      ],
      { maxPerOrigin: 4, maxDepth: 3 },
    );

    expect(maxDepthSeen).toBe(3);
    // The oldest overall went, and it is the least useful thing in the queue at that
    // point: every survivor was announced more recently.
    expect(written).toEqual(['c-1', 'd-1', 'e-1']);
  });

  it('keeps all five when the depth is high enough — so the depth is what dropped them', () => {
    const { written } = survivorsOf(
      [
        ['a', 'a-1'],
        ['b', 'b-1'],
        ['c', 'c-1'],
        ['d', 'd-1'],
        ['e', 'e-1'],
      ],
      { maxPerOrigin: 4, maxDepth: 32 },
    );

    expect(written).toEqual(['a-1', 'b-1', 'c-1', 'd-1', 'e-1']);
  });
});

describe('a repeat repair in flight', () => {
  it('is not the entry an eviction takes, so a blanked region is always rewritten', () => {
    // THE INTERACTION BETWEEN THE TWO RULES, which neither one's own test can see.
    //
    // A repeat is repaired by blanking the region and putting the message back at the
    // FRONT of the queue for the next turn. That re-enqueued entry is then its origin's
    // OLDEST, so a fairness rule that took the oldest without looking would evict it —
    // leaving the region blanked and the message never spoken. That is the
    // identical-announcement swallow arriving through the fairness rule instead of
    // through the equality check, and it would be invisible: the queue would report
    // healthy, the region would hold the empty string, and a verdict would be missing.
    /** @type {Array<() => void>} */
    const pending = [];
    const region = fakeRegion();
    const announcer = createAnnouncer(region, {
      schedule: (run) => pending.push(run),
      maxPerOrigin: 4,
      maxDepth: 32,
    });
    const written = [];
    announcer.onWrite((text) => written.push(text));

    announcer.announce('a', 'same');
    pending.shift()(); // writes 'same'
    announcer.announce('a', 'same');
    pending.shift()(); // the repeat: blanks, and re-enqueues 'same' at the front

    expect(written).toEqual(['same', '']);

    // Now flood the same origin past its cap while the repair waits its turn.
    for (const text of ['m1', 'm2', 'm3', 'm4']) announcer.announce('a', text);

    for (let guard = 0; pending.length > 0; guard += 1) {
      if (guard > 200) throw new Error('the queue did not settle');
      pending.shift()();
    }

    // The repair survived and `m1` — the oldest entry that was NOT mid-repair — is what
    // went. Without the exception the sequence ends `'', 'm1', …` and the second
    // 'same' is lost after the blank.
    expect(written).toEqual(['same', '', 'same', 'm2', 'm3', 'm4']);
  });

  // ── THE SAME INTERACTION, REACHED THROUGH THE OTHER CAP ────────────────────────────
  //
  // The case above drives the PER-ORIGIN cap into a repair. The total depth cap is a
  // separate rule reached by a separate door — MANY origins at once rather than one
  // origin flooding — and it is the door a single origin cannot open, because the
  // per-origin cap is enforced first. So one origin's test cannot see it, and the eight
  // cases here are what make the two rules agree about repair entries instead of only
  // one of them knowing.
  //
  // WHY THESE ARE HAND-DRIVEN AND `survivorsOf` IS NOT USED. That helper enqueues
  // everything before any turn runs, and a repair only exists AFTER a turn has taken a
  // repeat off the queue. Taking the turns by hand also makes the moment the flood
  // arrives — while the repair waits its rewrite — something the test chooses rather
  // than something it hopes for.

  /**
   * Put a repair in flight, then flood from seven other origins while it waits its turn.
   *
   * Every flooding origin announces twice and so stays inside its own per-origin share,
   * which is what makes any eviction here evidence about the DEPTH cap specifically.
   */
  function repairThenSevenOriginFlood(options) {
    /** @type {Array<() => void>} */
    const pending = [];
    const region = fakeRegion();
    const announcer = createAnnouncer(region, { schedule: (run) => pending.push(run), ...options });

    const written = [];
    announcer.onWrite((text) => written.push(text));

    const depths = [];
    const record = () => depths.push(announcer.size());
    const turn = () => {
      const run = pending.shift();
      if (run === undefined) throw new Error('no turn was scheduled');
      run();
      record();
    };

    announcer.announce('a', 'same');
    record();
    turn(); // writes 'same'
    announcer.announce('a', 'same');
    record();
    turn(); // the repeat: blanks the region, and re-enqueues 'same' at the FRONT

    for (const origin of ['b', 'c', 'd', 'e', 'f', 'g', 'h']) {
      for (const index of [1, 2]) {
        announcer.announce(origin, `${origin}-${index}`);
        record();
      }
    }

    for (let guard = 0; pending.length > 0; guard += 1) {
      if (guard > 200) throw new Error('the queue did not settle');
      pending.shift()();
      record();
    }

    return { written, maxDepthSeen: Math.max(...depths) };
  }

  it('survives a flood from seven other origins that trips the total depth cap', () => {
    const { written } = repairThenSevenOriginFlood({ maxPerOrigin: 4, maxDepth: 8 });

    // THE FULL SEQUENCE, because order is the subject. `'same'` appearing somewhere in
    // the array is not the property — the property is that the blank at index 1 is
    // answered by the rewrite at index 2, and the flood queues up behind it.
    //
    // A depth cap that shifted without looking takes the repair FIRST, not eventually:
    // `drain` unshifts it to the front and `shift()` removes from the front. The
    // sequence then reads ['same', '', 'e-1', …] — the blank is never answered, `a`'s
    // verdict is written once instead of twice, and nothing anywhere reports it.
    expect(written).toEqual(['same', '', 'same', 'e-2', 'f-1', 'f-2', 'g-1', 'g-2', 'h-1', 'h-2']);
  });

  it('is protected by evicting a different entry, not by suspending the bound', () => {
    // THE BOUND IS STILL A BOUND. An exception that let the queue grow past `maxDepth`
    // would trade a silent lost announcement for an unbounded queue, which is the same
    // bargain D-18 already refused.
    const { maxDepthSeen } = repairThenSevenOriginFlood({ maxPerOrigin: 4, maxDepth: 8 });

    // `toBe` and not `toBeLessThanOrEqual`: a loose bound is satisfied by an
    // implementation that dropped far more than it had to, which would be a different
    // defect wearing this test as a pass.
    expect(maxDepthSeen).toBe(8);
  });

  it('keeps every message when the depth is high enough — so the depth is what dropped them', () => {
    // THE COMPLEMENT THIS FILE REQUIRES. Without it the first case is satisfied by an
    // implementation that dropped nothing at all, and the eviction would not be evidence
    // about the cap.
    const { written } = repairThenSevenOriginFlood({ maxPerOrigin: 4, maxDepth: 32 });

    expect(written).toEqual([
      'same',
      '',
      'same',
      'b-1',
      'b-2',
      'c-1',
      'c-2',
      'd-1',
      'd-2',
      'e-1',
      'e-2',
      'f-1',
      'f-2',
      'g-1',
      'g-2',
      'h-1',
      'h-2',
    ]);
  });

  it('loses its protection the moment its rewrite turn has run', () => {
    // THE GUARD IS NOT A PERMANENT EXEMPTION. A repair is protected because a blanked
    // region owes a rewrite; once that rewrite has been written the debt is paid, and an
    // entry from that origin is an ordinary entry again. Without this case the guard
    // could quietly become "entries from origins that once repeated are never evicted",
    // which is a fairness rule nobody chose.
    /** @type {Array<() => void>} */
    const pending = [];
    const region = fakeRegion();
    const announcer = createAnnouncer(region, {
      schedule: (run) => pending.push(run),
      maxPerOrigin: 4,
      maxDepth: 8,
    });
    const written = [];
    announcer.onWrite((text) => written.push(text));

    announcer.announce('a', 'same');
    pending.shift()(); // writes 'same'
    announcer.announce('a', 'same');
    pending.shift()(); // the repeat: blanks, and re-enqueues at the front
    pending.shift()(); // THE REWRITE TURN — the repair is consumed here, not merely aged

    expect(written).toEqual(['same', '', 'same']);

    announcer.announce('a', 'a-later');
    for (const origin of ['b', 'c', 'd', 'e', 'f', 'g', 'h']) {
      for (const index of [1, 2]) announcer.announce(origin, `${origin}-${index}`);
    }

    for (let guard = 0; pending.length > 0; guard += 1) {
      if (guard > 200) throw new Error('the queue did not settle');
      pending.shift()();
    }

    // `a-later` was the oldest entry when the cap first fired, and it went — exactly as
    // any other origin's oldest would. Its absence is the assertion.
    expect(written).toEqual([
      'same',
      '',
      'same',
      'e-1',
      'e-2',
      'f-1',
      'f-2',
      'g-1',
      'g-2',
      'h-1',
      'h-2',
    ]);
    expect(written).not.toContain('a-later');
  });

  it('is never one of two, which is what makes the break on an all-repair queue safe', () => {
    // THE REASONING THE `break` RESTS ON, held to account rather than left in a comment.
    //
    // The fixed depth cap stops evicting when every remaining entry is a repair. That is
    // only safe because at most ONE repair can exist: `drain` creates one on the repeat
    // branch and consumes it on the very next turn, with no turn in between for a second
    // to appear. If two could coexist the queue could exceed `maxDepth` by two, then by
    // three, and the bound would decay silently.
    //
    // The queue is not exposed and should not be, so the property is observed through the
    // writes: a repair is exactly a blank followed on the NEXT turn by the message that
    // was blanked. Two blanks in a row, or a blank whose rewrite never arrives, is what a
    // second simultaneous repair would look like from here.
    /** @type {Array<() => void>} */
    const pending = [];
    const region = fakeRegion();
    const announcer = createAnnouncer(region, {
      schedule: (run) => pending.push(run),
      maxPerOrigin: 4,
      maxDepth: 3,
    });
    const written = [];
    announcer.onWrite((text) => written.push(text));

    const depths = [];
    const record = () => depths.push(announcer.size());
    const turn = () => {
      const run = pending.shift();
      if (run === undefined) throw new Error('no turn was scheduled');
      run();
      record();
    };

    announcer.announce('a', 'A');
    record();
    turn(); // writes 'A'

    // Two origins driven into repeats, interleaved, so their repairs would overlap if
    // overlapping were possible at all.
    announcer.announce('a', 'A');
    record();
    announcer.announce('b', 'B');
    record();
    turn(); // `a` repeats: blank, and the repair goes to the front
    announcer.announce('b', 'B');
    record();

    for (let guard = 0; pending.length > 0; guard += 1) {
      if (guard > 200) throw new Error('the queue did not settle');
      turn();
    }

    // BOTH origins' messages are written twice, each blank answered by its own rewrite on
    // the following turn.
    expect(written).toEqual(['A', '', 'A', 'B', '', 'B']);

    const blanks = written.flatMap((text, at) => (text === '' ? [at] : []));
    expect(blanks).toEqual([1, 4]);
    for (const at of blanks) {
      // Created on one turn, consumed on the next: the blanked message is the very next
      // thing written. No room exists between those two turns for a second repair.
      expect(written[at + 1]).toBe(written[at - 1]);
      expect(written[at + 1]).not.toBe('');
    }

    // And the bound held throughout, with a repair in flight for part of it.
    expect(Math.max(...depths)).toBe(3);
  });
});
