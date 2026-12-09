// What an arrangement is worth: how far it is from the target, measured in the learner's own
// operation.
//
// One function and one constant, no imports, no DOM, no clock. This is the part of the
// Ordering that can be swept exhaustively rather than sampled, which is why it lives in its
// own module before anything is wired to an element: arithmetic that renders is arithmetic
// nobody tests at its boundaries.
//
// ── THE MODEL, AND WHY IT IS THIS ONE ──
//
// **Normalised adjacent-pair inversion distance.** Count the pairs of items whose relative
// order differs from the target, divide by the most pairs that could possibly be inverted —
// `n(n−1)/2` — and subtract from one. It is Kendall tau distance put on the unit interval.
//
// THE FIRST REASON IS THAT IT IS NOT THE MCQ'S, AND THE DISTINCTNESS IS THE REQUIREMENT
// RATHER THAN A PREFERENCE. `WIDG-06` asks for partial credit on a model distinct from
// `widgets/mcq/src/score.js`'s `(correct − incorrect) / totalCorrect`. That formula counts
// membership: how many of the right things were named, less how many of the wrong ones. This
// one counts nothing of the sort — every item is in every arrangement, so a membership count
// would be `n` for every learner and the same for all of them. What varies here is ORDER, and
// order is a relation between pairs rather than a property of items.
//
// THE SECOND REASON IS THAT IT MEASURES RELATIVE ORDER RATHER THAN ABSOLUTE POSITION. A
// correct block shifted along by one scores as nearly right, which is what it is.
//
//   THE ALTERNATIVE WAS EXACT-POSITION SCORING — the count of items sitting at their target
//   index, over `n` — AND IT IS REJECTED RATHER THAN OVERLOOKED. It is the easiest of the
//   three to implement and to explain, and it is pedagogically the worst of them: a learner
//   who has understood the sequence perfectly and has merely put the first item last scores
//   ZERO, because a rotation displaces every index. That is not a harsher grade of the same
//   judgement, it is a different judgement, and it is the wrong one. It also punishes exactly
//   the learner who is closest to being right, which inverts what a partial-credit score is
//   for. `test/score.test.js` runs an inline exact-position scorer over the same arrangement
//   and asserts the two disagree, so a later simplification cannot quietly turn this into
//   position matching while every named test still passes.
//
//   THE THIRD CANDIDATE WAS LONGEST INCREASING SUBSEQUENCE — the length of the longest
//   correctly-ordered run, over `n` — AND IT IS ALSO REJECTED. It behaves reasonably: it
//   rewards a correct spine with a few items misplaced around it. What it cannot do is be
//   explained. Neither a learner asking why they scored what they scored, nor an author
//   deciding whether the number is fair, can be told "the longest subsequence of your
//   arrangement that was in the right relative order was four of six" and do anything with
//   it. A score nobody can account for is a score nobody should have to accept.
//
// THE THIRD REASON IS THE ONE THAT SETTLES IT: THIS IS THE EDIT DISTANCE OF THE OPERATION THE
// LEARNER PERFORMS. Kendall tau distance is the minimum number of ADJACENT SWAPS that turns
// one arrangement into the other, and an adjacent swap is precisely what the reorder keyboard
// pattern exposes — a move command that lifts one item past its neighbour. The score
// therefore counts the same operation the learner is doing, so "you were three moves away"
// is both what the number says and what the learner would have had to do. That property is
// what makes the score explicable to a learner and to an author without either of them being
// taught any arithmetic.
//
// ── WHAT THIS MODULE DOES NOT DO ──
//
// IT DOES NOT JUDGE COMPLETENESS, AND THE OMISSION IS DELIBERATE RATHER THAN AN OVERSIGHT.
// An arrangement naming only some of the content's items is scored on the items it names.
// Making incompleteness cost something would require deciding how an item the learner never
// placed ranks against the ones they did, and there is no answer to that which is not an
// inference about what they meant. Both parties that can actually SEE an incomplete
// arrangement already refuse it: `src/state.js` discards a stored record that omits an item,
// whole, rather than restoring a partial order; and the element renders every item, so a
// learner cannot submit a list with a gap in it. An incomplete arrangement reaching this
// function has come by a route that passed neither, and inventing a penalty here would be
// this module guessing on behalf of two others that declined to.
//
// IT PRODUCES NO COMPLETION FLAG. `TELEMETRY-013` carries `score` and `complete` as two
// payload members, `TELEMETRY-014` makes a host treat them as independent dimensions, and
// `TELEMETRY-015` forbids collapsing them into one status anywhere in the neutral stream.
// Incomplete-and-scored-0.6 is a learner still working and doing reasonably;
// incomplete-and-scored-0 is a learner who has not started. A function returning both would
// be one refactor away from returning the collapse.
//
// The unit interval is the whole output vocabulary, as `TELEMETRY-013` requires. Percentages,
// points and marks-out-of-N are an adapter's business, at the last possible moment, against a
// target it knows.

