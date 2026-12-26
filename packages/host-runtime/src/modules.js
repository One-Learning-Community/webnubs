// The host-provided runtime modules: the modules a page supplies once to every widget it loads,
// and the file each is built to in `dist/`. This table is the only copy. `vite.config.js` builds
// one file per row in one pass, and `build/write-manifest.js` writes `dist/runtime.json` from the
// built files, which is what a host in any language reads to write its import map.

/**
 * ── THE HOST SUPPLIES THESE. THE WIDGET MODULE DOES NOT CARRY THEM ──
 *
 * The widget substrate is ONE MEMBER of this set and the Markdown parser is another, so the
 * table is named after the arrangement rather than after either member. `MODULE-022` and
 * `MODULE-023` are that arrangement: a widget declares the specifiers it expects a host to
 * supply and carries none of them, and the host decides what each one resolves to.
 *
 * `MODULE-001` makes one copy per page the property rather than one copy per widget, and an
 * import map is the mechanism. That is why every row is built in ONE pass: code two rows share
 * becomes one shared chunk, so the page has one `ReactiveElement`.
 *
 * THE MATHS ENTRY POINT IS NOT IN THIS TABLE, AND ITS ABSENCE IS A DECISION. It is built (see
 * `OPTIONAL_MODULES`) but a host that wants maths opts in; supplying it by default puts hundreds
 * of kilobytes on every page that renders any Markdown at all.
 *
 * ── A ROW MAY CARRY `substrate` ──
 *
 * The row of a widget substrate (`lit`, `solid-js`) carries what `MODULE-003` and `MODULE-004`
 * ask of a host for it: the published version `range`, and the `lowest` and `highest` versions
 * the conformance suite ran against. A substrate is published as the one version this package
 * supplies until the suite has run at both ends of a wider range, so all three are that version
 * today. `test/manifest.test.js` checks them against the workspace catalog.
 *
 * @typedef {{range: string, lowest: string, highest: string}} SubstrateVersions
 * @typedef {{specifier: string, file: string, resolvedFrom: 'self' | 'lit' | 'browser', substrate?: SubstrateVersions}} RuntimeRow
 * @type {ReadonlyArray<RuntimeRow>}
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
    specifier: '@webnubs/widget-base/keys-multiple',
    file: 'widget-base-keys-multiple.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/keys-reorder',
    file: 'widget-base-keys-reorder.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/media',
    file: 'widget-base-media.js',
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
    specifier: '@webnubs/widget-base/icons',
    file: 'widget-base-icons.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/ui',
    file: 'widget-base-ui.js',
    resolvedFrom: 'self',
  }),
  Object.freeze({
    specifier: '@webnubs/widget-base/solid',
    file: 'widget-base-solid.js',
    resolvedFrom: 'self',
  }),
  // The bridge a Rozie nub runs on, built on `./solid`: a nub's compiled `.rozie` view imports it.
  Object.freeze({
    specifier: '@webnubs/widget-base/rozie',
    file: 'widget-base-rozie.js',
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
 * Modules built beside the table but mapped only when a host asks for them, by name.
 *
 * @type {Readonly<Record<'math', ReadonlyArray<RuntimeRow>>>}
 */
export const OPTIONAL_MODULES = Object.freeze({
  math: Object.freeze([
    Object.freeze({
      specifier: '@webnubs/markdown/math',
      file: 'markdown-math.js',
      resolvedFrom: 'self',
    }),
  ]),
});
