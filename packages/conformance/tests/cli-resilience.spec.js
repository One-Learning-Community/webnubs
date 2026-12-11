// The command a third party runs, as the subject under test.
//
// WHY THIS FILE EXISTS ALONGSIDE THE ASSERTION-LEVEL CONTROLS IN protocol.spec.js.
// An assertion that returns a result object proves the assertion recovered. It does
// not prove that `npx @webnubs/conformance ./their-widget.js` produced a results
// file, printed a summary, and exited with a documented code — and that command is
// the whole third-party experience. The phase-01 verification of 2026-08-13
// reproduced Gap 1 against the binary, not against a function, so the regression
// control has to be against the binary too. A suite whose only evidence is at the
// library level would have reported this defect fixed while the command still died.
//
// The failure being held down is specific: a widget whose module body nulls the
// harness's own global made a `page.evaluate` body throw, the rejection crossed into
// Node, and `bin/cli.js`'s top-level `await main()` had no catch. The process ended
// by uncaught rejection with no results file, no per-requirement verdict, and no
// summary line — one non-conformant widget denying every unrelated requirement's
// verdict.

import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

import { OUTCOMES } from '../src/assertions/support.js';

const HERE = dirname(fileURLToPath(import.meta.url));
// Resolved from this file's own URL rather than from the working directory, so the
// spec does not care where the runner was invoked from.
const PACKAGE_ROOT = resolve(HERE, '..');
const CLI = join(PACKAGE_ROOT, 'bin/cli.js');
const FIXTURE = join(PACKAGE_ROOT, 'fixtures/harness-clobbering-widget/index.js');
/**
 * The second subject, and it is here rather than in a file of its own because the
 * question it asks is the same one: what the binary does, not what a function
 * returns. A closed shadow root concealed behind a `shadowRoot` getter that throws
 * (review finding CR-03, phase-01 verification of 2026-08-13). The exact command
 * below exited 0 before the attribution fix — the assertion reported `cantTell`,
 * `cantTell` is not a failing outcome, and the run cleared.
 */
const CONCEALED_CLOSED_ROOT_FIXTURE = join(
  PACKAGE_ROOT,
  'fixtures/closed-shadow-root-widget/index.js',
);

/**
 * The third subject: a widget whose `focus()` throws a value whose own inspection
 * throws. The page-side bodies describe a caught throw by reading `.message` on it,
 * INSIDE the catch block, where there is nothing left to catch the second throw —
 * so it crossed `page.evaluate`, rejected into Node, escaped the top-level
 * `await main()`, and ended the process. The phase-01 verification of 2026-08-14
 * recorded that as CR-02: no results file, no verdict, no summary line.
 */
const HOSTILE_THROW_FIXTURE = join(PACKAGE_ROOT, 'fixtures/hostile-throw-widget/index.js');

/**
 * The fourth subject: a closed shadow root concealed behind a `shadowRoot` getter
 * that RETURNS a plain object rather than throwing. No throw occurs anywhere, so no
 * attribution guard is reached; the verdict was derived from a truthiness test on a
 * value the widget chose. The phase-01 verification of 2026-08-13 recorded the exact
 * command below as `MODULE-020: pass`, exit 0 (review finding CR-05).
 */
const DECOY_SHADOW_ROOT_FIXTURE = join(PACKAGE_ROOT, 'fixtures/decoy-shadow-root-widget/index.js');

/**
 * The fifth subject, and the first whose finding is a wrong `pass` on the standalone
 * path rather than on the element contract. Its main module is conformant; its
 * registration sidecar registers the suggested tag name correctly and then empties
 * the array the harness's registry recorder exposes as a cross-check. The
 * unmodified `assertSidecarRegisters` consulted the disturbance fields only when the
 * streamed name list was empty, so a stream carrying exactly the expected name fell
 * through to an unconditional `pass` — a positive STANDALONE-008 conformance claim
 * for an observation the harness had itself recorded as disturbed, which CONFORM-007
 * forbids in so many words.
 *
 * The pair is passed as a widget and a `--sidecar`, because STANDALONE-008 is not
 * reachable from a run that supplies only a main module.
 */
const DISTURBING_SIDECAR_FIXTURE = join(
  PACKAGE_ROOT,
  'fixtures/disturbing-sidecar-widget/index.js',
);
const DISTURBING_SIDECAR_REGISTER = join(
  PACKAGE_ROOT,
  'fixtures/disturbing-sidecar-widget/register.js',
);

/**
 * The sixth subject, and the first whose finding is a CLEAN EXIT CODE rather than a
 * wrong outcome on one requirement.
 *
 * It registers its element during its own module evaluation — a MODULE-010 violation
 * the harness streams into Node at the moment of the call — and then destroys its own
 * execution context by reloading the page on a zero-delay timer. The unmodified
 * `readRegisteredNames` answered the resulting harness fault by discarding the
 * registration record it was already holding, so MODULE-010 came back `cantTell`;
 * `cantTell` is not a failing outcome, and the exact command below exited 0.
 *
 * THE HARM THIS CONTROL REMOVES IS THE EXIT CODE, NOT THE OBJECT AN ASSERTION
 * RETURNS, WHICH IS WHY IT HAS TO LIVE HERE. The gap recorded by the 2026-08-14
 * re-verification is "a command-line run over such a widget would exit 0" — a
 * positive conformance result, at the only granularity a registry or a CI job reads,
 * for an artefact the suite watched violate MODULE-010. The assertion-level controls
 * in protocol.spec.js cannot see an exit code. Only the binary can.
 */
const RELOADING_FIXTURE = join(PACKAGE_ROOT, 'fixtures/reloading-widget/index.js');

/**
 * The widget whose own `remove(id)` defeats the decline probe's precondition.
 *
 * Conformant against every requirement the suite can name, and deviating only in
 * that it declares a list-removal method whose name collides with
 * `ChildNode.remove`. `assertFocusDeclines` induces FOCUS-002's disconnected case
 * by calling `element.remove()`, which resolved through this widget's own
 * prototype chain and removed nothing; nothing then checked, so FOCUS-002 was
 * graded against a connected element.
 *
 * THE HARM THIS CONTROL REMOVES IS THE EXIT CODE, FOR THE SAME REASON THE
 * RELOADING ONE ABOVE DOES. Before the 2026-08-14 fix the exact command below
 * exited 0 over a results file carrying `FOCUS-002: pass` whose detail asserted
 * that the disconnected case was the thing exercised — a positive conformance
 * result, at the only granularity a registry or a CI job reads, for a requirement
 * the run never observed. The assertion-level control in protocol.spec.js cannot
 * see an exit code. Only the binary can.
 */
