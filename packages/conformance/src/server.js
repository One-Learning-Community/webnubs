#!/usr/bin/env node
// The suite's self-sufficiency, in one file.
//
// A third party runs `npx @webnubs/conformance ./their-widget.js` and is required
// to have no server, no bundler, and no configuration file. That is only true if
// the suite serves everything itself, so this does: the generated harness page,
// the fixture builds, the widget substrate, and the widget under test read from
// wherever it sits on the consumer's disk.
//
// Three things here are load-bearing rather than incidental:
//
// 1. JavaScript is served with a JavaScript module content type. A wrong content
//    type is the first thing that breaks a no-bundler module load, and the error
//    the browser reports for it points nowhere useful.
//
// 2. The import map is emitted inline in the document head, ahead of everything.
//    MDN's wording ("one or more import maps anywhere in the document") reads as
//    permissive; the next clause is that some engines accept only one, and
//    Firefox is one of them (Bugzilla 1916277). Injecting a second map after boot
//    works in Chromium and Safari and silently does nothing in Firefox, so the
//    map is generated with the page or not at all.
//
// 3. The substrate URL, version, and integrity hash are all read from the
//    installed package at startup. Nothing here is hardcoded. The substrate
//    version is fixed by the `catalog:` entry in the conformance package's
//    manifest, which resolves through the workspace catalog in
//    pnpm-workspace.yaml — so a catalog bump moves what this serves, and cannot
//    leave the harness quietly testing a stale substrate.
//
// The page imports no widget module. The assertions do, from the test process,
// because the ordering between instrumentation and import is itself under test.

import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { MAX_LEVELS_ABOVE_WIDGET } from './widget-root.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(HERE, '..');
const FIXTURES_ROOT = join(PACKAGE_ROOT, 'fixtures');
const HARNESS_TEMPLATE = join(HERE, 'harness.html');
const FRAME_TEMPLATE = join(HERE, 'frame.html');

export const DEFAULT_PORT = 4173;
export const DEFAULT_HOST = '127.0.0.1';

const HOST_ROOT = join(HERE, 'host');

const HARNESS_PATH = '/harness.html';

/**
 * Where the isolated frame document is served from.
 *
 * A NAMED EXPORT WITH TWO CONSUMERS, for the same reason `DEFINE_BINDING_NAME` is
 * one: the route below serves this path and the double-run assertions
 * point a frame at it, and a literal spelled twice can drift. The drift
 * would not be a type error anywhere. It would be a frame that never loads, an
 * agent that never listens, a port handed to a window with nothing in it, and a
 * set of channel verdicts that all degrade to a deadline expiry with nothing in
 * the output naming the cause.
 */
export const FRAME_PATH = '/frame.html';

const SUBSTRATE_PREFIX = '/substrate/';
const FIXTURES_PREFIX = '/fixtures/';
const WIDGET_PREFIX = '/widget/';

/**
 * Where a built application named on the command line is served from.
 *
 * SERVING BY PATH IS THE MECHANISM AND NOT A CONVENIENCE. `.dependency-cruiser.cjs`
 * forbids this package importing `@webnubs/studio-editor`, for the reason it forbids
 * importing the viewer: a suite that imported a reference implementation could not
 * fail one that was wrong. But the two gates that matter most about the studio —
 * does anything on the page evaluate a string as code, and is the rendered editor
 * free of detectable accessibility violations — are questions about a document a
 * browser loaded, and neither can be answered without one. Serving a directory the
 * operator named answers both while the import edge stays forbidden, which is the
 * same distinction `HOST_SUPPLIED_SPECIFIERS` draws between serving the widget substrate
 * and importing it.
 *
 * A TRAILING SLASH ON THE DOCUMENT URL IS LOAD-BEARING. The application is built
 * with a relative base, so `./assets/x.js` in its document resolves against the
 * document's own directory; requested at `/app` rather than `/app/` the same
 * reference resolves to `/assets/x.js` and 404s with the document itself loading
 * fine. The route below redirects rather than guessing, so the failure cannot be
 * silent.
 */
const APP_PREFIX = '/app/';

/** The document a browsing context loads to reach the served application. */
export const APP_PATH = APP_PREFIX;

/**
 * The policy every response from the application route carries.
 *
 * THE ABSENT DIRECTIVE IS THE ONE THAT MATTERS. There is no `'unsafe-eval'` here,
 * so a page under this policy cannot call `eval`, cannot construct a function from
 * a string, and cannot pass a string to a timer. That is the whole gate: this
 * project ships two validators specifically because Ajv builds a function from a
 * string and `@cfworker/json-schema` does not, and it ships a Markdown pipeline that
 * renders a closed-set tree rather than a string of markup. Every one of those
 * decisions is a claim about what does not happen in a browser, and until this
 * header existed each was checked by reading an import list. A policy is what
 * converts them into a statement about what actually executed.
 *
 * `object-src 'none'` is here for the ordinary reason: a plugin document is a script
 * execution context that `script-src` does not reach.
 *
 * DELIBERATELY NOT A `default-src` POLICY. Widening it would fail the application on
 * a fetch or a stylesheet, and a gate that fails for a reason unrelated to its claim
 * is a gate somebody eventually relaxes. Narrow and enforced beats broad and edited.
 *
 * DELIBERATELY NOT EXPORTED, AND `tests/studio-csp.spec.js` SPELLS THIS STRING A
 * SECOND TIME ON PURPOSE. Every other cross-file literal in this package is a named
 * export imported by its second consumer, because a drifted copy of a route or a
 * binding name is a silent failure. This one is the exact inverse. The spec's job is
 * to fail when the policy is weakened, and a spec that imported this constant would
 * compare the served header against whatever this line currently says — so adding
 * `'unsafe-eval'` here would move both sides of the comparison together and the gate
 * would go on reporting success while the guarantee it exists for was gone. The
 * duplication is the mechanism. `register.js` set the precedent in Phase 1 for the
 * same reason: two copies is the cheaper price when the second copy's whole purpose
 * is to disagree with the first.
 */
const APP_CONTENT_SECURITY_POLICY = "script-src 'self'; object-src 'none'";
// The suite's own host modules. Served as real ES modules over HTTP rather than
// injected into the page as a string by the test process, because an injected host
// is a different artefact from the published one — and the packed-tarball gate
// would then be proving the distribution promise about code the assertions never
// ran. The host is inside the package's `files` list, so this route resolves the
// same way in a consumer's node_modules as it does here.
const HOST_PREFIX = '/host/';

/**
 * The three host modules a generated page names, as URLs under the route above.
 *
 * DECLARED HERE BECAUSE THIS FILE OWNS THE ROUTE, and re-exported by
 * src/assertions/support.js rather than spelled a second time there. Two of them
 * were literals in that file until this plan; the frame's boot script would have
 * made three copies of each, and a third copy of a path is how a route rename
 * becomes a module that 404s in one document and loads in another.
 */
export const REGISTER_MODULE = `${HOST_PREFIX}register.js`;
export const MINIMAL_HOST_MODULE = `${HOST_PREFIX}minimal-host.js`;
export const FRAME_AGENT_MODULE = `${HOST_PREFIX}frame-agent.js`;

/**
 * The two modules a comparison run imports page-side, as URLs under the same route.
 *
 * NAMED HERE FOR THE REASON THE THREE ABOVE ARE, and the reason is stronger for these
 * two rather than weaker: they are imported only when `--hostile` or `--isolated` was
 * passed, so a drifted literal would 404 on a path nothing exercises by default. The
 * comparison would then be requested, produce nothing, and report `cantTell` — which
 * is indistinguishable from a widget the second run could not observe.
 */
export const HOSTILE_HOST_MODULE = `${HOST_PREFIX}hostile-host.js`;
export const PORT_HOST_MODULE = `${HOST_PREFIX}port-host.js`;

const IMPORT_MAP_MARKER = '<!--webnubs:import-map-->';
/**
 * Where a generated page's script goes.
 *
 * The literal still reads "instrumentation" because harness.html declares it and
 * frame.html repeats it. One marker string with two templates is the property:
 * the shared renderer below is told a template and a script and nothing else, so
 * a second spelling would be one more thing two documents could disagree about
 * for no gain. What the frame splices in is a boot script rather than
 * instrumentation, and frame.html's own comment says so.
 */
const GENERATED_SCRIPT_MARKER = '<!--webnubs:instrumentation-->';

const CONTENT_TYPES = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

