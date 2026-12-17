// @webnubs/build-config — one build configuration factory for every widget.
//
// Determinism is the reason this file exists. "The manifest pins content hashes,
// not origins" is only true if two builds of one commit produce identical bytes,
// and every prerequisite for that is a setting somebody can forget. Putting them
// in one published factory makes determinism a property of this file rather than
// a property of each author's discipline — including the authors who have never
// read this project's documentation, which is most of them.
//
// A third party is expected to install this and call it. Nothing here imports
// Vite, Rollup, or Rolldown: the factory returns a plain object, so it costs a
// consumer no dependency and cannot drag a second bundler version into their
// graph. It also means this module can be imported by a test that only wants to
// assert what the configuration says.
//
// The companion to this file is `scripts/gate-determinism.mjs` in the WebNubs
// repository, which builds twice and compares a hash per emitted file. Every
// setting below is a claim; that gate is the only thing that makes any of them
// true.

// `process` is imported rather than reached for as a global. This module already
// depends on Node built-ins, so the dependency is not new — but naming it makes
// the file honest about what it needs and keeps it out of the ambient-globals
// question entirely.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

/**
 * Every entry point of the widget substrate.
 *
 * MODULE-001: a widget module must not include the substrate in its own bundle.
 * The exact specifiers are listed so a caller can assert membership; the patterns
 * cover the sub-paths (`lit/decorators.js`, `lit-html/directives/*.js`, and the
 * rest), because listing those exhaustively would go stale on the substrate's
 * next minor and a stale list fails open — it bundles a copy rather than erroring.
 *
 * Bundling the substrate does not break a page. It produces a second reactive
 * element identity, a duplicate registration hazard, and a per-page cost that
 * grows with the widget count, all of which look like a working page. That is
 * why this is enforced at the build rather than left to review.
 */
export const SUBSTRATE_EXTERNAL = Object.freeze([
  'lit',
  'lit-html',
  'lit-element',
  '@lit/reactive-element',
  /^lit\/.+/,
  /^lit-html\/.+/,
  /^lit-element\/.+/,
  /^@lit\/reactive-element\/.+/,
]);

/**
 * The protocol runtime.
 *
 * `@webnubs/runtime` does not exist yet. It is listed anyway, and that is the
 * point: a specifier nobody imports is inert, so naming it now costs nothing and
 * means the runtime landing is not also an edit to every widget's build. A
 * bundler only applies an external rule to specifiers a module actually imports.
 */
export const RUNTIME_EXTERNAL = Object.freeze(['@webnubs/runtime', /^@webnubs\/runtime\/.+/]);

/**
 * The widget substrate this project publishes.
 *
 * `@webnubs/widget-base` is externalised for exactly the reason Lit is, and the
 * reason is worth stating rather than inferring from the company it keeps:
 * MODULE-001's one-copy-per-page property is about module identity, not about
 * bytes. A second copy of this package on a page is a second host-discovery
 * implementation, a second grant builder, and a second set of frozen constants
 * that compare unequal to the first — on a page that looks like it is working.
 * The sub-path pattern covers `@webnubs/widget-base/lit` and every entry point
 * added after it, because an exhaustive list of sub-paths goes stale on the next
 * minor and a stale list fails open: it bundles a copy rather than erroring.
 */
export const WIDGET_BASE_EXTERNAL = Object.freeze([
  '@webnubs/widget-base',
  /^@webnubs\/widget-base\/.+/,
]);