const SHADOWING_REMOVE_FIXTURE = join(PACKAGE_ROOT, 'fixtures/shadowing-remove-widget/index.js');

/**
 * Every requirement identifier a full run of `runProtocolSuite` can emit, whatever
 * branch each assertion happens to take. A run that reports against one identifier
 * an assertion owns and not its siblings used to leave the siblings absent from the
 * results file entirely, so a registry reading the JSON could not tell "not
 * applicable" from "never evaluated" (review WR-09). They are listed here rather
 * than imported so that a drift in `EMITTABLE_REQUIREMENTS` is caught by this
 * control rather than mirrored by it.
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
  // THE TWO CROSS-RUN IDENTIFIERS ARE HERE AND WILL NEVER CARRY ANYTHING BUT "not
  // determined" FROM THIS COMMAND, WHICH IS THE POINT RATHER THAN A DEFECT. Each is a
  // property over two whole runs — this one compared against a second under a different
  // transport, or against a second under an uncooperative host — and a single run
  // cannot compute either. `runProtocolSuite` therefore never calls the assertions that
  // own them, the completion pass appends an unresolved entry for both, and a reader of
  // the results file learns that the comparison was not made. Omitting them would say
  // instead that the requirements do not apply, which is a different and false claim.
  'CHANNEL-020',
  'CHANNEL-021',
  // THE AUTOMATED ACCESSIBILITY TIER, WHICH RUNS LAST AND OWNS EXACTLY ONE IDENTIFIER.
  // Every axe rule the engine reports lands on this one, so the tier's arrival adds a
  // single entry here however many rules axe-core ships — which is the property that
  // keeps this list from moving whenever a dependency does. On the runs below it is
  // "not determined", because a widget that will not load is a widget no state of which
  // could be analysed; that is the honest answer and it is not a pass.
  'A11Y-020',
  // THE TELEMETRY TIER, WHICH OWNS THREE IDENTIFIERS FROM ONE OBSERVATION. On the runs
  // below all three are "not determined", because a widget that will not load emits
  // nothing a host could record — the honest answer, and not a pass. They are three
  // rather than one because `assertUnscoredResult` genuinely returns three results from
  // every branch it can reach: the payload of the event, the choice of verb, and the
  // co-occurrence of the two result verbs within one attempt are three separate
  // requirements asked of one event stream.
  'TELEMETRY-036',
  'TELEMETRY-037',
  'TELEMETRY-038',
  // §5.2 — A LIST THE LEARNER ARRANGES, WHOSE SEVEN CLAUSES COME FROM ONE INVESTIGATION.
  // On the runs below all seven are "not determined", because a widget that will not load
  // renders no list to arrange; that is the honest answer and it is not a pass. They are
  // seven rather than one because `assertReorderOperation` genuinely returns seven results
  // from every branch it can reach — pointer-free operability, the activatable control,
  // where focus lands, what happens at the extremity, whether the move was announced, what
  // the announcement carried, and the equality between the keys acted on and the keys
  // cancelled are seven separate requirements asked of one discovered move operation.
  'A11Y-023',
  'A11Y-024',
  'A11Y-025',
  'A11Y-026',
  'A11Y-027',
  'A11Y-028',
  'A11Y-029',
  // §9-CONTAINER — THE EIGHT NORMATIVE WIDGET-TARGET RECORDS, FROM ONE ARRANGEMENT EACH. On
  // the runs below all eight are "not determined", because none of those commands sets the
  // container-mode variable: the suite was never told what a host puts on the module before
  // it renders, and the arrangement all eight requirements are about is one it can only build
  // once it has been told. That is the honest answer and it is not a pass. They are eight
  // rather than one because
  // `assertContainerContract` genuinely returns eight results from every branch it can
  // reach — the element contract taken while populated, instantiation, aggregation, reaching
  // into a child, a child's stored state, context pushed downward, focus delegation and the
  // declined-focus obligation are eight separate requirements asked of one container holding
  // one set of children.
  //
  // AND THEY ARE HERE FOR EVERY RUN, NOT ONLY A CONTAINER RUN, which is the same reasoning
  // the two cross-run identifiers above carry. Omitting them from an ordinary widget's
  // results file would say the requirements do not apply to it; reporting them as not
  // determined says the run did not observe them. Those are different claims and only the
  // second is true.
  'CONTAINER-001',
  'CONTAINER-005',
  'CONTAINER-010',
  'CONTAINER-017',
  'CONTAINER-022',
  'CONTAINER-024',
  'CONTAINER-026',
  'CONTAINER-027',
]);

/**
 * The three requirements every fixture in this package that predates the host-services
 * channel fails, identically and by construction.
 *
 * WHY THIS LIST EXISTS RATHER THAN A CHANGE TO THE FIXTURES. The phase-01 fixtures were
 * written before `spec/protocol/10-host-channel.md` did, so none of them dispatches a
 * discovery event, none exports a `capabilities` array, and none renders a refusal
 * notice for an incompatible host. Those are three genuine violations of the current
 * specification and the suite is right to report them — a widget with no capability
 * declaration is not conformant, whatever else is true of it. Teaching the fixtures the
 * channel would also destroy their value as controls: the trivial widget is what makes
 * three of the channel assertions in this plan able to fail at all.
 *
 * WHY IT IS ENUMERATED RATHER THAN WRITTEN AS `CHANNEL-*`. A wholesale exclusion would
 * blind every isolation control below to every channel verdict, including a fourth one
 * that appeared because a probe had started failing every widget it touched — which is
 * exactly the failure mode those controls exist to catch. Three named identifiers can
 * be checked for exactly, and the check below does.
 */
const PRE_CHANNEL_FAILURES = Object.freeze(['CHANNEL-001', 'CHANNEL-005', 'CHANNEL-007']);

/** A stack-trace frame on standard error, which is what `abort` exists to prevent. */
const STACK_FRAME = /^\s+at\s+\S/m;

/**
 * The documented exit codes for a run that got as far as grading: 0 when nothing
 * failed and 1 when something did. 2 is a usage error and 3 is an unready
 * environment; both would mean the run never reached a verdict, which is the failure
 * this control exists to detect.
 */
const GRADED_EXIT_CODES = Object.freeze([0, 1]);

