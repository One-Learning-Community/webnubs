// Per-requirement results, twice: once for a machine and once for a person.
//
// The requirement identifier earns its design here. A conformance run that printed
// "expected 0 to equal 1" tells a developer that something is wrong and nothing
// about where; a run that prints "MODULE-010" tells them which paragraph of the
// specification to open. That is the whole reason every assertion carries the
// identifier from the moment it is written, and it is why a failure line leads with
// it rather than mentioning it at the end.
//
// The machine-readable form is a flat array of the same three-field objects the
// assertions return. Not a bespoke report format: the registry that will display a
// conformance claim reads this, and a shape that matches what the assertions
// produce is a shape with nothing in it to get out of sync.
//
// The standards-native accessibility result vocabulary — EARL, emitted by the axe
// reporter — belongs to the phase that adds the accessibility tier. Nothing here
// anticipates it except the one thing that would be expensive to add later: the
// third outcome value.

import { writeFileSync } from 'node:fs';

/** Worst-first. Used to merge one requirement's result across browser engines. */
const SEVERITY = { fail: 2, cantTell: 1, pass: 0 };

/** How each outcome is spelled in the human summary. */
const LABEL = { pass: 'pass', fail: 'FAIL', cantTell: 'cannot tell' };

/**
 * The section a requirement belongs to — the part of the identifier before the
 * number. Grouping by it is what makes a run against a widget that fails everything
 * in one area read as one problem rather than as twelve unrelated ones.
 *
 * @param {string} requirementId
 * @returns {string}
 */
export function sectionOf(requirementId) {
  const hyphen = requirementId.lastIndexOf('-');
  return hyphen === -1 ? requirementId : requirementId.slice(0, hyphen);
}

/**
 * Render a detail for a terminal line. Objects become compact JSON rather than
 * `[object Object]`, which is the single most common way a useful detail becomes
 * useless at the last step.
 *
 * @param {string|object|undefined} detail
 * @returns {string}
 */
function renderDetail(detail) {
  if (detail === undefined || detail === null) return '';
  return typeof detail === 'string' ? detail : JSON.stringify(detail);
}

/**
 * Collapse per-engine runs into one result per requirement.
 *
 * A conformance claim is about a widget, not about a browser. A widget that passes
 * on two engines and fails on the third has failed — the project's browser-support
 * claim is all three, and reporting the majority verdict would quietly narrow it.
 * So the merged outcome is the worst one seen, and when the engines disagree the
 * detail becomes a map from engine to what that engine saw, because "it fails
 * somewhere" is not an actionable sentence.
 *
 * WHY A COLLISION THROWS HERE RATHER THAN OVERWRITING, WHICH IS WHAT IT DID UNTIL
 * THE PHASE-01 VERIFICATION OF 2026-08-13 (review finding CR-01): a step whose job
 * is to combine results must not be able to lose one. Two assertions claimed the
 * requirement identifier `FOCUS-002`, both ran in one `runProtocolSuite` array, and
 * the per-engine map below wrote the second over the first. The failure was
 * completely silent — no error, no warning, no line in the summary — and it
 * produced a `pass` for a widget the suite had already failed, with exit code 0.
 * There is no outcome worse for a conformance tool than a clean bill of health it
 * had the evidence to refuse.
 *
 * The throw is intended to be structurally unreachable. Exclusive identifier
 * ownership is checked from source by the identifier-map test in
 * `tests/protocol.spec.js`, which fails the build before a collision can ever reach
 * this function. A reader who sees this throw fire should therefore look for a new
 * assertion that claimed an existing identifier — not soften this check.
 *
 * @param {Array<{engine: string, results: object[]}>} runs
 * @returns {object[]} One result per requirement, in first-seen order.
 * @throws {Error} When one engine produces two results for one requirement
 *   identifier. The message names the identifier, the engine, and both outcomes,
 *   because those are the facts an overwrite would have destroyed.
 */