/**
 * Everything the page may name with a bare specifier, and where each one is
 * resolved from.
 *
 * THE FOUR LIT ENTRIES ARE ONE ARTEFACT WEARING FOUR SPECIFIERS. CLAUDE.md pins
 * all four together in the workspace catalog for exactly this reason: a page that
 * resolved them to different versions would have two substrate copies while
 * looking like it had one. `resolvedFrom: 'lit'` is what enforces it — see
 * `resolveSubstrate` below.
 *
 * THE ENTRIES AFTER LIT ARE HOST-PROVIDED MODULES, AND SERVING ONE IS NOT IMPORTING
 * IT. The heading used to say "the fifth entry is the widget substrate"; there are two
 * of that kind now, and a heading that names one member teaches the next reader that
 * the set has one. The property belongs to the kind.
 *
 * `.dependency-cruiser.cjs` forbids `packages/conformance/src/` from importing
 * `@webnubs/widget-base`, and THIS FILE IS INSIDE THAT SCOPE. It used to be outside
 * it — the rule was scoped to `src/{host,assertions}/`, and this paragraph used to
 * cite that as the mechanism by which the harness stayed free to serve the package.
 * It was later widened to all of `src/` because `src/host-tier/` matched neither
 * pattern and a planted import there passed both gates silently, so the old
 * mechanism is gone and the guarantee now rests somewhere better: SERVING A MODULE
 * IS HOLDING ITS SPECIFIER AS DATA, AND DATA IS NOT AN EDGE. `HOST_SUPPLIED_SPECIFIERS`
 * below carries `@webnubs/widget-base` as a string this file resolves, hashes and
 * emits into an import map; neither dependency-cruiser nor `no-restricted-imports`
 * reads a string literal as a dependency. The rule and this file therefore do not
 * conflict, and nothing here needs an exemption to keep working.
 * Do not "fix" the remaining apparent inconsistency by widening the rule to the whole
 * package: a widget under test legitimately imports the substrate, and a harness that
 * could not serve it could not run the very fixture that proves the substrate is
 * optional (an early decision, restated at the site that would otherwise look
 * like a leak). `fixtures/` staying outside the scope is what preserves that, and it
 * is asserted in `test/suite-must-not-import-what-it-serves.test.js`.
 *
 * `@webnubs/markdown` IS THE SECOND, AND D-14 TRANSFERS THAT ARGUMENT WITHOUT
 * WEAKENING IT. `conformance-suite-must-not-import-markdown` forbids the same scope
 * — all of `src/`, this file included — from importing `packages/markdown/`, because assertion code that
 * imported the reference parser could not honestly fail a reference parser that was
 * wrong — which is the whole of CONF-01, said about a different module. Widening THAT
 * rule to the whole package breaks the same thing in the same way: a widget under test
 * legitimately imports the parser, `fixtures/` must be able to use it, and this file
 * must resolve and serve it. Only `./tiers` is named below. The suite does not supply
 * `./math`, and a subpath named here that the suite has no business supplying would be
 * a 359 kB maths renderer hashed into every generated page's import map.
 *
 * THE CONSTANT IS NAMED FOR THE MECHANISM AND THE `/substrate/` URL PREFIX IS NOT,
 * WHICH IS A DECISION RATHER THAN A HALF-DONE RENAME. This was `SUBSTRATE_SPECIFIERS`
 * until the set acquired a second kind of member. A JavaScript constant is free to
 * rename; `SUBSTRATE_PREFIX` is not, because it is published — it appears in every
 * generated page's import map and therefore in every key of the integrity map beside
 * it, so renaming the route would move URLs and hashes to improve a name nobody
 * fetches. The asymmetry is recorded here so the next reader reads it as a decision.
 *
 * `subpaths` names the export conditions beyond `.` that the map must cover. A map
 * that carried one entry point and not the other would fail only for the widget
 * that used the other, and only at runtime, in a browser — which is the most
 * expensive place in the system to discover a missing line of configuration.
 *
 * `@webnubs/widget-base` DERIVES ITS SUBPATHS AND `@webnubs/markdown` DOES NOT, AND
 * THE ASYMMETRY IS THE RULE RATHER THAN AN INCONSISTENCY. Every subpath widget-base
 * exports is host-provided by definition — `./lit`, and the Lit-free runtime subpaths
 * a nub imports its protocol plumbing from (`./state` and its siblings) — so the
 * harness maps every one of them, read out of the package's own exports map by
 * `exportedSubpathsOf` below. A hand-kept list here would be the next place a new
 * subpath was forgotten, and the trailing-slash key cannot cover the omission:
 * `@webnubs/widget-base/state` through `@webnubs/widget-base/` resolves to a file
 * named `state` at the package ROOT, which does not exist. Markdown is the opposite
 * case: it exports `./math`, which the suite must NOT supply (see above), so its one
 * subpath stays named.
 */
const EVERY_EXPORTED_SUBPATH = Symbol('every subpath the package exports');

const HOST_SUPPLIED_SPECIFIERS = Object.freeze([
  { specifier: 'lit', resolvedFrom: 'self', subpaths: Object.freeze([]) },
  { specifier: 'lit-html', resolvedFrom: 'lit', subpaths: Object.freeze([]) },
  { specifier: 'lit-element', resolvedFrom: 'lit', subpaths: Object.freeze([]) },
  { specifier: '@lit/reactive-element', resolvedFrom: 'lit', subpaths: Object.freeze([]) },
  { specifier: '@webnubs/widget-base', resolvedFrom: 'self', subpaths: EVERY_EXPORTED_SUBPATH },
  { specifier: '@webnubs/markdown', resolvedFrom: 'self', subpaths: Object.freeze(['tiers']) },
  // The second substrate. Its `node` condition is a server renderer, which is why the browser
  // conditions below decide every entry it maps.
  {
    specifier: 'solid-js',
    resolvedFrom: 'self',
    subpaths: Object.freeze(['web', 'store', 'html']),
  },
]);

/**
 * Export conditions a browser would apply. `node` is deliberately absent: a
 * require-based resolution picks the `node` branch, which for lit-html is a
 * different file from the one a browser fetches, and serving it would mean the
 * suite tested a module no host ever loads.
 */
const BROWSER_CONDITIONS = new Set(['browser', 'import', 'module', 'default']);

function contentTypeFor(filePath) {
  const dot = filePath.lastIndexOf('.');
  const ext = dot === -1 ? '' : filePath.slice(dot).toLowerCase();
  return CONTENT_TYPES[ext] ?? 'application/octet-stream';
}

/** Is `target` the directory `root`, or something underneath it? */
function contains(root, target) {
  const rootWithSep = root.endsWith(sep) ? root : root + sep;
  // The separator is appended before the prefix test because a plain prefix test
  // accepts a sibling directory whose name merely starts with the root's.
  return target === root || target.startsWith(rootWithSep);
}

/**
 * Resolve a request path underneath a root directory, or `null` if it escapes.
 *
 * This server reads files named by a network request, so containment is a
 * correctness requirement rather than hardening.
 *
 * THE CHECK USED TO BE LEXICAL AND `sendFile` IS NOT, WHICH IS THE WHOLE OF THE
 * DEFECT. `resolve` collapses `..` segments as text and never touches the disk;
 * `statSync` and `readFileSync`, two functions below, follow symbolic links. So a
 * check that never followed a link and a read that always does were answering two
 * different questions about the same request. The 2026-08-14 verification stood up a
 * real `startServer` whose `widgetRoot` was correctly scoped to a widget's own
 * directory, put `link.txt -> ../outside-secret.txt` inside it, and got
 * `GET /widget/link.txt -> 200 "SECRET-OUTSIDE-ROOT"` — a file neither the widget path
 * nor any operator flag named. `npm pack` and tar both preserve symbolic links, so a
 * widget distribution can carry that itself, which is exactly the untrusted-artefact
 * case this package advertises for itself.
 *
 * So the decision is made about real paths. The lexical pass above it stays: it is
 * the cheap way to reject the obvious cases, and it is not what failed.
 *
 * THE ROOT IS RESOLVED TOO, NOT ONLY THE TARGET. A root reached through a link would
 * otherwise contain nothing at all — and on macOS the operating system's temporary
 * directory is such a path (`/var` → `/private/var`), so resolving one side only
 * would break every run under a temporary directory rather than failing visibly.
 *
 * The resolved target is what is returned, so the read that follows traverses no link.
 *
 * RESIDUAL, WEIGHED AND ACCEPTED RATHER THAN MISSED: resolving and then reading is two
 * operations, so a link swapped between them is still a race. It is a local race
 * against a loopback listener that lives for the length of one run; closing it would
 * mean an open-then-verify dance around every read, and that cost is out of proportion
 * to the exposure. A later reader is entitled to know it was considered.
 */
function safeJoin(rootDir, requestPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const target = resolve(rootDir, `.${decoded.startsWith('/') ? decoded : `/${decoded}`}`);
  if (!contains(rootDir, target)) return null;

  let realRoot;
  let realTarget;
  try {
    realRoot = realpathSync(rootDir);
    realTarget = realpathSync(target);
  } catch {
    // A path that cannot be resolved does not exist, which is a refusal anyway. Caught
    // rather than propagated because this runs inside a request handler, and a throw
    // there ends the response and can end the process.
    return null;
  }
  if (!contains(realRoot, realTarget)) return null;

  return realTarget;
}

/**
 * The real path behind a supplied one, or a refusal naming the path that has none.
 *
 * `realpathSync` throws when a path does not exist, and the preconditions in
 * `startServer` are the wrong place for an exception to escape from: a caller reading
 * `ENOENT: no such file or directory, lstat '/x'` is told the operating system's
 * account of the failure rather than this package's. `safeJoin` already treats an
 * unresolvable path as a refusal inside the request handler; the preconditions agree
 * with it here.
 *
 * @param {string} path An absolute path the caller supplied.
 * @param {string} label What the path is, in the caller's terms.
 * @returns {string}
 */
function realPathOrRefuse(path, label) {
  try {
    return realpathSync(path);
  } catch {
    throw new Error(
      `refusing to serve ${path} as ${label}: it could not be resolved to a real path, ` +
        'which means nothing on this filesystem is at it.\n' +
        'The directory this listener publishes is the one the path resolves to, so a path ' +
        'with no real form names no directory to bound and none to serve.',
    );
  }
}

/** Pick the target a browser would take out of an exports condition tree. */
function pickBrowserCondition(node) {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) {
    for (const candidate of node) {
      const picked = pickBrowserCondition(candidate);
      if (picked) return picked;
    }
    return null;
  }
  if (node && typeof node === 'object') {
    for (const [condition, value] of Object.entries(node)) {
      if (condition === 'types') continue;
      if (!BROWSER_CONDITIONS.has(condition)) continue;
      const picked = pickBrowserCondition(value);
      if (picked) return picked;
    }
  }
  return null;
}

