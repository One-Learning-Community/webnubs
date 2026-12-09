// What a selection is worth, what survives a retry, and who owns the pass mark.
//
// Three pure functions, no imports, no DOM, no clock. This is the part of the MCQ that can
// be swept exhaustively rather than sampled, which is why it lives in its own module before
// anything is wired to an element: arithmetic that renders is arithmetic nobody tests at its
// boundaries.
//
// THE FLOOR AND THE WRONG-ANSWER PENALTY ARE LOAD-BEARING, NOT TIDY. Drop the penalty and
// the optimal learner strategy becomes "select every option": with no penalty, selecting
// everything guarantees every correct answer is among the selection, so the arithmetic hands
// back full marks for declining to choose. A widget whose showcase is the scoring path and
// whose score rewards non-participation is not demonstrating a scoring path; it is
// demonstrating that nobody looked.
//
// THE EXACT CONDITION, WRITTEN OUT BECAUSE THE ROUNDED VERSION OF IT IS FALSE. "Selecting
// everything scores zero" holds whenever a question has at least as many distractors as
// keys, which is every question anybody authors — one key and three distractors, two and
// three, three and three. It does NOT hold for a question with more keys than distractors:
// three keys and two distractors scores `(3 − 2) / 3`, a third. That is not a defect in the
// floor and it must not be patched with a "the selection is the whole option set" special
// case, which would put a cliff in the middle of the scale — deselecting one wrong answer
// would take a learner from zero to two thirds, and selecting one more would take them back.
// What the penalty guarantees unconditionally is the property that matters: selecting
// everything never scores more than selecting the keys alone, and never scores full marks
// while a distractor exists. The floor is what turns the rest into zero rather than into a
// negative number the learner sees.
//
// The formula is `(correctSelected − incorrectSelected) / totalCorrect`, floored at zero.
// THIS IS DELIBERATELY WHAT MOODLE AND H5P BOTH ALREADY DO. Content migrating from either
// carries an author's expectation about what a half-right answer is worth, and an author who
// has to re-tune every question after a migration has been handed a worse product however
// defensible the new arithmetic is. Matching the incumbents is the compatibility promise
// applied to a number rather than to a file format.
//
// WHAT THIS MODULE DOES NOT PRODUCE, and the absence is required rather than incidental:
// no completion flag. TELEMETRY-013 carries `score` and `complete` as two payload members;
// TELEMETRY-014 makes a host treat them as independent dimensions and TELEMETRY-015 forbids
// collapsing them into one status anywhere in the neutral stream. Incomplete-and-scored-0.6
// is a learner still working and doing reasonably; incomplete-and-scored-0 is a learner who
// has not started. A function that returned both would be one refactor away from returning
// the collapse. TELEMETRY-017 additionally names four target-specific values a `result.scored`
// payload must not carry; none of the four is computed here, and none of their names is even
// written in this file, so a source scan for them over this module comes back empty rather
// than matching the sentence that promises they are absent.
//
// The unit interval is the whole output vocabulary. Percentages, points, and marks-out-of-N
// are an adapter's business, at the last possible moment, against a target it knows.

/**
 * One retainer per policy the form schema's enum offers.
 *
 * A map rather than a chain of comparisons, so the closed set is DERIVED from the branches
 * instead of restated beside them — the idiom `packages/studio-editor/src/markdown-preview.js`
 * establishes for its node renderers, and it holds here for the same reason: a policy added
 * to the schema without a branch, or a branch with no policy, is not expressible.
 *
 * Null-prototype, and indexed only after a membership test. The key is an authored string
 * that arrives from content; against an ordinary object literal, `constructor` and
 * `valueOf` would both resolve to something inherited and callable, and "the policy the
 * author wrote is not one of ours" would answer with a function rather than with a miss.
 *
 * Each retainer receives a previous score that is already known to be a real number; the
 * absent case is settled before either is reached, because "no previous attempt" is not a
 * policy question.
 *
 * @type {Readonly<Record<string, (previous: number, current: number) => number>>}
 */
const RETAINERS = Object.freeze(
  Object.assign(Object.create(null), {
    highest: (previous, current) => Math.max(previous, current),
    latest: (previous, current) => current,
  }),
);

/**
 * The policy in force when the configuration names none, or names one this widget does not
 * know. It is the form schema's declared default and it is the non-destructive of the two,
 * so the failure mode of a typo is a retained best score rather than a discarded one.
 */
const DEFAULT_POLICY = 'highest';