/**
 * The Markdown parser this project publishes.
 *
 * `@webnubs/markdown` is external for a DIFFERENT REASON FROM EVERY OTHER MEMBER OF
 * THIS LIST, AND THE DIFFERENCE IS THE POINT RATHER THAN A FOOTNOTE. Two copies of
 * the substrate are two element identities on a page that looks like it is working:
 * a correctness hazard that happens to cost bytes. Two copies of a parser are not a
 * correctness hazard at all — a tokenizer is a pure function, so identical input
 * gives identical output no matter which copy ran it.
 *
 * What two copies ARE is two things. First, page cost that grows with the widget
 * count: the parser is the largest single contributor to a Markdown-using widget's
 * bytes, it does not deduplicate across widgets, and a page with ten of them pays
 * for it ten times. Second, a second tokenizer configuration that nobody on the page
 * can see. Every copy carries its own disable list, its own extension set and its own
 * version, chosen by whoever built that widget — so a host cannot state what its
 * content will be parsed by, and two widgets can disagree about the same Markdown
 * while both look correct in isolation. One host-supplied copy makes that answerable.
 *
 * The sub-path pattern covers `@webnubs/markdown/tiers`, `@webnubs/markdown/math`,
 * and every entry point added after them, because an exhaustive list of sub-paths
 * goes stale on the next minor and a stale list fails open: it bundles a copy rather
 * than erroring.
 */
export const MARKDOWN_EXTERNAL = Object.freeze(['@webnubs/markdown', /^@webnubs\/markdown\/.+/]);

/**
 * Solid, the second substrate, externalised for Lit's reason: one copy per page, or two
 * reactive graphs. The sub-path pattern covers `solid-js/web`, `/store`, `/html` and whatever
 * follows; the bare name is exact so `solid-js-extras` stays bundled.
 */
export const SOLID_EXTERNAL = Object.freeze(['solid-js', /^solid-js\/.+/]);

/**
 * The full default external list: the substrates, the protocol runtime, the widget
 * base, and the Markdown parser.
 */
export const DEFAULT_EXTERNAL = Object.freeze([
  ...SUBSTRATE_EXTERNAL,
  ...SOLID_EXTERNAL,
  ...RUNTIME_EXTERNAL,
  ...WIDGET_BASE_EXTERNAL,
  ...MARKDOWN_EXTERNAL,
]);

/**
 * ES modules, one format, no exceptions.
 *
 * A second output format is a second set of bytes to keep reproducible, a second
 * way for a page to end up with two substrate copies, and a format nothing in
 * this protocol can load from a pinned immutable URL anyway.
 */
export const OUTPUT_FORMATS = Object.freeze(['es']);

/**
 * The evergreen target, matching the substrate's own floor.
 *
 * No downlevel transformation. A transform is a source of output variation
 * between toolchain versions, and it buys nothing against a browser set that is
 * already defined as current-plus-two-Chromium/Safari and Firefox ESR.
 */
export const BUILD_TARGET = 'es2022';

/**
 * The minifier, named rather than inherited.
 *
 * The value matters less than the fact that it is written down. An inherited
 * default moves with the bundler version, and a moved default moves every
 * published hash with it — which is a change to content nobody edited.
 */
export const MINIFIER = 'oxc';

/**
 * The CSS minifier, named for the same reason as the JS one.
 *
 * Widget styles are inlined from `?inline` imports, so the CSS minifier's output
 * is part of every widget's hashed bytes. Vite 8 resolves the default to
 * Lightning CSS today; written down, a moved default cannot move the hashes.
 */
export const CSS_MINIFIER = 'lightningcss';

/**
 * The CSS syntax target, named rather than inherited from `build.target`.
 *
 * Equal to BUILD_TARGET today, which is what Vite resolves when this is unset.
 * Lightning CSS lowers or keeps syntax by this target, so it is pinned alongside
 * the minifier.
 */
export const CSS_TARGET = 'es2022';

const ABSOLUTE_PATH = /^(?:\/|[A-Za-z]:[\\/]|file:)/;

