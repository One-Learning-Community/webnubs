#!/usr/bin/env node
// Negative proof that `scripts/check-citation-lines.mjs` actually fires.
//
// The checker passing tells you one of two things and does not distinguish them: either
// every line-numbered citation in `spec/coverage.json` agrees with the extractor, or the
// checker is incapable of disagreeing with anything. The second state reports success
// forever, and it is not a hypothetical shape for THIS checker in particular — its own
// header says so at length. Every `continue` in its loop is a silent skip, so a
// `spec/requirements.json` that changed shape, or a citation grammar that drifted away
// from the regex, produces a clean-looking line either way. This script rules that out by
// manufacturing each failure and requiring the checker to catch it.
//
// THE CHECKER READS RELATIVE PATHS, WHICH IS THE WHOLE MECHANISM HERE. It opens
// `spec/requirements.json` and `spec/coverage.json` relative to the process's working
// directory, so a probe is a `mkdtemp` directory holding nothing but its own two-file
// fixture pair and a child process whose `cwd` is that directory. Nothing under this
// repository's own `spec/` is read, written, or even present. That matters more than
// convenience: this gate runs while the real register is red and while it is green, and a
// probe that could be satisfied by the repository's state would prove nothing in either
// condition.
//
// FOUR PROBES, AND THE ARITHMETIC IS STATED HERE RATHER THAN LEFT TO BE INFERRED FROM
// THE ARRAY'S LENGTH. The count is ASSERTED against `EXPECTED_PROBE_COUNT`, and the
// number that ran is asserted separately from the number declared. The precedent is
// `scripts/gate-boundary-selftest.mjs`, whose header makes the argument: printing
// `PROBES.length` proves only that the array is as long as itself, and a probe deleted in
// a hurry would take the printed number down with it while the summary still read green.
//
// PROBE 1 IS A GREEN CONTROL AND IT IS NOT DECORATION. A fixture pair malformed in some
// way unrelated to citations — a mistyped `source` key, an `entries` array the checker
// cannot walk — makes both red probes exit 1 for the wrong reason, and a self-test that
// accepted any non-zero status would call that proof. The control is what separates "the
// checker fails on a stale citation" from "the checker fails on this fixture".
//
// PROBE 2 IS THE STALE CITATION: the defect the checker exists for. It asserts stderr
// names BOTH the cited line and the extracted line, because a checker that reported a
// mismatch without saying where to look would send the reader back to the file to find it
// by eye, which is the habit the script was written to replace.
//
// PROBE 3 IS THE ANTI-VACUITY FLOOR, and it asserts the floor's own explanation rather
// than merely a non-zero status. A run that failed for the wrong reason is not evidence
// the floor works — and for this probe the wrong reason is the likely one, since a
// fixture whose identifiers all miss is one edit away from a fixture that throws.
//
// PROBE 4 IS THE `--fix` WRITE PATH, and it is the only probe here that asserts an exit
// code the surrounding repository would otherwise read as a failure. `--fix` exits 1
// WHENEVER IT WROTE, so a run that repaired something can never be the run that reports
// green; without that, `--fix` becomes the reflexive answer to a red gate and the question
// of whether a citation was SUPPOSED to move stops being asked. The probe asserts three
// things in sequence and all three are the contract: the run exits 1, the register on disk
// now carries the extracted line, and a subsequent plain run of that same fixture exits 0.
// Dropping the third would leave "it wrote something" proven and "it wrote the right
// thing" assumed — which is the more expensive half, since a repair tool trusted to fix
// what a gate reports is trusted without being read.
//
// Every temporary directory is removed in a `finally` block, so a thrown assertion cannot
// leave a fixture tree behind.

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHECKER = join(REPO_ROOT, 'scripts', 'check-citation-lines.mjs');

// Asserted, not merely printed — see the header. Bump this only alongside a probe.
const EXPECTED_PROBE_COUNT = 4;

// The fixture's single requirement. The shape mirrors `spec/requirements.json` — a bare
// array of records each carrying `source.file` and `source.line` — because the checker
// builds `lineOf` from exactly those fields, and a fixture that agreed with the checker
// but not with the extractor would prove the checker against a file that does not exist.
const FIXTURE_FILE = 'spec/protocol/99-selftest.md';
const EXTRACTED_LINE = 142;
const STALE_LINE = 118;

/**
 * @param {string} id
 * @returns {Array<object>}
 */
const requirementsFixture = (id = 'SELFTEST-001') => [
  {
    id,
    section: 'SELFTEST',
    ordinal: 1,
    keyword: 'MUST',
    normative: true,
    target: 'widget',
    text: 'A fixture requirement that exists only to give a citation something to cite.',
    source: { file: FIXTURE_FILE, line: EXTRACTED_LINE },
  },
];

