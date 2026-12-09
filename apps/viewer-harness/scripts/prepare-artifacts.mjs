// The install step, as a script: put the widget modules and their substrate where this page
// can serve them, and write down what was installed.
//
// ── WHY THIS EXISTS AT ALL, RATHER THAN THE PAGE IMPORTING THE WIDGET ──
//
// A viewer does not import a widget. It fetches bytes from a configured origin, digests
// them, compares the digest against the install record, and only then imports what it
// verified. Every one of those steps needs the widget to be an ARTIFACT ON A SERVER rather
// than a module in this application's graph — so this script produces the artifact, and the
// page treats it exactly as it would treat one on a CDN.
//
// ── THE SHARED RUNTIME IS SUPPLIED BY THE HOST, WHICH IS THE WHOLE OF MODULE-001 ──
//
// A widget module externalises `lit`, `@webnubs/widget-base` and `@webnubs/markdown`, so ten
// widgets on a page carry one copy of each rather than ten. That is only true if the host
// supplies them, and an import map is the mechanism. This script builds one file per
// specifier into `public/vendor/`; `index.html` maps the specifiers onto those files; the
// widget's bare imports then resolve inside the blob-imported module, which the original
// spike established works only from a TOP-LEVEL `imports` entry and never from a `scopes`
// one.
//
// TWO WIDGET MODULES ARE INSTALLED RATHER THAN ONE, and that is the smallest arrangement in
// which the property above is OBSERVABLE rather than merely asserted: with one module on the
// page, one copy of the shared runtime and a copy per widget are the same page. Two
// independently built modules resolving the same specifiers through the same map are not.
//
// Every entry is built in ONE Rollup pass on purpose. Shared code between them is hoisted
// into a shared chunk and exists once, so the page has one `ReactiveElement` identity —
// independent builds would produce a copy each, all of which satisfy every version range and
// still break `instanceof`.
//
// ── THE THREE NON-`lit` LIT SPECIFIERS ARE RESOLVED FROM INSIDE `lit` ITSELF ──
//
// `packages/conformance/src/server.js` established this and the reason carries unchanged:
// resolving them independently can produce a second copy of the substrate that satisfies
// every version range. Resolving them from `lit`'s own location guarantees the exact
// module graph `lit` itself loads, and resolving them under browser conditions
// (`scripts/browser-entry.mjs`) picks the build a browser loads, not Node's (F-93).
//
// ── THIS HOST BUNDLES `@webnubs/markdown` FROM SOURCE, AND THAT IS NOT THE BUG IT LOOKS
//    LIKE ──
//
// `packages/conformance/src/server.js` SERVES `packages/markdown/dist/*`, because it picks
// the `browser` export condition. This script resolves with `import.meta.resolve`, which
// runs in Node and therefore picks `default` — `packages/markdown/src/*`. A reader who knows
// the conformance suite serves `dist` will read that as a mistake, so: it is the right
// answer for THIS host. Every row here is bundled rather than re-served, so resolving to
// source lets the one Rollup pass inline the parser's nine runtime dependencies and hoist
// what `parse` and `tiers` share — which is what makes each vendor file self-contained, with
// no bare import left in it for a browser to fail on. Re-serving `dist` would put its own
// relative sibling imports into `public/vendor/` under names this table does not know.
//
// ── THIS APPLICATION IS NOT A MODEL FOR INSTALL-TIME VERIFICATION ──
//
// Recorded here as well as in `index.html` because this is the script that decides what
// lands in `public/vendor/`, and a reader who wants to copy the mechanism starts here.
//
// Nothing this script writes is verified against a manifest, and it does not need to be:
// every row is built from workspace source in one Rollup pass, so no byte in
// `public/vendor/` came from anywhere this repository does not already review. The absence
// of a hash check is a property of a demonstration harness in its own repository.
//
// A REAL HOST SUPPLIES MODULES IT DID NOT BUILD, AND THE OBLIGATION IS NORMATIVE:
// `INTEGRITY-001`, `INTEGRITY-002`, `INTEGRITY-003` (`spec/protocol/03-module-topology.md`
// §8.1) — verify the supplied bytes against the manifest before install, reject and report
// a mismatch, and reject an unimplemented hash algorithm rather than proceeding unverified.
// Install-time and server-side is the only tier that fails closed. This repository
// implements none of it; `packages/viewer/src/integrity.js` verifies at LOAD time in the
// browser, which is a different check for a different moment and does not discharge these
// three. Do not read this script as evidence the problem is solved.
//
// ── THE MATHS ENTRY POINT IS NOT BUILT, BECAUSE `src/config.js` DOES NOT LIST IT ──
//
// The loop below has no opinion about which rows exist; the table does. Maths is ~359 kB and
// a host that wants it opts in, so this one does not, and `test/config.test.js` asserts the
// absence in both the table and the import map.
//
// ── NOTHING HERE IS A HASH THIS PAGE INVENTED ──
//
// The digest is computed from the bytes that are written, at the moment they are written,
// and the page reads it back over the network. A digest typed into source is a digest
// somebody has to remember to update.

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

