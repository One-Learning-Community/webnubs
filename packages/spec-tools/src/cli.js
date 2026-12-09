#!/usr/bin/env node
// The interface every specification gate and every later spec plan calls.
//
//   check    <glob...>                        structural rules, exit non-zero with the rule that failed
//   ids      <glob...> [--assert-unique]      one identifier per line; uniqueness and format gate
//   sections <glob...> [--assert-complete]    per-section requirement counts against the spec index
//            [--index <path>]                 ...read the declared sections from somewhere else
//   extract  <glob...> --out <path>           write the sorted record array as JSON
//            [--verify-clean]                 ...or fail if the on-disk copy differs
//   coverage <glob...> [--register <path>]    every normative ID resolves to an assertion or an entry
//
// Every path is treated as a glob; quote it in a package script so the shell
// does not expand it first.

import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import {
  extract,
  collectHeadingIds,
  compareRecords,
  STRUCTURE_RULES,
  SpecStructureError,
} from './extract.js';
import { parseSpecIndex, sectionCoverage, formatCoverageLine, SpecIndexError } from './sections.js';
import {
  parseCoverageRegister,
  requirementCoverage,
  formatCoverageSummary,
  CoverageError,
} from './coverage.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const DEFAULT_SCHEMA = path.join(REPO_ROOT, 'spec', 'requirements.schema.json');
const DEFAULT_COVERAGE_SCHEMA = path.join(REPO_ROOT, 'spec', 'coverage.schema.json');
const DEFAULT_INDEX = 'spec/README.md';
const DEFAULT_REGISTER = 'spec/coverage.json';

const SUBCOMMANDS = ['check', 'ids', 'sections', 'extract', 'coverage'];

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function usage() {
  return [
    'usage: spec-tools <subcommand> <glob...> [options]',
    '',
    '  check    <glob...>                       enforce the requirement-block structural rules',
    '  ids      <glob...> [--assert-unique]     print requirement identifiers; gate uniqueness and format',
    '  sections <glob...> [--assert-complete]   print per-section counts; gate every declared section',
    '                     [--index <path>]      read declared sections from <path> (default spec/README.md)',
    '  extract  <glob...> --out <path>          write the sorted requirement records as JSON',
    '                     [--verify-clean]      compare against the on-disk copy instead of writing',
    '  coverage <glob...> [--register <path>]   gate that every normative identifier resolves to an',
    '                                           assertion or a register entry (default spec/coverage.json)',
    '',
  ].join('\n');
}

/**
 * Expand glob patterns to a sorted, de-duplicated list of repository-relative
 * POSIX paths. An empty result is an error: a gate that silently passes because
 * its glob matched nothing is worse than no gate at all.
 */
function resolveFiles(patterns) {
  if (patterns.length === 0) fail(`no file patterns given\n\n${usage()}`);

  const found = new Set();
  for (const pattern of patterns) {
    for (const match of globSync(pattern)) {
      found.add(match.split(path.sep).join('/'));
    }
  }

  if (found.size === 0) {
    fail(
      `no files matched: ${patterns.join(', ')}\n` +
        `A specification gate that matched nothing has verified nothing. Check the pattern and the working directory.`,
    );
  }

  return [...found].sort();
}

function readDoc(file) {
  return readFileSync(file, 'utf8');
}

/** Extract every file, collecting structural errors rather than throwing on the first. */
function extractAll(files) {
  const records = [];
  const errors = [];
  for (const file of files) {
    try {
      records.push(...extract(readDoc(file), file));
    } catch (error) {
      if (error instanceof SpecStructureError) errors.push(error);
      else throw error;
    }
  }
  return { records, errors };
}

function reportStructureErrors(errors) {
  for (const error of errors) {
    process.stderr.write(
      `  ${error.file}: ${error.id}\n` + `    rule: ${STRUCTURE_RULES[error.code] ?? error.code}\n`,
    );
  }
}

// ---------------------------------------------------------------------------
// check
// ---------------------------------------------------------------------------

