#!/usr/bin/env node
// The third and last CONF-01 boundary check, and the only one that corresponds
// directly to the promise.
//
// CLAUDE.md states the boundary as a test: `npx @webnubs/conformance ./their-widget.js`
// passes with zero files from this repository present in their project. The other
// two checks approximate it. `gate:boundary-depcruise` reads source imports and
// cannot see a dependency nothing imports yet. `gate:boundary-why` reads the
// manifest and the resolved workspace tree and cannot see what the *published*
// artefact resolves to on a machine that has no workspace. This one packs the
// package, installs it somewhere else entirely, and runs it — so it is the only one
// that would catch a leak arriving through a transitive dependency's peer
// requirement, and the only one that would notice a file the manifest forgot to
// ship.
//
// IT IS ALSO THE SLOWEST AND WILL BE TEMPTING TO SKIP. Do not. It is the check that
// fails when the boundary breaks in the way nothing else sees, and a boundary
// verified by three cheap checks that all read the same repository is a boundary
// verified once.
//
// The widget it runs against is generated here, from scratch, and uses no framework
// at all — a plain platform element with an open shadow root and a focus method.
// That is deliberate on two counts. It is a stronger form of the promise than
// copying a fixture out of this repository would be, and it is the MODULE-002 case:
// a widget written by somebody who has never seen this toolchain is the case the
// whole contract exists to serve, so the distribution gate is the right place to
// prove one passes.
//
// `@webnubs/protocol-types`, `@webnubs/widget-base` and `@webnubs/markdown` are
// packed and installed alongside, through `file:` overrides. All three are published
// artefacts rather than repository files, and supplying them as tarballs is exactly
// what a registry would do. Nothing else from this repository reaches the scratch
// directory, and the run asserts it.
//
// THE THREE ARE HERE FOR TWO DIFFERENT REASONS AND THE DIFFERENCE IS THE POINT OF THE
// GATE. `@webnubs/protocol-types` is IMPORTED by the suite. `@webnubs/widget-base` and
// `@webnubs/markdown` are SERVED by it and never imported — `.dependency-cruiser.cjs`
// forbids both imports and `pnpm gate:boundary-selftest` proves both rules fire — but
// the harness must still resolve each installed package to build the import map, so
// each has to be a real dependency of the published artefact. That is what this stage
// checks that no other gate can: a consumer who installs the suite from a registry
// gets a substrate and a parser the harness can find. Before the substrate was served,
// this install resolved against the registry and 404'd on an unpublished scope, which
// said nothing about the boundary and everything about the scope not being claimed yet.
//
// THE PARSER IS PACKED FOR THE SAME REASON THE SUBSTRATE IS, AND THE REASON IS
// CRITERION 4 RATHER THAN CONVENIENCE. CLAUDE.md states the boundary as
// `npx @webnubs/conformance ./their-widget.js` passing with zero files from this
// repository present in the implementer's project. The suite is a host, and a host
// supplies host-provided modules; an implementer who had to supply the Markdown parser
// themselves in order to be graded would be paying for conformance with a file from
// here, which is the exact cost this promise says they do not pay. Adding a served
// package to the pack list is what keeps that sentence true as the served set grows.

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONFORMANCE_DIR = join(REPO_ROOT, 'packages/conformance');
const PROTOCOL_TYPES_DIR = join(REPO_ROOT, 'packages/protocol-types');
const WIDGET_BASE_DIR = join(REPO_ROOT, 'packages/widget-base');
const MARKDOWN_DIR = join(REPO_ROOT, 'packages/markdown');

/**
 * Inject a failure at a named stage. The cleanup path has to run when the gate
 * fails as well as when it succeeds, and a claim about a failure path that has
 * never been taken is a claim. Set to a stage name to prove it.
 */
const FAIL_AT = process.env.WEBNUBS_TARBALL_GATE_FAIL_AT ?? '';

/** The stages, in order. Named so a failure says which of six defects this is. */
const STAGES = Object.freeze(['pack', 'scratch', 'install', 'widget', 'run', 'verify']);

if (FAIL_AT && !STAGES.includes(FAIL_AT)) {
  // A misspelt stage name would inject no failure and the gate would pass, which is
  // the worst possible answer from a control whose whole purpose is to prove the
  // failure path is real.
  console.error(
    `WEBNUBS_TARBALL_GATE_FAIL_AT="${FAIL_AT}" names no stage. Stages: ${STAGES.join(', ')}.`,
  );
  process.exit(2);
}

