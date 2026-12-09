// `@webnubs/widget-base/keys-single`: the single-answer keyboard pattern. One stop in the tab
// order, movement between options that wraps in both directions, and the two extremity keys.
//
// WHERE THIS LIVES AND WHO USES IT. Moved here from `widgets/mcq/src/keys-single.js` in
// 260928-tq0, with its body unchanged and only this header rewritten. Its adopters are the MCQ
// (`widgets/mcq`) and the true/false nub (`widgets/true-false`), which until then carried a
// verbatim copy each. It is host-provided and Lit-free like the rest of this package's runtime
// subpaths, and imports nothing. Its unit tests are `packages/widget-base/test/keys-single.test.js`.
//
// WHAT THIS FILE OWES, BY IDENTIFIER:
//
// - `A11Y-013` — a control offering a single-answer selection MUST expose exactly one stop
//   in the tab order, with the directional keys moving between options.
// - `A11Y-015` — that movement MUST wrap in both directions: past the last option reaches
//   the first, and before the first option reaches the last.
// - `A11Y-016` — the first-item extremity key MUST move to the first option.
// - `A11Y-017` — the last-item extremity key MUST move to the last option.
// - UI-SPEC `K-1`, `K-2`, `K-3` say the same three things in the widget's own vocabulary,
//   and `F-3` is the constraint that outlives all of them: focus is never moved by the
//   widget on its own initiative.
//
// THE BEHAVIOUR IS WHAT CONFORMS. THE TECHNIQUE IS NOT NORMATIVE. `A11Y-013`'s rationale
// names the roving tab index as the pattern this is usually implemented with, and then says
// the behaviour is what conformance requires. A different technique that produces one tab
// stop with directional movement is equally conformant, and a conformance assertion that
// pinned the technique would fail a correct widget. This module happens to use the roving
// tab index; nothing downstream may assert that it does.
//
// THIS MODULE MUST NEVER BECOME THE OTHER MODE'S (UI-SPEC `K-6`). `A11Y-018` forbids a
// multiple-answer selection from intercepting the four directional keys or the two extremity
// keys AT ALL — those keys belong to the browser and to the learner's assistive technology
// for reading navigation. So the two modes are not a styling difference and not a flag on one
// implementation: they are incompatible key handlers, and `A11Y-014`'s rationale names a
// single implementation serving both as the tempting bug rather than as an optimisation. The
// multiple-answer module, `widgets/mcq/src/keys-multiple.js`, shares no code with this one,
// imports nothing from it, and is asserted not to by `widgets/mcq/test/keys-shape.test.js` —
// because the leak is invisible in review, where the content looks right and the widget looks
// right.
//
// THE OPTIONS ARE HANDED IN AND ARE NEVER LOOKED UP. There is no query against the widget's
// own markup here and no traversal of any root. That is what keeps this module testable
// against a bare stub with no browser at all, and it keeps the widget from depending on the
// shape of its own rendering — the caller owns the markup, this module owns the keyboard.

/** The destination the activation key resolves to, distinguishable from any option index. */
const ACTIVATE = Symbol('activate');

/**
 * Every key this module answers to, and what each one resolves to.
 *
 * THIS MAP IS THE IMPLEMENTATION, NOT A DESCRIPTION OF ONE. The listener below consults it
 * and does nothing else, so `handledKeys` — derived from these same entries — cannot drift
 * from what the module actually handles. A key absent from this map is not this module's: it
 * is left to the browser and to the learner's assistive technology, untouched and
 * unprevented.
 *
 * Each value takes the current index and the option count and returns the destination index,
 * or `ACTIVATE`. The wrap is the modular arithmetic in the first four entries, and it is
 * `A11Y-015` rather than a convenience: the ends of a list are where two implementations of
 * one specification quietly diverge, and silently doing nothing at the end gives a learner
 * using a screen reader no signal that anything happened.
 *
 * @type {ReadonlyMap<string, (index: number, count: number) => number | symbol>}
 */
const KEY_ACTIONS = new Map([
  ['ArrowDown', (index, count) => (index + 1) % count],
  ['ArrowRight', (index, count) => (index + 1) % count],
  ['ArrowUp', (index, count) => (index - 1 + count) % count],
  ['ArrowLeft', (index, count) => (index - 1 + count) % count],
  ['Home', () => 0],
  ['End', (index, count) => count - 1],
  [' ', () => ACTIVATE],
]);

/**
 * The set of keys this module handles, read from the map the listener consults.
 *
 * Exported so `test/keys-shape.test.js` can assert over the SET rather than over a count,
 * which is what makes that test fail in both directions — a movement key disappearing is as
 * much a defect as a key appearing that should not be here.
 *
 * @type {readonly string[]}
 */
export const handledKeys = Object.freeze([...KEY_ACTIONS.keys()]);

/**
 * Normalise whatever the accessor returned into an ordered array.
 *
 * A caller mid-render may legitimately have nothing to give, and a question with no options
 * is a state the widget renders rather than an error it throws.
 *
 * @param {() => Iterable<HTMLElement> | null | undefined} getOptions
 * @returns {HTMLElement[]}
 */
function readOptions(getOptions) {
  const supplied = getOptions();
  return supplied === null || supplied === undefined ? [] : Array.from(supplied);
}

/**
 * Which option the event came from, or `-1`.
 *
 * Compared against the supplied list by identity first and by containment second, because an
 * option is usually a control with content inside it and the event's target is whichever part
 * the learner's key reached. Duck-typed rather than instance-checked so this module runs
 * against a bare stub outside a browser.
 *
 * @param {HTMLElement[]} list
 * @param {unknown} target
 * @returns {number}
 */
