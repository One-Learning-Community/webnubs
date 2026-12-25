#!/usr/bin/env node
// The determinism gate: build twice, hash every emitted file, diff the manifests.
//
// "The manifest pins content hashes, not origins" is a claim about the build, and
// it is false unless two builds of one commit produce the same bytes. This gate
// is the only thing that makes it true, and it has to land before the first
// published artefact rather than after — a determinism failure found later is a
// change to every hash already published, which is a change to content nobody
// edited.
//
// What is hashed: every file emitted into an output directory — the modules that
// will sit behind pinned immutable URLs, their source maps, and the custom
// elements manifest. Never a published archive. Archive metadata is fixed by the
// registry tooling regardless of the code inside, so an archive comparison
// succeeds forever and the gate becomes decorative while looking green.
//
// What this proves and what it does not: two builds, one commit, one machine, one
// toolchain. That is the weakest form of the property, and it is the one that has
// to hold before any stronger claim — cross-machine, cross-time — is worth
// making. It is also the form that catches the failures that actually happen: a
// clock read into the output, an absolute path in a source map, an unsorted
// directory read.
//
// Usage:
//   node scripts/gate-determinism.mjs
//   node scripts/gate-determinism.mjs --skip-build          compare what is there
//   node scripts/gate-determinism.mjs --skip-build --dir-a X --dir-b Y
//
// The flags exist so the gate's own failure modes can be provoked and observed
// without editing this file. A gate nobody has watched fail is a gate nobody
// knows works.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUTPUT_DIR_NAME = 'dist';
const SNAPSHOT_A = path.join(REPO_ROOT, 'dist-a');
const SNAPSHOT_B = path.join(REPO_ROOT, 'dist-b');

// Anything that is not source and cannot emit a build output. Dot-prefixed names
// are skipped wholesale, which also keeps the walk out of `.git` and out of any
// sibling worktree checked out beneath this one.
const SKIP_NAMES = new Set(['node_modules', 'dist-a', 'dist-b']);

function skipDir(name) {
  return name.startsWith('.') || SKIP_NAMES.has(name);
}

// Skipped by path, not name: a `vendor` name skip would also hide
// `apps/viewer-harness/public/vendor`. The Laravel host and the `webnubs/laravel` package are
// PHP and build nothing this gate compares. A Composer tree (the package's own, since its tests
// run on Testbench) ships Laravel's exception-renderer `vite.config.js`,
// which `findBuildConfigs` would try to build, and a prebuilt `dist/`, which
// `cleanOutputs` would delete.
const SKIP_PATHS = new Set([
  path.join(REPO_ROOT, 'apps', 'php-host'),
  path.join(REPO_ROOT, 'php', 'laravel'),
]);

/**
 * Walk a tree, visiting entries in sorted order at every level.
 *
 * Directory read order is not specified and differs between filesystems. An
 * unsorted walk can visit two identical trees in two orders, which is enough to
 * make two runs disagree for a reason that has nothing to do with the build. The
 * sort is here, once, so no caller has to remember it.
 *
 * @param {string} dir
 * @param {(fullPath: string, name: string) => boolean} onDir return false to not descend
 * @param {(fullPath: string) => void} onFile
 */
function walkSorted(dir, onDir, onFile) {
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (skipDir(entry.name) || SKIP_PATHS.has(full)) continue;
      if (onDir(full, entry.name) !== false) walkSorted(full, onDir, onFile);
    } else if (entry.isFile()) {
      onFile(full);
    }
  }
}