/**
 * Serialise with keys sorted at every depth.
 *
 * Object key order in JavaScript is insertion order, so a generator that walks a
 * directory or a `Map` can emit the same data in two orders across two runs and
 * produce two different hashes for one artefact. Sorting removes the question.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function stableJson(value) {
  const sortDeep = (node) => {
    if (Array.isArray(node)) return node.map(sortDeep);
    if (node === null || typeof node !== 'object') return node;
    /** @type {Record<string, unknown>} */
    const out = {};
    for (const key of Object.keys(node).sort()) out[key] = sortDeep(node[key]);
    return out;
  };
  return `${JSON.stringify(sortDeep(value), null, 2)}\n`;
}

/**
 * Turn one source-map `sources` entry into a machine-independent path.
 *
 * An absolute build path inside a source map is the single most common cause of
 * a failing determinism gate, and it is invisible: the built module is byte
 * identical on two machines while the map beside it names two different home
 * directories. Both are published, so both are hashed, so the manifest disagrees
 * with itself for reasons nobody can see by reading the code.
 *
 * @param {string} source raw `sources` entry, absolute or relative
 * @param {string} root the build root every path is expressed against
 * @param {string} mapDir directory the map file itself was written to
 * @param {string} prefix stable label placed in front of the relative path
 * @returns {string}
 */
export function normaliseSourcePath(source, root, mapDir, prefix) {
  const withoutScheme = source.startsWith('file://')
    ? decodeURI(source.slice('file://'.length))
    : source;
  const absolute = path.isAbsolute(withoutScheme)
    ? withoutScheme
    : path.resolve(mapDir, withoutScheme);
  const relative = path.relative(root, absolute).split(path.sep).join('/');
  return `${prefix}/${relative}`;
}

/**
 * Rewrite the `sources` of every emitted source map, then assert the rewrite
 * worked.
 *
 * The work happens in `writeBundle`, against the files on disk, because that is
 * the only place the bytes being checked are the bytes that ship. An in-memory
 * mutation depends on the bundler honouring it, and a bundler that quietly does
 * not would leave this plugin reporting success over an unmodified file.
 *
 * The file list comes from the bundle's own keys, sorted — never from reading
 * the output directory. See the note on `createWidgetBuildConfig` about why any
 * directory read in a build plugin has to be sorted.
 *
 * The keys are collected into a set before anything is rewritten. One map file
 * is reachable under two keys — as `chunk.js.map` beside the chunk, and as an
 * asset in its own right — and rewriting it twice re-resolves an already
 * relative path against the output directory a second time, which silently
 * produces a plausible-looking wrong answer rather than an error.
 *
 * @param {{root: string, prefix: string}} options
 */
function normaliseSourcemapPaths({ root, prefix }) {
  return {
    name: 'webnubs:normalise-sourcemap-paths',
    enforce: 'post',

    /**
     * @param {{dir?: string, file?: string}} outputOptions
     * @param {Record<string, unknown>} bundle
     */
    writeBundle(outputOptions, bundle) {
      const outDir = outputOptions.dir
        ? path.resolve(outputOptions.dir)
        : path.dirname(path.resolve(outputOptions.file ?? '.'));

      /** @type {Set<string>} */
      const targets = new Set();
      for (const fileName of Object.keys(bundle).sort()) {
        const candidate = fileName.endsWith('.map')
          ? path.join(outDir, fileName)
          : path.join(outDir, `${fileName}.map`);
        if (existsSync(candidate)) targets.add(candidate);
      }

      for (const target of [...targets].sort()) {
        const map = JSON.parse(readFileSync(target, 'utf8'));
        if (!Array.isArray(map.sources)) continue;

        const mapDir = path.dirname(target);
        map.sources = map.sources.map((source) =>
          typeof source === 'string' ? normaliseSourcePath(source, root, mapDir, prefix) : source,
        );
        // `sourceRoot` is prepended to every entry by a consumer, so leaving a
        // machine path there would undo the rewrite one line further down.
        delete map.sourceRoot;

        const leaked = map.sources.filter(
          (source) => typeof source === 'string' && ABSOLUTE_PATH.test(source),
        );
        if (leaked.length > 0) {
          throw new Error(
            `webnubs:normalise-sourcemap-paths: an absolute build path survived in ${path.basename(target)}:\n` +
              leaked.map((source) => `  ${source}`).join('\n') +
              '\nThis makes the build machine-dependent and will fail the determinism gate.',
          );
        }

        writeFileSync(target, `${JSON.stringify(map)}\n`);
      }
    },
  };
}