function cmdCheck(patterns) {
  const files = resolveFiles(patterns);
  const { records, errors } = extractAll(files);

  if (errors.length > 0) {
    process.stderr.write(
      `spec structure check FAILED — ${errors.length} malformed requirement block(s):\n`,
    );
    reportStructureErrors(errors);
    process.exit(1);
  }

  process.stdout.write(
    `spec structure OK — ${records.length} requirement(s) across ${files.length} document(s)\n`,
  );
}

// ---------------------------------------------------------------------------
// ids
// ---------------------------------------------------------------------------

function cmdIds(patterns, { assertUnique }) {
  const files = resolveFiles(patterns);

  // The identifier survey never throws, so a malformed identifier and a
  // structural error are reported in the same run rather than one per fix.
  const malformed = [];
  for (const file of files) {
    malformed.push(...collectHeadingIds(readDoc(file), file).malformed);
  }

  const { records, errors } = extractAll(files);
  for (const record of records) process.stdout.write(`${record.id}\n`);

  if (!assertUnique) {
    if (errors.length > 0) {
      process.stderr.write('malformed requirement block(s) encountered:\n');
      reportStructureErrors(errors);
      process.exit(1);
    }
    return;
  }

  const problems = [];

  const seen = new Map();
  for (const record of records) {
    const previous = seen.get(record.id);
    if (previous) {
      problems.push(
        `duplicate identifier ${record.id}: ${previous.source.file}:${previous.source.line} and ${record.source.file}:${record.source.line}`,
      );
    } else {
      seen.set(record.id, record);
    }
  }

  for (const bad of malformed) {
    problems.push(
      `malformed identifier ${bad.id} at ${bad.file}:${bad.line} — expected a section prefix, a hyphen, and exactly three digits`,
    );
  }

  if (errors.length > 0) {
    process.stderr.write('malformed requirement block(s) encountered:\n');
    reportStructureErrors(errors);
  }

  if (problems.length > 0 || errors.length > 0) {
    for (const problem of problems) process.stderr.write(`  ${problem}\n`);
    process.stderr.write(
      `identifier gate FAILED — an identifier is the permanent join key between the specification, requirements.json, and the conformance suite.\n`,
    );
    process.exit(1);
  }

  process.stderr.write(
    `identifier gate OK — ${records.length} unique, correctly formatted identifier(s)\n`,
  );
}

// ---------------------------------------------------------------------------
// sections
// ---------------------------------------------------------------------------

function cmdSections(patterns, { assertComplete, indexPath }) {
  const index = indexPath ?? DEFAULT_INDEX;

  let declarations;
  let indexProblems;
  try {
    ({ declarations, problems: indexProblems } = parseSpecIndex(readDoc(index), index));
  } catch (error) {
    if (error instanceof SpecIndexError)
      fail(`section coverage gate cannot run:\n${error.message}`);
    throw error;
  }

  const files = resolveFiles(patterns);
  const { records, errors } = extractAll(files);

  if (errors.length > 0) {
    process.stderr.write(
      `refusing to report section coverage: ${errors.length} malformed requirement block(s):\n`,
    );
    reportStructureErrors(errors);
    process.exit(1);
  }

  const { coverage, missing, undeclared, duplicated, misfiled } = sectionCoverage(
    declarations,
    records,
  );

  // The count line prints before any verdict, and on every path. It is the
  // cheapest available signal that a document lost its requirements in an edit:
  // a number that moved is visible in a CI log even when the gate passes.
  process.stdout.write(`section coverage — ${formatCoverageLine(coverage)}\n`);

  if (!assertComplete) {
    if (indexProblems.length > 0) {
      for (const problem of indexProblems) process.stderr.write(`  ${problem}\n`);
      process.exit(1);
    }
    return;
  }

  const problems = [...indexProblems];

  for (const declaration of missing) {
    problems.push(
      `section ${declaration.prefix} is declared in ${index} (owned by ${declaration.document}) but has no requirements. ` +
        `Either write the section, or remove its row from the index — a declared section with no requirements is a hole in the conformance surface that every other gate reports as green.`,
    );
  }

  for (const { prefix, files: where } of undeclared) {
    problems.push(
      `section ${prefix} has requirements in ${where.join(', ')} but is not declared in ${index}. ` +
        `The index is the authoritative list of section prefixes; a prefix that is in use and unlisted is a join key nothing published knows about.`,
    );
  }

  for (const { prefix, documents } of duplicated) {
    problems.push(
      `section ${prefix} is declared twice in ${index}, by ${documents.join(' and ')}. ` +
        `No prefix may be owned by more than one document, or an identifier is ambiguous about where it is written.`,
    );
  }

  for (const { prefix, expected, found } of misfiled) {
    problems.push(
      `section ${prefix} is declared as owned by ${expected} but has requirements in ${found.join(', ')}. ` +
        `Move the requirements, or change the index — as it stands the index points a reader at the wrong document.`,
    );
  }

  if (problems.length > 0) {
    process.stderr.write(`\nSECTION COVERAGE GATE FAILED — ${problems.length} problem(s):\n`);
    for (const problem of problems) process.stderr.write(`  ${problem}\n`);
    process.exit(1);
  }

  process.stdout.write(
    `section coverage OK — ${coverage.length} declared section(s), every one populated, ` +
      `${records.length} requirement(s) across ${files.length} document(s)\n`,
  );
}

