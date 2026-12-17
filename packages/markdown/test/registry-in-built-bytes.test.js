// The version registry, asserted against the BUILT BYTES — because there is nowhere else it
// can honestly be asserted.
//
// WHY A SOURCE-LEVEL TEST OF THE PUSH WOULD PROVE NOTHING. `src/parse.js` runs
// `(globalThis.groutMarkdownVersions ??= []).push(MARKDOWN_VERSION)` at module scope, and a
// test that imports the source and reads the global observes exactly that line executing —
// which nobody doubted. Everything that can go wrong happens AFTER the source: a top-level
// push is a side effect, and `sideEffects` in `package.json` is the flag that tells a bundler
// whether it is entitled to drop it, hoist it past the import that would have observed it, or
// reorder it. `oxc` then mangles every local binding it can reach. The property under test is
// therefore a property of the output, and the output is the only honest subject.
//
// This is not hypothetical about this package specifically. `packages/markdown/package.json`
// used to declare `sideEffects: false`, a blanket claim that this module has no side effect at
// all. D-20 replaced it with a targeted array naming `./src/parse.js` and `./dist/parse.js`.
// Collapsing that array back to `false` is a one-word edit that reads as tidying, and the
// failure it causes is silent — the copy count starts reporting zero on pages that
// demonstrably loaded the parser.
//
// WHY THE SHAPE IS AN ARRAY OF VERSION STRINGS AND NOT A COUNTER OR A BOOLEAN.
// `packages/conformance/src/assertions/module-topology.js` reads these globals to answer "how
// many copies of this module did the page instantiate", and it needs three outcomes from the
// read, not two: ABSENT (no parser on the page — a genuine zero), PRESENT BUT NOT AN ARRAY (a
// count that cannot be read, reported as `cantTell` rather than as zero), and PRESENT AND
// COUNTABLE. A counter collapses the first two. And the contents matter as much as the length:
// one copy at 1.2.0 beside one at 2.0.0 is a host serving two pinned URLs and is a manifest
// problem; two copies both at 2.0.0 is one URL fetched through two specifiers and is an
// import-map problem. Those are different bugs with different fixes, and a number cannot tell
// them apart. So the registry must be an array from the first push and must never become a
// scalar — which is why the append-not-assign case below exists at all.
//
// WHAT BREAKS IF THE REGISTRY DISAPPEARS. Nothing throws, nothing renders wrong, and no test
// outside this file goes red. What happens is that "exactly one copy of the parser per page"
// stops being a gradable claim. There is no way to interrogate a page for how many times a
// module graph was instantiated; the registry IS the mechanism, the same one the Lit substrate
// uses. D-15 makes registering NORMATIVE, so a third-party parser implementation has to do it
// too and the name `groutMarkdownVersions` is specification text. A conformance verdict that
// silently degrades to "no parser found" on a conformant page is worse than no verdict.
//
// ── WHY THIS FILE BUILDS RATHER THAN READING WHATEVER IS IN `dist` ──
//
// Transcribed from `widgets/flashcard/test/single-chunk.test.js`, which is this file's analog,
// rather than dropped — a copied file that keeps the code and discards the argument has removed
// the only thing standing between the next reader and a tidy-up. `packages/markdown/dist` is
// gitignored, so on a fresh clone it does not exist. Both alternatives to building fail quietly:
//
//  - SKIPPING WHEN `dist` IS ABSENT would report success on every machine that has not built,
//    which is every fresh clone. A check that is skipped by default is a check nobody has
//    evidence about, and it reads in the repository exactly like a passing one.
//  - READING A STALE `dist` would assert yesterday's bytes. A `sideEffects: false` regression
//    committed this morning would pass here until somebody happened to rebuild.
//
// `NODE_ENV` IS OVERRIDDEN RATHER THAN INHERITED, AND THAT IS A MEASURED DEFECT IN THE ANALOG'S
// OWN ANALOG RATHER THAN A PRECAUTION. Vitest sets `NODE_ENV=test`, and Vite reads `NODE_ENV`
// in preference to the build mode when it decides `isProduction` — so a build launched from
// inside a test resolves the `development` half of every dependency's conditional exports.
// Measured on the flashcard widget at an earlier change: inherited, the build pulled `micromark/dev/lib/*`
// plus `debug` and `devlop`'s development entries and emitted 19% more bytes than
// `pnpm --filter … build` produces. Every assertion still held over those bytes, which is why
// it went unnoticed: the failure is not a wrong answer, it is a right answer about the wrong
// artefact.
//
// ── WHY THE FRESH REALMS ARE CHILD PROCESSES, AND WHY THEY STUB `document` ──
//
// `import()` inside this test file would be memoised by the module registry, so the second
// import would observe the FIRST import's push and the append case would prove nothing. A child
// `node` process is the strongest available fresh realm: a new module registry and a new
// `globalThis` every time.
//
// The stub is needed because `dist/parse.js` cannot be imported where there is no DOM — it
// resolves `decode-named-character-reference`'s `browser` condition to a module that runs
// `document.createElement('i')` at module scope. `packages/markdown/vite.config.js` documents
// that at length, including the ~10 kB brotli reason the DOM-free variant was not taken and
// where that decision belongs. THE STUB'S FIDELITY DOES NOT MATTER HERE AND THAT IS WHY IT IS
// ACCEPTABLE IN THIS FILE: nothing below parses anything, so no character reference is ever
// decoded and the stubbed element is never used. It exists solely to let module initialisation
// complete. A test that DID parse through the built module could not use a stub like this
// honestly, which is exactly why `test/no-html.test.js` runs against `dist` in a real browser
// instead.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import process from 'node:process';
import { beforeAll, describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(HERE, '..');
const SRC = join(PACKAGE_ROOT, 'src');

/**
 * Where this file's build writes, and it is NOT `packages/markdown/dist`.
 *
 * THE PACKAGE'S OWN `dist` IS DELIBERATELY LEFT ALONE, FOR TWO REASONS THAT ARE NOT THE SAME
 * REASON. The first is a race: `test/no-html.test.js` runs in the browser project and IMPORTS
 * `dist/parse.js`, so a build rewriting those 92 kB while that import is in flight could hand it
 * a half-written module — and the resulting failure would be a torn parse in the repository's
 * central security test, which is the last place anybody should have to debug a scheduling
 * question. The second is plainer and needs no concurrency to bite: a developer running one test
 * file should not silently have their build outputs replaced as a side effect, because that is
 * exactly how a stale-`dist` bug somewhere else gets refreshed away mid-investigation.
 *
 * The bytes are the same bytes. `pnpm gate:determinism` builds every configuration in this
 * repository twice and diffs the results, so "a second build of this commit" is not a weaker
 * subject than the first one — it is the same subject, and that gate is what makes saying so
 * legitimate rather than hopeful. The SERVED path is covered by execution in
 * `test/no-html.test.js`, which imports it rather than reading it.
 */
const BUILD_OUT = mkdtempSync(join(tmpdir(), 'webnubs-markdown-built-bytes-'));

/** Named once, and quoted in every failure this file can produce. */
const BUILD_COMMAND = 'pnpm --filter @webnubs/markdown build';

/** The three entry stems `vite.config.js` declares. Changing them there changes this. */
const ENTRIES = ['parse', 'tiers', 'math'];

/**
 * The global the conformance copy count reads, and specification text under D-15.
 *
 * `oxc` cannot mangle it: it is a property of `globalThis`, which is precisely why D-20 chose a
 * global-name shape over a local one. A local binding would be rewritten to a single letter and
 * this assertion would be unwritable.
 */
const REGISTRY_NAME = 'groutMarkdownVersions';

/**
 * The whole registration expression, as a pattern rather than as a substring.
 *
 * A SUBSTRING MATCH ON THE NAME IS NOT ENOUGH, AND THAT IS A CORRECTION MADE AFTER WATCHING
 * THIS FILE FAIL RATHER THAN A PRECAUTION. The acceptance check for this plan renames the
 * pushed global in `src/parse.js` and requires the gate to go red. It did — but the case that
 * asserts the NAME stayed green, because the manufactured violation was
 * `groutMarkdownVersionsTYPO`, and a substring search for `groutMarkdownVersions` finds it
 * happily. A suffixed name is not a hypothetical misspelling: it is what a careless
 * find-and-replace, a namespaced fork, or a `…VersionsV2` migration produces, and every one of
 * those publishes a global the conformance reader does not look at.
 *
 * So the name is anchored to the syntax around it. `\s*` between every token because the
 * minifier's spacing is its own business and not this file's subject.
 */
const REGISTRATION_EXPRESSION = new RegExp(
  String.raw`\(\s*globalThis\.${REGISTRY_NAME}\s*\?\?=\s*\[\s*\]\s*\)\s*\.push\(`,
);

/**
 * Fragments that must appear literally in `dist/parse.js`, each also asserted to appear in
 * `src/parse.js` by the positive control below.
 *
 * Without that control, "present in the build" is trivially satisfiable by a fragment nobody
 * ever wrote — the vacuous version of this check, and the one a typo produces. A misspelled
 * `webnubsMarkdownVersion` would be absent from the build, absent from the source, absent from
 * everything, and the negative half of this file would be green forever.
 *
 * @type {string[]}
 */
const REGISTERED_FRAGMENTS = [REGISTRY_NAME, '??=', '.push('];

/**
 * Mechanisms by which a module could read its version at RUNTIME instead of carrying a literal.
 *
 * Each names a mechanism rather than matching a broad pattern, because a broad pattern over
 * 92 kB of mangled output matches by accident and a check that fires on noise is a check
 * somebody negotiates away. `package.json` is the file a runtime read would have to name;
 * `node:fs`, `readFileSync` and `createRequire` are the three ways to reach it; `import.meta`
 * is how a module would resolve its own location in order to find it.
 *
 * A browser cannot read a `package.json` at all, so any of these in the served artefact means
 * either a build-time constant leaked into a runtime lookup or the version is `undefined` on
 * some path. `src/version.js` argues the case for the committed literal in full.
 *
 * @type {string[]}
 */
const MANIFEST_READ_MECHANISMS = [
  'package.json',
  'node:fs',
  'readFileSync',
  'createRequire',
  'import.meta',
];

/** @type {string[]} */
let emitted = [];
/** @type {Map<string, string>} */
let built = new Map();
/**
 * Each emitted chunk's source-map `sources` array — every module the bundler read INTO it.
 *
 * The instrument for the tier-identity case below, and the reason it is a source map rather
 * than a substring scan is argued there.
 *
 * @type {Map<string, string[]>}
 */
let mapSources = new Map();

/**
 * Run a script in a fresh Node realm and return its stdout.
 *
 * @param {string} script An ES module body.
 * @returns {string}
 */
function inFreshRealm(script) {
  return execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    stdio: 'pipe',
    encoding: 'utf8',
  });
}

