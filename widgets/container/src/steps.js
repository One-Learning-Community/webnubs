// Slot ordering and current-step state. A pure module: no DOM, no host, no element.
//
// ── THE ORDER IS THE AUTHORED ORDER AND IS NEVER RE-DERIVED ──
//
// Every function here reads the list the HOST pushed, in the order the host pushed it, and
// that list is the container's entry's `slots` array under `02-content-envelope.md` §11
// (ENVELOPE-031). Since configVersion 2 the settings' `steps` place the same slots in the same
// order (ENVELOPE-048, checked by the host on every save), so reading the pushed list IS reading
// the authored step order; the widget does not need its own settings to number its steps. It is
// never re-derived from the DOM, never sorted, and never rebuilt from what happened to load. Three specific temptations, each rejected by name:
//
//   `assignedElements()` on a slot. One line long, documented by Lit as the ergonomic way to
//     reach assigned children, and the single most likely CONTAINER-017 violation in this
//     package. It would also make the step count a property of what MOUNTED rather than of
//     what was PUBLISHED, so a child that failed integrity would silently renumber every step
//     after it — and two learners on the same content would be given different numbers for the
//     same question (UI-SPEC SL-3).
//   A sort, on `slotId` or on `label`. An ordering the author did not write, applied to an
//     ordering the author did write.
//   Document order of the mount boxes. The host appends them, so this would be reading back
//     the host's own act through the DOM instead of reading the list it came from.
//
// THE NUMBERING IS FIXED AT MOUNT, and the mechanism is that there is nothing here that could
// change it. The host pushes the list once; these functions index into it positionally. There
// is no state in this module at all — the caller holds the current index and passes it in —
// so a step number can only move when the list itself does, which is the host's act and not
// this widget's.
//
// ── NO ARITHMETIC OVER CHILDREN, WHICH IS A NARROWER AND MORE CHECKABLE CLAIM THAN
// ── "NO ARITHMETIC" ──
//
// UI-SPEC AG-1 states the prohibition operationally: no `/`, no `reduce`, no accumulation over
// children. None of the three appears in this file, and none may be added. What DOES appear is
// `index + 1` and `index - 1`, which is the plan's own description of a step change — "an index
// move over the pushed slot list" — and is not what `CONTAINER-010` forbids. That requirement
// is about computing, deriving or reporting an AGGREGATE OF A CONTAINER'S CHILDREN, and moving
// a cursor along a list reaches for no child, reads nothing a child reported, and produces no
// number a learner is graded on. The distinction is worth stating rather than assuming, because
// the honest version of the claim is what a later reader can check: a scan that failed on `+ 1`
// would have to be weakened until it failed on nothing.
//
// This module imports nothing.

/** The index of the first step. Named so no call site writes a bare zero. */
export const FIRST_STEP = 0;

/**
 * Read an own data property without invoking anything.
 *
 * EXPORTED SO THE ELEMENT USES THIS ONE RATHER THAN A SECOND COPY. Every key this widget
 * indexes with is host-supplied or author-supplied — a slot id an author typed, a language tag
 * a host set, a key in the per-slot availability map — so indexing directly would resolve
 * `constructor`, `__proto__` and `toString` to inherited members. Two implementations of a
 * prototype-safe read is two places for one of them to be forgotten.
 *
 * @param {unknown} source
 * @param {string} key
 * @returns {unknown}
 */
export function readOwn(source, key) {
  if (source === null || typeof source !== 'object') return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  return descriptor !== undefined && 'value' in descriptor ? descriptor.value : undefined;
}

/**
 * The pushed slot list as the places this container holds, or `null` when it is not one.
 *
 * ── THREE OUTCOMES AND NOT TWO, BECAUSE ABSENT IS NOT EMPTY (ENVELOPE-031) ──
 *
 * `null` means the host pushed something that is not a slot list at all, or a place in it with
 * no usable identifier — a structure this container cannot lay out, which renders the refusal
 * notice. An EMPTY array means the host pushed a container with no places in it, which renders
 * the Empty state. They are different sentences to a learner because they are different facts
 * about the content: one was published broken and one was published empty.
 *
 * A MISSING OR BLANK `label` IS NEITHER OF THOSE AND IS NOT AN ERROR. `ENVELOPE-032` requires
 * one, but a renderer's job when it does not arrive is CW-2's fallback rather than a refusal:
 * the step heading renders the position and stops. Normalising it to `null` here is what lets
 * the announcement pick its unlabelled family without every call site re-testing for the empty
 * string.
 *
 * `childWidgetId` IS NOT READ AND IS NOT CARRIED FORWARD even if a host sent one. CONTAINER-024's
 * whole subject is a child's identity travelling through container code; a container that never
 * holds one cannot pass one on.
 *
 * @param {unknown} slots The host-pushed slot list.
 * @returns {ReadonlyArray<{slotId: string, label: string|null}>|null}
 */
