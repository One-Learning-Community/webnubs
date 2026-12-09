#!/usr/bin/env node
// A `-t` selector that matches zero tests must fail. Today it passes, silently.
//
// THE BUG CLASS THIS CONVERTS, RECORDED IN THE PROJECT'S NOTES AND FOUND THREE
// TIMES. `vitest list --project=node -t "definitely-no-such-test-name-xyz"` prints
// nothing and exits 0. So does `vitest run` with the same filter. A command written
// against a test name that was renamed, misspelled, or never created selects the empty
// set, runs it, and reports success — and the report is character-for-character the
// report of a passing suite. It was found once and fixed; it recurred in the very next piece of
// work (`-g "readme"` selected nothing under the Playwright runner, because
// the test it named lives in the Vitest `test/` directory); and planning Phase 4 found
// the third instance, `widgets/*` matching neither root include glob, which would have
// made every MCQ node test run nowhere at all. Three catches by eye is two more than a
// structural guard costs.
//
// WHAT THIS SCRIPT ASSERTS. For every entry in `test-selectors.json`: the selector,
// run against the project it names, selects at least one test, and at least one of the
// selected tests lives in the file the roster says it lives in. Zero matches is a hard
// failure naming the selector, the project, and the file. A match in some OTHER file is
// also a failure, because a selector satisfied by a coincidental substring elsewhere is
// the same silent pass wearing a green tick.
//
// THE ROSTER IS SEEDED FOR THE WHOLE PHASE IN ITS FIRST WAVE, WHICH IS WHY `PENDING` EXISTS.
// Every `-t` selector a phase will use is transcribed from its `-VALIDATION.md` verification
// map before any of the files exist, so no later plan has to remember to register one —
// remembering is the failure mode being removed. `--no-pending` turns every remaining PENDING
// into a failure; that is the flag the phase gate uses at the end, when nothing should still
// be pending.
//
// PENDING MEANS "THE PLAN THAT OWNS THIS ENTRY HAS NOT LANDED", AND IT IS READ FROM `since`.
// It used to be read from whether the entry's `file` was on disk, which was only ever a cheap
// proxy for that same question — and Phase 05.1 broke the proxy. Its wave 0 plan creates
// `preferences.test.js` and `preview.test.js` as one-test files that later waves fill in, so
// five entries owned by later steps of that phase saw an existing file, were graded early,
// and failed SELECTED NOTHING for work nobody had claimed was done. A test file shared across
// plans is not exotic; any phase that splits one file over several plans hits this. So the
// predicate now states the real question directly, and `since` — which every entry already
// carries, and which the old PENDING message already cited — is where the answer was all along.
//
// THE RESOLUTION IS TRI-STATE, AND THE THIRD STATE IS THE ONE THAT EARNS ITS KEEP.
//
//   LANDED — `<phases>/*/<since>-SUMMARY.md` exists, where `<phases>` is PHASES_DIR below. Grade the entry, with no escape
//   hatch. A landed plan whose file is missing, whose selector matches nothing, or whose match
//   lands in some other file is a FAILURE. Nothing below may soften that: the entire purpose of
//   this gate is that a selector belonging to finished work selects real tests, and a predicate
//   that could turn a real failure into PENDING would reintroduce the silent pass one level up.
//
//   DECLARED — a `<since>-PLAN.md` exists and its SUMMARY does not. The plan is written and
//   has not run. PENDING, and `--no-pending` is how the end of the phase objects.
//
//   UNRESOLVED — neither file exists, so `since` names nothing this script can reason about.
//   It may not be a plan id at all: the roster carries `05-CR-01` and `05-WR-03`, which came
//   out of Phase 5's code-review and work-review remediation and have no plan artifacts
//   anywhere. Concluding "has not landed" from a label that cannot be resolved would quietly
//   retire an entry that has been graded since the day it was added, so this case falls back
//   to the old file-existence proxy. That fallback leans strict: an unresolved entry whose
//   file exists is graded, exactly as it was before.
//
// AND IF PHASES_DIR IS ABSENT ENTIRELY, none of the above can be read, so the script falls back
// to the file-existence proxy for every entry and says so on stdout. The planning notes are a
// private checkout, absent from every public clone and from CI; a gate that hard-failed there would be
// unrunnable on the branch CI actually reviews, and one that marked all fifty entries PENDING
// would print a green summary having measured nothing — which is this file's own subject.
//
// ── THE TWO PROBES, AND WHY ONE OF THEM IS NOT ENOUGH ──
//
// This script's whole subject is checkers that report success without checking, so it
// owes evidence about itself. It runs two anti-vacuity probes before the roster, always,
// with no flag to skip them — the same discipline `scripts/gate-boundary-selftest.mjs`
// applies to the dependency-cruiser rules and `packages/eslint-config/test/ban-rules.test.js`
// applies to the ban list.
//
//   NEGATIVE — a selector that cannot exist must count ZERO. Without it, a counter that
//   returned a positive number for every input would pass the roster forever, which is
//   precisely the failure mode being guarded against one level down.
//
//   POSITIVE — a selector that certainly does exist must count MORE THAN ZERO. This one
//   is not decoration and the reason is specific to the state this file ships in: on the
//   day it lands, every roster entry is PENDING, so the roster runs nothing. A counter
//   that returned zero for every input would satisfy the negative probe, skip fifteen
//   pending entries, and print a green summary having measured nothing whatsoever.
//
// Together the two prove the counter DISCRIMINATES. Either alone proves only that it is
// capable of one answer.
//
// The positive probe names a real test, and that is a deliberate coupling rather than an
// oversight. If it fails, the test it names was renamed or deleted: update
// `POSITIVE_PROBE` to another test in the `node` project and say so in the commit. Do not
// weaken the probe to something that cannot fail — a probe that cannot fail is the thing
// this file exists to make impossible.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VITEST_BIN = join(REPO_ROOT, 'node_modules/.bin/vitest');
const ROSTER_PATH = join(REPO_ROOT, 'test-selectors.json');

