// Publish the workspace's public packages to a local registry.
//
// ── WHY `pnpm publish` AND NEVER `npm publish` ──
//
// The workspace uses `workspace:*` and `catalog:` specifiers throughout. Neither is
// a real semver range — they are pnpm-only protocols that pnpm rewrites to concrete
// versions while packing. `npm publish` does not know them: it would upload manifests
// carrying the literal strings `workspace:*` and `catalog:`, which install nowhere. The
// tarball would not be empty and would not error, which is what makes it dangerous.
//
// ── WHY REPUBLISHING THE SAME VERSION IS SUPPORTED ──
//
// A package keeps its version between releases, however often it changes. A registry refuses
// a version it already holds, so a naive script works exactly once per package and then
// fails forever with EPUBLISHCONFLICT. This one unpublishes the exact version first and
// tells you which packages it REPLACED, so a republish is a normal operation rather than
// an error you learn to ignore.
//
// ── WHY A TEMPORARY USERCONFIG ──
//
// npm requires an auth token to attempt a publish at all, even against a server that
// allows anonymous writes — the check is client-side. Rather than write a dummy token into
// the developer's real ~/.npmrc, this script writes one to a temp file and points
// `npm_config_userconfig` at it for the child processes only. The repository's own
// `.npmrc` still applies, because project config and user config are separate layers.
//
// ── WHY IT BUILDS FIRST ──
//
// `pnpm pack` does not build. `scripts/gate-boundary-tarball.mjs` documents the same trap:
// on a clean checkout `packages/markdown/dist/` does not exist, and a tarball packed in
// that state is not empty, just wrong. Three packages here declare a build.
//
//   node scripts/publish-local.mjs
//   node scripts/publish-local.mjs --dry-run
//   node scripts/publish-local.mjs --registry http://localhost:4873 --no-build

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES_DIR = join(REPO_ROOT, 'packages');
const WIDGETS_DIR = join(REPO_ROOT, 'widgets');
const SPEC_DIR = join(REPO_ROOT, 'spec');
const DEFAULT_REGISTRY = process.env.WEBNUBS_LOCAL_REGISTRY ?? 'http://localhost:4873';
const COMPOSE_HINT = 'docker compose -f tools/verdaccio/docker-compose.yml up -d';

const USAGE = `Publish the workspace's public packages to a local npm registry.

  node scripts/publish-local.mjs [options]

  --registry <url>   Registry to publish to (default: ${DEFAULT_REGISTRY},
                     or $WEBNUBS_LOCAL_REGISTRY)
  --dry-run          List what would be published; contact no registry
  --only <name>      Publish only this package; repeat it for more
  --no-build         Skip the workspace build (only if you just built)
  --help             This text

Start the registry first:
  ${COMPOSE_HINT}
`;

/** @returns {{registry: string, dryRun: boolean, build: boolean, help: boolean, only: string[]}} */
function parseArgs(argv) {
  const args = { registry: DEFAULT_REGISTRY, dryRun: false, build: true, help: false, only: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--dry-run') args.dryRun = true;
    else if (arg === '--no-build') args.build = false;
    else if (arg === '--registry') {
      const value = argv[i + 1];
      if (value === undefined) fail(`--registry needs a URL.\n\n${USAGE}`);
      args.registry = value;
      i += 1;
    } else if (arg === '--only') {
      const value = argv[i + 1];
      if (value === undefined) fail(`--only needs a package name.\n\n${USAGE}`);
      args.only.push(value);
      i += 1;
    } else fail(`Unknown option "${arg}".\n\n${USAGE}`);
  }
  return args;
}

/** @param {string} message */
function fail(message) {
  console.error(`publish:local — ${message}`);
  process.exit(1);
}

/**
 * Every publishable package under `packages/` and `widgets/`, plus the specification in `spec/`.
 *
 * `private: true` is the opt-out and the only one. Widgets are here because a host installs
 * one by name from an npm registry (`webnubs:install --package=…`), so a local registry
 * without them can't stand in for the real one.
 *
 * `spec/` is not a pnpm workspace member and need not be: it has no dependencies, so it
 * carries no `workspace:` or `catalog:` specifier for pnpm to rewrite. It is published
 * because an outsider has to be able to install the text a conformance claim is made
 * against, next to the suite that grades it.
 *
 * @returns {{name: string, version: string, dir: string, hasBuild: boolean}[]}
 */