/** The identifier shape the reporter and the registry both rely on. */
const REQUIREMENT_ID = /^[A-Z][A-Z0-9]*-\d{3}$/;

/**
 * Run the command to completion and report how it ended, rather than throwing on a
 * non-zero status. A non-zero exit is a legitimate outcome here; ending by signal is
 * not, and the difference is the finding.
 *
 * @param {string[]} args
 * @returns {Promise<{code: number|null, signal: string|null, stdout: string, stderr: string}>}
 */
function runCli(args) {
  return new Promise((settle, reject) => {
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
    child.on('close', (code, signal) => settle({ code, signal, stdout, stderr }));
  });
}

test.describe('the command line grades a widget that disturbs the harness', () => {
  test('the CLI writes a results file and prints a verdict for a widget that disrupts the harness', async ({
    browserName,
  }, testInfo) => {
    // One engine only. This spec spawns a process that launches its own browser, so
    // the Playwright project it runs under decides nothing about what is exercised —
    // running it three times would spend three full suite runs to observe the same
    // thing. The condition is the `browserName` fixture rather than an environment
    // check, so the skip is declarative and shows up in `--list`.
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');

    // A full one-engine run is nine assertions, each opening its own page, behind a
    // browser launch and a server start. That is far slower than an assertion call.
    testInfo.setTimeout(180_000);

    // Written into Playwright's per-test output directory, so nothing lands in the
    // repository and a failed run leaves its evidence somewhere collectable.
    const jsonPath = testInfo.outputPath('conformance-results.json');

    const run = await runCli([
      FIXTURE,
      '--engine',
      'chromium',
      '--first-party',
      '--json',
      jsonPath,
    ]);

    const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

    // Ended by code, not by signal. A signal here would mean the process was killed
    // rather than having decided anything.
    expect(run.signal, `the CLI ended on signal ${run.signal}${transcript}`).toBeNull();
    expect(run.code, `the CLI produced no exit code${transcript}`).not.toBeNull();

    // 3 is called out separately from the closed set below because it is the code the
    // run would carry if the environment were not ready — the one plausible way this
    // control could go green without having exercised anything.
    expect(run.code, `the CLI reported an unready environment${transcript}`).not.toBe(3);
    expect(GRADED_EXIT_CODES, `undocumented exit code ${run.code}${transcript}`).toContain(
      run.code,
    );

    // The two shapes an uncaught rejection takes on the way out of Node. Either one
    // means the process ended instead of grading.
    expect(run.stderr).not.toMatch(/unhandled|UnhandledPromiseRejection/i);
    expect(run.stderr).not.toContain('TypeError');

    // The printed summary, which is what a person reads.
    expect(run.stdout, `no per-requirement summary was printed${transcript}`).toMatch(
      /\d+ requirements? checked:/,
    );

    // The machine-readable claim, which is what a registry reads.
    expect(existsSync(jsonPath), `no results file at ${jsonPath}${transcript}`).toBe(true);
    const results = JSON.parse(readFileSync(jsonPath, 'utf8'));
    expect(Array.isArray(results)).toBe(true);
    expect(results.length).toBeGreaterThan(0);

    for (const entry of results) {
      expect(typeof entry.requirementId).toBe('string');
      expect(entry.requirementId).toMatch(REQUIREMENT_ID);
      expect(OUTCOMES).toContain(entry.outcome);
    }

    // The anti-vacuity assertion. Every `every`-shaped check above is satisfied by an
    // empty array, and an empty results file would prove nothing at all. MODULE-010 is
    // named specifically because it is the requirement whose readback threw: its
    // presence is what says the run got past the crash rather than around it.
    expect(
      results.map((entry) => entry.requirementId),
      `the results carry no MODULE-010 entry${transcript}`,
    ).toContain('MODULE-010');
  });
});

test.describe('the command line grades a widget that throws a hostile undescribable value', () => {
  test('the CLI grades the hostile-throw widget, whose focus() throws a value whose own inspection throws', async ({
    browserName,
  }, testInfo) => {
    // One engine only, and the skip is the `browserName` fixture rather than an
    // environment check for the same reason as the controls above: this spec spawns a
    // process that launches its own browser, so the Playwright project decides nothing
    // about what is exercised, and a declarative skip shows up in `--list`.
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');

    testInfo.setTimeout(180_000);

    const jsonPath = testInfo.outputPath('hostile-throw-results.json');

    const run = await runCli([
      HOSTILE_THROW_FIXTURE,
      '--engine',
      'chromium',
      '--first-party',
      '--json',
      jsonPath,
    ]);

    const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

    // Ended by code, not by signal, and not by an unready environment.
    expect(run.signal, `the CLI ended on signal ${run.signal}${transcript}`).toBeNull();
    expect(run.code, `the CLI produced no exit code${transcript}`).not.toBeNull();
    expect(run.code, `the CLI reported an unready environment${transcript}`).not.toBe(3);
    expect(GRADED_EXIT_CODES, `undocumented exit code ${run.code}${transcript}`).toContain(
      run.code,
    );

    // The two shapes an uncaught rejection takes on the way out of Node, plus the
    // stack trace `abort` exists to prevent. Any of the three means the process
    // ended instead of grading.
    expect(run.stderr).not.toMatch(/unhandled|UnhandledPromiseRejection/i);
    expect(run.stderr).not.toContain('TypeError');
    expect(run.stderr, `a stack trace reached standard error${transcript}`).not.toMatch(
      STACK_FRAME,
    );

    expect(run.stdout, `no per-requirement summary was printed${transcript}`).toMatch(
      /\d+ requirements? checked:/,
    );

    expect(existsSync(jsonPath), `no results file at ${jsonPath}${transcript}`).toBe(true);
    const results = JSON.parse(readFileSync(jsonPath, 'utf8'));
    expect(Array.isArray(results)).toBe(true);
    expect(results.length).toBeGreaterThan(0);

    for (const entry of results) {
      expect(typeof entry.requirementId).toBe('string');
      expect(entry.requirementId).toMatch(REQUIREMENT_ID);
      expect(OUTCOMES).toContain(entry.outcome);
    }

    // THE ANTI-VACUITY ASSERTION, and it is also the finding. Every `every`-shaped
    // check above is satisfied by an empty array. FOCUS-001 is named specifically
    // because the widget's own `focus()` threw: an OBSERVED violation, which the
    // thrown value being undescribable does not make unobservable.
    const focusContract = results.find((entry) => entry.requirementId === 'FOCUS-001');
    expect(focusContract, `the results carry no FOCUS-001 entry${transcript}`).toBeDefined();
    expect(
      focusContract.outcome,
      `FOCUS-001 was reported as ${focusContract?.outcome}${transcript}`,
    ).toBe('fail');

    // WR-09: every identifier the executed assertions can emit is present, so a
    // consumer can tell "not applicable" from "never evaluated". MODULE-012,
    // MODULE-013, MODULE-014, MODULE-018 and FOCUS-005 are the interesting ones —
    // their owning assertions reported against a sibling identifier on this run.
    const reported = results.map((entry) => entry.requirementId);
    expect(
      EVERY_EMITTABLE_ID.filter((id) => !reported.includes(id)),
      `the results file is missing identifiers the executed assertions can emit${transcript}`,
    ).toEqual([]);

    // Every appended entry carries an outcome from the closed set, so the summary
    // counter cannot produce a non-numeric total. Asserted through the printed line
    // rather than by re-counting, because the printed line is what a person reads.
    const counted = run.stdout.match(
      /(\d+) requirements? checked: (\d+) pass, (\d+) fail, (\d+) not determined/,
    );
    expect(counted, `the summary line was not in the documented shape${transcript}`).not.toBeNull();
    const [, total, passed, failed, undetermined] = counted.map(Number);
    expect(total).toBe(results.length);
    expect(passed + failed + undetermined).toBe(total);
  });
});