/**
 * @param {number} line
 * @returns {object}
 */
const registerFixture = (line) => ({
  notYetAssertedCeiling: 1,
  entries: [
    {
      id: 'SELFTEST-001',
      reason: 'target-not-yet-asserted',
      citation: `Written by scripts/gate-citations-selftest.mjs. Requirement prose at ${FIXTURE_FILE}:${line}.`,
    },
  ],
});

/**
 * @type {ReadonlyArray<{
 *   name: string,
 *   what: string,
 *   requirements: Array<object>,
 *   register: object,
 *   args?: ReadonlyArray<string>,
 *   expectedStatus: number,
 *   expectedFragments: ReadonlyArray<string>,
 *   forbiddenFragments?: ReadonlyArray<string>,
 *   then?: (
 *     dir: string,
 *     run: (args?: ReadonlyArray<string>) => {status: number | null, output: string},
 *   ) => string | null,
 * }>}
 */
const PROBES = [
  {
    name: 'green control',
    what: 'a citation whose line already agrees with the extractor',
    requirements: requirementsFixture(),
    register: registerFixture(EXTRACTED_LINE),
    expectedStatus: 0,
    expectedFragments: ['1 checked', '0 mismatch(es)'],
    // Named explicitly rather than inferred from the exit code: a checker that printed a
    // mismatch and exited 0 anyway would satisfy a status-only assertion, and the number
    // in that sentence is the thing a reader trusts.
    forbiddenFragments: ['SELFTEST-001: citation says'],
  },
  {
    name: 'stale citation',
    what: 'a citation pointing at a line the extractor no longer records',
    requirements: requirementsFixture(),
    register: registerFixture(STALE_LINE),
    expectedStatus: 1,
    expectedFragments: [
      '1 checked',
      '1 mismatch(es)',
      // Both numbers, in the one message. See the header.
      `SELFTEST-001: citation says ${FIXTURE_FILE}:${STALE_LINE}, extract says ${EXTRACTED_LINE}`,
    ],
  },
  {
    name: 'anti-vacuity floor',
    what: 'a requirements file whose identifiers no longer match, so every lookup misses',
    // The register still names `SELFTEST-001`; the requirements side names something
    // else, which is the cheapest faithful stand-in for the shape change the floor exists
    // to catch. Every `lineOf.get` returns undefined, every entry `continue`s, and the run
    // checks nothing while finding no mismatch.
    requirements: requirementsFixture('RENAMED-001'),
    register: registerFixture(EXTRACTED_LINE),
    expectedStatus: 1,
    expectedFragments: [
      '0 checked',
      // The floor's own words, not merely a non-zero status — a run that threw would also
      // exit non-zero and would prove nothing about the floor.
      'check-citation-lines FAILED',
      '0 citations were checked',
    ],
  },
  {
    name: '--fix write path',
    what: 'the repair mode rewriting a stale tail and refusing to report green for having done it',
    requirements: requirementsFixture(),
    register: registerFixture(STALE_LINE),
    args: ['--fix'],
    // NOT ZERO, AND THAT IS THE CONTRACT RATHER THAN A QUIRK. See the header.
    expectedStatus: 1,
    expectedFragments: ['rewrote 1 citation line', 'Exiting 1 ON PURPOSE'],
    then: (dir, run) => {
      const written = readFileSync(join(dir, 'spec', 'coverage.json'), 'utf8');
      if (!written.includes(`${FIXTURE_FILE}:${EXTRACTED_LINE}`)) {
        return (
          '`--fix` exited 1 but the register on disk does not carry ' +
          `${FIXTURE_FILE}:${EXTRACTED_LINE}. The exit status is the half of the contract that ` +
          'is cheap to satisfy by accident; this is the half that says it repaired the right ' +
          'thing.'
        );
      }
      if (written.includes(`${FIXTURE_FILE}:${STALE_LINE}`)) {
        return (
          `\`--fix\` left the stale tail ${FIXTURE_FILE}:${STALE_LINE} in the register beside ` +
          'the repair, so the rewrite appended rather than replaced.'
        );
      }
      const after = run();
      if (after.status !== 0) {
        return (
          `a plain run against the repaired fixture exited ${after.status} rather than 0, so ` +
          '`--fix` wrote something the check itself still rejects — the repair and the check ' +
          'disagree about what a current citation is, which is the exact divergence keeping ' +
          'both in one file was meant to prevent:\n' +
          after.output.trim()
        );
      }
      return null;
    },
  },
];