// ---------------------------------------------------------------------------
// extract
// ---------------------------------------------------------------------------

function buildValidator(schemaPath) {
  const schema = JSON.parse(readFileSync(schemaPath, 'utf8'));
  // strict mode plus the format vocabulary registered up front: an unknown
  // `format` keyword in a future schema then throws instead of being silently
  // ignored, which is how a schema constraint quietly stops constraining.
  const AjvCtor = Ajv2020.default ?? Ajv2020;
  const applyFormats = addFormats.default ?? addFormats;
  const ajv = new AjvCtor({ strict: true, allErrors: true });
  applyFormats(ajv);
  return ajv.compile(schema);
}

function serialise(records) {
  return `${JSON.stringify(records, null, 2)}\n`;
}

function diffSummary(current, next) {
  const currentIds = new Set(current.map((r) => r.id));
  const nextIds = new Set(next.map((r) => r.id));
  const added = next.filter((r) => !currentIds.has(r.id)).map((r) => r.id);
  const removed = current.filter((r) => !nextIds.has(r.id)).map((r) => r.id);

  const byId = new Map(current.map((r) => [r.id, r]));
  const changed = next
    .filter((r) => {
      const previous = byId.get(r.id);
      return previous && JSON.stringify(previous) !== JSON.stringify(r);
    })
    .map((r) => r.id);

  const lines = [];
  if (added.length) lines.push(`  added:   ${added.join(', ')}`);
  if (removed.length) lines.push(`  removed: ${removed.join(', ')}`);
  if (changed.length) lines.push(`  changed: ${changed.join(', ')}`);
  if (lines.length === 0) {
    lines.push('  the record set is identical; the difference is formatting or key order');
  }
  return lines.join('\n');
}

function cmdExtract(patterns, { out, verifyClean, schemaPath }) {
  if (!out) fail(`extract requires --out <path>\n\n${usage()}`);

  const files = resolveFiles(patterns);
  const { records, errors } = extractAll(files);

  if (errors.length > 0) {
    process.stderr.write(
      `refusing to generate requirements: ${errors.length} malformed requirement block(s):\n`,
    );
    reportStructureErrors(errors);
    process.exit(1);
  }

  records.sort(compareRecords);

  const validate = buildValidator(schemaPath ?? DEFAULT_SCHEMA);
  if (!validate(records)) {
    process.stderr.write(
      `generated requirements do not satisfy ${path.relative(REPO_ROOT, schemaPath ?? DEFAULT_SCHEMA)}:\n`,
    );
    for (const error of validate.errors ?? []) {
      process.stderr.write(`  ${error.instancePath || '/'} ${error.message}\n`);
    }
    process.exit(1);
  }

  const serialised = serialise(records);

  if (!verifyClean) {
    writeFileSync(out, serialised);
    process.stdout.write(`wrote ${records.length} requirement(s) to ${out}\n`);
    return;
  }

  let onDisk = null;
  try {
    onDisk = readFileSync(out, 'utf8');
  } catch {
    fail(
      `${out} does not exist. It is a generated file that must be committed, so a requirement-text change appears in a diff and gets reviewed.\n` +
        `Run: pnpm gate:requirements without --verify-clean, then commit the result.`,
    );
  }

  if (onDisk === serialised) {
    process.stdout.write(`${out} is up to date — ${records.length} requirement(s)\n`);
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(onDisk);
  } catch {
    parsed = [];
  }

  process.stderr.write(
    `${out} does not match the specification source.\n` +
      `${diffSummary(Array.isArray(parsed) ? parsed : [], records)}\n` +
      `Either the specification changed and the file was not regenerated, or the file was hand-edited.\n` +
      `The specification Markdown is the single source of truth; regenerate rather than editing the JSON.\n`,
  );
  process.exit(1);
}