/**
 * Emit the custom elements manifest as a build output so it is hashed alongside
 * the module rather than published beside it unverified.
 *
 * This plugin emits; it does not analyse. Generating a manifest means parsing
 * TypeScript, which means a large dependency tree with its own directory reads —
 * that belongs in widget tooling a widget author opts into, not in a build
 * configuration every consumer of this repository inherits. A widget that runs
 * an analyser before its build gets the result hashed for free, because the
 * default source is `custom-elements.json` next to the entry.
 *
 * @param {{root: string, source: string | object | false}} options
 */
/**
 * The CSS syntax each theming-token type is published as. The same table as
 * `@webnubs/content-validate/tokens`' `SYNTAX_OF` (a test holds them equal); kept here so a
 * build configuration every widget inherits takes no dependency for four strings.
 */
export const TOKEN_SYNTAX = Object.freeze({
  color: '<color>',
  length: '<length>',
  time: '<time>',
  number: '<number>',
  'font-family': '<family-name>#',
});

/**
 * A copy of a custom-elements manifest whose custom-element declarations list the widget's
 * theming tokens as `cssProperties` (name, description, default, syntax), sorted by name.
 *
 * @param {any} manifest
 * @param {Record<string, {type: string, description?: string, default?: string}> | undefined} tokens
 *   The widget's parsed `tokens.json`.
 * @returns {any}
 */
export function withTokens(manifest, tokens) {
  if (tokens === undefined || tokens === null) return manifest;
  const cssProperties = Object.entries(tokens)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([name, entry]) => ({
      name,
      description: entry.description,
      default: entry.default,
      syntax: TOKEN_SYNTAX[/** @type {keyof typeof TOKEN_SYNTAX} */ (entry.type)],
      // The colour this one is drawn on, so an authoring tool fed from the manifest can warn
      // about contrast. Not a standard cssProperties member; tools that don't know it skip it.
      ...(typeof entry.on === 'string' ? { on: entry.on } : {}),
    }));
  const copy = structuredClone(manifest);
  for (const module of copy.modules ?? []) {
    for (const declaration of module.declarations ?? []) {
      if (declaration.customElement === true) declaration.cssProperties = cssProperties;
    }
  }
  return copy;
}

function emitCustomElementsManifest({ root, source }) {
  return {
    name: 'webnubs:emit-custom-elements-manifest',

    generateBundle() {
      if (source === false) return;

      let manifest;
      if (typeof source === 'string') {
        const resolved = path.resolve(root, source);
        if (!existsSync(resolved)) return;
        manifest = JSON.parse(readFileSync(resolved, 'utf8'));
      } else {
        manifest = source;
      }

      // The widget's theming tokens, when it declares any, become the manifest's
      // `cssProperties`: how a host learns what it and an author may theme.
      const tokensFile = path.resolve(root, 'tokens.json');
      // Watched, so a watch build (the workbench's) rebuilds the manifest when it changes.
      if (typeof this.addWatchFile === 'function') this.addWatchFile(tokensFile);
      if (existsSync(tokensFile)) {
        manifest = withTokens(manifest, JSON.parse(readFileSync(tokensFile, 'utf8')));
      }

      // Sorted keys, not the analyser's emission order: see `stableJson`.
      this.emitFile({
        type: 'asset',
        fileName: 'custom-elements.json',
        source: stableJson(manifest),
      });
    },
  };
}

