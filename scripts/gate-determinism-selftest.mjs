#!/usr/bin/env node
// Negative proof that `scripts/gate-determinism.mjs` never deletes build output that git
// tracks. The gate removes every output directory before it builds, and a committed one
// (the cold-proof gate grades those exact bytes) is not a build product. The probe builds a
// scratch git repo holding one tracked `dist` and one untracked `dist`, and asserts the gate's
// finder returns only the untracked one.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { findOutputDirs, orderBuildConfigs } from './gate-determinism.mjs';

const scratch = mkdtempSync(join(tmpdir(), 'webnubs-determinism-selftest-'));
const problems = [];
try {
  const root = realpathSync(scratch);
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
  git('init', '-q');
  mkdirSync(join(root, 'proofs', 'x', 'dist'), { recursive: true });
  writeFileSync(join(root, 'proofs', 'x', 'dist', 'a.js'), 'export {};\n');
  git('add', '.');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '-m', 'fixture');
  mkdirSync(join(root, 'pkg', 'dist'), { recursive: true });
  writeFileSync(join(root, 'pkg', 'dist', 'b.js'), 'export {};\n');

  const found = findOutputDirs(root);
  const expected = [join(root, 'pkg', 'dist')];
  if (JSON.stringify(found) !== JSON.stringify(expected)) {
    problems.push(
      `expected ${JSON.stringify(expected)}, the finder returned ${JSON.stringify(found)}`,
    );
  }

  // A sidecar whose name sorts before `js` (`authoring`) must still be built after the main
  // configuration, or the main build empties `dist` and deletes it.
  const ordered = orderBuildConfigs([
    join(root, 'b', 'vite.config.js'),
    join(root, 'a', 'vite.config.zeta.js'),
    join(root, 'a', 'vite.config.authoring.js'),
    join(root, 'a', 'vite.config.js'),
  ]);
  const wanted = [
    join(root, 'a', 'vite.config.js'),
    join(root, 'a', 'vite.config.authoring.js'),
    join(root, 'a', 'vite.config.zeta.js'),
    join(root, 'b', 'vite.config.js'),
  ];
  if (JSON.stringify(ordered) !== JSON.stringify(wanted)) {
    problems.push(
      `build order: expected ${JSON.stringify(wanted)}, got ${JSON.stringify(ordered)}`,
    );
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

if (problems.length > 0) {
  console.error(`gate:determinism-selftest FAILED\n${problems.join('\n')}`);
  process.exit(1);
}
console.log(
  'gate:determinism-selftest: the finder skips a dist git tracks and returns one it does not, and a main configuration is built before its sidecars.',
);
