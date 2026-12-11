// The runtime modules a demonstration page in this repository supplies to every widget it
// loads. Moved here from `apps/viewer-harness/src/config.js` so the viewer harness and the
// gallery install from one table; each app's `test/` asserts its own page's import map agrees
// with it, which is the drift check the comment below describes.

/**
 * The runtime modules this host supplies to every widget it loads, and the file each
 * specifier resolves to under `vendor/`.
 *
 * ── THE HOST SUPPLIES THESE. THE WIDGET MODULE DOES NOT CARRY THEM ──
 *
 * The widget substrate is ONE MEMBER of this set and the Markdown parser is another, so the
 * table is named after the arrangement rather than after either member. `MODULE-022` and
 * `MODULE-023` are that arrangement: a widget declares the specifiers it expects a host to
 * supply and carries none of them, and the host decides what each one resolves to.
 *
 * `MODULE-001` makes one copy per page the property rather than one copy per widget, and an
 * import map is the mechanism. This table is therefore duplicated across THREE places on
 * purpose — here; in `install.js`'s `buildHostProvidedModules`, which builds one file per row into
 * `public/vendor/`; and in `index.html`, which maps one specifier per row onto it. No two of
 * them can be derived from the third — one runs in Node before the build and one is static
 * markup a browser parses before any script runs — so each page's own tests asserts all
 * three agree instead. How many rows there are is deliberately not written down in this
 * comment: a stale count is how the next reader learns the wrong thing from the right file.
 *
 * THE MATHS ENTRY POINT IS NOT HERE, AND ITS ABSENCE IS A DECISION. A host that wants maths
 * opts in; supplying it by default puts hundreds of kilobytes on every page that renders any
 * Markdown at all. each page's own tests asserts the absence, so it stays a decision rather
 * than becoming an omission somebody helpfully corrects.
 *
 * A ROW WHOSE FILE IS MISSING FAILS AS A BARE SPECIFIER THAT RESOLVES NOWHERE, inside a
 * blob-imported module, which is the least legible failure available on this page. That is
 * why the drift check exists at all.
 *
 * ── A ROW MAY CARRY `substrate` ──
 *
 * The row of a widget substrate (`lit`, `solid-js`) carries what `MODULE-003` and `MODULE-004`
 * ask of a host for it: the published version `range`, and the `lowest` and `highest` versions
 * the conformance suite ran against. It sits on the row, in the table the import map is built
 * from, so there is one place to change it. A substrate is published as the one version this
 * host supplies until the suite has run at both ends of a wider range, so all three are that
 * version today. `substrateClaims` reads them, and the package's test checks them against the
 * workspace catalog.
 *
 * @typedef {{range: string, lowest: string, highest: string}} SubstrateVersions
 * @type {ReadonlyArray<{specifier: string, file: string, resolvedFrom: 'self' | 'lit' | 'browser', substrate?: SubstrateVersions}>}
 */
export const HOST_PROVIDED_MODULES = Object.freeze([
  Object.freeze({
    specifier: 'lit',
    file: 'lit.js',
    resolvedFrom: 'self',
    substrate: Object.freeze({ range: '3.3.3', lowest: '3.3.3', highest: '3.3.3' }),
  }),
  Object.freeze({ specifier: 'lit-html', file: 'lit-html.js', resolvedFrom: 'lit' }),
  Object.freeze({ specifier: 'lit-element', file: 'lit-element.js', resolvedFrom: 'lit' }),
  Object.freeze({
    specifier: '@lit/reactive-element',
    file: 'lit-reactive-element.js',
    resolvedFrom: 'lit',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base',
    file: 'widget-base.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/lit',
    file: 'widget-base-lit.js',
    resolvedFrom: 'self',
  }),
  // The Lit-free per-nub plumbing: state calls under a deadline, the single-answer keyboard,
  // catalog text. Every subpath widget-base exports has a row, and each page's own tests
  // reads the package's export list to hold it there.
  Object.freeze({
    specifier: '@webnubs/widget-base/state',
    file: 'widget-base-state.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/text',
    file: 'widget-base-text.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/keys-single',
    file: 'widget-base-keys-single.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/slots',
    file: 'widget-base-slots.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/attempts',
    file: 'widget-base-attempts.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/drag',
    file: 'widget-base-drag.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/core',
    file: 'widget-base-core.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/solid',
    file: 'widget-base-solid.js',
    resolvedFrom: 'self',
  }),
  // The second substrate. `browser` resolves through the package's browser export conditions:
  // Node's own resolution picks solid-js's server renderer, which no page loads.
  Object.freeze({
    specifier: 'solid-js',
    file: 'solid.js',
    resolvedFrom: 'browser',
    substrate: Object.freeze({ range: '1.9.20', lowest: '1.9.20', highest: '1.9.20' }),
  }),
  Object.freeze({ specifier: 'solid-js/web', file: 'solid-web.js', resolvedFrom: 'browser' }),
  Object.freeze({ specifier: 'solid-js/store', file: 'solid-store.js', resolvedFrom: 'browser' }),
  Object.freeze({ specifier: 'solid-js/html', file: 'solid-html.js', resolvedFrom: 'browser' }),
  // ── THE MARKDOWN PARSER, SUPPLIED THE WAY THE SUBSTRATE IS ──
  //
  // A widget that renders a rich-text field imports `@webnubs/markdown` as a bare specifier
  // and never bundles it, for the reason it never bundles `lit`: the tokenizer configuration
  // that disables raw markup is worth exactly one copy per page, and a widget carrying its
  // own copy is a widget whose parser nobody audited. The tier table is a SECOND specifier
  // rather than a re-export, so a widget that only needs to know which tier a field is does
  // not pull the tokenizer in behind it.
  Object.freeze({ specifier: '@webnubs/markdown', file: 'markdown.js', resolvedFrom: 'self' }),
  Object.freeze({
    specifier: '@webnubs/markdown/tiers',
    file: 'markdown-tiers.js',
    resolvedFrom: 'self',
  }),
]);

/**
 * Where `buildHostProvidedModules` puts the modules above, relative to the published document.
 */
export const VENDOR_DIR = 'vendor';

/**
 * The conformance claim's substrate entries: one per row of `modules` that carries `substrate`,
 * in table order.
 *
 * @param {typeof HOST_PROVIDED_MODULES} [modules]
 * @returns {Array<{specifier: string} & SubstrateVersions>}
 */
export function substrateClaims(modules = HOST_PROVIDED_MODULES) {
  return modules.flatMap((row) =>
    row.substrate === undefined ? [] : [{ specifier: row.specifier, ...row.substrate }],
  );
}