function browserEntryOf(manifest) {
  const root = manifest.exports?.['.'] ?? manifest.exports ?? null;
  const picked = root ? pickBrowserCondition(root) : null;
  const entry = picked ?? manifest.module ?? manifest.main ?? 'index.js';
  return entry.replace(/^\.\//, () => '');
}

/**
 * The file behind a named export subpath, or `null` if the package does not
 * declare one.
 *
 * Read out of the manifest rather than resolved a second time through the module
 * loader, and the difference is not stylistic: `import.meta.resolve` would answer
 * from this process's own conditions, and the whole reason `BROWSER_CONDITIONS`
 * exists is that those are the wrong conditions for a file a browser will fetch.
 * One manifest, one condition set, one answer.
 *
 * Returns `null` rather than throwing so a caller can say which subpath was
 * missing from which package — a thrown `TypeError` on `undefined` here would
 * name neither.
 *
 * @param {object} manifest
 * @param {string} subpath The name after the package, without a leading slash.
 * @returns {string|null}
 */
function subpathEntryOf(manifest, subpath) {
  const node = manifest.exports?.[`./${subpath}`] ?? null;
  const picked = node ? pickBrowserCondition(node) : null;
  return picked === null ? null : picked.replace(/^\.\//, () => '');
}

/**
 * Every named subpath a manifest exports: each `./x` key except `./package.json`,
 * without its `./`, sorted so the generated page's bytes are the same on two runs of
 * the same commit. A pattern key (`./*`) is not a subpath and is skipped; mapping one
 * would need the trailing-slash key, which the package already has.
 *
 * @param {object} manifest
 * @returns {string[]}
 */
function exportedSubpathsOf(manifest) {
  const exports = manifest.exports;
  if (exports === null || typeof exports !== 'object' || Array.isArray(exports)) return [];
  return Object.keys(exports)
    .filter((key) => key.startsWith('./') && key !== './package.json' && !key.includes('*'))
    .map((key) => key.slice(2))
    .sort();
}

/** Walk up from a resolved file to the directory whose manifest declares `name`. */
function packageRootFor(startFile, name) {
  let dir = dirname(startFile);
  for (;;) {
    const manifestPath = join(dir, 'package.json');
    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      if (manifest.name === name) return { dir, manifest };
    }
    const parent = dirname(dir);
    if (parent === dir) {
      throw new Error(`could not locate the installed root of "${name}" from ${startFile}`);
    }
    dir = parent;
  }
}

function listJsFiles(rootDir) {
  const found = [];
  const walk = (dir) => {
    // Sorted, because the import map this feeds is part of a page whose bytes we
    // would like to be the same on two runs of the same commit.
    for (const name of readdirSync(dir).sort()) {
      if (name === 'node_modules') continue;
      const full = join(dir, name);
      const stats = statSync(full);
      if (stats.isDirectory()) walk(full);
      else if (name.endsWith('.js')) found.push(full);
    }
  };
  walk(rootDir);
  return found;
}

function sha384Of(filePath) {
  return `sha384-${createHash('sha384').update(readFileSync(filePath)).digest('base64')}`;
}

/**
 * Locate the installed substrate and describe how to serve it.
 *
 * The three non-`lit` specifiers are resolved from inside `lit`'s own directory
 * rather than from this package. That is not a workaround for a package manager
 * layout — it is what guarantees the harness serves the exact module graph `lit`
 * itself loads, which is the MODULE-006 "one substrate copy per page" property.
 * Resolving them independently could produce a second copy that satisfied every
 * version range and still broke `instanceof`.
 */
export function resolveSubstrate() {
  const litEntry = fileURLToPath(import.meta.resolve('lit'));
  const fromLit = createRequire(litEntry);

  const packages = HOST_SUPPLIED_SPECIFIERS.map(({ specifier, resolvedFrom, subpaths }) => {
    const anyFileInPackage =
      resolvedFrom === 'lit'
        ? fromLit.resolve(specifier)
        : fileURLToPath(import.meta.resolve(specifier));
    const { dir, manifest } = packageRootFor(anyFileInPackage, specifier);
    const version = manifest.version;

    const subpathEntries = {};
    const named = subpaths === EVERY_EXPORTED_SUBPATH ? exportedSubpathsOf(manifest) : subpaths;
    for (const subpath of named) {
      const entry = subpathEntryOf(manifest, subpath);
      if (entry === null) {
        // Refused rather than skipped. A missing subpath silently dropped here is a
        // bare specifier that resolves nowhere in a document whose import map this
        // process generated — the failure surfaces in a browser, as a module that
        // will not load, with nothing naming the manifest that stopped declaring it.
        throw new Error(
          `${specifier} declares no "./${subpath}" export, so the harness cannot map ` +
            `"${specifier}/${subpath}" to a URL. Either the package's exports map changed ` +
            'or this specifier list is stale; both are edits, and neither is something the ' +
            'harness may paper over by serving a guess.',
        );
      }
      subpathEntries[subpath] = entry;
    }

    return {
      specifier,
      version,
      root: dir,
      entry: browserEntryOf(manifest),
      subpathEntries,
      urlBase: `${SUBSTRATE_PREFIX}${specifier}@${version}/`,
    };
  });

  const imports = {};
  const integrity = {};
  for (const pkg of packages) {
    imports[pkg.specifier] = pkg.urlBase + pkg.entry;
    // The trailing-slash mapping is what lets a widget import a deep path such as
    // `lit/directives/repeat.js`. Every file reachable through it is hashed below,
    // so the map has no uncovered corner.
    imports[`${pkg.specifier}/`] = pkg.urlBase;
    // A named export subpath is an EXACT key, and an exact key wins over the
    // trailing-slash prefix above in every engine's import-map resolution. That
    // ordering is what lets `@webnubs/widget-base/lit` reach `src/lit.js` while
    // `@webnubs/widget-base/` still covers everything else in the package.
    for (const [subpath, entry] of Object.entries(pkg.subpathEntries)) {
      imports[`${pkg.specifier}/${subpath}`] = pkg.urlBase + entry;
    }
    // THE WALK COVERS THE WHOLE PACKAGE ROOT AND NOT ONLY THE DIRECTORY THE EXPORTS
    // MAP POINTS INTO, WHICH IS DELIBERATE AND IS THE INVARIANT RATHER THAN AN
    // OVERSHOOT. The trailing-slash mapping above makes every file under the root
    // reachable by URL, so hashing only `src/` would leave a corner of the map
    // uncovered — reachable and unhashed — and it would do so for the workspace form
    // of a package while looking correct against the published tarball. Hashing what
    // is reachable keeps the two forms honest with one rule.
    for (const file of listJsFiles(pkg.root)) {
      const url = pkg.urlBase + relative(pkg.root, file).split(sep).join('/');
      integrity[url] = sha384Of(file);
    }
  }

  return { packages, imports, integrity };
}

/**
 * Which files a substrate URL maps back to on disk.
 * Longest prefix first, so `@lit/reactive-element@x` is not shadowed by a
 * shorter sibling if one is ever added.
 */
function substrateLookup(packages) {
  return [...packages].sort((a, b) => b.urlBase.length - a.urlBase.length);
}

/**
 * The name of the page-to-Node function the wrapped registry method calls.
 *
 * Exported and imported by src/assertions/support.js rather than spelled twice.
 * The page side of this channel lives in a template string, so a drifted literal
 * would not be a type error anywhere — it would be a channel that silently never
 * delivers, and every registration verdict would degrade to `cantTell` for a reason
 * nobody could find. One constant, two consumers.
 *
 * The double underscore and the project prefix are not decoration: this name is a
 * property of `window` in a realm shared with arbitrary third-party code, and a
 * short name is a collision waiting for the one widget that uses it.
 */
export const DEFINE_BINDING_NAME = '__webnubsReportDefine';

const INSTRUMENTATION_SOURCE = `
// Installed by a blocking classic script, before any module on this page can run.
// Assertions that measure what a widget module does *during evaluation* — chiefly
// MODULE-010, "a widget module must not register an element as a side effect of
// being imported" — are only meaningful if this recorder is already in place when
// the import starts. That is why the page never imports a widget itself.
//
// THE RECORD LEAVES THE PAGE AT THE MOMENT OF THE REGISTRATION, AND THAT IS THE
// WHOLE DESIGN. Until it did, the array below WAS the record, so a widget could
// register during its own evaluation and then empty the array — and a suite reading
// it afterwards saw an armed, well-formed, empty recorder with no reason to doubt
// it. The phase-01 verification of 2026-08-13 watched exactly that produce
// "MODULE-010: pass" and exit 0 (review finding CR-01). Now each call is streamed to
// the Node process as it happens; the array and the counter are cross-checks, and
// rewriting page state afterwards can no longer erase anything, because the event
// left the page when it occurred.
(function () {
  var registry = window.customElements;
  var nativeDefine = registry.define.bind(registry);
  var calls = [];
  // CLOSURE-PRIVATE, AND NOTHING ON THE PAGE HOLDS IT. The array can be emptied,
  // replaced, or frozen from page code; this number cannot be reached at all except
  // through the getter below, which has no setter. A disagreement between the array's
  // length and this count is therefore not an ambiguity — it is an observed rewrite
  // of the instrumentation after a registration occurred.
  var count = 0;

  registry.define = function (name, constructor, options) {
    calls.push({ name: name, constructor: constructor, stack: new Error().stack });
    count = count + 1;

    // The stream. Guarded on its own and fire-and-forget, because this function is
    // on the page under test's critical path: a missing binding, a failing binding,
    // or a rejected promise must never be able to break element registration for the
    // widget being graded. A suite that broke the thing it measures would be
    // measuring itself.
    try {
      var report = window[__WEBNUBS_DEFINE_BINDING__];
      if (typeof report === 'function') {
        var delivered = report(name);
        if (delivered && typeof delivered.then === 'function') {
          delivered.then(null, function () {});
        }
      }
    } catch {}

    return nativeDefine(name, constructor, options);
  };

  var harness = {
    // Every customElements.define() seen since this script ran, in order. A
    // CROSS-CHECK now rather than the record: the Node-side log is the record.
    defineCalls: calls,
    // Where the minimal host attaches. Left null on purpose: the suite ships its
    // own host and is not the viewer, and which one attached is a thing an
    // assertion is entitled to check.
    host: null,
    // The widget under test, or null when the server was started without one.
    widgetUrl: __WEBNUBS_WIDGET_URL__,
    // Platform references captured BEFORE any module on this page can run, which is
    // the entire point of taking them here. A verdict derived from the page's current
    // globals is derived from something a widget can replace; a verdict checked
    // against these is checked against what the platform had before the widget
    // existed. Frozen so the set cannot be extended or repointed from page code.
    pristine: Object.freeze({
      ShadowRoot: window.ShadowRoot,
      // THE CONTAINMENT PRIMITIVE, AND IT IS HERE FOR EXACTLY THE REASON ShadowRoot
      // IS. Two verdicts in element-contract.js are derived from a containment
      // question: FOCUS-005 asks whether the element that now holds focus is inside
      // the widget, and FOCUS-002's precondition asks whether the element actually
      // left the document. Both used to be asked by invoking a method ON THE ELEMENT
      // UNDER TEST, which resolves through the widget's own prototype chain first —
      // so both derived a verdict through a call the graded party could answer.
      // Declaring one is not even adversarial: a list widget with its own remove(id)
      // shadows Element.prototype.remove by accident. Taken from Node.prototype here,
      // before any module on this page can run, and invoked with .call at the two
      // sites, so neither dispatch can reach widget-authored code.
      contains: Node.prototype.contains
    })
  };

  // WHERE A WIDGET IS MOUNTED: INSIDE A SHADOW ROOT THE WIDGET DOES NOT OWN (MODULE-030).
  // A host may place every widget inside a shadow root of its own, and the reference
  // viewer does, so the suite grades every widget there. ?mount=light on the harness
  // URL keeps the light-tree mount, because other hosts still mount there and a widget
  // must work in both places. The shadow root is attached on first read, by the harness
  // and never by a widget, and it is open so the accessibility tier can traverse it.
  var lightMount = false;
  try {
    lightMount = new URLSearchParams(window.location.search).get('mount') === 'light';
  } catch {}
  Object.defineProperty(harness, 'mount', {
    get: function () {
      if (lightMount) return document.getElementById('webnubs-mount');
      var shadowHost = document.getElementById('webnubs-shadow-host');
      if (shadowHost === null) return null;
      var shadowRoot = shadowHost.shadowRoot;
      if (shadowRoot === null) {
        shadowRoot = shadowHost.attachShadow({ mode: 'open' });
        var inner = document.createElement('div');
        inner.id = 'webnubs-mount';
        shadowRoot.append(inner);
      }
      return shadowRoot.getElementById('webnubs-mount');
    }
  });
  Object.defineProperty(harness, 'mountMode', {
    get: function () { return lightMount ? 'light' : 'shadow'; }
  });

  // A getter with no setter, and defineProperty's defaults make it neither writable
  // nor configurable. An assignment from page code is discarded in sloppy mode and
  // throws in strict mode; a redefinition throws in both. Either way the number that
  // comes back is the one the wrapper above recorded.
  Object.defineProperty(harness, 'defineCount', {
    get: function () { return count; }
  });

  // THE UNWRAPPED REGISTRY METHOD IS DELIBERATELY NOT PUBLISHED HERE. It used to be,
  // as \`nativeDefine\`, for "a host that must register without being recorded" — and
  // nothing in this package ever read it. Its only effect was to hand the party being
  // graded a registration path the recorder never sees. The local binding above is
  // all the wrapper needs.
  //
  // AND THIS GLOBAL IS DELIBERATELY LEFT WRITABLE, WHICH IS A CONSIDERED DEVIATION
  // FROM REVIEW FINDING CR-01's PROPOSED PATCH RATHER THAN AN OVERSIGHT. Defining it
  // non-writable and non-configurable would convert the harness-clobbering fixture —
  // whose single deliberate violation is assigning to this global from module scope,
  // where code is strict — from an instrumentation-disturbance control into an
  // import-time TypeError. That retires a control this phase has verified across
  // three rounds and changes what the fixture demonstrates. With registrations
  // streamed at call time the immutability buys nothing structural: the record is
  // already outside the page, so making the handle unassignable protects a
  // cross-check rather than the evidence.
  window.__webnubs = harness;
})();
`;

/**
 * The isolated frame's boot script.
 *
 * EVERY IMPORT SPECIFIER HERE IS A BARE PLACEHOLDER RATHER THAN A QUOTED ONE, AND
 * THAT IS DELIBERATE. A static import specifier must be a string literal, so the
 * substitution has to supply the quotes as well as the value — which means the
 * value goes through `JSON.stringify` like every other substitution in this file
 * and cannot end a literal early. Writing `from '__X__'` and replacing the inside
 * would put an unescaped path inside a quoted literal, which is the shape of the
 * defect the whole function-valued-replacement discipline exists to close.
 *
 * THE ORDER OF THE TWO LISTENERS IS THE WHOLE OF STANDALONE-011 HERE.
 * `installFrameAgent` registers its own `message` listener during the call below;
 * the boot script's listener is registered afterwards, and listeners for one event
 * on one target run in registration order. So when a handoff arrives the agent has
 * taken the port and installed its discovery listener BEFORE this script imports
 * the widget module or creates an element. Swap the two and a widget upgraded
 * before the agent is listening runs discovery, finds nothing, and adopts the
 * default no-op host permanently — CHANNEL-006 makes that outcome final, so the
 * whole isolated run would grade a widget that had quietly given up on its host.
 *
 * THE AGENT MODULE IS FETCHED OVER HTTP RATHER THAN INLINED HERE. An inlined copy
 * is a second copy of frame-agent.js, and the two would drift; worse, the packed
 * tarball gate would then be proving the distribution promise about code no page
 * ever ran.
 *
 * NOTHING IN HERE IS A CAPABILITY CHECK THE AGENT ALREADY MAKES. The agent
 * compares the delivering origin before it takes the port. The comparison repeated
 * below guards a different thing — whether this script mounts a widget — and it is
 * repeated rather than inferred because "the agent must have accepted it, since I
 * saw the same message" is a conclusion about another module's internal state.
 */
const FRAME_BOOT_SOURCE = `
import { PORT_HANDOFF_KIND, installFrameAgent } from __WEBNUBS_AGENT_MODULE__;
import { DECLARABLE_SERVICES, HOST_REVISION } from __WEBNUBS_MINIMAL_HOST_MODULE__;
import { resolveElement } from __WEBNUBS_REGISTER_MODULE__;

const HOST_ORIGIN = __WEBNUBS_HOST_ORIGIN__;
const WIDGET_URL = __WEBNUBS_WIDGET_URL__;

// Total, and total for the reason every other page-side describer in this package
// is: it is called from inside a catch block, so a throw from here has nowhere
// left to land. Two attempts, because coercion is a property access in disguise
// and a guard on \`.message\` alone still dies on a value whose trap throws.
const describe = (error) => {
  try {
    const message = error === null || error === undefined ? null : error.message;
    if (typeof message === 'string' && message !== '') return message.slice(0, 400);
  } catch {
    // The value's own accessor threw; try coercion.
  }
  try {
    const coerced = String(error);
    if (typeof coerced === 'string' && coerced !== '') return coerced.slice(0, 400);
  } catch {
    // Coercion is a property access in disguise, and it threw too.
  }
  return 'a thrown value whose own description could not be read';
};

// The frame's observable state, and the reason it exists rather than the frame
// simply doing its work in silence: a mount whose outcome nobody can read is
// indistinguishable from a mount that never happened, and an assertion driving
// this document from the outer realm cannot see into it any other way.
const state = {
  agentInstalled: false,
  portReceived: false,
  tagName: null,
  bootError: null,
  mountError: null,
};

let announceReady = null;
// Awaited rather than polled. A poll has to choose an interval, and every interval
// is either a race on a slow engine or a delay on a fast one.
state.ready = new Promise((settle) => {
  announceReady = settle;
});

// Published BEFORE anything can fail, so a boot that throws is still readable.
window.__webnubsFrame = state;

let agent = null;
try {
  agent = installFrameAgent({
    hostOrigin: HOST_ORIGIN,
    revision: HOST_REVISION,
    declarableServices: DECLARABLE_SERVICES,
  });
  state.agentInstalled = true;
} catch (error) {
  state.bootError = describe(error);
  announceReady(state);
}

// Exposed for teardown by whoever mounted this document. A frame torn down without
// it leaves an agent holding a port and every outstanding call unsettled.
state.detach = () => {
  if (agent !== null) agent.detach();
};

const mount = async () => {
  if (WIDGET_URL === null) {
    announceReady(state);
    return;
  }
  try {
    const tagName = await resolveElement(WIDGET_URL);
    const element = document.createElement(tagName);
    window.__webnubs.mount.append(element);
    state.tagName = tagName;
  } catch (error) {
    // Recorded, never rethrown. This runs from a message handler, where a throw is
    // catchable by nobody and would end the frame's boot with nothing naming why.
    state.mountError = describe(error);
  }
  announceReady(state);
};

const onHandoff = (event) => {
  if (event.origin !== HOST_ORIGIN) return;
  const data = event.data;
  if (data === null || typeof data !== 'object' || data.kind !== PORT_HANDOFF_KIND) return;
  // One channel, one port, one mount. A second handoff is ignored here for the same
  // reason the agent ignores it: two ports are two task sources, and ordering is
  // guaranteed within one and explicitly not across two.
  if (state.portReceived) return;
  state.portReceived = true;
  window.removeEventListener('message', onHandoff);
  mount();
};

if (state.agentInstalled) window.addEventListener('message', onHandoff);
`;

/**
 * Splice an import map and a script into a template.
 *
 * ONE IMPLEMENTATION FOR BOTH DOCUMENTS, AND THAT IS THE POINT RATHER THAN A
 * TIDY-UP. The frame needs its own map — a map applies only to the document that
 * declared it, and a frame inherits nothing — but it must be the SAME map, and two
 * renderers that must agree about one map will eventually disagree. The
 * disagreement would surface as a bare-specifier failure only inside the frame,
 * which is the hardest place in this system to see it. A test asserts the two
 * documents' maps are byte-identical for one `resolveSubstrate()` result.
 *
 * EVERY SUBSTITUTION HERE AND IN BOTH CALLERS TAKES A FUNCTION, AND THAT IS THE
 * PROPERTY RATHER THAN THE CHANGE. A replacement *string* is interpreted —
 * `String.prototype.replace` expands `$&`, `` $` ``, `$'` and `$1` inside it — and
 * a replacement *function*'s return value is not, at all. Escaping the dollar signs
 * would be the same fix written as a denylist, which is the model this project
 * rejects everywhere else.
 *
 * It matters because most of what flows through these sites is chosen by the widget
 * distribution or by the substrate resolution rather than by the harness. The widget
 * URL is `/widget/` plus a relative path inside the distribution, so a distribution
 * that ships a file whose name contains `$'` splices the remainder of the script
 * source into a string literal. Then: the script is a syntax error, its global never
 * exists, every assertion that depends on it degrades to `cantTell` — and NOTHING IN
 * THE OUTPUT SAYS THE PAGE FAILED TO PARSE. That is the harm (review finding WR-02):
 * not a false pass, a silently ungraded run.
 *
 * The import map's own site is included. Its replacement carries integrity hashes
 * and resolved specifiers rather than a widget-chosen path, so it is safe today —
 * but a substitution site that is safe only because of what currently flows through
 * it is a site that becomes unsafe the first time something else does.
 *
 * @param {object} options
 * @param {string} options.templatePath The document to splice into.
 * @param {object} options.imports The import map's `imports` object.
 * @param {object} options.integrity The import map's `integrity` object.
 * @param {string} options.script The complete script element, already composed by
 *   the caller. Composed there rather than here because the two documents differ in
 *   the one way that cannot be parameterised away: the harness needs a BLOCKING
 *   CLASSIC script, so its recorder is installed before any module on the page can
 *   run, and the frame needs a MODULE script, so it can import the agent at all.
 * @returns {string}
 */
function renderGeneratedPage({ templatePath, imports, integrity, script }) {
  const template = readFileSync(templatePath, 'utf8');
  const importMap = [
    '<script type="importmap">',
    JSON.stringify({ imports, integrity }, null, 2),
    '</script>',
  ].join('\n');

  if (!template.includes(IMPORT_MAP_MARKER) || !template.includes(GENERATED_SCRIPT_MARKER)) {
    throw new Error(`${templatePath} is missing one of its generation markers`);
  }
  return template
    .replace(IMPORT_MAP_MARKER, () => importMap)
    .replace(GENERATED_SCRIPT_MARKER, () => script);
}

/**
 * Build the isolated frame document.
 *
 * `hostOrigin` HAS NO DEFAULT AND THERE IS NO WILDCARD, which is `handOffPort`'s
 * discipline repeated at the other end of the same handshake. The value becomes the
 * one origin the frame agent will accept a capability-bearing port from, so a
 * default here would be a frame that accepts a port from whoever guessed the
 * default. Refused by throwing rather than by returning a code: this is a mistake in
 * the code that mounts a frame, discoverable before anything ships, and not a
 * runtime condition anyone must handle.
 *
 * The measured caveat above `renderHarnessPage` applies to this document's
 * integrity block unchanged — enforced on two of the three engines, and on none of
 * them as the guarantee. Install-time verification is the normative check.
 *
 * @param {object} [options]
 * @param {object} [options.imports]
 * @param {object} [options.integrity]
 * @param {string|null} [options.widgetUrl] The widget to mount once a port arrives,
 *   or `null` for a frame that boots its agent and mounts nothing.
 * @param {string} options.hostOrigin The one origin this frame accepts a port from.
 * @returns {string}
 */
export function renderFramePage({ imports, integrity, widgetUrl = null, hostOrigin } = {}) {
  if (typeof hostOrigin !== 'string' || hostOrigin.trim() === '') {
    throw new TypeError(
      'renderFramePage requires the origin this frame will accept a port from. A frame that ' +
        'accepted a port from anywhere would accept a capability from anywhere, and there is no ' +
        'default value for "who is allowed to hand me one".',
    );
  }

  const boot = FRAME_BOOT_SOURCE.replace('__WEBNUBS_AGENT_MODULE__', () =>
    JSON.stringify(FRAME_AGENT_MODULE),
  )
    .replace('__WEBNUBS_MINIMAL_HOST_MODULE__', () => JSON.stringify(MINIMAL_HOST_MODULE))
    .replace('__WEBNUBS_REGISTER_MODULE__', () => JSON.stringify(REGISTER_MODULE))
    .replace('__WEBNUBS_HOST_ORIGIN__', () => JSON.stringify(hostOrigin))
    .replace('__WEBNUBS_WIDGET_URL__', () => JSON.stringify(widgetUrl));

  return renderGeneratedPage({
    templatePath: FRAME_TEMPLATE,
    imports,
    integrity,
    script: ['<script type="module">', boot, '</script>'].join('\n'),
  });
}

/**
 * Build the harness page.
 *
 * Integrity covers the substrate and nothing else. Hashing the widget under test
 * would be circular — the suite would be verifying the file against a hash it
 * computed from that same file one second earlier, which proves nothing and reads
 * as though it proved something.
 *
 * Import-map integrity is defense in depth, not the guarantee (INTEGRITY-004,
 * INTEGRITY-005). An engine that does not implement it ignores the `integrity` key
 * with no parse error and loads the module anyway: it degrades silently, it does
 * not fail closed. The normative check is install-time verification, which happens
 * elsewhere.
 *
 * INTEGRITY-011 requires an integrity claim to name its enforcement point and its
 * absent-mechanism behaviour, so here is the measured one rather than the
 * advertised one. Corrupting this map's entry for the substrate and requiring the
 * import to fail, on 2026-08-13:
 *
 *   chromium (Chrome for Testing 151) — blocked, fails closed
 *   firefox  (153)                    — blocked, fails closed
 *   webkit   (26.5, Playwright 2336)  — LOADED ANYWAY
 *
 * WebKit received the corrupted map and executed the module regardless. Treat
 * import-map integrity as enforced on two of the three engines the project
 * supports and on none of them as the guarantee. Anything that would be unsafe if
 * this check did nothing is in the wrong layer.
 */
export function renderHarnessPage({ imports, integrity, widgetUrl = null } = {}) {
  // A BLOCKING CLASSIC SCRIPT, WHICH IS WHY THE ELEMENT IS COMPOSED HERE RATHER THAN
  // IN THE SHARED RENDERER. The recorder has to be installed before any module on
  // this page can run, and a module script is deferred. The frame's boot script is a
  // module for the opposite and equally forced reason — it imports the agent. That
  // one difference is the whole of what the two documents do not share.
  //
  // The substitution discipline this composition follows is argued at length above
  // `renderGeneratedPage`, and it holds for these two sites for the same reason it
  // holds for that function's two: the widget URL is chosen by the distribution.
  const instrumentation = [
    '<script>',
    INSTRUMENTATION_SOURCE.replace('__WEBNUBS_WIDGET_URL__', () =>
      JSON.stringify(widgetUrl),
    ).replace('__WEBNUBS_DEFINE_BINDING__', () => JSON.stringify(DEFINE_BINDING_NAME)),
    '</script>',
  ].join('\n');

  return renderGeneratedPage({
    templatePath: HARNESS_TEMPLATE,
    imports,
    integrity,
    script: instrumentation,
  });
}

/**
 * Send a file, optionally with headers only one route needs.
 *
 * `extraHeaders` EXISTS FOR ONE CALLER AND IS SPREAD LAST DELIBERATELY. The
 * application route attaches a content-security-policy, and it must be able to attach
 * it to whatever it serves rather than only to the file it recognises as a document:
 * any `.html` under a served root is a document the moment somebody navigates to it
 * directly, and a policy that covered only the entry point would be a policy with a
 * door in it. Spread last so a route that means to override `cache-control` can,
 * rather than silently having its value discarded — a caller that could be overruled
 * by the default would be a caller whose header is advice.
 *
 * @param {import('node:http').ServerResponse} response
 * @param {string} filePath
 * @param {Record<string, string>} [extraHeaders]
 */
function sendFile(response, filePath, extraHeaders = {}) {
  let body;
  try {
    if (!statSync(filePath).isFile()) return false;
    body = readFileSync(filePath);
  } catch {
    return false;
  }
  response.writeHead(200, {
    'content-type': contentTypeFor(filePath),
    'content-length': body.length,
    // The harness is short-lived and re-read constantly; a cached stale widget is
    // a debugging session nobody enjoys.
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  response.end(body);
  return true;
}

function sendText(response, status, text) {
  const body = Buffer.from(text, 'utf8');
  response.writeHead(status, {
    'content-type': 'text/plain; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
  });
  response.end(body);
}

/**
 * The bind addresses this server will accept without an explicit override.
 *
 * `localhost` is included because it is what a person types; it resolves to a
 * loopback address on any sane machine and to something else only on a machine
 * whose hosts file has already been tampered with, which is not a threat this
 * check can address.
 *
 * EXPORTED SO THE CONTROLS ITERATE THE REAL SET RATHER THAN A COPY OF IT. The
 * containment cases in test/server-containment.test.js run the accepted-authority
 * check against every address in here; a hand-copied list would keep passing after an
 * address was added and leave the new one untested, which is the shape of staleness
 * this package has already been bitten by twice.
 */
export const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', 'localhost']);

/** The environment variable that permits a non-loopback bind. */
export const ALLOW_REMOTE_ENV = 'WEBNUBS_CONFORMANCE_ALLOW_REMOTE';

/**
 * Refuse to bind anywhere but loopback, unless told to in so many words.
 *
 * This server exists to serve a widget under test, which means it serves the whole
 * sibling directory of a file the operator pointed it at — on their machine, with
 * their filesystem. A `--host 0.0.0.0` typed once to reach a devices lab publishes
 * that directory to the network, and nothing about the running process says so.
 * Path containment (`safeJoin`) bounds what can be read to the served roots; it
 * does not bound who can read it.
 *
 * So the default fails closed, and the override is an environment variable rather
 * than a flag: a flag is something a person passes by copying a command from a
 * README, and an environment variable is something they set on purpose. The error
 * names what would be exposed, because "invalid host" would send the reader to
 * this file to find out why.
 *
 * WHAT THIS BOUNDS, STATED AT THE WIDTH THE CODE ACTUALLY HOLDS IT (review finding
 * WR-06). A loopback bind bounds who can connect DIRECTLY. It does not bound who can
 * cause a connection. Any page in a browser on this machine can make requests to a
 * loopback listener through a hostname that resolves to loopback after a short
 * time-to-live, and the connection it makes is a direct one from this machine — the
 * bind sees nothing unusual. This docstring used to state the bound as though it
 * covered that case; the 2026-08-14 reproduction issued `Host:
 * widget-rebind.example.com:<port>` against a listener bound to `127.0.0.1` and got
 * 200 with the widget file's contents in the body.
 *
 * So the bound is split across three mechanisms and each is named for what it is:
 *
 *   - The BIND bounds direct connections to this machine. Normative, and this
 *     function is where it is enforced.
 *   - The HOST CHECK in the request listener below bounds requests a local browser can
 *     be induced to make under another name. Normative, fails closed on an absent
 *     header, and it is the answer to the rebinding vector rather than a mitigation
 *     of it. Responses carry no `Access-Control-Allow-Origin`, so a genuinely
 *     cross-origin `fetch` cannot read them — but a rebound hostname is same-origin by
 *     definition, which is exactly why the absent-`Origin` argument does not reach it.
 *   - The UNPREDICTABLE PORT (`port: 0`) and the ONE-RUN LIFETIME are MITIGATIONS.
 *     They are real and they are worth having, and neither is a bound: a mitigation
 *     raises the cost of an attempt, and this pair raises it substantially, but an
 *     attacker who guesses the port during the run is stopped by the two checks above
 *     and by nothing here.
 *
 * The host check is applied only when the bind is a loopback address. Under
 * `WEBNUBS_CONFORMANCE_ALLOW_REMOTE=1` the operator has said in so many words that
 * they are publishing this directory to a network, so keying the accepted authority to
 * the bind address would refuse every client the override exists to admit while
 * re-imposing an argument the operator has already declined.
 *
 * @param {string} host
 * @param {string|null} widgetRoot
 */
function assertBindIsPermitted(host, widgetRoot) {
  if (LOOPBACK_HOSTS.has(host)) return;
  if (process.env[ALLOW_REMOTE_ENV] === '1') return;
  throw new Error(
    `refusing to bind the conformance harness to "${host}": it is not a loopback address.\n` +
      'This server publishes the widget substrate, the bundled fixtures, and ' +
      (widgetRoot
        ? `everything in ${widgetRoot} — the directory holding the widget under test.\n`
        : 'the directory holding the widget under test.\n') +
      `Binding it to a routable address exposes those files to the network. If that is what ` +
      `you intend, set ${ALLOW_REMOTE_ENV}=1 in the environment. The conformance CLI never ` +
      'does this and offers no flag for it: a conformance run needs no listener beyond ' +
      'loopback, because the browser it drives is on the same machine.',
  );
}

/**
 * The base a request path is parsed against.
 *
 * A PARSING PLACEHOLDER, NOT AN ADDRESS, and that distinction is the whole of review
 * finding CR-02. Only `.pathname` is ever read from the parsed value, so nothing here
 * needs to name the host this server is bound to — and building it from the bind
 * address is what turned a configuration the package documents as permitted into a
 * process death. `LOOPBACK_HOSTS` lists `::1`, an IPv6 literal must be bracketed in a
 * URL, and `new URL(path, 'http://::1')` throws `TypeError: Invalid URL` synchronously
 * inside the `http` request listener: an uncaught exception, so the response never ends
 * and the process dies on its first request. An address family is not a parsing concern,
 * and making it one is the defect.
 *
 * `.invalid` is reserved by RFC 2606 and guaranteed never to resolve, so this name
 * cannot be dialled even if a later edit misuses the value rather than reading the path
 * off it.
 */
const REQUEST_PATH_PARSE_BASE = 'http://conformance.invalid';

/**
 * The host as it may appear inside a URL's authority.
 *
 * The returned `url` is an address a caller feeds to a browser driver as a base, so an
 * unbracketed IPv6 literal fails there — before the first request, and looking like a
 * driver problem rather than a harness one. A bare IPv4 address, a host name, and an
 * already-bracketed literal all pass through untouched: the condition is a colon in a
 * value that is not already bracketed, which only an IPv6 literal satisfies.
 *
 * @param {string} host
 * @returns {string}
 */
function authorityHost(host) {
  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
}

/**
 * Start the harness server.
 *
 * @param {object} [options]
 * @param {number} [options.port]
 * @param {string} [options.host] Loopback unless `WEBNUBS_CONFORMANCE_ALLOW_REMOTE=1`.
 * @param {string|null} [options.widget] Path on disk to the widget module under test.
 * @param {string|null} [options.widgetRoot] The distribution root to serve. Defaults
 *   to the widget module's own directory. Widen it only to a directory the operator
 *   named — two pinned builds of one widget sit in sibling version directories, so
 *   a run comparing them needs their common parent, and nothing more than that. A
 *   filesystem root is rejected outright, whatever the caller.
 * @param {string|null} [options.appRoot] A built application to publish under
 *   `/app/`, under a content-security-policy. THERE IS NO DEFAULT AND THERE MUST NOT
 *   BE ONE. A default pointing at this repository's studio harness would be a path
 *   from this working copy inside a package a third party installs from a registry:
 *   the listener would refuse to start on their machine, in their `npx` run, naming
 *   a directory that has never existed there. Absent, the route below serves a
 *   refusal naming the flag. Every containment rule the widget root gets applies
 *   here unchanged, because it is the same kind of thing — a directory named by an
 *   operator that this listener then publishes wholesale.
 * @returns {Promise<{url: string, port: number, close: () => Promise<void>, substrate: object}>}
 */
export function startServer({
  port = DEFAULT_PORT,
  host = DEFAULT_HOST,
  widget = null,
  widgetRoot: widgetRootOption = null,
  appRoot: appRootOption = null,
} = {}) {
  const substrate = resolveSubstrate();
  const substrateRoutes = substrateLookup(substrate.packages);

  const widgetPath = widget ? resolve(widget) : null;
  if (widgetPath && !existsSync(widgetPath)) {
    throw new Error(`widget module not found: ${widgetPath}`);
  }
  // A directory is served, not just the file, so a widget that splits itself across
  // relative imports loads the same way it would from a CDN.
  const suppliedRoot = widgetPath
    ? widgetRootOption
      ? resolve(widgetRootOption)
      : dirname(widgetPath)
    : null;

  // THE BOUND IS MEASURED ON WHAT THE LISTENER PUBLISHES (review finding WR-01).
  //
  // The bound below exists to limit what this listener publishes. What it publishes is
  // whatever `safeJoin` resolves — that function resolves both the root and the target
  // to real paths, because a read follows links and a lexical check does not. So a
  // bound computed on an unresolved path is a bound on a different question: the value
  // checked and the value served were two values, and only one of them was ever
  // inspected. Resolving here makes them one value, which is the whole of the change.
  //
  // A DIFFERENCE BETWEEN THE TWO FORMS IS THE ORDINARY CASE, NOT A SUSPICIOUS ONE, and
  // that constraint is what stops this from being a refusal. On macOS the operating
  // system's temporary directory is itself reached through a platform link (`/var` →
  // `/private/var`), so a fix that treated a resolution difference as grounds for
  // refusing would break every run under a temporary directory rather than failing
  // visibly in one case. It is the same reason `safeJoin` resolves both of its sides
  // rather than one.
  //
  // Both forms are kept. Every message names the path the caller supplied, because a
  // caller cannot act on a message about a directory they never named; the resolved
  // form is named ADDITIONALLY, and only when the two differ, because a message that
  // always explains a distinction that usually does not exist trains its reader to
  // skip it.
  let resolvedWidgetPath = null;
  let widgetRoot = null;
  if (widgetPath) {
    resolvedWidgetPath = realPathOrRefuse(widgetPath, 'the widget module');
    widgetRoot = realPathOrRefuse(suppliedRoot, 'the widget root');
  }
  /** The clause naming the directory that would have been published, when it differs. */
  const publishedNote =
    widgetRoot && widgetRoot !== suppliedRoot
      ? `\nThe root you named resolves to ${widgetRoot}, and that is the directory that ` +
        'would have been published — the bound is measured against it, because it is what ' +
        'the listener reads from.\n'
      : '\n';

  // A served root with nothing above it is refused here and not only in the CLI,
  // because this function is exported: `@webnubs/conformance/server` is a public
  // entry point, so the bundled binary is not the only way to reach `safeJoin`. A
  // filesystem root makes containment vacuous rather than false — every path is
  // "inside" it, so the check below would pass while the listener served the machine.
  if (widgetRoot && dirname(widgetRoot) === widgetRoot) {
    throw new Error(
      `refusing to serve ${suppliedRoot} as the widget root: it is a filesystem root.\n` +
        publishedNote +
        'Every file the running user can read is under it, so serving it publishes all ' +
        'of them to this listener for the life of the run. Path containment cannot bound ' +
        'a root that contains everything. Pass the directory holding the widget, or the ' +
        'common parent of the pinned builds being compared.',
    );
  }
  // The distance bound, enforced here as well as in the CLI and for the same reason
  // the filesystem-root pair above is: a command line explains an argument mistake to a
  // person, and a server refuses a precondition to a caller, and they have different
  // callers. A home directory passes the root check above — it is real, non-empty, and
  // not a root — while still containing every file the running user can read. The bound
  // is imported rather than spelled twice, so the CLI and this cannot drift apart.
  if (widgetRoot && resolvedWidgetPath) {
    const widgetDir = dirname(resolvedWidgetPath);
    const levelsAbove = widgetDir.split(sep).length - widgetRoot.split(sep).length;
    if (levelsAbove > MAX_LEVELS_ABOVE_WIDGET) {
      throw new Error(
        `refusing to serve ${suppliedRoot} as the widget root: it is ${levelsAbove} levels ` +
          `above ${dirname(widgetPath)}, the directory holding ${widgetPath}, and the limit ` +
          `is ${MAX_LEVELS_ABOVE_WIDGET}.\n` +
          publishedNote +
          (widgetDir === dirname(widgetPath)
            ? ''
            : `The widget module resolves to ${resolvedWidgetPath}, so the distance is ` +
              `measured from ${widgetDir}.\n`) +
          'Everything under the root is published to this listener for the life of the run, ' +
          'so a root the caller did not name publishes files the caller did not name — a ' +
          'home directory is the ordinary case and it is not a filesystem root, so the root ' +
          'check does not catch it. One level is allowed because two pinned builds of one ' +
          'widget sit in sibling version directories under one parent; nothing wider is.',
      );
    }
  }
  if (
    widgetRoot &&
    !safeJoin(widgetRoot, `/${relative(widgetRoot, resolvedWidgetPath).split(sep).join('/')}`)
  ) {
    throw new Error(
      `the widget module ${widgetPath} is not inside the served root ${suppliedRoot}.` +
        publishedNote,
    );
  }
  const widgetUrl = resolvedWidgetPath
    ? WIDGET_PREFIX + relative(widgetRoot, resolvedWidgetPath).split(sep).join('/')
    : null;

  // THE APPLICATION ROOT GETS THE SAME TWO REFUSALS THE WIDGET ROOT GETS, AND THE
  // REPETITION IS THE POINT. It is published wholesale to this listener for the life
  // of the run, exactly as the widget root is, so "everything the running user can
  // read" is the same exposure reached through a different flag. Resolved to a real
  // path first, for `safeJoin`'s reason: a read follows links and a lexical check does
  // not, so a bound computed on an unresolved path bounds a different question from
  // the one the reads ask. The distance bound has no analogue here — it is measured
  // from a widget module, and an application root names no file — so a directory that
  // exists, is not a filesystem root, and contains an entry document is the whole of
  // what is checked.
  const suppliedAppRoot = appRootOption ? resolve(appRootOption) : null;
  const appRoot = suppliedAppRoot
    ? realPathOrRefuse(suppliedAppRoot, 'the application root')
    : null;
  if (appRoot && dirname(appRoot) === appRoot) {
    throw new Error(
      `refusing to serve ${suppliedAppRoot} as the application root: it is a filesystem root.\n` +
        'Every file the running user can read is under it, so serving it publishes all of ' +
        'them to this listener for the life of the run. Path containment cannot bound a root ' +
        'that contains everything. Pass the build output directory of the application.',
    );
  }
  // AN ENTRY DOCUMENT IS REQUIRED AT START RATHER THAN DISCOVERED AT REQUEST TIME, and
  // that ordering is what stops the whole policy gate passing vacuously. A root that
  // was never built serves a 404 for its document; a driver navigating to it collects
  // no policy violations, because nothing ran — and an empty violation list is exactly
  // what the gate is looking for. So an application root with no `index.html` is a
  // refusal here, before a listener exists, rather than an empty page later.
  if (appRoot && !existsSync(join(appRoot, 'index.html'))) {
    throw new Error(
      `refusing to serve ${suppliedAppRoot} as the application root: it has no index.html.\n` +
        'That is the document a browsing context loads, and without it this route serves ' +
        'nothing a policy could apply to — a driver would navigate, get a 404, observe no ' +
        'policy violations because no code ran, and report the empty result as a pass. ' +
        'Build the application first.',
    );
  }

  // After the widget root is known, so the refusal can name the directory that
  // would have been published rather than describing the class of thing.
  assertBindIsPermitted(host, widgetRoot);

  // THE AUTHORITIES THIS LISTENER ANSWERS TO, AND WHY THE SET STARTS EMPTY.
  //
  // It cannot be built before `listen` resolves: with `port: 0` the operating system
  // picks the port, and the port is half of an authority. Starting empty rather than
  // unset is the fail-closed shape — an empty set matches nothing, so a request that
  // somehow arrived before the listener was bound is refused rather than admitted by a
  // check that had not been configured yet.
  //
  // Applied only for a loopback bind. See `assertBindIsPermitted` above for why the
  // remote override switches it off rather than narrowing it.
  const boundsRequestsByAuthority = LOOPBACK_HOSTS.has(host);
  /** @type {Set<string>} Lowercased `authority:port`, for `Host` comparison. */
  const acceptedAuthorities = new Set();

  /**
   * This listener's own origin, as a page loaded from it reports `location.origin`.
   *
   * NULL UNTIL `listen` RESOLVES, FOR THE SAME REASON `acceptedAuthorities` STARTS
   * EMPTY: with `port: 0` the operating system picks the port, and an origin without
   * a port is not an origin. The frame route refuses while it is null rather than
   * serving a document with a guessed value in it, which is the fail-closed shape —
   * the guessed value would become the one origin a frame accepts a capability from.
   *
   * @type {string|null}
   */
  let boundOrigin = null;

  const server = createServer((request, response) => {
    // BEFORE THE PATH IS PARSED AND BEFORE ANYTHING IS SERVED (review finding WR-06).
    // A refusal that ran after route selection would be a refusal that had already
    // done the work, and the ordering is the only reason this is cheap.
    //
    // A MISSING HEADER IS REFUSED RATHER THAN DEFAULTED. HTTP/1.1 requires `Host`, so
    // its absence is not an ordinary client; defaulting it to the bound authority would
    // mean the one request shape that carries no claim about where it was addressed is
    // the one shape that passes unexamined.
    //
    // Lowercased on both sides because a host name is case-insensitive and only the
    // header's NAME is normalised by the parser, not its value.
    if (boundsRequestsByAuthority) {
      const addressedTo = String(request.headers.host ?? '').toLowerCase();
      if (!acceptedAuthorities.has(addressedTo)) {
        // THE ACCEPTED AUTHORITY IS DELIBERATELY NOT IN THE BODY. A refusal that tells
        // the caller what to send instead is a refusal that teaches around itself, and
        // the port is the one part of this listener an attacker has to guess.
        sendText(
          response,
          403,
          'the conformance harness answers only requests addressed to its own loopback origin',
        );
        return;
      }
    }

    const requestPath = new URL(request.url ?? '/', REQUEST_PATH_PARSE_BASE).pathname;

    if (requestPath === '/' || requestPath === HARNESS_PATH) {
      const page = Buffer.from(
        renderHarnessPage({
          imports: substrate.imports,
          integrity: substrate.integrity,
          widgetUrl,
        }),
        'utf8',
      );
      response.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'content-length': page.length,
        'cache-control': 'no-store',
      });
      response.end(page);
      return;
    }

    if (requestPath === FRAME_PATH) {
      // THE FRAME'S HOST ORIGIN IS THE AUTHORITY THIS REQUEST WAS ADDRESSED TO, WHICH
      // IS ALREADY IN A CLOSED SET BY THE TIME THIS LINE RUNS. The check at the top of
      // this handler admits only an authority in `acceptedAuthorities`, so the header
      // is not an attacker's choice of value — it is a choice among the three spellings
      // of this listener's own origin. Taking it from the header rather than from the
      // bound address is what makes the value CORRECT rather than merely safe: a frame
      // is a subresource of the embedder, so its request carries the embedder's
      // authority, and `http://localhost:p` and `http://127.0.0.1:p` are different
      // origins that this server answers to both of. A frame told the wrong one of the
      // two would refuse the port its own embedder handed it.
      //
      // Under `WEBNUBS_CONFORMANCE_ALLOW_REMOTE=1` the header is NOT validated, so the
      // bound origin is used instead. That is fail-closed in the direction that
      // matters: an unvalidated header would let a caller name the origin a frame
      // accepts a capability-bearing port from.
      const frameHostOrigin = boundsRequestsByAuthority
        ? `http://${String(request.headers.host).toLowerCase()}`
        : boundOrigin;

      if (frameHostOrigin === null) {
        sendText(
          response,
          503,
          'the conformance harness cannot render its isolation frame before it knows its own ' +
            'origin, and it will not guess one: the value becomes the single origin that frame ' +
            'accepts a host-services port from',
        );
        return;
      }

      const page = Buffer.from(
        renderFramePage({
          imports: substrate.imports,
          integrity: substrate.integrity,
          widgetUrl,
          hostOrigin: frameHostOrigin,
        }),
        'utf8',
      );
      response.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'content-length': page.length,
        'cache-control': 'no-store',
      });
      response.end(page);
      return;
    }

    if (requestPath.startsWith(SUBSTRATE_PREFIX)) {
      for (const pkg of substrateRoutes) {
        if (!requestPath.startsWith(pkg.urlBase)) continue;
        const target = safeJoin(pkg.root, requestPath.slice(pkg.urlBase.length - 1));
        if (target && sendFile(response, target)) return;
        break;
      }
      sendText(response, 404, `no such substrate module: ${requestPath}`);
      return;
    }

    if (requestPath.startsWith(FIXTURES_PREFIX)) {
      const target = safeJoin(FIXTURES_ROOT, requestPath.slice(FIXTURES_PREFIX.length - 1));
      if (target && sendFile(response, target)) return;
      sendText(response, 404, `no such fixture: ${requestPath}`);
      return;
    }

    if (requestPath.startsWith(HOST_PREFIX)) {
      const target = safeJoin(HOST_ROOT, requestPath.slice(HOST_PREFIX.length - 1));
      if (target && sendFile(response, target)) return;
      sendText(response, 404, `no such host module: ${requestPath}`);
      return;
    }

    // THE APPLICATION ROUTE. Every response it makes carries the policy — see
    // `APP_CONTENT_SECURITY_POLICY` above for what the header is for and why the spec
    // spells it a second time rather than importing it.
    if (requestPath === '/app' || requestPath.startsWith(APP_PREFIX)) {
      if (!appRoot) {
        sendText(
          response,
          404,
          'this server was started without an application root. Pass --app-root <dir> to ' +
            'publish a built application under /app/.',
        );
        return;
      }
      // REDIRECTED RATHER THAN SERVED. The application is built with a relative base,
      // so its document resolves `./assets/x.js` against its own directory — which at
      // `/app` is the origin root and at `/app/` is the application. Serving the
      // document at both would make one of the two a page that loads, renders nothing,
      // and reports no policy violation because no script ever ran.
      if (requestPath === '/app') {
        response.writeHead(308, { location: APP_PREFIX, 'content-length': 0 });
        response.end();
        return;
      }
      const withinApp = requestPath.slice(APP_PREFIX.length - 1);
      const target = safeJoin(appRoot, withinApp === '/' ? '/index.html' : withinApp);
      if (
        target &&
        sendFile(response, target, { 'content-security-policy': APP_CONTENT_SECURITY_POLICY })
      ) {
        return;
      }
      sendText(response, 404, `no such application file: ${requestPath}`);
      return;
    }

    if (requestPath.startsWith(WIDGET_PREFIX)) {
      if (!widgetRoot) {
        sendText(response, 404, 'this server was started without a widget under test');
        return;
      }
      const target = safeJoin(widgetRoot, requestPath.slice(WIDGET_PREFIX.length - 1));
      if (target && sendFile(response, target)) return;
      sendText(response, 404, `no such widget file: ${requestPath}`);
      return;
    }

    sendText(response, 404, `not served by the conformance harness: ${requestPath}`);
  });

  return new Promise((resolvePromise, rejectPromise) => {
    server.once('error', rejectPromise);
    server.listen(port, host, () => {
      server.removeListener('error', rejectPromise);
      const actualPort = server.address().port;

      // THREE SPELLINGS OF ONE ORIGIN, AT THE PORT THAT WAS ACTUALLY ASSIGNED.
      //
      // The host the caller named, because that is what the URL reported below carries
      // and therefore what a browser driven against it will send. The address the
      // listener actually bound, because `host: 'localhost'` binds to `127.0.0.1` or
      // `::1` and a client that dialled the literal is addressing the same listener.
      // And `localhost` itself, because it is the name the suite's own traffic may
      // carry and refusing it would break the run this check exists to protect.
      //
      // Bracketed through `authorityHost` rather than by repeating the rule, so the
      // accepted authority and the reported one cannot drift: an unbracketed `::1:port`
      // would be refused here while being handed out as the base URL below, and the
      // failure would look like a containment bug rather than a formatting one.
      for (const spelling of [host, server.address().address, 'localhost']) {
        acceptedAuthorities.add(`${authorityHost(spelling)}:${actualPort}`.toLowerCase());
      }

      // The same string the URL below carries, built from the same two pieces rather
      // than reassembled, so the origin a frame is told and the origin a caller
      // navigates to cannot be two values.
      boundOrigin = `http://${authorityHost(host)}:${actualPort}`;

      resolvePromise({
        url: boundOrigin,
        port: actualPort,
        substrate,
        // BOUNDED AT THE SOURCE, BECAUSE `http.Server.close` ON ITS OWN IS NOT BOUNDED
        // AT ALL (review finding WR-01). `close` stops the listener and waits for every
        // connection with a request in flight, and a socket that opened a request and
        // never finished sending it holds one open indefinitely.
        //
        // MEASURED ON NODE 24.19.0 RATHER THAN REASONED ABOUT, against this listener,
        // with one socket that sent `GET /harness.html HTTP/1.1\r\nHost: …\r\n` and
        // then no terminating blank line:
        //
        //     as shipped, without the line below   still pending at 330,000 ms
        //     with it                                        resolved in ~1 ms
        //
        // The review that raised this expected Node's own `headersTimeout` (60,000 ms)
        // to reap the socket eventually. It does not, and the reason is worth writing
        // down because it makes the wait unbounded rather than merely long: `close()`
        // clears the connections-checking interval that enforces `headersTimeout` and
        // `requestTimeout`, so calling `close` is what switches off the only mechanism
        // that would have reaped the connection `close` is waiting for. There is no
        // later timeout to fall back on.
        //
        // `closeAllConnections` AFTER `close`, NOT BEFORE. `close` stops the listener
        // first, so a connection accepted between the two calls cannot exist; the
        // reverse order leaves that race open. Destroying an in-flight request is the
        // correct disposition here and not a loss: every caller reaches this after it
        // has finished with the server, and the alternative on offer is not a completed
        // response but a process that never ends.
        close: () =>
          new Promise((done, fail) => {
            server.close((error) => (error ? fail(error) : done()));
            server.closeAllConnections();
          }),
      });
    });
  });
}