let currentStage = 'start';
const completed = [];

function begin(stage) {
  currentStage = stage;
  if (FAIL_AT === stage) {
    throw new Error(
      `deliberate failure injected at stage "${stage}" via WEBNUBS_TARBALL_GATE_FAIL_AT`,
    );
  }
}

function done(stage, note) {
  completed.push(note ? `${stage} (${note})` : stage);
  console.log(`  ✓ ${stage}${note ? ` — ${note}` : ''}`);
}

/**
 * Run a command and fail the current stage with its output if it does not succeed.
 *
 * The raw output of a failing install is not self-explanatory, so the stage name
 * leads and the command follows — "install failed" and "run failed" are different
 * defects with different fixes, and a wall of registry chatter says neither.
 *
 * @param {string} command
 * @param {string[]} args
 * @param {object} options
 * @returns {{stdout: string, stderr: string, status: number}}
 */
function run(command, args, { cwd, allowFailure = false, env } = {}) {
  const finished = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    env: env ? { ...process.env, ...env } : process.env,
  });

  if (finished.error) {
    throw new Error(`could not run \`${command} ${args.join(' ')}\`: ${finished.error.message}`);
  }
  if (finished.status !== 0 && !allowFailure) {
    throw new Error(
      `\`${command} ${args.join(' ')}\` exited ${finished.status} in ${cwd}\n` +
        `--- stdout ---\n${(finished.stdout ?? '').trim()}\n` +
        `--- stderr ---\n${(finished.stderr ?? '').trim()}`,
    );
  }
  return { stdout: finished.stdout ?? '', stderr: finished.stderr ?? '', status: finished.status };
}

/**
 * Refuse to pack a package whose `browser` export condition points at bytes that are
 * not on disk.
 *
 * `pnpm pack` DOES NOT BUILD, and `packages/markdown/dist/` is gitignored, so on a
 * clean checkout it does not exist. A tarball packed in that state is not empty and is
 * not obviously wrong: it contains `src/` exactly as the `files` array asks, installs
 * without complaint, and fails only later, inside the scratch install, when the harness
 * resolves the `browser` condition to a file the archive never carried. That failure
 * reads like a registry problem. This one names the missing build.
 *
 * DELIBERATELY AN ASSERTION RATHER THAN A BUILD. Running `pnpm --filter … build` here
 * would make the gate pass by repairing its own input, so what it then proved would be
 * a statement about a build this script had just run rather than about the artefact the
 * pipeline produces. The ordering is a real coupling and the right place to say so is
 * the failure message: CI builds before it tests (added for this gate) and a human
 * running this gate cold gets told, in one sentence, which command they skipped.
 *
 * The targets are read out of the manifest rather than spelled here, so a subpath added
 * to `exports` is covered on the day it is added rather than on the day somebody
 * remembers this function.
 *
 * @param {string} packageDir
 * @param {string} packageLabel The `pnpm --filter` selector to name in the message.
 */
function requireBrowserTargetsBuilt(packageDir, packageLabel) {
  const manifest = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
  const missing = [];
  for (const [subpath, node] of Object.entries(manifest.exports ?? {})) {
    const target = node && typeof node === 'object' ? node.browser : null;
    if (typeof target !== 'string') continue;
    if (!existsSync(join(packageDir, target))) missing.push(`${subpath} -> ${target}`);
  }
  if (missing.length > 0) {
    throw new Error(
      `${manifest.name} has not been built, so packing it now would produce a tarball whose ` +
        '"browser" export condition points at files the archive does not contain.\n' +
        `Missing: ${missing.join(', ')}\n` +
        `Run \`pnpm --filter ${packageLabel} build\` (or \`pnpm build\`) and re-run this gate. ` +
        '`pnpm pack` does not build, and dist/ is gitignored, so a clean checkout reaches ' +
        'this line every time.',
    );
  }
}

/** Read the tarball filename `pnpm pack` reported. */
function packInto(packageDir, destination) {
  const packed = run('pnpm', ['pack', '--pack-destination', destination], { cwd: packageDir });
  const tarball = packed.stdout
    .split('\n')
    .map((line) => line.trim())
    .reverse()
    .find((line) => line.endsWith('.tgz'));
  if (!tarball || !existsSync(tarball)) {
    throw new Error(`\`pnpm pack\` in ${packageDir} reported no tarball path.\n${packed.stdout}`);
  }
  return tarball;
}

