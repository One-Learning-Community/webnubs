// CONF-03: every normative requirement resolves to an assertion or to a register entry.
//
// Follows the conventions `sections.test.js` and `extract.test.js` set: fixtures are
// real files under `test/fixtures/`, one `describe` per guarantee, and assertions name
// the thing that broke rather than counting it.
//
// TWO BLOCKS, AND THE SECOND IS THE ONE THAT MATTERS. The first covers the join's happy
// path and its summary line. The second manufactures a defect for every failure class
// the join can report and asserts each is named — BY IDENTIFIER, never by a length
// comparison. An assertion that has never been seen to fail is a function that returns
// pass, and a coverage gate that has never been seen to fail is a function that returns
// exit 0. That is the whole reason this file is longer than the module it tests.
//
// THE RECORD SIDE IS `valid.md` RATHER THAN `spec/requirements.json`, EXCEPT WHERE THE
// REAL FILE IS THE POINT. Three records — one normative widget, one normative host, one
// non-normative widget — are enough to exercise every branch, and they are pinned
// against the same fixture the extractor is pinned against, so a change to the extractor
// that broke this join would fail in both places rather than in neither. The two cases
// that DO read `spec/requirements.json` read it because their subject is the real
// registry: that the deliberately-omitted identifiers are absent from it, and that the
// join's default third argument is wired to it at all.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
// The same two the command line compiles the meta-schema with, so the shipped register
// is validated by the production dialect and not by a second, more forgiving one.
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { afterAll, describe, expect, it } from 'vitest';
import { extract } from '../src/extract.js';
import {
  CoverageError,
  formatCoverageSummary,
  parseCoverageRegister,
  requirementCoverage,
} from '../src/coverage.js';
// Permitted by `spec-tools-may-read-only-the-conformance-registry`, which allows exactly
// this module and forbids the rest of the package. Read here rather than inferred from
// the join's own output: a test that built its input by asking the code under test what
// the answer was would pass whatever the code said.
import { EMITTABLE_REQUIREMENTS } from '../../conformance/src/index.js';
import { HOST_EMITTABLE_REQUIREMENTS } from '../../conformance/src/host-tier/index.js';

const FIXTURES = path.join(import.meta.dirname, 'fixtures');
const FIXTURE_DIR = 'packages/spec-tools/test/fixtures';
const REPO_ROOT = path.join(import.meta.dirname, '..', '..', '..');
const CLI = path.join(REPO_ROOT, 'packages', 'spec-tools', 'src', 'cli.js');

const read = (name) => readFileSync(path.join(FIXTURES, name), 'utf8');
const source = (name) => `${FIXTURE_DIR}/${name}`;

/**
 * FIXTURE-001 (MUST, widget), FIXTURE-002 (SHOULD NOT, host), SAMPLE-007 (MAY, widget).
 * Two normative across two targets, and one non-normative — which is exactly the shape
 * every case below needs, because "a permission is not something to have coverage for"
 * is only testable against a record that carries a permission.
 */
const records = extract(read('valid.md'), source('valid.md'));

/** The real published record set, for the two cases whose subject is the real registry. */
const publishedRecords = JSON.parse(
  readFileSync(path.join(REPO_ROOT, 'spec', 'requirements.json'), 'utf8'),
);

/** Build a register the way the CLI does — through the parser, never as a bare object. */
function register(document) {
  return parseCoverageRegister(JSON.stringify(document), 'spec/coverage.json');
}

/** A register carrying one entry per identifier, all with the same reason. */
function registerOf(ids, reason = 'review-verified', ceiling = 0) {
  return register({
    notYetAssertedCeiling: ceiling,
    entries: ids.map((id) => ({ id, reason, citation: `manufactured for ${id}` })),
  });
}

// ---------------------------------------------------------------------------
// The command line
//
// THE CLI CASES RUN AGAINST THE REAL `spec/protocol/*.md`, NOT AGAINST `valid.md`, AND
// THE REGISTER IS GENERATED FROM `spec/requirements.json` RATHER THAN CHECKED IN. Two
// reasons, and the second is the one that would not have been obvious.
//
// First, this is the gate's real input. A CLI case against a three-requirement fixture
// would exercise argument parsing and nothing else.
//
// Second, `spec/coverage.json` DID NOT EXIST YET when this gate was written — it was authored
// and the gate turned on afterwards. A test that waited for it would be a test added after the machinery it
// checks, which is how the machinery arrives unchecked. Generating the register from the
// same file the gate extracts also means these cases stay green as the specification
// grows: a requirement added tomorrow appears on both sides at once, so the only way any
// of them goes red is the way it should, which is the gate breaking.
// ---------------------------------------------------------------------------

