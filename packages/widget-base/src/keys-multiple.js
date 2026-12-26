// `@webnubs/widget-base/keys-multiple`: the multiple-answer keyboard pattern, host-provided so
// any widget can use it. It moved here from the MCQ on 2026-12-25, body unchanged.
//
// The multiple-answer keyboard pattern: every option is its own stop in the tab order, and
// the navigation keys are left entirely alone.
//
// WHAT THIS FILE OWES, BY IDENTIFIER:
//
// - `A11Y-014` — a control offering a multiple-answer selection MUST expose every option as
//   an independently tabbable control. Independently tabbable, NOT roving. Each option is an
//   independent yes-or-no decision, so a learner must be able to reach any of them directly
//   rather than moving through the others to get there. A roving tab index applied here is
//   AN AUDIT FINDING RATHER THAN A STYLISTIC PREFERENCE, in the specification's own words.
// - `A11Y-018` — a multiple-answer selection MUST NOT intercept the four directional keys or
//   the two extremity keys. In a group of independently tabbable controls those keys belong
//   to the browser and to the learner's assistive technology, which use them for reading and
//   for navigating the surrounding content.
// - UI-SPEC `K-4` and `K-5` restate both in the widget's vocabulary; `K-6` is why this file
//   exists separately at all.
//
// THE ABSENCE IS THE REQUIREMENT. This module registers no handler whatsoever for the
// navigation keys — not a no-op handler, not a forwarder, not a logger, not a counter.
// Intercepting a key in order to do nothing with it is still intercepting it: the learner's
// reading navigation is taken away and the widget looks correct to everyone who is not using
// it. That failure mode is why `widgets/mcq/test/keys-shape.test.js` asserts the absence over
// the SET of
// keys this module answers to, rather than pressing keys and watching for movement — a
// behavioural check passes right up until the interception starts doing something.
//
// THERE IS NO SHARED IMPLEMENTATION WITH THE SINGLE-ANSWER MODE, AND THERE MUST NEVER BE
// (UI-SPEC `K-6`). This module imports nothing from its sibling, extracts no common helper,
// and is not one parameterised implementation wearing two names. `A11Y-014`'s own rationale
// says the mistake is common because the two patterns look alike on screen and because a
// single implementation for both is tempting — and then says, in as many words, that the
// temptation is the bug. A shared handler with a condition in it grows a branch that leaks,
// and the leak survives review because both the content and the widget look right.
//
// D-11 IS WHY THE MODE IS A FLAG RATHER THAN AN INFERENCE. A question whose answer key
// happens to hold one correct answer is still a multiple-answer question: it stays an
// independently tabbable control, it does not become a single-select pattern, and it does not
// change pattern the moment an author adds a second correct answer. Deriving the mode from
// the key would flip the interaction model, the keyboard pattern and the partial-credit
// arithmetic invisibly, and flip them all back later (UI-SPEC E2 `zero-one-many`).
//
// THE OPTIONS ARE HANDED IN AND ARE NEVER LOOKED UP, on the same terms as the other mode: no
// query against the widget's own markup, no traversal of any root. It is what lets this
// module be attached to a bare stub with no browser present, which is exactly how its key
// surface is asserted.

/** The destination the activation key resolves to, distinguishable from any option index. */
const ACTIVATE = Symbol('activate');

/**
 * Every key this module answers to. There is one, and the size of this map is the point.
 *
 * THIS MAP IS THE IMPLEMENTATION, NOT A DESCRIPTION OF ONE. The listener consults it and does
 * nothing else, so `handledKeys` — derived from these same entries — cannot describe a
 * surface the module does not have. A key absent from here is not merely unhandled: no
 * comparison is made against it, no default is prevented, and the event continues to whoever
 * it belongs to untouched.
 *
 * The single entry is the key that activates a control of this kind. It is here because a
 * learner must be able to answer the question from the keyboard, and it is the ONLY thing
 * this mode owns — everything else about moving around the group is the browser's job, which
 * is what `A11Y-018` is saying.
 *
 * @type {ReadonlyMap<string, symbol>}
 */
