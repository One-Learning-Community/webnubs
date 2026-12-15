// The order a learner put the items in, and nothing else.
//
// WHAT THE RECORD CARRIES: A VERSION STAMP AND AN ORDERED ARRAY OF ITEM IDENTIFIERS. That is
// the whole of it. The four things it deliberately does NOT carry are each the thing somebody
// will eventually add, so each is named here:
//
//   1. NOT THE ITEM LABELS. The items are authored content the host already has. A record that
//      carried them would scale with the author's prose, so the same question would fit in one
//      deployment and not in another purely because somebody wrote longer labels — and worse,
//      a stale copy would outlive the author's edit: a learner returning after an item was
//      reworded would be restored against the list as it WAS, silently, with no way for
//      anybody to tell that from the list as it is.
//   2. NOT THE TARGET ORDER. That is the author's answer, not the learner's, and it belongs to
//      the content at a version. A record carrying it would let a stale copy of the answer key
//      outlive the author's edit — so a learner returning after the author corrected the
//      sequence would be graded against the sequence the author repudiated, and the report
//      would look exactly like a report of the corrected one. It is also learner state
//      carrying a fact only the content should know, which is a copy of the answer key sitting
//      in a store the widget does not own.
//   3. NOT A TIMESTAMP. It is the field that looks free and is not: a widget that recorded when
//      a learner answered has recorded a fact about a person, in a store the widget does not
//      own, under a key it does not control, with no retention policy anywhere near it.
//      `TELEMETRY-022` keeps identity on the host side for the telemetry stream and the same
//      reasoning applies here with more force, because state persists and events do not.
//   4. NOT THE SCORE. It is derivable from this array and the content's order, so keeping it
//      costs bytes and buys a value that can DISAGREE with the arrangement it came from —
//      which is `spec/protocol/06-state.md` §8's third habit, applied. A stored score that
//      contradicts the stored arrangement is a support conversation nobody can win.
//
// ── THE DISCARD RULE, AND THE ONE CLAUSE THE SIBLING CODECS DO NOT NEED ──
//
// `STATE-003` (unrecognised version), `STATE-004` (uninterpretable structure) and `STATE-005`
// (no partial adoption, no repair, no inference) are one rule with three entry points, and
// `STATE-006` makes the discard reportable.
//
// AN ARRANGEMENT IS A PERMUTATION, SO IT CAN BE WRONG IN MORE WAYS THAN A SINGLE INDEX CAN.
// The Rating's codec has one bad case — a point the content no longer has. This one has four,
// and every one of them resolves the same way:
//
//   * IT NAMES AN ITEM THE CONTENT NO LONGER HAS. The author deleted a step.
//   * IT OMITS AN ITEM THE CONTENT DOES HAVE. The author added one.
//   * IT REPEATS AN IDENTIFIER. Nothing a reorder control can produce, so the record did not
//     come from this widget.
//   * IT IS THE WRONG LENGTH. Which is not a fifth case: with every member distinct and known,
//     the arrangement can be no longer than the content's list, and it is shorter exactly when
//     something is missing. Wrong length is therefore always one of the three above, and it is
//     named in the reasons as none of them. That derivation is written down rather than left
//     implicit, because a reason nobody can reach is worse than no reason at all — it puts a
//     branch in an operator's mental model of this codec that the codec does not have.
//
// EVERY ONE OF THEM DISCARDS WHOLE. A half-reconciled arrangement — the stored order with the
// deleted item dropped out of it, or with the new item pushed onto the end — IS AN ORDER THE
// LEARNER DID NOT CHOOSE, and on screen it is indistinguishable from one they did. That is the
// case where the wrong answer is friendly: dropping one item from a stored order looks like
// tidying up and silently rewrites the learner's answer to a question whose answer IS an order.
// Nobody is told. Neither the learner nor anybody they ask can tell it apart from what they
// actually did. `STATE-005` says discard, and discarding is VISIBLE — the learner sees an
// unarranged list and knows something was lost. Between a failure a learner can see and one
// nobody can see, this project takes the visible one every time.
//
//   THERE IS NO REPAIR LOOP AND NO CLAMP IN THIS FILE, AND THE ABSENCES ARE GREPPED FOR.
//   `Math.min` and `Math.max` appear nowhere. Neither does any splice, any filter that drops a
//   member and keeps going, any push of a missing item onto either end, and any nearest-match
//   over identifiers. There is no arithmetic in this module at all beyond comparing two
//   lengths: an arrangement either is a permutation of the current items or it is not, and
//   that is a pair of set comparisons.
//
// A CLEAN START IS AN UNARRANGED LIST, AND EVERY RETURN CARRIES ONE. `decodeState` never throws
// and never returns a shape a caller has to remember to branch on before it is safe to use:
// `value` is always present, and on every discard it is `null`, which is what the element
// renders as the content's own order with nothing restored over it. The `discarded` flag and
// the `reason` are what the caller reports to the host under `STATE-006` — a report, not an
// error, because discarding an unreadable record is the CONFORMANT behaviour and a host trained
// to treat the report as a fault will train its operators to ignore it.
//
// ── SIZE: MEASURED, AND MEASURED SOMEWHERE ELSE ──
//
// THIS MODULE MEASURES NOTHING, on the MCQ's, the Rating's and the Short Answer's reasoning: a
// widget that measured its own state is a widget one step away from trimming it to fit, and
// trimming is forbidden outright. `STATE-008` fixes the unit as encoded bytes, `STATE-011`
// forbids a host refusing what its store has room for, and `STATE-014` puts measurement and
// refusal on the host — the only party that can see the whole attempt. What this module
// contributes is to stay small. `test/state.test.js` is where the measuring happens, from
// outside.
//
// WHETHER THE LIST NEEDS A `maxItems`, ANSWERED WITH THE ARITHMETIC RATHER THAN A ROUND NUMBER.
// The record is a 14-byte envelope — `{"v":1,"o":[]}` — plus `L + 3` bytes per item, where `L`
// is the identifier's encoded length and the 3 is two quotes and a comma. Measured against
// `spec/protocol/06-state.md` §5's 4096-byte whole-attempt total:
//
//   * At a 12-character identifier: 15 bytes an item. 272 items fit the WHOLE budget; the
//     273rd is the first the host could refuse.
//   * At a 19-character identifier — the size §8's own example implies — 22 bytes an item. 185
//     fit; 186 is the first refused.
//   * Against a quarter of the budget, which is the honest figure for a page carrying several
//     widgets plus the host's bookkeeping: 67 items and 45 items respectively.
//   * §8 estimates a dozen items at roughly 500 bytes as identifier PAIRS. A dozen here costs
//     277 bytes at the same identifier size, because this record is one permutation rather than
//     a mapping, so the specification's figure is a ceiling this shape sits comfortably under.
//
// **NO `maxItems` IS IMPOSED, AND THE REASON IS NOT THAT THE NUMBERS ARE COMFORTABLE.** It is
// that a count cap would constrain the wrong variable. Neither this widget's schema nor any
// sibling's puts a `maxLength` on an identifier, so this record's cost is per CHARACTER and not
// per item: twelve items with 300-character identifiers cost 3,649 bytes, and two hundred items
// with 8-character ones cost 2,213. A `maxItems` of twenty permits the first and refuses the
// second — precisely backwards. The count that the budget does bound, 45 at the most
// conservative reading, is far past the point where a reorder stops being an interaction a
// learner can complete, so the binding constraint here is the INTERACTION and its limit is not
// a number this module can compute. This widget's form schema therefore states `minItems: 2` and no upper
// bound; `minItems` is a statement about MEANING — a list of fewer than two items has no order
// to get right, which is the same fact `src/score.js`'s degenerate branch answers — and not a
// statement about bytes.
//
// No imports. Everything here is `JSON` plus comparison.