/**
 * A build configuration this gate builds: `vite.config.js`, or a named sidecar
 * configuration `vite.config.<name>.js` sitting beside it.
 *
 * The second form is a documented convention rather than a bundler feature, and
 * it exists because D-13 gives a widget two deployment stories from one
 * directory — the main module, externalising the substrate, and the registration
 * sidecar of STANDALONE-008, built self-contained. Two published artefacts, two
 * configurations, one directory.
 *
 * A published artefact the gate does not build is an artefact whose
 * reproducibility nobody has checked, and it is worse than an unchecked artefact
 * because the gate goes green over it. Matching only the bare basename would
 * have exempted every sidecar silently, which is exactly the shape of failure
 * this gate exists to refuse.
 *
 * Two obligations fall on whoever writes a sidecar configuration, because only
 * one combination is both built and hashed. The output directory has to be
 * `dist` — `findOutputDirs` snapshots that name and no other, so a sidecar
 * emitting anywhere else is built by this gate and then compared by nothing.
 * And the sidecar has to pass `emptyOutDir: false`, because within a directory
 * `vite.config.js` is built first and its sidecars after it (see
 * `orderBuildConfigs`): a sidecar that empties the directory deletes the main
 * artefact it was built beside, and the comparison then succeeds over half the
 * output.
 */
const BUILD_CONFIG_NAME = /^vite\.config(?:\.[A-Za-z0-9][A-Za-z0-9._-]*)?\.js$/;

/** Every build configuration in the tree, sorted. @returns {string[]} */
function findBuildConfigs() {
  /** @type {string[]} */
  const found = [];
  walkSorted(
    REPO_ROOT,
    (_full, name) => name !== OUTPUT_DIR_NAME,
    (full) => {
      if (BUILD_CONFIG_NAME.test(path.basename(full))) found.push(full);
    },
  );
  return orderBuildConfigs(found);
}

/**
 * Build order: by directory, and within one, `vite.config.js` before every sidecar.
 *
 * Not a plain sort. `vite.config.authoring.js` sorts BEFORE `vite.config.js`, so a plain sort
 * built that sidecar first and let the main build, which empties `dist`, delete it. The gate
 * then compared both snapshots without the sidecar's output and passed. Measured 2026-12-24
 * on the first sidecar whose name begins with a letter before `j`.
 *
 * @param {string[]} configs Absolute paths.
 * @returns {string[]}
 */
export function orderBuildConfigs(configs) {
  const rank = (full) => (path.basename(full) === 'vite.config.js' ? 0 : 1);
  const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  return [...configs].sort(
    (a, b) => compare(path.dirname(a), path.dirname(b)) || rank(a) - rank(b) || compare(a, b),
  );
}

/**
 * Every output directory under a root, sorted, without descending into them.
 * Exported so a test can assert which directories it returns.
 *
 * @param {string} [root]
 * @returns {string[]}
 */
export function findOutputDirs(root = REPO_ROOT) {
  /** @type {string[]} */
  const found = [];
  walkSorted(
    root,
    (full, name) => {
      if (name !== OUTPUT_DIR_NAME) return true;
      if (!tracksFiles(root, full)) found.push(full);
      return false;
    },
    () => {},
  );
  return found.sort();
}

/**
 * Whether git tracks any file under a directory. A `dist` that does is committed
 * output (the cold-proof gate grades those exact bytes), not a build product, so
 * it is never returned and never deleted. Git decides, so the rule holds for any
 * committed output anywhere and no path is named.
 *
 * @param {string} root
 * @param {string} dir
 */
function tracksFiles(root, dir) {
  const listed = execFileSync('git', ['ls-files', '--', dir], { cwd: root, encoding: 'utf8' });
  return listed.trim() !== '';
}

/** Every incremental-build state file, sorted. */
function findBuildStateFiles() {
  /** @type {string[]} */
  const found = [];
  walkSorted(
    REPO_ROOT,
    (_full, name) => name !== OUTPUT_DIR_NAME,
    (full) => {
      if (full.endsWith('.tsbuildinfo')) found.push(full);
    },
  );
  return found.sort();
}

/**
 * The reproducible-build source date, taken from the commit rather than the
 * clock. Anything in a build that does embed a date embeds this one, so two
 * builds of one commit agree and two builds of two commits are allowed to differ.
 */