const KEY_ACTIONS = new Map([[' ', ACTIVATE]]);

/**
 * The set of keys this module handles, read from the map the listener consults.
 *
 * Exported so `test/keys-shape.test.js` asserts over the SET rather than over a count. That
 * is what makes the check fail in both directions: a navigation key appearing is the defect
 * `A11Y-018` names, and the activation key disappearing is a question a keyboard user cannot
 * answer. A count of one would be satisfied by either mistake made twice.
 *
 * @type {readonly string[]}
 */
export const handledKeys = Object.freeze([...KEY_ACTIONS.keys()]);

/**
 * Normalise whatever the accessor returned into an ordered array.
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
 * Identity first, containment second, because an option is usually a control with content
 * inside it. Duck-typed rather than instance-checked so this module runs against a bare stub
 * outside a browser.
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
 * Attach the multiple-answer keyboard pattern to an option group.
 *
 * The signature and the detach contract match the single-answer module's so a caller can
 * select between them on the config flag with no other difference at the call site. THAT IS
 * A SHARED SHAPE, NOT SHARED CODE — the two modules are written separately on purpose, and a
 * refactor that unified them because their signatures agree would produce exactly the single
 * implementation `K-6` forbids.
 *
 * @param {EventTarget} group The element the options live in; one listener is delegated here.
 * @param {() => Iterable<HTMLElement>} getOptions The ordered options, read fresh per event.
 * @param {{onActivate: (option: HTMLElement, index: number) => void}} handlers
 * @returns {() => void} Detach.
 */
export function attachMultipleAnswerKeys(group, getOptions, { onActivate } = {}) {
  if (typeof group?.addEventListener !== 'function') {
    throw new TypeError('attachMultipleAnswerKeys: group must be an event target');
  }
  if (typeof getOptions !== 'function') {
    throw new TypeError('attachMultipleAnswerKeys: getOptions must be a function');
  }
  // Refused at attach rather than tolerated at press time. Without it the module would take
  // the activation key away from the control and deliver it nowhere.
  if (typeof onActivate !== 'function') {
    throw new TypeError('attachMultipleAnswerKeys: onActivate must be a function');
  }

  /**
   * @param {KeyboardEvent} event
   */
  function onKeyDown(event) {
    const action = KEY_ACTIONS.get(event.key);
    // EVERY OTHER KEY LEAVES HERE HAVING BEEN COMPARED AND NOTHING MORE. No default is
    // prevented, no propagation is stopped, no state is touched. This early return is the
    // whole of `A11Y-018` as far as this file is concerned.
    if (action !== ACTIVATE) return;
    // A chord is a different key, and the platform and the learner's assistive technology own
    // those combinations.
    if (event.altKey === true || event.ctrlKey === true || event.metaKey === true) return;

    const list = readOptions(getOptions);
    const index = indexOfTarget(list, event.target);
    if (index === -1) return;

    event.preventDefault();
    onActivate(list[index], index);
  }

  // EVERY OPTION IS ITS OWN STOP IN THE TAB ORDER (`A11Y-014`, `K-4`), stated by this module
  // rather than assumed of the markup, so the guarantee lives in one place and holds whether
  // the caller rendered native controls or elements carrying the role. There is no roving
  // stop here and no option is taken out of the tab order — that is the other pattern, and
  // applying it to this one is an audit finding.
  //
  // A group of exactly one option is still this pattern: one independently tabbable control,
  // never a single-select group of one.
  //
  // Applied at attach. A render that REPLACES the option elements is a detach and a
  // re-attach, which is also what the other mode requires and is the caller's contract.
  for (const option of readOptions(getOptions)) {
    option.tabIndex = 0;
  }

  // NOTHING IS FOCUSED HERE. `F-3` — the widget never moves focus on its own initiative, and
  // this module never moves focus at all: it has no movement to perform, because moving
  // around this group is Tab, which is the browser's.
  group.addEventListener('keydown', onKeyDown);

  return function detachMultipleAnswerKeys() {
    group.removeEventListener('keydown', onKeyDown);
  };
}