/**
 * This record shape's version, independent of the content schema version and of every package's
 * semver.
 *
 * The two version lines answer different questions and tying them together breaks both. The
 * content schema version says what an AUTHOR wrote; this says what a LEARNER's stored answer
 * looks like. An author can migrate a question through three schema versions without this shape
 * moving at all.
 *
 * A monotonic integer starting at one. Bumping it discards every record in the field, so the
 * alternative is worth naming: a widget wanting continuity across a shape change keeps reading
 * and writing the old version until the old shape is genuinely gone. The stamp exists so that
 * decision is made rather than made by accident.
 */
export const STATE_VERSION = 1;

/**
 * The two keys, with their meanings, and the closed set the decoder allows.
 *
 * One character each. The MCQ's codec measured the verbose-key alternative at 64% more bytes
 * for the same information, and on this record the saving compounds once per item rather than
 * once per record. The meanings are written down HERE and nowhere else, so there is no second
 * copy to drift.
 *
 *   `v` — the version stamp, {@link STATE_VERSION}.
 *   `o` — the arrangement: the item identifiers in the order the learner put them, exactly as
 *         the author wrote them in the content. Identifiers rather than indices, because an
 *         index changes when an author inserts an item and a record keyed on one silently
 *         re-attributes a learner's answer to a different item. Taken whole rather than
 *         normalised: an identifier the author capitalised differently from how somebody
 *         expected is still the author's identifier, and case-folding it here would make the
 *         record agree with a list that does not exist.
 *
 * @type {ReadonlyArray<string>}
 */
