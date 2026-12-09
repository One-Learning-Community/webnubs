// The migration vocabulary, and the resolution that turns a supplied record list
// into an ordered sequence of steps. Two exports, no effects, no dependencies.
//
// THIS SET IS CLOSED. ADDING A MEMBER TO `WARNING_KINDS` IS A SPECIFICATION MINOR
// AND NOT AN EDIT TO THIS FILE — MIGRATE-023 says exactly that, and this file is
// downstream of it rather than the place the decision is made. It is frozen so
// that the edit fails at the point it is attempted rather than at the point a
// runner and the chrome rendering its output turn out to disagree about what a
// consumer has to handle. The concrete failure this prevents: a sixth value
// invented here is a value every conformant consumer falls through, so the entry
// renders as nothing at all and an author is left believing their document
// upgraded cleanly.
//
// This module has no imports. Not a sibling, not a platform global. `run.js` is
// its only consumer and `test/is-pure.test.js` asserts the purity claim over the
// graph reachable from there, so anything imported here would be imported by the
// whole runner.

/**
 * The five values a `warnings` entry's `kind` may take (MIGRATE-019).
 *
 * Five, and the count is argued rather than asserted. One for the ordinary case,
 * because a chain that applied cleanly still has something to say — which steps
 * ran, and whether any of them declared itself lossy. One for a step that raised.
 * And exactly three for the ways a record list can be inconsistent with the two
 * revisions it is resolved between: a revision the window requires and no record
 * supplies, two records claiming one revision, and content already ahead of the
 * schema that describes it.
 *
 * What is deliberately absent is a general-purpose `error` or `warning`. A
 * consumer branches on `kind` to decide what to show and whether to block, and a
 * catch-all is a value no consumer can handle specifically — so every producer
 * reaches for it and the vocabulary collapses to one member with a message
 * attached. A condition that fits none of the five is a condition the
 * specification has not described, and describing it is the work.
 *
 * Order is significant and is MIGRATE-019's own reading order. A test asserts
 * that, so a reordering here is a failing test rather than a surprise in a
 * debugger.
 */
export const WARNING_KINDS = Object.freeze([
  'applied',
  'failed',
  'gap',
  'duplicate-version',
  'ahead-of-schema',
]);

/**
 * The integer a `fromVersion` or a `toVersion` carries when the revision it would
 * otherwise report is not an integer at all.
 *
 * MIGRATE-020 requires both members to be integers on every entry, and
 * MIGRATE-027 requires an entry naming the value that caused a condition to carry
 * that value as it was received. Those two pull in opposite directions the moment
 * a caller supplies something that is not a revision, so the entry does both: the
 * two required integers take this value, and the values that actually arrived are
 * carried beside them under `declaredValue` and `targetValue`, unrepaired.
 *
 * Zero rather than a negative number or a sentinel object because zero cannot be
 * mistaken for a real revision by anything downstream: ENVELOPE-029 requires a
 * declared revision of at least 1 and MIGRATE-002 requires a record's version to
 * be at least 2, so nothing legitimate ever reports it.
 */
const UNRESOLVABLE_REVISION = 0;

/**
 * @typedef {object} ChainFinding
 * @property {'gap' | 'duplicate-version' | 'ahead-of-schema'} kind
 * @property {number} fromVersion
 * @property {number} toVersion
 * @property {unknown} [declaredValue] The declared revision as received, present
 *   only when it was not an integer.
 * @property {unknown} [targetValue] The target revision as received, present only
 *   when it was not an integer.
 */

/**
 * @typedef {object} ChainResolution
 * @property {readonly object[]} steps The records to apply, in ascending
 *   `version` order. Empty whenever `finding` is not null.
 * @property {ChainFinding | null} finding Why the chain cannot be walked, or
 *   null when it can.
 */

/**
 * Resolve which records apply, in which order, or say why none can.
 *
 * THIS FUNCTION RETURNS A FINDING WHERE OTHER CODE IN THIS REPOSITORY WOULD
 * THROW. `buildGrant` in `@webnubs/widget-base` refuses an illegal declaration by
 * throwing, and says in its own source that the throw is the only one in the
 * whole service surface because an illegal declaration is a programming mistake
 * discoverable before a widget ships. None of the three conditions below is that.
 * A gap, a duplicated revision, and content ahead of its schema are runtime
 * conditions the studio meets while holding an author's document, and MIGRATE-017
 * makes each of them a returned verdict.
 *
 * THE MEMBERSHIP TEST COMES BEFORE ANY LOOKUP, AND THE ORDERING IS THE SECURITY
 * PROPERTY RATHER THAN A STYLISTIC PREFERENCE. This is `buildGrant`'s discipline
 * applied to a different kind of vendor data: a record list arrives inside a
 * widget distribution, so a `version` a record declares is data somebody else
 * wrote. A string like `constructor` or `__proto__` used as an index resolves to
 * something callable on almost any object, and a version-keyed index built from
 * the record list is precisely where such a string would arrive. So the loop
 * below is driven by the revisions the window requires — integers this function
 * computed from its own two arguments — and a record's declared `version` is only
 * ever compared to one of them. It never becomes an index at all, which is a
 * stronger statement than checking it before it does.
 *
 * @param {unknown} records The widget's migration records, in any order.
 * @param {unknown} declaredVersion The entry's `configVersion` (MIGRATE-013).
 * @param {unknown} targetVersion The form schema's `configVersion`
 *   (MIGRATE-014).
 * @returns {ChainResolution}
 */