/**
 * Every identifier a real assertion can return, read from the suite's own registries.
 *
 * BOTH REGISTRIES, BECAUSE THE GATE READS BOTH. `src/coverage.js` joins the widget tier's
 * map and the host tier's; a test that knew only the first would manufacture a "complete"
 * register containing the 28 identifiers the host tier emits, and the gate would then
 * correctly report them as register entries for requirements that ARE asserted. The case
 * would go red for the right reason and read as though the gate were broken.
 */
const EMITTED = new Set([
  ...Object.values(EMITTABLE_REQUIREMENTS).flat(),
  ...Object.values(HOST_EMITTABLE_REQUIREMENTS).flat(),
]);

const workspace = mkdtempSync(path.join(tmpdir(), 'webnubs-coverage-'));
afterAll(() => rmSync(workspace, { recursive: true, force: true }));

/**
 * A register that resolves every normative identifier no assertion emits.
 *
 * @param {{omit?: string[], reason?: string, ceiling?: number, extra?: object[]}} [options]
 *   `omit` drops entries to manufacture an uncovered requirement; `extra` appends
 *   entries to manufacture an orphan or a malformed one.
 */
function completeRegister({ omit = [], reason = 'review-verified', ceiling, extra = [] } = {}) {
  const dropped = new Set(omit);
  const entries = publishedRecords
    .filter((record) => record.normative && !EMITTED.has(record.id) && !dropped.has(record.id))
    .map((record) => ({
      id: record.id,
      reason,
      citation: `manufactured by coverage.test.js for ${record.id}`,
    }));
  return {
    notYetAssertedCeiling: ceiling ?? (reason === 'target-not-yet-asserted' ? entries.length : 0),
    entries: [...entries, ...extra],
  };
}

/** Write a register into the scratch workspace and return its absolute path. */
function writeRegister(name, document) {
  const file = path.join(workspace, `${name}.json`);
  writeFileSync(file, typeof document === 'string' ? document : JSON.stringify(document, null, 2));
  return file;
}

/** Run the real command line the way a package script would. */
function runCoverage(args) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