export function mergeAcrossEngines(runs) {
  /** @type {Map<string, {requirementId: string, byEngine: Map<string, object>}>} */
  const byRequirement = new Map();

  for (const { engine, results } of runs) {
    for (const outcome of results) {
      if (!byRequirement.has(outcome.requirementId)) {
        byRequirement.set(outcome.requirementId, {
          requirementId: outcome.requirementId,
          byEngine: new Map(),
        });
      }
      const { byEngine } = byRequirement.get(outcome.requirementId);
      const already = byEngine.get(engine);
      if (already !== undefined) {
        throw new Error(
          `${outcome.requirementId} was reported twice by ${engine} in one run: first ` +
            `"${already.outcome}", then "${outcome.outcome}". This is a defect in the ` +
            'conformance suite, not in the widget under test — two assertions claimed the ' +
            'same requirement identifier, so merging them by identifier would silently ' +
            'discard one of the two findings. Exclusive ownership is checked from source by ' +
            'the identifier-map test in tests/protocol.spec.js; run it to find both ' +
            'claimants.',
        );
      }
      byEngine.set(engine, outcome);
    }
  }

  return [...byRequirement.values()].map(({ requirementId, byEngine }) => {
    const seen = [...byEngine.values()];
    const worst = seen.reduce((a, b) => (SEVERITY[b.outcome] > SEVERITY[a.outcome] ? b : a));
    const uniform = seen.every((entry) => entry.outcome === worst.outcome);

    // Every engine agreed: one detail, rather than the same sentence three times.
    if (uniform) return { requirementId, outcome: worst.outcome, detail: worst.detail };

    // They disagreed, which is itself the finding — a widget that works on two of
    // the three supported engines has not narrowed the support claim quietly.
    return {
      requirementId,
      outcome: worst.outcome,
      detail: Object.fromEntries(
        [...byEngine].map(([engine, entry]) => [
          engine,
          `${entry.outcome}${entry.detail === undefined ? '' : `: ${renderDetail(entry.detail)}`}`,
        ]),
      ),
    };
  });
}

/**
 * The merge rule for two runs of the whole suite, as a value rather than as control
 * flow.
 *
 * THIS IS `spec/protocol/10-host-channel.md` §5 TRANSCRIBED, AND THE DOCUMENT IS THE
 * AUTHORITY. If the two ever disagree, the document is right and this is a defect.
 * The table is published normatively for one reason: "the two verdicts must agree" is
 * ambiguous the moment one run reports `cantTell`, which a run under an uncooperative
 * host legitimately will, and an ambiguity resolved privately inside a reporter is a
 * verdict a third party running this suite on their own widget cannot predict.
 *
 * A VALUE AND NOT A CHAIN OF CONDITIONALS, so the rule can be read, printed, and
 * tested row by row against the text it came from. A reader holding the specification
 * open beside this array should be able to line the two up; nothing about a nested
 * ternary can be lined up with anything.
 *
 * NINE ORDERED ROWS FOR THE DOCUMENT'S FIVE. The document's `fail | anything` row
 * covers three combinations, and the document writes the `pass`/`cantTell` pair one
 * way round only. Both expansions are written out rather than left to a reader,
 * because a table with a hole in it has its missing row decided by whatever the
 * lookup does with `undefined` — silently, and in the wrong place.
 *
 * @type {ReadonlyArray<{pair: readonly [string, string], merged: string, why: string}>}
 */