/**
 * Read the reproducible-build source date, if the environment set one.
 *
 * Nothing in the default configuration embeds a date — that is what the banner
 * and footer prohibition is for — but a plugin a widget author adds might, and
 * this is the value it should use. The specification says the variable holds
 * seconds since the epoch as a decimal integer; anything else is ignored rather
 * than guessed at, because a guessed date is a date that differs between runs.
 *
 * @returns {number | undefined}
 */
export function sourceDateEpoch() {
  const raw = process.env.SOURCE_DATE_EPOCH;
  if (raw === undefined || !/^\d+$/.test(raw)) return undefined;
  return Number.parseInt(raw, 10);
}

/**
 * Build the library-mode configuration for one widget.
 *
 * Deliberately absent, and asserted absent by the determinism plan: `banner` and
 * `footer`. A build stamp or a `git describe` string is the first thing to break
 * reproducibility and the last thing anyone suspects, because it looks like
 * provenance rather than like a bug. Passing either through `overrides` throws.
 *
 * Also worth stating even though it applies to no code that exists yet: **a
 * custom plugin that reads a directory must sort the result before using it.**
 * Filesystem read order is not specified and differs between filesystems, so an
 * unsorted read produces a different emission order on a different machine and
 * the gate fails with no visible cause. The two plugins built in here iterate
 * `Object.keys(bundle).sort()` and never call `readdir` at all; the first plugin
 * that does will have to make its own arrangements.
 *
 * @param {object} options
 * @param {string} options.entry Entry module, resolved against `root`.
 * @param {string} options.name Short name for the output file and source-map prefix.
 * @param {string} [options.outDir] Output directory, default `dist`.
 * @param {string} [options.root] Build root, default `process.cwd()`.
 * @param {string} [options.sourcemapPrefix] Source-map path prefix, default `name`.
 * @param {string | object | false} [options.customElements] Manifest to emit,
 *   a path relative to `root`, an object, or `false` to emit none. Default
 *   `custom-elements.json`.
 * @param {Array<string | RegExp>} [options.external] Extra external specifiers,
 *   appended to the substrate and runtime defaults rather than replacing them.
 * @param {boolean} [options.selfContained] Bundle everything, externalising
 *   nothing but what `external` names. Default `false`. See the note below.
 * @param {unknown[]} [options.plugins] Extra plugins, appended after the built-in ones.
 * @param {object} [options.overrides] Merged into `build`. Cannot carry a banner or footer.
 * @returns {object} A complete Vite library-mode configuration.
 */
