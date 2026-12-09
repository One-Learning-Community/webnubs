// Requirement coverage: the published register in, per-identifier resolution out.
//
// CONFORM-005 obliges every normative requirement in this specification to be covered
// by either an assertion in the conformance suite that reports against its identifier,
// or a citation to a platform behaviour that has been verified. That sentence is a
// claim the specification makes about itself, and until this module it was a claim
// nothing checked. `check` passes because the blocks are well formed; `ids` passes
// because the identifiers are unique; `sections` passes because every declared section
// has requirements in it; `extract --verify-clean` passes because the generated file
// faithfully reflects prose nobody has implemented. Every gate is green and a normative
// requirement has no evidence behind it at all.
//
// ## The join has exactly two left-hand sides, and there is no third
//
// `EMITTABLE_REQUIREMENTS` in the conformance package answers "an assertion REPORTS
// this identifier". `spec/coverage.json` answers everything else. Nothing else is
// consulted, and in particular:
//
//   - `// Covers:` COMMENTS ARE NOT PARSED. They are a superset of what an assertion
//     can emit, and the difference is deliberate rather than an oversight — see the
//     paragraph below.
//   - NO REPO-WIDE GREP OVER TEST SOURCES. It goes green instantly, because the viewer,
//     studio and migrate tests already cite identifiers in their own headers, and it
//     lets an IMPLEMENTATION test discharge a CONTRACT requirement. A conformance suite
//     that could be satisfied by the reference implementation's own tests is a suite
//     that cannot fail a reference implementation that is wrong.
//
// THE MAP OMITS TWO IDENTIFIERS ON PURPOSE AND THIS MODULE MUST NOT "FIX" THAT.
// `MODULE-007` and `MODULE-019` are covered by an assertion and emitted by none: no
// branch of either assertion can return them, so putting them in the map would place an
// identifier in every results file that nothing can ever produce. That map's header
// says so in capitals. The honest answer for both is a register entry citing the
// assertion whose existence satisfies them, and this module treats them exactly as it
// treats any other register entry — which is what makes the honest answer available.
//
// ## Why the assertion side is a relative import
//
// THE BOUNDARY DECISION, MADE RATHER THAN DISCOVERED. Reading the conformance package
// from the spec tooling is a new import edge across a boundary four gates police, so it
// is expressed as an explicit rule — `spec-tools-may-read-only-the-conformance-registry`
// in `.dependency-cruiser.cjs` — which forbids every module under `packages/conformance/`
// except this one, and is proven by a probe in `scripts/gate-boundary-selftest.mjs`. The
// direction is what makes it safe: the tooling reads the suite's registry, and the suite
// reads nothing of the tooling's, so the suite's published dependency graph is unchanged.
// The alternative was a generated manifest the suite emits and the tooling reads as data;
// it was rejected because a generated copy can go stale, and a stale copy makes this gate
// pass against a registry that no longer exists — which is the one failure a coverage
// gate must not have.
//
// THE SPECIFIER IS RELATIVE AND NOT `@webnubs/conformance`, AND THAT WAS MEASURED
// RATHER THAN PREFERRED. Two facts, both checked against dependency-cruiser 18.2.0 on
// 2026-08-20. First, this relative path resolves to exactly
// `packages/conformance/src/index.js`, which is the string the rule's single-module
// exception is written against. Second, a bare `@webnubs/conformance` from this package
// does NOT resolve — spec-tools does not declare it, so the cruise reports a module
// whose `source` is the raw specifier with `couldNotResolve: true`, and the exception
// would have to be written against that string instead, which would then exempt every
// other unresolved subpath of the same package. Making it resolve would mean declaring
// `@webnubs/conformance` in this package's manifest, which puts Playwright and axe-core
// into the build tooling's install graph — a manifest-level edge that `gate:boundary-why`
// exists to catch in the other direction. One relative path declares nothing.

import { EMITTABLE_REQUIREMENTS } from '../../conformance/src/index.js';
// THE SECOND TIER'S MAP, AND WHY IT IS A SEPARATE IMPORT RATHER THAN A MERGED CONSTANT.
//
// The suite grades two different subjects. `EMITTABLE_REQUIREMENTS` is what an assertion
// can report about a WIDGET; `HOST_EMITTABLE_REQUIREMENTS` is what one can report about a
// HOST. They are disjoint by construction — a widget-target requirement and a host-target
// one are different rows of spec/requirements.json — and keeping the two imports separate
// is what makes a future collision a visible merge rather than a silently absorbed one.
//
// A HOST TIER ABSENT FROM THIS JOIN IS THE FAILURE THIS LINE PREVENTS. Without it, every
// identifier the host tier emits still resolves to "neither an assertion nor a register
// entry", so the gate demands a register entry for a requirement that IS asserted — and
// the cheapest way to make that gate pass is to write a register entry claiming the
// requirement is covered by review. The register would then be lying in the one direction
// it exists to prevent.
import { HOST_EMITTABLE_REQUIREMENTS } from '../../conformance/src/host-tier/index.js';