describe('the coverage join', () => {
  it('reports nothing unresolved when every normative identifier has an assertion or an entry', () => {
    const report = requirementCoverage(records, registerOf(['FIXTURE-002']), ['FIXTURE-001']);

    expect(report.unresolved).toEqual([]);
    expect(report.byAssertion).toEqual(['FIXTURE-001']);
    expect(report.byRegister).toEqual(['FIXTURE-002']);
    expect(report.ok).toBe(true);
  });

  it('leaves a non-normative requirement out of the normative set entirely', () => {
    // SAMPLE-007 is a MAY. It is neither asserted nor registered here, and it is still
    // not unresolved: a non-normative requirement cannot fail a conformance run, so
    // demanding coverage for one would be a gate inventing an obligation the
    // specification does not make.
    const report = requirementCoverage(records, registerOf(['FIXTURE-002']), ['FIXTURE-001']);

    expect(report.unresolved).not.toContain('SAMPLE-007');
    expect(report.byRegister).not.toContain('SAMPLE-007');
    expect(report.normativeCount).toBe(2);
  });

  it('breaks the resolution down by the conformance target the requirement names', () => {
    // The target is what says which tier a not-yet-asserted entry is waiting on. A
    // report that only totalled would leave the reader to compute it from two files.
    const report = requirementCoverage(records, registerOf(['FIXTURE-002']), ['FIXTURE-001']);

    expect(report.byTarget).toEqual([
      { target: 'host', normative: 1, byAssertion: 0, byRegister: 1, unresolved: 0 },
      { target: 'specification', normative: 0, byAssertion: 0, byRegister: 0, unresolved: 0 },
      { target: 'widget', normative: 1, byAssertion: 1, byRegister: 0, unresolved: 0 },
    ]);
  });

  it('counts the entries typed target-not-yet-asserted against the register’s own ceiling', () => {
    const report = requirementCoverage(
      records,
      registerOf(['FIXTURE-002'], 'target-not-yet-asserted', 1),
      ['FIXTURE-001'],
    );

    expect(report.notYetAsserted).toEqual(['FIXTURE-002']);
    expect(report.ceiling).toBe(1);
    expect(report.ratchetExceeded).toBe(false);
    expect(report.ok).toBe(true);
  });

  it('summarises in one line naming the totals, the ratchet, and every target', () => {
    const line = formatCoverageSummary(
      requirementCoverage(records, registerOf(['FIXTURE-002'], 'target-not-yet-asserted', 3), [
        'FIXTURE-001',
      ]),
    );

    expect(line).toContain('2 normative');
    expect(line).toContain('1 by assertion');
    expect(line).toContain('1 by register');
    expect(line).toContain('not-yet-asserted 1/3');
    expect(line).toContain('widget=1a+0r/1');
    expect(line).toContain('host=0a+1r/1');
  });

  it('reads the conformance suite’s own registry when no assertion set is supplied', () => {
    // The default third argument is the boundary edge this plan decided. If it were
    // ever silently replaced by an empty set, every case above would still pass and the
    // gate would report the whole specification uncovered — so the wiring is asserted
    // here, against an identifier the suite really does emit.
    const report = requirementCoverage(publishedRecords, registerOf([]));

    expect(report.byAssertion).toContain('MODULE-006');
    expect(report.byAssertion).toContain('CHANNEL-021');
  });

  it('resolves the two deliberately-unemittable identifiers as register entries, not as map edits', () => {
    // MODULE-007 and MODULE-019 are COVERED BY an assertion and never EMITTED by one;
    // the emittable map's header forbids adding them in capitals. The honest answer is a
    // register entry, and this case is what pins that the honest answer works.
    const report = requirementCoverage(
      publishedRecords,
      registerOf(['MODULE-007', 'MODULE-019'], 'review-verified'),
    );

    expect(report.byRegister).toContain('MODULE-007');
    expect(report.byRegister).toContain('MODULE-019');
    expect(report.byAssertion).not.toContain('MODULE-007');
    expect(report.byAssertion).not.toContain('MODULE-019');
    expect(report.redundant).toEqual([]);
  });

  it('exits 0 and writes one summary line when the register resolves the rest', () => {
    const registerFile = writeRegister('complete', completeRegister());
    const run = runCoverage(['coverage', 'spec/protocol/*.md', '--register', registerFile]);

    // Asserted as "no gate output" rather than as an empty stream, because Node emits
    // an ExperimentalWarning for `globSync` below the repository's declared Node 24 and
    // a test that pinned an empty stderr would fail on the runtime rather than on the code.
    expect(run.stderr).not.toContain('GATE FAILED');
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('requirement coverage');
    // A LITERAL, AND DELIBERATELY NOT DERIVED FROM `publishedRecords`. Counting the
    // normative records here and comparing that count against the gate's own output
    // would assert that the gate agrees with itself, which it always will. The number is
    // therefore transcribed by hand, and moving it is a line somebody has to write on
    // purpose in the commit that added the requirements — which is the same discipline
    // `notYetAssertedCeiling` is under, applied to the other side of the join.
    //
    // 377 -> 385 in phase 05.2. Eight normative requirements were minted
    // in `spec/protocol/03-module-topology.md`: `MODULE-022`–`MODULE-026`
    // and `MODULE-027`–`MODULE-029`. No requirement was removed and none
    // became non-normative, so the whole of the delta is those eight.
    //
    // 385 -> 388 in phase 05.3, the `result.unscored` spec minor. FOUR
    // identifiers were minted in `spec/protocol/05-telemetry.md` and only THREE of them
    // move this number: `TELEMETRY-036`, `TELEMETRY-037` and `TELEMETRY-038` are widget
    // obligations and are normative; `TELEMETRY-039` is an adapter permission, so its
    // keyword is MAY and `extract.js` records it `normative: false`. The one-short delta
    // is the point of transcribing this by hand — a count derived from the records would
    // have absorbed the fourth identifier silently and nobody would have had to notice
    // that a permission is not an obligation. No requirement was removed and none changed
    // normativity.
    //
    // 388 -> 395 in phase 05.3, the third keyboard pattern. Seven
    // identifiers were minted in a new §5.2 of `spec/protocol/07-accessibility.md` —
    // `A11Y-023` through `A11Y-029`, a learner-arranged list — and ALL SEVEN move this
    // number, because each carries exactly one bolded MUST and is therefore normative.
    // No requirement was removed and none changed normativity; the only other differences
    // in the extract against its parent are `source.line` shifts.
    //
    // **THIS LINE WAS OWED BY AN EARLIER CHANGE AND WAS NOT WRITTEN THERE, WHICH IS THE FAILURE
    // MODE THE PARAGRAPH ABOVE PREDICTS.** That plan left `gate:coverage` deliberately red
    // for an earlier change to close by assertion, and recorded four failing cases in this file as
    // having "one root cause" that landing the assertions would clear "with no test
    // change". Three of the four did. This one could not: it asserts the specification's
    // NORMATIVE COUNT, which moved when the seven records were published and has nothing
    // to do with whether anything grades them. Transcribed here, in the commit that
    // noticed, rather than derived — the discipline is unchanged.
    //
    // 395 -> 400 in phase 05.4, the container's structure on a widget
    // entry. Five identifiers were minted in a new §11 of
    // `spec/protocol/02-content-envelope.md` — `ENVELOPE-031` through `ENVELOPE-035`, the
    // slot list, the slot label, the two policy keys and the gating condition list — and
    // ALL FIVE move this number, because each carries exactly one bolded MUST and is
    // therefore normative. `ENVELOPE-027`'s text was amended in the same change and its
    // keyword is still MUST NOT, so it moves nothing. No requirement was removed and none
    // changed normativity.
    //
    // Written HERE, in the plan that published the identifiers, rather than left for the
    // plan that will register them — which is the correction the paragraph above asks for.
    // An earlier change leaves `gate:coverage` deliberately red for an earlier change to close by register
    // entry; the other three failing cases in this file share that one root cause and will
    // clear with no test change. This one cannot, for the reason recorded above: it asserts
    // the specification's NORMATIVE COUNT, which moved when the five records were
    // published and has nothing to do with whether anything grades them.
    //
    // 400 -> 403 in phase 05.4, the closed observable-aspect set. Three
    // identifiers were minted in a new §5.1 of `spec/protocol/09-container.md` —
    // `CONTAINER-028`, `CONTAINER-029` and `CONTAINER-030`, the set being closed and
    // protocol-fixed, every aspect being host-derived, and an underivable aspect being
    // absent rather than defaulted — and ALL THREE move this number, because each carries
    // exactly one bolded MUST and is therefore normative. `CONTAINER-019`'s rationale and
    // §5's preamble were amended in the same change; no blockquote moved, so they move
    // nothing. No requirement was removed and none changed normativity.
    //
    // The earlier change's prediction that the other failing cases in this file would clear with no
    // test change was HALF RIGHT, and the half it got wrong is recorded here rather than
    // rediscovered. Registering `ENVELOPE-031`..`-035` and `CONTAINER-028`..`-030` does
    // clear the `unresolved` cause — but it puts eight more entries under
    // `target-not-yet-asserted` against an unchanged ceiling of 329, so those cases now
    // fail on `ratchetExceeded` instead. That is the same one root cause with a different
    // name and it is the phase's designed state. It does NOT close: the discharge of
    // the eight widget-target CONTAINER entries did not touch the ceiling, because the
    // ceiling may not rise and 330 is not 329 — see the paragraph two below, which is the
    // arithmetic. This line is the one failure that was never about the register at all.
    //
    // 403 -> 404 in phase 05.4, the arithmetic minor. ONE identifier was
    // minted — `CONTAINER-031`, in a new §4.4 of `spec/protocol/09-container.md`, which
    // excludes a child that emitted `result.unscored` from its container's aggregate — and
    // it carries exactly one bolded MUST, so it moves this number. `CONTAINER-013`'s
    // blockquote was AMENDED in the same change to name both trigger events, and that moves
    // nothing here: an amended record is still one record and its keyword is still MUST. No
    // requirement was removed, none was renumbered, and none changed normativity.
    //
    // The ratchet is now over by one on purpose. An earlier change measured the phase's headroom at
    // `A <= D <= 8` and drew all of it; this minor spends a ninth slot that does not exist,
    // taking `target-not-yet-asserted` to 338 against a ceiling of 329 that may not rise.
    // The eight discharges took it to 330, not 329, so the gate ends this phase
    // red by exactly one. That is a developer decision taken at the blocking
    // checkpoint for that minor with the cost in front of them, recorded here so a later reader does not
    // read the overage as drift and close it by moving the ceiling.
    //
    // WHAT THAT LEAVES IN THIS FILE, MEASURED AFTER THE DISCHARGES RATHER THAN PREDICTED.
    // Four cases in the `published register that actually ships` block were red before them
    // and three are red after, and the movement is worth reading rather than counting:
    //
    //   `declares a ceiling equal to the not-yet entries it actually holds` — STILL RED, and
    //     it is the overage itself. The case demands equality because unspent headroom is
    //     room to add an excuse without a number moving; the developer's decision is one
    //     entry the other way. Left as it is, deliberately: repairing it would encode the
    //     overage as acceptable, which is a decision above the plan that spent it.
    //   `resolves every normative identifier … with nothing left over` — STILL RED, on
    //     `ratchetExceeded` and `ok`, for the same one reason.
    //   `names both numbers when one more entry is typed not-yet than the real ceiling
    //     allows` — STILL RED, and now for a SECOND reason worth naming: it expects the
    //     message to contain `ceiling + 1`, which assumed the count equalled the ceiling.
    //     With the register at 330 the synthetic entry makes 331 and the expectation reads
    //     330. Latent arithmetic, surfaced by the overage rather than caused by it.
    //   `cannot catch a ceiling a commit raised, and this is where the ratchet ends` — NOW
    //     GREEN, and for its own stated reason. It raises the ceiling by one and expects
    //     exit 0; before the discharges the count was 338 and raising 329 to 330 changed
    //     nothing, so the case could not demonstrate what it documents. It can now. The gap
    //     it records — that a raised ceiling is caught by a reviewer and not by a machine —
    //     is demonstrable for the first time.
    // 406 since MODULE-030 (2026-12-10: widgets work inside a foreign shadow root).
    // 410 since 2026-12-11: `LIFECYCLE-027`..`-031`, a widget's optional `checkConfig`, were
    // minted in `spec/protocol/01-element-contract.md` §2.3. Four move this number; `-027` is
    // the MAY that permits the method, so `extract.js` records it `normative: false`.
    // 414 since the theming tokens (`ENVELOPE-036`..`-039`, `MODULE-031`..`-032`, `A11Y-030`):
    // four move this number; `ENVELOPE-036`, `-038` and `MODULE-031` open with a MAY.
    // 416 since widget names (2026-12-12): `FORM-043`, a host's SHOULD, and `FORM-044`, a
    // widget's MUST NOT; `FORM-042` is a MAY.
    // 422 since the shared validation cases (2026-12-12): `ENVELOPE-040`..`-042` and
    // `FORM-045`..`-047`, all six normative. 423 with `FORM-048` (a `$ref` must land on a
    // subschema), from the same branch's final review.
    // 424 with `FORM-049` (a format is judged by §8.1's definition), 425 with `FORM-050`
    // (where the field checks reach), 426 with `FORM-051` (what else an install gate
    // refuses), 427 with `ENVELOPE-043` (gate faults), 428 with `FORM-052` (one dialect), from
    // the Laravel package's validation branch. 437 with the distribution descriptor and the
    // install manifest (`MODULE-033`..`-038`, `INTEGRITY-012`..`-014`), all nine normative, from
    // the registry branch. 438 with `MODULE-039` (a runtime supplies each module's externals),
    // from the learner delivery branch. 439 with `FORM-053` (what an asset-ref field accepts).
    // 443 with a slot's time (`ENVELOPE-044`..`-046`) and `MODULE-040`, from the video branch;
    // 444 with FORM-055, the host's settings check on acceptance.
    // 446 with CONTAINER-032 and CONTAINER-033, nesting (ENVELOPE-047 replaced the withdrawn ENVELOPE-041).
    // 448 in 0.9.0-draft: slot times (`ENVELOPE-044`..`-046`, `MODULE-040`) withdrawn, and
    // the slot field (`FORM-056`..`-059`), `ENVELOPE-048` and `CONTAINER-034` added.
    // 449 with FORM-060, a required boolean needs a default.
    // 454 in 0.10.0-draft: the authoring module (`MODULE-041`..`-043`) and a custom field's
    // whole config (`AUTHORING-032`, `-033`).
    // 456 with FORM-061 and FORM-062, the recommended field hint (FORM-063 is a MAY).
    // 457 with FORM-064, the form of an asset field's value.
    // 460 with FORM-065, FORM-066 and FORM-067, a rule's own sentence.
    // 461 with FORM-068, a required field's default is written in.
    expect(run.stdout).toContain('461 normative');
    expect(run.stdout.trimEnd().split('\n')).toHaveLength(2);
  });
});

