// gate:cold-proof — every cold implementer's widget still passes the workspace's suite.
//
// Phase 6 sent an agent with no access to this repository into an empty directory with the
// published spec and suite, and it built a widget that passed. That widget is copied unchanged
// into `proofs/<run>/`. This gate grades each one with the suite AS IT IS IN THIS CHECKOUT, so
// a spec or suite change that would break an outsider's conformant widget fails here, in CI,
// rather than in somebody else's terminal after a release.
//
// Each run directory carries a `proof.json` naming what the agent built and how it graded it:
//
//   { "module": "dist/1.0.1/x.js", "compare": "...", "sidecar": "...", "config": "...",
//     "passes": ["A11Y-020", ...] }
//
// `passes` is the list of requirements the proof passed when it was frozen. Only `module` is
// required. The others are passed as `--compare`, `--sidecar` and `--config`
// when present. `--hostile` and `--isolated` are always passed, because the agent's own final
// run used them and a gate that graded less than the outsider did would pass more than they
// did.
//
// PASS RULE: the CLI wrote its results file, no result is `fail`, the CLI exited 0, and every
// requirement in `passes` is still `pass`. Every directory under proofs/ must carry a
// proof.json; one without is an error, not a skip. Any other exit (usage, environment,
// internal) fails the gate, because a run that could not grade has not shown the widget still
// passes.
//
// WHY `passes` AND NOT ONLY "NO FAIL". The likeliest way a spec or suite change breaks an
// outsider is not a `fail`: it is the widget no longer being graded at all. A config shape that
// changed, a property it no longer receives, a probe that cannot find its control, and the
// accessibility and telemetry checks quietly report `cantTell`. "No fail" stays green through all
// of that. A requirement newly reported `cantTell` that is not on the list is still allowed: a
// suite that learns to see more must not fail a widget for it.
//
// THE RESULTS FILE GOES TO A TEMP DIRECTORY. The CLI's default results file is tracked in git
// under packages/conformance, and a gate must not dirty the tree it checks.
//
//   node scripts/gate-cold-proof.mjs
//   node scripts/gate-cold-proof.mjs --proofs <dir>   (another proofs directory; for the gate's own negative control)

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// GATE_COLD_PROOF_CLI exists for scripts/gate-cold-proof-selftest.mjs, which needs a CLI that
// exits 0 without grading. Nothing else sets it.
const CLI = process.env.GATE_COLD_PROOF_CLI || join(REPO_ROOT, 'packages/conformance/bin/cli.js');

const argv = process.argv.slice(2);
const proofsFlag = argv.indexOf('--proofs');
const PROOFS = proofsFlag === -1 ? join(REPO_ROOT, 'proofs') : resolve(argv[proofsFlag + 1] ?? '');

function fail(message) {
  console.error(`gate:cold-proof FAILED — ${message}`);
  process.exit(1);
}

if (process.env.GATE_COLD_PROOF_CLI) console.log(`gate:cold-proof — using CLI override: ${CLI}`);
if (!existsSync(PROOFS)) fail(`no proofs directory at ${PROOFS}.`);

const runs = readdirSync(PROOFS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

// A run directory without its proof.json is a proof copied in and never graded. A skip would
// leave the gate green over it, and a warning scrolls past in CI.
const unlabelled = runs.filter((run) => !existsSync(join(PROOFS, run, 'proof.json')));
if (unlabelled.length > 0) {
  fail(
    unlabelled.map((run) => `${run} has no proof.json, so it would not be graded`).join('; ') +
      '. Add one (see proofs/README.md) or move the directory out of proofs/.',
  );
}

if (runs.length === 0) fail(`no proofs/<run>/proof.json under ${PROOFS}; nothing was graded.`);

const scratch = mkdtempSync(join(tmpdir(), 'webnubs-cold-proof-'));
const failures = [];

try {
  for (const run of runs) {
    const dir = join(PROOFS, run);
    const proof = JSON.parse(readFileSync(join(dir, 'proof.json'), 'utf8'));
    if (typeof proof.module !== 'string') {
      failures.push(`${run}: proof.json names no "module"`);
      continue;
    }

    const jsonPath = join(scratch, `${run}.json`);
    const args = [CLI, join(dir, proof.module)];
    if (proof.compare) args.push('--compare', join(dir, proof.compare));
    if (proof.sidecar) args.push('--sidecar', join(dir, proof.sidecar));
    if (proof.config) args.push('--config', join(dir, proof.config));
    args.push('--hostile', '--isolated', '--json', jsonPath);

    console.log(`gate:cold-proof — grading ${run}`);
    const result = spawnSync(process.execPath, args, { cwd: scratch, encoding: 'utf8' });
    const summary = (result.stdout.match(/^.*requirements? checked:.*$/m) ?? [null])[0];
    console.log(`  ${summary ?? '(no summary line printed)'}`);

    if (!existsSync(jsonPath)) {
      failures.push(
        `${run}: the suite exited ${result.status ?? `on ${result.signal}`} and wrote no results, ` +
          `so nothing was graded\n${result.stderr || result.stdout}`.slice(0, 2000),
      );
      continue;
    }
    const results = JSON.parse(readFileSync(jsonPath, 'utf8'));
    const failed = results.filter((entry) => entry.outcome === 'fail');
    const outcomes = new Map(results.map((entry) => [entry.requirementId, entry.outcome]));
    for (const id of Array.isArray(proof.passes) ? proof.passes : []) {
      if (outcomes.get(id) !== 'pass') {
        failures.push(
          `${run}: ${id} passed when this proof was frozen and is now ${outcomes.get(id) ?? 'missing'}`,
        );
      }
    }

    for (const entry of failed) {
      const detail = typeof entry.detail === 'string' ? entry.detail : JSON.stringify(entry.detail);
      failures.push(`${run}: ${entry.requirementId} failed — ${detail.slice(0, 300)}`);
    }
    if (result.status !== 0 && failed.length === 0) {
      failures.push(
        `${run}: the suite exited ${result.status ?? `on ${result.signal}`} without grading\n` +
          `${result.stderr || result.stdout}`.slice(0, 2000),
      );
    }
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

if (failures.length > 0) fail(`\n  ${failures.join('\n  ')}`);
console.log(`gate:cold-proof PASSED — ${runs.length} cold proof(s), no requirement failed.`);