function commitSourceDate() {
  try {
    return execFileSync('git', ['log', '-1', '--format=%ct'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    }).trim();
  } catch (error) {
    fail(
      'could not read the commit timestamp with `git log`.\n' +
        'The source date has to come from the commit, not the clock, or two builds of one ' +
        'commit are allowed to differ. A shallow checkout with no history is the usual cause.\n' +
        `  ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return '';
}

/** Delete every output directory and every incremental-build state file. */
function cleanOutputs() {
  for (const dir of findOutputDirs()) rmSync(dir, { recursive: true, force: true });
  for (const file of findBuildStateFiles()) rmSync(file, { force: true });
}

/**
 * Run every build once.
 *
 * Each build runs in its own child process. Running them in-process would let one
 * pass warm a module cache the next pass reads from, and a second build that
 * replays the first one's work is exactly the vacuous success this gate exists to
 * refuse. For the same reason nothing here goes through the task cache: a cache
 * hit would hand back the first pass's output and call it a second build.
 *
 * @param {NodeJS.ProcessEnv} env
 */
function runBuilds(env) {
  const runner = process.env.npm_execpath;
  const [command, leadingArgs] = runner
    ? [process.execPath, [runner]]
    : ['pnpm', /** @type {string[]} */ ([])];

  // Every workspace member declaring a build, in dependency order, one at a time.
  execFileSync(command, [...leadingArgs, '-r', '--workspace-concurrency=1', 'run', 'build'], {
    cwd: REPO_ROOT,
    env,
    stdio: 'inherit',
  });

  const bundler = path.join(REPO_ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  for (const config of findBuildConfigs()) {
    // The discovered configuration is named explicitly rather than left to the
    // bundler's own lookup. Without `--config` the bundler resolves the bare
    // `vite.config.js` in the working directory, so every sidecar configuration
    // beside it would build the main artefact a second time — a gate comparing
    // one artefact against itself while reporting two.
    execFileSync(process.execPath, [bundler, 'build', '--config', path.basename(config)], {
      cwd: path.dirname(config),
      env,
      stdio: 'inherit',
    });
  }
}

/**
 * Copy every output directory into one snapshot root, keyed by its location in
 * the tree so two subjects cannot collide.
 *
 * @param {string} destination
 */
function snapshotOutputs(destination) {
  rmSync(destination, { recursive: true, force: true });
  mkdirSync(destination, { recursive: true });

  const dirs = findOutputDirs();
  if (dirs.length === 0) {
    fail(
      'no build emitted an output directory.\n' +
        'A run that produced nothing would compare two empty sets and report the strongest ' +
        'possible success, so it is a failure instead.',
    );
  }

  for (const dir of dirs) {
    const key = path.relative(REPO_ROOT, path.dirname(dir)).split(path.sep).join('/');
    const target = path.join(destination, key);
    mkdirSync(path.dirname(target), { recursive: true });
    cpSync(dir, target, { recursive: true });

    if (hashTree(target).size === 0) {
      fail(
        `\`${key}\` declared a build and emitted no files.\n` +
          'A subject that emits nothing contributes nothing to the comparison and would let ' +
          'the gate report success over work it never saw.',
      );
    }
  }
}

/**
 * Hash every file under a root.
 *
 * SHA-384, matching the digest the import map and the install-time verification
 * already use, so a value printed by this gate can be compared to one printed
 * anywhere else in the system without a conversion step.
 *
 * Insertion order is the sorted walk order, so the returned manifest is already
 * sorted by path before anything compares it.
 *
 * @param {string} root
 * @returns {Map<string, string>} relative POSIX path to digest
 */
export function hashTree(root) {
  /** @type {Map<string, string>} */
  const manifest = new Map();
  if (!existsSync(root)) return manifest;

  walkSorted(
    root,
    () => true,
    (full) => {
      const key = path.relative(root, full).split(path.sep).join('/');
      manifest.set(key, createHash('sha384').update(readFileSync(full)).digest('base64'));
    },
  );
  return manifest;
}

/**
 * Every path in either manifest, once, in sorted order.
 *
 * Sorting before the comparison is what stops directory read order from
 * producing a false failure, and taking the union rather than iterating one side
 * is what stops a path present on one side only from being skipped as an
 * unmatched key. Exported so both properties can be asserted rather than read.
 *
 * @param {Map<string, string>} a
 * @param {Map<string, string>} b
 * @returns {string[]}
 */