const RECORD_KEYS = Object.freeze(['v', 'o']);

/**
 * What an unarranged question restores to.
 *
 * Named rather than written as a literal at seven return sites, because "nothing restored" is a
 * decision and a bare `null` at a return is a value somebody can change one of. It is `null`
 * rather than an empty array so it cannot be mistaken for an arrangement of no items, and
 * rather than `undefined` so the discriminated result survives `JSON.stringify` in a diagnostic
 * — a caller printing a discard result should see the arrangement was cleared, not see the key
 * vanish.
 */
const NO_ARRANGEMENT = null;

/**
 * Why a record was discarded. A closed set, because the caller reports it to the host and a
 * free-form string would make two reports of one failure look like two failures.
 *
 *   `not-a-record`         — what came back is not a record at all: a string, a number, an
 *                            array, `null`, nothing. It names the FACT rather than a format,
 *                            because the format is not this module's business — the host
 *                            encodes and the adapter parses, and what arrives here is whatever
 *                            came out of that.
 *   `unrecognised-version` — `STATE-003`: a version stamp this widget does not know.
 *   `uninterpretable`      — `STATE-004`: a recognised version whose structure does not fit,
 *                            including an unknown key, an `o` that is not an array, and a
 *                            member that is not a usable string.
 *   `duplicate-item`       — the arrangement names one identifier twice. Not something a
 *                            reorder control can produce, so the record did not come from this
 *                            widget.
 *   `unknown-item`         — the arrangement names an item the content no longer has. Given its
 *                            own name because it is the one an AUTHOR'S EDIT causes and the one
 *                            a support conversation is about, and because its friendly wrong
 *                            answer — dropping the item and keeping the rest — is the specific
 *                            repair this codec refuses.
 *   `missing-item`         — the arrangement omits an item the content does have. The other
 *                            half of an author's edit, and the other friendly wrong answer:
 *                            appending the new item to one end is a position the learner never
 *                            chose, presented as one they did.
 *
 * THERE IS NO `wrong-length`. See this file's header: with every member distinct and known, a
 * length that differs from the content's is `missing-item` and can be nothing else.
 *
 * @type {ReadonlyArray<string>}
 */
const DISCARD_REASONS = Object.freeze([
  'not-a-record',
  'unrecognised-version',
  'uninterpretable',
  'duplicate-item',
  'unknown-item',
  'missing-item',
]);

/**
 * The discard result: an unarranged list, and why.
 *
 * `restored` and `discarded` are BOTH always present and are always opposites, and `value` is
 * present on both outcomes. A result discriminated by the presence of a key would be
 * discriminated by `result.value === undefined` at the first call site somebody writes in a
 * hurry, and that test is also true of a value that failed to be assigned.
 *
 * @param {string} reason One of {@link DISCARD_REASONS}.
 * @returns {{restored: false, discarded: true, value: null, reason: string}}
 */
function discard(reason) {
  // The closed set is ENFORCED here rather than merely listed above. A reason outside it would
  // render as nothing at exactly the moment somebody is trying to find out what happened to a
  // learner's attempt, so an unlisted one falls back to the general reason, which is always
  // true of every discard.
  const listed = DISCARD_REASONS.includes(reason) ? reason : 'uninterpretable';
  return Object.freeze({
    restored: false,
    discarded: true,
    value: NO_ARRANGEMENT,
    reason: listed,
  });
}