export function readSlotList(slots) {
  if (!Array.isArray(slots)) return null;

  const places = [];
  for (const entry of slots) {
    if (entry === null || typeof entry !== 'object') return null;

    const slotId = readOwn(entry, 'slotId');
    if (typeof slotId !== 'string' || slotId === '') return null;

    const label = readOwn(entry, 'label');
    const usable = typeof label === 'string' && label !== '' ? label : null;
    places.push(Object.freeze({ slotId, label: usable }));
  }

  return Object.freeze(places);
}

/**
 * The human-readable position of an index, counting from one.
 *
 * The one place the two numberings are converted, so no template writes `at + 1` inline and no
 * announcement and status line can disagree about which step the learner is on.
 *
 * @param {number} index
 * @returns {number}
 */
export function positionOf(index) {
  return index + 1;
}

/**
 * An index brought back inside a list, without moving it when it is already inside.
 *
 * A BELT RATHER THAN A DECISION. The container never sets an out-of-range step itself: the
 * initial step is step 1 always (SQ-2) and every move below refuses at the ends. This exists
 * because the slot list is a PUSHED property and a host is free to write it again — and the
 * failure mode without it is a render that reads `places[3]` of a two-place list and throws
 * inside a learner's activity, which is a blank widget rather than a shorter one.
 *
 * @param {unknown} index
 * @param {number} total
 * @returns {number}
 */
export function clampStep(index, total) {
  if (typeof index !== 'number' || !Number.isInteger(index)) return FIRST_STEP;
  if (total < 1) return FIRST_STEP;
  if (index < FIRST_STEP) return FIRST_STEP;
  if (index >= total) return total - 1;
  return index;
}

/**
 * The step after this one, or a refusal.
 *
 * ── THE REFUSAL IS A RETURN VALUE AND NOT A DISABLED CONTROL (SQ-3, SQ-4) ──
 *
 * `moved: false` is what the caller announces. It is not what the caller uses to grey out a
 * control, and the control it belongs to is rendered and operable at every step including this
 * one. See `./index.js`'s header, absence 5, for the argument and the ratification it rests on.
 *
 * NEVER SKIPS AND NEVER WRAPS. Not past an unavailable step — gating gates the CHILD and never
 * the navigation (GT-1), so every step is reachable in authored order including a locked one —
 * and not round to the first step, because a control that moves forward and arrives at the
 * beginning is a control whose name is false.
 *
 * @param {number} index
 * @param {number} total
 * @returns {{index: number, moved: boolean}}
 */
export function nextStep(index, total) {
  const from = clampStep(index, total);
  const candidate = from + 1;
  if (candidate >= total) return { index: from, moved: false };
  return { index: candidate, moved: true };
}

/**
 * The step before this one, or a refusal. The mirror of {@link nextStep}, on the same terms.
 *
 * @param {number} index
 * @param {number} total
 * @returns {{index: number, moved: boolean}}
 */
export function previousStep(index, total) {
  const from = clampStep(index, total);
  const candidate = from - 1;
  if (candidate < FIRST_STEP) return { index: from, moved: false };
  return { index: candidate, moved: true };
}

/**
 * Whether a container is a sequence at all (SQ-5).
 *
 * NOT `total > 0`. A one-step container has no ends, so it has nothing for a control to refuse
 * at — two controls that can never do anything in either direction for the whole of a learner's
 * session are not refusals with reasons, they are chrome that misdescribes what the widget does.
 * The distinction from SQ-3 is exactly this: refuse-and-announce is about the ENDS OF A
 * SEQUENCE, and this is the predicate for whether there is one.
 *
 * @param {number} total
 * @returns {boolean}
 */
export function hasSequence(total) {
  return total > 1;
}

/**
 * Whether a slot is unavailable, per the host-pushed per-slot availability map (GT-2, GT-3).
 *
 * ── ONLY AN EXPLICIT `false` LOCKS A STEP. ABSENCE OF A GATE IS NOT A CLOSED GATE ──
 *
 * A missing entry, an `undefined`, a `null` and anything that is not a boolean all read as
 * AVAILABLE. The host's evaluator is specified to return an entry for every slot including
 * ungated ones, so a missing entry should not arise — and the direction to fail in when it does
 * is open, because the alternative silently locks a learner out of content nobody gated, with a
 * `Locked` marker and no way to find out why.
 *
 * THE MAP CARRIES A BOOLEAN PER SLOT ID AND NOTHING ELSE (GT-3), and this function is why that
 * is checkable rather than promised: there is no second key it could read. No condition, no
 * sibling identifier, no aspect name, no aspect value, no reason string — a reason on that push
 * would put a sibling's state onto the container's surface, which `CONTAINER-019`'s rationale
 * calls a worse privilege leak than the direct element access `CONTAINER-017` forbids, worse
 * because it is sanctioned.
 *
 * @param {unknown} availability The per-slot map, keyed by slot id.
 * @param {string} slotId
 * @returns {boolean}
 */
export function isLocked(availability, slotId) {
  return readOwn(availability, slotId) === false;
}