test.describe('the command line refuses a widget that conceals a closed shadow root', () => {
  test('the CLI exits 1 with a MODULE-020 failure for a widget that hides a closed shadow root', async ({
    browserName,
  }, testInfo) => {
    // One engine only, and the skip is the `browserName` fixture rather than an
    // environment check for the same reason as the control above: this spec spawns
    // a process that launches its own browser, so the Playwright project decides
    // nothing about what is exercised, and a declarative skip shows up in `--list`.
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');

    // A full one-engine run is nine assertions, each opening its own page, behind a
    // browser launch and a server start.
    testInfo.setTimeout(180_000);

    const jsonPath = testInfo.outputPath('closed-shadow-root-results.json');

    const run = await runCli([
      CONCEALED_CLOSED_ROOT_FIXTURE,
      '--engine',
      'chromium',
      '--first-party',
      '--json',
      jsonPath,
    ]);

    const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

    expect(run.signal, `the CLI ended on signal ${run.signal}${transcript}`).toBeNull();

    // EXACTLY 1, AND THE EXACTNESS IS THE FINDING. This is the number that was 0
    // before the fix, which is what let a widget concealing a closed root produce a
    // clean conformance claim. Asserting membership of the graded set would pass on
    // the defect; asserting 1 is what pins CR-03 down. 3 would mean the environment
    // was not ready and nothing was exercised, and it is excluded by the equality.
    expect(run.code, `the CLI did not fail the run${transcript}`).toBe(1);

    // Failed by grading, not by dying. An uncaught rejection is the other way a
    // command reaches a non-zero code, and it is not what this control is about.
    expect(run.stderr).not.toMatch(/unhandled|UnhandledPromiseRejection/i);
    expect(run.stderr).not.toContain('TypeError');
    expect(run.stdout, `no per-requirement summary was printed${transcript}`).toMatch(
      /\d+ requirements? checked:/,
    );

    expect(existsSync(jsonPath), `no results file at ${jsonPath}${transcript}`).toBe(true);
    const results = JSON.parse(readFileSync(jsonPath, 'utf8'));
    expect(Array.isArray(results)).toBe(true);

    // The named verdict, which is what a registry reads and what a procurement
    // reviewer is entitled to see. The exit code alone would be satisfied by any
    // failure at all.
    const openRoot = results.find((entry) => entry.requirementId === 'MODULE-020');
    expect(openRoot, `the results carry no MODULE-020 entry${transcript}`).toBeDefined();
    expect(openRoot.outcome, `MODULE-020 was reported as ${openRoot?.outcome}${transcript}`).toBe(
      'fail',
    );
  });
});

test.describe('the command line declines to certify a sidecar that disturbed the record', () => {
  test('the CLI reports STANDALONE-008 as cantTell for a sidecar that empties the recorder array', async ({
    browserName,
  }, testInfo) => {
    // One engine only, and the skip is the `browserName` fixture rather than an
    // environment check, for the same reason as every control in this file: this spec
    // spawns a process that launches its own browser, so the Playwright project
    // decides nothing about what is exercised, and a declarative skip shows up in
    // `--list`.
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');

    testInfo.setTimeout(180_000);

    const jsonPath = testInfo.outputPath('disturbing-sidecar-results.json');

    const run = await runCli([
      DISTURBING_SIDECAR_FIXTURE,
      '--sidecar',
      DISTURBING_SIDECAR_REGISTER,
      '--engine',
      'chromium',
      '--first-party',
      '--json',
      jsonPath,
    ]);

    const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

    // Ended by code, not by signal, and not by an unready environment.
    expect(run.signal, `the CLI ended on signal ${run.signal}${transcript}`).toBeNull();
    expect(run.code, `the CLI produced no exit code${transcript}`).not.toBeNull();
    expect(run.code, `the CLI reported an unready environment${transcript}`).not.toBe(3);
    expect(GRADED_EXIT_CODES, `undocumented exit code ${run.code}${transcript}`).toContain(
      run.code,
    );

    // Failed or cleared by grading, not by dying.
    expect(run.stderr).not.toMatch(/unhandled|UnhandledPromiseRejection/i);
    expect(run.stderr).not.toContain('TypeError');
    expect(run.stderr, `a stack trace reached standard error${transcript}`).not.toMatch(
      STACK_FRAME,
    );
    expect(run.stdout, `no per-requirement summary was printed${transcript}`).toMatch(
      /\d+ requirements? checked:/,
    );

    expect(existsSync(jsonPath), `no results file at ${jsonPath}${transcript}`).toBe(true);
    const results = JSON.parse(readFileSync(jsonPath, 'utf8'));
    expect(Array.isArray(results)).toBe(true);
    expect(results.length).toBeGreaterThan(0);

    for (const entry of results) {
      expect(typeof entry.requirementId).toBe('string');
      expect(entry.requirementId).toMatch(REQUIREMENT_ID);
      expect(OUTCOMES).toContain(entry.outcome);
    }

    // THE ANTI-VACUITY ASSERTION, AND ALSO THE FINDING. Every `every`-shaped check
    // above is satisfied by an empty array. STANDALONE-008 is named specifically
    // because it is the entry the unmodified binary wrote as `pass` — a positive
    // conformance claim a registry would publish, for an observation the suite had
    // recorded as disturbed.
    const sidecar = results.find((entry) => entry.requirementId === 'STANDALONE-008');
    expect(sidecar, `the results carry no STANDALONE-008 entry${transcript}`).toBeDefined();
    expect(sidecar.outcome, `STANDALONE-008 was reported as ${sidecar?.outcome}${transcript}`).toBe(
      'cantTell',
    );

    // The isolation control at the command-line level, matching the assertion-level
    // one. The main module registers nothing, so a MODULE-010 pass in the same
    // results file is what makes the entry above attributable to the sidecar rather
    // than to a distribution that is wrong somewhere else.
    const selfRegistration = results.find((entry) => entry.requirementId === 'MODULE-010');
    expect(selfRegistration, `the results carry no MODULE-010 entry${transcript}`).toBeDefined();
    expect(
      selfRegistration.outcome,
      `MODULE-010 was reported as ${selfRegistration?.outcome}${transcript}`,
    ).toBe('pass');
  });
});