export function sortedUnion(a, b) {
  return [...new Set([...a.keys(), ...b.keys()])].sort();
}

/**
 * Compare two manifests and report every difference by name.
 *
 * A gate that says only "the outputs differ" leaves someone to find which of two
 * hundred files moved. Three cases are handled deliberately rather than by
 * accident: a differing digest under a shared path, a path present on one side
 * only — which is a difference, not an unmatched key to skip past — and an empty
 * manifest, because two empty sets are trivially equal.
 *
 * @param {Map<string, string>} a
 * @param {Map<string, string>} b
 * @param {string} labelA
 * @param {string} labelB
 */
function compareManifests(a, b, labelA, labelB) {
  if (a.size === 0 || b.size === 0) {
    const empty = [a.size === 0 ? labelA : null, b.size === 0 ? labelB : null].filter(Boolean);
    fail(
      `empty manifest: ${empty.join(' and ')} contains no files.\n` +
        'Two empty sets compare equal, so an empty manifest is a failure rather than the ' +
        'strongest possible success. Either the build emitted nothing or it was never run.',
    );
  }

  const paths = sortedUnion(a, b);
  /** @type {string[]} */
  const differences = [];

  for (const key of paths) {
    const left = a.get(key);
    const right = b.get(key);
    if (left === undefined) differences.push(`  absent from ${labelA}: ${key}`);
    else if (right === undefined) differences.push(`  absent from ${labelB}: ${key}`);
    else if (left !== right) differences.push(`  digest differs: ${key}`);
  }

  if (differences.length > 0) {
    fail(
      `${differences.length} difference${differences.length === 1 ? '' : 's'} between two builds of one commit:\n` +
        `${differences.join('\n')}\n\n` +
        'Two builds of one commit must produce identical bytes. Until they do, a content ' +
        'hash records one machine’s output rather than the source it came from. Usual ' +
        'causes: a timestamp or a version-control description in the output, an absolute ' +
        'build path in a source map, an unsorted directory read in a build plugin.',
    );
  }

  const shared = paths.length;
  console.log(
    `determinism: ${shared} emitted file${shared === 1 ? '' : 's'} compared, every digest identical.`,
  );
}

/** @param {string} message */
function fail(message) {
  console.error(`\ngate:determinism FAILED — ${message}\n`);
  process.exit(1);
}

/**
 * Name a directory the shortest way that still identifies it. A relative path
 * inside the tree reads well; one that climbs out of it reads as noise, so an
 * outside directory keeps its absolute name.
 *
 * @param {string} dir
 */
function label(dir) {
  const relative = path.relative(REPO_ROOT, dir);
  return relative && !relative.startsWith('..') ? relative : dir;
}

function parseArgs(argv) {
  const args = { skipBuild: false, dirA: SNAPSHOT_A, dirB: SNAPSHOT_B };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--skip-build') args.skipBuild = true;
    else if (argv[i] === '--dir-a') args.dirA = path.resolve(argv[(i += 1)]);
    else if (argv[i] === '--dir-b') args.dirB = path.resolve(argv[(i += 1)]);
    else fail(`unrecognised argument \`${argv[i]}\`.`);
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (!args.skipBuild) {
    const sourceDate = commitSourceDate();
    const env = { ...process.env, SOURCE_DATE_EPOCH: sourceDate };
    console.log(`determinism: SOURCE_DATE_EPOCH=${sourceDate} (from the commit, not the clock)`);

    for (const [ordinal, destination] of [
      ['first', args.dirA],
      ['second', args.dirB],
    ]) {
      console.log(`\ndeterminism: ${ordinal} build → ${label(destination)}`);
      cleanOutputs();
      runBuilds(env);
      snapshotOutputs(destination);
    }
  }

  console.log('');
  compareManifests(hashTree(args.dirA), hashTree(args.dirB), label(args.dirA), label(args.dirB));
}

// Run when invoked, stay quiet when imported. The hashing and the comparison are
// exported so a test can assert their properties directly; importing this file
// must not start a build to do it.
if (import.meta.main) main();