export const RUN_MERGE_RULE = Object.freeze(
  [
    {
      pair: ['pass', 'pass'],
      merged: 'pass',
      why: 'The requirement holds under both.',
    },
    {
      pair: ['pass', 'fail'],
      merged: 'fail',
      why: 'The finding this exists to produce: satisfaction depended on the host resolving.',
    },
    {
      pair: ['pass', 'cantTell'],
      merged: 'cantTell',
      why:
        'Not a divergence but an unmade observation. Reporting a pass would exonerate the ' +
        'widget precisely to the extent the second run prevented looking (CONFORM-007).',
    },
    {
      pair: ['fail', 'pass'],
      merged: 'fail',
      why: 'A violation observed is a violation regardless of what happened afterwards (CONFORM-008).',
    },
    {
      pair: ['fail', 'fail'],
      merged: 'fail',
      why: 'Both runs saw the violation. It belongs to the assertion that owns the requirement.',
    },
    {
      pair: ['fail', 'cantTell'],
      merged: 'fail',
      why:
        'CONFORM-008 again. A run that could not look afterwards does not unsee what the ' +
        'first run saw.',
    },
    {
      pair: ['cantTell', 'pass'],
      merged: 'cantTell',
      why: 'The pass-beside-an-unmade-observation row, the other way round. The rule is symmetric.',
    },
    {
      pair: ['cantTell', 'fail'],
      merged: 'fail',
      why: 'CONFORM-008, the other way round. An observed violation wins from either side.',
    },
    {
      pair: ['cantTell', 'cantTell'],
      merged: 'cantTell',
      why: 'Nothing was observed either time.',
    },
  ].map((row) => Object.freeze({ ...row, pair: Object.freeze(row.pair) })),
);

/** The table above, indexed for lookup. Built from it, so the two cannot disagree. */
const RUN_MERGE_LOOKUP = new Map(
  RUN_MERGE_RULE.map((row) => [`${row.pair[0]}+${row.pair[1]}`, row]),
);

/**
 * Apply one row of the table to two outcomes.
 *
 * @param {string} reference
 * @param {string} other
 * @returns {string}
 * @throws {Error} When the pair is outside the closed three-value set. Unreachable
 *   from the assertions, which return only members of it; reachable from a caller
 *   that hand-built a result, and silence there would put a key into the reporter's
 *   fixed-shape counter that it does not have.
 */
function mergeTwoOutcomes(reference, other) {
  const row = RUN_MERGE_LOOKUP.get(`${reference}+${other}`);
  if (row === undefined) {
    throw new Error(
      `the cross-run merge was handed the outcome pair "${reference}" and "${other}", which is ` +
        'not a row of the published table in spec/protocol/10-host-channel.md §5. The outcome ' +
        'vocabulary is closed at pass, fail and cantTell (CONFORM-007); a fourth value would ' +
        'reach the summary counter as a key it does not have and produce a total nobody can ' +
        'reconcile.',
    );
  }
  return row.merged;
}

/**
 * Collapse several whole runs of the suite into one result per requirement.
 *
 * ONE LEVEL ABOVE `mergeAcrossEngines`, AND IT MUST NOT REPLACE IT OR BE GENERALISED
 * INTO IT. The two answer different questions and would answer them differently for
 * the same inputs if either were widened to cover the other's case.
 *
 *   - ENGINES merge worst-first because the project's browser-support claim is all
 *     three, so a widget that fails on one of them has failed and reporting the
 *     majority would quietly narrow the claim.
 *   - RUNS merge by the published table because an uncooperative host LEGITIMATELY
 *     prevents some observations from being made at all, and the difference between
 *     "the second run disagreed" and "the second run could not look" is the whole
 *     reason CHANNEL-022 is normative text rather than three lines in a reporter.
 *
 * The two folds happen to agree on every pair today. That is a coincidence of the
 * current severity ordering and not a reason to have one function: the moment either
 * question's answer changes, a shared implementation changes both, and one of the two
 * changes would be silent and wrong.
 *
 * WHY A COLLISION THROWS HERE, CARRIED FORWARD FROM THE PER-ENGINE MERGE RATHER THAN
 * INHERITED WITHOUT THOUGHT. A step whose job is to combine results must not be able
 * to lose one. One level down, two assertions claimed `FOCUS-002`, the map wrote the
 * second over the first, and the run produced a `pass` with exit code 0 for a widget
 * the suite had already failed — no error, no warning, no line in the summary (review
 * finding CR-01, phase-01 verification of 2026-08-13). A cross-run merge is exactly
 * the same hazard one level up: the inputs are larger, the loss is the same, and the
 * silence is the same. The next reader is entitled to know this was considered here
 * and not merely copied.
 *
 * @param {Array<{label: string, results: object[]}>} runs One entry per whole run of
 *   the suite, each with the label a report prints for it.
 * @returns {object[]} One result per requirement, in first-seen order. A single run
 *   is returned unchanged, because the command line calls this on one run whenever
 *   neither comparison was requested.
 * @throws {Error} When one run produces two results for one requirement identifier.
 *   The message names the identifier, the run label, and both outcomes, because those
 *   are the facts an overwrite would have destroyed.
 */