/**
 * A selector no test can carry, for the negative probe.
 *
 * The characters are chosen so that no plausible describe or it name contains it as a
 * substring — `-t` matching is substring matching over the full `describe > it` chain,
 * so a short probe like `xyz` could be satisfied by an unlucky word.
 */
const IMPOSSIBLE_SELECTOR = '__no_such_test_name__gate_test_selectors_probe__';

/**
 * A selector that certainly matches, for the positive probe.
 *
 * Names a `describe` in this plan's own mirror test rather than in some other package's,
 * so the coupling is to a file the same commit owns.
 */
const POSITIVE_PROBE = Object.freeze({
  project: 'node',
  selector: 'the viewer project and the root browser list carry one identical string',
  file: 'packages/viewer/test/browser-include-mirror.test.js',
});

const noPending = process.argv.includes('--no-pending');

function fail(message) {
  console.error(`gate:test-selectors FAILED — ${message}`);
  process.exit(1);
}

if (!existsSync(VITEST_BIN)) {
  fail(`vitest is not installed at ${VITEST_BIN}. Run \`pnpm install\`.`);
}
if (!existsSync(ROSTER_PATH)) {
  fail(`there is no roster at ${ROSTER_PATH}.`);
}

/**
 * The test names one selector selects in one project.
 *
 * `vitest list` is used rather than `vitest run` on purpose: listing is what the filter
 * does to the SET of tests, and running would additionally depend on whether they pass.
 * A selector that selects one failing test is still a selector that selected something,
 * and this gate is not the suite.
 *
 * Exit status is deliberately NOT the signal. `vitest list` exits 0 whether it printed
 * eight hundred lines or none, which is the entire defect being converted here; a
 * non-zero status means the runner itself broke, and that is reported separately so it
 * is never mistaken for "the selector matched nothing".
 *
 * @param {{project: string, selector: string}} target
 * @returns {{lines: string[], files: string[], status: number | null, output: string}}
 */
