#!/usr/bin/env node
// Refuse any public workspace package that is not fit to publish to npm.
//
// A package is public unless its `package.json` says `"private": true`. For each one:
//
//   license      must be Apache-2.0, the reference implementation's licence.
//   repository   must point at the public repository, with `directory` set to the package's
//                path from the repository root, so npm links each package to its own source.
//   publishConfig.access must be "public": a scoped package is restricted by default.
//   publint      must report no errors about the manifest and its exports.
//   tarball      `pnpm pack --dry-run` must list no test, test-results, fixtures or screenshot
//                folder and no `.env` file.
//   symlinks     no symlink may sit under the package's `files` entries. `pnpm pack` leaves a
//                symlinked file out without a word, so a file the author meant to ship would be
//                missing from the tarball.
//
// A package that has to ship something the tarball rule refuses, as the conformance suite ships
// the fixture widgets it grades, lists path prefixes under `gatePublishable.allow` in its own
// `package.json`.
//
// GATE_PUBLISHABLE_ROOT points the gate at another workspace; its selftest uses that.
//
// Exit codes: 0 every public package passes, 1 one or more problems, 2 the workspace could not
// be read.

import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import { publint } from 'publint';
import { formatMessage } from 'publint/utils';

const ROOT =
  process.env.GATE_PUBLISHABLE_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
const REPOSITORY_URL = 'git+https://github.com/One-Learning-Community/webnubs.git';
const LICENSE = 'Apache-2.0';
const REFUSED = /(^|\/)(test|tests|test-results|fixtures|__screenshots__)\/|(^|\/)\.env/;

/** The workspace globs: `dir/*` adds every child of `dir`, `dir` itself, `!path` removes one. */
function workspaceDirs() {
  const yaml = readFileSync(join(ROOT, 'pnpm-workspace.yaml'), 'utf8');
  const block = /^packages:\n((?:[ \t]+(?:-.*|#.*)\n?)+)/m.exec(yaml);
  if (block === null) throw new Error('pnpm-workspace.yaml has no packages list');
  const entries = [...block[1].matchAll(/^[ \t]+-[ \t]+['"]?([^'"\n]+?)['"]?[ \t]*$/gm)].map(
    (match) => match[1],
  );
  const dirs = new Set();
  for (const entry of entries.filter((item) => !item.startsWith('!'))) {
    if (!entry.includes('*')) {
      dirs.add(entry);
      continue;
    }
    if (!entry.endsWith('/*')) throw new Error(`unsupported workspace glob ${entry}`);
    const parent = join(ROOT, entry.slice(0, -2));
    if (!existsSync(parent)) continue;
    for (const child of readdirSync(parent, { withFileTypes: true })) {
      if (child.isDirectory()) dirs.add(`${entry.slice(0, -2)}/${child.name}`);
    }
  }
  for (const entry of entries.filter((item) => item.startsWith('!'))) dirs.delete(entry.slice(1));
  return [...dirs].filter((dir) => existsSync(join(ROOT, dir, 'package.json'))).sort();
}

/** Every symlink under the package's `files` entries, package-relative. */
function symlinksIn(packageDir, files) {
  const found = [];
  const walk = (path) => {
    if (!lstatSafe(path)) return;
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) found.push(relative(packageDir, path));
    else if (stat.isDirectory()) {
      for (const child of readdirSync(path)) {
        if (child !== 'node_modules') walk(join(path, child));
      }
    }
  };
  for (const entry of files) walk(join(packageDir, entry));
  return found.sort();
}

/** `lstat` that answers false for a path that is not there, dangling links included. */
function lstatSafe(path) {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

/** @returns {string[]} the files `pnpm pack` would put in the tarball, package-relative. */
function packedFiles(packageDir) {
  const run = spawnSync('pnpm', ['pack', '--dry-run', '--json'], {
    cwd: packageDir,
    encoding: 'utf8',
  });
  if (run.status !== 0) throw new Error(`pnpm pack --dry-run failed:\n${run.stderr}`);
  const start = run.stdout.indexOf('{');
  return JSON.parse(run.stdout.slice(start)).files.map((entry) => entry.path);
}

async function checkPackage(dir) {
  const packageDir = join(ROOT, dir);
  const manifest = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
  const problems = [];

  if (manifest.license !== LICENSE) {
    problems.push(`license is ${JSON.stringify(manifest.license)}, not "${LICENSE}"`);
  }
  const repository = { type: 'git', url: REPOSITORY_URL, directory: dir };
  if (!isDeepStrictEqual(manifest.repository, repository)) {
    problems.push(
      `repository is ${JSON.stringify(manifest.repository)}, not ${JSON.stringify(repository)}`,
    );
  }
  if (manifest.publishConfig?.access !== 'public') {
    problems.push('publishConfig.access is not "public"');
  }

  const { messages } = await publint({ pkgDir: packageDir, level: 'error', pack: 'pnpm' });
  for (const message of messages) {
    problems.push(`publint: ${formatMessage(message, manifest) ?? message.code}`);
  }

  const allow = manifest.gatePublishable?.allow ?? [];
  for (const file of packedFiles(packageDir)) {
    if (REFUSED.test(file) && !allow.some((prefix) => file.startsWith(prefix))) {
      problems.push(`ships ${file}`);
    }
  }
  for (const link of symlinksIn(packageDir, manifest.files ?? [])) {
    problems.push(`${link} is a symlink, which pnpm pack leaves out`);
  }

  return problems.map((problem) => `${manifest.name}: ${problem}`);
}

let dirs;
try {
  dirs = workspaceDirs();
} catch (error) {
  console.error(`gate:publishable — could not read the workspace in ${ROOT}: ${error.message}`);
  process.exit(2);
}

const problems = [];
let checked = 0;
for (const dir of dirs) {
  const manifest = JSON.parse(readFileSync(join(ROOT, dir, 'package.json'), 'utf8'));
  if (manifest.private === true) continue;
  checked += 1;
  problems.push(...(await checkPackage(dir)));
}

if (problems.length > 0) {
  console.error(
    `gate:publishable FAILED — ${problems.length} problem(s) in ${checked} public package(s)`,
  );
  for (const problem of problems) console.error(problem);
  process.exit(1);
}
console.log(
  `gate:publishable PASSED — ${checked} public package(s), each publishable (${relative(process.cwd(), ROOT) || '.'}).`,
);
