// Feedback bands: authored thresholds in, half-open intervals out.
//
// D-10 asks for exhaustiveness and non-overlap "enforced by the schema", and JSON Schema
// 2020-12 cannot express a cross-item coverage constraint. The answer is not a fifth
// constraint checker — `packages/content-validate/src/constraints/index.js` states in
// capitals that a fifth checker is a SPECIFICATION MINOR rather than an edit to that file —
// it is to CHANGE WHAT CAN BE WRITTEN DOWN.
//
// A band authors only its lower bound. There is no upper bound to author, and
// `additionalProperties: false` on the item makes writing one a refusal rather than a field
// nobody reads. This module derives band *i*'s upper bound from band *i+1*'s lower bound and
// closes the last band at one inclusive. A GAP AND AN OVERLAP ARE THEREFORE BOTH
// UNREPRESENTABLE, not validated: there is no second number that could disagree with the
// first. That is a stronger guarantee than a checker, because a checker can be wrong and a
// shape cannot.
//
// THE ONE RESIDUAL CASE, AND WHY IT IS THE BENIGN ONE. Two bands sharing the same lower
// bound survives the shape. JSON Schema has no uniqueness-by-property keyword — `uniqueItems`
// compares whole items, so two bands with the same lower bound and different copy are
// distinct to it — and the schema already narrows the residual further with
// `maxContains: 1` on the zero band, so only a duplicated NON-ZERO bound reaches here. It is
// detected below and signalled with a named error, and the caller takes UI-SPEC's E5
// defensive path: the score line and the verdict render, the author's band copy does not, and
// a diagnostic is logged. Nothing a learner needs disappears.
//
// ONE RESIDUAL CHECK IS A MUCH SMALLER SURFACE THAN A BESPOKE COVERAGE VALIDATOR, AND IT IS
// THE CHECK WHOSE FAILURE IS BENIGN. Do not replace it with one. A coverage validator would
// have to be right about every band set anybody ever authors; this has to be right about one
// equality, and when it is wrong a learner still sees their score.
//
// No imports. The derivation is arithmetic over numbers the content supplied.

/**
 * Two bands were authored with the same lower bound.
 *
 * A named error rather than a boolean or a `null`, because the caller has to do something
 * specific with it — render score and verdict, suppress band copy, log a diagnostic — and a
 * falsy return is the shape that gets ignored at one of three call sites two years from now.
 *
 * It carries the duplicated bound and the two colliding bands IN THE ORDER THEY WERE
 * AUTHORED, because the diagnostic's reader is an author looking at a list in an editor. A
 * diagnostic that named them in sort order would send them to the wrong two rows whenever
 * the authored order and the sorted order differ.
 */
export class BandOverlapError extends Error {
  /**
   * @param {number} from The lower bound two bands share.
   * @param {ReadonlyArray<object>} bands The two colliding bands, in authored order.
   */
  constructor(from, bands) {
    super(`Two feedback bands share the lower bound ${from}.`);
    this.name = 'BandOverlapError';
    /** The duplicated lower bound. */
    this.from = from;
    /** The two colliding bands, in the order the author wrote them. */
    this.bands = Object.freeze([...bands]);
  }
}

/**
 * Whether a value is a lower bound this module can order.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function isBound(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Authored bands, sorted and given derived upper bounds.
 *
 * The sort is by lower bound and it is STABLE — two bands comparing equal keep the order the
 * author wrote them in. Stability is achieved by carrying each band's authored index and
 * breaking ties on it, rather than by relying on the runtime's sort being stable. Both are
 * true today; only one of them is visible to a reader of this file, and only one of them
 * survives somebody swapping the comparator for something that reads more cleverly.
 *
 * WHAT STABILITY IS OBSERVABLE IN, STATED PLAINLY BECAUSE IT IS NOT THE OBVIOUS THING: two
 * bands with equal lower bounds are REFUSED, so stability never decides which of them wins a
 * score. What it decides is the order the refusal names them in — and that diagnostic is read
 * by an author looking at a list of rows in an editor, who will look for the first-named one
 * first. An unstable tiebreak sends them to the wrong row.
 *
 * The derived upper bound of band *i* is band *i+1*'s lower bound, half-open. The last band
 * closes at one INCLUSIVE, because a perfect score has to land somewhere and there is no
 * band after it to fall into.
 *
 * A band whose lower bound is not a finite number is dropped rather than ordered. The schema
 * refuses it — `type: number`, `minimum: 0`, `exclusiveMaximum: 1` — so this is unreachable
 * through the install gate; dropping means an ungated route produces a smaller band set
 * rather than a set sorted against `NaN`, which is an ordering no comparator can make
 * meaningful.
 *
 * @param {ReadonlyArray<{from?: unknown, feedback?: unknown}>} authored The content's
 *   `feedbackBands` array. Only the lower bound is authored; there is no upper bound to pass.
 * @returns {ReadonlyArray<Readonly<{from: number, to: number, upperInclusive: boolean,
 *   feedback: unknown}>>} The bands in ascending order, each with a derived upper bound.
 * @throws {BandOverlapError} When two bands share a lower bound.
 */