describe('anti-vacuity: every failure the join can report has been seen to fire', () => {
  it('names a normative identifier that has neither an assertion nor an entry', () => {
    // Manufactured rather than borrowed: a synthetic record cannot be accidentally
    // covered by a future assertion, so this case cannot go green on somebody else's work.
    const synthetic = {
      ...records[0],
      id: 'SYNTHETIC-001',
      section: 'SYNTHETIC',
      ordinal: 1,
    };
    const report = requirementCoverage([...records, synthetic], registerOf(['FIXTURE-002']), [
      'FIXTURE-001',
    ]);

    expect(report.unresolved).toEqual(['SYNTHETIC-001']);
    expect(report.ok).toBe(false);
  });

  it('names a register entry for an identifier the specification does not have', () => {
    const report = requirementCoverage(records, registerOf(['FIXTURE-002', 'GHOST-004']), [
      'FIXTURE-001',
    ]);

    expect(report.orphaned).toEqual(['GHOST-004']);
    expect(report.ok).toBe(false);
  });

  it('names a register entry written for a non-normative requirement', () => {
    // SAMPLE-007 is a MAY. Permissions are not coverage, and an entry claiming one is a
    // published false claim about what this specification obliges.
    const report = requirementCoverage(records, registerOf(['FIXTURE-002', 'SAMPLE-007']), [
      'FIXTURE-001',
    ]);

    expect(report.nonNormative).toEqual(['SAMPLE-007']);
    expect(report.ok).toBe(false);
  });

  it('names an identifier claimed by the register and emitted by an assertion at once', () => {
    const report = requirementCoverage(records, registerOf(['FIXTURE-001', 'FIXTURE-002']), [
      'FIXTURE-001',
    ]);

    expect(report.redundant).toEqual(['FIXTURE-001']);
    expect(report.ok).toBe(false);
  });

  it('names an emitted identifier the specification does not have', () => {
    // The renumbering case: the spec drops or renames an identifier and the suite keeps
    // emitting the old one. Without this the reader is told only that the NEW identifier
    // is uncovered, and is left to work out that the suite is reporting against a
    // requirement nobody published.
    const report = requirementCoverage(records, registerOf(['FIXTURE-002']), [
      'FIXTURE-001',
      'PHANTOM-009',
    ]);

    expect(report.unknownAssertions).toEqual(['PHANTOM-009']);
    expect(report.ok).toBe(false);
  });

  it('names both numbers when the not-yet-asserted count is one above the declared ceiling', () => {
    const report = requirementCoverage(
      records,
      registerOf(['FIXTURE-001', 'FIXTURE-002'], 'target-not-yet-asserted', 1),
      [],
    );

    expect(report.notYetAsserted).toEqual(['FIXTURE-001', 'FIXTURE-002']);
    expect(report.ceiling).toBe(1);
    expect(report.ratchetExceeded).toBe(true);
    expect(report.ok).toBe(false);
    expect(formatCoverageSummary(report)).toContain('not-yet-asserted 2/1');
  });

  it('names a duplicated identifier, which the meta-schema cannot express', () => {
    // Two entries with the same id and different reasons are distinct objects, so
    // `uniqueItems` passes and the register says two things about one requirement.
    // Whichever the join read first would decide the answer, and a gate that guesses is
    // a gate that can be wrong quietly.
    const parsed = register({
      notYetAssertedCeiling: 1,
      entries: [
        { id: 'FIXTURE-002', reason: 'review-verified', citation: 'first' },
        { id: 'FIXTURE-002', reason: 'target-not-yet-asserted', citation: 'second' },
      ],
    });

    expect(parsed.problems).toHaveLength(1);
    expect(parsed.problems[0]).toContain('FIXTURE-002');
  });

  it('refuses to run at all against a register that is not JSON', () => {
    // Distinct from a coverage failure: a coverage failure is a fact about the
    // specification, this is the gate reporting that it cannot run.
    expect(() => parseCoverageRegister('{ not json', 'spec/coverage.json')).toThrow(CoverageError);
    expect(() => parseCoverageRegister('{ not json', 'spec/coverage.json')).toThrow(
      /spec\/coverage\.json/,
    );
  });

  it('names the missing identifier when the command line runs against an incomplete register', () => {
    // A11Y-013 is a real normative requirement no assertion emits, so dropping its entry
    // manufactures exactly the state D-05's first ratchet exists to catch.
    const registerFile = writeRegister('incomplete', completeRegister({ omit: ['A11Y-013'] }));
    const run = runCoverage(['coverage', 'spec/protocol/*.md', '--register', registerFile]);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('A11Y-013');
    expect(run.stderr).toContain('COVERAGE GATE FAILED');
  });

  it('refuses an empty file-pattern list rather than passing on a glob that matched nothing', () => {
    const run = runCoverage([
      'coverage',
      '--register',
      writeRegister('unused', completeRegister()),
    ]);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('no file patterns given');
  });

  it('names the schema error when the register does not satisfy its own meta-schema', () => {
    // A reason outside the closed three. The register would otherwise read as an
    // ordinary entry and resolve its identifier, which is precisely the register
    // anything can be added to that the enum exists to prevent.
    const registerFile = writeRegister(
      'bad-reason',
      completeRegister({
        extra: [{ id: 'A11Y-013', reason: 'because-we-said-so', citation: 'nothing' }],
      }),
    );
    const run = runCoverage(['coverage', 'spec/protocol/*.md', '--register', registerFile]);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('coverage.schema.json');
    expect(run.stderr).toMatch(/entries\/\d+\/reason/);
  });

  it('names an entry that carries a reason and no citation', () => {
    const registerFile = writeRegister(
      'no-citation',
      completeRegister({
        omit: ['A11Y-013'],
        extra: [{ id: 'A11Y-013', reason: 'review-verified' }],
      }),
    );
    const run = runCoverage(['coverage', 'spec/protocol/*.md', '--register', registerFile]);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('citation');
  });

  it('names both numbers when the command line sees the ratchet exceeded', () => {
    // D-05's second ratchet, against the real register shape rather than a fixture: the
    // count is honest and the declared ceiling is one below it.
    const document = completeRegister({ reason: 'target-not-yet-asserted' });
    const overCount = document.entries.length;
    document.notYetAssertedCeiling = overCount - 1;
    const registerFile = writeRegister('ratchet', document);
    const run = runCoverage(['coverage', 'spec/protocol/*.md', '--register', registerFile]);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain(String(overCount));
    expect(run.stderr).toContain(String(overCount - 1));
    expect(run.stderr).toContain('may never rise');
  });
});

