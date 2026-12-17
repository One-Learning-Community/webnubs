// The studio's six icons, built as vector nodes rather than as markup.
//
// WHY THESE ARE HAND-AUTHORED HERE RATHER THAN TAKEN FROM THE RENDER LIBRARY.
// `@formkit/vue` ships an icon component, and reaching for it would be the
// obvious economy. It renders by assigning a markup string into the document —
// which is the exact sink `@webnubs/eslint-config`'s enumerated ban exists to
// close, and the reason that package names `FormKitIcon` in its restricted-import
// list alongside `plugin` and `defaultConfig`. Importing it would open, inside the
// studio, the hole this project advertises as shut, and it would do so in the one
// package whose whole argument is that code and content are separate privileges.
// So the icons are drawn here, as a fixed, closed, six-member set.
//
// EVERY ICON IS A COMPONENT RENDER FUNCTION AND NOT A STRING. `h('svg', …)` builds
// a real element through the framework's own node constructor; there is no
// intermediate markup string at any point on the path, so there is nothing for a
// sanitiser to have to be trusted about. A future contributor tempted to store
// these as strings and interpolate them should read this paragraph as the reason
// not to rather than as a description of a style preference.
//
// TWO PROPERTIES EVERY ONE OF THEM CARRIES, AND WHY.
//
//  1. `stroke: currentColor` and no fill of its own. An icon that named a colour
//     would be an eighth entry in the palette, invisible to the contrast
//     computation in `tokens.css`, and wrong the first time one is drawn on the
//     accent fill. Inheriting means the icon is always the contrast the text
//     beside it already passed.
//
//  2. `aria-hidden="true"` and `focusable="false"`, unconditionally. The control
//     carries the name, never the glyph. Almost every control bearing one of these
//     also carries its visible, localised text, so the accessible name is the
//     visible name (2.5.3 Label in Name). The two exceptions are a repeat row's grip
//     and its remove cross (Dan, 2026-12-17: one line per row), and they take their
//     names from the catalog through `aria-label`, so every string still resolves
//     through a catalog per I-3. An icon that were exposed would duplicate either. `focusable="false"` is the second half: without it, one
//     legacy engine puts every inline vector in the tab order.
//
// The set is six and is closed. It covers the three repeatable-group controls, the
// disclosure toggle, and the two status glyphs that make UI-SPEC's "colour is never
// the only signal" (1.4.1) true — an error state that were red and nothing else
// would be invisible to a reader who cannot see red.
//
// This module imports only `vue`.

import { h } from 'vue';

/**
 * The attributes every icon carries. See this file's header for why each one is
 * not negotiable.
 *
 * The 16 by 16 box and the 1.5 stroke are UI-SPEC's; at 14px label text and 16px
 * body text a 16px glyph is optically the same height as the text beside it,
 * which is what stops an icon-plus-text control looking like two things.
 */
const SVG_ATTRS = Object.freeze({
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 16 16',
  width: '16',
  height: '16',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': '1.5',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true',
  focusable: 'false',
  class: 'wn-icon',
});

/**
 * Build one icon component from a list of vector children.
 *
 * A FUNCTIONAL COMPONENT RATHER THAN A DEFINED ONE. These have no props, no
 * state, no lifecycle and no template — a plain render function is the whole of
 * what they are, and wrapping them in a component definition would add an
 * instance per glyph on a form that may draw dozens.
 *
 * @param {string} name For a developer reading a component tree; never displayed.
 * @param {ReadonlyArray<[string, Record<string, string>]>} shapes Tag and
 *   attributes per vector child, in paint order.
 * @returns {() => import('vue').VNode}
 */
function icon(name, shapes) {
  const render = () =>
    h(
      'svg',
      SVG_ATTRS,
      shapes.map(([tag, attrs]) => h(tag, attrs)),
    );
  render.displayName = name;
  return render;
}

/** Add an item to a repeatable group. Renders beside `Add {itemLabel}`. */
export const IconAdd = icon('WnIconAdd', [
  ['path', { d: 'M8 3.25v9.5' }],
  ['path', { d: 'M3.25 8h9.5' }],
]);

/**
 * Remove an item from a repeatable group. Renders beside `Remove`.
 *
 * A cross rather than a bin. The destructive confirmation is a two-step whose
 * second step is a danger-filled button carrying the word, so the glyph's job is
 * to mark the control and not to carry the warning — and a bin at 16 pixels is a
 * smudge that reads as a bin only to somebody who already knows.
 */
export const IconRemove = icon('WnIconRemove', [
  ['path', { d: 'M4.25 4.25l7.5 7.5' }],
  ['path', { d: 'M11.75 4.25l-7.5 7.5' }],
]);

/**
 * The handle a repeatable item is dragged by, and the control its keyboard reordering
 * starts from. Six dots, the shape every drag handle has, so it reads as "grab here"
 * without a word beside it. Each dot is a zero-length stroke: the round cap draws it,
 * at a heavier stroke than the set's 1.5, which draws a dot too faint to find.
 */
export const IconGrip = icon('WnIconGrip', [
  ['path', { d: 'M6 4v0.01', 'stroke-width': '2.5' }],
  ['path', { d: 'M10 4v0.01', 'stroke-width': '2.5' }],
  ['path', { d: 'M6 8v0.01', 'stroke-width': '2.5' }],
  ['path', { d: 'M10 8v0.01', 'stroke-width': '2.5' }],
  ['path', { d: 'M6 12v0.01', 'stroke-width': '2.5' }],
  ['path', { d: 'M10 12v0.01', 'stroke-width': '2.5' }],
]);

/**
 * The migration notice's disclosure toggle. Renders beside `Show what changed`
 * and `Hide what changed`.
 *
 * It points along the inline axis when collapsed. Rotating it is the one motion in
 * this package that would be a transform, and UI-SPEC A-13 forbids transforms — so
 * the open state swaps to the down-pointing glyph instead. Stated because
 * "just add a rotate transition" is the first thing anybody will try.
 */
export const IconDisclosure = icon('WnIconDisclosure', [
  ['path', { d: 'M6 3.75L10.25 8L6 12.25' }],
]);

/**
 * The error glyph. Accompanies every error state, so that removing all colour
 * still leaves the state distinguishable (1.4.1).
 */
export const IconError = icon('WnIconError', [
  ['circle', { cx: '8', cy: '8', r: '5.75' }],
  ['path', { d: 'M8 5v3.5' }],
  ['path', { d: 'M8 11.05v0.01' }],
]);

/**
 * The information glyph, for the migration notice. Informational rather than
 * alarming is the whole point of MIG-01: the content opened.
 */
export const IconInfo = icon('WnIconInfo', [
  ['circle', { cx: '8', cy: '8', r: '5.75' }],
  ['path', { d: 'M8 7.5V11' }],
  ['path', { d: 'M8 4.95v0.01' }],
]);

/**
 * The complete set, exported so a test can assert the count and so nothing has to
 * restate the list to iterate it.
 *
 * @type {Readonly<Record<string, () => import('vue').VNode>>}
 */
export const ICONS = Object.freeze({
  add: IconAdd,
  remove: IconRemove,
  grip: IconGrip,
  disclosure: IconDisclosure,
  error: IconError,
  info: IconInfo,
});