const invokedDirectly =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  const { values } = parseArgs({
    options: {
      port: { type: 'string' },
      host: { type: 'string' },
      widget: { type: 'string' },
      // NAMED ON THE COMMAND LINE, WITH NO DEFAULT. See `startServer`'s docstring: a
      // default would be a path from one working copy baked into a package installed
      // from a registry. The caller that passes it here is playwright.config.js, which
      // resolves it relative to this package and omits the flag when the directory does
      // not exist — so a third party's `npx` run starts a listener that serves
      // everything except an application nobody asked for.
      'app-root': { type: 'string' },
    },
  });

  const started = await startServer({
    port: values.port ? Number(values.port) : DEFAULT_PORT,
    host: values.host ?? DEFAULT_HOST,
    widget: values.widget ?? null,
    appRoot: values['app-root'] ?? null,
  });

  const versions = started.substrate.packages
    .map((pkg) => `${pkg.specifier}@${pkg.version}`)
    .join(', ');
  console.log(`conformance harness listening on ${started.url}${HARNESS_PATH}`);
  console.log(`substrate served from the installed catalog resolution: ${versions}`);
  console.log(
    `import map integrity entries: ${Object.keys(started.substrate.integrity).length} substrate modules`,
  );
  // Logged whether or not a root was given, and the absent case says so in words. A
  // line that appeared only when the flag was passed would leave "did my --app-root
  // reach the listener?" answerable only by making a request.
  console.log(
    values['app-root']
      ? `application served at ${started.url}${APP_PATH} from ${values['app-root']}, ` +
          'under a content-security-policy'
      : 'no application root given (--app-root); /app/ will refuse',
  );
}