/**
 * Every identifier a conformance assertion can actually return, flattened from the
 * suite's own registries and frozen.
 *
 * Not exported. A second module holding this set is a second place it can go stale, and
 * the whole argument for the import edge above is that there is no copy to go stale.
 * Callers that need to override it — every test but two — pass the third argument.
 */
const EMITTED_REQUIREMENT_IDS = Object.freeze(
  new Set([
    ...Object.values(EMITTABLE_REQUIREMENTS).flat(),
    ...Object.values(HOST_EMITTABLE_REQUIREMENTS).flat(),
  ]),
);

/**
 * The register could not be read well enough to say what coverage means.
 *
 * Distinct from a coverage failure the way `SpecIndexError` is distinct from a section
 * hole: a coverage failure is a fact about the specification, this is the gate reporting
 * that it cannot run. Carries structured fields rather than only a message, so the CLI
 * can group and format without parsing a message back apart.
 */
export class CoverageError extends Error {
  /**
   * @param {string} message
   * @param {{file?: string, cause?: unknown}} [fields]
   */
  constructor(message, fields = {}) {
    super(message);
    this.name = 'CoverageError';
    this.file = fields.file;
    this.cause = fields.cause;
  }
}

/** Sorted, so a line printed by two CI runs can be diffed between them. */
const sorted = (values) => [...values].sort();

/**
 * Read the published register.
 *
 * Returns the parsed document alongside the two fields the join needs, because the
 * caller validates `document` against `spec/coverage.schema.json` before trusting
 * either — and a parser that threw on a shape the meta-schema is about to describe in
 * detail would replace a good error message with a worse one. Everything read out of
 * the document here is read defensively for that reason: this function runs first, and
 * its job is to hand Ajv something to complain about, not to complain first.
 *
 * `problems` collects the one defect the meta-schema cannot express, rather than
 * throwing, so one run reports every occurrence instead of one per fix.
 *
 * @param {string} source - The register file's text.
 * @param {string} registerFile - Repository-relative path, for error messages.
 * @returns {{document: unknown, ceiling: number, entries: Array<{id: string, reason: string, citation: string}>, problems: string[]}}
 * @throws {CoverageError} If the text is not JSON at all — the gate cannot run.
 */
export function parseCoverageRegister(source, registerFile) {
  let document;
  try {
    document = JSON.parse(source);
  } catch (error) {
    throw new CoverageError(
      `${registerFile} is not valid JSON: ${error.message}\n` +
        `It is the published half of the CONFORM-005 coverage claim, so a run that ` +
        `cannot read it has verified nothing and must say so rather than report the ` +
        `whole specification uncovered.`,
      { file: registerFile, cause: error },
    );
  }

  const entries = Array.isArray(document?.entries) ? document.entries : [];
  const ceiling =
    typeof document?.notYetAssertedCeiling === 'number' ? document.notYetAssertedCeiling : 0;

  // TWO ENTRIES FOR ONE IDENTIFIER ARE TWO DISTINCT OBJECTS, so `uniqueItems` in the
  // meta-schema passes and the register says two things about one requirement. Whichever
  // the join happened to read first would decide the answer, and it would also be
  // counted twice against the ratchet. A gate that guesses is a gate that can be wrong
  // quietly.
  const problems = [];
  const seen = new Set();
  for (const entry of entries) {
    const id = entry?.id;
    if (typeof id !== 'string') continue;
    if (seen.has(id)) {
      problems.push(
        `${registerFile}: ${id} has more than one register entry. One requirement gets ` +
          `one reason; two entries mean the register says two things about it, and the ` +
          `answer would be whichever this gate read first.`,
      );
    }
    seen.add(id);
  }

  return { document, ceiling, entries, problems };
}

/**
 * Join the register and the emitted assertions against the normative requirement set.
 *
 * EVERY FAILURE CLASS NAMES ITS IDENTIFIERS RATHER THAN COUNTING THEM. A gate that
 * reports "7 uncovered" sends the reader back to compute which seven out of two files;
 * `extract --verify-clean` already sets the precedent by printing added, removed and
 * changed identifiers instead of a number that moved.
 *
 * @param {Array<{id: string, normative: boolean, target: string}>} records - The
 *   extracted requirement records. `target` arrives from the block's Target paragraph
 *   and is what says which tier a not-yet-asserted entry is waiting on.
 * @param {{ceiling: number, entries: Array<{id: string, reason: string}>}} register
 * @param {Iterable<string>} [emitted] - The identifiers an assertion can return.
 *   Defaults to the conformance suite's own registry; supplied explicitly by tests so
 *   a manufactured defect cannot be affected by a change to the real suite.
 * @returns {object} The structured report. `ok` is the verdict, defined once here so
 *   the CLI cannot disagree with the report it is printing.
 */
