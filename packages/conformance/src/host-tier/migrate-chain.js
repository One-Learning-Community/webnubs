// Chain and window semantics: which records a run applied, in what order, and what it
// reported about a chain it could not walk.

import { cantTell, pass } from '../assertions/support.js';
import { sameValue as same } from './compare.js';
import { failing, failingBecause, quote } from './migrate-verdicts.js';
import { caseNamed, pairOf, sameConfig, versionPair } from './migrate-scope.js';

/**
 * Graders for the identifiers that read what a run did with a chain.
 *
 * @param {ReturnType<import('./migrate-scope.js').createScope>} scope
 */
export const chainGraders = (scope) => {
  const { answeredCases, appliedIn, configOf, entriesOf, rawWarnings, responseOf } = scope;

  /** The applied steps as values. `pairOf` clips, so it may not be a comparison operand. */
  const appliedPairs = (list) =>
    list.filter((member) => member.kind === 'applied').map((member) => versionPair(member));

  /**
   * The same steps, order-insensitive.
   *
   * WHICH RECORDS RAN IS THE OBSERVABLE; THE ORDER THEY ARE LISTED IN IS NOT. Nothing in
   * `13-migrations.md` constrains the order of the `warnings` array — §17 is MIGRATE-046 and is
   * silent on it, and §6's ordering prose at 338-340 is marked non-normative rationale. A runner
   * that surfaces its latest step first has made a presentation choice, and comparing rendered
   * joins lets that choice decide the verdict. MIGRATE-025 rejects the same reading two graders
   * down; this is that rule applied where the requirement is about WHICH records ran.
   *
   * Application ORDER is still graded, by MIGRATE-016 — from the config, which is the only place
   * it is observable. Two records applied in the wrong order produce a different document, and
   * that document is what comes back.
   */
  const asMultiset = (pairs) => pairs.map((pair) => JSON.stringify(pair)).sort();

  /** The applied steps rendered for a person to read. Display only. */
  const shownPairs = (list) =>
    list
      .filter((member) => member.kind === 'applied')
      .map((member) => pairOf(member))
      .join(', ');

  /**
   * A chain-resolution finding is one entry of a named kind, with the config untouched.
   * MIGRATE-029, -030 and -031 differ only in the kind and the expected pair, so the three
   * verdicts are one function rather than three near-copies that would drift.
   */
  const findingVerdict = (id, name) => {
    const testCase = caseNamed(name);
    const expected = testCase.expect.warnings[0];
    const entries = entriesOf(name);
    if (entries.length !== 1 || entries[0].kind !== expected.kind) {
      return failing(
        id,
        `case "${name}" expected exactly one entry of kind "${expected.kind}" and the ` +
          `config back untouched. The runner reported: ${quote(rawWarnings(name))}`,
      );
    }
    if (!same(versionPair(entries[0]), versionPair(expected))) {
      return failing(
        id,
        `case "${name}" reported a "${expected.kind}" entry naming ${pairOf(entries[0])}, ` +
          `but the condition is at ${pairOf(expected)}. A notice naming the wrong step ` +
          `sends the author to the wrong record: ${quote(entries[0])}`,
      );
    }
    if (!sameConfig(configOf(name), testCase.expect.config)) {
      return failing(
        id,
        `case "${name}" reported the "${expected.kind}" correctly but did not return the ` +
          `config untouched. Sent: ${quote(testCase.request.config)}. ` +
          `Received: ${quote(configOf(name))}`,
      );
    }
    return pass(
      id,
      `The runner reported a single "${expected.kind}" entry at ${pairOf(expected)} and ` +
        'returned the config exactly as it arrived, applying nothing.',
    );
  };

  return {
    'MIGRATE-015': () => {
      // THE WINDOW BINDS EVERY INVOCATION, NOT THE ONE CASE NAMED FOR IT. Four cases supply
      // records outside their window and the corpus's expectation names the applied steps for
      // every case, so the comparison is available everywhere — and a subject answering
      // `identity`, whose window selects nothing, with two `applied` entries is caught here
      // rather than told it applied exactly what the window selects.
      const outside = answeredCases().filter(
        (entry) =>
          !same(
            asMultiset(appliedPairs(entriesOf(entry.name))),
            asMultiset(appliedPairs(entry.expect.warnings ?? [])),
          ),
      );
      // APPLIED OR ONLY REPORTED. The comparison above reads the runner's account of its steps.
      // A runner that misreports them (a step under an invented kind, versions as strings, an
      // applied entry on an identity run) and returns the document the window's records produce
      // did not apply anything outside its window, and opening with "applied a set of records"
      // told it otherwise. Only a case whose document also differs is charged as applied.
      const ranOutside = outside.filter(
        (entry) => !sameConfig(configOf(entry.name), entry.expect.config),
      );
      if (ranOutside.length === 0 && outside.length > 0) {
        const first = outside[0];
        return failingBecause(
          'MIGRATE-015',
          "The runner's report names applied steps other than the ones the window selects, " +
            'though the document it returned is the one those steps produce. The report is how ' +
            'a caller tells an author what changed, and this one names a change that did not ' +
            'happen or leaves out one that did.',
          `${outside.length} case(s). First: case "${first.name}" should have reported ` +
            `[${shownPairs(first.expect.warnings ?? []) || 'nothing'}]; it reported ` +
            `[${shownPairs(entriesOf(first.name)) || 'nothing'}], and returned ` +
            `${quote(configOf(first.name))}, which is the expected document.`,
        );
      }
      if (outside.length > 0) {
        const first = ranOutside[0];
        return failing(
          'MIGRATE-015',
          `${ranOutside.length} case(s) applied a set of records their window does not select. ` +
            `First: case "${first.name}" should have applied ` +
            `[${shownPairs(first.expect.warnings ?? []) || 'nothing'}]; it applied ` +
            `[${shownPairs(entriesOf(first.name)) || 'nothing'}]. A record applied outside the ` +
            `window rewrites content the author never asked to migrate.`,
        );
      }
      // THE REPORT IS HALF THE OBSERVATION; THE DOCUMENT IS THE OTHER HALF. Reading the
      // `applied` entries alone grades a runner on its own account of what it did. The corpus
      // publishes an `expect.config` for every case, so the document it produced is available
      // for every case too — and five of the fourteen (`window`, `ascending-order`,
      // `out-of-order`, `applied-entry`, `non-integer-declared`) had no config comparison
      // anywhere in this module. A runner returning `{a:"ZAP", shuffle:"ZAP"}` for `window`
      // while correctly reporting the 2→3 step scored fifteen passes.
      //
      // IT RANGES OVER EVERY ANSWERED CASE, INCLUDING THE ONES THAT APPLY NOTHING. Where the
      // window selects no record the document the window's records produce IS the document
      // that arrived, so a changed config is a record applied outside the window — which is
      // this identifier and not a borrowed one. MIGRATE-028, -029, -030 and -031 compare the
      // same configs from their own premises and will say so in their own terms; two true
      // sentences about one defect is the cost of each identifier reading what binds it.
      //
      // EXCEPT THE CASES THE CORPUS NAMES AS MIGRATE-016'S EVIDENCE, and that exception is the
      // difference between a second true sentence and a wrong one. For those two, the SAME
      // records applied in two orders produce two documents, so a document that is not the
      // expected one is not evidence that a record outside the window ran — it is evidence
      // about the order, which is MIGRATE-016's question. Measured: the `supplied-order`
      // wrong-host applies exactly the records the window selects, in the order supplied, and
      // reading its config here charged it to the window. The exclusion costs no coverage:
      // `ascending-order` sends a request byte-identical to `chain-not-written-back`, which is
      // graded here, so a runner returning a wrong document for that chain is still caught.
      const wrongDocument = answeredCases()
        .filter((entry) => ![].concat(entry.evidenceFor).includes('MIGRATE-016'))
        .filter((entry) => !sameConfig(configOf(entry.name), entry.expect.config));
      if (wrongDocument.length > 0) {
        const first = wrongDocument[0];
        return failingBecause(
          'MIGRATE-015',
          'The runner reported the right steps and returned a document those steps do not ' +
            "produce. The entries are the runner's own account of what it did; the config is " +
            'what it actually did, and the config is what becomes the content.',
          `${wrongDocument.length} case(s). First: case "${first.name}" applied ` +
            `[${shownPairs(entriesOf(first.name)) || 'nothing'}] and should have returned ` +
            `${quote(first.expect.config)}; it returned ${quote(configOf(first.name))}.`,
        );
      }
      const applied = appliedIn('window');
      if (applied.length !== 1) {
        return failing(
          'MIGRATE-015',
          'case "window" supplies records for revisions 2, 3 and 4 with a window of 2→3, ' +
            `so exactly one record applies. The runner applied ${applied.length}: ` +
            `${quote(rawWarnings('window'))}`,
        );
      }
      if (pairOf(applied[0]) !== '2→3') {
        return failing(
          'MIGRATE-015',
          `case "window" applied one record, but the step it reports is ${pairOf(applied[0])} ` +
            `rather than 2→3: ${quote(applied[0])}`,
        );
      }
      return pass(
        'MIGRATE-015',
        `Handed records for revisions 2, 3 and 4 with a window of 2→3, the runner applied ` +
          `exactly the one record the window selects, and neither the one below the ` +
          `declared revision nor the one above the target. Every other case that answered ` +
          `applied exactly the steps its own window selects too.`,
      );
    },

    'MIGRATE-016': () => {
      // Two cases, one verdict — install.js:100-114's collapse. The detail names which of the
      // pair tripped it, because "the orders disagree" is not actionable on its own.
      const sequence = (name) => shownPairs(entriesOf(name));
      const ascending = sequence('ascending-order');
      const reversed = sequence('out-of-order');
      const wantEntries = caseNamed('out-of-order').expect.warnings;
      const want = shownPairs(wantEntries);
      const wantSet = asMultiset(appliedPairs(wantEntries));
      const ascendingSet = asMultiset(appliedPairs(entriesOf('ascending-order')));
      const reversedSet = asMultiset(appliedPairs(entriesOf('out-of-order')));

      const wrong = [];
      if (!same(ascendingSet, wantSet)) wrong.push(`"ascending-order" applied [${ascending}]`);
      if (!same(reversedSet, wantSet)) wrong.push(`"out-of-order" applied [${reversed}]`);
      if (wrong.length > 0) {
        return failing(
          'MIGRATE-016',
          `the same chain, supplied twice in two orders, must both apply [${want}]. ` +
            `${wrong.join('; ')}.` +
            (same(ascendingSet, reversedSet)
              ? ' Both supplies agreed with each other and disagreed with the chain, so ' +
                'this is a window or ordering fault rather than a sensitivity to supply order.'
              : ' The two supplies disagreed with EACH OTHER, which is the sensitivity ' +
                'MIGRATE-016 exists to forbid.'),
        );
      }
      // APPLICATION ORDER IS READ FROM THE DOCUMENT, NOT FROM THE ARRAY. Both supplies applied
      // the same two records; whether they applied them in ascending order is visible only in
      // what came back, because two records applied in two orders produce two documents.
      //
      // THE COMPARISON IS THE TWO SUPPLIES AGAINST EACH OTHER, NOT EACH AGAINST THE
      // EXPECTATION, and the difference decides which identifier owns which defect. Two
      // supplies that agree with each other and disagree with the expectation did the same
      // thing twice — a window or chain fault, which MIGRATE-015 grades against the corpus's
      // published config. Two supplies that disagree WITH EACH OTHER made the document depend
      // on which module arrived, and that is this identifier and no other.
      const left = configOf('ascending-order');
      const right = configOf('out-of-order');
      if (!sameConfig(left, right)) {
        return failingBecause(
          'MIGRATE-016',
          'The same chain, supplied in two orders, came back as two different documents. A ' +
            'document must not depend on the order a widget author happens to list their ' +
            'records in; whatever made these two differ, it varied with that order.',
          `the same chain, supplied twice in two orders, must produce the same document both ` +
            `times. Both supplies applied [${want}], the right two records, and then returned ` +
            `different documents: "ascending-order" returned ${quote(left)} and ` +
            `"out-of-order" returned ${quote(right)}.`,
        );
      }
      return pass(
        'MIGRATE-016',
        `The same two records, supplied ascending and descending, both applied [${want}] and ` +
          'both returned the same document. The order an author happens to list their records ' +
          'in did not change what the document became, and neither did the order the runner ' +
          'chose to report them in. Whether that shared document is the RIGHT one is ' +
          "MIGRATE-015's question, against the config the corpus publishes.",
      );
    },

    'MIGRATE-025': () => {
      // AFTER IS A REVISION RELATION, NOT AN ARRAY POSITION. Nothing in 13-migrations.md
      // constrains the order of the `warnings` array, so `findIndex`/`slice` over it reads a
      // serialisation choice the specification leaves free — and reads it wrong in both
      // directions at once: a runner listing its `failed` entry first fails for nothing, and a
      // runner that genuinely applied the post-failure record passes by listing it early. The
      // versions are what the specification constrains: any applied step whose window starts
      // at or above the failed step's own start ran at or past the point the chain should have
      // stopped.
      const entries = entriesOf('stop-at-failure');
      const failedEntry = entries.find((entry) => entry.kind === 'failed');
      if (!failedEntry) {
        // NOT A FAIL, BECAUSE NOTHING WAS OBSERVED. This identifier asks whether the runner
        // applied a record AFTER the one that raised, and "after" is a relation to the failed
        // step's own revision — with no failed entry reported there is no revision to be after,
        // so the question has no answer here rather than a negative one. The missing entry is a
        // real defect and MIGRATE-022's swallow branch is the one that owns it; charging it to
        // this identifier as well sends an operator looking for a skipped step when what
        // happened is a swallowed raise.
        return cantTell(
          'MIGRATE-025',
          'case "stop-at-failure" contains a record whose transform raises, and the runner ' +
            `reported no failed entry, so whether it stopped cannot be read from what it ` +
            `returned: ${quote(rawWarnings('stop-at-failure'))}. MIGRATE-022 grades the ` +
            `missing entry itself; this is not a statement about whether the chain stopped.`,
        );
      }
      const after = entries.filter(
        (entry) =>
          entry.kind === 'applied' &&
          Number.isInteger(entry.fromVersion) &&
          Number.isInteger(failedEntry.fromVersion) &&
          entry.fromVersion >= failedEntry.fromVersion,
      );
      if (after.length > 0) {
        return failing(
          'MIGRATE-025',
          `case "stop-at-failure" supplies an applicable record AFTER the one that raises, ` +
            `and the runner applied ${after.length} of them: ${quote(after)}. A config with ` +
            `step 2 and step 4 applied but not step 3 is at no revision at all.`,
        );
      }
      return pass(
        'MIGRATE-025',
        `A record after the failing one was supplied and applicable, and the runner did ` +
          `not apply it — read from the reported revisions rather than from the order the ` +
          `entries were listed in, which the specification does not constrain. The chain ` +
          `stopped where it broke.`,
      );
    },

    'MIGRATE-028': () => {
      const testCase = caseNamed('identity');
      const raw = rawWarnings('identity');
      if (!Array.isArray(raw)) {
        return failing(
          'MIGRATE-028',
          'the runner answered without a warnings array. MIGRATE-028 requires an EMPTY ' +
            'array rather than an absent one: a caller that has to treat "no warnings" and ' +
            '"no array" as the same thing is a caller writing the runner’s contract for ' +
            `it. Received: ${quote(responseOf('identity'))}`,
        );
      }
      if (raw.length > 0) {
        return failing(
          'MIGRATE-028',
          'the declared revision equalled the target, so the window selected nothing and ' +
            `there was nothing to report — but the runner reported ${raw.length} ` +
            `warning(s) anyway: ${quote(raw)}`,
        );
      }
      if (!sameConfig(configOf('identity'), testCase.expect.config)) {
        return failing(
          'MIGRATE-028',
          'the runner returned an empty warnings array but did not return the config ' +
            `unchanged. Sent: ${quote(testCase.request.config)}. ` +
            `Received: ${quote(configOf('identity'))}`,
        );
      }
      return pass(
        'MIGRATE-028',
        'The declared revision equalled the target: the runner returned the config ' +
          'unchanged and reported no warnings, with records for two later revisions ' +
          'available that it correctly did not apply.',
      );
    },

    'MIGRATE-029': () => findingVerdict('MIGRATE-029', 'gap'),
    'MIGRATE-030': () => findingVerdict('MIGRATE-030', 'duplicate-version'),
    'MIGRATE-031': () => findingVerdict('MIGRATE-031', 'ahead-of-schema'),
  };
};
