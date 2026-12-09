#!/usr/bin/env node
/**
 * Prove every line-numbered citation in `spec/coverage.json` agrees with the line the
 * extractor now records for that identifier in `spec/requirements.json` — and, with
 * `--fix`, repair the ones that do not.
 *
 * THIS EXISTS BECAUSE NO GATE PARSES A CITATION. `spec/coverage.schema.json` types a
 * citation as a string with `minLength: 1`, and `requirementCoverage` never reads one, so a
 * citation whose line number rotted when a paragraph was inserted above it is
 * indistinguishable from a current one to every gate in this repository. A reader who
 * follows a stale tail lands in the middle of a different requirement and has no way to
 * know it. The check is therefore a script that is run and whose zero is recorded, rather
 * than a habit of reading carefully.
 *
 * Scope is deliberately narrow: only citation tails of the form
 * `spec/protocol/<file>.md:<line>` are checked, and only where the cited file is the file
 * the extractor records for that same identifier. A citation pointing into a document other
 * than its own requirement's is a different kind of claim and is out of this script's remit.
 *
 * Exit 0 and print the mismatch count; exit 1 when the count is non-zero, AND exit 1
 * when nothing was checked at all. The floor is the point rather than a nicety: every
 * `continue` below is a silent skip, so a `spec/requirements.json` that changed shape
 * would build `lineOf` from the wrong field, miss every lookup, check nothing, find no
 * mismatch, and print a line character-for-character identical to a clean run. That is
 * the defect `scripts/gate-test-selectors.mjs` was written to convert — "a `-t` selector
 * that matches zero tests must fail. Today it passes, silently." — reproduced in a
 * checker committed in the same phase. A run that checks nothing must not report success.
 *
 * THE REPAIR LIVES HERE RATHER THAN IN A SECOND SCRIPT, AND THAT IS THE WHOLE ARGUMENT
 * FOR `--fix`. A separate repair tool would be a second implementation of the same
 * citation grammar — the same regex, the same `lineOf` map, the same same-file guard — and
 * two implementations of one rule rot apart, so the repair would eventually move a tail
 * the check would not have flagged, or leave one it would. One tool that both writes the
 * generated file and asserts it is current is the shape `gate:requirements` already uses
 * (`extract … --out spec/requirements.json --verify-clean`). The drift this repairs has
 * already recurred once; the alternative was 57 hand edits again, or a throwaway script
 * whose parse may differ from this one's.
 *
 * `--fix` EXITS 1 WHENEVER IT WROTE. A run that repaired something must never be the run
 * that reports green — otherwise `--fix` becomes the reflexive response to a red gate and
 * the question of whether a citation was SUPPOSED to move stops being asked. Writing
 * forces a separate clean verification run. With nothing to rewrite, `--fix` writes
 * nothing and falls through to the normal exit path, so it cannot be used to manufacture
 * a green either.
 *
 * THE FLOOR IS EVALUATED BEFORE ANY WRITE, in both modes. A shape change that makes every
 * lookup miss must refuse to write, not serialise a file in which nothing was repaired and
 * report that as a success.
 *
 * ARGUMENTS ARE PARSED STRICTLY: the bare invocation and `--fix` are the only accepted
 * forms, and anything else exits 2 naming the unrecognised argument. A mistyped flag that
 * silently degraded into a plain check would be a no-op that reported success, which is
 * this file's own subject matter turned on itself.
 *
 * `scripts/gate-citations-selftest.mjs` manufactures each of these failures from fixtures
 * and requires this script to catch them — including the `--fix` contract, both halves.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const ACCEPTED_FORMS =
  'The only accepted forms are `check-citation-lines.mjs` and `check-citation-lines.mjs --fix`. ' +
  'Refusing rather than degrading into a plain check, because a mistyped flag that quietly ' +
  'checked instead of repairing would be a no-op that reported success.';

const args = process.argv.slice(2);
const unrecognised = args.filter((arg) => arg !== '--fix');
if (unrecognised.length > 0) {
  console.error(
    `check-citation-lines: unrecognised argument ${JSON.stringify(unrecognised[0])}. ${ACCEPTED_FORMS}`,
  );
  process.exit(2);
}
if (args.length > 1) {
  console.error(
    `check-citation-lines: \`--fix\` was given ${args.length} times. ${ACCEPTED_FORMS}`,
  );
  process.exit(2);
}
const fixing = args.length === 1;

const REGISTER_PATH = 'spec/coverage.json';

const requirements = JSON.parse(readFileSync('spec/requirements.json', 'utf8'));
const register = JSON.parse(readFileSync(REGISTER_PATH, 'utf8'));

const lineOf = new Map(
  (Array.isArray(requirements) ? requirements : requirements.requirements).map((r) => [
    r.id,
    { file: r.source.file, line: r.source.line },
  ]),
);

// `spec/protocol/<anything>.md:<digits>` — the tail shape every citation in the register
// uses. Global, because a citation may name more than one.
const CITATION = /(spec\/protocol\/[\w.-]+\.md):(\d+)/g;

let checked = 0;
const mismatches = [];
// The entries `--fix` would rewrite, collected during the check rather than found again
// afterwards. Deriving the repair from a second pass is the point at which the two halves
// could disagree about what a citation is; this way the same-file guard below is the only
// one there is.
const stale = [];

for (const entry of register.entries) {
  const source = lineOf.get(entry.id);
  if (!source) continue;
  let entryIsStale = false;
  for (const [, file, line] of entry.citation.matchAll(CITATION)) {
    if (file !== source.file) continue;
    checked += 1;
    if (Number(line) !== source.line) {
      mismatches.push(`${entry.id}: citation says ${file}:${line}, extract says ${source.line}`);
      entryIsStale = true;
    }
  }
  if (entryIsStale) stale.push({ entry, source });
}

for (const m of mismatches) console.error(`  ${m}`);
console.log(
  `citation lines — ${checked} checked against spec/requirements.json, ${mismatches.length} mismatch(es)`,
);

// THE ANTI-VACUITY FLOOR. Checked BEFORE the mismatch count, because zero mismatches out
// of zero checks is the failure and zero mismatches out of many is the success, and the
// two print the same sentence. Checked before the WRITE for the same reason: a run that
// examined nothing has no business serialising the file it examined nothing in.
if (checked === 0) {
  console.error(
    'check-citation-lines FAILED — 0 citations were checked, so this run is not evidence ' +
      'of anything. Either no coverage entry in spec/coverage.json carries a ' +
      'line-numbered `spec/protocol/<file>.md:<line>` citation, or spec/requirements.json ' +
      'changed shape and every identifier lookup missed. Both are conditions this script ' +
      'exists to report; neither is a clean run.' +
      (fixing ? ' Nothing was written.' : ''),
  );
  process.exit(1);
}

if (fixing && stale.length > 0) {
  let rewritten = 0;
  for (const { entry, source } of stale) {
    entry.citation = entry.citation.replace(CITATION, (whole, file) => {
      // The same guard the check uses, deliberately the same condition rather than a
      // parallel one: a citation into another document is a different kind of claim and
      // the repair has no standing to move it.
      if (file !== source.file) return whole;
      const repaired = `${file}:${source.line}`;
      if (repaired !== whole) rewritten += 1;
      return repaired;
    });
  }

  // `JSON.stringify(…, null, 2)` plus a trailing newline reproduces the committed file
  // byte for byte, so the diff a reviewer reads is the digits and nothing else. Verified
  // against the real register before this mode was written.
  writeFileSync(REGISTER_PATH, `${JSON.stringify(register, null, 2)}\n`, 'utf8');

  console.log(
    `check-citation-lines --fix — rewrote ${rewritten} citation line${rewritten === 1 ? '' : 's'} ` +
      `in ${REGISTER_PATH}. Exiting 1 ON PURPOSE: a run that repaired something is not a run ` +
      'that verified anything. Re-run `node scripts/check-citation-lines.mjs` without the ' +
      'flag, and read the diff before committing it — a tail that moved because the ' +
      'requirement moved is a repair, and a tail that moved because the requirement was ' +
      'renumbered under you is a different question this script cannot answer.',
  );
  process.exit(1);
}

process.exit(mismatches.length === 0 ? 0 : 1);
