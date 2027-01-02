// Which widget the editor shows and what it started from, carried in the address the way
// the gallery carries `?example=`, so "Edit this" is a plain link.

import { findExample, widgetOf } from '../catalog.js';
import { resolveMedia } from '../media.js';
import { findEditable } from './widgets.js';

export const FIRST_WIDGET = 'mcq';
export const BLANK = 'blank';

/**
 * @param {string} href
 * @returns {{widget: string, from: string, corrected: boolean}} `corrected` is true when the
 *   address named a widget or starting point that does not exist, so the caller can replace
 *   it with the one actually shown.
 */
export function parseEditorSelection(href) {
  const params = new URL(href).searchParams;
  let corrected = false;

  let widget = params.get('widget');
  if (widget === null) {
    widget = FIRST_WIDGET;
  } else if (findEditable(widget) === undefined) {
    widget = FIRST_WIDGET;
    corrected = true;
  }

  let from = params.get('from');
  if (from === null) {
    from = BLANK;
  } else if (from !== BLANK && widgetOf(from)?.module !== widget) {
    from = BLANK;
    corrected = true;
  }

  return { widget, from, corrected };
}

/**
 * The address of a selection: the same page with only `widget` and `from` set.
 *
 * @param {string} href
 * @param {{widget: string, from: string}} selection
 * @returns {string}
 */
export function editorHref(href, { widget, from }) {
  const url = new URL(href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('widget', widget);
  url.searchParams.set('from', from);
  return url.href;
}

/**
 * The config a starting point opens with. Blank is empty, and the page fills in the
 * defaults of required fields; an example is a copy of its config with image paths resolved against the page.
 *
 * @param {string} widget
 * @param {string} from
 * @param {string} href
 * @returns {any}
 */
export function startingConfig(widget, from, href) {
  if (from === BLANK) return {};
  const example = findExample(from);
  if (example === undefined || widgetOf(from)?.module !== widget) return {};
  return resolveMedia(structuredClone(example.config), href);
}