/**
 * A widget module that uses no framework.
 *
 * Built with DOM calls rather than a markup string, which is this project's own
 * rich-text constraint applied to its own example — the shortest way to demonstrate
 * that the rule is livable is to live by it in the file a stranger reads first.
 *
 * @param {string} build
 * @returns {string}
 */
function vanillaWidgetSource(build) {
  return `// A widget written against the platform and nothing else.
//
// Generated by the conformance boundary gate. It has never seen the WebNubs
// toolchain: no build step, no bundler, no decorators, no framework — and no import
// of anything at all. MODULE-002 says a widget may declare no framework and
// implement the contract on the platform's own element base class, and any
// requirement that a plain element cannot satisfy is a defect in the specification.
// This file is what makes that testable rather than aspirational.

export const suggestedTagName = 'acme-vanilla';

// CHANNEL-007: a frozen array, exported from the main module, readable by an
// administrator without instantiating the widget or standing up a host. This widget
// calls no host service, and an empty array is the complete and honest way to say so —
// omitting the export would say nothing at all.
export const capabilities = Object.freeze([]);

// CHANNEL-001: the one string a widget and a host must agree on. Copied from the
// specification rather than imported from a package — that is the whole exercise.
const HOST_EVENT_TYPE = 'webnubs:host';

// CHANNEL-003: the revision this widget was written against. A fact about when it was
// written, so it is a literal.
const PROTOCOL_REVISION = '0.3.0-draft';

export class WidgetClass extends HTMLElement {
  constructor() {
    super();
    // MODULE-020: open, so the automated accessibility tier can traverse it.
    this.attachShadow({ mode: 'open' });
  }

  connectedCallback() {
    if (this.shadowRoot.childNodes.length > 0) return;

    // CHANNEL-001: dispatched while connecting, composed and bubbling so a host
    // listening on an ancestor hears it through this element's shadow boundary.
    const detail = { version: null, connect: null };
    this.dispatchEvent(
      new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }),
    );

    // CHANNEL-005: a host that answered with a revision this widget cannot use is
    // refused outright — not adopted, and NOT quietly swapped for the no-op default.
    // A widget talking to a no-op on a page that has a real host renders, accepts a
    // learner's answers, and routes every one into nowhere. Refusing visibly beats
    // degrading invisibly, and the notice names BOTH revisions because a page author
    // reading "this cannot run here" learns nothing they can act on. The host's
    // revision is printed exactly as announced, unparsed and unrepaired — a malformed
    // revision is precisely what the person assembling the page needs to see.
    if (typeof detail.connect === 'function' && detail.version !== PROTOCOL_REVISION) {
      const notice = document.createElement('p');
      notice.textContent =
        'This content cannot run here. The host announced revision ' +
        String(detail.version) +
        ', and this widget implements revision ' +
        PROTOCOL_REVISION +
        '.';
      this.shadowRoot.append(notice);
      return;
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Vanilla widget';
    const label = document.createElement('p');
    label.textContent = 'build ${build}';
    this.shadowRoot.append(button, label);
  }

  // FOCUS-001: no arguments, synchronous, and true only if focus actually moved
  // into this widget (FOCUS-005). FOCUS-002: a disconnected element declines.
  focus() {
    if (!this.isConnected) return false;
    const target = this.shadowRoot.querySelector('button');
    if (!target) return false;
    target.focus();
    return this.shadowRoot.activeElement === target;
  }
}
`;
}

const SIDECAR_SOURCE = `// The registration sidecar — the one permitted registration site (STANDALONE-008),
// kept in its own file so that the prohibition everywhere else stays flat and the
// conformance assertion behind MODULE-010 stays unconditional.

import { WidgetClass, suggestedTagName } from './index.js';

customElements.define(suggestedTagName, WidgetClass);
`;

// Both temporary directories are declared out here so the cleanup in `finally` can
// reach them. The staging directory holds the packed tarballs — this repository's
// published bytes, sitting in a world-readable temporary directory — so it is not
// less important to remove than the scratch directory, only less obvious.
let scratch = null;
let staging = null;