function publishablePackages() {
  const dirs = [SPEC_DIR];
  for (const parent of [PACKAGES_DIR, WIDGETS_DIR]) {
    for (const entry of readdirSync(parent, { withFileTypes: true })) {
      if (entry.isDirectory()) dirs.push(join(parent, entry.name));
    }
  }
  const found = [];
  for (const dir of dirs) {
    const manifestPath = join(dir, 'package.json');
    if (!existsSync(manifestPath)) continue;
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    if (manifest.private === true) continue;
    found.push({
      name: manifest.name,
      version: manifest.version,
      dir,
      hasBuild: Boolean(manifest.scripts?.build),
    });
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Refuse a registry that is not there, and name the command that starts it.
 *
 * Without this the first failure is a publish error mentioning ECONNREFUSED among a wall
 * of npm output, which reads as a broken script rather than a container nobody started.
 *
 * @param {string} registry
 */
async function requireRegistry(registry) {
  const pingUrl = new URL('/-/ping', registry).href;
  try {
    const response = await fetch(pingUrl, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (error) {
    fail(
      `no registry answered at ${registry} (${String(error?.message ?? error)}).\n\n` +
        `Start it with:\n  ${COMPOSE_HINT}\n\n` +
        `Or point somewhere else with --registry <url>.`,
    );
  }
}

/**
 * A userconfig carrying the dummy token npm insists on, and nothing else.
 *
 * @param {string} registry
 * @returns {{path: string, dir: string}}
 */
function writeTempUserconfig(registry) {
  const dir = mkdtempSync(join(tmpdir(), 'webnubs-publish-local-'));
  const path = join(dir, 'npmrc');
  const { host, pathname } = new URL(registry);
  // npm keys auth by `//host[/path]/:_authToken`, without the scheme.
  writeFileSync(
    path,
    `registry=${registry}\n//${host}${pathname === '/' ? '' : pathname}/:_authToken=local-dev-token\n`,
    'utf8',
  );
  return { path, dir };
}

/** @returns {{status: number, stdout: string, stderr: string}} */
function run(command, commandArgs, options = {}) {
  try {
    const stdout = execFileSync(command, commandArgs, {
      cwd: options.cwd ?? REPO_ROOT,
      env: { ...process.env, ...(options.env ?? {}) },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    return {
      status: typeof error.status === 'number' ? error.status : 1,
      stdout: String(error.stdout ?? ''),
      stderr: String(error.stderr ?? ''),
    };
  }
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log(USAGE);
  process.exit(0);
}

const everything = publishablePackages();
if (everything.length === 0)
  fail('no publishable package found under packages/, widgets/ or spec/.');
for (const name of args.only) {
  if (!everything.some((pkg) => pkg.name === name)) fail(`there is no public package "${name}".`);
}
const packages =
  args.only.length === 0 ? everything : everything.filter((pkg) => args.only.includes(pkg.name));

console.log(`publish:local — ${packages.length} package(s) → ${args.registry}`);
for (const pkg of packages) {
  console.log(`  ${pkg.name}@${pkg.version}${pkg.hasBuild ? '  (builds)' : ''}`);
}

if (args.dryRun) {
  console.log('\npublish:local — dry run, nothing contacted and nothing published.');
  process.exit(0);
}

await requireRegistry(args.registry);

if (args.build) {
  console.log('\npublish:local — building the workspace (pnpm pack does not build)');
  const built = run('pnpm', ['-r', '--workspace-concurrency=1', 'run', 'build']);
  if (built.status !== 0) {
    fail(
      `the workspace build failed, so nothing was published.\n\n${built.stderr || built.stdout}`,
    );
  }
}

const userconfig = writeTempUserconfig(args.registry);
const childEnv = { npm_config_userconfig: userconfig.path };
const published = [];
const replaced = [];
const failures = [];

try {
  for (const pkg of packages) {
    const spec = `${pkg.name}@${pkg.version}`;

    // Unpublish first, unconditionally. Asking whether the version exists would be a
    // second round trip that can disagree with the publish that follows it; a failed
    // unpublish of something absent is harmless and its output is discarded.
    const removed = run('npm', ['unpublish', spec, '--force', '--registry', args.registry], {
      env: childEnv,
    });

    const result = run(
      'pnpm',
      ['publish', '--registry', args.registry, '--no-git-checks', '--access', 'public'],
      { cwd: pkg.dir, env: childEnv },
    );

    if (result.status === 0) {
      if (removed.status === 0) {
        replaced.push(spec);
        console.log(`  replaced   ${spec}`);
      } else {
        published.push(spec);
        console.log(`  published  ${spec}`);
      }
    } else {
      failures.push({ spec, detail: (result.stderr || result.stdout).trim() });
      console.log(`  FAILED     ${spec}`);
    }
  }
} finally {
  rmSync(userconfig.dir, { recursive: true, force: true });
}

console.log(
  `\npublish:local — ${published.length} published, ${replaced.length} replaced, ${failures.length} failed`,
);

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`\n--- ${failure.spec}\n${failure.detail}`);
  }
  process.exit(1);
}

console.log(
  `\nA consumer installs from this registry with two lines in its .npmrc:\n` +
    `  @webnubs:registry=${args.registry}\n` +
    `  //${new URL(args.registry).host}/:_authToken=local-dev-token\n`,
);