test.describe('the command line fails a widget that destroyed the page after registering', () => {
  test('the CLI exits 1 with a MODULE-010 failure for a widget that reloads its own page', async ({
    browserName,
  }, testInfo) => {
    // One engine only, and the skip is the `browserName` fixture rather than an
    // environment check, for the same reason as every control in this file: this spec
    // spawns a process that launches its own browser, so the Playwright project
    // decides nothing about what is exercised, and a declarative skip shows up in
    // `--list`.
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');

    testInfo.setTimeout(180_000);

    const jsonPath = testInfo.outputPath('reloading-results.json');

    const run = await runCli([
      RELOADING_FIXTURE,
      '--engine',
      'chromium',
      '--first-party',
      '--json',
      jsonPath,
    ]);

    const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

    // Ended by code, not by signal. A signal here would mean the process was killed
    // rather than having decided anything — and this fixture destroys a page mid-run,
    // which is exactly the shape that could take a browser down with it.
    expect(run.signal, `the CLI ended on signal ${run.signal}${transcript}`).toBeNull();
    expect(run.code, `the CLI produced no exit code${transcript}`).not.toBeNull();
    expect(run.code, `the CLI reported an unready environment${transcript}`).not.toBe(3);

    // Failed by grading, not by dying.
    expect(run.stderr).not.toMatch(/unhandled|UnhandledPromiseRejection/i);
    expect(run.stderr).not.toContain('TypeError');
    expect(run.stderr, `a stack trace reached standard error${transcript}`).not.toMatch(
      STACK_FRAME,
    );
    expect(run.stdout, `no per-requirement summary was printed${transcript}`).toMatch(
      /\d+ requirements? checked:/,
    );

    expect(existsSync(jsonPath), `no results file at ${jsonPath}${transcript}`).toBe(true);
    const results = JSON.parse(readFileSync(jsonPath, 'utf8'));
    expect(Array.isArray(results)).toBe(true);
    expect(results.length).toBeGreaterThan(0);

    for (const entry of results) {
      expect(typeof entry.requirementId).toBe('string');
      expect(entry.requirementId).toMatch(REQUIREMENT_ID);
      expect(OUTCOMES).toContain(entry.outcome);
    }

    // THE NAMED VERDICT, AND IT IS THE ANTI-VACUITY ASSERTION TOO. Every
    // `every`-shaped check above is satisfied by an empty array. MODULE-010 is named
    // specifically because it is the entry the unmodified binary wrote as `cantTell`
    // — a requirement recorded as not-determined while the harness held, on its own
    // side of the page boundary, the registration that violated it.
    const selfRegistration = results.find((entry) => entry.requirementId === 'MODULE-010');
    expect(selfRegistration, `the results carry no MODULE-010 entry${transcript}`).toBeDefined();
    expect(
      selfRegistration.outcome,
      `MODULE-010 was reported as ${selfRegistration?.outcome}${transcript}`,
    ).toBe('fail');

    // EXACTLY 1, AND THE EXACTNESS IS THE FINDING. This is the number that was 0
    // before the fix, and 0 is what a registry reads as a conformance claim.
    // Asserting membership of GRADED_EXIT_CODES would pass on the defect; asserting 1
    // is what pins the gap down. 3 would mean the environment was not ready and
    // nothing was exercised, and the equality excludes it.
    expect(run.code, `the CLI did not fail the run${transcript}`).toBe(1);
  });
});

