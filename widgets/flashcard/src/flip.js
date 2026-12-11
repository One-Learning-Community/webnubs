// The flip's timing: one duration, read from one place, and at most one timer.
//
// WHAT THIS FILE OWES, BY IDENTIFIER:
//
// - UI-SPEC `F-2` — the `inert` + `aria-hidden` swap between faces happens at the animation
//   MIDPOINT, because the midpoint is when `backface-visibility` actually changes which face
//   is painted. Swapping at t=0 would expose the back to a screen reader for half the
//   animation while the front is still on screen.
// - UI-SPEC `F-3` — the midpoint timer reads its duration from the same computed property
//   that drives the CSS. **A TIMER AND A TRANSITION THAT CARRY THE SAME NUMBER IN TWO PLACES
//   WILL EVENTUALLY CARRY TWO NUMBERS, AND THE SYMPTOM IS A WINDOW IN WHICH THE
//   ACCESSIBILITY TREE AND THE SCREEN DISAGREE — WHICH NO TEST WRITTEN AGAINST EITHER ONE
//   ALONE WILL CATCH.** That sentence is the whole reason {@link resolveFlipDurationMs}
//   exists; no numeric duration appears anywhere in this module's CODE, and
//   `test/flip-guards.test.js` asserts that absence — over the comment-stripped source,
//   because the paragraphs below explain the parser by naming `240ms` and `0.24s` and a raw
//   scan would report this module as violating the rule it documents. The same file asserts
//   the complement, which is the half that makes the rule mean something: the documented
//   default exists in exactly ONE place, as the `var()` fallback at its point of use in
//   `styles.css`, where the cascade can see it and this module can therefore read it back.
// - UI-SPEC `F-4` — a `transitionend` / `transitioncancel` handler reconciles the final
//   state UNCONDITIONALLY. The timer is an optimisation of *when*; the handler is the
//   guarantee of *what*.
// - UI-SPEC `F-5` — flip state is one boolean and at most one swap timer is ever pending.
//   Re-activation recomputes the target and cancels the pending one; disconnecting cancels
//   it too, because a timer that outlives its element writes to a detached tree.
// - UI-SPEC `F-6`, `A-18` — when the resolved duration is zero the swap is SYNCHRONOUS with
//   no timer at all. That is the reduced-motion path, and it is why the two paths have
//   different timing and both need covering.
// - `A11Y-011` / `A11Y-012` — the reduced-motion preference arrives from the HOST as a
//   pushed property, which `index.js` applies as `--wn-motion-duration-flip: 0ms` inside the
//   widget's own root. **THIS MODULE READS NO MEDIA FEATURE.** The media-feature query API is
//   named nowhere in this file — not in a comment either, because its absence is asserted by
//   `test/flip-guards.test.js` over the RAW source rather than over the stripped source, and
//   a mention in prose would satisfy the very check it is explaining. That scan covers every
//   rendering source in the widget and both spellings, the scripted one and the at-rule. In an embedded deployment the widget's
//   environment is not the learner's environment, so a widget that determined the preference
//   itself would be a conformance violation that works perfectly in a manual test.
//
// ── WHY THE DURATION IS READ TWICE, IN A FIXED ORDER ──
//
// The obvious implementation is one line: read `--wn-motion-duration-flip` off the computed
// style and parse it. That line is correct on exactly the deployments where something has
// DECLARED the property, and it is silently wrong everywhere else — which is most of them.
//
// The token's documented default is written as a `var()` FALLBACK at its point of use
// (`styles.css` explains why the self-referential declaration form is a CSS cycle rather than
// a default). A fallback is not a declaration: with no token layer on the page and no pushed
// preference, `getPropertyValue('--wn-motion-duration-flip')` returns the EMPTY STRING while
// the transition it feeds is running for the full documented duration. A module that read
// only the custom property would therefore resolve zero, take the synchronous path, and swap
// the faces at t=0 on every ordinary page — reintroducing precisely the half-animation
// window `F-2` exists to close, on the deployment `STANDALONE-005` guarantees and nobody
// watches.
//
// So the resolution order is:
//
//   1. THE CUSTOM PROPERTY, which is what `F-3` names and is the only source that carries a
//      PUSHED preference (`0ms`) or a platform token layer's override.
//   2. FAILING THAT, the element's own computed `transition-duration` for `transform` —
//      which is the resolved value of the declaration the property feeds, fallback and all.
//
// Step 2 is not a second source of truth; it is the FIRST one, observed after the cascade has
// finished with it. Nothing in this module can disagree with the stylesheet because nothing
// in this module contains a number. If both reads fail — the element is not rendered, the
// property was overridden with something unparseable — the answer is zero, which takes the
// synchronous path. That is the safe direction: a swap that happened immediately is a
// correct accessibility state slightly early, and `F-4`'s reconciler lands the same state
// again when the transition resolves.
//
// ── WHAT IS OBSERVABLE, AND WHY ──
//
// The browser tests assert the accessibility state at three moments on the animated
// path and assert the reduced-motion path collapses all three into one synchronous
// transition. Those assertions need to see whether a timer is pending and what it is aiming
// at, WITHOUT reaching into private state — a test that read a `#field` would be a test that
// pins the implementation rather than the behaviour. {@link pendingSwap} is that window, and
// it returns a frozen snapshot rather than the live record so a caller cannot mutate the
// thing it is observing.
//
// The pending record lives in a `WeakMap` keyed by the element rather than in a field on it.
// Two reasons, and the second is the one that matters: a field would be a public surface a
// host could write, and a widget whose flip timing can be driven from outside is a widget
// whose accessibility state can be desynchronised from outside.
//
// ── WHAT THIS MODULE DOES NOT OWN ──
//
// It does not toggle `aria-expanded`, it does not set `inert`, it does not announce, and it
// does not know what a face is. The caller hands in a TARGET — an opaque value naming the
// face state it wants — and a function that applies it. That is the same division the MCQ's
// keyboard modules draw: the caller owns the markup, this module owns the timing. It is what
// keeps this module free of any assumption about how the element renders.
//
// No imports.

