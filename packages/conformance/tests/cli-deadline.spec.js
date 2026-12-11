// A widget that never returns, as the subject, through the command a third party runs.
//
// WHY THIS FILE IS SEPARATE FROM cli-resilience.spec.js. That file's controls are
// about a run that finishes and grades something. These are about a run that CANNOT
// finish grading, and the property is that it still ends, still writes a complete
// results file, and still says what it could not see. Different time budget —
// every case here is deliberately bounded by a small `--timeout` rather than by the
// suite's own patience — and a different failure mode, which is a hang rather than
// a crash. Mixing them would put a case that must finish fast in a file whose
// neighbours take three minutes.
//
// WHAT IS BEING HELD DOWN, AND IT IS NOT ADVERSARIAL. Playwright's `page.evaluate`
// has no default timeout. An ordinary widget bug — a module-scope loop, a
// `connectedCallback` that never returns — parked the harness's awaited evaluation
// forever. `main()` never settled, so the top-level backstop never ran, so no
// results file was written and not one of the fourteen emittable requirement
// identifiers received a verdict. The phase-01 re-verification of 2026-08-14
// reproduced exactly that against the real unmodified binary: killed by an external
// 60-second bound, nothing on disk. That is the outcome
// spec/protocol/00-conformance.md §7.1's tier-1 row and CONFORM-006 rule out.
//
// THE WALL-TIME ASSERTIONS ARE PART OF THE FINDING RATHER THAN HYGIENE. A control
// that only checked the exit code would pass if the Playwright runner killed a hung
// process and reported the kill — so each case measures its own wall time and
// requires it to be far inside the case's budget. A pass that was bought by the
// runner's timeout is the exact defect wearing the costume of a fix.

import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const HERE = dirname(fileURLToPath(import.meta.url));
/** Resolved from this file's own URL, so the spec does not care where the runner ran. */
const PACKAGE_ROOT = resolve(HERE, '..');
const CLI = join(PACKAGE_ROOT, 'bin/cli.js');

/**
 * The subject: a well-formed widget module whose body never finishes evaluating.
 *
 * Not a vector. The loop in it is the shape of an ordinary bug, which is the whole
 * argument — no hostility is required to deny every requirement a verdict, so the
 * bound that stops it cannot be a list of anticipated tricks.
 */
const NEVER_RETURNS_FIXTURE = join(PACKAGE_ROOT, 'fixtures/never-returns-widget/index.js');

/**
 * The adjacency subject: a widget that is conformant against the WHOLE current
 * specification, which must be unaffected by the deadline.
 *
 * IT USED TO BE `fixtures/trivial-widget/1.0.0/index.js` AND THE SWAP IS THE POINT
 * RATHER THAN A CONVENIENCE. This control's argument is that a deadline which broke
 * conformant widgets would be a larger failure than the hang it removes, and nothing
 * else in this file would notice, because every other case here points at a widget
 * that is supposed to end badly. That argument only holds while the subject is
 * actually conformant. The trivial widget was written before
 * `spec/protocol/10-host-channel.md` existed: it dispatches no discovery event,
 * exports no `capabilities`, and renders no refusal notice, so it now earns three
 * genuine failures and exits 1. Pinning its old verdicts would have turned a live
 * adjacency control into a recording of what the suite used to be able to see.
 *
 * The vanilla twin is chosen over the Lit twin deliberately: it imports nothing at all,
 * so a green run here is a statement about the specification rather than about the
 * substrate, and it needs no build step to be served as source.
 */
const CONFORMANT_FIXTURE = join(PACKAGE_ROOT, 'fixtures/reference-vanilla-widget/1.0.0/index.js');

/**
 * Every requirement identifier a full run of `runProtocolSuite` can emit. Listed
 * rather than imported, for the same reason the neighbouring file lists them: a
 * drift in `EMITTABLE_REQUIREMENTS` should be caught by this control rather than
 * mirrored by it.
 */
