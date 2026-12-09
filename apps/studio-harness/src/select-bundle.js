// Which of the configured bundles this page was asked for.
//
// A MODULE RATHER THAN SIX LINES IN `main.js`, for the reason `./bundle.js` gives for
// itself: `main.js` mounts an application as a side effect of being imported, so nothing
// in it can be asserted without a document, and what happens here is worth asserting —
// a name arriving from the page's own query string is data from outside this process,
// and it is used to INDEX an object.
//
// A KEY INTO A CLOSED SET, NEVER AN ADDRESS. Every address this application knows is
// written down at build time in the record the returned name selects. Reading a name out
// of a query string and looking it up is the same shape a content envelope has when it
// names WHICH configured origin it wants and never WHAT origin — the choice is real and
// the vocabulary is the host's.
//
// This module imports nothing.

/**
 * Resolve a bundle name to one of the configured records.
 *
 * OWN PROPERTIES ONLY, AND THAT IS THE WHOLE REASON THIS IS NOT A BARE INDEX.
 * `?bundle=constructor` resolves to a function on any object that does not declare one,
 * and `?bundle=__proto__` to a prototype; either would be handed to the component as
 * though a widget vendor had published it. `Object.hasOwn` is the same guard
 * `@webnubs/studio-editor`'s field resolver applies to a widget-supplied catalog, for the
 * same reason and against the same input.
 *
 * A NAME NOBODY CONFIGURED FALLS BACK RATHER THAN FAILING THE PAGE, and it is reported
 * once through the supplied logger — an operator diagnostic on the terms
 * `packages/viewer` uses for the absence of an adapter. The person who mistyped a query
 * parameter is a developer with a console open, and the toolbar on screen carries the
 * identifier of the bundle that actually loaded, which is what somebody checks first when
 * a demonstration shows the wrong thing. Rendering the studio's could-not-be-built state
 * instead would attribute a typo to a widget's packaging, which is a sentence about the
 * wrong party.
 *
 * @param {string} search The page's own query string.
 * @param {Record<string, object>} bundles The closed set, keyed by name.
 * @param {string} fallbackName Which one opens when nothing selects otherwise.
 * @param {{error: (message: string) => void}} [logger] Where the diagnostic goes.
 * @returns {object} One record of `bundles`.
 */
export function selectBundle(search, bundles, fallbackName, logger = console) {
  const requested = new URLSearchParams(search).get('bundle');
  if (requested === null || requested === fallbackName) return bundles[fallbackName];

  if (!Object.hasOwn(bundles, requested)) {
    logger.error(
      `[studio-harness] no bundle named "${requested}" is configured; opening ` +
        `"${fallbackName}". The configured names are: ${Object.keys(bundles).join(', ')}.`,
    );
    return bundles[fallbackName];
  }

  return bundles[requested];
}
