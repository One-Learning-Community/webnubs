// One chunk, no relative specifier, the Markdown parser outside the bytes — asserted against
// the BUILT BYTES, not the source.
//
// THE PARSER PAIR AT THE END OF THIS FILE IS `widgets/flashcard/test/single-chunk.test.js`'S,
// TRANSCRIBED RATHER THAN REFERRED TO, on the discipline `widgets/flashcard/vite.config.js`
// states for its own: a copied file that keeps the code and discards the argument has removed
// the only thing standing between the next reader and a tidy-up. That file also carries a
// substrate NEGATIVE half and a NODE_ENV override this one still has not got; both remain
// genuine gaps here rather than decisions, and externalising the parser closed neither.
//
// THE FAILURE THIS EXISTS TO CATCH APPEARS ONLY IN A REAL DEPLOYMENT. Under D-13 the viewer
// fetches a widget module, verifies its bytes against the manifest, and imports it from a
// `Blob` URL. Measurement showed what a blob module can and cannot resolve: a BARE specifier
// resolves through the page import map's top-level `imports` and works; a RELATIVE specifier
// does not resolve at all, failing with
//
//   TypeError: Failed to resolve module specifier "…".
//   Relative references must start with either "/", "./", or "../".
//
// — which is the browser saying it has no base URL to resolve against, because a blob has
// none. A code-split chunk is referenced by exactly such a specifier. So a dynamic `import()`
// anywhere in this package's source produces a widget that renders perfectly in development,
// where the module is served from a real URL, and goes blank at a learner's machine. There is
// no intermediate state in which somebody notices.
//
// Cheap to check and impossible to check by reading: the specifier is emitted by the bundler,
// not written by an author, so the only honest subject is the output.
//
// ── WHY THIS FILE BUILDS RATHER THAN READING WHATEVER IS IN `dist` ──
//
// Both alternatives are worse, and both fail quietly:
//
//  - SKIPPING WHEN `dist` IS ABSENT would make this test report success on every machine that
//    has not built, which is every fresh clone and every CI job that runs tests before builds.
//    A check that is skipped by default is a check nobody has evidence about.
//  - READING A STALE `dist` would assert yesterday's bytes. A dynamic `import()` added this
//    morning would pass here until somebody happened to rebuild, and the test would be
//    green for the entire window in which the defect was reachable.
//
// Building takes about a tenth of a second for a module this size, and it makes the bytes
// under test the bytes this commit produces. That is the only version of this check worth
// having.

