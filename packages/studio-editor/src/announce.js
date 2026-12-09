// The queue in front of the one live region, and why a queue is correctness rather
// than politeness.
//
// A11Y-006 requires a host to write queued announcements one at a time, in the order
// they were enqueued. A11Y-007 requires that no announcement is written in the same
// task as the one before it. The second is the one that looks like a nicety and is
// not: TWO MUTATIONS OF A LIVE REGION WITHIN ONE TASK ARE ONE MUTATION as far as the
// accessibility tree is concerned. The screen reader sees the final text, and the
// first announcement is not merely delayed — it is never spoken.
//
// That failure is invisible from every direction a developer normally looks. The
// state is right, the region's text is right, the last message is announced, and the
// only evidence that anything went wrong is a message somebody did not hear. A
// publish attempt validating nine fields writes nine messages in one task, and
// without this file eight of them do not exist.
//
// A TASK AND NOT A DURATION, which is A11Y-007's own choice and worth restating. A
// microtask is the same task: `queueMicrotask` and a resolved promise both drain
// before the browser does anything else, so neither separates two writes. A timeout
// of zero is a new task, which is a condition an implementation can satisfy exactly
// and a test can observe exactly, and it introduces no number that would need a unit
// and a rounding rule.
//
// THE FIRST WRITE IS DEFERRED TOO, AND THAT IS DELIBERATE. A live region has to
// exist in the document before text is put into it, or the platform has nothing to
// observe a change against and announces nothing. Deferring every write, including
// the first, means an announcement made during the same turn that mounts the region
// still works — and it removes the ordering question entirely rather than leaving a
// first-write special case for somebody to get wrong.
//
// AN IDENTICAL MESSAGE IS STILL A MESSAGE, AND THE EQUALITY CHECK THAT SAYS OTHERWISE
// IS THIS FILE'S OWN FAILURE ARRIVING ONE LAYER DOWN. A ref compares with `Object.is`
// and does nothing when the value is unchanged: no effect runs, the text node is not
// touched, and the accessibility tree sees no mutation — which is the entire mechanism
// a live region announces by. So "the same verdict twice" is enqueued, dequeued,
// written, and never spoken, which is exactly the class of loss the paragraphs above
// exist to prevent. Two `url` fields holding the same bad scheme is one verdict heard
// where two were reported; a publish refused twice with an unchanged count is a refusal
// a screen-reader user is told about once.
//
// The region is therefore BLANKED before an identical string is rewritten, and the
// blank takes a turn of its own. Measured rather than assumed: a blank and a rewrite
// inside ONE task leave the ref holding the string it already held, and a batched
// effect — which is what a component render is — runs once, with the final value, so
// the DOM is never mutated at all. Split across two scheduled turns the same pair runs
// the effect twice, with `''` and then the string. Anyone tempted to collapse the two
// turns back into one as an optimisation is reintroducing the bug in its original form.
//
// THE BLANK IS NOT AN ANNOUNCEMENT AND DOES NOT GO THROUGH `announce`. That function
// drops the empty string, correctly — an empty announcement is a mutation of the region
// with nothing in it, which costs a screen-reader user a pause and tells them nothing.
// This is a region RESET, written directly, and conflating the two would make the whole
// repair a no-op.
//
// This module imports `vue`.

import { ref } from 'vue';

/**
 * Hand a function to a later task.
 *
 * `setTimeout` rather than `queueMicrotask` or a resolved promise: see this file's
 * header. Both of those run in the SAME task, so both would coalesce.
 *
 * @param {() => void} run
 * @returns {void}
 */
const laterTask = (run) => {
  setTimeout(run, 0);
};

/**
 * Build the announcement channel for one editor.
 *
 * @param {object} [options]
 * @param {(run: () => void) => void} [options.schedule] How a later task is reached.
 *   Replaceable ONLY so a test can observe the boundary rather than wait on it; the
 *   default is the one that satisfies A11Y-007, and a substitute that runs its
 *   argument synchronously reintroduces exactly the coalescing this file prevents.
 * @param {() => boolean} [options.enabled] Whether announcements may be written at
 *   all. UI-SPEC E1 keeps the form silent while it is busy: nothing has changed
 *   under the author yet, so there is nothing to report, and a skeleton that
 *   announced its own validation state would be reporting on a form that does not
 *   exist. A message refused here is DROPPED rather than held, because a queue that
 *   survived the busy state would announce a burst of stale verdicts the moment the
 *   form became ready.
 * @returns {Readonly<{message: import('vue').Ref<string>, announce: (text: unknown)
 *   => void, size: () => number}>}
 */
export function createAnnouncer(options = {}) {
  const { schedule = laterTask, enabled = () => true } = options;

  /** What the live region currently holds. One region, one string. */
  const message = ref('');

  /** @type {string[]} */
  const queue = [];
  let draining = false;

  function drain() {
    const next = queue.shift();
    if (next === undefined) {
      draining = false;
      return;
    }

    if (message.value === next) {
      // A REPEAT. Blank the region this turn and put the message back at the FRONT of
      // the queue so the next turn writes it — two mutations, one per task, which is
      // the only shape the platform can observe as a change. Ordering is untouched:
      // the message goes back where it came from and nothing behind it moves up.
      //
      // This cannot spin. `announce` drops the empty string, so `next` is never `''`,
      // so the blank always makes `message.value !== next` and the turn after this one
      // takes the write branch.
      message.value = '';
      queue.unshift(next);
      schedule(drain);
      return;
    }

    message.value = next;
    // The NEXT write is scheduled from here rather than from `announce`, which is
    // what guarantees the separation holds for a burst as well as for a pair: every
    // message in the queue lands one task after the message before it, however many
    // arrived together.
    schedule(drain);
  }

  /**
   * Enqueue one announcement.
   *
   * A non-string and the empty string are dropped. An empty announcement is a
   * mutation of the region with nothing in it, which costs a screen-reader user a
   * pause and tells them nothing.
   *
   * @param {unknown} text
   * @returns {void}
   */
  function announce(text) {
    if (typeof text !== 'string' || text === '') return;
    if (!enabled()) return;

    queue.push(text);
    if (draining) return;
    draining = true;
    schedule(drain);
  }

  return Object.freeze({ message, announce, size: () => queue.length });
}