import { browserEntry } from './browser-entry.mjs';

import {
  DECK_IMAGE_PATH,
  HOST_PROVIDED_MODULES,
  INSTALL_RECORD_PATH,
  VENDOR_DIR,
  WIDGET_MODULES,
} from '../src/config.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(HERE, '..');
const PUBLIC_ROOT = join(APP_ROOT, 'public');
const WORKSPACE_ROOT = resolve(APP_ROOT, '../..');

/**
 * What each configured module is built from, and the name an administrator installed it
 * under.
 *
 * ── THE TITLE LIVES IN THE INSTALL RECORD AND NOT IN THE CONTENT ENVELOPE ──
 *
 * That is a gap rather than a preference: the published envelope's widget entry is
 * `additionalProperties: false` over four keys and has nowhere for a per-widget title. The
 * over-budget notice names a widget from this record, and a widget the record does not name
 * gets a generic phrase. Recorded as D4-8 in phase 4's deferred items.
 *
 * ── THE SOURCE PATH IS AN INSTALL-TIME FACT AND STAYS ON THE INSTALL-TIME SIDE ──
 *
 * `src/config.js` names each module by the path this page SERVES it from, which is the only
 * half a browser has any business knowing. Where the artifact was built is this script's
 * business alone, so it is keyed here by the same name rather than carried into a module the
 * page ships. The two cannot silently disagree: a configured module with no row here is
 * refused below by name.
 *
 * @type {Map<string, {dist: string, title: string, packageName: string}>}
 */
const INSTALLABLE = new Map([
  [
    'mcq',
    {
      dist: join(WORKSPACE_ROOT, 'widgets/mcq/dist/webnubs-widget-mcq.js'),
      title: 'Multiple choice question',
      packageName: '@webnubs/widget-mcq',
    },
  ],
  [
    'flashcard',
    {
      dist: join(WORKSPACE_ROOT, 'widgets/flashcard/dist/webnubs-widget-flashcard.js'),
      title: 'Flashcard deck',
      packageName: '@webnubs/widget-flashcard',
    },
  ],
  [
    // THE ONE ROW WHOSE `dist` IS A SOURCE FILE, AND THE EXCEPTION IS THE PROBE'S OWN
    // PROPERTY RATHER THAN A SHORTCUT TAKEN HERE. The probe imports nothing — asserted over
    // its shipped bytes by `packages/conformance/test/host-probe-shape.test.js` — so there
    // is no graph to bundle and a build step would emit a byte-identical copy. Naming the
    // fixture directly also means the bytes this page installs are the bytes the conformance
    // package publishes, with nothing in between that could drift.
    //
    // `packageName` names the package the file belongs to, which is what the missing-build
    // error message uses. That message cannot fire for this row — the file is committed, not
    // built — and the field is filled in rather than left out so the map has no special case.
    'host-probe',
    {
      dist: join(
        WORKSPACE_ROOT,
        'packages/conformance/fixtures/host-probe/grout-host-probe.js',
      ),
      title: 'Grout host conformance probe',
      packageName: '@webnubs/conformance',
    },
  ],
]);

