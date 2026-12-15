// The point a learner chose, and nothing else.
//
// WHAT THE RECORD CARRIES: A VERSION STAMP AND THE CHOSEN POINT'S IDENTIFIER. That is the
// whole of it. The four things it deliberately does NOT carry are each the thing somebody will
// eventually add, so each is named here:
//
//   1. NOT THE SCALE. The points are authored content the host already has. A record that
//      carried them would scale with the author's prose, so the same question would fit in one
//      deployment and not in another purely because somebody wrote longer labels — and worse,
//      a stale copy would outlive the author's edit: a learner returning after a point was
//      renamed would be restored against the scale as it WAS, silently, with no way for
//      anybody to tell that from the scale as it is. The content is the content, and it is
//      read from the content.
//   2. NOT THE PROMPT. Same argument, one level up, and with the same failure mode. The
//      question a learner answered is a fact about the CONTENT at a version, which is what
//      content versioning is for; putting it in learner state makes every learner carry their
//      own private copy of the author's work.
//   3. NOT A TIMESTAMP. It is the field that looks free and is not: a widget that recorded
//      when a learner answered has recorded a fact about a person, in a store the widget does
//      not own, under a key it does not control, with no retention policy anywhere near it.
//      `TELEMETRY-022` keeps identity on the host side for the telemetry stream and the same
//      reasoning applies here with more force, because state persists and events do not.
//   4. NOT THE POSITION OF THE CHOSEN POINT. An index is smaller than an identifier and it is
//      the wrong thing: an index changes when an author inserts a point, so a record keyed on
//      one silently re-attributes a learner's answer to a different point. The form schema's
//      `id` comment makes the same argument for the telemetry payload, and this is the same
//      datum stored rather than sent.
//
// THE SIZE IS CONSTANT IN THE SCALE, WHICH IS WHY THE BUDGET QUESTION NEVER ARISES. §6.1 of
// `spec/protocol/06-state.md` makes the budget a WHOLE-ATTEMPT total shared by every widget on
// the page plus the host's own bookkeeping, and `STATE-013` makes the host the allocator. A
// fifty-point scale costs exactly what a two-point one costs at the same answer, because what
// is stored is one identifier either way.
//
// THIS MODULE DELIBERATELY DOES NOT IMPORT THE MEASUREMENT HELPER, on the MCQ's and the
// Flashcard's reasoning: a widget that measured its own state is a widget one step away from
// trimming it to fit, and trimming is forbidden outright. `STATE-008` fixes the unit,
// `STATE-011` forbids a host refusing what its store has room for, and `STATE-014` puts
// measurement and refusal on the host — the only party that can see the whole attempt. What
// this module contributes is to stay small. `test/state.test.js` is where the measuring
// happens, from outside.
//
// DISCARD IS WHOLE AND IT IS NEVER A CLAMP, A SNAP OR A REPAIR. `STATE-003` (unrecognised
// version), `STATE-004` (uninterpretable structure) and `STATE-005` (no partial adoption, no
// repair, no inference) are one rule with three entry points, and `STATE-006` makes the
// discard reportable.
//
//   THE CASE THAT MATTERS MOST HERE IS THE POINT THE CONTENT NO LONGER HAS, because it is the
//   one where the wrong answer is friendly. An author replaces a five-point agreement scale
//   with a three-point one; a learner returns holding `agree-strong`. Snapping to the nearest
//   surviving point — `agree` — looks like a courtesy and IS A CHANGED ANSWER: the learner is
//   shown, and the report records, an answer they did not give. Nobody is told. Neither the
//   learner nor anybody they ask can tell that apart from what they actually chose, and on
//   this widget the stored value IS the datum the whole thing exists to collect, so the
//   corruption is of the primary record rather than of a position in one. `STATE-005` says
//   discard, and discarding is VISIBLE — the learner sees an unanswered question and knows
//   something was lost. Between a failure a learner can see and one nobody can see, this
//   project takes the visible one every time.
//
//   `Math.min` AND `Math.max` APPEAR NOWHERE IN THIS FILE and their absence is grepped for.
//   Neither does any nearest-match, any prefix comparison, any similarity measure and any
//   fallback to a neighbouring point. There is no arithmetic in this module at all: an
//   identifier either is in the current scale or it is not, and that is a set membership test.
//
// A CLEAN START IS AN UNANSWERED QUESTION, AND EVERY RETURN CARRIES ONE. `decodeState` never
// throws and never returns a shape a caller has to remember to branch on before it is safe to
// use: `value` is always present, and on every discard it is `null`, which is exactly what the
// element renders as unanswered. The `discarded` flag and the `reason` are what the caller
// reports to the host under `STATE-006` — a report, not an error, because discarding an
// unreadable record is the CONFORMANT behaviour and a host trained to treat the report as a
// fault will train its operators to ignore it.
//
// No imports. Everything here is `JSON` plus comparison.

