// Which example is on stage, and in which theme, read from and written to the page's address
// so that any view can be linked and the back button works.

import { FIRST_EXAMPLE_ID, findExample } from './catalog.js';

/** @type {ReadonlyArray<'default' | 'dark'>} */
export const THEMES = Object.freeze(['default', 'dark']);

/**
 * @param {string} href
 * @returns {{exampleId: string, theme: 'default' | 'dark', embed: boolean,
 *   corrected: boolean}} `embed` asks for the example alone, for a page that frames it.
 *   `corrected` is true when the address named an example or theme that does not exist, so the
 *   caller can replace it with the one actually shown.
 */
export function parseSelection(href) {
  const params = new URL(href).searchParams;
  let corrected = false;

  let exampleId = params.get('example');
  if (exampleId === null) {
    exampleId = FIRST_EXAMPLE_ID;
  } else if (findExample(exampleId) === undefined) {
    exampleId = FIRST_EXAMPLE_ID;
    corrected = true;
  }

  const named = params.get('theme');
  /** @type {'default' | 'dark'} */
  let theme = 'default';
  if (named !== null) {
    if (/** @type {ReadonlyArray<string>} */ (THEMES).includes(named)) {
      theme = /** @type {'default' | 'dark'} */ (named);
    } else {
      corrected = true;
    }
  }

  return { exampleId, theme, embed: params.get('embed') === '1', corrected };
}

/**
 * The address of a selection: the same page, with only `example`, `theme` and `embed` set. The
 * default theme is left out, and so is `embed` when it is not asked for.
 *
 * @param {string} href
 * @param {{exampleId: string, theme: string, embed?: boolean}} selection
 * @returns {string}
 */
export function selectionHref(href, { exampleId, theme, embed = false }) {
  const url = new URL(href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('example', exampleId);
  if (theme !== 'default') url.searchParams.set('theme', theme);
  if (embed) url.searchParams.set('embed', '1');
  return url.href;
}