const EVERY_EMITTABLE_ID = Object.freeze([
  'MODULE-006',
  // The generalised copy count, returned from the same assertion and the same page
  // observation as MODULE-006. Listed here by hand for the reason the whole list is.
  'MODULE-028',
  'MODULE-010',
  'MODULE-011',
  'MODULE-012',
  'MODULE-013',
  'MODULE-014',
  'MODULE-017',
  'MODULE-018',
  'MODULE-020',
  'MODULE-030',
  'FOCUS-001',
  'FOCUS-002',
  'FOCUS-005',
  'LIFECYCLE-010',
  'LIFECYCLE-028',
  'LIFECYCLE-029',
  'LIFECYCLE-030',
  'STANDALONE-008',
  'STANDALONE-009',
  'CHANNEL-001',
  'CHANNEL-004',
  'CHANNEL-005',
  'CHANNEL-006',
  'CHANNEL-007',
  'CHANNEL-008',
  'CHANNEL-009',
  'CHANNEL-018',
  // Unevaluable inside one run, and therefore always "not determined" from this
  // command. Each is a comparison of two whole runs; the completion pass says so.
  'CHANNEL-020',
  'CHANNEL-021',
]);

/**
 * The verdicts the vanilla reference widget earns, recorded from a live run with
 * `--engine chromium --first-party` and no `--timeout`.
 *
 * THE ADJACENCY CONTROL, AND IT IS THE ONE THAT WOULD CATCH THE WORSE DEFECT. A
 * deadline that broke conformant widgets would be a larger failure than the hang it
 * removes, and nothing else in this suite would notice: every other control here
 * points at a widget that is supposed to end badly.
 *
 * WRITTEN OUT RATHER THAN SUMMARISED AS "nothing failed", because the interesting half
 * is which identifiers report `cantTell` and why. A deadline that expired everything
 * would turn this whole map to `cantTell` and would satisfy a check that only looked
 * for the absence of failures.
 */