/**
 * The restore result.
 *
 * The arrangement is frozen and is a fresh array rather than the one inside the stored record,
 * so a caller cannot mutate its way back into the record it came from.
 *
 * @param {ReadonlyArray<string>} value The arrangement, in the learner's order.
 * @returns {{restored: true, discarded: false, value: ReadonlyArray<string>, reason: null}}
 */
function restore(value) {
  return Object.freeze({
    restored: true,
    discarded: false,
    value: Object.freeze([...value]),
    reason: null,
  });
}

/**
 * Build the learner's arrangement as the RECORD that crosses the boundary.
 *
 * THE OUTPUT IS A VALUE, NOT A STRING. `DeclarableServiceCalls.writeState(scope, value)` takes a
 * JSON value and the host performs the only encoding on the write path. The MCQ's codec carries
 * the full account of what happened when a widget stringified first: three participants
 * measured three different strings and none of them measured what was stored. This module was
 * written after that, so it never had the bug — but it would be one `JSON.stringify` away from
 * it, and that is why the note is here rather than only there.
 *
 * THIS THROWS ON A MALFORMED ARRANGEMENT WHILE {@link decodeState} DISCARDS ON A MALFORMED
 * RECORD, AND THE ASYMMETRY IS DELIBERATE. The identifiers come from this widget's own code —
 * they were read off the items the widget itself rendered — so a bad one is a programming error
 * that should surface at the developer who wrote it. A bad record comes from storage, so it is a
 * learner's Tuesday and must not take the page out.
 *
 * The content's item list is not a parameter. Encoding cannot name an absent item: the caller is
 * reporting an order the learner just arranged, and a widget that could not name which items it
 * had rendered has a larger problem than this function. Membership is decided on the way IN,
 * against the list as it exists at restore time, which is the only moment the question has an
 * answer.
 *
 * @param {ReadonlyArray<string>} arrangedIds The item identifiers in the learner's order.
 * @returns {{v: number, o: string[]}} The record, ready to be encoded once, by the host.
 * @throws {TypeError} When the arrangement is not one this widget could have produced.
 */
export function encodeStateValue(arrangedIds) {
  if (!Array.isArray(arrangedIds) || arrangedIds.length === 0) {
    throw new TypeError(
      'encodeStateValue expects the learner’s arrangement as a non-empty array of item identifiers.',
    );
  }
  for (const id of arrangedIds) {
    if (typeof id !== 'string' || id === '') {
      throw new TypeError(
        'encodeStateValue expects every item identifier in the arrangement to be a non-empty string.',
      );
    }
  }
  // Copied rather than referenced, so the record cannot change under the caller between being
  // built and being written.
  return { v: STATE_VERSION, o: [...arrangedIds] };
}

/**
 * Measure what the arrangement costs: the record, encoded exactly as the host will encode it.
 *
 * THIS IS THE MEASUREMENT FUNCTION AND NOT THE BOUNDARY FUNCTION. Nothing on the write path
 * calls it — {@link encodeStateValue} is what the element hands to `writeState`. What this is
 * for is the question "what does this shape cost", asked by `test/state.test.js` from outside
 * the module, which is where the header says measuring belongs.
 *
 * IT IS DEFINED AS THE STRINGIFY OF {@link encodeStateValue} RATHER THAN REIMPLEMENTING THE
 * SHAPE, and that definition is the point: a measurement function carrying its own copy of the
 * shape agrees with the stored bytes on the day it is written and drifts silently afterwards.
 *
 * @param {ReadonlyArray<string>} arrangedIds The item identifiers in the learner's order.
 * @returns {string} The record as the host will encode it — the bytes that get stored.
 * @throws {TypeError} When the arrangement is not one this widget could have produced.
 */
export function encodeState(arrangedIds) {
  return JSON.stringify(encodeStateValue(arrangedIds));
}