// ---------------------------------------------------------------------------
// coverage
// ---------------------------------------------------------------------------

function cmdCoverage(patterns, { registerPath, schemaPath }) {
  const registerFile = registerPath ?? DEFAULT_REGISTER;

  // Resolved through the same helper every other subcommand uses, so an empty pattern
  // list is refused here for the reason it is refused there: a gate that silently passes
  // because its glob matched nothing is worse than no gate at all — and it is worse
  // still for this one, since an empty record set makes every normative requirement
  // vacuously covered rather than merely unchecked.
  const files = resolveFiles(patterns);
  const { records, errors } = extractAll(files);

  if (errors.length > 0) {
    process.stderr.write(
      `refusing to report requirement coverage: ${errors.length} malformed requirement block(s):\n`,
    );
    reportStructureErrors(errors);
    process.exit(1);
  }

  let register;
  try {
    register = parseCoverageRegister(readFileSync(registerFile, 'utf8'), registerFile);
  } catch (error) {
    if (error instanceof CoverageError) fail(`coverage gate cannot run:\n${error.message}`);
    if (error.code === 'ENOENT') {
      fail(
        `${registerFile} does not exist. It is the published half of the CONFORM-005 coverage ` +
          `claim and must be committed beside spec/requirements.json.\n` +
          `Pass --register <path> if the register lives somewhere else.`,
      );
    }
    throw error;
  }

  // The same builder cmdExtract uses, for the same reason: strict mode with the format
  // vocabulary registered up front, so an unknown `format` in a future revision of the
  // meta-schema throws instead of being silently ignored.
  const coverageSchema = schemaPath ?? DEFAULT_COVERAGE_SCHEMA;
  const validate = buildValidator(coverageSchema);
  if (!validate(register.document)) {
    process.stderr.write(
      `${registerFile} does not satisfy ${path.relative(REPO_ROOT, coverageSchema)}:\n`,
    );
    for (const error of validate.errors ?? []) {
      process.stderr.write(`  ${error.instancePath || '/'} ${error.message}\n`);
    }
    process.exit(1);
  }

  const report = requirementCoverage(records, register);

  // The summary prints before any verdict and on every path, the way the section count
  // line does: a tier that lost its assertions in an edit shows up here as a number that
  // moved, visible in a CI log even when the gate passes.
  process.stdout.write(`requirement coverage — ${formatCoverageSummary(report)}\n`);

  // EVERY PROBLEM NAMES ITS IDENTIFIERS. A gate that reports "7 uncovered" sends the
  // reader back to compute which seven out of two files, and this repository's
  // --verify-clean idiom already prefers a diff summary naming identifiers over a count.
  const problems = [...register.problems];

  for (const id of report.unresolved) {
    problems.push(
      `${id} is normative and resolves to neither a conformance assertion nor a register entry. ` +
        `CONFORM-005 obliges every normative requirement to be covered by one or the other; ` +
        `write the assertion, or add an entry to ${registerFile} saying honestly why there is none.`,
    );
  }

  for (const id of report.orphaned) {
    problems.push(
      `${registerFile} has an entry for ${id}, which is not in the specification. ` +
        `The register may not drift ahead of the prose: either the requirement was renumbered ` +
        `and the entry was not, or the entry is for a requirement nobody ever wrote.`,
    );
  }

  for (const id of report.nonNormative) {
    problems.push(
      `${registerFile} has an entry for ${id}, which is not normative. ` +
        `A permission is not something to have coverage for — nothing can fail a conformance ` +
        `run over it, so an excuse for not asserting it is an excuse for nothing.`,
    );
  }

  for (const id of report.redundant) {
    problems.push(
      `${id} is claimed by ${registerFile} and emitted by a conformance assertion. ` +
        `The register is the list of requirements covered by something OTHER than an assertion; ` +
        `an entry that has since been earned must be deleted, or the register never shrinks.`,
    );
  }

  for (const id of report.unknownAssertions) {
    problems.push(
      `a conformance assertion reports against ${id}, which is not in the specification. ` +
        `The results file would name a requirement nobody published — the usual cause is a ` +
        `renumbering the suite's emittable map did not follow.`,
    );
  }

  if (report.ratchetExceeded) {
    problems.push(
      `${registerFile} holds ${report.notYetAsserted.length} entries typed target-not-yet-asserted ` +
        `against its own declared ceiling of ${report.ceiling}. That number may never rise. ` +
        `A register of not-yet entries beside a green build is honest accounting that nothing ` +
        `pushes down; the ceiling is what makes green mean "nothing regressed and nothing snuck in".`,
    );
  }

  if (problems.length > 0) {
    process.stderr.write(`\nREQUIREMENT COVERAGE GATE FAILED — ${problems.length} problem(s):\n`);
    for (const problem of problems) process.stderr.write(`  ${problem}\n`);
    process.exit(1);
  }

  process.stdout.write(
    `requirement coverage OK — ${report.normativeCount} normative requirement(s), ` +
      `every one resolved, across ${files.length} document(s)\n`,
  );
}