/**
 * The tolerance interior scores are to be compared with, and the arithmetic that chose it.
 *
 * THE ENDPOINTS ARE EXACT AND ARE TO BE COMPARED BY IDENTITY. A perfect arrangement has zero
 * inversions, so the score is `1 − 0`, which is exactly `1` with no floating-point residue. A
 * fully reversed one has exactly `n(n−1)/2` inversions, so the score is `1 − 1`, which is a
 * positive zero. Comparing either of those with a tolerance would accept `0.9999999` as a
 * perfect answer, and the difference between a learner who got it entirely right and one who
 * did not is the whole of what an endpoint means.
 *
 * INTERIOR VALUES ARE ORDINARY QUOTIENTS OF SMALL INTEGERS — `1 − k/D` for an integer `k` and
 * a `D` of `n(n−1)/2` — AND ARE TO BE COMPARED WITH THIS TOLERANCE RATHER THAN BY IDENTITY.
 * Five sixths is not representable in binary and asserting it by identity asserts a property
 * of IEEE-754 rather than a property of this formula.
 *
 * `1e-9` is not a round number picked for looking careful; it sits in a gap that is four
 * orders of magnitude wide at the worst list length anybody will author. Below it: the error
 * in `1 − k/D` is a couple of units in the last place, about `4.4e-16`, so the tolerance has
 * roughly seven orders of magnitude of headroom over the noise it is absorbing. Above it: the
 * SMALLEST gap between two genuinely different scores is `1/D`, and even at a hundred items —
 * a list nobody could reorder and no author would write — `D` is `4950` and `1/D` is about
 * `2.0e-4`. So this tolerance cannot merge two distinct scores at any size this widget will
 * ever see, which is the only thing a scoring tolerance must never do.
 */
export const SCORE_TOLERANCE = 1e-9;

/**
 * The target order as a lookup from item identifier to position.
 *
 * Built once per call and thrown away, on `widgets/mcq/src/score.js`'s reasoning: a `Map`
 * rather than an object literal because the keys come from authored content, and an object
 * would resolve `constructor` and `toString` to something inherited, so a membership test
 * would answer `true` for a key nobody wrote.
 *
 * A NON-ARRAY TARGET RETURNS AN EMPTY INDEX RATHER THAN THROWING, and a member that is not a
 * non-empty string is skipped. Content reaches a renderer by routes that never passed the
 * install gate, and a `TypeError` propagating out of a score line is a worse failure than a
 * score of zero.
 *
 * A REPEATED IDENTIFIER IN THE TARGET KEEPS ITS FIRST POSITION AND THE REPEAT IS DROPPED, and
 * this is where the rule differs from the MCQ's index, which resolves a duplicate
 * last-writer-wins. There, an identifier maps to a boolean and the choice between the two
 * writers is arbitrary and harmless. Here it maps to a POSITION, and one identifier cannot
 * occupy two of them — taking the last would silently renumber every item between the two
 * occurrences. Positions are assigned from the size of the index rather than from the loop
 * counter for the same reason: they stay contiguous `0 … n−1` however many members were
 * skipped, so `n(n−1)/2` below is the real maximum rather than one computed against gaps.
 *
 * @param {unknown} targetIds The content's item identifiers, in the order the author intends.
 * @returns {Map<string, number>}
 */
function indexTarget(targetIds) {
  const index = new Map();
  if (!Array.isArray(targetIds)) return index;

  for (const id of targetIds) {
    if (typeof id !== 'string' || id.length === 0) continue;
    if (index.has(id)) continue;
    index.set(id, index.size);
  }
  return index;
}

