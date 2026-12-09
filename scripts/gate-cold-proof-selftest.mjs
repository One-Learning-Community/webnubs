#!/usr/bin/env node
// Negative proof that `scripts/gate-cold-proof.mjs` fails on the two silent paths it once let
// through. Neither probe opens a browser: one points the gate at a stub CLI through
// GATE_COLD_PROOF_CLI, the other never gets as far as running the CLI at all.
//
// PROBE 1, A RUN THAT WROTE NO RESULTS. A CLI that exits 0 without writing its results file
// has graded nothing, and with no results there is nothing for `passes` or "no fail" to find
// wrong. The gate must say so by name rather than pass.
//
// PROBE 2, A PROOF DIRECTORY WITH NO proof.json. A run copied in without its proof.json used to
// be skipped, so the gate went green over a proof it never graded. A warning would scroll past
// in CI; the gate fails instead.
//
// Each probe asserts the gate's own message, so a gate failing for an unrelated reason (a bad
// fixture, a crash) does not count as proof.

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATE = join(dirname(fileURLToPath(import.meta.url)), 'gate-cold-proof.mjs');
const EXPECTED_PROBE_COUNT = 2;

function runGate(proofs, env = {}) {
  return spawnSync(process.execPath, [GATE, '--proofs', proofs], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

function writeProof(proofs, run, proof) {
  mkdirSync(join(proofs, run), { recursive: true });
  writeFileSync(join(proofs, run, 'proof.json'), JSON.stringify(proof));
}

const PROBES = [
  {
    name: 'a suite run that exits 0 and writes no results file fails the gate',
    expect: 'wrote no results',
    run(scratch) {
      const proofs = join(scratch, 'proofs');
      writeProof(proofs, 'silent', { module: 'widget.js', passes: [] });
      const stub = join(scratch, 'stub-cli.mjs');
      writeFileSync(stub, 'process.exit(0);\n');
      return runGate(proofs, { GATE_COLD_PROOF_CLI: stub });
    },
  },
  {
    name: 'a proof directory without proof.json fails the gate',
    expect: 'has no proof.json',
    run(scratch) {
      const proofs = join(scratch, 'proofs');
      mkdirSync(join(proofs, 'forgotten'), { recursive: true });
      return runGate(proofs);
    },
  },
];

if (PROBES.length !== EXPECTED_PROBE_COUNT) {
  console.error(
    `gate:cold-proof-selftest FAILED — ${PROBES.length} probes declared, expected ${EXPECTED_PROBE_COUNT}.`,
  );
  process.exit(1);
}

const problems = [];
let ran = 0;
for (const probe of PROBES) {
  const scratch = mkdtempSync(join(tmpdir(), 'webnubs-cold-proof-selftest-'));
  try {
    const result = probe.run(scratch);
    ran += 1;
    const output = `${result.stdout}${result.stderr}`;
    if (result.status === 0) problems.push(`${probe.name}: the gate passed\n${output}`);
    else if (!output.includes(probe.expect)) {
      problems.push(`${probe.name}: the gate failed without saying "${probe.expect}"\n${output}`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (ran !== EXPECTED_PROBE_COUNT)
  problems.push(`${ran} probes ran, expected ${EXPECTED_PROBE_COUNT}`);
if (problems.length > 0) {
  console.error(`gate:cold-proof-selftest FAILED\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(
  `gate:cold-proof-selftest PASSED — ${ran} probes, each failed the gate for its own reason.`,
);