const CONFORMANT_WIDGET_VERDICTS = Object.freeze({
  'MODULE-011': 'pass',
  'MODULE-010': 'pass',
  // `cantTell` rather than `pass`, and the difference is the vanilla twin's whole
  // reason for existing. It imports nothing, so there is no substrate on the page to
  // count copies of — which satisfies "one copy per page" vacuously and is reported as
  // an unmade observation rather than as a compliance, because a suite that scored a
  // vacuous truth as a pass would score higher the less a widget did.
  'MODULE-006': 'cantTell',
  // `cantTell` FOR THE SAME REASON, GENERALISED, AND THIS ROW IS THE FAIRNESS CONTROL.
  // The vanilla twin imports no host-provided runtime module at all — no substrate and
  // no Markdown parser — and MODULE-027 states that such a page conforms rather than
  // fails. So the one verdict this row must never carry is `fail`: a widget that renders
  // no Markdown has no way to make a failure here go away, because it cannot cause a
  // module it does not import to load.
  'MODULE-028': 'cantTell',
  'MODULE-017': 'cantTell',
  'MODULE-020': 'pass',
  'MODULE-030': 'pass',
  'FOCUS-001': 'pass',
  'FOCUS-002': 'pass',
  'LIFECYCLE-010': 'cantTell',
  'LIFECYCLE-028': 'pass',
  'LIFECYCLE-029': 'pass',
  'LIFECYCLE-030': 'cantTell',
  'STANDALONE-008': 'cantTell',
  'STANDALONE-009': 'pass',
  'CHANNEL-001': 'pass',
  'CHANNEL-004': 'pass',
  'CHANNEL-007': 'pass',
  'CHANNEL-009': 'pass',
  'CHANNEL-018': 'pass',
  'MODULE-012': 'cantTell',
  'MODULE-013': 'cantTell',
  'MODULE-014': 'cantTell',
  'MODULE-018': 'cantTell',
  'FOCUS-005': 'cantTell',
  'CHANNEL-006': 'cantTell',
  'CHANNEL-005': 'cantTell',
  'CHANNEL-008': 'cantTell',
  'CHANNEL-020': 'cantTell',
  'CHANNEL-021': 'cantTell',
  // `pass`, AND IT IS THE MOST LOAD-BEARING ROW IN THIS TABLE. The subject is the
  // VANILLA twin — it imports nothing at all, has no substrate, and knows nothing about
  // this toolchain. It clears the automated accessibility tier: analysed empty, mounted,
  // analysed at initial render, driven through its one focusable and analysed again,
  // with 24 passed nodes against an empty harness's 16 and no violation in any state.
  // A `cantTell` here would mean the tier could not see a widget of this shape, and a
  // `fail` would mean the reference implementation does not pass its own gate.
  'A11Y-020': 'pass',
  // `cantTell` ON ALL THREE, AND IT IS THE CORRECT ANSWER RATHER THAN A SHORTFALL. The
  // vanilla twin emits no telemetry, so it never reached an attempt whose score is not
  // derivable and there is nothing to grade it on. A `pass` here would be the suite
  // getting greener as it got less able to see — TELEMETRY-037's antecedent is a fact
  // about the widget's own subject matter, and the only testimony to it a black-box
  // suite can have is the widget's own `result.unscored`, which this twin never emits.
  //
  // A `fail` on any of these rows would be worse than wrong: it would mean the suite had
  // started failing widgets for the shape of content they carry rather than for anything
  // they did.
  'TELEMETRY-036': 'cantTell',
  'TELEMETRY-037': 'cantTell',
  'TELEMETRY-038': 'cantTell',
  // `cantTell` ON ALL SEVEN, FOR THE REASON THE TELEMETRY ROWS ABOVE GIVE AND ONE MORE.
  // The vanilla twin arranges nothing: §5.2 is about a list whose ORDER is the answer, and
  // this widget has no list. Activating its single control rearranges nothing and none of
  // the eighteen candidate chords does either, so the requirements never reach their
  // antecedent. A `pass` here would be the suite getting greener as it got less able to
  // see; a `fail` would be the suite failing every widget in the world that is not a
  // reorderable list.
  //
  // AND THIS IS THE ORDINARY RESULT FOR EVERY REFERENCE WIDGET UNDER `runProtocolSuite`,
  // WHICH IS WHY THE ROWS ARE WORTH READING RATHER THAN SCANNING. The suite mounts widgets
  // with NO CONFIGURATION on purpose — inventing one would be widget knowledge by another
  // name — so even the Ordering widget, which is a learner-arranged list, renders nothing
  // here and is reported exactly like this. The evidence that the assertion can grade is in
  // protocol.spec.js against purpose-built controls, and the evidence that the reference
  // Ordering widget complies is in ordering-a11y.spec.js on three engines.
  'A11Y-023': 'cantTell',
  'A11Y-024': 'cantTell',
  'A11Y-025': 'cantTell',
  'A11Y-026': 'cantTell',
  'A11Y-027': 'cantTell',
  'A11Y-028': 'cantTell',
  'A11Y-029': 'cantTell',
  // `cantTell` ON ALL EIGHT, AND THE REASON IS THAT THIS RUN DID NOT ASK. The command below
  // sets no container-mode variable, so the suite was never told what a host puts on this
  // module before it renders — and the arrangement all eight requirements are about, a
  // container with children in its named slots, is one the suite can only build once it has
  // been told. It reports that and opens no page for it. (This module is also a LEAF, so it
  // would have reached the same eight verdicts by the other route; the two are different
  // sentences because a reader acts on them differently.) A `pass` here would be the suite
  // claiming a container property for a widget that holds nothing, which is the plainest form
  // of getting greener as it gets less able to see; a `fail` would fail every leaf ever
  // written.
  //
  // AND THE ROWS EXIST AT ALL RATHER THAN BEING OMITTED, which is the same argument the
  // cross-run rows above carry. Omitting them would tell a registry the requirements do not
  // APPLY to this widget; reporting them as not determined says the run did not OBSERVE them.
  // The evidence that the assertion can grade a real container is in protocol.spec.js against
  // nine purpose-built controls, and the evidence that the reference container complies is
  // the command line under WEBNUBS_CONFORMANCE_CONTAINER.
  'CONTAINER-001': 'cantTell',
  'CONTAINER-005': 'cantTell',
  'CONTAINER-010': 'cantTell',
  'CONTAINER-017': 'cantTell',
  'CONTAINER-022': 'cantTell',
  'CONTAINER-024': 'cantTell',
  'CONTAINER-026': 'cantTell',
  'CONTAINER-027': 'cantTell',
});