/**
 * The set of option identifiers a selection may name, with each identifier's correctness.
 *
 * Built once per call and thrown away. A `Map` rather than an object literal because the
 * keys come from authored content: an object would resolve `constructor` and `toString` to
 * something inherited, and a membership test that answers `true` for a key nobody wrote is
 * the shape of bug this repository's grant module already documents.
 *
 * @param {ReadonlyArray<{id?: unknown, correct?: unknown}>} options
 * @returns {Map<string, boolean>}
 */
function indexOptions(options) {
  const index = new Map();
  if (!Array.isArray(options)) return index;

  for (const option of options) {
    if (option === null || typeof option !== 'object') continue;
    if (typeof option.id !== 'string' || option.id.length === 0) continue;
    // Last writer wins on a duplicate identifier, which is unreachable through the install
    // gate and is not worth a second failure mode here; the schema's `minItems` and the
    // studio's own repeat-group editing are where a duplicate identifier is caught.
    index.set(option.id, option.correct === true);
  }
  return index;
}

/**
 * What a selection is worth, in the unit interval.
 *
 * D-08 exactly: the count of correct options selected, minus the count of incorrect options
 * selected, over the total number of correct options, floored at zero.
 *
 * **Selecting every option scores exactly zero whenever a question has at least as many
 * distractors as keys, and so does selecting nothing.** Those two are the same number on
 * purpose. Submitting with nothing selected is a valid attempt (UI-SPEC E4 `empty`) and it
 * scores zero; submitting everything is also a valid attempt, and the wrong answers cancel
 * the right ones at the same weight. See this module's header for the one configuration
 * where the two are not equal, and for why it is left alone rather than special-cased.
 *
 * The endpoints are exact rather than approximate. A fully correct selection is
 * `totalCorrect / totalCorrect`, which is `1` with no floating-point residue for every
 * integer count; a fully incorrect one is floored to a positive zero. Interior values are
 * ordinary quotients of small integers and callers should compare them with a stated
 * tolerance rather than by identity.
 *
 * An identifier in `selectedIds` that names no option is ignored rather than penalised. It
 * cannot arrive from this widget's own state module, which discards a whole record naming an
 * option the content no longer has; ignoring it here means an ungated route cannot make a
 * learner's score depend on a string the content does not contain.
 *
 * A repeated identifier counts once. A selection is a set; a list with a repeat in it did
 * not come from a checkbox group, and counting the repeat twice would let one duplicated
 * wrong answer drive the score below what selecting everything scores.
 *
 * A configuration with no correct option scores zero rather than dividing by zero. That
 * configuration is a schema violation — `minContains: 1` under both branches of the D-11
 * `allOf` refuses it at author time and at render time — so this guard is never reached
 * through the install gate. It exists because content reaches a renderer by routes that
 * never passed one, and `NaN` propagating into a score line is a worse failure than zero.
 *
 * @param {ReadonlyArray<string>} selectedIds The option identifiers the learner selected.
 * @param {ReadonlyArray<{id?: unknown, correct?: unknown}>} options The content's option
 *   list, each entry carrying an `id` and a `correct` flag.
 * @returns {number} A value in the unit interval, inclusive at both ends.
 */
export function scoreSelection(selectedIds, options) {
  const index = indexOptions(options);

  let totalCorrect = 0;
  for (const isCorrect of index.values()) {
    if (isCorrect) totalCorrect += 1;
  }
  if (totalCorrect === 0) return 0;

  const seen = new Set();
  let correctSelected = 0;
  let incorrectSelected = 0;

  if (Array.isArray(selectedIds)) {
    for (const id of selectedIds) {
      if (typeof id !== 'string') continue;
      if (seen.has(id)) continue;
      seen.add(id);
      if (!index.has(id)) continue;
      if (index.get(id)) correctSelected += 1;
      else incorrectSelected += 1;
    }
  }

  const credit = (correctSelected - incorrectSelected) / totalCorrect;
  // `Math.max` rather than a ternary, because it returns positive zero when it compares a
  // positive zero against a negative one — and a score that prints as `-0` in a diagnostic
  // is a support conversation about a bug that is not there.
  return Math.max(0, credit);
}

