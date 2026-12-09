// The SCORM 1.2 API discovery walk, with the starting browsing context injected rather
// than read from a global.
//
// VIEW-02 asks for one real telemetry adapter that derives raw/max/scaled/success from
// the neutral event stream and fails loudly rather than truncating silently. Every one of
// those obligations starts here: an adapter that never found the LMS API object has
// nothing to derive anything onto, and this search is the part of the adapter whose
// failures are least visible — a wrong cap, a swallowed opener chain, and a cross-origin
// throw caught one level too high all produce the same observable result, which is
// `null`.
//
// THE START IS A PARAMETER, AND THAT IS THE DESIGN RATHER THAN A CONVENIENCE. Reaching
// for a global would fuse the three behaviours below into one that can only be exercised
// against a real frame tree. With the start injected, a seven-deep chain carrying a
// cross-origin ancestor at level four is a plain object graph a node test constructs in
// four lines, and each behaviour is asserted on its own.
//
// TWO FACTS ABOUT THE PUBLISHED ALGORITHM, RECORDED HERE SO NOBODY RE-DERIVES THEM.
//
//  1. The cap of seven is the published ADL value, and the published note itself calls
//     seven "an arbitrary number, but should be more than sufficient". Nobody measured
//     it, and it is not ours to improve: content nested deeper than seven already fails
//     against every other conformant player, so raising the cap here would make this
//     adapter succeed where the rest of the world does not and would hide the difference
//     from whoever has to support the package. `maxTries` exists so a test can move the
//     number, not so a deployment can.
//
//  2. The search MUST be started from the content's top-level browsing context. The
//     published documentation warns the algorithm "will not work properly in all contexts
//     if called from one of the child frames". That is a constraint on the caller, and it
//     is the second reason the start is a parameter: a caller that has to name what it
//     hands in is a caller that had an opportunity to read this sentence.
//
// TWO BEHAVIOURS THE PUBLISHED ALGORITHM OMITS AND AN ADAPTER NEEDS.
//
//  a. Property access on a cross-origin ancestor THROWS. The read is therefore inside a
//     try, and a throw ends THAT chain rather than the whole search. That is the reason
//     the try lives inside `walkAncestors` and does not wrap the opener branch as well:
//     a content frame launched from a pop-up may have an unreachable ancestor and a
//     perfectly reachable opener, and a single try around both would convert a chain that
//     merely ran out of ancestors into a search that gave up. Nothing from the thrown
//     value is read, kept, or returned — not its message, not a path, not a
//     stack. The caller learns "not reachable" and nothing else, which follows the Phase 2
//     discovery precedent that treats anything hanging off a thrown object as a candidate
//     for eventually being rendered to a learner.
//
//  b. A frame whose parent is the frame itself is the top, and it ends the chain
//     regardless of the try counter. The published loop condition carries this as
//     `(win.parent != win)`; it is stated separately here because the counter reads like
//     the only termination and is not.
//
// This module imports nothing.

// The published ADL value. See fact 1 above before changing it.
//
// EXPORTED so that the adapter's operator diagnostic can report the cap the search actually
// ran under without restating the number. A second literal `7` elsewhere in the package
// would be a second thing to change, and the one that got missed would make the diagnostic
// describe a search that did not happen — which is worse than no diagnostic, because it is
// believed.
export const DEFAULT_MAX_TRIES = 7;

/**
 * Walk one chain of ancestors, reading the API property at each level.
 *
 * Returns the API object, or `null` for every way of not finding one — ran out of
 * ancestors, hit the cap, or hit a level that could not be read at all. The three are
 * deliberately one return value: the caller's next move is identical for all of them, and
 * a caller handed the difference would be handed a fact about the page's frame structure
 * that it has no legitimate use for.
 *
 * @param {{API?: unknown, parent?: unknown}} start The context to begin at.
 * @param {number} maxTries How many times the walk may step to a parent.
 * @returns {unknown} The API object, or `null`.
 */
function walkAncestors(start, maxTries) {
  let current = start;
  let tries = 0;

  for (;;) {
    let api;
    try {
      api = current.API;
    } catch {
      // Cross-origin. Deliberately no binding on the catch: there is no thrown value in
      // scope, so there is nothing here for a later edit to log or re-throw.
      return null;
    }

    // `!= null` and not `!== undefined`: the published condition is `win.API == null`, and
    // an LMS that has torn its API object down sets the property to `null` rather than
    // deleting it. Both mean "not here", and both must keep the walk moving.
    if (api != null) return api;

    // Checked after the read and before the step, so an API sitting exactly at the cap is
    // found and one sitting a level beyond it is not.
    if (tries >= maxTries) return null;

    let parent;
    try {
      parent = current.parent;
    } catch {
      return null;
    }

    // Behaviour (b), plus the published `win.parent != null` half. A context that is its
    // own parent is the top of the tree; there is nowhere further up and the counter is
    // irrelevant.
    if (parent == null || parent === current) return null;

    current = parent;
    tries += 1;
  }
}

/**
 * Find the SCORM 1.2 API object by walking ancestors, then the opener's ancestors.
 *
 * Returns `null` when nothing is found, and the caller decides what that means. This
 * function does not log, does not throw, and renders nothing. "Viewer booted, no LMS
 * found" is a third absence state, distinct from a bare page and from a viewer that
 * failed to boot, and the resolution is explicit that it is NOT a widget-visible state:
 * the viewer's host services keep working against an in-memory store, one operator
 * diagnostic names the search that was performed, and the learner is shown nothing.
 * Emitting that diagnostic belongs to the code that constructs the adapter, which is the
 * only place that knows whether an LMS was expected.
 *
 * @param {{API?: unknown, parent?: unknown, opener?: unknown} | null | undefined} startWindow
 *   The content's top-level browsing context — see fact 2 above. Typed structurally rather
 *   than as a platform `Window`, because a plain object carrying `API`, `parent` and
 *   `opener` is genuinely all this reads, and the wider claim would be a lie in a test.
 * @param {{maxTries?: number}} [options] `maxTries` defaults to the published cap of 7.
 * @returns {unknown} The API object, or `null`.
 */
export function findApi(startWindow, { maxTries = DEFAULT_MAX_TRIES } = {}) {
  if (startWindow == null) return null;

  const fromAncestors = walkAncestors(startWindow, maxTries);
  if (fromAncestors != null) return fromAncestors;

  // The opener branch. Reached only when the ancestor chain produced nothing, for ANY of
  // its three reasons — including the cross-origin one, which is behaviour (a) and is the
  // whole reason this is not inside the same try.
  let opener;
  try {
    opener = startWindow.opener;
  } catch {
    return null;
  }
  if (opener == null) return null;

  return walkAncestors(opener, maxTries);
}
