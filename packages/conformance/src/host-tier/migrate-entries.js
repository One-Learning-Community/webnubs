// What a warnings entry must carry: its kind, its version pair, the record's own declarations,
// and the value that caused the condition it reports.

import { pass } from '../assertions/support.js';
import { sameValue as same } from './compare.js';
import { failing, failingBecause, quote } from './migrate-verdicts.js';
import { WARNING_KINDS, caseNamed } from './migrate-scope.js';

/**
 * The verdict for a `warnings` VALUE that is not an array (round 7's R7-05). Since WR-05 the
 * container reaches the unreadable branches of MIGRATE-019 and -020, and their entry wording —
 * "not entries at all, so they carry no kind" — is false of a value that carries
 * `kind:"invented"` on its face. It is the container that cannot be read, and the consequence
 * is the same for both identifiers.
 */
const unreadableContainer = (id, member) =>
  failingBecause(
    id,
    'The runner answered with a "warnings" value that is not an array, so it is not a list ' +
      'of entries and a caller cannot read any notice out of it.',
    `case "${member.from}" answered with warnings ${quote(member.warning)}, of type ` +
      `${member.warning === null ? 'null' : typeof member.warning}; whatever it carries inside ` +
      `is not reachable as an entry.`,
  );

/**
 * Graders for the identifiers that read the shape and contents of the entries themselves.
 *
 * @param {ReturnType<import('./migrate-scope.js').createScope>} scope
 */
