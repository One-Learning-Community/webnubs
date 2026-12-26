// Every example in the gallery, in sidebar order.

import audio from './examples/audio.js';
import container from './examples/container.js';
import fillBlanks from './examples/fill-blanks.js';
import flashcard from './examples/flashcard.js';
import matching from './examples/matching.js';
import mcq from './examples/mcq.js';
import ordering from './examples/ordering.js';
import imageHotspots from './examples/image-hotspots.js';
import rating from './examples/rating.js';
import shortAnswer from './examples/short-answer.js';
import trueFalse from './examples/true-false.js';
import trueFalseSolid from './examples/true-false-solid.js';
import video from './examples/video.js';

/**
 * @typedef {{present?: string[], absent?: string[], text?: Record<string, string>,
 *   value?: Record<string, string>}} Expectation What the example must show once mounted,
 *   checked by `e2e/gallery.spec.js` through the widget's shadow root: selectors that must or
 *   must not match, and for `text` and `value` the first match's text (contains) or input
 *   value (equals).
 * @typedef {{widgetId: string, module: string, label: string, config: object, seed?: unknown}} Child
 * @typedef {{id: string, label: string, config: object, seed?: unknown, children?: Child[],
 *   expect: Expectation}} Example
 * @typedef {{module: string, title: string, purpose: string, readme: string, editable?: false,
 *   examples: Example[]}} WidgetEntry
 */

/** @type {ReadonlyArray<WidgetEntry>} */
export const CATALOG = Object.freeze([
  mcq,
  trueFalse,
  trueFalseSolid,
  shortAnswer,
  fillBlanks,
  matching,
  ordering,
  flashcard,
  rating,
  imageHotspots,
  audio,
  container,
  video,
]);

export const FIRST_EXAMPLE_ID = 'mcq/fresh';

const BY_ID = new Map(
  CATALOG.flatMap((entry) => entry.examples.map((example) => [example.id, { entry, example }])),
);

/**
 * @param {string} id
 * @returns {Example | undefined}
 */
export function findExample(id) {
  return BY_ID.get(id)?.example;
}

/**
 * @param {string} id
 * @returns {WidgetEntry | undefined}
 */
export function widgetOf(id) {
  return BY_ID.get(id)?.entry;
}
