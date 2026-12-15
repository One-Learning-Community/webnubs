// The icons every WebNubs widget draws, from one set, so a check mark or an arrow looks the
// same in every widget on a page and ships once (this module is host-provided like the rest
// of widget-base).
//
// THE SHAPES ARE LUCIDE'S (https://lucide.dev, lucide-vue-next 0.577.0), copied as geometry.
// Lucide is ISC-licensed; its licence text is in `LICENSES/lucide-ISC.txt` beside this
// package, as the licence requires. `flip` is Lucide's `refresh-cw`, `retry` is its
// `rotate-ccw`, and `circle-check-dashed` is its `circle-dashed` with `circle-check`'s check
// drawn inside, for an answer the learner missed.
//
// WHY GEOMETRY AND NOT SVG STRINGS. A string of markup reaches the DOM only through a parser
// (`innerHTML`) or Lit's `unsafeHTML`, and the project bans both. Geometry is built into
// elements one attribute at a time, so nothing here is ever parsed as markup. Every icon is
// drawn from `path` and `circle` only, the two shapes the builder below and the Lit helper in
// `./lit` both know.
//
// EVERY ICON IS DECORATION. It is `aria-hidden` and not focusable, and it never carries
// meaning alone: a result keeps its word ("Correct"), and an icon-only button keeps a spoken
// name. It draws in `currentColor`, so it takes the colour of the text around it.
//
// This module imports nothing.

const path = (d) => Object.freeze(['path', Object.freeze({ d })]);
const circle = (cx, cy, r) => Object.freeze(['circle', Object.freeze({ cx, cy, r })]);
const shapes = (...list) => Object.freeze(list);

const DASHED_CIRCLE = [
  path('M10.1 2.182a10 10 0 0 1 3.8 0'),
  path('M13.9 21.818a10 10 0 0 1-3.8 0'),
  path('M17.609 3.721a10 10 0 0 1 2.69 2.7'),
  path('M2.182 13.9a10 10 0 0 1 0-3.8'),
  path('M20.279 17.609a10 10 0 0 1-2.7 2.69'),
  path('M21.818 10.1a10 10 0 0 1 0 3.8'),
  path('M3.721 6.391a10 10 0 0 1 2.7-2.69'),
  path('M6.391 20.279a10 10 0 0 1-2.69-2.7'),
];

/**
 * Each icon's shapes, in drawing order.
 *
 * @type {Readonly<Record<string, ReadonlyArray<readonly ['path', {d: string}] | readonly ['circle', {cx: number, cy: number, r: number}]>>>}
 */
export const ICONS = Object.freeze({
  'chevron-left': shapes(path('m15 18-6-6 6-6')),
  'chevron-right': shapes(path('m9 18 6-6-6-6')),
  'chevron-down': shapes(path('m6 9 6 6 6-6')),
  'arrow-up': shapes(path('m5 12 7-7 7 7'), path('M12 19V5')),
  'arrow-down': shapes(path('M12 5v14'), path('m19 12-7 7-7-7')),
  'arrow-left': shapes(path('m12 19-7-7 7-7'), path('M19 12H5')),
  'arrow-right': shapes(path('M5 12h14'), path('m12 5 7 7-7 7')),
  flip: shapes(
    path('M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8'),
    path('M21 3v5h-5'),
    path('M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16'),
    path('M8 16H3v5'),
  ),
  retry: shapes(path('M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8'), path('M3 3v5h5')),
  'circle-check': shapes(circle(12, 12, 10), path('m9 12 2 2 4-4')),
  'circle-x': shapes(circle(12, 12, 10), path('m15 9-6 6'), path('m9 9 6 6')),
  'circle-check-dashed': shapes(...DASHED_CIRCLE, path('m9 12 2 2 4-4')),
  'grip-vertical': shapes(
    circle(9, 12, 1),
    circle(9, 5, 1),
    circle(9, 19, 1),
    circle(15, 12, 1),
    circle(15, 5, 1),
    circle(15, 19, 1),
  ),
  check: shapes(path('M20 6 9 17l-5-5')),
});

/** @type {readonly string[]} */
export const ICON_NAMES = Object.freeze(Object.keys(ICONS));

/** The attributes every icon's `<svg>` carries. Shared with the Lit helper in `./lit`. */
export const ICON_SVG_ATTRIBUTES = Object.freeze({
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': '2',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true',
  focusable: 'false',
});

/**
 * The shapes of one icon, or a `RangeError` naming the icons there are.
 *
 * @param {string} name
 */
export function iconShapes(name) {
  if (!Object.hasOwn(ICONS, name)) {
    throw new RangeError(
      `No icon named ${JSON.stringify(name)}; there are: ${ICON_NAMES.join(', ')}.`,
    );
  }
  return ICONS[name];
}

/**
 * The class list of an icon: `wn-icon`, plus `wn-icon-dir` for an icon that points along the
 * reading direction (the shared stylesheet mirrors it on a right-to-left page).
 *
 * @param {{dir?: boolean}} [options]
 */
export const iconClass = ({ dir = false } = {}) => (dir ? 'wn-icon wn-icon-dir' : 'wn-icon');

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * One icon as a new `<svg>` element, for a widget without Lit (a plain `HTMLElement`, or the
 * Solid adapter, which takes a node as a child).
 *
 * @param {string} name One of `ICON_NAMES`.
 * @param {{dir?: boolean}} [options] `dir: true` for an icon that points along the reading direction.
 * @returns {SVGSVGElement}
 */
export function iconElement(name, options = {}) {
  const list = iconShapes(name);
  const svg = /** @type {SVGSVGElement} */ (document.createElementNS(SVG_NS, 'svg'));
  // `class` first, then the rest in `ICON_SVG_ATTRIBUTES` order: the same order the Lit helper's
  // template writes, so a Lit build and a plain-DOM build of one widget serialise identically.
  svg.setAttribute('class', iconClass(options));
  for (const [key, value] of Object.entries(ICON_SVG_ATTRIBUTES)) svg.setAttribute(key, value);
  for (const [shape, attrs] of list) {
    const child = document.createElementNS(SVG_NS, shape);
    for (const [key, value] of Object.entries(attrs)) child.setAttribute(key, String(value));
    svg.append(child);
  }
  return svg;
}