/**
 * Build the shared runtime this page publishes, as one file per specifier.
 *
 * @returns {Promise<void>}
 */
async function buildHostProvidedModules() {
  const litEntry = fileURLToPath(import.meta.resolve('lit'));

  /** @type {Record<string, string>} */
  const entry = {};
  /** @type {Array<{find: RegExp, replacement: string}>} */
  const alias = [];
  for (const module of HOST_PROVIDED_MODULES) {
    const stem = module.file.replace(/\.js$/, () => '');
    // Lit's parts from Lit's own location, under BROWSER conditions: resolving them with Node's
    // require applied the `node` condition, which shipped @lit/reactive-element's node build and
    // its DOM shim (F-93).
    const resolved =
      module.resolvedFrom === 'lit'
        ? browserEntry(module.specifier, litEntry)
        : fileURLToPath(import.meta.resolve(module.specifier));
    entry[stem] = resolved;
    // EVERY INTERNAL IMPORT IS PINNED TO THE SAME FILE THE ENTRY POINTS AT, and this is a
    // measured correction rather than belt-and-braces. Without it the bundler resolved
    // `@lit/reactive-element` twice — once from this script and once from inside
    // `lit-element`, through two different store paths — and emitted TWO `ReactiveElement`
    // classes: one in the `@lit/reactive-element` entry and one in the chunk `lit` and
    // `lit-element` share. Both satisfy every version range, both look right, and
    // `instanceof` is false across them, which is precisely the failure MODULE-001 exists
    // to prevent and the failure this whole import map exists to demonstrate the absence
    // of. Anchored on both ends, so `lit` does not also match `lit-html`.
    //
    // EMITTED FOR EVERY ROW, INCLUDING THE ONES THAT DO NOT NEED IT, AND THAT IS A CHOICE.
    // The Markdown rows carry no class identity, and `src/parse.js` reaches its tier table
    // through a RELATIVE sibling import that no alias participates in — so a duplicate
    // resolution there would be a wasted byte rather than a broken `instanceof`, and the
    // alias buys nothing. It is emitted anyway so the loop has no special case: a
    // conditional here would mean the next row's author has to know which kind of member
    // theirs is, and the cost of getting the substrate branch wrong is the failure this
    // whole file exists to prevent. Uniformity is cheaper than that judgement call.
    alias.push({
      find: new RegExp(`^${module.specifier.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)}$`),
      replacement: resolved,
    });
  }

  await build({
    root: APP_ROOT,
    // THE APPLICATION'S OWN `vite.config.js` IS NOT READ HERE. It names the two pages as
    // `rollupOptions.input`, and merged into this build that input replaced `lib.entry`: the
    // step built the pages into `vendor/`, emptied everything else out of it, and exited 0.
    // Every option this build needs is written below.
    configFile: false,
    logLevel: 'warn',
    // The output directory is INSIDE the public directory, which is the arrangement Vite
    // warns about — a public directory it would otherwise copy verbatim. Nothing is being
    // copied here; this build is what fills that directory. `false` says so.
    publicDir: false,
    resolve: { alias },
    build: {
      target: 'es2022',
      outDir: join(PUBLIC_ROOT, VENDOR_DIR),
      emptyOutDir: true,
      // NOT MINIFIED, AND THAT IS THE POINT OF A HARNESS. This page exists so a person can
      // open it and look at what happened; a minified substrate makes every stack trace on
      // it useless, and nothing about a demonstration page needs the bytes.
      minify: false,
      sourcemap: true,
      lib: { entry, formats: ['es'] },
      rollupOptions: {
        // Nothing is external. This IS the layer that supplies the shared runtime, so there
        // is nobody above it to supply anything.
        external: [],
        output: {
          entryFileNames: '[name].js',
          chunkFileNames: 'shared-[name].js',
        },
      },
    },
  });
}