export const entryGraders = (scope) => {
  const {
    answeredCases,
    appliedIn,
    contributingCases,
    entriesOf,
    failedIn,
    gradableEntries,
    rawWarnings,
    unionRead,
    unreadableMembers,
  } = scope;

  return {
    'MIGRATE-019': () => {
      // A MEMBER THAT IS NOT AN ENTRY VIOLATES THIS IDENTIFIER RATHER THAN LEAVING IT
      // UNOBSERVED: a string, a number or a null carries no kind at all. `entriesOf` drops
      // those before a grader sees them, so the detection reads `unreadableMembers` first.
      let unreadable = unreadableMembers();
      if (unreadable.length > 0 && !unreadable[0].boxed) {
        return unreadableContainer('MIGRATE-019', unreadable[0]);
      }
      // From here on, only members of a list: the count below must not include a container.
      unreadable = unreadable.filter(({ boxed }) => boxed);
      if (unreadable.length > 0) {
        return failing(
          'MIGRATE-019',
          `${unreadable.length} warnings member(s) are not entries at all, so they carry no ` +
            `kind from {${WARNING_KINDS.join(', ')}}. First: case "${unreadable[0].from}" ` +
            `reported ${quote(unreadable[0].warning)}, of type ` +
            `${unreadable[0].warning === null ? 'null' : typeof unreadable[0].warning}.`,
        );
      }
      // DETECTION BEFORE READINESS. A detection that can see a value is never gated behind a
      // guard about a narrower set: `warnings: [42]` in one case is a fail naming that case,
      // and so is `{kind:"noted"}`.
      const wrong = gradableEntries().filter(
        ({ warning }) => !WARNING_KINDS.includes(String(warning.kind ?? '')),
      );
      if (wrong.length > 0) {
        return failing(
          'MIGRATE-019',
          `${wrong.length} entr${wrong.length === 1 ? 'y' : 'ies'} carried a kind outside ` +
            `{${WARNING_KINDS.join(', ')}}. First: case "${wrong[0].from}" reported ` +
            `${quote(wrong[0].warning)}`,
        );
      }
      const empty = unionRead('MIGRATE-019');
      if (empty !== null) return empty;
      const seen = [...new Set(gradableEntries().map(({ warning }) => warning.kind))].sort();
      return pass(
        'MIGRATE-019',
        `Every warnings entry from the cases that contributed one carried a kind from the ` +
          `closed set. Cases read: ${contributingCases()}. ` +
          `Kinds observed: ${seen.join(', ') || 'none'}.`,
      );
    },

    'MIGRATE-020': () => {
      // Same reading as MIGRATE-019's: a member that is not an object carries neither an
      // integer fromVersion nor an integer toVersion, which is what this identifier obliges.
      let unreadable = unreadableMembers();
      if (unreadable.length > 0 && !unreadable[0].boxed) {
        return unreadableContainer('MIGRATE-020', unreadable[0]);
      }
      // From here on, only members of a list: the count below must not include a container.
      unreadable = unreadable.filter(({ boxed }) => boxed);
      if (unreadable.length > 0) {
        return failing(
          'MIGRATE-020',
          `${unreadable.length} warnings member(s) are not entries at all, so they carry ` +
            `neither an integer fromVersion nor an integer toVersion. First: case ` +
            `"${unreadable[0].from}" reported ${quote(unreadable[0].warning)}, of type ` +
            `${unreadable[0].warning === null ? 'null' : typeof unreadable[0].warning}.`,
        );
      }
      const wrong = gradableEntries().filter(
        ({ warning }) =>
          !Number.isInteger(warning.fromVersion) || !Number.isInteger(warning.toVersion),
      );
      if (wrong.length > 0) {
        return failing(
          'MIGRATE-020',
          `${wrong.length} entr${wrong.length === 1 ? 'y' : 'ies'} did not carry an integer ` +
            `fromVersion and toVersion. First: case "${wrong[0].from}" reported ` +
            `${quote(wrong[0].warning)}. Note that a non-integer revision ARRIVING is not ` +
            `an excuse — case "non-integer-declared" sends the string "1", and the entry ` +
            `still owes an integer pair beside the unrepaired value (MIGRATE-027).`,
        );
      }
      const empty = unionRead('MIGRATE-020');
      if (empty !== null) return empty;
      // The string-revision clause is claimed only if that entry was actually seen — a pass
      // detail naming an entry the run never produced contradicts the derived "Cases read"
      // list two clauses later.
      const stringRevision = gradableEntries().some(
        ({ from, warning }) =>
          from === 'non-integer-declared' &&
          Number.isInteger(warning.fromVersion) &&
          Number.isInteger(warning.toVersion),
      );
      return pass(
        'MIGRATE-020',
        `Every warnings entry from the cases that contributed one carried an integer ` +
          `fromVersion and toVersion` +
          `${stringRevision ? ', including the entry reporting a declared revision that arrived as a string' : ''}. ` +
          `Cases read: ${contributingCases()}.`,
      );
    },

    'MIGRATE-021': () => {
      const shapeless = gradableEntries().filter(
        ({ warning }) =>
          warning.kind === 'applied' &&
          (typeof warning.changelog !== 'string' ||
            warning.changelog.length === 0 ||
            typeof warning.lossy !== 'boolean'),
      );
      if (shapeless.length > 0) {
        return failing(
          'MIGRATE-021',
          `${shapeless.length} applied entr${shapeless.length === 1 ? 'y' : 'ies'} did not ` +
            `carry both a non-empty changelog string and a boolean lossy. First: case ` +
            `"${shapeless[0].from}" reported ${quote(shapeless[0].warning)}`,
        );
      }
      // The discriminating half: case "applied-entry" declares itself lossy, so a runner that
      // RECOMPUTES the flag from whether anything visibly changed reports false here.
      const expected = caseNamed('applied-entry').expect.warnings[0];
      // WHY THE MISSING ENTRY IS A `fail` AND NOT A `cantTell`. MIGRATE-019, -020 and -026
      // answer an empty union with cantTell and this branch answers an empty observation with
      // a fail, so the difference is argued rather than left to look like an oversight. Those
      // three are universals — "no entry may X" — and a host reporting nothing has not been
      // observed against them. This case is not a universal: `applied-entry` hands the runner a
      // chain with exactly one applicable record, and no conformant behaviour returns nothing.
      // The absence is an observation, not a gap. It is MIGRATE-022's swallowing host in
      // another grader, which is why the argument is recorded at both sites.
      const observed = appliedIn('applied-entry')[0];
      if (!observed) {
        // NO ENTRY IS NOT AN ENTRY MISSING TWO MEMBERS. `WHEN_FAILED` opens "an applied entry
        // did not carry…", which is untrue of a runner that reported none (found building the
        // attribution table: invented-kind relabels its applied entry and was told this).
        return failingBecause(
          'MIGRATE-021',
          "The runner reported no applied entry for the one step this case applies, so the record's " +
            'changelog and lossy flag reach no caller.',
          `case "applied-entry" applies exactly one record and the runner reported no ` +
            `applied entry at all: ${quote(rawWarnings('applied-entry'))}. This is a fail ` +
            `rather than a cantTell because the case admits no conformant answer without an ` +
            `applied entry — unlike the union identifiers, whose emptiness is consistent ` +
            `with a runner that had nothing to report.`,
        );
      }
      if (observed.changelog !== expected.changelog || observed.lossy !== expected.lossy) {
        return failing(
          'MIGRATE-021',
          `case "applied-entry" applies a record declaring ` +
            `lossy: ${expected.lossy} and the changelog ${quote(expected.changelog)}. The ` +
            `runner reported ${quote({ changelog: observed.changelog, lossy: observed.lossy })}. ` +
            `lossy is the record author's declaration under MIGRATE-005, never an ` +
            `observation about this run.`,
        );
      }
      return pass(
        'MIGRATE-021',
        'Every applied entry carried the record’s changelog and its lossy flag, including ' +
          'a record that declares itself lossy — reported as declared rather than ' +
          'recomputed from what the transform happened to do.',
      );
    },

    'MIGRATE-022': () => {
      // BRANCH ONE — THE HOST THAT SWALLOWED. An answer carrying no `failed` entry for a case
      // whose chain raises says a step that did not run was fine.
      //
      // THE SET IS DERIVED FROM THE CORPUS, NOT LISTED. Four cases hand the runner a transform
      // that raises and publish a `failed` entry in their expectation — `raising-record`,
      // `failed-entry`, `stop-at-failure` and `no-leakage` — and a written list of two lets the
      // host this branch exists to catch swallow in either of the other two and collect a pass.
      // MIGRATE-024 derives its stopped set the same way, from the same property.
      const swallowed = answeredCases()
        .filter((entry) => (entry.expect.warnings ?? []).some((m) => m.kind === 'failed'))
        .filter((entry) => failedIn(entry.name).length === 0)
        .map((entry) => entry.name);
      if (swallowed.length > 0) {
        return failing(
          'MIGRATE-022',
          `case${swallowed.length > 1 ? 's' : ''} ${swallowed.map((n) => `"${n}"`).join(' and ')} ` +
            `hand the runner a record whose transform raises, and it reported no failed ` +
            `entry. What came back for "${swallowed[0]}": ` +
            `${quote(rawWarnings(swallowed[0]))}. A runner that swallows the raise tells ` +
            `the author their document migrated cleanly when a step did not run at all.`,
        );
      }
      // BRANCH TWO — THE HOST THAT REPORTED BADLY. The entry exists; it names nothing.
      //
      // BRANCH ONE IS CASE-SPECIFIC AND THIS ONE IS A UNIVERSAL — one identifier, two rules,
      // two scopes. "The two cases that hand the runner a raising transform must each produce a
      // failed entry" is a claim about those two inputs. "A failed entry carries the record's
      // changelog and a reason" is a claim about any failed entry, and four cases emit one:
      // `raising-record`, `failed-entry`, `stop-at-failure` and `no-leakage`.
      //
      // The SHAPE check is universal; the changelog IDENTITY check stays per case, because only
      // a case's own expectation says which record was supposed to fail. A failed entry from a
      // case whose expectation has none still owes a non-empty changelog and reason.
      const expectedFailedChangelog = (name) => {
        const want = (caseNamed(name)?.expect?.warnings ?? []).find(
          (member) => member.kind === 'failed',
        );
        return want ? want.changelog : null;
      };
      const badly = gradableEntries()
        .filter(({ warning }) => warning.kind === 'failed')
        .filter(({ from, warning }) => {
          if (typeof warning.reason !== 'string' || warning.reason.length === 0) return true;
          if (typeof warning.changelog !== 'string' || warning.changelog.length === 0) return true;
          const want = expectedFailedChangelog(from);
          return want !== null && warning.changelog !== want;
        });
      if (badly.length > 0) {
        const { from, warning } = badly[0];
        const want = expectedFailedChangelog(from);
        return failing(
          'MIGRATE-022',
          `case "${from}" reported a failed entry that does not name what failed or why. ` +
            (want === null
              ? `Expected a non-empty changelog and a non-empty reason string; received `
              : `Expected the record's changelog ${quote(want)} and a non-empty reason ` +
                `string; received `) +
            `${quote(warning)}. ${badly.length} failed entr` +
            `${badly.length === 1 ? 'y is' : 'ies are'} in this state.`,
        );
      }
      // A DISTINCT REASON IS NOT REQUIRED, AND REQUIRING IT FAILS A CAUTIOUS HOST.
      // MIGRATE-022 reads: "A `warnings` entry whose `kind` is `failed` MUST carry the failing
      // record's `changelog` and a `reason` string describing the failure." It obliges a
      // reason. It does not oblige two failures to produce two different reason strings, and
      // `cases.js`'s `why` for `failed-entry` — "a runner that hardcodes one reason string is
      // caught" — is a statement of intent, not a normative source.
      //
      // MIGRATE-026 pushes a host in exactly the direction such a check punishes: it forbids
      // carrying a stack trace, an exception object or a path, and the cheapest way to
      // guarantee that is not to propagate the raised object's message at all. Measured, a
      // host answering `reason: "A migration record raised an error."` everywhere was a
      // MIGRATE-022 fail and a MIGRATE-026 pass — one tier, two requirements, opposite
      // directions, and only one of them written down. Making it a fail needs a sentence in
      // `13-migrations.md` §8 that is not there, which is a spec minor rather than an
      // assertion change.
      //
      // So the pass sentence below claims what was measured and nothing more. It used to
      // describe "two different constructors with two different messages" while the only
      // thing checked about `reason` was that it was a non-empty string; the answer to that is
      // to narrow the sentence, not to widen the check past the requirement.
      const failedSeen = gradableEntries().filter(({ warning }) => warning.kind === 'failed');
      return pass(
        'MIGRATE-022',
        `Every case whose chain contains a raising transform produced a failed entry, and ` +
          `every failed entry from every case that answered — ${failedSeen.length} of them, ` +
          `across ${[...new Set(failedSeen.map(({ from }) => from))].join(', ') || 'none'} — ` +
          `carries the record’s changelog and a non-empty reason string. WHAT THIS DOES NOT ` +
          `CLAIM: the reasons were read for content. A runner reporting one hardcoded reason ` +
          `for every failure passes here, because MIGRATE-022 obliges a reason and not a ` +
          `distinct one, and MIGRATE-026 gives a host a standing reason to redact.`,
      );
    },

    // ── MIGRATE-027 IS GRADED CONDITIONALLY, BECAUSE THAT IS HOW IT IS STATED ──
    //
    // `13-migrations.md:525` reads: "WHERE a `warnings` entry names a value that caused the
    // condition it reports, the entry MUST carry that value as it was received, without
    // normalising, truncating, or repairing it." The first word is the whole basis of this
    // grader's shape. The obligation binds the CARRYING, not the NAMING.
    //
    // `grep -rn declaredValue spec/` returns nothing. `declaredValue` and `targetValue` are
    // THIS SUITE'S WIRE FORMAT, invented in `cases.js` so the corpus could state an expected
    // answer; no shipped document names either. So a host reporting the condition and naming no
    // value violates nothing, and a host naming it under `received`, `value` or `declared`
    // SATISFIES the requirement while being invisible to this key. Failing either fails a
    // conformant host over a field no implementer can learn — the rule `pointersOf` in
    // `authoring.js` already applies to `labelKey`, `field`, `itemPointer` and `itemIndex`.
    //
    // The two branches below are what remains observable: the condition was reported at all —
    // unconditional, so a host saying nothing about a declared revision of the string "1" still
    // fails — and a value that WAS named came back as received.
    //
    // WHAT IT GIVES UP (D-06): a host that silently OMITS the value is not distinguishable from
    // a host the requirement does not bind. Both pass, and the omitting host may be withholding
    // exactly what the person holding the document needs to see. Closing it needs
    // `declaredValue` to become normative text in a `13-migrations.md` minor — a specification
    // change, which a conformance tier does not get to make for itself. The tier documents
    // both members in the generated `init` README as suite wire format that is NOT graded.
    'MIGRATE-027': () => {
      // A UNIVERSAL OVER ENTRIES, WITH ONE CASE AS ITS DISCRIMINATING PROBE. The tier holds
      // `request.declaredVersion` for every case, so the corpus-wide form costs nothing: any
      // entry carrying `declaredValue` carries its OWN case's declared revision, unrepaired.
      const repaired = gradableEntries().filter(
        ({ from, warning }) =>
          Object.hasOwn(warning, 'declaredValue') &&
          !same(warning.declaredValue, caseNamed(from).request.declaredVersion),
      );
      if (repaired.length > 0) {
        const { from, warning } = repaired[0];
        const sent = caseNamed(from).request.declaredVersion;
        return failing(
          'MIGRATE-027',
          `${repaired.length} entr${repaired.length === 1 ? 'y' : 'ies'} named a declared ` +
            `revision that is not the one the runner was sent — the entry must carry it back ` +
            `unrepaired. First: case "${from}" was sent ${quote(sent)} (a ${typeof sent}) ` +
            `and the entry carries ${quote(warning.declaredValue)} (a ` +
            `${typeof warning.declaredValue}). A runner that normalises the value reports a ` +
            `condition that did not occur and hides the one that did.`,
        );
      }
      const want = caseNamed('non-integer-declared').expect.warnings[0];
      // FOUND BY SCANNING, NOT BY INDEXING. The specification does not constrain where in the
      // array this entry sits, so the condition is the entry whose kind matches.
      const entry = entriesOf('non-integer-declared').find((member) => member.kind === want.kind);
      if (!entry) {
        return failing(
          'MIGRATE-027',
          'case "non-integer-declared" sends a declared revision of the STRING "1", which ' +
            `leaves no window to resolve, and the runner reported no "${want.kind}" entry ` +
            `at all: ${quote(rawWarnings('non-integer-declared'))}`,
        );
      }
      if (Object.hasOwn(entry, 'declaredValue') && !same(entry.declaredValue, want.declaredValue)) {
        return failing(
          'MIGRATE-027',
          `case "non-integer-declared" sends the STRING "1"; the entry must carry it back ` +
            `unrepaired. Expected ${quote(want.declaredValue)} (a ` +
            `${typeof want.declaredValue}); received ${quote(entry.declaredValue)} (a ` +
            `${typeof entry.declaredValue}). A runner that normalises it to the number 1 ` +
            `reports a condition that did not occur and hides the one that did.`,
        );
      }
      return pass(
        'MIGRATE-027',
        Object.hasOwn(entry, 'declaredValue')
          ? 'The declared revision arrived as the string "1" and came back as the string ' +
              '"1", unrepaired, beside the integer version pair MIGRATE-020 requires of the ' +
              'same entry.'
          : `The runner reported the "${want.kind}" condition for a declared revision that ` +
              'arrived as the string "1". The entry names no value, so the conditional ' +
              'obligation at 13-migrations.md:525 — carry a NAMED value as received — does ' +
              'not bind, and no value was repaired. See the note above this grader for the ' +
              'limit this accepts: a host that silently omits the value is not ' +
              'distinguishable here from one the requirement does not bind.',
      );
    },
  };
};