export function createWidgetBuildConfig(options) {
  const {
    entry,
    name,
    outDir = 'dist',
    root = process.cwd(),
    sourcemapPrefix,
    customElements = 'custom-elements.json',
    external = [],
    selfContained = false,
    plugins = [],
    overrides = {},
  } = options ?? {};

  if (typeof entry !== 'string' || entry.length === 0) {
    throw new TypeError('createWidgetBuildConfig: `entry` is required and must be a module path.');
  }
  if (typeof name !== 'string' || name.length === 0) {
    throw new TypeError('createWidgetBuildConfig: `name` is required and must be a string.');
  }

  assertNoBannerOrFooter(overrides);

  const resolvedRoot = path.resolve(root);
  const prefix = sourcemapPrefix ?? name;

  return {
    root: resolvedRoot,

    plugins: [
      normaliseSourcemapPaths({ root: resolvedRoot, prefix }),
      emitCustomElementsManifest({ root: resolvedRoot, source: customElements }),
      ...plugins,
    ],

    build: {
      target: BUILD_TARGET,
      outDir,
      emptyOutDir: true,
      minify: MINIFIER,
      cssMinify: CSS_MINIFIER,
      cssTarget: CSS_TARGET,

      // Emitted and published alongside the module. A pinned immutable URL
      // nobody can debug is a support burden, and the map is hashed into the
      // same manifest as the module so it cannot be swapped independently.
      sourcemap: true,

      lib: {
        entry,
        formats: [...OUTPUT_FORMATS],
        fileName: () => `${toFileStem(name)}.js`,
      },

      rollupOptions: {
        // The bundler's own working directory, pinned to the build root.
        //
        // This is not housekeeping. The bundler writes each module's path into
        // the output as a `//#region` marker, and computes that path relative to
        // its working directory — so the same commit built from a different
        // directory produces a different module. It is invisible in review, it
        // survives minification, and it makes two builds of one tag differ for a
        // reason that has nothing to do with the source. Measured, not assumed:
        // building this repository's fixture from two directory depths produced
        // two different modules until this line existed.
        cwd: resolvedRoot,

        // A named boolean, and deliberately not an `external: []` override.
        //
        // An empty array in a caller reads like an oversight and would be
        // "fixed" by the next reader, who would be restoring the defaults a
        // deployment story depends on being absent. `selfContained: true` states
        // the intent in a word nobody has to reconstruct.
        //
        // It exists for exactly one caller shape: the registration sidecar of
        // STANDALONE-008 under D-13. That artefact bundles what it needs so
        // dropping it on a bare page works with no import map and no build step,
        // which is what keeps STANDALONE-001's "no configuration" promise
        // literally true rather than nearly true.
        //
        // The tension is real and is written down here rather than left to be
        // rediscovered: a self-contained sidecar contains a copy of the
        // substrate, which MODULE-001 forbids in a *widget module*. The sidecar
        // is not the widget module — STANDALONE-010 already requires content to
        // reference the main module and never the sidecar — so a hosted page
        // never loads both and the one-copy property is not at risk.
        external: selfContained ? [...external] : [...DEFAULT_EXTERNAL, ...external],
        output: {
          // FULL minification, asked of the bundler directly. `minify: MINIFIER` above is not
          // enough on its own: for a library ES build Vite 8 hands Rolldown
          // `{compress: true, mangle: true, codegen: false}`, which shortens names but keeps every
          // comment and every indent, and gzip only partly absorbs them. `true` turns the codegen
          // step on too. The source map published beside the module keeps it debuggable.
          minify: true,
          // Licence comments of bundled libraries (`@license`, `/*!`) travel with the code.
          comments: { legal: true, annotation: false, jsdoc: false },
          // Named so two builds cannot disagree about where anything went.
          entryFileNames: `${toFileStem(name)}.js`,
          chunkFileNames: '[name].js',
          assetFileNames: '[name][extname]',
        },
      },

      ...overrides,
    },
  };
}

/**
 * `@scope/thing` is a legal name and an illegal filename. Reduce it to something
 * that survives a filesystem without inventing a second naming scheme.
 *
 * @param {string} name
 * @returns {string}
 */
function toFileStem(name) {
  return name.replace(/^@/, '').replace(/[^A-Za-z0-9._-]+/g, '-');
}

/**
 * Refuse a banner or a footer wherever it is hidden.
 *
 * A prohibition that is only documented is a prohibition that gets violated by
 * someone who did not read the document, and the resulting failure surfaces as
 * "the determinism gate is flaky" rather than as "somebody added a build stamp".
 *
 * @param {Record<string, any>} overrides
 */
function assertNoBannerOrFooter(overrides) {
  const offenders = [];
  if ('banner' in overrides) offenders.push('build.banner');
  if ('footer' in overrides) offenders.push('build.footer');

  const output = overrides.rollupOptions?.output;
  for (const candidate of Array.isArray(output) ? output : output ? [output] : []) {
    if (candidate && 'banner' in candidate) offenders.push('build.rollupOptions.output.banner');
    if (candidate && 'footer' in candidate) offenders.push('build.rollupOptions.output.footer');
  }

  if (offenders.length > 0) {
    throw new Error(
      `createWidgetBuildConfig: ${offenders.join(', ')} is not allowed.\n` +
        'A banner or footer is where a build timestamp or a `git describe` string ends up, ' +
        'and either one makes two builds of one commit differ. If you need provenance, ' +
        'put it in the manifest that already records the content hash.',
    );
  }
}