function indexOfTarget(list, target) {
  if (target === null || target === undefined) return -1;
  for (let index = 0; index < list.length; index += 1) {
    const option = list[index];
    if (option === target) return index;
    if (typeof option?.contains === 'function' && option.contains(target)) return index;
  }
  return -1;
}

/**
 * Attach the single-answer keyboard pattern to an option group.
 *
 * @param {EventTarget} group The element the options live in; one listener is delegated here.
 * @param {() => Iterable<HTMLElement>} getOptions The ordered options, read fresh per event.
 * @param {{onActivate: (option: HTMLElement, index: number) => void}} handlers
 * @returns {() => void} Detach.
 */
export function attachSingleAnswerKeys(group, getOptions, { onActivate } = {}) {
  if (typeof group?.addEventListener !== 'function') {
    throw new TypeError('attachSingleAnswerKeys: group must be an event target');
  }
  if (typeof getOptions !== 'function') {
    throw new TypeError('attachSingleAnswerKeys: getOptions must be a function');
  }
  // Refused at attach rather than tolerated at press time. Without it the module would take
  // the activation key away from the control and deliver it nowhere, which is a question a
  // learner cannot answer and a defect nothing reports.
  if (typeof onActivate !== 'function') {
    throw new TypeError('attachSingleAnswerKeys: onActivate must be a function');
  }

  /** The index carrying the single stop in the tab order. */
  let roving = 0;

  /**
   * Put exactly one option in the tab order and take the rest out of it (`A11Y-013`, `K-1`).
   *
   * Writing a tab index moves nothing. This is the whole of the technique and it is why the
   * whole group is one stop: a learner tabs past a single-answer question as one thing,
   * because it is one answer.
   *
   * @param {HTMLElement[]} list
   * @param {number} activeIndex
   */
  function applyRoving(list, activeIndex) {
    roving = list.length === 0 ? 0 : Math.min(Math.max(activeIndex, 0), list.length - 1);
    for (let index = 0; index < list.length; index += 1) {
      list[index].tabIndex = index === roving ? 0 : -1;
    }
  }

  /**
   * @param {KeyboardEvent} event
   */
  function onKeyDown(event) {
    const action = KEY_ACTIONS.get(event.key);
    if (action === undefined) return;
    // A chord is a different key. The platform and the learner's assistive technology own
    // these combinations for reading navigation — the first-item extremity key held with the
    // platform modifier reaches the top of the page, not the top of this question — and
    // claiming them here would take that away while looking like arrow handling.
    if (event.altKey === true || event.ctrlKey === true || event.metaKey === true) return;

    const list = readOptions(getOptions);
    const from = indexOfTarget(list, event.target);
    if (from === -1) return;

    event.preventDefault();

    const resolved = action(from, list.length);

    // ONE OPTION IS A REAL CASE AND IT IS STATED HERE RATHER THAN DERIVED (UI-SPEC E1
    // `zero-one-many`). With a single option the stop degenerates to that option and every
    // movement key targets it. The modular arithmetic above happens to evaluate to 0 for a
    // count of one, but an arithmetic accident is not a decision: whoever next changes the
    // wrap has no way to learn that the one-option question was resting on it. Stated here,
    // and covered by the `keyboard-single` case that presses every movement key against a
    // group of one.
    const destination = list.length === 1 && resolved !== ACTIVATE ? 0 : resolved;

    if (destination === ACTIVATE) {
      onActivate(list[from], from);
      return;
    }

    // The stop and the focused element move together, so the tab order and the visible focus
    // never disagree. Moving one without the other produces a group a learner can leave and
    // cannot re-enter at the place they left.
    applyRoving(list, destination);
    list[destination].focus();
  }

  /**
   * Keep the stop where focus already is.
   *
   * THE STOP FOLLOWS FOCUS AND NEVER LEADS IT. Rewriting tab indices moves nothing, so this
   * is not a focus move and `F-3` is intact: the module still moves focus only in response to
   * a key the learner pressed. Without this, a learner who reaches an option by pointer or by
   * their assistive technology leaves the group and returns to whichever option the module
   * last decided on, rather than to the one they were on.
   *
   * @param {FocusEvent} event
   */
  function onFocusIn(event) {
    const list = readOptions(getOptions);
    const index = indexOfTarget(list, event.target);
    if (index === -1) return;
    applyRoving(list, index);
  }

  // The stop starts on the first option, and NOTHING IS FOCUSED HERE. `F-2` makes the
  // widget's own `focus()` target the option carrying the stop, so a host that focuses an
  // unanswered question reaches the first option, which is right. A module that focused on
  // attach would grab focus during rendering — exactly the race `A11Y-008` exists to
  // sequence, and invisible to the host that is supposed to sequence it.
  //
  // Re-attaching resets the stop to the first option. The caller detaches and re-attaches
  // when a render REPLACES the option elements; the follower above corrects the stop on the
  // next focus the learner produces.
  applyRoving(readOptions(getOptions), 0);

  group.addEventListener('keydown', onKeyDown);
  group.addEventListener('focusin', onFocusIn);

  // Detach removes the listeners and leaves the tab order as it stands. Restoring every
  // option to the tab order would leave a group with as many stops as options, which is the
  // pattern this module exists to prevent and the other mode's pattern applied to the wrong
  // question.
  return function detachSingleAnswerKeys() {
    group.removeEventListener('keydown', onKeyDown);
    group.removeEventListener('focusin', onFocusIn);
  };
}