export function mergeAcrossRuns(runs) {
  /** @type {Map<string, Map<string, object>>} requirement → run label → result */
  const byRequirement = new Map();
  const labels = [];

  for (const { label, results } of runs) {
    if (!labels.includes(label)) labels.push(label);
    for (const outcome of results) {
      if (!byRequirement.has(outcome.requirementId)) {
        byRequirement.set(outcome.requirementId, new Map());
      }
      const byRun = byRequirement.get(outcome.requirementId);
      const already = byRun.get(label);
      if (already !== undefined) {
        throw new Error(
          `${outcome.requirementId} was reported twice by the run labelled "${label}": first ` +
            `"${already.outcome}", then "${outcome.outcome}". This is a defect in the ` +
            'conformance suite, not in the widget under test — a merge step whose job is to ' +
            'combine results must not be able to lose one, and folding these two by identifier ' +
            'would silently discard a finding. Exclusive identifier ownership is checked from ' +
            'source by the identifier-map test in tests/protocol.spec.js; run it to find both ' +
            'claimants.',
        );
      }
      byRun.set(label, outcome);
    }
  }

  // THE SINGLE-RUN CASE RETURNS UNCHANGED, AND IT RETURNS *HERE* RATHER THAN AT THE
  // TOP OF THE FUNCTION. Written as an early return it skipped the loop above, so a
  // duplicate result inside one run — the FOCUS-002 collision itself — was silently
  // absorbed on exactly the path the command line takes for every ordinary run. The
  // check that exists to make a lost finding loud must not be reachable only when a
  // comparison was requested.
  if (labels.length <= 1) return [...(runs[0]?.results ?? [])];

  return [...byRequirement].map(([requirementId, byRun]) => {
    const reported = labels.filter((label) => byRun.has(label));

    const outcome = reported
      .map((label) => byRun.get(label).outcome)
      .reduce((carried, next) => mergeTwoOutcomes(carried, next));

    const lines = labels.map((label) => {
      const seen = byRun.get(label);
      return [
        label,
        seen === undefined
          ? // NAMED RATHER THAN OMITTED. A requirement one run graded and the other
            // never reached is not a requirement the second run passed, and a merged
            // entry that simply dropped the absent run would make the two look alike.
            'did not report this requirement at all, so nothing from this run entered ' +
            'the merge for it'
          : `${seen.outcome}${seen.detail === undefined ? '' : `: ${renderDetail(seen.detail)}`}`,
      ];
    });

    // EVERY RUN SAW THE SAME THING: ONE DETAIL, rather than the same paragraph two or
    // three times. This is the per-engine merge's own rule and it is not cosmetic. The
    // completion pass gives every unevaluated identifier a long, identical sentence, so
    // without this a three-run report repeats a 500-character explanation three times
    // for each of nine requirements — and the one entry that actually differs between
    // the runs, which is the entire product of a double run, is buried in it. A finding
    // nobody can find in the output has not been reported.
    const uniform = reported.length === labels.length && new Set(lines.map(([, text]) => text)).size === 1;
    if (uniform) {
      return { requirementId, outcome, detail: byRun.get(reported[0]).detail };
    }

    // THE DETAIL IS KEYED BY RUN AND NEVER FLATTENED INTO A SENTENCE. Which run saw
    // what is the actionable half of a cross-run finding: "it passes cooperatively and
    // fails under a host that is slow" is a bug report, and "the runs disagreed" is
    // not. A string would make a consumer parse prose to recover a field.
    return { requirementId, outcome, detail: Object.fromEntries(lines) };
  });
}