export function resolveChain(records, declaredVersion, targetVersion) {
  // A record list that is not a list supplies no records. It is not reported on
  // its own terms — there is no `kind` for it, and MIGRATE-023 forbids inventing
  // one — so it falls through to the window below and surfaces as the `gap` it
  // functionally is: the window requires a revision and nothing supplies it.
  const supplied = Array.isArray(records) ? records : [];

  if (!Number.isInteger(declaredVersion) || !Number.isInteger(targetVersion)) {
    // An endpoint that is not an integer leaves no window to resolve. Reported as
    // `ahead-of-schema` rather than as a sixth kind, because that kind's whole
    // defined behaviour under MIGRATE-031 — report, apply no record, return the
    // config unchanged — is exactly what is correct here, and MIGRATE-031's own
    // rationale gives the reason: leaving the document exactly as it was found is
    // the only action that cannot make it worse. Both endpoints travel out as
    // they arrived so the notice a caller renders can name the value nobody
    // should have written.
    return {
      steps: [],
      finding: {
        kind: 'ahead-of-schema',
        fromVersion: Number.isInteger(declaredVersion) ? declaredVersion : UNRESOLVABLE_REVISION,
        toVersion: Number.isInteger(targetVersion) ? targetVersion : UNRESOLVABLE_REVISION,
        declaredValue: declaredVersion,
        targetValue: targetVersion,
      },
    };
  }

  if (declaredVersion > targetVersion) {
    // MIGRATE-031. There is no such thing as a downgrade record, so there is
    // nothing to resolve and nothing to attempt.
    return {
      steps: [],
      finding: {
        kind: 'ahead-of-schema',
        fromVersion: declaredVersion,
        toVersion: targetVersion,
      },
    };
  }

  /** @type {object[]} */
  const steps = [];

  // MIGRATE-015's window, walked in ascending order so that MIGRATE-016 is a
  // property of how the sequence is built rather than a sort applied afterwards.
  // Sorting the supplied array would put the supplied order into the comparator's
  // tie-breaking behaviour for exactly the case MIGRATE-030 refuses to resolve;
  // counting matches per required revision cannot express a tie at all.
  for (let revision = declaredVersion + 1; revision <= targetVersion; revision += 1) {
    const matches = recordsDeclaring(supplied, revision);

    if (matches.length === 0) {
      // MIGRATE-029. The defect is in the widget distribution — MIGRATE-012
      // requires the history to be complete — but the runner meets it holding an
      // author's document, so it says something intelligible rather than nothing.
      return {
        steps: [],
        finding: { kind: 'gap', fromVersion: revision - 1, toVersion: revision },
      };
    }

    if (matches.length > 1) {
      // MIGRATE-030. No tie-break is defensible: first-wins and last-wins both
      // make the outcome depend on supply order, which MIGRATE-016 has already
      // established must not change what a document becomes, and applying both
      // applies one revision twice.
      return {
        steps: [],
        finding: { kind: 'duplicate-version', fromVersion: revision - 1, toVersion: revision },
      };
    }

    steps.push(matches[0]);
  }

  // Resolution completes before any transform is called, and the three findings
  // above therefore apply no record at all rather than applying the steps ahead
  // of the defect and stopping there. A prefix of a chain that is already known
  // not to complete leaves the document at a revision it did not start at and
  // cannot finish at, for no benefit. Only a step that actually raised returns a
  // partial config, which is MIGRATE-024 and is a different case: there the work
  // was attempted and some of it succeeded.
  return { steps, finding: null };
}

/**
 * Every supplied record declaring exactly the given revision.
 *
 * The element read and the property read are both guarded. A record carrying an
 * accessor that raises is third-party data behaving badly rather than a
 * programming mistake in this file, and MIGRATE-017 admits no input for which
 * this package raises. Such a record supplies nothing, so it is skipped — which
 * surfaces as the `gap` it functionally is if the window needed it, and as
 * nothing at all if the window did not.
 *
 * @param {readonly unknown[]} supplied
 * @param {number} revision An integer this module computed.
 * @returns {object[]}
 */
function recordsDeclaring(supplied, revision) {
  /** @type {object[]} */
  const matches = [];

  for (let index = 0; index < supplied.length; index += 1) {
    let candidate;

    try {
      candidate = supplied[index];
      if (typeof candidate !== 'object' || candidate === null) continue;
      if (candidate.version !== revision) continue;
    } catch {
      continue;
    }

    matches.push(candidate);
  }

  return matches;
}