/**
 * The pending swap for an element, keyed weakly so nothing here keeps an element alive.
 *
 * Each record holds the target the swap is aiming at, the function that applies it, and the
 * timer handle when one is outstanding. The record SURVIVES the timer firing, because
 * {@link reconcileFaceState} must be able to apply the same target again unconditionally
 * when the transition resolves — `F-4` is a guarantee about *what*, not about *how many
 * times*, and applying a face state twice is idempotent.
 *
 * @type {WeakMap<object, {target: unknown, apply: (target: unknown) => void,
 *   timer: ReturnType<typeof setTimeout> | null}>}
 */
const PENDING = new WeakMap();

/**
 * The custom property the stylesheet uses to drive the rotation.
 *
 * Named once, here. It is a PROPERTY NAME rather than a duration — the distinction is the
 * point of this whole module, and it is why this constant is a string of letters and not a
 * number.
 */
const FLIP_DURATION_PROPERTY = '--wn-motion-duration-flip';

/**
 * The animated property whose duration governs the swap, used to pick the right entry out of
 * a computed `transition-duration` list.
 */
const FLIP_TRANSITION_PROPERTY = 'transform';

/**
 * Parse a CSS `<time>` into milliseconds.
 *
 * BOTH UNIT FORMS RESOLVE TO THE SAME MILLISECOND VALUE, and that is not incidental: a
 * computed `transition-duration` is reported in SECONDS by every engine (`0.24s`), while a
 * pushed preference and an authored token are written in milliseconds (`0ms`, `240ms`). The
 * two reads in {@link resolveFlipDurationMs} therefore arrive in different units by
 * construction, and a parser that handled only one of them would work in exactly one of the
 * two deployments.
 *
 * THE RESULT IS ROUNDED TO THE MILLISECOND, which is what makes `0.24s` and `240ms` the SAME
 * NUMBER rather than two numbers differing in the sixteenth decimal place — binary floating
 * point makes `0.24 * 1000` land at `240.00000000000003`. The millisecond is also the
 * resolution of the timer this feeds, so nothing is lost by rounding and a comparison in a
 * test becomes possible.
 *
 * `ms` IS TESTED BEFORE `s` because every `ms` value also ends in `s`. A bare number is not a
 * time and is refused: CSS has no unitless duration outside `calc()`, so an unsuffixed value
 * came from somewhere that is not the cascade.
 *
 * @param {unknown} raw
 * @returns {number} Milliseconds, or `NaN` when the value is not a time.
 */
function parseTimeToMs(raw) {
  if (typeof raw !== 'string') return Number.NaN;
  const value = raw.trim().toLowerCase();
  if (value === '') return Number.NaN;

  if (value.endsWith('ms')) {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? Math.round(parsed) : Number.NaN;
  }
  if (value.endsWith('s')) {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? Math.round(parsed * 1000) : Number.NaN;
  }
  return Number.NaN;
}

/**
 * The computed style of an element, or `null` when there is none to read.
 *
 * An element that has never been rendered — created but not connected, or inside a subtree
 * the engine has not laid out — yields either nothing or empty strings, and both are handled
 * as "unresolvable" by the caller rather than as zero-the-number.
 *
 * @param {unknown} element
 * @returns {CSSStyleDeclaration | null}
 */
