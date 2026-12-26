// Control identifiers, and why they are not derived from the label.
//
// THE SHORT VERSION: two fields can resolve to byte-identical labels, and in a
// repeatable group they routinely do. Every card in a deck has a field called
// "Term". A label-derived identifier therefore collides, and the collision is
// SILENT — the document is still well-formed, nothing throws, and the page looks
// right. What actually happens is that the second control's `for` target resolves
// to the FIRST control, because a lookup by identifier returns the first match. A
// screen reader then announces one field named twice and one field with no name at
// all. Nobody using a mouse and a monitor ever sees it.
//
// So an identifier here is derived from an editor-scoped counter, and the pointer
// fragment that goes with it is there for a developer reading the document, not for
// uniqueness. That ordering matters: if uniqueness rested on the pointer, a
// repeatable group would break it immediately, because the adapter emits a repeat's
// children as a TEMPLATE whose pointers restart at the item (see `adapt/layout.js`).
// Two cards would produce two `/term` pointers, and we would be back at the
// collision by a different route.
//
// TWO EDITORS ON ONE PAGE MUST NOT COLLIDE EITHER. A platform showing two widgets
// side by side is an ordinary arrangement, and identifiers are document-global —
// there is no per-component namespace in a document. So each generator carries an
// instance discriminator, taken from a module-level counter, and two generators
// therefore produce disjoint sets.
//
// WHY NOT `crypto.randomUUID()`. It would be unique and it would be untestable,
// unstable between renders, and unreadable in a debugger. A counter gives all three
// back, and uniqueness within a document is what is actually required — global
// uniqueness is not a property identifiers need.
//
// This module imports nothing.

/**
 * How many generators have been created in this document. Module state, and the
 * only state in this file.
 *
 * It is what makes two editors disjoint. It is never reset: a reset would hand a
 * second editor the first editor's numbers, which is the collision this file
 * exists to prevent, arriving through the tidy-up rather than through the design.
 */
let editorsCreated = 0;

/**
 * Reduce a string to characters that are safe in an identifier and in a selector.
 *
 * A JSON Pointer contains `/`, and RFC 6901 escaping puts `~0` and `~1` in it. A
 * property name can contain anything JSON allows, which is anything at all. None of
 * that is illegal in an identifier under HTML5 — but it is a nuisance in a selector
 * and a hazard in a stylesheet, and the fragment is a readability affordance rather
 * than a carrier of meaning, so nothing is lost by flattening it.
 *
 * @param {unknown} value
 * @returns {string}
 */
function safeFragment(value) {
  return typeof value === 'string'
    ? value.replaceAll(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
    : '';
}

/**
 * Build the identifier generator for one editor instance.
 *
 * @param {string} [discriminator] An explicit instance name, for a caller that
 *   needs identifiers to be reproducible across two mounts — a screenshot
 *   comparison, say. Omitted in every ordinary case, because a caller that supplies
 *   the SAME discriminator to two live editors reintroduces exactly the collision
 *   this file prevents, and the counter cannot be got wrong that way.
 * @returns {(pointer?: string) => string} A function returning a FRESH identifier
 *   on every call. It is deliberately not memoised on the pointer: see the header.
 *   A field component calls it once, in setup, so the identifier is stable for the
 *   life of that component and unique across every other.
 */
export function createFieldIds(discriminator) {
  const explicit = safeFragment(discriminator);
  editorsCreated += 1;
  const instance = explicit === '' ? `e${editorsCreated}` : explicit;
  let counter = 0;

  return function fieldId(pointer) {
    counter += 1;
    const fragment = safeFragment(pointer);
    // Uniqueness is `instance` plus `counter` and nothing else. The fragment is
    // appended last so that truncating it, or its being empty, cannot make two
    // identifiers equal.
    return fragment === ''
      ? `wn-${instance}-f${counter}`
      : `wn-${instance}-f${counter}-${fragment}`;
  };
}

/**
 * The identifier of a field's description, derived from the control's.
 *
 * Derived rather than generated so that the relationship is visible in the
 * document: an inspector looking at `aria-describedby` on a control can see which
 * elements it names without following anything. It is unique because the control
 * identifier it is built from is.
 *
 * @param {string} controlId
 * @returns {string}
 */
export function descriptionIdFor(controlId) {
  return `${controlId}-description`;
}

/**
 * The identifier of a field's error text. Same derivation, same reason.
 *
 * @param {string} controlId
 * @returns {string}
 */
export function errorIdFor(controlId) {
  return `${controlId}-error`;
}

/**
 * The identifier of a field's advice text (a recommended field left empty). Same derivation.
 *
 * @param {string} controlId
 * @returns {string}
 */
export function adviceIdFor(controlId) {
  return `${controlId}-advice`;
}