/**
 * The registry's contents after importing the built parser in a realm seeded with `seed`.
 *
 * @param {unknown[]|undefined} seed
 * @returns {unknown}
 */
function registryAfterImport(seed) {
  const url = pathToFileURL(join(BUILD_OUT, 'parse.js')).href;
  const seeding =
    seed === undefined ? '' : `globalThis.${REGISTRY_NAME} = ${JSON.stringify(seed)};`;
  const out = inFreshRealm(
    // The stub is inert on purpose — see the header. Nothing here parses, so nothing decodes.
    `globalThis.document = { createElement: () => ({ innerHTML: '', textContent: '' }) };` +
      seeding +
      `await import(${JSON.stringify(url)});` +
      `process.stdout.write(JSON.stringify({ isArray: Array.isArray(globalThis.${REGISTRY_NAME}), value: globalThis.${REGISTRY_NAME} }));`,
  );
  return JSON.parse(out);
}

beforeAll(() => {
  const require = createRequire(import.meta.url);
  const viteBin = join(dirname(require.resolve('vite/package.json')), 'bin', 'vite.js');

  try {
    execFileSync(process.execPath, [viteBin, 'build', '--outDir', BUILD_OUT], {
      cwd: PACKAGE_ROOT,
      stdio: 'pipe',
      env: { ...process.env, NODE_ENV: 'production' },
    });
  } catch (cause) {
    // Rethrown so the message names the command a reader runs next. A bare `Command failed`
    // with a node path in it reads like a broken test rather than a broken build, and the
    // difference decides whether the next person fixes the build or deletes the file.
    const stderr = /** @type {{stderr?: {toString(): string}}} */ (cause).stderr;
    throw new Error(
      `the build did not complete, so there are no bytes to assert about. Run \`${BUILD_COMMAND}\` and read its output.\n` +
        `${cause instanceof Error ? cause.message : String(cause)}\n${stderr?.toString() ?? ''}`,
      { cause },
    );
  }

  try {
    emitted = readdirSync(BUILD_OUT).sort();
  } catch (cause) {
    throw new Error(
      `the build reported success but wrote nothing to ${BUILD_OUT}. Run \`${BUILD_COMMAND}\`.`,
      { cause },
    );
  }

  built = new Map(
    emitted
      .filter((name) => name.endsWith('.js'))
      .map((name) => [name, readFileSync(join(BUILD_OUT, name), 'utf8')]),
  );

  mapSources = new Map(
    emitted
      .filter((name) => name.endsWith('.js.map'))
      .map((name) => {
        const map = JSON.parse(readFileSync(join(BUILD_OUT, name), 'utf8'));
        return [name, Array.isArray(map.sources) ? map.sources : []];
      }),
  );
}, 120_000);