// ---------------------------------------------------------------------------
// The real register
//
// THE EARLIER CHANGE'S CONTROLS PROVED THE JOIN'S LOGIC; THESE PROVE IT AGAINST THE FILE THAT
// ACTUALLY SHIPS. Every case above manufactures its own register, which is what makes
// them stable as the specification grows — and is also why none of them would notice
// `spec/coverage.json` drifting away from the prose it is a claim about. The register is
// a published document: a reader treats it as this specification's own statement of
// where coverage comes from, so an entry that has stopped being true is a published
// false claim, not a stale test fixture.
//
// EVERY DEFECT BELOW IS MANUFACTURED IN MEMORY AGAINST A COPY. Nothing here writes a
// broken file into `spec/`, because a control that leaves the repository dirty is a
// control somebody eventually deletes rather than runs.
// ---------------------------------------------------------------------------

describe('the published register that actually ships', () => {
  const REGISTER_FILE = path.join(REPO_ROOT, 'spec', 'coverage.json');
  const realRegister = () =>
    parseCoverageRegister(readFileSync(REGISTER_FILE, 'utf8'), 'spec/coverage.json');

  it('satisfies its own meta-schema', () => {
    const AjvCtor = Ajv2020.default ?? Ajv2020;
    const applyFormats = addFormats.default ?? addFormats;
    const ajv = new AjvCtor({ strict: true, allErrors: true });
    applyFormats(ajv);
    const validate = ajv.compile(
      JSON.parse(readFileSync(path.join(REPO_ROOT, 'spec', 'coverage.schema.json'), 'utf8')),
    );

    const { document, problems } = realRegister();
    expect(validate(document)).toBe(true);
    // The one defect the meta-schema cannot express. Two entries for one identifier are
    // two distinct objects, so `uniqueItems` would pass and the register would say two
    // things about one requirement.
    expect(problems).toEqual([]);
  });

  it('names only identifiers the specification actually has, and only normative ones', () => {
    const byId = new Map(publishedRecords.map((record) => [record.id, record]));
    const { entries } = realRegister();

    const orphaned = entries.filter((entry) => !byId.has(entry.id)).map((entry) => entry.id);
    const permissions = entries
      .filter((entry) => byId.get(entry.id) && !byId.get(entry.id).normative)
      .map((entry) => entry.id);

    // Named rather than counted, for the same reason the gate names them: a failure
    // reading `expected 1 to be 0` sends the reader back to compute which one.
    expect(orphaned).toEqual([]);
    expect(permissions).toEqual([]);
  });

  it('carries a citation on every entry, because an entry that says nothing is a published false claim', () => {
    const uncited = realRegister()
      .entries.filter((entry) => typeof entry.citation !== 'string' || entry.citation.length === 0)
      .map((entry) => entry.id);

    expect(uncited).toEqual([]);
  });

  it('declares a ceiling equal to the not-yet entries it actually holds', () => {
    const { document, entries } = realRegister();
    const notYet = entries.filter((entry) => entry.reason === 'target-not-yet-asserted');

    // Equal, not merely within. A ceiling above the count is unspent headroom, which is
    // room to add an excuse without a reviewer seeing a number move — and the whole point
    // of the ratchet is that adding one costs a line somebody has to approve.
    expect(document.notYetAssertedCeiling).toBe(notYet.length);
  });

  it('resolves every normative identifier in the specification, with nothing left over', () => {
    const report = requirementCoverage(publishedRecords, realRegister());

    expect(report.unresolved).toEqual([]);
    expect(report.orphaned).toEqual([]);
    expect(report.nonNormative).toEqual([]);
    expect(report.redundant).toEqual([]);
    expect(report.unknownAssertions).toEqual([]);
    expect(report.ratchetExceeded).toBe(false);
    expect(report.ok).toBe(true);
  });

  it('names a synthetic normative requirement that arrived with neither an assertion nor an entry', () => {
    // THE PHASE GOAL'S FOURTH CRITERION, EXECUTED. A contributor adds a requirement block
    // and writes no assertion and no entry; this is the run that stops them. The
    // requirement set is copied and the synthetic record appended in memory — the real
    // `spec/protocol/*.md` is never touched, so the control cannot leave the
    // specification carrying a requirement nobody wrote.
    const synthetic = {
      id: 'FIXTURE-999',
      section: 'FIXTURE',
      ordinal: 999,
      keyword: 'MUST',
      normative: true,
      target: 'widget',
      text: 'A widget MUST do the thing nobody has written an assertion for.',
      source: { file: 'spec/protocol/99-synthetic.md', line: 1 },
    };
    const report = requirementCoverage([...publishedRecords, synthetic], realRegister());

    expect(report.unresolved).toEqual(['FIXTURE-999']);
    expect(report.ok).toBe(false);
  });

  it('names the identifier when a single entry is removed from the real register', () => {
    const { document } = realRegister();
    const removed = document.entries[0].id;
    const wounded = {
      ...document,
      entries: document.entries.filter((entry) => entry.id !== removed),
    };
    const registerFile = writeRegister('real-minus-one', wounded);
    const run = runCoverage(['coverage', 'spec/protocol/*.md', '--register', registerFile]);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain(removed);
    expect(run.stderr).toContain('neither a conformance assertion nor a register entry');
  });

  it('names both numbers when one more entry is typed not-yet than the real ceiling allows', () => {
    // D-05b, against the shipped file. The count rises by one — a reviewed entry
    // downgraded to an excuse — while the ceiling stays where the last commit left it.
    const { document } = realRegister();
    const ceiling = document.notYetAssertedCeiling;
    const promoted = document.entries.find((entry) => entry.reason === 'review-verified');
    expect(promoted).toBeDefined();

    const inflated = {
      ...document,
      entries: document.entries.map((entry) =>
        entry.id === promoted.id ? { ...entry, reason: 'target-not-yet-asserted' } : entry,
      ),
    };
    const registerFile = writeRegister('real-plus-one-excuse', inflated);
    const run = runCoverage(['coverage', 'spec/protocol/*.md', '--register', registerFile]);

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain(String(ceiling + 1));
    expect(run.stderr).toContain(String(ceiling));
    expect(run.stderr).toContain('may never rise');
  });

  it('cannot catch a ceiling a commit raised, and this is where the ratchet ends', () => {
    // NOT A GAP LEFT OPEN BY ACCIDENT, AND WRITTEN DOWN SO NOBODY ASSUMES OTHERWISE. The
    // gate compares the count against the ceiling within ONE revision of the file; it has
    // no second revision to compare the ceiling itself against, so a commit that raises
    // the ceiling passes. What stops that is the diff: one line, in a published document
    // whose meta-schema says in its own description that the number may never rise, in
    // front of a reviewer. `gate:stability` machine-checks its ratchet because it has a
    // release tag to diff against; this one has none, and pretending otherwise would be
    // worse than saying so. Logged as D5-4 in the phase's deferred items with the shape
    // the closing check would take.
    const { document } = realRegister();
    const loosened = { ...document, notYetAssertedCeiling: document.notYetAssertedCeiling + 1 };
    const registerFile = writeRegister('real-loosened-ceiling', loosened);
    const run = runCoverage(['coverage', 'spec/protocol/*.md', '--register', registerFile]);

    expect(run.status).toBe(0);
  });

  it('is gated by a root script that runs the subcommand against the published register', () => {
    const manifest = JSON.parse(readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    const script = manifest.scripts['gate:coverage'];

    expect(script).toBeDefined();
    expect(script).toContain('coverage');
    expect(script).toContain('spec/protocol/*.md');
    expect(script).toContain('spec/coverage.json');
  });

  it('is gated in CI with the specification gates, after the generated requirements and before the browsers', () => {
    // asserted positionally rather than by inspection. A gate placed behind the
    // browser install waits several hundred megabytes to tell a contributor about a
    // one-line mistake in a JSON file, and a gate placed before `gate:requirements`
    // reports a confusing coverage failure for what is really a malformed requirement
    // block.
    const workflow = readFileSync(path.join(REPO_ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');

    expect(workflow).toContain('pnpm gate:coverage');
    expect(workflow.indexOf('gate:requirements')).toBeLessThan(workflow.indexOf('gate:coverage'));
    expect(workflow.indexOf('gate:coverage')).toBeLessThan(workflow.indexOf('playwright install'));
  });
});