function computedStyleOf(element) {
  if (element === null || typeof element !== 'object') return null;
  if (typeof getComputedStyle !== 'function') return null;
  try {
    return getComputedStyle(/** @type {Element} */ (element));
  } catch {
    // `getComputedStyle` throws on a non-Element. A caller that handed in the wrong thing
    // gets the synchronous path rather than an exception thrown out of a click handler.
    return null;
  }
}

/**
 * The duration entry from a computed transition list that governs `transform`.
 *
 * The list is read rather than assumed to have one entry, because `transition-property` and
 * `transition-duration` are parallel lists and the pairing is positional. A stylesheet that
 * grew a second transition on this element would otherwise silently start timing the flip
 * from whichever property happened to be written first.
 *
 * `all` is honoured as a match, because a stylesheet that says `all` genuinely does govern
 * `transform` with that entry.
 *
 * @param {CSSStyleDeclaration} style
 * @returns {number} Milliseconds, or `NaN`.
 */
function transitionDurationMs(style) {
  const durations = String(style.transitionDuration ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');
  if (durations.length === 0) return Number.NaN;

  const properties = String(style.transitionProperty ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry !== '');

  let index = properties.indexOf(FLIP_TRANSITION_PROPERTY);
  if (index === -1) index = properties.indexOf('all');
  if (index === -1 || index >= durations.length) index = 0;

  return parseTimeToMs(durations[index]);
}

/**
 * The flip's duration, in milliseconds, as the page has actually resolved it.
 *
 * See this file's header for why the read is ordered and why there is no constant anywhere
 * in it. A caller may conclude from a return of `0` that the flip is not animated on this
 * page — which is the reduced-motion path — and from a positive return that a transition of
 * that length is what the rotation will take.
 *
 * IT IS ALSO WHAT DECIDES WHETHER THE ROTATION IS APPLIED AT ALL. `A-18` requires that under
 * reduced motion the `rotateY` is not applied rather than applied over zero duration, because
 * a zero-duration rotation still produces a repaint at a transformed position on some
 * engines. The element takes that decision from THIS function's answer — the same number the
 * timer takes — so the two cannot disagree. `styles.css` carries the class the element applies.
 *
 * @param {unknown} element The element carrying the flip transition — the rotation container.
 *   It also inherits the custom property from the widget's own root, where a pushed
 *   preference lands, so one element answers both reads.
 * @returns {number} Milliseconds, never negative and never `NaN`.
 */
export function resolveFlipDurationMs(element) {
  const style = computedStyleOf(element);
  if (style === null) return 0;

  const declared = parseTimeToMs(style.getPropertyValue(FLIP_DURATION_PROPERTY));
  if (Number.isFinite(declared)) return Math.max(declared, 0);

  const resolved = transitionDurationMs(style);
  return Number.isFinite(resolved) ? Math.max(resolved, 0) : 0;
}

/**
 * Whether a swap is pending on this element, and what it is aiming at.
 *
 * A frozen snapshot rather than the live record: an observer that could write the target
 * would be an observer that could desynchronise the accessibility state from the screen,
 * which is the failure this whole module is built around.
 *
 * @param {object} element
 * @returns {{pending: boolean, target: unknown}}
 */
export function pendingSwap(element) {
  const record = PENDING.get(element);
  if (record === undefined) return Object.freeze({ pending: false, target: null });
  return Object.freeze({ pending: record.timer !== null, target: record.target });
}

/**
 * Cancel any pending face swap on this element.
 *
 * EXPORTED BECAUSE `disconnectedCallback` MUST CALL IT (`F-5`). A timer that outlives its
 * element wakes up and writes to a detached tree: nothing is on screen, nobody is reading it,
 * and the write cannot be observed to have gone wrong.
 *
 * The RECORD survives; only the timer is cleared. That is deliberate — a cancelled timer must
 * not disarm {@link reconcileFaceState}, because `F-4` says the transition's own end is the
 * guarantee of what the final state is, whatever happened to the optimisation of when.
 *
 * @param {object} element
 * @returns {boolean} Whether a timer was actually pending.
 */
export function cancelPendingSwap(element) {
  const record = PENDING.get(element);
  if (record === undefined || record.timer === null) return false;
  clearTimeout(record.timer);
  record.timer = null;
  return true;
}

/**
 * Apply the current target face state unconditionally.
 *
 * This is `F-4`. It runs on `transitionend` and on `transitioncancel`, and it does not ask
 * whether the timer already fired. Applying a face state twice is idempotent; failing to
 * apply it once leaves the accessibility tree describing a face the learner is not looking
 * at. A transition that NEVER STARTS — the element was not rendered, the property was
 * overridden, the tab was backgrounded and the engine collapsed the animation — must still
 * land with the correct face inert, and this is what lands it.
 *
 * @param {object} element
 * @returns {boolean} Whether a target existed to apply.
 */
export function reconcileFaceState(element) {
  const record = PENDING.get(element);
  if (record === undefined) return false;
  if (record.timer !== null) {
    clearTimeout(record.timer);
    record.timer = null;
  }
  record.apply(record.target);
  return true;
}

/**
 * Schedule the face-state swap for a flip that has just been requested.
 *
 * The order inside is the contract:
 *
 *   1. CANCEL FIRST. Re-activation recomputes the target and cancels the pending one
 *      (`F-5`), so at most one timer is ever outstanding. Queueing a second would let a
 *      learner who flips four times fast land on the face the third activation asked for.
 *   2. RESOLVE THE DURATION from the page (`F-3`), never from a constant.
 *   3. NOT POSITIVE → APPLY NOW, SET NO TIMER (`F-6`, `A-18`). This is the reduced-motion
 *      path and it is genuinely a different path, not the same path with a zero delay:
 *      `setTimeout(fn, 0)` is still a task boundary, and a test asserting "all three states
 *      changed in the same task" would fail against one.
 *   4. POSITIVE → APPLY AT THE MIDPOINT (`F-2`), which is where `backface-visibility`
 *      changes which face is painted.
 *
 * The caller's `apply` is stored so {@link reconcileFaceState} can re-run it from an event
 * handler that has no idea what was requested.
 *
 * @param {object} element The element carrying the flip transition — the rotation container.
 * @param {unknown} target The face state to land on. Opaque here; the caller gives it meaning.
 * @param {(target: unknown) => void} apply Applies the face state. Must be idempotent.
 * @returns {number} The delay actually scheduled, in milliseconds; `0` when the swap was
 *   applied synchronously and no timer was set.
 * @throws {TypeError} When `apply` is not a function — refused at the call rather than
 *   tolerated until the timer fires, because a swap delivered nowhere is a widget whose
 *   accessibility state stops tracking its screen with nothing reporting it.
 */
export function scheduleFaceSwap(element, target, apply) {
  if (typeof apply !== 'function') {
    throw new TypeError('scheduleFaceSwap: apply must be a function');
  }

  cancelPendingSwap(element);

  const duration = resolveFlipDurationMs(element);

  if (!(duration > 0)) {
    PENDING.set(element, { target, apply, timer: null });
    apply(target);
    return 0;
  }

  const delay = duration / 2;
  const record = { target, apply, timer: null };
  PENDING.set(element, record);
  record.timer = setTimeout(() => {
    record.timer = null;
    record.apply(record.target);
  }, delay);
  return delay;
}

/**
 * Wire the unconditional reconciler to both transition outcomes.
 *
 * BOTH EVENTS, NOT JUST `transitionend`. A transition that is interrupted — a second flip
 * arriving mid-rotation, a stylesheet change, the element being restyled — fires
 * `transitioncancel` and never `transitionend`. Listening only to the end leaves the widget
 * permanently describing the face it was heading towards when it was interrupted.
 *
 * TWO FILTERS, AND BOTH ARE LOAD-BEARING:
 *
 *   - `event.target === element` — transition events BUBBLE. The colour fades on the flip
 *     control and the navigation buttons are transitions on descendants of the same subtree,
 *     and an unfiltered handler would reconcile the face state on every button hover.
 *   - `event.propertyName === 'transform'` — the rotation is the only transition on this
 *     element that has anything to do with which face is showing.
 *
 * @param {EventTarget & object} element The rotation container.
 * @returns {() => void} Detach. Call it from `disconnectedCallback` alongside
 *   {@link cancelPendingSwap}.
 * @throws {TypeError} When the element cannot take a listener.
 */
export function attachFlipReconcilers(element) {
  if (typeof element?.addEventListener !== 'function') {
    throw new TypeError('attachFlipReconcilers: element must be an event target');
  }

  /** @param {TransitionEvent} event */
  const onSettled = (event) => {
    if (event.target !== element) return;
    if (event.propertyName !== FLIP_TRANSITION_PROPERTY) return;
    reconcileFaceState(element);
  };

  element.addEventListener('transitionend', onSettled);
  element.addEventListener('transitioncancel', onSettled);

  return () => {
    element.removeEventListener('transitionend', onSettled);
    element.removeEventListener('transitioncancel', onSettled);
  };
}