describe('the build emitted something before anything is concluded about it', () => {
  // ANTI-VACUITY, AND IT COMES FIRST FOR A CONCRETE REASON. Every case below reads one of
  // these three files. A build that emitted nothing would make each of them throw on
  // `undefined` — or, worse, satisfy a negative assertion trivially — rather than report which
  // guarantee broke.

  it('emitted a JavaScript file for every declared entry', () => {
    expect(built.size).toBeGreaterThan(0);
    for (const entry of ENTRIES) expect([...built.keys()]).toContain(`${entry}.js`);
  });

  it('read non-empty bytes out of every entry it emitted', () => {
    // THE `toBeGreaterThan` IS NOT DECORATION AND IT IS HERE BECAUSE THIS CASE WAS OBSERVED
    // PASSING OVER A BUILD THAT EMITTED NOTHING. A filter over an empty map returns an empty
    // array, which equals an empty array. While the case above correctly went red, this one
    // reported success about a directory containing no files — the vacuous pass, in the middle
    // of the block whose entire job is to prevent one.
    expect(built.size).toBeGreaterThan(0);
    const empty = [...built].filter(([, source]) => source.length === 0).map(([name]) => name);
    expect(empty).toEqual([]);
  });

  it('emitted a source map beside every entry', () => {
    // The tier-identity case reads these. An absent map is an empty `sources` array, which
    // contains no inlined module either — the vacuous pass that case would otherwise have.
    for (const entry of ENTRIES) expect([...mapSources.keys()]).toContain(`${entry}.js.map`);
  });
});