/**
 * The score retained across attempts, under the configured policy.
 *
 * D-09: under `highest` — the default, and the form schema's declared default — the retained
 * value is the better of what was already held and what the current attempt earned. Under
 * `latest` the current attempt is authoritative and replaces whatever was there.
 *
 * `highest` is the default because retry is a learning affordance. A learner who practises
 * and scores worse the second time has learned something; a policy that records the worse
 * number has punished them for practising, which inverts the reason retry exists. It is also
 * the safer default against a reporting target that has one score field and no history: a
 * later, worse attempt overwriting the recorded one is a support ticket, and the ticket
 * arrives weeks after the attempt.
 *
 * **Attempt limits are orthogonal to this and only meet it in the copy.** Under `highest`,
 * exhausting the attempt allowance is inert — the retained value is already the best one, so
 * there is nothing a final attempt can take away and no confirmation to ask for. Under
 * `latest` the last attempt is authoritative and exhaustion freezes it, which is why `latest`
 * is the only policy whose retry control needs a destructive-confirmation flow. Neither
 * statement changes an arithmetic result, so `maxAttempts` is not a parameter here; the
 * interaction lives entirely in what the widget says to the learner.
 *
 * An absent previous value means a first attempt, and a first attempt retains its own score
 * under both policies. `undefined` and `null` both spell absent; a numeric zero is a real
 * previous score and is compared, not replaced.
 *
 * An unrecognised policy is treated as `highest`. That is the schema's default and the
 * non-destructive of the two, so the failure mode of a typo is a retained best score rather
 * than a silently discarded one.
 *
 * @param {string} policy Either `'highest'` or `'latest'`.
 * @param {number|null|undefined} previous The score retained before this attempt, or absent.
 * @param {number} current The score this attempt earned.
 * @returns {number} The score to retain.
 */
export function applyScorePolicy(policy, previous, current) {
  // A first attempt retains its own score under every policy, so the absent case is settled
  // before the policy is consulted at all rather than inside each branch.
  if (typeof previous !== 'number' || !Number.isFinite(previous)) return current;

  // Membership before indexing. `policy` is an authored string, and the map is indexed only
  // once this has answered.
  const known = typeof policy === 'string' && Object.hasOwn(RETAINERS, policy);
  const retain = known ? RETAINERS[policy] : RETAINERS[DEFAULT_POLICY];
  return retain(previous, current);
}

/**
 * The pass threshold in force, or the absent result.
 *
 * D-04: **content is authoritative where it speaks.** The widget's configured threshold
 * governs whenever it is present, and the platform-supplied value is consulted only when
 * content omits one. That ordering is what makes a question mean the same thing standalone,
 * in studio preview, and under any adapter — a threshold owned by the platform would make
 * identical content pass at one institution and fail at another, and would leave standalone
 * mode with no threshold at all.
 *
 * **AN EMPTY PLATFORM VALUE MEANS ABSENT, NOT ZERO, AND THE EMPTINESS TEST RUNS BEFORE ANY
 * NUMERIC COERCION.** Many platforms hand back an empty string for an unset mastery score,
 * and coercing an empty string yields zero — a threshold of zero that everybody clears. The
 * inverse mistake is just as available: a coercion that yields `NaN` and is then compared
 * with `>=` fails everybody. Both are silent, both are institution-wide, and both are one
 * `Number()` call away. The test for emptiness is therefore written first and explicitly,
 * rather than relying on a coercion to behave.
 *
 * A platform value of a genuine zero is honoured as zero. Zero is a real threshold — every
 * attempt passes — and an author or an administrator who set it meant it.
 *
 * When neither source supplies a value the result is absent, and the caller decides what
 * absence means. No default is invented here. A default would make content speak always,
 * which would make the platform value unreachable and quietly undo the whole ordering above.
 *
 * The platform value is expected already normalised to the unit interval by the adapter that
 * read it, because the adapter is the only participant that knows its target's conventions.
 * A value outside the unit interval is passed through rather than clamped: clamping would
 * turn a mis-normalised `80` into `1` and fail every learner while looking like a threshold
 * somebody chose.
 *
 * @param {number|null|undefined} configured The widget's configured `passThreshold`.
 * @param {unknown} platformValue The platform-supplied threshold, in whatever shape the
 *   adapter read it — a number, a string, an empty string, `null`, or absent.
 * @returns {number|undefined} The threshold in force, or `undefined` when neither source
 *   supplies one.
 */
export function resolveThreshold(configured, platformValue) {
  if (typeof configured === 'number' && Number.isFinite(configured)) return configured;

  if (platformValue === undefined || platformValue === null) return undefined;

  if (typeof platformValue === 'string') {
    // The emptiness test, before any coercion. A string of only whitespace is empty for this
    // purpose too: it is what a platform returns from a field an administrator opened and
    // closed, and `Number(' ')` is zero just as surely as `Number('')` is.
    if (platformValue.trim().length === 0) return undefined;
    const parsed = Number(platformValue);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  if (typeof platformValue === 'number') {
    return Number.isFinite(platformValue) ? platformValue : undefined;
  }

  // A boolean, an object, or an array is not a threshold. Coercing one would produce a
  // number for `true` and for `[]`, which is how a threshold of zero gets invented from a
  // value that carries no threshold at all.
  return undefined;
}