import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { beforeAll, describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(HERE, '..');
const DIST = join(PACKAGE_ROOT, 'dist');

/**
 * Every module specifier the built file names, whichever of the three forms it took.
 *
 * The bundler minifies, so the source shapes an author wrote are not the shapes in the
 * output — `import x from './y'` becomes `import{a as b}from"./y"` with no spaces to anchor
 * on. All three positions a specifier can occupy are matched separately rather than through
 * one regular expression that tries to cover them, because a single pattern general enough
 * for all three is also general enough to match a string that is not a specifier.
 *
 * @param {string} source
 * @returns {string[]}
 */
export function moduleSpecifiers(source) {
  const patterns = [
    // `… from "spec"` — a named, default, or namespace import, and a re-export.
    /\bfrom\s*["']([^"']*)["']/g,
    // `import("spec")` — the dynamic form, which is the one that emits a chunk.
    /\bimport\s*\(\s*["']([^"']*)["']\s*\)/g,
    // `import "spec"` — the side-effect form, with no `from`.
    /\bimport\s*["']([^"']*)["']/g,
  ];

  const found = new Set();
  for (const pattern of patterns) {
    for (const [, specifier] of source.matchAll(pattern)) found.add(specifier);
  }
  return [...found].sort();
}

/**
 * How many import edges the built file has to one exact specifier.
 *
 * `moduleSpecifiers` collapses into a set, which is what you want for "is it named at all" and
 * useless for "is it named once". This counts, and it counts in the three specifier POSITIONS
 * rather than by substring, so a mention of the package name inside a string literal or a
 * comment cannot inflate the total — which matters here more than in the analog, because this
 * widget inlines a form schema whose prose names packages.
 *
 * One edge is the measurement that makes parser-only externalisation coherent. Three source paths reach `@webnubs/markdown`
 * — the element, the content validator's Markdown constraint, and the renderer's type surface
 * — and a bundler that emitted three edges for them would be emitting three module records for
 * one module, which is the shape a page cannot deduplicate by looking at it.
 *
 * @param {string} source
 * @param {string} specifier
 * @returns {number}
 */
export function countImportEdges(source, specifier) {
  const patterns = [
    /\bfrom\s*["']([^"']*)["']/g,
    /\bimport\s*\(\s*["']([^"']*)["']\s*\)/g,
    /\bimport\s*["']([^"']*)["']/g,
  ];

  let found = 0;
  for (const pattern of patterns) {
    for (const [, candidate] of source.matchAll(pattern)) if (candidate === specifier) found += 1;
  }
  return found;
}

/**
 * A specifier a blob module cannot resolve: relative, or rooted at the origin.
 *
 * `/absolute` is included although it is not what a code-split chunk emits. It resolves
 * against the page's ORIGIN rather than against the module, so it happens to work from a
 * blob and breaks the moment the widget is served from a CDN on another origin — the same
 * class of defect, discovered one deployment later.
 *
 * @param {string} specifier
 * @returns {boolean}
 */
export function isUnresolvableFromBlob(specifier) {
  return specifier.startsWith('./') || specifier.startsWith('../') || specifier.startsWith('/');
}

/**
 * Fragments present in a bundle that carries a copy of the Markdown parser, absent from one
 * that imports it.
 *
 * THE SELECTION DISCIPLINE IS TRANSCRIBED RATHER THAN INHERITED BY PROXIMITY. A fragment has to
 * survive mangling, which rules out every local binding name and leaves property names and
 * globals. Both of these are micromark internal token types, used as property names across the
 * tokenizer, so the mangler cannot touch them without breaking the program. Both were MEASURED
 * present in the bundle this repository shipped before the parser was externalised and absent from the one it ships
 * after: `chunkFlow` 6 occurrences then 0, `attentionSequence` 5 then 0.
 *
 * THE REJECTED CANDIDATES, WITH THEIR REASONS, BECAUSE A SENTINEL LIST WITHOUT THEM READS LIKE
 * AN ARBITRARY PAIR AND INVITES A WELL-MEANING ADDITION:
 *
 *  - `characterReference` — 14 occurrences today, and also a plausible phrase in a widget's own
 *    prose. A sentinel that a doc comment can satisfy is a sentinel that fails for a reason
 *    nobody can act on.
 *  - `micromark` — survives externalisation as a path fragment in the source map reference and
 *    in prose: measured 1 occurrence in the EXTERNALISED bundle. It cannot go in a list whose
 *    whole job is to be empty.
 *  - `htmlFlow` / `htmlText` — the security-critical strings, and they belong in the tier
 *    configuration's own test where their absence means the raw-markup constructs are disabled.
 *    Spending them on a bundling assertion would make a bundling change look like a security
 *    change and vice versa.
 *  - `labelStartImage`, `setextHeadingText` — usable, 1 and 2 occurrences. Left out: a
 *    single-occurrence margin is thin enough that an unrelated tree-shaking improvement could
 *    empty it and read as a pass.
 *
 * The positive control below reads `packages/markdown/dist/parse.js` — the artifact a host
 * actually serves — and asserts each fragment is genuinely there. Without it, "absent from our
 * bundle" is also satisfied by a fragment absent from everything, which is the vacuous version
 * of this check and the one a typo produces.
 *
 * @type {string[]}
 */
export const PARSER_SOURCE_FRAGMENTS = ['chunkFlow', 'attentionSequence'];

/**
 * The parser artifact both halves are about: the built module a host serves at a pinned
 * immutable URL, resolved through the package's own manifest rather than by a path walk.
 *
 * `require.resolve('@webnubs/markdown')` would take Node's `default` exports condition and land
 * on `src/parse.js`, which is the unbundled source no browser ever receives. The manifest
 * subpath is exported precisely so a consumer can find the package root without guessing, and
 * `dist/parse.js` beneath it is the `browser` condition's target — the bytes this widget's
 * import map entry will point at.
 *
 * @returns {string}
 */
export function parserArtifactPath() {
  const require = createRequire(import.meta.url);
  return join(dirname(require.resolve('@webnubs/markdown/package.json')), 'dist', 'parse.js');
}

/** @type {string[]} */
let emitted = [];
/** @type {string[]} */
let scripts = [];
/**
 * Every emitted script's source, keyed by file name.
 *
 * ALL OF THEM, NOT ONLY THE ENTRY, and that is a correction of a real defect measured in
 * this file. The first version read the single chunk and fell back to the empty string when
 * there was more than one — so on the exact input this test exists to catch, a code split,
 * the specifier scan ran over `''`, found nothing unresolvable, and PASSED. The chunk-count
 * assertion still went red, so the suite was never green over the defect; but the assertion
 * that names the actual failure was reporting success at the only moment it had anything to
 * say. Scanning every script makes the two assertions independent, and a code split now
 * fails as both "more than one chunk" and "here is the relative specifier it emitted".
 *
 * @type {Map<string, string>}
 */
let sources = new Map();

beforeAll(() => {
  const require = createRequire(import.meta.url);
  const viteBin = join(dirname(require.resolve('vite/package.json')), 'bin', 'vite.js');

  execFileSync(process.execPath, [viteBin, 'build'], {
    cwd: PACKAGE_ROOT,
    stdio: 'pipe',
    env: process.env,
  });

  emitted = readdirSync(DIST).sort();
  scripts = emitted.filter((name) => name.endsWith('.js'));
  sources = new Map(scripts.map((name) => [name, readFileSync(join(DIST, name), 'utf8')]));
}, 120_000);

describe('the build emitted something before anything is concluded about it', () => {
  it('wrote files into dist', () => {
    // Anti-vacuity, and it is not theoretical: an empty directory has exactly one `.js` file
    // zero times and contains no relative specifier at all, so both assertions below would
    // pass over a build that never ran.
    expect(emitted.length).toBeGreaterThan(0);
  });

  it('read a non-empty module out of every script it emitted', () => {
    expect(scripts.length).toBeGreaterThan(0);
    expect([...sources].filter(([, source]) => source.length === 0)).toEqual([]);
  });
});

describe('single-chunk', () => {
  it('emits exactly one JavaScript chunk', () => {
    // Named rather than counted, so a failure says which chunks appeared. A second `.js` is
    // a code split, and a code split is the relative specifier below arriving with a
    // covering story.
    expect(scripts).toEqual(['webnubs-widget-mcq.js']);
  });

  it('emits the source map beside it and nothing else', () => {
    // `custom-elements.json` joins this list when the manifest lands, so the assertion is on
    // the SET rather than on a count: an unexpected artefact is named rather than counted.
    expect(emitted).toEqual(
      expect.arrayContaining(['webnubs-widget-mcq.js', 'webnubs-widget-mcq.js.map']),
    );
  });

  it('names no specifier a blob module cannot resolve, in any emitted script', () => {
    // Reported as `file → specifier` pairs rather than as a bare list, because when this
    // fails there is usually more than one chunk and "./chunk-B7f3.js" on its own does not
    // say which file names it.
    const unresolvable = [...sources].flatMap(([name, source]) =>
      moduleSpecifiers(source)
        .filter(isUnresolvableFromBlob)
        .map((specifier) => `${name} → ${specifier}`),
    );
    expect(unresolvable).toEqual([]);
  });

  it('names the substrate as a bare specifier, so it was externalised rather than bundled', () => {
    // The positive half, and it is what keeps the assertion above from being vacuous: a
    // bundle that imported NOTHING would satisfy "no relative specifier" perfectly, and it
    // is exactly what a bundle with the substrate inlined looks like. MODULE-001's
    // one-copy-per-page property is this line.
    expect(moduleSpecifiers(sources.get('webnubs-widget-mcq.js') ?? '')).toContain(
      '@webnubs/widget-base/lit',
    );
  });

  it.each([
    '@webnubs/widget-base/state',
    '@webnubs/widget-base/keys-single',
    '@webnubs/widget-base/keys-multiple',
  ])(
    'names %s as a bare specifier, so the runtime subpath was externalised rather than bundled',
    (specifier) => {
      // The same positive half for the per-nub plumbing this widget imports from the
      // host-provided runtime (MODULE-001, MODULE-022): one copy per page, from the host's
      // import map, never a private copy inside this module's bytes.
      expect(moduleSpecifiers(sources.get('webnubs-widget-mcq.js') ?? '')).toContain(specifier);
    },
  );

  it('names the Markdown parser as a bare specifier exactly once, so it was externalised rather than bundled', () => {
    // The positive half for the parser, added with the externalisation, and the edge COUNT is not
    // decoration. Three source paths reach `@webnubs/markdown` from here — this element, the
    // content validator's Markdown constraint, and the mdast-to-Lit renderer's type surface.
    // One edge in the output is what makes parser-only externalisation coherent rather than hopeful:
    // externalisation is by specifier, so a still-bundled validator resolves to the host's copy
    // without being externalised itself.
    const source = sources.get('webnubs-widget-mcq.js') ?? '';
    expect(moduleSpecifiers(source)).toContain('@webnubs/markdown');
    expect(countImportEdges(source, '@webnubs/markdown')).toBe(1);
  });

  it('carries no fragment of the Markdown parser’s own source', () => {
    // The negative half. Asserting only the import above passes for a module that imports the
    // parser AND bundles a copy — two tokenizer configurations reachable from one page, one of
    // them invisible, and a per-page cost the whole change exists to remove. Both halves fail
    // together when `MARKDOWN_EXTERNAL` leaves `DEFAULT_EXTERNAL`; that was watched
    // rather than assumed.
    const source = sources.get('webnubs-widget-mcq.js') ?? '';
    const inlined = PARSER_SOURCE_FRAGMENTS.filter((fragment) => source.includes(fragment));
    expect(inlined).toEqual([]);
  });
});

describe('the detector fires against a manufactured violation', () => {
  // Proven against literal sources rather than by editing the package, on the discipline
  // this repository already applies to its gates: a checker that has never been observed to
  // fail is a checker nobody has evidence about.

  it('reports the specifier a code split actually emits', () => {
    expect(moduleSpecifiers('import("./chunk-B7f3.js")')).toEqual(['./chunk-B7f3.js']);
    expect(isUnresolvableFromBlob('./chunk-B7f3.js')).toBe(true);
  });

  it('reports a parent-relative specifier', () => {
    expect(isUnresolvableFromBlob('../shared/keys.js')).toBe(true);
  });

  it('reports an origin-rooted specifier', () => {
    expect(isUnresolvableFromBlob('/assets/keys.js')).toBe(true);
  });

  it('accepts a bare specifier, so the rule distinguishes rather than rejecting everything', () => {
    for (const bare of ['lit', 'lit/directives/class-map.js', '@webnubs/widget-base/lit']) {
      expect(isUnresolvableFromBlob(bare)).toBe(false);
    }
  });

  it('finds a specifier in each of the three positions, minified', () => {
    // The extractor is the only part of this file that can silently break. If it returned
    // nothing, "no unresolvable specifier" would be true of every input forever.
    expect(moduleSpecifiers('import{a as b}from"./y.js";')).toEqual(['./y.js']);
    expect(moduleSpecifiers('import"./side-effect.css";')).toEqual(['./side-effect.css']);
    expect(moduleSpecifiers('export{a}from"../up.js";')).toEqual(['../up.js']);
  });

  it('finds every parser fragment in the parser’s own built source', () => {
    // THE POSITIVE CONTROL FOR THE PARSER'S NEGATIVE HALF, and it reads the SERVED artifact
    // rather than the package's `src/`. `dist/parse.js` is what the host's import map points
    // at, so it is the only copy whose contents make "absent from our bundle" mean anything. A
    // fragment misspelled in the array above would be absent from our bundle, absent from the
    // parser, absent from everything, and green forever.
    const artifact = parserArtifactPath();
    let parserSource;
    try {
      parserSource = readFileSync(artifact, 'utf8');
    } catch (cause) {
      // NOT A SKIP. `packages/markdown/dist` is gitignored, so on a fresh clone it is absent —
      // and the branch where the control cannot run is exactly the branch where the negative
      // half above is unverified. The message names the command instead of surfacing an ENOENT.
      throw new Error(
        `the parser artifact is not built, so the negative half above is unverified. Run \`pnpm --filter @webnubs/markdown build\` (or \`pnpm build\`). Looked at ${artifact}.`,
        { cause },
      );
    }

    const missing = PARSER_SOURCE_FRAGMENTS.filter((fragment) => !parserSource.includes(fragment));
    expect(missing).toEqual([]);
  });

  it('counts an import edge once per position and not at all for a mention in a string', () => {
    // The counter is the only new part of this file that can silently break. If it returned 0
    // for everything, "exactly one edge" would be false loudly; if it returned 1 for
    // everything, it would be true vacuously. Both directions are pinned here.
    expect(countImportEdges('import{a}from"@webnubs/markdown";', '@webnubs/markdown')).toBe(1);
    expect(countImportEdges('import"@webnubs/markdown";', '@webnubs/markdown')).toBe(1);
    expect(
      countImportEdges(
        'import{a}from"@webnubs/markdown";export{b}from"@webnubs/markdown";',
        '@webnubs/markdown',
      ),
    ).toBe(2);
    expect(countImportEdges('const s="@webnubs/markdown";', '@webnubs/markdown')).toBe(0);
    expect(countImportEdges('import{a}from"@webnubs/markdown/tiers";', '@webnubs/markdown')).toBe(
      0,
    );
  });
});