/**
 * This record shape's version, independent of the content schema version and of every
 * package's semver.
 *
 * The two version lines answer different questions and tying them together breaks both. The
 * content schema version says what an AUTHOR wrote; this says what a LEARNER's stored answer
 * looks like. An author can migrate a question through three schema versions without this
 * shape moving at all.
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
 * for the same information; this record is small enough that the ratio matters more than the
 * absolute number, and the meanings are written down HERE and nowhere else so there is no
 * second copy to drift.
 *
 *   `v` — the version stamp, {@link STATE_VERSION}.
 *   `p` — the chosen point's identifier, exactly as the author wrote it in the content. A
 *         string rather than an index, for the reason this file's header gives, and taken
 *         whole rather than normalised: an identifier the author capitalised differently from
 *         how somebody expected is still the author's identifier, and case-folding it here
 *         would make the record agree with a scale that does not exist.
 *
 * @type {ReadonlyArray<string>}
 */
const RECORD_KEYS = Object.freeze(['v', 'p']);

/**
 * What an unanswered question restores to.
 *
 * Named rather than written as a literal at four return sites, because "no answer yet" is a
 * decision and a bare `null` at a return is a value somebody can change one of. It is `null`
 * rather than `undefined` so that the discriminated result has a value that survives
 * `JSON.stringify` in a diagnostic — a caller printing a discard result should see the answer
 * was cleared, not see the key vanish.
 */
const NO_ANSWER = null;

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
 *                            including an unknown key and a `p` that is not a usable string.
 *   `unknown-point`        — a case of `STATE-004` given its own name because it is the one an
 *                            AUTHOR'S EDIT causes and the one a support conversation is about.
 *                            It is also the one whose friendly wrong answer is a snap to a
 *                            neighbour, so a report that says "unknown point" rather than
 *                            "uninterpretable" is what tells an operator the scale changed
 *                            under the learner rather than that the record was corrupt.
 *
 * @type {ReadonlyArray<string>}
 */
const DISCARD_REASONS = Object.freeze([
  'not-a-record',
  'unrecognised-version',
  'uninterpretable',
  'unknown-point',
]);

/**
 * The discard result: an unanswered question, and why.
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
  return Object.freeze({ restored: false, discarded: true, value: NO_ANSWER, reason: listed });
}

/**
 * The restore result.
 *
 * @param {string} value The chosen point's identifier.
 * @returns {{restored: true, discarded: false, value: string, reason: null}}
 */
function restore(value) {
  return Object.freeze({ restored: true, discarded: false, value, reason: null });
}

/**
 * Build the learner's answer as the RECORD that crosses the boundary.
 *
 * THE OUTPUT IS A VALUE, NOT A STRING. `DeclarableServiceCalls.writeState(scope, value)` takes
 * a JSON value and the host performs the only encoding on the write path. The MCQ's codec
 * carries the full account of what happened when a widget stringified first (the double-encoding defect): three
 * participants measured three different strings and none of them measured what was stored.
 * This module was written after that, so it never had the bug — but it would be one
 * `JSON.stringify` away from it, and that is why the note is here rather than only there.
 *
 * THIS THROWS ON A MALFORMED IDENTIFIER WHILE {@link decodeState} DISCARDS ON A MALFORMED
 * RECORD, AND THE ASYMMETRY IS DELIBERATE. The identifier comes from this widget's own code —
 * it was read off a point the widget itself rendered — so a bad one is a programming error
 * that should surface at the developer who wrote it. A bad record comes from storage, so it is
 * a learner's Tuesday and must not take the page out.
 *
 * The scale is not a parameter. Encoding cannot name an absent point: the caller is reporting
 * a point the learner just operated, and a widget that could not name which point it had
 * rendered has a larger problem than this function. Membership is decided on the way IN,
 * against the scale as it exists at restore time, which is the only moment the question has an
 * answer.
 *
 * @param {string} pointId The chosen point's identifier.
 * @returns {{v: number, p: string}} The record, ready to be encoded once, by the host.
 * @throws {TypeError} When the identifier is not one this widget could have produced.
 */