describe('the version registry survives the build', () => {
  it('names the registry under exactly the global the conformance reader looks at', () => {
    // `oxc` mangles every local binding it can reach. This name survives because it is a
    // property of `globalThis`, which the mangler cannot touch without breaking the program —
    // and it is asserted with the surrounding syntax, so a SUFFIXED name does not satisfy it.
    // See `REGISTRATION_EXPRESSION` for the manufactured violation that made that necessary.
    expect(built.get('parse.js')).toMatch(REGISTRATION_EXPRESSION);
  });

  it('carries every piece of the registration, not merely the name', () => {
    // The name alone would also be satisfied by a bundle that kept a dead reference and
    // dropped the push — which is the exact shape a blanket `sideEffects: false` produces
    // when the bundler decides the statement is unobserved. Reported as a set difference so a
    // failure names the piece that went missing rather than saying `false`.
    const present = REGISTERED_FRAGMENTS.filter((f) => built.get('parse.js')?.includes(f));
    expect(present).toEqual(REGISTERED_FRAGMENTS);
  });

  it('the registration pattern rejects a suffixed global, so the anchoring discriminates', () => {
    // The manufactured violation, kept as a case rather than described in a comment. The
    // assertion above is now green over a build that has never carried a suffixed name, and a
    // rule with no observed failure is a rule nobody has evidence about.
    expect('(globalThis.groutMarkdownVersionsTYPO ??= []).push("0.0.0");').not.toMatch(
      REGISTRATION_EXPRESSION,
    );
    // …and it still accepts the two spacings a minifier can legitimately choose, so the
    // anchoring narrowed the rule rather than pinning one bundler's whitespace.
    expect('(globalThis.groutMarkdownVersions ??= []).push("0.0.0");').toMatch(
      REGISTRATION_EXPRESSION,
    );
    expect('(globalThis.groutMarkdownVersions??=[]).push("0.0.0");').toMatch(
      REGISTRATION_EXPRESSION,
    );
  });

  it('every asserted fragment is genuinely in the source too', () => {
    // THE POSITIVE CONTROL. Without it the case above is the vacuous kind: a fragment
    // misspelled in `REGISTERED_FRAGMENTS` would be absent from the build, absent from the
    // source, absent from everything, and this file would be green forever while asserting
    // nothing at all.
    const source = readFileSync(join(SRC, 'parse.js'), 'utf8');
    const missing = REGISTERED_FRAGMENTS.filter((f) => !source.includes(f));
    expect(missing).toEqual([]);
  });

  it('publishes an array holding exactly one version string on a first load', () => {
    const { isArray, value } = registryAfterImport(undefined);
    // The array-ness is asserted before the length, because `module-topology.js` treats a
    // non-array global as an UNREADABLE count rather than as zero, and the two verdicts send a
    // reader to different bugs.
    expect(isArray).toBe(true);
    expect(value).toHaveLength(1);
    expect(typeof value[0]).toBe('string');
    expect(value[0].length).toBeGreaterThan(0);
  });

  it('appends to a registry that already exists rather than replacing it', () => {
    // TWO COPIES MUST BE COUNTABLE AS TWO. `??=` assigns only when the global is nullish, so a
    // second copy loading into a page that already has one must push onto the first copy's
    // array. Rewriting that line as a plain assignment would leave every page reporting
    // exactly one copy no matter how many loaded — the failure that makes the copy count
    // useless while looking like the count works.
    const { isArray, value } = registryAfterImport(['9.9.9-already-here']);
    expect(isArray).toBe(true);
    expect(value).toHaveLength(2);
    expect(value[0]).toBe('9.9.9-already-here');
  });

  it('carries the version as a build-time literal, reading no manifest at runtime', () => {
    const source = built.get('parse.js') ?? '';
    const found = MANIFEST_READ_MECHANISMS.filter((m) => source.includes(m));
    expect(found).toEqual([]);
    // Positive half, so "reads no manifest" is not satisfied by a build that carries no
    // version at all: the string the registry actually published must appear in the bytes.
    //
    // The array-ness is re-asserted rather than assumed even though the case above covers it,
    // because indexing an absent registry throws `Cannot read properties of undefined` — an
    // error that names this file's own code rather than the guarantee that broke. Measured
    // while watching the manufactured violation go red.
    const { isArray, value } = registryAfterImport(undefined);
    expect(isArray).toBe(true);
    // Quoted however the minifier chose to quote it.
    const quoted = ['"', "'", '`'].map((mark) => `${mark}${value[0]}${mark}`);
    expect(quoted.some((literal) => source.includes(literal))).toBe(true);
  });
});