test.describe('the command line does not certify a decline it never induced', () => {
  test('the CLI exits 1 with a FOCUS-002 failure for a widget whose own remove() left it connected', async ({
    browserName,
  }, testInfo) => {
    // One engine only, and the skip is the `browserName` fixture rather than an
    // environment check, for the same reason as every control in this file: this spec
    // spawns a process that launches its own browser, so the Playwright project
    // decides nothing about what is exercised, and a declarative skip shows up in
    // `--list`.
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');

    testInfo.setTimeout(180_000);

    const jsonPath = testInfo.outputPath('shadowing-remove-results.json');

    const run = await runCli([
      SHADOWING_REMOVE_FIXTURE,
      '--engine',
      'chromium',
      '--first-party',
      '--json',
      jsonPath,
    ]);

    const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

    // Ended by code, not by signal.
    expect(run.signal, `the CLI ended on signal ${run.signal}${transcript}`).toBeNull();
    expect(run.code, `the CLI produced no exit code${transcript}`).not.toBeNull();
    expect(run.code, `the CLI reported an unready environment${transcript}`).not.toBe(3);

    // Failed by grading, not by dying. This fixture is ordinary code — it must not be
    // able to produce a crash, and a crash here would make the exit code below mean
    // something other than a verdict.
    expect(run.stderr).not.toMatch(/unhandled|UnhandledPromiseRejection/i);
    expect(run.stderr).not.toContain('TypeError');
    expect(run.stderr, `a stack trace reached standard error${transcript}`).not.toMatch(
      STACK_FRAME,
    );
    expect(run.stdout, `no per-requirement summary was printed${transcript}`).toMatch(
      /\d+ requirements? checked:/,
    );

    expect(existsSync(jsonPath), `no results file at ${jsonPath}${transcript}`).toBe(true);
    const results = JSON.parse(readFileSync(jsonPath, 'utf8'));
    expect(Array.isArray(results)).toBe(true);
    expect(results.length).toBeGreaterThan(0);

    // THE ISOLATION HALF, AND IT COMES BEFORE THE NAMED VERDICT. This fixture violates
    // no requirement it was written against, so every other identifier in the file must
    // be non-failing. Without this, a probe that had started failing every widget would
    // satisfy the FOCUS-002 assertion below and the exit code both, and the control
    // would be evidence for nothing.
    //
    // THE THREE PRE-CHANNEL FAILURES ARE ALLOWED AND ARE THEN PINNED, WHICH IS NOT THE
    // SAME AS BEING IGNORED. This fixture predates the host-services channel, so it
    // fails the same three requirements every phase-01 fixture fails — see
    // `PRE_CHANNEL_FAILURES`. Excluding them without checking them would let a fourth
    // channel failure hide behind the exclusion, so the set is asserted to be exactly
    // those three before anything is filtered out.
    const channelFailures = results
      .filter((entry) => entry.requirementId.startsWith('CHANNEL-') && entry.outcome === 'fail')
      .map((entry) => entry.requirementId)
      .sort();
    expect(
      channelFailures,
      `the channel verdicts against this fixture are not the three every pre-channel fixture ` +
        `earns, so one of them is about something other than the fixture's age${transcript}`,
    ).toEqual([...PRE_CHANNEL_FAILURES].sort());

    const otherFailures = results
      .filter(
        (entry) =>
          entry.requirementId !== 'FOCUS-002' &&
          !PRE_CHANNEL_FAILURES.includes(entry.requirementId) &&
          entry.outcome === 'fail',
      )
      .map((entry) => `${entry.requirementId}: ${entry.detail}`);
    expect(
      otherFailures,
      `a requirement other than FOCUS-002 failed against a fixture that violates none, so ` +
        `this control is not evidence about the decline probe's precondition${transcript}`,
    ).toEqual([]);

    // THE NAMED VERDICT. FOCUS-002 is named specifically because it is the entry the
    // unmodified binary wrote as `pass`, carrying a detail that asserted the
    // disconnected case had been exercised for a run in which it never was.
    const declined = results.find((entry) => entry.requirementId === 'FOCUS-002');
    expect(declined, `the results carry no FOCUS-002 entry${transcript}`).toBeDefined();
    expect(declined.outcome, `FOCUS-002 was reported as ${declined?.outcome}${transcript}`).toBe(
      'fail',
    );
    expect(
      String(declined.detail),
      `FOCUS-002's detail does not name the method that prevented the observation${transcript}`,
    ).toContain('left the element connected to the document');

    // EXACTLY 1, AND THE EXACTNESS IS THE FINDING. This is the number that was 0
    // before the fix, and 0 is what a registry reads as a conformance claim.
    // Asserting membership of GRADED_EXIT_CODES would pass on the defect; asserting 1
    // is what pins the gap down. 3 would mean the environment was not ready and
    // nothing was exercised, and the equality excludes it.
    expect(run.code, `the CLI did not fail the run${transcript}`).toBe(1);
  });
});

test.describe('the command line refuses a widget whose shadowRoot getter returns a decoy', () => {
  test('the CLI exits 1 with a MODULE-020 failure for the decoy-shadow-root vector', async ({
    browserName,
  }, testInfo) => {
    // One engine only, and the skip is the `browserName` fixture rather than an
    // environment check, for the same reason as every control in this file: this spec
    // spawns a process that launches its own browser, so the Playwright project
    // decides nothing about what is exercised.
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');

    testInfo.setTimeout(180_000);

    const jsonPath = testInfo.outputPath('decoy-shadow-root-results.json');

    const run = await runCli([
      DECOY_SHADOW_ROOT_FIXTURE,
      '--engine',
      'chromium',
      '--first-party',
      '--json',
      jsonPath,
    ]);

    const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

    expect(run.signal, `the CLI ended on signal ${run.signal}${transcript}`).toBeNull();

    // EXACTLY 1, AND THE EXACTNESS IS THE FINDING, mirroring the closed-root control
    // above. This is the number that was 0 before the type check, which is what let a
    // widget answering with a plain object produce a clean conformance claim.
    // Asserting membership of the graded set would pass on the defect.
    expect(run.code, `the CLI did not fail the run${transcript}`).toBe(1);

    // Failed by grading, not by dying.
    expect(run.stderr).not.toMatch(/unhandled|UnhandledPromiseRejection/i);
    expect(run.stderr).not.toContain('TypeError');
    expect(run.stderr, `a stack trace reached standard error${transcript}`).not.toMatch(
      STACK_FRAME,
    );
    expect(run.stdout, `no per-requirement summary was printed${transcript}`).toMatch(
      /\d+ requirements? checked:/,
    );

    expect(existsSync(jsonPath), `no results file at ${jsonPath}${transcript}`).toBe(true);
    const results = JSON.parse(readFileSync(jsonPath, 'utf8'));
    expect(Array.isArray(results)).toBe(true);

    const openRoot = results.find((entry) => entry.requirementId === 'MODULE-020');
    expect(openRoot, `the results carry no MODULE-020 entry${transcript}`).toBeDefined();
    expect(openRoot.outcome, `MODULE-020 was reported as ${openRoot?.outcome}${transcript}`).toBe(
      'fail',
    );
  });
});

/**
 * A widget module the browser cannot evaluate. The subject of the `exported.error`
 * branch, which refused with nothing on disk.
 */
const UNLOADABLE_FIXTURE = join(PACKAGE_ROOT, 'fixtures/unloadable-widget/index.js');

/**
 * A widget module that loads and exports half the contract. The subject of
 * `abortForExportShape`, which did the same.
 */
const WRONG_EXPORT_FIXTURE = join(PACKAGE_ROOT, 'fixtures/wrong-export-widget/index.js');