try {
  console.log('gate:boundary-tarball — packing the published artefact and running it elsewhere');

  // ---- pack -----------------------------------------------------------------
  begin('pack');
  staging = mkdtempSync(join(tmpdir(), 'webnubs-conformance-pack-'));
  const conformanceTarball = packInto(CONFORMANCE_DIR, staging);
  const protocolTypesTarball = packInto(PROTOCOL_TYPES_DIR, staging);
  const widgetBaseTarball = packInto(WIDGET_BASE_DIR, staging);
  // Checked before the pack rather than after it, so the message names the build the
  // operator skipped instead of a tarball they would then have to open.
  requireBrowserTargetsBuilt(MARKDOWN_DIR, '@webnubs/markdown');
  const markdownTarball = packInto(MARKDOWN_DIR, staging);
  done(
    'pack',
    [conformanceTarball, protocolTypesTarball, widgetBaseTarball, markdownTarball]
      .map((path) => path.split('/').pop())
      .join(' + '),
  );

  // ---- scratch --------------------------------------------------------------
  begin('scratch');
  scratch = mkdtempSync(join(tmpdir(), 'webnubs-conformance-gate-'));
  if (realpathSync(scratch).startsWith(realpathSync(REPO_ROOT))) {
    throw new Error(`the scratch directory ${scratch} is inside the repository; it must not be`);
  }
  writeFileSync(
    join(scratch, 'package.json'),
    `${JSON.stringify(
      { name: 'conformance-boundary-scratch', private: true, version: '0.0.0', type: 'module' },
      null,
      2,
    )}\n`,
    'utf8',
  );
  // The three in-repo dependencies the conformance package declares, supplied as packed
  // artefacts rather than resolved out of the workspace. A registry install would
  // supply them the same way; a workspace link would make this whole gate a test of
  // the workspace.
  //
  // The overrides live in pnpm-workspace.yaml because pnpm 11 no longer reads the
  // `pnpm` field in package.json — it warns and ignores it, which means an override
  // written the old way silently does nothing and the install fails against the
  // registry with a 404 that names the wrong problem.
  //
  // AN OVERRIDE PER IN-REPO PACKAGE, ENUMERATED HERE ON PURPOSE. A package added to
  // the suite's dependencies without a line here fails at this stage with a registry
  // 404 — which is the correct failure and is exactly how this line came to exist,
  // but the message names the unclaimed scope rather than the missing override. Add
  // the override in the same commit as the dependency.
  //
  // AND THE ENUMERATION IS NOW CHECKED AGAINST THE MANIFEST RATHER THAN TRUSTED,
  // because the instruction above is the kind that is followed until it is not. The
  // suite's own manifest is the list of in-repo packages a consumer's install will
  // reach for; anything on it without an override here is a package this gate would
  // silently fetch from a registry, and the failure would arrive one stage later
  // wearing the name of an unclaimed npm scope. Three packages are overridden and the
  // fourth tarball — the suite itself — is installed by path, which is why the counts
  // differ by one and why both are printed.
  const conformanceManifest = JSON.parse(
    readFileSync(join(CONFORMANCE_DIR, 'package.json'), 'utf8'),
  );
  const overrides = new Map([
    ['@webnubs/markdown', markdownTarball],
    ['@webnubs/protocol-types', protocolTypesTarball],
    ['@webnubs/widget-base', widgetBaseTarball],
  ]);
  const unoverridden = Object.keys(conformanceManifest.dependencies ?? {}).filter(
    (name) => name.startsWith('@webnubs/') && !overrides.has(name),
  );
  if (unoverridden.length > 0) {
    throw new Error(
      `@webnubs/conformance declares ${unoverridden.join(', ')} but this gate packs no ` +
        'tarball for it and writes no override, so the scratch install would resolve it ' +
        'against a registry.\nPack it beside the others and add its override line — the ' +
        'comment above this check asks for both in the same commit as the dependency.',
    );
  }
  writeFileSync(
    join(scratch, 'pnpm-workspace.yaml'),
    `overrides:\n${[...overrides]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([name, tarball]) => `  '${name}': file:${tarball}\n`)
      .join('')}`,
    'utf8',
  );
  done('scratch', `${scratch} (${overrides.size} overrides written)`);

  // ---- install --------------------------------------------------------------
  begin('install');
  run('pnpm', ['add', conformanceTarball, '--prefer-offline'], { cwd: scratch });
  const binary = join(scratch, 'node_modules/.bin/webnubs-conformance');
  if (!existsSync(binary)) {
    throw new Error(
      'the installed package exposes no `webnubs-conformance` binary. The manifest declares ' +
        'one under "bin"; either it was not shipped or its target is not in "files".',
    );
  }
  done('install', 'the bin entry resolves');

  // ---- widget ---------------------------------------------------------------
  begin('widget');
  for (const build of ['1.0.0', '1.1.0']) {
    const buildDir = join(scratch, 'acme-vanilla', build);
    mkdirSync(buildDir, { recursive: true });
    writeFileSync(join(buildDir, 'index.js'), vanillaWidgetSource(build), 'utf8');
  }
  writeFileSync(join(scratch, 'acme-vanilla/1.0.0/register.js'), SIDECAR_SOURCE, 'utf8');
  done('widget', 'two pinned builds and a sidecar, no framework');

  // ---- run ------------------------------------------------------------------
  begin('run');
  const executed = run(
    binary,
    [
      'acme-vanilla/1.0.0/index.js',
      '--compare',
      'acme-vanilla/1.1.0/index.js',
      '--sidecar',
      'acme-vanilla/1.0.0/register.js',
      '--json',
      'results.json',
    ],
    { cwd: scratch, allowFailure: true },
  );
  if (executed.status !== 0) {
    throw new Error(
      `the packed suite exited ${executed.status} against a conformant widget.\n` +
        `--- stdout ---\n${executed.stdout.trim()}\n--- stderr ---\n${executed.stderr.trim()}`,
    );
  }
  done('run', 'exit 0 against a framework-free widget');

  // ---- verify ---------------------------------------------------------------
  begin('verify');

  // Nothing from this repository is present except through the two tarballs. The
  // check that matters is that the installed package is real files under the
  // scratch directory rather than a link back into the workspace — a linked
  // install would make every result above a statement about the repository.
  const installed = realpathSync(join(scratch, 'node_modules/@webnubs/conformance'));
  if (!installed.startsWith(realpathSync(scratch))) {
    throw new Error(
      `the installed @webnubs/conformance resolves to ${installed}, outside the scratch ` +
        'directory. It was linked rather than unpacked, so nothing here tested the published ' +
        'artefact.',
    );
  }

  const resultsPath = join(scratch, 'results.json');
  if (!existsSync(resultsPath)) {
    throw new Error('the run wrote no results.json, so it produced no machine-readable claim.');
  }
  const results = JSON.parse(readFileSync(resultsPath, 'utf8'));
  if (!Array.isArray(results) || results.length === 0) {
    throw new Error('results.json is not a non-empty array of results.');
  }

  const outcomes = new Set(['pass', 'fail', 'cantTell']);
  const malformed = results.filter(
    (entry) =>
      !/^[A-Z][A-Z0-9]*-\d{3}$/.test(entry?.requirementId ?? '') || !outcomes.has(entry?.outcome),
  );
  if (malformed.length > 0) {
    throw new Error(
      `every result must carry a requirement identifier and one of the three outcomes; ` +
        `${malformed.length} did not: ${JSON.stringify(malformed).slice(0, 400)}`,
    );
  }

  const failures = results.filter((entry) => entry.outcome === 'fail');
  if (failures.length > 0) {
    throw new Error(
      `the generated framework-free widget failed ${failures.length} requirement(s): ` +
        failures
          .map((entry) => `${entry.requirementId} — ${JSON.stringify(entry.detail)}`)
          .join('; '),
    );
  }

  const counts = results.reduce((acc, entry) => {
    acc[entry.outcome] = (acc[entry.outcome] ?? 0) + 1;
    return acc;
  }, {});
  done(
    'verify',
    `${results.length} per-requirement results (${counts.pass ?? 0} pass, ${counts.cantTell ?? 0} not determined)`,
  );

  console.log(
    `\ngate:boundary-tarball PASSED — the packed @webnubs/conformance installed into a ` +
      'directory containing no other file from this repository, and ran to a per-requirement ' +
      'verdict against a widget that uses no framework.',
  );
} catch (error) {
  console.error(`\ngate:boundary-tarball FAILED at stage "${currentStage}"`);
  if (completed.length > 0) console.error(`stages completed: ${completed.join(', ')}`);
  console.error(`\n${String((error && error.message) || error)}`);
  process.exitCode = 1;
} finally {
  // Runs on the failure path as well as the success path. A scratch directory left
  // behind holds a copy of somebody's widget in a world-readable temporary
  // directory, and the run that leaves it is the run nobody was watching.
  for (const directory of [scratch, staging]) {
    if (!directory) continue;
    rmSync(directory, { recursive: true, force: true });
    console.error(`  ✓ cleanup — removed ${directory}`);
  }
}
