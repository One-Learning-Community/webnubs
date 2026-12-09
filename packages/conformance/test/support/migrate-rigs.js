// Shared helpers for the `migrate` command's test rigs.
//
// ── WHY THIS MODULE EXISTS ──
//
// The identical-request collision refusal was written three times — in `isCase` and `foreignAt`
// in `host-migrate-assertion.test.js`, and in `mutating` in `host-migrate-universals.test.js` —
// and none of the three was asserted (round 5, IN-03). Deleting all three left every test
// green, because nothing drove any of them with the colliding pair. A guard that exists in
// triplicate and is pinned nowhere is three chances to drift and no chance to notice.
//
// `host-covers-join.test.js` sets the precedent for a `test/support` module in this package.

import { MIGRATE_RUNNER_CASES } from '../../src/host-tier/cases.js';

export const caseNamed = (name) => MIGRATE_RUNNER_CASES.find((entry) => entry.name === name);

/**
 * The corpus cases whose request is identical to the named one IN EVERY FIELD THE RIGS KEY ON
 * — `recordsModule`, `declaredVersion` and `targetVersion` — including itself.
 *
 * NOT "byte-identical", which is what this said and what the predicate does not check: two
 * cases differing only in `request.config` are reported as colliding even though a
 * config-aware rig could tell them apart. The direction is conservative — it refuses a rig it
 * could have allowed, rather than letting one silently target the wrong case — so this is a
 * sentence to get right rather than a hole to close. It is the sentence the next reader acts
 * on when they wonder why a rig they could write is being refused.
 *
 * `ascending-order` and `chain-not-written-back` are the live collision: same records module,
 * same declared and target revisions, differing only in what the RESPONSE is expected to
 * contain. Any rig keyed on the request finds whichever the corpus lists first, so a mutation
 * aimed at one of them is silently inert and one aimed at the other silently double-fires.
 */
export const casesSharingRequestWith = (name) => {
  const target = caseNamed(name);
  if (target === undefined) {
    throw new Error(`no corpus case named "${name}"`);
  }
  return MIGRATE_RUNNER_CASES.filter(
    (entry) =>
      entry.request.recordsModule === target.request.recordsModule &&
      entry.request.declaredVersion === target.request.declaredVersion &&
      entry.request.targetVersion === target.request.targetVersion,
  );
};

/**
 * Refuse a case a request-keyed rig cannot address unambiguously.
 *
 * Called by every rig before it builds anything, so the failure is a loud error naming the
 * collision rather than a test whose premise is quietly false.
 */
export const requireAddressable = (name, rig) => {
  const collides = casesSharingRequestWith(name);
  if (collides.length !== 1) {
    throw new Error(
      `${rig}("${name}") is ambiguous: ${collides.map((entry) => entry.name).join(', ')} send ` +
        'identical requests, so a request-keyed rig cannot target one of them. Distinguish ' +
        'them in the corpus, or drive this case from a rig keyed on something else.',
    );
  }
  return collides[0];
};

/** A JS expression, evaluated inside a rig, true for the request of one addressable case. */
export const isCaseExpression = (name, rig = 'isCase') => {
  const { recordsModule, declaredVersion, targetVersion } = requireAddressable(name, rig).request;
  return (
    `r.recordsModule===${JSON.stringify(recordsModule)}&&` +
    `r.declaredVersion===${JSON.stringify(declaredVersion)}&&` +
    `r.targetVersion===${JSON.stringify(targetVersion)}`
  );
};