/** A stack-trace frame on standard error, which is what `abort` exists to prevent. */
const STACK_FRAME = /^\s+at\s+\S/m;

/** The documented code for "the run ended before it could produce a verdict". */
const EXIT_INTERNAL = 4;

/** The documented code for "the command was used wrongly". */
const EXIT_USAGE = 2;

/** The deadline every bounded case below runs under, in seconds. */
const SMALL_TIMEOUT_SECONDS = 3;

/**
 * A `--timeout` the runtime cannot hold — about thirty-four days, in seconds.
 *
 * WHAT THIS VALUE DID BEFORE THE CEILING EXISTED, RECORDED SO THE POINT OF A USAGE
 * REFUSAL DOES NOT HAVE TO BE RECONSTRUCTED. `--timeout` is multiplied by a thousand
 * and handed to the platform timer, whose delay argument is a 32-bit signed integer.
 * Past 2,147,483,647 milliseconds the platform does not refuse: it prints
 * `TimeoutOverflowWarning: 3000000000 does not fit into a 32-bit signed integer.
 * Timeout duration was set to 1.` on a stream nothing in this package reads, and
 * applies one millisecond. Every page-side call then expired instantly, and the run
 * ended on exit code 4 with this, against the bundled CONFORMANT widget:
 *
 *     …/fixtures/trivial-widget/1.0.0/index.js did not finish evaluating in the
 *     chromium browser.
 *
 *     the page did not return from a harness evaluation within the deadline of
 *     3000000 seconds, so the harness stopped waiting. …
 *
 *     …Raise the deadline with --timeout <seconds> if the module is merely slow to
 *     evaluate.
 *
 * A configuration mistake, reported as a finding about the artefact under test, with
 * a suggestion to raise the deadline the operator had just raised past the point the
 * runtime can represent. That is what the assertions below are written against: the
 * usage code specifically and not the internal code, and the absence of the
 * suggestion.
 *
 * Listed rather than imported, on the same reasoning as `EVERY_EMITTABLE_ID`: a
 * drift in the ceiling should be caught by this control rather than mirrored by it.
 * The largest accepted value is 2,147,483,647 ms ÷ 1000 = 2147483.647 s exactly.
 */
const OVER_CEILING_SECONDS = '3000000';

/** The largest `--timeout` in seconds the runtime can hold, which the refusal must name. */
const LARGEST_ACCEPTED_SECONDS = '2147483.647';

/** The sentence that made a configuration mistake read as a finding about the widget. */
const MISDIRECTED_SUGGESTION = 'Raise the deadline with --timeout';

/**
 * Run the command to completion and report how it ended and how long it took,
 * rather than throwing on a non-zero status. A non-zero exit is the expected
 * outcome here; ending by signal is not, and the difference is the finding.
 *
 * @param {string[]} args
 * @returns {Promise<{code: number|null, signal: string|null, stdout: string,
 *   stderr: string, elapsedMs: number}>}
 */
function runCli(args) {
  return new Promise((settle, reject) => {
    const started = Date.now();
    const child = spawn(process.execPath, [CLI, ...args], { cwd: PACKAGE_ROOT });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', reject);
    child.on('close', (code, signal) =>
      settle({ code, signal, stdout, stderr, elapsedMs: Date.now() - started }),
    );
  });
}

