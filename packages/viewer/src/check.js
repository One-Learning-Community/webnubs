// Asking widgets about a config before publishing (LIFECYCLE-031), for a host's authoring pages.
//
// `loadWidgetClasses` reaches each entry's module exactly as a mount does: the same reference
// rules (`./module-ref.js`), the same install gate, and the same verified registration
// (`./register.js`), so a module the learner's page would refuse is refused here too, and one
// already registered by a preview on the same page is reused rather than fetched again.
//
// `checkConfigWith` asks one class, and treats an answer it cannot use as a refusal: the host
// asked and got no verdict, and publishing on no verdict is the silent pass LIFECYCLE-031 forbids.
//
// This module imports `./module-ref.js`, `./origins.js` and `./register.js`.

import { resolveModuleReference } from './module-ref.js';
import { createOriginResolver } from './origins.js';
import { resolveElement } from './register.js';

/**
 * @typedef {{pointer: string, message: string}} ConfigProblem
 */

/** A thrown value's message, never throwing itself. */
function describe(error) {
  try {
    const message = error?.message;
    if (typeof message === 'string' && message !== '') return message;
  } catch {
    // fall through to coercion
  }
  try {
    return String(error);
  } catch {
    return 'an error whose description could not be read';
  }
}

/**
 * Ask a widget class about a config.
 *
 * @param {unknown} WidgetClass The module's exported element class.
 * @param {unknown} config
 * @param {{locale?: string}} [options]
 * @returns {ConfigProblem[]} `[]` when the class accepts the config or declares no check; one
 *   problem per thing wrong; one problem at `""` when the call threw or answered in a shape
 *   LIFECYCLE-028 does not allow.
 */
export function checkConfigWith(WidgetClass, config, options = {}) {
  const refusal = (reason) => [
    { pointer: '', message: `The widget could not check these settings (${reason}).` },
  ];
  let method;
  try {
    method = /** @type {any} */ (WidgetClass)?.checkConfig;
  } catch (error) {
    return refusal(describe(error));
  }
  if (typeof method !== 'function') return [];

  // The call, the shape check and the copy all sit in the try: the answer is the widget's
  // object, and a proxy or a throwing getter can throw from any read of it.
  try {
    const answer = method.call(WidgetClass, config, options);
    if (!Array.isArray(answer)) return refusal('its answer was not a list');
    const problems = [];
    for (const problem of answer) {
      const pointer = problem?.pointer;
      const message = problem?.message;
      if (typeof pointer !== 'string' || !(pointer === '' || pointer.startsWith('/'))) {
        return refusal('a problem in its answer had no usable pointer');
      }
      if (typeof message !== 'string' || message.trim() === '') {
        return refusal('a problem in its answer had no message');
      }
      problems.push({ pointer, message });
    }
    return problems;
  } catch (error) {
    return refusal(describe(error));
  }
}

/**
 * Load the element class of every entry in a content document.
 *
 * @param {{
 *   origins: Record<string, string> | Map<string, string>,
 *   manifest?: Record<string, object> | Map<string, object>,
 *   content: {widgets: ReadonlyArray<{widgetId: string, module: object}>},
 *   fetchImpl?: typeof fetch,
 *   subtle?: SubtleCrypto,
 *   resolveModule?: typeof resolveElement,
 *   getClass?: (tagName: string) => unknown,
 * }} options `manifest` turns on the install gate, as it does for `createViewer`.
 *   `resolveModule` and `getClass` are seams for tests.
 * @returns {Promise<Map<string, {ok: true, WidgetClass: unknown} | {ok: false, message: string}>>}
 *   Keyed by widgetId. A failure is per entry and never rejects the whole call.
 */
export async function loadWidgetClasses({
  origins,
  manifest,
  content,
  fetchImpl,
  subtle,
  resolveModule = resolveElement,
  getClass = (tagName) => globalThis.customElements?.get(tagName),
}) {
  const resolver = createOriginResolver(origins);
  const installed =
    manifest === undefined || manifest === null
      ? null
      : manifest instanceof Map
        ? manifest
        : new Map(Object.entries(manifest));

  const entries = Array.isArray(content?.widgets) ? content.widgets : [];
  const loaded = await Promise.all(
    entries.map(async (entry) => {
      const widgetId = String(entry?.widgetId ?? '');
      try {
        const pinnedUrl = resolveModuleReference(entry, resolver);
        const digest = entry?.module?.integrity;
        if (installed !== null && !installed.has(digest)) {
          throw new Error(
            `The module pinned for "${widgetId}" is not in this deployment's install record.`,
          );
        }
        const tagName = await resolveModule(pinnedUrl, digest, { fetchImpl, subtle });
        const WidgetClass = getClass(tagName);
        if (typeof WidgetClass !== 'function') {
          throw new Error(`The module for "${widgetId}" registered no element class.`);
        }
        return [widgetId, { ok: true, WidgetClass }];
      } catch (error) {
        return [widgetId, { ok: false, message: describe(error) }];
      }
    }),
  );
  return new Map(loaded);
}