function fail(message) {
  console.error(`gate:citations-selftest FAILED — ${message}`);
  process.exit(1);
}

if (PROBES.length !== EXPECTED_PROBE_COUNT) {
  fail(
    `the roster declares ${PROBES.length} probes, but EXPECTED_PROBE_COUNT is ` +
      `${EXPECTED_PROBE_COUNT}. A probe was added or removed without the count moving with ` +
      'it. If the removal was deliberate, say so in the header and change the constant in ' +
      'the same commit — the constant exists so that deleting a probe costs a decision ' +
      'rather than a keystroke.',
  );
}

/**
 * Lay one probe's fixture pair down in a fresh temporary directory and return a runner
 * bound to it. The directory is the checker's `cwd`, which is what makes `spec/…` resolve
 * to the fixture rather than to this repository's published files.
 *
 * @param {(typeof PROBES)[number]} probe
 * @returns {{dir: string, run: (args?: ReadonlyArray<string>) => {status: number|null, output: string}}}
 */
function layFixture(probe) {
  const dir = mkdtempSync(join(tmpdir(), 'webnubs-citations-selftest-'));
  mkdirSync(join(dir, 'spec'), { recursive: true });
  writeFileSync(
    join(dir, 'spec', 'requirements.json'),
    `${JSON.stringify(probe.requirements, null, 2)}\n`,
    'utf8',
  );
  writeFileSync(
    join(dir, 'spec', 'coverage.json'),
    `${JSON.stringify(probe.register, null, 2)}\n`,
    'utf8',
  );

  const run = (args = []) => {
    const result = spawnSync(process.execPath, [CHECKER, ...args], { cwd: dir, encoding: 'utf8' });
    if (result.error) {
      fail(`could not run the checker for the "${probe.name}" probe: ${result.error.message}`);
    }
    return { status: result.status, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
  };

  return { dir, run };
}

let probesFired = 0;

for (const probe of PROBES) {
  const { dir, run } = layFixture(probe);

  try {
    const { status, output } = run(probe.args ?? []);

    if (status !== probe.expectedStatus) {
      console.error(output.trim());
      fail(
        `the checker exited ${status} against ${probe.what}, expected ${probe.expectedStatus}. ` +
          (probe.expectedStatus === 0
            ? 'The control fixture must be accepted; if it is not, the two red probes below it ' +
              'may be failing for a reason that has nothing to do with citations.'
            : 'A defect this checker exists to report went unreported, so every green run of it ' +
              'is evidence of less than it appears to be.'),
      );
    }

    for (const fragment of probe.expectedFragments) {
      if (!output.includes(fragment)) {
        console.error(output.trim());
        fail(
          `the checker's output against ${probe.what} never contains "${fragment}". The exit ` +
            'status was right and the message was not, which is the state in which a reader is ' +
            'told something failed and not what or where.',
        );
      }
    }

    for (const fragment of probe.forbiddenFragments ?? []) {
      if (output.includes(fragment)) {
        console.error(output.trim());
        fail(
          `the checker's output against ${probe.what} contains "${fragment}", which it must ` +
            'not. The control fixture is current, so a mismatch reported here means the ' +
            'comparison itself is wrong and every other probe is proving the wrong thing.',
        );
      }
    }

    // Probes whose claim continues past the first run — reading what was written, and
    // running the checker again over it. Returns the failure message or null.
    const followUp = probe.then?.(dir, run);
    if (followUp) fail(followUp);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  probesFired += 1;
  console.log(
    `gate:citations-selftest — "${probe.name}" held: the checker exited ${probe.expectedStatus} ` +
      `against ${probe.what}.`,
  );
}

// THE LOOP RAN AS MANY TIMES AS THERE ARE PROBES. Asserted rather than assumed: a
// `continue`, a filter, or an early `break` added later would each skip a probe while
// leaving every other line of output looking exactly as it does on a good run. The roster
// length was checked before the loop; this checks the loop.
if (probesFired !== EXPECTED_PROBE_COUNT) {
  fail(
    `${probesFired} of ${EXPECTED_PROBE_COUNT} probes ran. Some probe was skipped without ` +
      'failing, so the failure modes it covers are unproven and this run proves less than it ' +
      'appears to.',
  );
}

console.log(
  `gate:citations-selftest PASSED — ${EXPECTED_PROBE_COUNT} probes declared, ${probesFired} run, ` +
    'each manufacturing its own failure from a fixture in its own temporary directory. ' +
    "Nothing under this repository's spec/ was read or written, so the result is independent " +
    'of whether the published register is currently clean.',
);