/**
 * Copy one built widget module in and digest the bytes that were written.
 *
 * ONE MISSING BUILD IS REFUSED RATHER THAN SKIPPED, and with two widgets installed that
 * matters more than it did with one. A page published without a module serves mount points
 * that all refuse, which looks exactly like an integrity failure — the most expensive
 * possible way to discover that a build step did not run — and a page published with ONE of
 * two modules looks like a page where one widget is broken, which is worse: it looks like a
 * defect in the widget rather than in the run that installed it.
 *
 * @param {{name: string, path: string}} module One row of `WIDGET_MODULES`.
 * @returns {{path: string, integrity: string, title: string}} The install record entry.
 */
function installWidget(module) {
  const source = INSTALLABLE.get(module.name);
  if (source === undefined) {
    throw new Error(
      `src/config.js configures a widget module named "${module.name}" and this script has ` +
        'no row for it, so there is nothing to install and nothing to digest. Add a row to ' +
        'INSTALLABLE naming the built artifact and the name it is installed under.',
    );
  }

  if (!existsSync(source.dist)) {
    throw new Error(
      `there is no built widget module at ${source.dist}.\n` +
        `Run \`pnpm --filter ${source.packageName} build\` first, or run this through ` +
        '`pnpm build`, whose task graph builds a package’s dependencies before the package.',
    );
  }

  const target = join(PUBLIC_ROOT, module.path);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source.dist, target);

  // Digested from the bytes that were just written rather than from the source they were
  // copied from, so the record describes what this page will actually serve.
  const bytes = readFileSync(target);
  const integrity = `sha256-${createHash('sha256').update(bytes).digest('hex')}`;

  return { path: module.path, integrity, title: source.title };
}

/**
 * Install every configured module and write the record of having installed them.
 *
 * @returns {void}
 */
function installWidgets() {
  const modules = WIDGET_MODULES.map((module) => installWidget(module));

  writeFileSync(
    join(PUBLIC_ROOT, INSTALL_RECORD_PATH),
    `${JSON.stringify(
      {
        $comment:
          'The install record: what an administrator deliberately installed, keyed by the ' +
          'digest of the bytes. Written by scripts/prepare-artifacts.mjs. Do not edit.',
        modules,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
}

/**
 * Put the deck's one image where this page can serve it.
 *
 * A COPY RATHER THAN A FILE LEFT IN `public/`, because `public/` is rebuilt from scratch on
 * every run — see below for why. The address the content names is derived from the page's
 * own at boot, so this file and that address agree through `DECK_IMAGE_PATH` and nowhere
 * else.
 *
 * @returns {void}
 */
function installDeckImage() {
  // THE SOURCE PATH AND THE SERVED PATH ARE THE SAME STRING, deliberately: `media/` at the
  // application root is what `media/` under the published document holds, so there is one
  // constant rather than a pair that can drift.
  const source = join(APP_ROOT, DECK_IMAGE_PATH);
  if (!existsSync(source)) {
    throw new Error(
      `there is no image at ${source}. The deck's card that carries one would render the ` +
        'image-unavailable line instead, which is a real state of the widget and not the ' +
        'one this page is published to show.',
    );
  }

  const target = join(PUBLIC_ROOT, DECK_IMAGE_PATH);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
}

// `public/` is rebuilt from scratch every time. A stale widget beside a fresh install record
// is a digest mismatch on a page whose whole subject is digest verification.
rmSync(PUBLIC_ROOT, { recursive: true, force: true });
mkdirSync(PUBLIC_ROOT, { recursive: true });

await buildHostProvidedModules();
installWidgets();
installDeckImage();

process.stdout.write(
  `viewer-harness: installed ${WIDGET_MODULES.map((module) => module.path).join(', ')} and ` +
    `${HOST_PROVIDED_MODULES.length} host-provided modules under public/${VENDOR_DIR}/\n`,
);
