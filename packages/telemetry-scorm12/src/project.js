// The neutral pair projected onto the SCORM 1.2 vocabulary: four derived values, one of
// which is lossy on purpose.
//
// FOUR VALUES ARE DERIVED FROM TWO, AND TWO OF THE FOUR HAVE NO FIELD IN THIS TARGET.
// `TELEMETRY-013` gives the adapter `{score, complete}` and nothing else. `TELEMETRY-017`
// forbids a widget payload from carrying a raw score, a maximum, a scaled score or a
// success flag, and `TELEMETRY-015` forbids anything in the neutral stream from collapsing
// the two dimensions into one status. `TELEMETRY-016` grants that permission to an adapter
// and to an adapter alone.
//
// So THIS FILE IS THE ONLY PLACE IN THE SYSTEM WHERE THE SCORED VOCABULARY —
// raw, maximum, scaled, success — IS PERMITTED TO EXIST. Everything upstream of it is
// forbidden all four. That is not a formality: SCORM 1.2 has no field for a scaled score
// and no field for a success flag, and both are derived here anyway, because both decide
// what IS written. `scaled` is what the raw score is computed from and `success` is what
// picks between two of the three status values. Delete either and the two fields this
// target does have come out wrong.
//
// WHAT THIS FILE DOES NOT DO. It does not resolve the pass threshold. `D-04` puts that
// authority with the content first and the platform's mastery value second, and resolving
// it needs a platform read — so it happens once, at the adapter's edge, and this function
// takes the already-resolved number. A projection that reached for a threshold would be a
// projection that needed a platform, and the whole value of this module is that it needs
// nothing: it imports nothing, reads no global, and is a pure function of its two
// arguments.
//
// This module imports nothing.

/**
 * The bottom of the target's score range.
 *
 * Written on every projection rather than left to the platform's default. `cmi.core.score`
 * has a documented 0-to-100 convention and most platforms default to it, but "most" is the
 * problem: an unset maximum makes a raw score of `40` ambiguous between two-fifths and
 * two-hundred-and-fiftieths on the platform that does not default, and the ambiguity is
 * invisible until somebody reads a report.
 */
export const SCORE_MIN = 0;

/** The top of the target's score range. Written explicitly, for the reason above. */
export const SCORE_MAX = 100;

/**
 * The three status values this projection may produce, and the three it may not.
 *
 * The target's enumeration has six members. `D-03` uses three of them:
 *
 *  - the two verdict values, once the attempt is complete, and
 *  - the not-yet-finished value before that.
 *
 * The other three are never emitted, and each absence is a decision:
 *
 *  - The review-mode value says the learner looked at the content without attempting it.
 *    A widget that emitted `result.scored` attempted it, so this value would be a false
 *    statement about the learner rather than a lossy summary of a true one.
 *  - The completed-without-a-verdict value is not used either. An attempt that reached
 *    completion in a *scored* widget has a pass-or-fail answer, and reporting bare
 *    completion discards the answer while looking like it reported something.
 *  - The never-touched value cannot be right at the point a score exists.
 */
const STATUS_PASSED = 'passed';
const STATUS_FAILED = 'failed';
const STATUS_INCOMPLETE = 'incomplete';

/**
 * Round to the nearest integer, halves away from zero.
 *
 * THE RULE IS NAMED HERE AND PINNED BY A TEST, AND THAT PAIRING IS THE POINT. Rounding a
 * score is not an implementation detail: it decides, for every learner sitting exactly on
 * a half, whether the number in their record is the one above or the one below. Swapping
 * this for round-half-to-even is a one-word edit that no type checker and no reviewer would
 * catch, and it would shift scores silently across every report already written. The test
 * asserts the half-way case explicitly, so the edit is a failing test instead.
 *
 * `Math.round` is halves-toward-positive-infinity, which is halves-away-from-zero over the
 * range this function is used on — `scaled` is bounded to 0..1 by `TELEMETRY-013` and the
 * range is non-negative, so no negative half is reachable. The distinction is recorded
 * rather than relied on silently.
 *
 * @param {number} value
 * @returns {number}
 */
function roundHalfUp(value) {
  return Math.round(value);
}

/**
 * Project the neutral scored pair onto the target's data-model elements.
 *
 * Returns a map from element name to the string the platform is written with. Strings,
 * because every value in this data model is a string on the wire — the platform's setter
 * takes and returns strings, and handing it a number relies on a coercion that is the
 * platform's rather than ours.
 *
 * The threshold is a required, already-resolved number. It is validated rather than
 * defaulted, and the reason is `Pitfall 9`: an absent threshold that reaches a comparison
 * makes either everybody pass or nobody, depending on the direction of the comparison, and
 * both failures are silent and total. `undefined >= undefined` is `false`, so the quiet
 * behaviour of an unvalidated absent threshold would be "nobody ever passes" — a defect
 * that produces plausible output forever. The adapter resolves the threshold once, at
 * construction, so this validation cannot fire in a correctly constructed adapter; it is
 * here to make sure an incorrectly constructed one is loud.
 *
 * Implements: TELEMETRY-013, TELEMETRY-014, TELEMETRY-016, TELEMETRY-017.
 *
 * @param {{score: number, complete: boolean}} scored The neutral payload, unaltered.
 * @param {number} passThreshold The pass threshold on the same 0..1 scale as `score`,
 *   already resolved per `D-04` by the adapter's edge.
 * @returns {Record<string, string>} Element name to value.
 */
export function projectScored({ score, complete }, passThreshold) {
  if (typeof passThreshold !== 'number' || !Number.isFinite(passThreshold)) {
    throw new TypeError(
      'projectScored requires an already-resolved numeric pass threshold (D-04); ' +
        `received ${String(passThreshold)}`,
    );
  }

  // `scaled` AND `success` EXIST HERE AND NOWHERE ELSE IN THE SYSTEM. Neither has a field
  // in this target. Both are derived because both decide what is written: `scaled` is what
  // the raw score is computed from, and `success` is what chooses between the two verdict
  // values below.
  const scaled = score;
  const success = complete ? scaled >= passThreshold : undefined;

  return {
    'cmi.core.score.raw': String(roundHalfUp(scaled * (SCORE_MAX - SCORE_MIN) + SCORE_MIN)),
    // Written on every projection. See SCORE_MIN.
    'cmi.core.score.max': String(SCORE_MAX),
    'cmi.core.score.min': String(SCORE_MIN),
    // THE ONE LOSSY PROJECTION IN THE SYSTEM, AND IT IS CONFINED TO THIS EXPRESSION.
    // Two independent dimensions become one enumerated value here, which TELEMETRY-016
    // permits an adapter to do and TELEMETRY-015 forbids anything before it from doing.
    // The direction matters: two dimensions can always produce one status, and one status
    // can never recover the two, so the loss is total and permanent at this line. Nothing
    // downstream of it can undo it and nothing upstream of it may anticipate it.
    'cmi.core.lesson_status': complete
      ? success
        ? STATUS_PASSED
        : STATUS_FAILED
      : STATUS_INCOMPLETE,
  };
}
