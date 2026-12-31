#!/usr/bin/env node
// Negative proof that `scripts/gate-publishable.mjs` refuses each kind of package it exists to
// keep off npm, and passes a clean one.
//
// Each probe is a throwaway pnpm workspace with one package, `packages/p`, built from a clean
// manifest and then broken in one way. The gate is pointed at it through GATE_PUBLISHABLE_ROOT.
// A failing probe must name its own package and problem, so a gate that fails for an unrelated
// reason (a crash, a pack error) does not count as proof.

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATE = join(dirname(fileURLToPath(import.meta.url)), 'gate-publishable.mjs');
const EXPECTED_PROBE_COUNT = 7;
const NAME = '@probe/p';

/** A manifest that passes every check. */
const cleanManifest = () => ({
  name: NAME,
  version: '0.0.0',
  type: 'module',
  license: 'Apache-2.0',
  repository: {
    type: 'git',
    url: 'git+https://github.com/One-Learning-Community/webnubs.git',
    directory: 'packages/p',
  },
  publishConfig: { access: 'public' },
  exports: { '.': './src/index.js', './package.json': './package.json' },
  files: ['src'],
});

const PROBES = [
  {
    label: 'a missing license',
    edit: ({ manifest }) => delete manifest.license,
    expect: `${NAME}: license`,
  },
  {
    label: 'a wrong repository.directory',
    edit: ({ manifest }) => (manifest.repository.directory = 'packages/elsewhere'),
    expect: `${NAME}: repository`,
  },
  {
    label: 'a test file in the tarball',
    edit: ({ dir, manifest }) => {
      manifest.files.push('test');
      mkdirSync(join(dir, 'test'));
      writeFileSync(join(dir, 'test', 'x.test.js'), 'export {};\n');
    },
    expect: `${NAME}: ships test/x.test.js`,
  },
  {
    label: 'a file reached through a symlink',
    edit: ({ dir }) => {
      writeFileSync(join(dir, 'outside.js'), 'export {};\n');
      symlinkSync('../outside.js', join(dir, 'src', 'linked.js'));
    },
    expect: `${NAME}: src/linked.js is a symlink, which pnpm pack leaves out`,
  },
  {
    label: 'fixtures allowed by the package itself',
    edit: ({ dir, manifest }) => {
      manifest.files.push('fixtures');
      manifest.gatePublishable = { allow: ['fixtures/'] };
      mkdirSync(join(dir, 'fixtures'));
      writeFileSync(join(dir, 'fixtures', 'widget.js'), 'export {};\n');
    },
    expect: null,
  },
  {
    label: 'a package the workspace names by its folder',
    edit: () => {},
    named: true,
    expect: '@probe/named: license',
  },
  { label: 'a clean package beside a private one', edit: () => {}, expect: null },
];

if (PROBES.length !== EXPECTED_PROBE_COUNT) {
  console.error(
    `gate:publishable-selftest FAILED — ${PROBES.length} probes declared, expected ${EXPECTED_PROBE_COUNT}.`,
  );
  process.exit(1);
}

/** A one-package workspace, edited by the probe, plus a private package the gate must skip. */
function workspace(probe) {
  const root = mkdtempSync(join(tmpdir(), 'gate-publishable-'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'root', private: true }));
  writeFileSync(
    join(root, 'pnpm-workspace.yaml'),
    `packages:\n  - 'packages/*'\n${probe.named ? "  - 'named'\n" : ''}`,
  );
  if (probe.named) {
    const manifest = { ...cleanManifest(), name: '@probe/named' };
    manifest.repository = { ...manifest.repository, directory: 'named' };
    delete manifest.license;
    mkdirSync(join(root, 'named', 'src'), { recursive: true });
    writeFileSync(join(root, 'named', 'src', 'index.js'), 'export const x = 1;\n');
    writeFileSync(join(root, 'named', 'package.json'), JSON.stringify(manifest));
  }

  const dir = join(root, 'packages', 'p');
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'src', 'index.js'), 'export const x = 1;\n');
  writeFileSync(join(dir, 'LICENSE'), 'Apache License 2.0\n');
  const manifest = cleanManifest();
  probe.edit({ dir, manifest });
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  // Private, unlicensed and shipping tests: every check would fail it if the gate looked.
  const hidden = join(root, 'packages', 'hidden');
  mkdirSync(join(hidden, 'test'), { recursive: true });
  writeFileSync(join(hidden, 'test', 'a.test.js'), 'export {};\n');
  writeFileSync(
    join(hidden, 'package.json'),
    JSON.stringify({ name: '@probe/hidden', private: true }),
  );
  return root;
}

const failures = [];
for (const probe of PROBES) {
  const root = workspace(probe);
  try {
    const run = spawnSync(process.execPath, [GATE], {
      encoding: 'utf8',
      env: { ...process.env, GATE_PUBLISHABLE_ROOT: root },
    });
    const output = `${run.stdout}${run.stderr}`;
    if (probe.expect === null) {
      if (run.status !== 0)
        failures.push(`${probe.label}: expected exit 0, got ${run.status}\n${output}`);
    } else if (run.status !== 1) {
      failures.push(`${probe.label}: expected exit 1, got ${run.status}\n${output}`);
    } else if (!output.includes(probe.expect)) {
      failures.push(`${probe.label}: expected "${probe.expect}" in\n${output}`);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

if (failures.length > 0) {
  console.error(`gate:publishable-selftest FAILED\n${failures.join('\n\n')}`);
  process.exit(1);
}
console.log(`gate:publishable-selftest PASSED — ${PROBES.length} probes, each for its own reason.`);