export function encodeStateValue(pointId) {
  if (typeof pointId !== 'string' || pointId === '') {
    throw new TypeError(
      'encodeStateValue expects the chosen point identifier as a non-empty string.',
    );
  }
  return { v: STATE_VERSION, p: pointId };
}

/**
 * Measure what the answer costs: the record, encoded exactly as the host will encode it.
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
 * @param {string} pointId The chosen point's identifier.
 * @returns {string} The record as the host will encode it — the bytes that get stored.
 * @throws {TypeError} When the identifier is not one this widget could have produced.
 */
export function encodeState(pointId) {
  return JSON.stringify(encodeStateValue(pointId));
}

/**
 * Read a stored record back, or say why it was discarded — and either way, hand back an answer
 * the element can render.
 *
 * THE CURRENT SCALE'S IDENTIFIERS ARE A PARAMETER SO THE MEMBERSHIP QUESTION IS DECIDABLE
 * HERE. The alternative is a codec that returns an identifier and an element that checks it,
 * which is the arrangement where the snap gets written: the check lands in rendering code,
 * where "just select the closest one" is one line and looks like defensiveness. Inside the
 * codec the question is "is this record interpretable against the scale that exists now", and
 * the answer to that is a discard.
 *
 * THE RECORD IS NEVER SPREAD, MERGED OR ASSIGNED FROM. Values are read out of it by the two
 * literal keys this module names, into a fresh frozen result, and a membership test over the
 * closed key set precedes every read — so a key like `__proto__` is refused as an unknown key
 * before anything reads it. This is the ordering `packages/widget-base/src/grant.js`
 * established; do not "simplify" it.
 *
 * NO SNAP, NO CLAMP, NO NEAREST MATCH. See this file's header. The membership test is
 * `includes` on the identifiers the content currently has, and there is no branch anywhere
 * that turns a miss into a hit.
 *
 * @param {unknown} record The stored record, exactly as the host handed it back — a parsed
 *   value, not text.
 * @param {unknown} pointIds The CURRENT scale's point identifiers. An answer is interpretable
 *   only against the points that exist now.
 * @returns {{restored: true, discarded: false, value: string, reason: null}
 *   |{restored: false, discarded: true, value: null, reason: string}}
 */
export function decodeState(record, pointIds) {
  // `typeof === 'object'` rather than `instanceof Object`: an adapter may hand over values
  // taken off a null-prototype map, and a guard that consulted the prototype chain would
  // refuse a perfectly good record for a reason that has nothing to do with its contents.
  if (record === null || typeof record !== 'object' || Array.isArray(record)) {
    return discard('not-a-record');
  }

  // AN UNRECOGNISED KEY IS AN UNINTERPRETABLE STRUCTURE RATHER THAN A FIELD TO IGNORE.
  // Ignoring it is how a record written by a newer shape gets half-adopted at the old version
  // — the keys the old widget knows are read, the ones carrying the new meaning are dropped,
  // and nothing says the meaning changed. That is the partial adoption `STATE-005` forbids,
  // arriving through the door marked "be liberal in what you accept".
  const keys = Object.keys(record);
  if (!keys.every((key) => RECORD_KEYS.includes(key))) return discard('uninterpretable');

  // `STATE-003` FIRST, because a version this widget does not recognise says nothing about
  // whether the payload beneath it is well formed — and looking at it anyway is the first step
  // of the guessing this refuses to do.
  if (record.v !== STATE_VERSION) return discard('unrecognised-version');

  const value = record.p;
  if (typeof value !== 'string' || value === '') return discard('uninterpretable');

  // Membership last, and against the scale as it is NOW. A `pointIds` that is not a usable
  // list is treated as a scale with no points rather than as permission — an unconfigured or
  // invalid question has no answer to restore to, and inventing one would be the inference
  // `STATE-005` forbids.
  const known = Array.isArray(pointIds) ? pointIds : [];
  if (!known.includes(value)) return discard('unknown-point');

  return restore(value);
}