export function deriveBands(authored) {
  if (!Array.isArray(authored)) return Object.freeze([]);

  const ordered = authored
    .map((band, index) => ({ band, index }))
    .filter(({ band }) => band !== null && typeof band === 'object' && isBound(band.from))
    // The authored index is the tiebreak, so equal lower bounds keep authored order without
    // that depending on the engine's sort. Replace this with `a.band.from - b.band.from`
    // alone and the property is still true by accident; replace it with anything that
    // reverses equal elements and the diagnostic starts naming the wrong row first.
    .sort((a, b) => a.band.from - b.band.from || a.index - b.index);

  for (let i = 1; i < ordered.length; i += 1) {
    // Adjacent equality is sufficient because the array is sorted: any duplicate pair is
    // adjacent after sorting, whatever the authored order was.
    if (ordered[i].band.from === ordered[i - 1].band.from) {
      // Named in AUTHORED order, which is what the author will scan. The two entries are
      // adjacent here in SORTED order, and the stable tiebreak above is exactly what makes
      // those the same order for a tied pair.
      throw new BandOverlapError(ordered[i].band.from, [ordered[i - 1].band, ordered[i].band]);
    }
  }

  return Object.freeze(
    ordered.map(({ band }, i) => {
      const isLast = i === ordered.length - 1;
      return Object.freeze({
        from: band.from,
        // THE UPPER BOUND IS NEVER READ FROM THE BAND. It is the next band's lower bound, or
        // one for the last band. This single line is what makes a gap unrepresentable.
        to: isLast ? 1 : ordered[i + 1].band.from,
        upperInclusive: isLast,
        feedback: band.feedback,
      });
    }),
  );
}

/**
 * The band a score falls in, or the absent result.
 *
 * Half-open throughout — a score equal to a band's lower bound is IN that band and a score
 * equal to its upper bound is in the NEXT one — except at the top, where the last band is
 * closed so a perfect score lands somewhere.
 *
 * The bounds are checked before the array is indexed, which is the discipline
 * `packages/studio-editor/src/markdown-preview.js` applies to its heading table and
 * `packages/widget-base/src/grant.js` established: the number deciding the index arrives from
 * content, so the test that it is a number this module can use comes first and the index
 * comes second. Here that means a non-finite score, a score outside the unit interval, and a
 * band list that is not a list all return absent rather than reaching a comparison.
 *
 * Returns `null` rather than throwing. A score with no band is not an error a widget should
 * propagate — under a schema-conformant band set it cannot happen, and under any other the
 * caller's answer is the same as for a duplicated bound: render the score and the verdict
 * without the author's copy.
 *
 * @param {ReadonlyArray<{from: number, to: number, upperInclusive: boolean}>} bands The
 *   output of {@link deriveBands}.
 * @param {number} score A value in the unit interval.
 * @returns {object|null} The single band containing the score, or `null`.
 */
export function selectBand(bands, score) {
  if (!Array.isArray(bands) || bands.length === 0) return null;
  if (typeof score !== 'number' || !Number.isFinite(score)) return null;
  if (score < 0 || score > 1) return null;

  for (let i = 0; i < bands.length; i += 1) {
    const band = bands[i];
    if (band === null || typeof band !== 'object') continue;
    if (!isBound(band.from) || !isBound(band.to)) continue;
    if (score < band.from) continue;
    if (band.upperInclusive === true ? score <= band.to : score < band.to) return band;
  }
  return null;
}
