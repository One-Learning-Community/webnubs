#!/usr/bin/env node
// The manifest-level half of the CONF-01 boundary check.
//
// dependency-cruiser reads source. It cannot see a dependency declared in
// `packages/conformance/package.json` that no source file imports yet — and that
// declaration is the leak, because it puts the reference implementation into the
// conformance package's resolved tree and therefore into its published tarball's
// install graph. This script reads the manifest and the resolved tree, so it sees
// exactly what dependency-cruiser cannot.
//
// NOT `pnpm why`. `pnpm why @webnubs/viewer --filter @webnubs/conformance --json`
// prints `[]` even when the conformance manifest declares `"@webnubs/viewer":
// "workspace:*"` and pnpm has linked it — verified against pnpm 11.21.0. A gate
// built on it would report success against a real, live leak, which is the single
// failure mode this file exists to prevent. `pnpm list --depth Infinity --json`
// reports the link correctly.
//
// The forbidden package list is derived from the depcruise rule rather than
// duplicated, so a new implementation package added under `packages/` is covered by
// both checks or neither — the two can never silently drift apart.

import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RULE_NAME = 'conformance-must-not-import-implementation';
const CONFORMANCE_MANIFEST = join(REPO_ROOT, 'packages/conformance/package.json');
const DEPENDENCY_FIELDS = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
];

function fail(message) {
  console.error(`gate:boundary-why FAILED — ${message}`);
  process.exit(1);
}

const require = createRequire(import.meta.url);
const depcruiseConfig = require(join(REPO_ROOT, '.dependency-cruiser.cjs'));
const rule = depcruiseConfig.forbidden?.find((entry) => entry.name === RULE_NAME);
if (!rule?.to?.path) {
  fail(`.dependency-cruiser.cjs has no "${RULE_NAME}" rule with a \`to.path\` to derive from.`);
}

// dependency-cruiser accepts `path` as a string OR an array of alternatives, and as of
// 2026-08-17 the array form is live in that same file — `browser-tier-must-not-import-
// code-generating-validator`'s `from` uses it. So this rule's `to` becoming an array is
// now a plausible edit rather than a hypothetical one, and `new RegExp(['a','b'])`
// stringifies to `/a,b/`: a pattern that matches no directory and quietly reduces this
// gate to nothing. The vacuity check further down would catch it, but it would report
// "an implementation package was renamed out from under the rule", which is a true
// sentence about the wrong problem and would send the next reader to the wrong file.
const patternAlternatives = [].concat(rule.to.path);
if (patternAlternatives.some((alternative) => typeof alternative !== 'string')) {
  fail(`the "${RULE_NAME}" rule's \`to.path\` holds a non-string alternative; cannot derive.`);
}
const forbiddenPathPattern = new RegExp(patternAlternatives.map((p) => `(?:${p})`).join('|'));

// Every workspace package whose directory the depcruise rule forbids importing.
const packagesDir = join(REPO_ROOT, 'packages');
const forbiddenPackages = new Set();
for (const entry of existsSync(packagesDir) ? readdirSync(packagesDir) : []) {
  const manifestPath = join(packagesDir, entry, 'package.json');
  if (!existsSync(manifestPath)) continue;
  if (!forbiddenPathPattern.test(`packages/${entry}/`)) continue;
  const { name } = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (name) forbiddenPackages.add(name);
}

if (forbiddenPackages.size === 0) {
  fail(
    `no workspace package under packages/ matches the "${RULE_NAME}" rule's \`to\` pattern ` +
      `(${rule.to.path}), so this check would pass vacuously. Either an implementation ` +
      'package was renamed out from under the rule, or the placeholder was deleted.',
  );
}
const forbiddenList = [...forbiddenPackages].sort().join(', ');

if (!existsSync(CONFORMANCE_MANIFEST)) {
  console.log(
    'gate:boundary-why SKIPPED — conformance package not present yet ' +
      '(packages/conformance/package.json does not exist). This is a skip, NOT a pass: ' +
      'nothing was checked. Once the package exists this run will verify that none of ' +
      `[${forbiddenList}] appears in its resolved dependency tree.`,
  );
  process.exit(0);
}

const conformanceManifest = JSON.parse(readFileSync(CONFORMANCE_MANIFEST, 'utf8'));
const conformanceName = conformanceManifest.name;
const leaks = [];

// Check 1 — the declaration itself. This is the leak the check is named for: a
// dependency in the manifest that no source file imports.
for (const field of DEPENDENCY_FIELDS) {
  for (const declared of Object.keys(conformanceManifest[field] ?? {})) {
    if (forbiddenPackages.has(declared)) {
      leaks.push(`${declared} — declared in ${conformanceName}'s "${field}"`);
    }
  }
}

// Check 2 — the resolved tree, which additionally catches a forbidden package
// arriving transitively through some other dependency.
const listed = spawnSync(
  'pnpm',
  ['list', '--filter', conformanceName, '--depth', 'Infinity', '--json'],
  { cwd: REPO_ROOT, encoding: 'utf8' },
);
if (listed.error) {
  fail(`could not run \`pnpm list\`: ${listed.error.message}`);
}
if (listed.status !== 0) {
  fail(`\`pnpm list\` exited ${listed.status}:\n${(listed.stderr ?? '').trim()}`);
}

let projects;
try {
  projects = JSON.parse((listed.stdout ?? '').trim() || '[]');
} catch {
  fail(`\`pnpm list\` produced output that is not JSON:\n${(listed.stdout ?? '').trim()}`);
}
if (projects.length === 0) {
  fail(
    `\`pnpm list --filter ${conformanceName}\` matched no project even though ` +
      `${CONFORMANCE_MANIFEST} exists. Run \`pnpm install\` — an unresolved workspace ` +
      'would make this check pass vacuously.',
  );
}

// `unsavedDependencies` is deliberately not walked: pnpm reports every hoisted root
// devDependency there for every workspace project, so it says nothing about what
// the conformance package itself resolves.
function walk(node, trail) {
  for (const field of DEPENDENCY_FIELDS) {
    for (const [name, child] of Object.entries(node[field] ?? {})) {
      const path = [...trail, name];
      if (forbiddenPackages.has(name)) {
        leaks.push(`${name} — resolved via ${path.join(' → ')}`);
      }
      if (child && typeof child === 'object') walk(child, path);
    }
  }
}
for (const project of projects) walk(project, [conformanceName]);

if (leaks.length > 0) {
  for (const leak of [...new Set(leaks)]) console.error(`  ${leak}`);
  fail(
    `CONF-01: the reference implementation appears in ${conformanceName}'s dependency ` +
      'graph (paths above). A conformance suite that resolves the implementation it is ' +
      'meant to be independent of produces a claim about that implementation, not about ' +
      "the spec. Remove the declaration from the conformance package's manifest.",
  );
}

console.log(
  `gate:boundary-why PASSED — none of [${forbiddenList}] is declared in ` +
    `${conformanceName}'s manifest or present in its resolved dependency tree.`,
);