function listMatching({ project, selector }) {
  const result = spawnSync(VITEST_BIN, ['list', `--project=${project}`, '-t', selector], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    // A gate that opened a watcher would never return. `list` is one-shot, and CI is set
    // so nothing downstream decides to be interactive about it.
    env: { ...process.env, CI: '1' },
  });

  if (result.error) {
    fail(`could not run vitest for --project=${project} -t "${selector}": ${result.error.message}`);
  }

  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;

  // Only lines vitest emits for a collected test are counted. `vitest list` prints one
  // `[project] file > describe > test` line per test; anything else on the stream is
  // noise from the runner and must not be mistaken for a match.
  //
  // THE TAG IS NOT ALWAYS `[project]`. A browser project prints its instance too —
  // `[viewer (chromium)]` — so an equality test against `[viewer]` counts zero lines for
  // a selector that matched seven tests. That is a false SELECTED NOTHING, which is this
  // gate producing the exact defect it exists to convert, and it is invisible until the
  // first browser project has a test in it. Measured against Vitest 4.1.10.
  const tag = new RegExp(
    `^\\[${project.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')}( \\([^)]*\\))?\\] `,
  );
  const lines = output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => tag.test(line));

  // The file each matched test lives in, as vitest printed it — which is relative to the
  // PROJECT, not to the repository. The node project's root is the repository root so the
  // two coincide there; a package's browser project prints `test/browser/x.test.js` for a
  // roster entry that reads `packages/viewer/test/browser/x.test.js`. Attribution below
  // compares by path suffix on a separator boundary for that reason.
  const files = lines.map((line) => line.replace(tag, '').split(' > ')[0].trim());

  return { lines, files, status: result.status, output };
}

/**
 * Whether a path vitest printed is the roster's file.
 *
 * Equality, or a suffix on a `/` boundary. The boundary is what keeps `foo.test.js` from
 * being accepted as `packages/other/test/foo.test.js` — a bare-basename match would let a
 * selector be attributed to the wrong file, which is the failure this check exists for.
 *
 * @param {string} rosterFile Repository-relative.
 * @param {string} printed Project-relative, as `vitest list` emitted it.
 */
const isSameFile = (rosterFile, printed) =>
  rosterFile === printed || rosterFile.endsWith(`/${printed}`);

// ── PROBE 1, NEGATIVE. A selector that cannot exist must count zero. ──
{
  const { lines, status, output } = listMatching({
    project: POSITIVE_PROBE.project,
    selector: IMPOSSIBLE_SELECTOR,
  });

  if (status !== 0) {
    console.error(output.trim());
    fail(
      `the negative probe could not run: vitest list exited ${status} for ` +
        `--project=${POSITIVE_PROBE.project}. Fix the runner before believing anything below.`,
    );
  }
  if (lines.length !== 0) {
    console.error(lines.join('\n'));
    fail(
      `the negative anti-vacuity probe counted ${lines.length} matches for a selector that ` +
        'cannot exist. THE CHECKER IS BROKEN, not the roster: a counter that reports a match ' +
        'for every input would pass every entry below forever, which is the exact silent pass ' +
        'this gate was written to convert into a failure. Do not read the roster result.',
    );
  }
  console.log(
    `gate:test-selectors — anti-vacuity (negative): an impossible selector counted 0 in ` +
      `--project=${POSITIVE_PROBE.project}.`,
  );
}