// ---------------------------------------------------------------------------

function main(argv) {
  const [subcommand, ...rest] = argv;

  if (!subcommand || subcommand === '--help' || subcommand === '-h') {
    process.stdout.write(usage());
    process.exit(subcommand ? 0 : 1);
  }

  if (!SUBCOMMANDS.includes(subcommand)) {
    fail(`unknown subcommand: ${subcommand}\n\n${usage()}`);
  }

  const patterns = [];
  const options = { assertUnique: false, assertComplete: false, verifyClean: false };

  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === '--assert-unique') options.assertUnique = true;
    else if (arg === '--assert-complete') options.assertComplete = true;
    else if (arg === '--verify-clean') options.verifyClean = true;
    else if (arg === '--out') options.out = rest[(i += 1)];
    else if (arg === '--schema') options.schemaPath = rest[(i += 1)];
    else if (arg === '--index') options.indexPath = rest[(i += 1)];
    else if (arg === '--register') options.registerPath = rest[(i += 1)];
    else if (arg.startsWith('--')) fail(`unknown option: ${arg}\n\n${usage()}`);
    else patterns.push(arg);
  }

  if (subcommand === 'check') cmdCheck(patterns);
  else if (subcommand === 'ids') cmdIds(patterns, options);
  else if (subcommand === 'sections') cmdSections(patterns, options);
  else if (subcommand === 'extract') cmdExtract(patterns, options);
  else if (subcommand === 'coverage') cmdCoverage(patterns, options);
  else {
    // THIS BRANCH IS UNREACHABLE TODAY AND IS NOT DEAD CODE. `SUBCOMMANDS` already
    // rejected any name that is not in the list, so nothing can arrive here — but the
    // list and this chain are two places one subcommand has to be written, and until
    // this plan the chain ended in a bare `else` that ran `extract`. A fifth name added
    // to the list and forgotten here would have silently run the wrong command, writing
    // or verifying a generated file in response to a request for something else. An
    // explicit branch turns that drift into a refusal that names the subcommand.
    fail(
      `unknown subcommand: ${subcommand}\n` +
        `It is listed in SUBCOMMANDS but has no dispatch branch, which means the two lists ` +
        `have drifted apart.\n\n${usage()}`,
    );
  }
}

main(process.argv.slice(2));
