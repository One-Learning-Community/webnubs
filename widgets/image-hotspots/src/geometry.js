// Placement geometry, shared by the widget and by the editor's placement control.
//
// A placement is a box in percentages of the image: `x`, `y` its top-left corner, `width` and
// `height` its size, `rounding` its corner radius as a percentage of its own width and
// height, as CSS reads a border-radius percentage (50 is a circle on a square box, an oval on
// any other). Percentages hold at any rendered size.
//
// THIS MODULE IMPORTS NOTHING. The authoring bundle includes it, and that bundle may import no
// host-provided module.

/** The smallest box the control will make, in percent. The schema only asks for more than 0. */
export const MIN_SIZE = 1;

const MEMBERS = Object.freeze(['x', 'y', 'width', 'height', 'rounding']);

const own = (object, key) => (Object.hasOwn(object, key) ? object[key] : undefined);
const between = (value, low, high) => Math.min(high, Math.max(low, value));
const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const finite = (value, fallback) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/**
 * A stored placement as five numbers, or `null` when it is not one the schema accepts. A copy:
 * the caller cannot change the stored value through it.
 *
 * @param {unknown} value
 * @returns {{x: number, y: number, width: number, height: number, rounding: number} | null}
 */
export function readPlacement(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const result = {};
  for (const member of MEMBERS) {
    const number = own(value, member);
    if (typeof number !== 'number' || !Number.isFinite(number)) return null;
    result[member] = number;
  }
  const { x, y, width, height, rounding } = result;
  if (x < 0 || x > 100 || y < 0 || y > 100) return null;
  if (width <= 0 || width > 100 || height <= 0 || height > 100) return null;
  if (rounding < 0 || rounding > 50) return null;
  return result;
}

/**
 * The nearest placement that is legal and wholly inside the image, to two decimals. It accepts
 * anything: a member that is not a number becomes the lowest legal value.
 *
 * @param {unknown} value
 */
export function clampPlacement(value) {
  const source = value !== null && typeof value === 'object' ? value : {};
  const width = round2(between(finite(own(source, 'width'), MIN_SIZE), MIN_SIZE, 100));
  const height = round2(between(finite(own(source, 'height'), MIN_SIZE), MIN_SIZE, 100));
  return {
    x: round2(between(finite(own(source, 'x'), 0), 0, 100 - width)),
    y: round2(between(finite(own(source, 'y'), 0), 0, 100 - height)),
    width,
    height,
    rounding: round2(between(finite(own(source, 'rounding'), 0), 0, 50)),
  };
}

/**
 * A legal placement, cut off at the image's edge. Cut, not moved: a box that is moved covers a
 * different part of the picture, and the editor and the learner's view must draw the same box.
 *
 * @param {{x: number, y: number, width: number, height: number, rounding: number}} placement
 */
export function trimPlacement(placement) {
  const x = Math.min(placement.x, 100 - MIN_SIZE);
  const y = Math.min(placement.y, 100 - MIN_SIZE);
  return {
    x,
    y,
    width: round2(Math.min(placement.width, 100 - x)),
    height: round2(Math.min(placement.height, 100 - y)),
    rounding: placement.rounding,
  };
}

/** The middle of a box, where the targets look puts its marker. */
export function centreOf(placement) {
  return { x: placement.x + placement.width / 2, y: placement.y + placement.height / 2 };
}

/**
 * The CSS background size and position, in percent, that make a box show the part of the image
 * lying under it: the spotlight look's undimmed window.
 *
 * Size is the image's size relative to the box. A percentage position `p` offsets a background
 * by `(box - background) * p`, so the offset `-x` of the image needs `p = x / (100 - width)`.
 */
export function spotlightBackground(placement) {
  const { x, y, width, height } = placement;
  return {
    sizeX: 10000 / width,
    sizeY: 10000 / height,
    posX: width >= 100 ? 0 : (x / (100 - width)) * 100,
    posY: height >= 100 ? 0 : (y / (100 - height)) * 100,
  };
}

/** Below this share of the image's height there is no room to open a region beside it. */
const MIN_ROOM = 30;

/**
 * Which side of a region its popover opens on, from the region's top and bottom edges in
 * percent: the side with more room, or `'panel'` (below the image) when neither has enough.
 *
 * @param {number} top
 * @param {number} bottom
 * @returns {'below' | 'above' | 'panel'}
 */
export function popoverSide(top, bottom) {
  const above = top;
  const below = 100 - bottom;
  if (Math.max(above, below) < MIN_ROOM) return 'panel';
  return below >= above ? 'below' : 'above';
}