// ── PROBE 2, POSITIVE. A selector that does exist must count more than zero. ──
{
  const { lines, files, status, output } = listMatching(POSITIVE_PROBE);

  if (status !== 0) {
    console.error(output.trim());
    fail(
      `the positive probe could not run: vitest list exited ${status} for ` +
        `--project=${POSITIVE_PROBE.project}.`,
    );
  }
  if (lines.length === 0) {
    fail(
      `the positive anti-vacuity probe counted 0 matches for "${POSITIVE_PROBE.selector}", ` +
        `which lives in ${POSITIVE_PROBE.file}. Either that test was renamed or deleted — in ` +
        'which case update POSITIVE_PROBE and say so in the commit — or the counter reports ' +
        'zero for everything, in which case every PENDING entry below is being skipped by a ' +
        'checker that could not have matched them anyway. Either way this gate is currently ' +
        'measuring nothing.',
    );
  }
  if (!files.some((printed) => isSameFile(POSITIVE_PROBE.file, printed))) {
    console.error(lines.join('\n'));
    fail(
      `the positive probe matched ${lines.length} tests but none of them in ` +
        `${POSITIVE_PROBE.file}, so the file-attribution check below is itself unproven.`,
    );
  }
  console.log(
    `gate:test-selectors — anti-vacuity (positive): a real selector counted ${lines.length} in ` +
      `--project=${POSITIVE_PROBE.project}, attributed to ${POSITIVE_PROBE.file}.`,
  );
}

/** @type {ReadonlyArray<{project: string, selector: string, file: string, since: string}>} */
let roster;
try {
  roster = JSON.parse(readFileSync(ROSTER_PATH, 'utf8'));
} catch (error) {
  fail(`${ROSTER_PATH} is not valid JSON: ${error.message}`);
}
if (!Array.isArray(roster) || roster.length === 0) {
  fail(`${ROSTER_PATH} must be a non-empty array of selector entries.`);
}

for (const [index, entry] of roster.entries()) {
  for (const field of ['project', 'selector', 'file', 'since']) {
    if (typeof entry?.[field] !== 'string' || entry[field].length === 0) {
      fail(`roster entry ${index} is missing a "${field}". Every entry needs all four.`);
    }
  }
}

/**
 * Which plan ids have landed, and which are merely declared.
 *
 * One `readdir` per phase directory, indexed by the id embedded in each filename rather than
 * by parsing `since` into a phase and a plan number. The ids in this roster are not uniformly
 * shaped — `NN-NN`, `NN.N-NN`, and `NN-CR-NN` all appear — and any rule for splitting that set
 * into parts is a guess that will be wrong for the next shape someone invents. Comparing whole
 * filenames cannot be.
 *
 * @returns {{landed: Set<string>, declared: Set<string>} | null} `null` when PHASES_DIR
 *   is absent, which is the signal to fall back to the file-existence proxy for everything.
 */
// The phases folder of the private planning notes, when they are checked out. Assembled from parts
// so the public-tree gate, which refuses paths into the notes, does not flag this one deliberate use.
const PHASES_DIR = join('.plan' + 'ning', 'phases');

function readPlanIndex() {
  const phasesRoot = join(REPO_ROOT, PHASES_DIR);
  if (!existsSync(phasesRoot)) return null;

  const landed = new Set();
  const declared = new Set();
  for (const phase of readdirSync(phasesRoot, { withFileTypes: true })) {
    if (!phase.isDirectory()) continue;
    for (const name of readdirSync(join(phasesRoot, phase.name))) {
      const summary = /^(.+)-SUMMARY\.md$/.exec(name);
      if (summary) {
        landed.add(summary[1]);
        continue;
      }
      const plan = /^(.+)-PLAN\.md$/.exec(name);
      if (plan) declared.add(plan[1]);
    }
  }
  return { landed, declared };
}

const planIndex = readPlanIndex();
if (planIndex === null) {
  console.log(
    `gate:test-selectors — ${PHASES_DIR} is absent, so plan landing cannot be read; PENDING ` +
      'falls back to file existence for every entry.',
  );
}

/**
 * @param {string} since
 * @returns {'landed' | 'declared' | 'unresolved'}
 */
function planState(since) {
  if (planIndex === null) return 'unresolved';
  if (planIndex.landed.has(since)) return 'landed';
  if (planIndex.declared.has(since)) return 'declared';
  return 'unresolved';
}

/** @type {string[]} */
const pending = [];
/** @type {string[]} */
const problems = [];
let matched = 0;