export function requirementCoverage(records, register, emitted = EMITTED_REQUIREMENT_IDS) {
  const emittedIds = emitted instanceof Set ? emitted : new Set(emitted);
  const byId = new Map(records.map((record) => [record.id, record]));
  const normative = records.filter((record) => record.normative);
  const normativeIds = new Set(normative.map((record) => record.id));

  const registeredIds = new Set();
  const notYetAsserted = [];
  const orphaned = [];
  const nonNormative = [];

  for (const entry of register.entries) {
    registeredIds.add(entry.id);
    // COUNTED BEFORE ANY OF THE DEFECT CHECKS BELOW, on purpose. The ceiling constrains
    // what this file contains, so an entry cannot dodge the ratchet by also being an
    // orphan — which would otherwise make "add a typo" a way to raise the number.
    if (entry.reason === 'target-not-yet-asserted') notYetAsserted.push(entry.id);

    const record = byId.get(entry.id);
    if (!record) {
      orphaned.push(entry.id);
      continue;
    }
    if (!record.normative) nonNormative.push(entry.id);
  }

  const byAssertion = [];
  const byRegister = [];
  const unresolved = [];
  for (const record of normative) {
    if (emittedIds.has(record.id)) byAssertion.push(record.id);
    else if (registeredIds.has(record.id)) byRegister.push(record.id);
    else unresolved.push(record.id);
  }

  // An identifier the register claims AND an assertion emits. Not a harmless duplicate:
  // the register is the list of requirements covered by something OTHER than an
  // assertion, so an entry here is an excuse for work that has since been done, and
  // leaving it in place is how the register stops shrinking.
  const redundant = [...registeredIds].filter((id) => emittedIds.has(id));

  // The renumbering case. The specification drops or renames an identifier and the suite
  // goes on emitting the old one; without this the reader is told only that the new
  // identifier is uncovered and is left to work out that the results file is reporting
  // against a requirement nobody published.
  const unknownAssertions = [...emittedIds].filter((id) => !byId.has(id));

  const targets = new Set(['widget', 'host', 'specification', ...records.map((r) => r.target)]);
  const byTarget = sorted(targets).map((target) => ({
    target,
    normative: normative.filter((record) => record.target === target).length,
    byAssertion: byAssertion.filter((id) => byId.get(id).target === target).length,
    byRegister: byRegister.filter((id) => byId.get(id).target === target).length,
    unresolved: unresolved.filter((id) => byId.get(id).target === target).length,
  }));

  const ratchetExceeded = notYetAsserted.length > register.ceiling;

  const report = {
    normativeCount: normativeIds.size,
    byAssertion: sorted(byAssertion),
    byRegister: sorted(byRegister),
    unresolved: sorted(unresolved),
    orphaned: sorted(orphaned),
    nonNormative: sorted(nonNormative),
    redundant: sorted(redundant),
    unknownAssertions: sorted(unknownAssertions),
    notYetAsserted: sorted(notYetAsserted),
    ceiling: register.ceiling,
    ratchetExceeded,
    byTarget,
  };

  report.ok =
    report.unresolved.length === 0 &&
    report.orphaned.length === 0 &&
    report.nonNormative.length === 0 &&
    report.redundant.length === 0 &&
    report.unknownAssertions.length === 0 &&
    !ratchetExceeded;

  return report;
}

/**
 * The one-line summary. Printed on success as well as on failure, for the reason
 * `formatCoverageLine` in sections.js is: a tier that lost its assertions in an edit
 * shows up here as a number that moved, which is the cheapest signal available and
 * costs one line of output.
 *
 * Counts rather than identifiers, and only here. This is the line a passing run prints;
 * every FAILURE names its identifiers, which is where naming them matters.
 */
export function formatCoverageSummary(report) {
  const perTarget = report.byTarget
    .map(
      ({ target, normative, byAssertion, byRegister }) =>
        `${target}=${byAssertion}a+${byRegister}r/${normative}`,
    )
    .join(' ');

  return (
    `${report.normativeCount} normative — ${report.byAssertion.length} by assertion, ` +
    `${report.byRegister.length} by register, ${report.unresolved.length} unresolved | ` +
    `not-yet-asserted ${report.notYetAsserted.length}/${report.ceiling} | ${perTarget}`
  );
}