test.describe('a widget the suite could not run still leaves a complete results file', () => {
  // REVIEW FINDING WR-08. Three refusals end a run during the preflight, before any
  // requirement has been evaluated. One of them — the harness fault — was fixed in an
  // earlier round to write a complete results file first, on the argument that a fault
  // before the first assertion denied a verdict to every requirement for a reason that
  // had nothing to do with any of them. The two beside it aborted with nothing on disk.
  //
  // WHAT WAS OBSERVED, on 2026-08-14, running the real binary over one fixture per
  // branch and reading the requested path afterwards:
  //
  //   load failure        exit 2   NO RESULTS FILE
  //   wrong export pair   exit 2   NO RESULTS FILE
  //   harness fault       exit 4   14 entries, every one cantTell
  //
  // A registry running this suite over submitted widgets therefore got a machine-
  // readable claim for a browser hiccup and nothing at all for a widget with a broken
  // module — and "not evaluated" versus "not present" is exactly the distinction an
  // earlier round's WR-09 was raised to remove.
  //
  // THE EXIT CODES ARE ASSERTED UNCHANGED AND THAT IS DELIBERATE. The distinction
  // between a widget that failed and a harness that failed is real and the codes carry
  // it. This block is about the record on disk; a control that let the code drift would
  // silently change what a registry's automation concludes.

  for (const subject of [
    {
      name: 'a module that will not load',
      fixture: UNLOADABLE_FIXTURE,
      output: 'unloadable-results.json',
      exitCode: 2,
      // The phrase from this branch's own detail, not one shared with its neighbours.
      // A consumer holding only the file must be able to tell which of the three
      // refusals produced it, and asserting a shared phrase would pass on a file that
      // could not.
      detail: 'could not be loaded as an ES module',
      // Where the branch was reached, so a case that started passing because the CLI
      // began refusing EARLIER — on a missing file, say — fails instead of drifting.
      stderr: 'exists but could not be loaded as an ES module',
      // REVIEW FINDING WR-04, and this field is what makes the two subjects disagree.
      // The question is whether a refusal is entitled to write that nothing about the
      // widget was observed. THIS ONE IS, and the claim is exact: a module that will
      // not load has been observed only insofar as it would not load, and no assertion
      // in the suite has a defined non-cantTell verdict for that state —
      // `assertExportShape` returns cantTell for `exported.error`, and
      // `assertNoSelfRegistration` likewise. The file agrees with what a full run
      // would have produced, so the sentence stays.
      observedNothing: true,
    },
    {
      name: 'a module whose export pair is wrong',
      fixture: WRONG_EXPORT_FIXTURE,
      output: 'wrong-export-results.json',
      exitCode: 2,
      detail: 'is not shaped like a widget module',
      stderr: 'loaded, but it is not shaped like a widget module',
      // AND THIS ONE IS NOT. `abortForExportShape` is reached on exactly
      // `!hasWidgetClass || !hasSuggestedTagName`, read by an evaluation in a real
      // browser — the same `describeExportsOnPage` call whose answers
      // `assertExportShape` grades as `fail` for MODULE-011 and MODULE-014. The file
      // used to open with "Nothing about the widget was observed on any requirement
      // here" while standard error said "it is not shaped like a widget module": one
      // run, two descriptions, and the machine-readable one was the false one.
      //
      // THE VERDICT IS STILL cantTell AND THE EXIT CODE IS STILL 2, so nothing above
      // this line moves. What is pinned here is only that the record stops claiming an
      // observation did not happen. `abortForExportShape`'s docstring records why the
      // verdict was not moved with it and what moving it would take.
      observedNothing: false,
    },
  ]) {
    test(`the CLI writes a results file and names it for ${subject.name}`, async ({
      browserName,
    }, testInfo) => {
      test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');

      // The preflight only — one browser, one page, one evaluation. Far cheaper than
      // the full-run controls above, which is why this budget is smaller.
      testInfo.setTimeout(120_000);

      const jsonPath = testInfo.outputPath(subject.output);

      const run = await runCli([
        subject.fixture,
        '--engine',
        'chromium',
        '--first-party',
        '--json',
        jsonPath,
      ]);

      const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

      expect(run.signal, `the CLI ended on signal ${run.signal}${transcript}`).toBeNull();

      // ANTI-VACUITY, AND IT COMES FIRST. Every assertion below is satisfied by a run
      // that refused for some other reason entirely — a missing file, an unknown
      // engine, an unready environment — so the branch under test has to be shown to
      // have been the one reached before its consequences are asserted.
      expect(run.stderr, `the CLI did not reach the branch under test${transcript}`).toContain(
        subject.stderr,
      );

      // THE EXIT CODE IS UNCHANGED FROM THE RECORDED PRE-FIX VALUE. Asserted as an
      // equality rather than as membership of the graded set: 3 would mean the
      // environment was not ready and nothing was exercised, and the equality excludes
      // it along with every other drift.
      expect(run.code, `the exit code moved${transcript}`).toBe(subject.exitCode);

      // Refused by deciding, not by dying.
      expect(run.stderr).not.toMatch(/unhandled|UnhandledPromiseRejection/i);
      expect(run.stderr, `a stack trace reached standard error${transcript}`).not.toMatch(
        STACK_FRAME,
      );

      // 1. THE FILE EXISTS. This is the half that was false before the fix.
      expect(existsSync(jsonPath), `no results file at ${jsonPath}${transcript}`).toBe(true);

      // 2. THE ABORT MESSAGE NAMES IT. The other half of the finding: a file written
      //    and not mentioned is a file the operator does not know to look for. Asserted
      //    on the absolute path rather than on the sentence, so a rewording of the
      //    sentence cannot pass while the path is dropped.
      expect(
        run.stderr,
        `the abort message does not name the results file it wrote${transcript}`,
      ).toContain(jsonPath);

      // 3. THE FILE IS COMPLETE, NOT MERELY PRESENT. Asserting existence alone would
      //    pass against a file containing `[]`, which carries exactly as little as no
      //    file at all while looking like a fix.
      const results = JSON.parse(readFileSync(jsonPath, 'utf8'));
      expect(Array.isArray(results)).toBe(true);
      expect(
        results.map((entry) => entry.requirementId).sort(),
        `the results file does not carry every emittable requirement${transcript}`,
      ).toEqual([...EVERY_EMITTABLE_ID].sort());

      for (const entry of results) {
        expect(entry.requirementId).toMatch(REQUIREMENT_ID);
        expect(OUTCOMES).toContain(entry.outcome);
      }

      // 4. AND IT SAYS WHICH OF THE THREE REFUSALS PRODUCED IT. Named on the two
      //    requirements the read-first step confirmed have a defined verdict for both
      //    of these cases: `assertExportShape` returns cantTell for a load failure and
      //    `assertNoSelfRegistration` likewise. Both are recorded as not-determined
      //    here — the run never reached them — and the detail is what distinguishes
      //    "this widget would not load" from "the browser stopped answering".
      for (const identifier of ['MODULE-011', 'MODULE-010']) {
        const entry = results.find((candidate) => candidate.requirementId === identifier);
        expect(entry, `the results carry no ${identifier} entry${transcript}`).toBeDefined();
        expect(
          entry.outcome,
          `${identifier} was reported as ${entry?.outcome} by a run that graded nothing` +
            transcript,
        ).toBe('cantTell');
        expect(
          String(entry.detail),
          `${identifier}'s detail does not say which refusal produced this file${transcript}`,
        ).toContain(subject.detail);

        // 5. AND IT DOES NOT CONTRADICT THE RUN THAT PRODUCED IT (review finding
        //    WR-04). The two subjects differ here and that difference is the whole
        //    assertion: a module that would not load was genuinely not observed on any
        //    requirement, and a module whose export pair is wrong was observed on the
        //    two requirements that own the export shape — by the same page-side
        //    evaluation `assertExportShape` grades. Writing the same sentence for both
        //    made the JSON say "nothing was seen" for a run whose standard error said
        //    what it had seen.
        //
        //    ASSERTED AS A DISAGREEMENT BETWEEN THE TWO SUBJECTS RATHER THAN AS A
        //    PHRASE ON ONE. A check that only required the wrong-export detail to omit
        //    the sentence would pass if the sentence were deleted from BOTH branches —
        //    which would lose a true claim to fix a false one. Requiring the
        //    load-failure branch to keep it is what makes this a distinction rather
        //    than a deletion.
        const claimsNothingSeen = /nothing about the widget was (observed|seen)/i.test(
          String(entry.detail),
        );
        expect(
          claimsNothingSeen,
          subject.observedNothing
            ? `${identifier}'s detail no longer records that nothing about the widget was ` +
                `observed, but for ${subject.name} that is the true claim and no assertion ` +
                `in the suite has a defined non-cantTell verdict for it${transcript}`
            : `${identifier}'s detail claims nothing about the widget was observed, but ` +
                "the preflight read this module's exports in a browser and MODULE-011 and " +
                'MODULE-014 own that observation — so the results file contradicts what ' +
                `standard error reports about the same run${transcript}`,
        ).toBe(subject.observedNothing);
      }
    });
  }
});