/**
 * What an arrangement is worth, in the unit interval.
 *
 * One minus the number of pairs the learner placed in the wrong relative order, over the most
 * pairs that could be wrong. Equivalently: one minus the fraction of the adjacent swaps that
 * separate this arrangement from the target. See this module's header for why this model and
 * not the two that were rejected.
 *
 * **The endpoints are exact and the interior is not.** A perfect arrangement scores exactly
 * `1`; a fully reversed one scores exactly positive `0`. Everything between is `1 − k/D` for
 * small integers and should be compared against {@link SCORE_TOLERANCE} rather than by
 * identity.
 *
 * **An identifier that names no item is ignored rather than penalised**, and the reason is
 * transcribed from the MCQ's codec because it is the same reason. Such an identifier cannot
 * arrive from this widget's own state module, which discards a whole record naming an item the
 * content no longer has; ignoring it here means an ungated route cannot make a learner's score
 * depend on a string the content does not contain. A member that is not a string at all is
 * ignored on the same terms.
 *
 * **A repeated identifier counts once, and the first occurrence is the one that counts.** An
 * arrangement is a permutation; a list with a repeat in it did not come from a reorder
 * control, and there is no reading of it in which one item occupies two positions. Taking the
 * first rather than the last is the choice that leaves every other item where the learner put
 * it — dropping the earlier occurrence would shift everything between the two.
 *
 * **Fewer than two recognisable items scores zero rather than dividing by zero.** With `n < 2`
 * the denominator `n(n−1)/2` is zero, and the quotient would be `NaN` — or, worse, `0/0`
 * quietly rendered as a blank in a score line. The value returned is argued rather than
 * inherited from the arithmetic:
 *
 *   The configuration is a schema violation. A list of fewer than two items has no order to
 *   get right, so the form schema's `minItems` refuses it at author time and at render time,
 *   and this branch is unreachable through the install gate. It exists for the ungated route
 *   only, and on the ungated route the choice is between handing out free full marks and
 *   handing out none. FREE FULL MARKS IS THE WORSE FAILURE, and it is worse for a reason that
 *   has nothing to do with strictness: a learner scoring `1` on a broken question and a
 *   learner scoring `1` on a correct one are INDISTINGUISHABLE in a gradebook, so the defect
 *   is invisible to everybody who could fix it. A zero is visible. It is also the value the
 *   MCQ's codec returns for its own degenerate configuration, for the same reasoning, and two
 *   widgets answering the same question two different ways would be the thing that needed
 *   arguing.
 *
 * @param {unknown} arrangedIds The item identifiers in the order the learner arranged them.
 * @param {unknown} targetIds The content's item identifiers, in the order the author intends.
 * @returns {number} A value in the unit interval, inclusive at both ends.
 */
export function scoreArrangement(arrangedIds, targetIds) {
  const positions = indexTarget(targetIds);

  // The learner's arrangement, reduced to the target positions it actually names. Everything
  // the guards drop is dropped HERE, before any counting, so the arithmetic below never sees
  // a value it has to reason about.
  const ranks = [];
  if (Array.isArray(arrangedIds)) {
    const seen = new Set();
    for (const id of arrangedIds) {
      if (typeof id !== 'string') continue;
      if (seen.has(id)) continue;
      seen.add(id);
      const rank = positions.get(id);
      if (rank === undefined) continue;
      ranks.push(rank);
    }
  }

  const n = ranks.length;
  if (n < 2) return 0;

  const maxInversions = (n * (n - 1)) / 2;

  // The naive O(n²) count, deliberately. A merge-sort count is O(n log n) and is the right
  // answer at a scale this widget will never reach: at fifty items — already far past what a
  // learner can reorder — this loop runs 1225 comparisons, which is nothing, and it is
  // readable by somebody checking the model against its definition. That readability is worth
  // more here than the asymptotics, because this file is one a third-party implementer is
  // expected to read.
  let inversions = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if (ranks[i] > ranks[j]) inversions += 1;
    }
  }

  // `1 − k/D`, and both endpoints fall out of it exactly: `k = 0` gives `1 − 0`, and `k = D`
  // gives `1 − 1`, which is a positive zero. No floor and no clamp is needed, because `k` can
  // never exceed `D` — that is what `D` is.
  return 1 - inversions / maxInversions;
}