/**
 * Read a stored arrangement back, or say why it was discarded — and either way, hand back
 * something the element can render.
 *
 * THE CURRENT ITEM IDENTIFIERS ARE A PARAMETER SO THE PERMUTATION QUESTION IS DECIDABLE HERE.
 * The alternative is a codec that returns an array and an element that checks it, which is the
 * arrangement where the repair gets written: the check lands in rendering code, where "just drop
 * the ones that are gone and append the new ones" is three lines and looks like defensiveness.
 * Inside the codec the question is "is this record a permutation of the list that exists now",
 * and the answer to that is a discard.
 *
 * THE RECORD IS NEVER SPREAD, MERGED OR ASSIGNED FROM. Values are read out of it by the two
 * literal keys this module names, into a fresh frozen result, and a membership test over the
 * closed key set precedes every read — so a key like `__proto__` is refused as an unknown key
 * before anything reads it. This is the ordering `packages/widget-base/src/grant.js`
 * established; do not "simplify" it.
 *
 * NO REPAIR, NO CLAMP, NO PARTIAL ADOPTION. See this file's header for the four ways a stored
 * permutation can be wrong and why all four end the same way.
 *
 * @param {unknown} record The stored record, exactly as the host handed it back — a parsed
 *   value, not text.
 * @param {unknown} itemIds The CURRENT content's item identifiers. An arrangement is
 *   interpretable only against the items that exist now.
 * @returns {{restored: true, discarded: false, value: ReadonlyArray<string>, reason: null}
 *   |{restored: false, discarded: true, value: null, reason: string}}
 */
export function decodeState(record, itemIds) {
  // `typeof === 'object'` rather than `instanceof Object`: an adapter may hand over values taken
  // off a null-prototype map, and a guard that consulted the prototype chain would refuse a
  // perfectly good record for a reason that has nothing to do with its contents.
  if (record === null || typeof record !== 'object' || Array.isArray(record)) {
    return discard('not-a-record');
  }

  // AN UNRECOGNISED KEY IS AN UNINTERPRETABLE STRUCTURE RATHER THAN A FIELD TO IGNORE. Ignoring
  // it is how a record written by a newer shape gets half-adopted at the old version — the keys
  // the old widget knows are read, the ones carrying the new meaning are dropped, and nothing
  // says the meaning changed. That is the partial adoption `STATE-005` forbids, arriving through
  // the door marked "be liberal in what you accept".
  const keys = Object.keys(record);
  if (!keys.every((key) => RECORD_KEYS.includes(key))) return discard('uninterpretable');

  // `STATE-003` FIRST, because a version this widget does not recognise says nothing about
  // whether the payload beneath it is well formed — and looking at it anyway is the first step of
  // the guessing this refuses to do.
  if (record.v !== STATE_VERSION) return discard('unrecognised-version');

  const arrangement = record.o;
  if (!Array.isArray(arrangement) || arrangement.length === 0) return discard('uninterpretable');
  if (!arrangement.every((id) => typeof id === 'string' && id !== '')) {
    return discard('uninterpretable');
  }

  // The current list, as a set. A `Set` rather than an object for the reason the MCQ's index
  // gives: the keys are authored strings, and an object would answer a membership test `true`
  // for `constructor`. An `itemIds` that is not a usable list is treated as a question with no
  // items rather than as permission — an unconfigured or invalid question has no arrangement to
  // restore to, and inventing one would be the inference `STATE-005` forbids.
  const known = new Set(
    Array.isArray(itemIds) ? itemIds.filter((id) => typeof id === 'string') : [],
  );

  // The three permutation failures, in the order that makes each report the most specific true
  // thing. Duplicates first: a repeat inside the arrangement is a statement about the record
  // alone and does not depend on the content at all, so reporting it as a missing item — which
  // is what a length comparison would do — would send an operator looking at the author's edits
  // for a defect that is not there.
  const seen = new Set();
  for (const id of arrangement) {
    if (seen.has(id)) return discard('duplicate-item');
    seen.add(id);
  }

  for (const id of arrangement) {
    if (!known.has(id)) return discard('unknown-item');
  }

  // Every member is distinct and present in the content, so the arrangement can be no longer
  // than the content's list, and it is shorter exactly when something the content has is absent
  // from it. One length comparison decides that, and it is the only arithmetic in this file.
  if (seen.size !== known.size) return discard('missing-item');

  return restore(arrangement);
}