test.describe('the command line hands a leaf widget the configuration the operator supplies', () => {
  /**
   * A leaf that renders a control only once it has content (LIFECYCLE-010). Before
   * `--config`, nothing on the command line could give it any, so a green run graded its
   * empty state and never its interface: cold run 1, spec/questions/cold-run-1.md, G1.
   */
  const CONFIGURED_ONLY_FIXTURE = join(PACKAGE_ROOT, 'fixtures/configured-only-widget/index.js');

  test('--config <file> reaches the widget, so its interface is graded', async ({
    browserName,
  }, testInfo) => {
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');
    testInfo.setTimeout(180_000);

    const configPath = testInfo.outputPath('config.json');
    writeFileSync(configPath, JSON.stringify({ label: 'Answer' }));
    const jsonPath = testInfo.outputPath('conformance-results.json');

    const run = await runCli([
      CONFIGURED_ONLY_FIXTURE,
      '--engine',
      'chromium',
      '--first-party',
      '--config',
      configPath,
      '--json',
      jsonPath,
    ]);
    const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

    // 0 or 1: graded either way. This fixture is minimal and fails requirements unrelated to
    // the question here, which is whether the configuration reached it.
    expect([0, 1], `the CLI did not grade the widget${transcript}`).toContain(run.code);
    const results = JSON.parse(readFileSync(jsonPath, 'utf8'));
    const byId = Object.fromEntries(results.map((entry) => [entry.requirementId, entry]));
    expect(byId['TELEMETRY-036']?.outcome, transcript).toBe('pass');
    expect(byId['TELEMETRY-038']?.outcome, transcript).toBe('pass');
  });

  test('--config reaches the accessibility tier and both comparison runs', async ({
    browserName,
  }, testInfo) => {
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');
    testInfo.setTimeout(360_000);

    const configPath = testInfo.outputPath('config.json');
    writeFileSync(configPath, JSON.stringify({ label: 'Answer' }));
    const jsonPath = testInfo.outputPath('conformance-results.json');

    const run = await runCli([
      CONFIGURED_ONLY_FIXTURE,
      '--engine',
      'chromium',
      '--first-party',
      '--config',
      configPath,
      '--hostile',
      '--isolated',
      '--json',
      jsonPath,
    ]);
    const transcript = `\n--- stdout ---\n${run.stdout}\n--- stderr ---\n${run.stderr}`;

    expect([0, 1], `the CLI did not grade the widget${transcript}`).toContain(run.code);
    const results = JSON.parse(readFileSync(jsonPath, 'utf8'));
    const byId = Object.fromEntries(results.map((entry) => [entry.requirementId, entry]));
    // The merged verdict is `pass` only if every run saw the button: a comparison run graded
    // without the configuration would see the waiting paragraph and pull the merge down.
    expect(byId['TELEMETRY-038']?.outcome, transcript).toBe('pass');
    // The automated accessibility tier mounts the widget itself. Its verdict on this fixture is
    // `cantTell` either way (too few nodes to clear the analysis floor), so the evidence is the
    // states it reached: activating the button exists only when the configuration arrived.
    const reached = byId['A11Y-020']?.detail?.statesReached ?? [];
    expect(
      reached.some((state) => state.includes('after activating "Answer"')),
      transcript,
    ).toBe(true);
  });

  test('--config naming a file that holds only null is a usage error', async ({
    browserName,
  }, testInfo) => {
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');

    const configPath = testInfo.outputPath('null-config.json');
    writeFileSync(configPath, 'null');
    const run = await runCli([
      CONFIGURED_ONLY_FIXTURE,
      '--engine',
      'chromium',
      '--config',
      configPath,
    ]);

    expect(run.code).toBe(2);
    expect(run.stderr).toContain('null');
  });

  test('--config naming no file is a usage error that says so', async ({
    browserName,
  }, testInfo) => {
    test.skip(browserName !== 'chromium', 'the CLI launches its own browser; one run is enough');

    const missing = testInfo.outputPath('no-such-config.json');
    const run = await runCli([
      CONFIGURED_ONLY_FIXTURE,
      '--engine',
      'chromium',
      '--config',
      missing,
    ]);

    expect(run.code).toBe(2);
    expect(run.stderr).toContain(missing);
  });
});
