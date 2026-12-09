#!/usr/bin/env node
/**
 * check-toolchain.mjs — the enforcement half of the pinned toolchain.
 *
 * The pins in package.json and pnpm-workspace.yaml are documentation until
 * something fails the build when they drift. This is that something.
 *
 * DIST-02's build-twice-and-diff gate only means anything on a toolchain that
 * cannot move underneath it, so this runs before the determinism gate and in
 * front of every CI job.
 *
 * The checks are exported as pure functions taking a version string, so the
 * failure paths can be tested by passing a fabricated version rather than by
 * editing this file or by trusting an environment-variable override. An
 * override would be a bypass: anyone could pin a good value over a bad reality.
 */

import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export const REQUIRED_NODE_MAJOR = 24;
export const REQUIRED_PNPM_VERSION = '11.21.0';
export const TS_MIN = '6.0.3';
export const TS_MAX_EXCLUSIVE = '6.1.0';

/** Compare two dotted numeric versions. Prerelease suffixes sort below the release. */
function compareVersions(a, b) {
  const parse = (v) => {
    const [core, pre] = String(v).split('-', 2);
    const nums = core.split('.').map((n) => Number.parseInt(n, 10) || 0);
    return { nums, pre };
  };
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i += 1) {
    const d = (pa.nums[i] ?? 0) - (pb.nums[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  if (pa.pre && !pb.pre) return -1;
  if (!pa.pre && pb.pre) return 1;
  return 0;
}

/** @returns {string|null} failure reason, or null when the check passes. */
export function checkNode(version) {
  const major = Number.parseInt(String(version).replace(/^v/, '').split('.')[0], 10);
  if (Number.isNaN(major)) return `Node version "${version}" is unparseable.`;
  if (major < REQUIRED_NODE_MAJOR) {
    return (
      `Node ${version} is below the required ${REQUIRED_NODE_MAJOR}.x LTS. ` +
      `Node 22 has been maintenance-only since 2025-10-21. Run \`nvm use\` — .nvmrc pins 24.`
    );
  }
  return null;
}

/** @returns {string|null} failure reason, or null when the check passes. */
export function checkPnpm(version) {
  if (version !== REQUIRED_PNPM_VERSION) {
    return (
      `pnpm ${version} is not the pinned ${REQUIRED_PNPM_VERSION}. ` +
      `Only pnpm 11 resolves the \`catalog:\` protocol; a pnpm 10 install silently ` +
      `produces a lockfile that pnpm 11 then rewrites. Run \`corepack enable\` and let ` +
      `the packageManager field select the version — do not \`npm i -g pnpm\`.`
    );
  }
  return null;
}

/** @returns {string|null} failure reason, or null when the check passes. */
export function checkTypeScript(version) {
  const tooLow = compareVersions(version, TS_MIN) < 0;
  const tooHigh = compareVersions(version, TS_MAX_EXCLUSIVE) >= 0;
  if (!tooLow && !tooHigh) return null;
  return (
    `TypeScript resolves to ${version}, outside the required >=${TS_MIN} <${TS_MAX_EXCLUSIVE}.\n` +
    `  This is not a cosmetic version mismatch. typescript-eslint@8.67.0 declares a peer\n` +
    `  range of \`typescript >=4.8.4 <6.1.0\`. A TypeScript at or above 6.1.0 does not error —\n` +
    `  it SILENTLY DISABLES the type-aware ESLint rules, and those rules are what enforce the\n` +
    `  repo's locked rich-text constraint: Markdown AST is rendered to Lit templates and never\n` +
    `  through \`unsafeHTML\`. Losing them turns a mechanically enforced security property back\n` +
    `  into a code-review convention.\n` +
    `  Note that \`typescript@latest\` on npm is a 7.x release. Pin ${TS_MIN}.`
  );
}

/**
 * The catalog is the mechanism that makes a divergent version unexpressible.
 * An exact pin that grows a caret has quietly become a range.
 * @returns {string|null} failure reason, or null when the check passes.
 */
export function checkCatalogPins(workspaceYaml) {
  const mustBeExact = {
    typescript: 'the typescript-eslint peer ceiling depends on it',
    katex: 'KaTeX has documented XSS history (CVE-2025-23207); a bump is a revocation event',
    vue: 'two resolved copies of Vue are two reactivity systems, and the failure reads as a widget that stopped updating rather than as a version conflict',
    '@vitejs/plugin-vue':
      'the plugin compiles single-file components against a specific Vue compiler; a drifting pair is a compiler mismatch nobody sees until output changes',
    'vue-tsc':
      'it drives the host TypeScript, so a bump can carry the toolchain past the typescript-eslint 6.1.0 peer ceiling and silently disable the type-aware rules',
  };
  const found = {};
  for (const name of Object.keys(mustBeExact)) {
    const match = workspaceYaml.match(new RegExp(`^\\s+'?${name}'?:\\s*(\\S+)`, 'm'));
    if (!match) {
      return `pnpm-workspace.yaml has no catalog entry for \`${name}\`. The catalog pin is the only thing preventing a member package from expressing a divergent version.`;
    }
    const value = match[1];
    if (!/^\d+\.\d+\.\d+$/.test(value)) {
      return `pnpm-workspace.yaml pins \`${name}: ${value}\`, which is a range, not an exact version. It must be exact — ${mustBeExact[name]}.`;
    }
    found[name] = value;
  }
  return null;
}

/**
 * A transitive dependency can drag in its own TypeScript. Only a version at or
 * above the peer ceiling matters: it is the one that could capture the lint stack.
 * Older private copies (e.g. the one @arethetypeswrong/core vendors) are inert.
 * @returns {string|null} failure reason, or null when the check passes.
 */
export function checkLockfileTypeScript(lockfileText) {
  const offenders = new Set();
  const re = /(?<![\w-])typescript@(\d+\.\d+\.\d+[^\s:'")(]*)/g;
  let m;
  while ((m = re.exec(lockfileText)) !== null) {
    if (compareVersions(m[1], TS_MAX_EXCLUSIVE) >= 0) offenders.add(m[1]);
  }
  if (offenders.size > 0) {
    return (
      `pnpm-lock.yaml resolves TypeScript ${[...offenders].join(', ')}, at or above the ` +
      `${TS_MAX_EXCLUSIVE} peer ceiling. Something in the dependency graph pulled it in. ` +
      `Run \`pnpm why typescript\` to find the edge.`
    );
  }
  return null;
}

function resolvedPnpmVersion() {
  try {
    return execFileSync('pnpm', ['--version'], { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

function main() {
  const failures = [];

  const nodeVersion = process.versions.node;
  const nodeFailure = checkNode(nodeVersion);
  if (nodeFailure) failures.push(nodeFailure);

  const pnpmVersion = resolvedPnpmVersion();
  if (pnpmVersion === null) {
    failures.push(
      'pnpm is not on PATH. Run `corepack enable` — the pinned package manager is part of the reproducible toolchain, not a local preference.',
    );
  } else {
    const pnpmFailure = checkPnpm(pnpmVersion);
    if (pnpmFailure) failures.push(pnpmFailure);
  }

  let tsVersion = null;
  try {
    tsVersion = require('typescript/package.json').version;
  } catch {
    failures.push('TypeScript is not resolvable from the repo root. Run `pnpm install`.');
  }
  if (tsVersion !== null) {
    const tsFailure = checkTypeScript(tsVersion);
    if (tsFailure) failures.push(tsFailure);
  }

  const workspacePath = join(REPO_ROOT, 'pnpm-workspace.yaml');
  let catalogState = 'exact (typescript, katex, vue, @vitejs/plugin-vue, vue-tsc)';
  if (!existsSync(workspacePath)) {
    failures.push('pnpm-workspace.yaml is missing.');
    catalogState = 'missing';
  } else {
    const catalogFailure = checkCatalogPins(readFileSync(workspacePath, 'utf8'));
    if (catalogFailure) {
      failures.push(catalogFailure);
      catalogState = 'DRIFTED';
    }
  }

  const lockPath = join(REPO_ROOT, 'pnpm-lock.yaml');
  if (existsSync(lockPath)) {
    const lockFailure = checkLockfileTypeScript(readFileSync(lockPath, 'utf8'));
    if (lockFailure) failures.push(lockFailure);
  }

  if (failures.length > 0) {
    console.error('toolchain check FAILED:\n');
    for (const failure of failures) console.error(`  - ${failure}\n`);
    process.exit(1);
  }

  console.log(
    `toolchain OK — node ${nodeVersion} (>=${REQUIRED_NODE_MAJOR}), pnpm ${pnpmVersion} (==${REQUIRED_PNPM_VERSION}), typescript ${tsVersion} (>=${TS_MIN} <${TS_MAX_EXCLUSIVE}), catalog pins ${catalogState}`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
