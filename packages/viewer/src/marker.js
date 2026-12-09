// The writer's half of D-15's marker. One attribute name, one synchronous plant.
//
// THE STRING BELOW IS DUPLICATED FROM `packages/widget-base/src/codes.js` AND THE COPY IS
// THE DESIGN RATHER THAN AN OVERSIGHT. A widget reads this attribute; this package writes
// it. Importing the constant across that boundary would make every widget's diagnostic
// path depend on the reference viewer, which inverts the relationship the whole project
// rests on — a vanilla widget written by a third party, with no knowledge of this
// toolchain, must be able to read a page-level attribute whose name it got from the
// specification. The registration cache takes the same trade for the same reason: two
// copies of a short string, joined by a documented name rather than by an edge.
//
// What keeps the copies in step is that the name is published, both docstrings point at
// each other, and `test/marker.test.js` asserts the literal here matches the substrate's.
// If that assertion is ever deleted, the copies stop being a design and become a bug
// waiting for someone to typo one of them.
//
// This module imports nothing. It is called before anything else in the viewer, which
// means before anything else in the viewer has had the chance to fail, and a module with
// an import graph is a module that can fail to load.

/**
 * The page-level attribute that says a host was expected here (D-15).
 *
 * Duplicated from `@webnubs/widget-base`'s `HOST_EXPECTED_ATTRIBUTE`. See the header.
 */
export const HOST_EXPECTED_ATTRIBUTE = 'data-webnubs-host-expected';

/**
 * Plant the marker on a page's root element.
 *
 * CALL THIS AS THE FIRST STATEMENT OF `createViewer`, BEFORE ANYTHING THAT CAN THROW AND
 * BEFORE THE FIRST DYNAMIC IMPORT. That ordering is the entire mechanism and not a
 * preference about tidiness. The failure this marker exists to catch is *the viewer
 * failed to boot* — a module that 404'd, an integrity check that refused, a script that
 * ran out of order. Only something set before the risky work survives it. A marker
 * planted after the first `await import(...)` is a marker that is absent in precisely the
 * case it was written for, and the page it was supposed to describe goes back to looking
 * exactly like a bare one.
 *
 * Synchronous, for the same reason. Idempotent, because a page with two viewers on it is
 * a page with two calls to this function and neither of them is wrong.
 *
 * IT DOES NOT THROW, AND THAT IS DELIBERATE GIVEN WHERE IT RUNS. This is the first
 * statement of the boot, so an exception raised here would take out the boot it was added
 * to make debuggable — the diagnostic becoming the outage is the worst available outcome.
 * A caller that hands it something that is not a document gets a no-op, which lands the
 * page in the bare-page case: silent, usable, and exactly where it was before this
 * function existed.
 *
 * @param {{documentElement?: {setAttribute?: Function}}} ownerDocument The document whose
 *   root element carries the marker. Inside the deferred isolation tier this must be the
 *   FRAME's document and not the embedder's, because `element.ownerDocument` on a widget
 *   inside a frame is the frame's — the same rule import-map integrity follows across
 *   that boundary. Recorded as a known constraint on that tier, not built for here.
 * @returns {void}
 */
export function plantHostExpectedMarker(ownerDocument) {
  const root = ownerDocument?.documentElement;
  if (typeof root?.setAttribute !== 'function') return;

  // The empty value is the whole value. Presence is the signal and a reader asks
  // `hasAttribute`, so anything written here would be a second fact two implementations
  // could come to disagree about.
  root.setAttribute(HOST_EXPECTED_ATTRIBUTE, '');
}