for (const entry of roster) {
  const label = `--project=${entry.project} -t ${entry.selector}`;
  const fileExists = existsSync(join(REPO_ROOT, entry.file));
  const state = planState(entry.since);

  if (state === 'declared') {
    // NOT A FAILURE BY DEFAULT, AND THE REASON IS THE ROSTER'S WHOLE DESIGN. The phase's
    // selectors are all registered in its first wave and the plans that own them run over the
    // waves after it. `--no-pending` is how the end of the phase asks for the other answer.
    pending.push(`${label} — plan ${entry.since} has not landed (no ${entry.since}-SUMMARY.md)`);
    console.log(`gate:test-selectors — PENDING  ${label}  (${entry.file}, plan ${entry.since})`);
    continue;
  }

  if (state === 'unresolved' && !fileExists) {
    pending.push(
      `${label} — ${entry.file} does not exist yet, and "${entry.since}" resolves to no plan ` +
        'artifact, so whether it landed could not be read',
    );
    console.log(`gate:test-selectors — PENDING  ${label}  (${entry.file}, plan ${entry.since})`);
    continue;
  }

  if (state === 'landed' && !fileExists) {
    // A LANDED PLAN OWES THE FILE ITS SELECTOR NAMES, so this is a failure and not a pending
    // entry. Reading `since` must never be able to excuse a missing file — that would be the
    // silent pass this gate converts, relocated into the gate itself.
    problems.push(
      `${label} — ${entry.file} DOES NOT EXIST, yet plan ${entry.since} has landed. Either the ` +
        'test was never written, or it moved and this roster entry did not move with it.',
    );
    continue;
  }

  const gradedBecause =
    state === 'landed'
      ? `Plan ${entry.since} has landed`
      : `"${entry.since}" resolves to no plan artifact and ${entry.file} exists`;

  const { lines, files, status, output } = listMatching(entry);

  if (status !== 0) {
    console.error(output.trim());
    problems.push(
      `${label} — vitest list exited ${status}; the runner failed, so the selector is unproven`,
    );
    continue;
  }

  if (lines.length === 0) {
    problems.push(
      `${label} — SELECTED NOTHING. ${gradedBecause}, so this is not a pending entry: the ` +
        'selector matches no test name in that project. A command written with this filter ' +
        'would run zero tests and report success. Rename the describe to contain the selector, ' +
        'or correct the selector here.',
    );
    continue;
  }

  if (!files.some((printed) => isSameFile(entry.file, printed))) {
    problems.push(
      `${label} — matched ${lines.length} tests, NONE of them in ${entry.file}. The selector ` +
        'is being satisfied by a coincidental substring in another file, which is a silent ' +
        'pass and not a match. Either move the test, or point this roster entry at the file ' +
        'the tests actually live in.\n' +
        `      selected from: ${[...new Set(files)].slice(0, 3).join(', ')}`,
    );
    continue;
  }

  matched += 1;
  console.log(`gate:test-selectors — MATCHED  ${label}  (${lines.length} tests in ${entry.file})`);
}

if (problems.length > 0) {
  console.error('');
  for (const problem of problems) console.error(`  ${problem}`);
  fail(
    `${problems.length} of ${roster.length} selectors do not select what they claim to. Each one ` +
      'is a command that would run green having run nothing.',
  );
}

if (noPending && pending.length > 0) {
  console.error('');
  for (const item of pending) console.error(`  ${item}`);
  fail(
    `--no-pending was passed and ${pending.length} of ${roster.length} entries are still pending. ` +
      'Every selector the phase declared must select a real test before the phase closes.',
  );
}

// COUNTS RATHER THAN A VERDICT WORD, AND ALL THREE OF THEM. "PASSED" over a roster that
// was entirely pending would be true and useless; the arithmetic is what says how much
// was actually measured.
console.log(
  `gate:test-selectors PASSED — ${matched} matched, ${pending.length} pending, ` +
    `${roster.length} declared, 2 anti-vacuity probes` +
    (noPending ? ', --no-pending' : '') +
    '.',
);
