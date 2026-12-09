// Host-initiated focus moves, and the rule that they go before the next announcement.
//
// A11Y-008: when a focus move and an announcement are both pending, the host completes
// the focus move BEFORE writing the announcement into the live region. Focus first, then
// speak. The reverse order loses the announcement — moving focus interrupts speech in
// progress, so an announcement written first is cut off mid-word by the accessible name
// of whatever just received focus. Without a stated order the outcome depends on how
// quickly a queue happens to drain, which is to say it differs between implementations,
// between machines, and between runs.
//
// HOW THE TWO ARE JOINED. This module holds no reference to `announce.js` and imports
// nothing from it. The announcer takes a `focusPending` predicate, the caller passes this
// queue's `pending`, and the announcer's drain gives its turn back while a move is
// outstanding. The coupling is one function, in one direction, chosen by whoever builds
// the viewer — which is what lets either side be tested without the other and lets both
// write into one ordered log that a test asserts on.
//
// ── D-19 IS A SCOPE RULE, AND THIS IS IT ──
//
// ONLY HOST-INITIATED MOVES ARE PENDING OPERATIONS: the element contract's `focus()`
// (FOCUS-001) and a container handoff. A LEARNER PRESSING TAB IS NOT ONE, and the
// distinction is not a simplification.
//
// A11Y-008 exists precisely because the host may have both a focus move and an
// announcement in flight and is the only party that can see both. A learner's Tab is
// neither: it is not predictable, it is not the host's operation, and the host learns
// about it — if at all — after it has already happened. A focus queue that tried to
// observe learner focus would be claiming knowledge it cannot have, and would pay for the
// claim in the currency this subsystem cannot spend: every stray focus event would delay
// the next announcement, so a learner reading a page by keyboard would be a learner who
// hears less. This module therefore registers no focus listener of any kind, and
// `test/focus-before-announce.test.js` asserts that absence rather than trusting this
// paragraph.
//
// UI-SPEC F-3 is the widget-side half of the same rule: a widget never moves focus on its
// own initiative, because a widget that grabbed focus during scoring would produce
// exactly the race A11Y-008 exists to prevent while being invisible to the host that is
// supposed to sequence it.
//
// ── WHY A MOVE IS SCHEDULED RATHER THAN MADE ON THE SPOT ──
//
// `focus()` is synchronous by FOCUS-001 and this queue never awaits it. What is deferred
// is the host's DECISION reaching the call, and that deferral is the reason a queue
// exists at all: a host asks for focus in the turn it decided to, and the target is
// frequently something it has only just put into the tree. A move that spans a task
// boundary is exactly the state A11Y-008 calls pending — a move that never spanned one
// could not race anything and would need no rule.
//
// A BLOCKED QUEUE IS SILENCE, WHICH IS THIS SUBSYSTEM'S FAILURE MODE. So a move settles
// in the turn it runs, unconditionally: whether focus moved, whether the widget refused
// it, and whether the target threw. There is no state in which the announcer waits
// forever on a move that will never complete.
//
// This module imports nothing.

/**
 * Hand a function to a later task.
 *
 * The same boundary and the same reasoning as the announcer's; `announce.js`'s header
 * carries the full argument, including why the microtask forms do not separate two
 * writes. Both sides must use one scheduler for the ordering below to mean anything, and
 * a test passes one to each.
 *
 * @param {() => void} run
 * @returns {void}
 */
const laterTask = (run) => {
  setTimeout(run, 0);
};

/**
 * Build the host's focus queue.
 *
 * @param {object} [options]
 * @param {(run: () => void) => void} [options.schedule] How a later task is reached.
 *   Replaceable ONLY so a test can observe the ORDER of two operations rather than wait
 *   on them. A11Y-022 records that the absence of numeric bounds in the accessibility
 *   document is deliberate, and a test that slept on this would be flaky on somebody
 *   else's machine.
 * @param {(move: {target: unknown, moved: boolean}) => void} [options.onMove] Called
 *   once per completed move, in completion order. This is the other half of the
 *   announcer's `onWrite`: both push into one log, and A11Y-008 is asserted on that
 *   log's order.
 * @returns {Readonly<{requestFocus: (target: unknown) => void, pending: () => boolean,
 *   settled: () => number}>}
 */
export function createFocusQueue(options = {}) {
  const { schedule = laterTask, onMove = () => {} } = options;

  let outstanding = 0;
  let completed = 0;

  /**
   * Ask for focus to move into `target`, as a host-initiated operation.
   *
   * FOCUS-001'S RETURN VALUE IS HONOURED RATHER THAN ASSUMED. A widget returns `true` if
   * and only if the call moved focus into it, and returns `false` without moving focus
   * in each of FOCUS-002's four cases: no focusable content, a hidden or collapsed
   * region, not yet hydrated, or not connected to the document. A `false` SETTLES the
   * move — it does not leave the queue blocked forever on a widget that legitimately
   * refused, and it does not retry, because FOCUS-004 forbids a second call in response
   * to one focus attempt and FOCUS-002's four states are all states a widget cannot
   * leave inside the same task. FOCUS-003's "move on to the next candidate" is the
   * caller's to act on, which is what `onMove` reports it with.
   *
   * A target that is not a widget — a host-owned notice heading, say — returns
   * `undefined` from the DOM's own `focus()`, which is not FOCUS-001's boolean and is not
   * treated as a refusal. The move is reported as made.
   *
   * @param {unknown} target
   * @returns {void}
   */
  function requestFocus(target) {
    outstanding += 1;
    schedule(() => {
      // Deliberately uninitialised: if `focus` throws, the `finally` below settles the
      // move and the throw propagates, so there is no path on which a default value
      // would be read. A default here would be a value nobody ever uses standing in for
      // an answer nobody ever got.
      /** @type {boolean} */
      let moved;
      try {
        const answer = /** @type {{focus: () => unknown}} */ (target).focus();
        moved = typeof answer === 'boolean' ? answer : true;
      } finally {
        // IN A `finally`, DELIBERATELY. A target whose `focus` throws is a bug in the
        // target, and it must not become permanent silence in the live region — the
        // announcer is gated on this counter reaching zero.
        outstanding -= 1;
        completed += 1;
      }
      onMove({ target, moved });
    });
  }

  return Object.freeze({
    requestFocus,

    /**
     * Whether any host-initiated move is outstanding.
     *
     * This is what the announcer is passed as `focusPending`.
     *
     * @returns {boolean}
     */
    pending: () => outstanding > 0,

    /**
     * How many moves have completed.
     *
     * Exists so a test can tell "no move is pending" apart from "no move was ever made",
     * which are the same reading of `pending()` and very different facts about a queue
     * that is supposed to have done something.
     *
     * @returns {number}
     */
    settled: () => completed,
  });
}