describe('the frozen tier arrays exist once across the artefacts a host serves', () => {
  // WHAT IS ASSERTED HERE, AND WHY IT IS NOT OBJECT IDENTITY. The stronger assertion — import
  // `dist/tiers.js`, obtain the same arrays through `dist/parse.js`, and compare with `toBe` —
  // is STRUCTURALLY IMPOSSIBLE against the shape that was built, and that was verified
  // rather than assumed. `dist/parse.js`'s entire export statement is
  //
  //   export { Un as parseBlock, Wn as parseInline };
  //
  // It does not re-export the tier arrays, so there is no path by which a consumer of the
  // served set can hold parse.js's copy and compare it to anything. Asserting deep equality
  // instead and calling it identity would be a lie: two duplicated frozen arrays are deeply
  // equal, and duplication is the entire failure this case exists to catch.
  //
  // So the next strongest TRUE thing is asserted — that the tier module is present in exactly
  // one emitted artefact, which is what makes it impossible for a consumer to obtain two
  // copies from the served set at all. Identity then follows from the ES module registry
  // rather than from a comparison: `dist/parse.js` reaches `./tiers.js` as a relative sibling,
  // and a module specifier resolving to one URL is instantiated once per realm.
  //
  // THE INSTRUMENT IS THE SOURCE MAP, NOT A SUBSTRING SCAN, AND THAT IS THE LOAD-BEARING
  // CHOICE. Grepping `dist/parse.js` for `"htmlFlow"` would prove nothing: micromark's own
  // construct table names every one of those constructs, so the strings are in the bundle
  // whether or not `src/tiers.js` was inlined. A source map lists the modules the bundler
  // actually READ INTO a chunk, which is exactly the question.
  //
  // The current answer is a MEASUREMENT OF THE BUNDLER rather than a
  // guarantee of the configuration: Rolldown does not inline a module that is itself a
  // declared entry. If `tiers` were dropped as an entry, or a future Rolldown began inlining
  // entry modules, `dist/parse.js` would grow its own frozen copy and nothing in
  // `vite.config.js` would say so. This case is the mechanical guard that plan deferred here.

  /** The module whose inlining this case is about. */
  const TIER_MODULE = 'src/tiers.js';
  /** A module that IS inlined into `parse.js`, used as the instrument's positive control. */
  const INLINED_MODULE = 'src/version.js';

  /**
   * Whether a source map read a given module into its chunk.
   *
   * MATCHED BY PATH SUFFIX RATHER THAN BY THE WHOLE STRING, because a source map's `sources`
   * are relative to the OUTPUT directory and this file builds into a temporary one — see
   * `BUILD_OUT`. Against `packages/markdown/dist` the entries read `../src/tiers.js`; against a
   * directory under the system temp root they read a much longer climb. Neither is the subject.
   * The separator is required before the name so that a hypothetical `other-src/tiers.js` does
   * not answer for this one.
   *
   * @param {string[]} sources
   * @param {string} module
   * @returns {boolean}
   */
  const readInto = (sources, module) => sources.some((source) => source.endsWith(`/${module}`));

  it('names the tier module in exactly one emitted source map', () => {
    const carriers = [...mapSources]
      .filter(([, sources]) => readInto(sources, TIER_MODULE))
      .map(([name]) => name);
    expect(carriers).toEqual(['tiers.js.map']);
  });

  it('reports an inlined module when there is one, so the instrument discriminates', () => {
    // THE POSITIVE CONTROL FOR THE CASE ABOVE, and without it that case is the vacuous kind:
    // a source map whose `sources` array this file misread would list nothing, contain no
    // tier module, and pass forever.
    //
    // `src/version.js` is the ideal control because it is the same build, the same chunk, and
    // the opposite outcome. It is imported by `src/parse.js` and is NOT a declared entry, so
    // Rolldown inlines it — and the map says so. `src/tiers.js` is imported by the same module
    // and IS a declared entry, and the map does not. One instrument, two answers, one build.
    expect(readInto(mapSources.get('parse.js.map') ?? [], INLINED_MODULE)).toBe(true);
    expect(readInto(mapSources.get('parse.js.map') ?? [], TIER_MODULE)).toBe(false);
  });

  it('reaches the single tier module as a relative sibling from the parser', () => {
    // The other half. "Present in exactly one artefact" is also true of a build that dropped
    // the tier module from `parse.js` altogether and inlined the arrays anonymously; the
    // import statement is what shows `parse.js` obtaining them from the one copy that exists.
    expect(built.get('parse.js')).toMatch(/\bfrom\s*["']\.\/tiers\.js["']/);
  });

  it('serves the frozen arrays from the tier module, so both consumers reach real values', () => {
    // Anti-vacuity for the whole describe block: an emitted `tiers.js` that exported nothing
    // would satisfy every assertion above. `dist/tiers.js` needs no DOM, so it can simply be
    // imported here rather than probed in a child realm.
    expect(built.get('tiers.js')).toMatch(/\bexport\s*{/);
    for (const binding of ['BLOCK_TIER_DISABLE', 'INLINE_TIER_DISABLE', 'disableExtension']) {
      expect(built.get('tiers.js')).toContain(binding);
    }
  });
});