/**
 * Count outcomes and group by section.
 *
 * @param {object[]} results
 * @returns {{total: number, counts: Record<string, number>, sections: Array<{section: string, results: object[]}>}}
 */
export function summarise(results) {
  const counts = { pass: 0, fail: 0, cantTell: 0 };
  /** @type {Map<string, object[]>} */
  const sections = new Map();

  for (const entry of results) {
    counts[entry.outcome] += 1;
    const section = sectionOf(entry.requirementId);
    if (!sections.has(section)) sections.set(section, []);
    sections.get(section).push(entry);
  }

  return {
    total: results.length,
    counts,
    sections: [...sections].map(([section, entries]) => ({ section, results: entries })),
  };
}

/**
 * The human-readable summary.
 *
 * A failure line's FIRST TOKEN IS THE REQUIREMENT IDENTIFIER, unindented, so it can
 * be grepped and so the eye lands on it. Everything else on the line is subordinate
 * to that.
 *
 * @param {object[]} results
 * @param {object} [options]
 * @param {string} [options.title]
 * @param {string[]} [options.engines]
 * @returns {string}
 */
export function formatSummary(
  results,
  { title = 'WebNubs conformance — protocol tier', engines = [] } = {},
) {
  const { total, counts, sections } = summarise(results);
  const lines = [title];

  if (engines.length > 0) lines.push(`engines: ${engines.join(', ')}`);
  lines.push('');

  for (const { section, results: entries } of sections) {
    const sectionCounts = entries.reduce((acc, entry) => {
      acc[entry.outcome] = (acc[entry.outcome] ?? 0) + 1;
      return acc;
    }, {});
    const parts = ['pass', 'fail', 'cantTell']
      .filter((outcome) => sectionCounts[outcome])
      .map((outcome) => `${sectionCounts[outcome]} ${LABEL[outcome]}`);
    lines.push(`${section.padEnd(12)} ${parts.join(', ')}`);
  }

  const failures = results.filter((entry) => entry.outcome === 'fail');
  if (failures.length > 0) {
    lines.push('', 'FAILURES', '');
    for (const entry of failures) {
      lines.push(`${entry.requirementId}  ${LABEL.fail}  ${renderDetail(entry.detail)}`.trimEnd());
    }
  }

  const unknown = results.filter((entry) => entry.outcome === 'cantTell');
  if (unknown.length > 0) {
    // Reported separately and never folded into the pass count. A check that could
    // not run is not a check that passed, and a report that blurred the two would
    // get greener the less it could see.
    lines.push('', 'NOT DETERMINED', '');
    for (const entry of unknown) {
      lines.push(
        `${entry.requirementId}  ${LABEL.cantTell}  ${renderDetail(entry.detail)}`.trimEnd(),
      );
    }
  }

  lines.push(
    '',
    `${total} requirement${total === 1 ? '' : 's'} checked: ` +
      `${counts.pass} pass, ${counts.fail} fail, ${counts.cantTell} not determined`,
  );

  return lines.join('\n');
}

/**
 * Write the machine-readable results.
 *
 * @param {object[]} results
 * @param {string} filePath
 * @returns {string} The path written.
 */
export function writeResults(results, filePath) {
  writeFileSync(filePath, `${JSON.stringify(results, null, 2)}\n`, 'utf8');
  return filePath;
}

/**
 * The process exit code a run of these results deserves.
 *
 * Only `fail` is non-zero. `cantTell` is loud in the summary and does not fail the
 * run: an assertion that could not observe something has not found a violation, and
 * treating it as one would make a widget's conformance depend on how much of it the
 * suite happened to be able to see.
 *
 * @param {object[]} results
 * @returns {0|1}
 */
export function exitCodeFor(results) {
  return results.some((entry) => entry.outcome === 'fail') ? 1 : 0;
}