test.describe('the command line grades a widget whose module never finishes evaluating', () => {
  test('the CLI ends by exit code and writes a complete all-cantTell results file', async ({
    browserName,
  }, testInfo) => {
    // One engine only. This spec spawns a process that launches its own browser, so
    // the Playwright project it runs under decides nothing about what is exercised.
    // The condition is the `browserName` fixture rather than an environment check, so
    // the skip is declarative and shows up in `--list`.
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');

    // Sized for one bounded run: a browser launch, a server start, and one deadline.
    // Deliberately many times the wall time asserted below, so that the assertion is
    // what decides the case rather than this number.
    testInfo.setTimeout(120_000);

    const jsonPath = testInfo.outputPath('never-returns-results.json');

    const run = await runCli([
      NEVER_RETURNS_FIXTURE,
      '--engine',
      'chromium',
      '--first-party',
      '--timeout',
      String(SMALL_TIMEOUT_SECONDS),
      '--json',
      jsonPath,
    ]);

    const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

    // Ended by code, not by signal. A signal here would mean something else stopped
    // the process rather than the process deciding anything.
    expect(run.signal, `the CLI ended on signal ${run.signal}${transcript}`).toBeNull();
    expect(run.code, `the CLI produced no exit code${transcript}`).not.toBeNull();
    expect(run.code, `undocumented exit code ${run.code}${transcript}`).toBe(EXIT_INTERNAL);

    // THE ANTI-VACUITY BOUND. Without it this case would also pass on a hung process
    // that the runner killed, which is the defect rather than the fix.
    expect(
      run.elapsedMs,
      `the run took ${run.elapsedMs}ms, which is not bounded by its own deadline${transcript}`,
    ).toBeLessThan(60_000);

    // The two shapes an uncaught rejection takes on the way out of Node, plus the
    // stack trace `abort` exists to prevent.
    expect(run.stderr).not.toMatch(/unhandled|UnhandledPromiseRejection/i);
    expect(run.stderr, `a stack trace reached standard error${transcript}`).not.toMatch(
      STACK_FRAME,
    );

    // What an operator is told: what elapsed, how to change it, and where the file is.
    expect(run.stderr, `the message does not name the deadline${transcript}`).toContain(
      `${SMALL_TIMEOUT_SECONDS} seconds`,
    );
    expect(run.stderr, `the message does not name the flag${transcript}`).toContain('--timeout');
    expect(run.stderr, `the message does not name the results file${transcript}`).toContain(
      jsonPath,
    );

    // A results file exists at the path the operator asked for, and it grades
    // everything the suite could have reported on.
    expect(existsSync(jsonPath), `no results file at ${jsonPath}${transcript}`).toBe(true);
    const results = JSON.parse(readFileSync(jsonPath, 'utf8'));
    expect(Array.isArray(results)).toBe(true);

    const reported = results.map((entry) => entry.requirementId);
    expect(
      EVERY_EMITTABLE_ID.filter((id) => !reported.includes(id)),
      `the results file is missing identifiers the suite could have reported on${transcript}`,
    ).toEqual([]);

    // EVERY ONE OF THEM IS `cantTell`, AND THE EXHAUSTIVENESS IS THE FINDING. A
    // deadline expiry is an observation that did not happen; reporting any of these
    // as `fail` would let the harness's own blindness be recorded as the widget's
    // non-conformance.
    expect(
      results.filter((entry) => entry.outcome !== 'cantTell'),
      `a requirement was graded on a run that observed nothing${transcript}`,
    ).toEqual([]);
  });

  test('the CLI refuses an unusable --timeout before it starts a browser', async ({
    browserName,
  }, testInfo) => {
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');
    testInfo.setTimeout(60_000);

    const run = await runCli([
      CONFORMANT_FIXTURE,
      '--engine',
      'chromium',
      '--first-party',
      '--timeout',
      '0',
    ]);

    const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

    expect(run.signal, `the CLI ended on signal ${run.signal}${transcript}`).toBeNull();
    expect(run.code, `undocumented exit code ${run.code}${transcript}`).toBe(EXIT_USAGE);
    expect(run.stderr, `the message does not name the value supplied${transcript}`).toContain(
      '"0"',
    );
    expect(run.stderr, `a stack trace reached standard error${transcript}`).not.toMatch(
      STACK_FRAME,
    );

    // ASSERTED BY WALL TIME BECAUSE THE CLAIM IS ABOUT WHEN, NOT ONLY WHETHER. A
    // refusal during argument handling costs a process start; a refusal after the
    // preflight would cost a browser launch and a server start, and the exit code
    // alone cannot tell the two apart.
    expect(
      run.elapsedMs,
      `the refusal took ${run.elapsedMs}ms, which is long enough to have started a browser${transcript}`,
    ).toBeLessThan(5_000);
  });

  test('the CLI refuses a --timeout the runtime cannot hold, before it starts a browser', async ({
    browserName,
  }, testInfo) => {
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');
    testInfo.setTimeout(60_000);

    // The bundled CONFORMANT widget, deliberately. The whole finding is that a widget
    // with nothing wrong with it was reported as having failed to evaluate, so the
    // subject here has to be one that would otherwise pass.
    const run = await runCli([
      CONFORMANT_FIXTURE,
      '--engine',
      'chromium',
      '--first-party',
      '--timeout',
      OVER_CEILING_SECONDS,
    ]);

    const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

    expect(run.signal, `the CLI ended on signal ${run.signal}${transcript}`).toBeNull();
    expect(run.code, `the CLI produced no exit code${transcript}`).not.toBeNull();

    // THE DIFFERENCE BETWEEN THE TWO CODES IS THE FINDING, NOT AN INCIDENTAL DETAIL.
    // The unmodified binary produced the internal code on this exact command line,
    // because it accepted the number and then discovered every evaluation expiring.
    // Asserting the usage code alone would pass on a binary that had merely changed
    // which internal fault it reported.
    expect(run.code, `undocumented exit code ${run.code}${transcript}`).toBe(EXIT_USAGE);
    expect(
      run.code,
      `the run still ends on the internal code, so the configuration mistake is still being reported as a fault${transcript}`,
    ).not.toBe(EXIT_INTERNAL);

    // Both numbers, in the unit the operator typed: what they supplied, and the
    // largest value that will be accepted, so they can compute one rather than guess.
    expect(run.stderr, `the message does not name the value supplied${transcript}`).toContain(
      OVER_CEILING_SECONDS,
    );
    expect(
      run.stderr,
      `the message does not name the largest accepted value in seconds${transcript}`,
    ).toContain(LARGEST_ACCEPTED_SECONDS);

    // THE SUGGESTION THAT WAS WRONG. Telling an operator to raise a deadline they
    // have already raised past what the runtime can represent is the misdirection
    // this control exists to keep out, and it is a separate failure from the exit
    // code being right.
    expect(
      run.stderr,
      `the refusal still tells the operator to raise the deadline${transcript}`,
    ).not.toContain(MISDIRECTED_SUGGESTION);
    expect(
      run.stderr,
      `the refusal still blames the widget for not evaluating${transcript}`,
    ).not.toContain('did not finish evaluating');

    expect(run.stderr, `a stack trace reached standard error${transcript}`).not.toMatch(
      STACK_FRAME,
    );

    // Asserted by wall time because the claim is about WHEN, on the same reasoning as
    // the case above: a refusal during argument handling costs a process start, and
    // a refusal after the preflight costs a browser launch and a server start.
    expect(
      run.elapsedMs,
      `the refusal took ${run.elapsedMs}ms, which is long enough to have started a browser${transcript}`,
    ).toBeLessThan(5_000);
  });

  test('a conformant widget on the default deadline is unaffected', async ({
    browserName,
  }, testInfo) => {
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');

    // A full one-engine run is fourteen assertions, each opening its own page, behind a
    // browser launch and a server start.
    testInfo.setTimeout(180_000);

    const jsonPath = testInfo.outputPath('trivial-widget-results.json');

    // No `--timeout`: the point of this case is the DEFAULT, which is the value a
    // third party gets without knowing the flag exists.
    const run = await runCli([
      CONFORMANT_FIXTURE,
      '--engine',
      'chromium',
      '--first-party',
      '--json',
      jsonPath,
    ]);

    const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

    expect(run.signal, `the CLI ended on signal ${run.signal}${transcript}`).toBeNull();
    expect(run.code, `the conformant widget no longer clears the run${transcript}`).toBe(0);

    expect(existsSync(jsonPath), `no results file at ${jsonPath}${transcript}`).toBe(true);
    const results = JSON.parse(readFileSync(jsonPath, 'utf8'));

    const verdicts = Object.fromEntries(
      results.map((entry) => [entry.requirementId, entry.outcome]),
    );
    expect(verdicts, `the deadline changed a conformant widget's verdicts${transcript}`).toEqual(
      CONFORMANT_WIDGET_VERDICTS,
    );
  });
});
