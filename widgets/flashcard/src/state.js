// The learner's position in the deck, and nothing else.
//
// WHAT THE RECORD CARRIES: A VERSION STAMP AND A CARD INDEX. That is the whole of it, and
// That was a deliberate decision. The three things it deliberately does
// NOT carry are each the thing somebody will eventually add, so each is named here:
//
//   1. NOT THE DECK. The deck is authored content the host already has; a record that
//      carried it would scale with the author's prose, so the same deck would fit in one
//      deployment and not in another purely because somebody wrote a longer answer. The
//      byte-equality case in `test/state.test.js` fails the moment anything content-sized
//      enters this shape, and it keeps a deck-carrying fixture beside it to prove the
//      comparison can tell the difference.
//   2. NOT A PER-CARD FLIP STATE. UI-SPEC N-2: navigating always presents the front face.
//      Presenting the back of a card the learner has not read yet is incoherent, and
//      presenting a remembered back after a reload would require state this contract does
//      not carry. There is nothing to store because there is nothing to restore.
//   3. NOT A SEEN SET AND NOT A SCROLL POSITION. With a FIXED AUTHORED ORDER — D-12 defers
//      shuffle to a later version — the index implies the seen set exactly, so a seen set
//      would be a second copy of a fact the index already states. A scroll position is what
//      a scrolling list would need; UI-SPEC N-1 puts one card on screen at a time, and its
//      first reason is this file.
//
// THE SIZE IS CONSTANT IN THE DECK, WHICH IS WHY THE BUDGET QUESTION NEVER ARISES. §6.1 of
// `spec/protocol/06-state.md` makes the budget a WHOLE-ATTEMPT total shared by every widget
// on the page plus the host's own bookkeeping, and `STATE-013` makes the host the allocator.
// A 500-card deck costs the same as a 5-card one — a dozen bytes either way — so this widget
// contributes essentially nothing to a total it is forbidden to assume a share of. Like the
// MCQ's codec, this module deliberately does not import the measurement helper: a widget
// that measured its own state is a widget one step away from trimming it to fit, and
// trimming is forbidden outright. What this module contributes is to stay small.
//
// DISCARD IS WHOLE AND IT IS NEVER A CLAMP. `STATE-003` (unrecognised version), `STATE-004`
// (uninterpretable structure) and `STATE-005` (no partial adoption, no repair, no inference)
// are one rule with three entry points, and `STATE-006` makes the discard reportable.
//
//   THE CASE THAT MATTERS MOST HERE IS THE OUT-OF-RANGE INDEX, because it is the one where
//   the wrong answer is friendly. An author shortens a twenty-card deck to eight; a learner
//   returns holding index 14. Clamping to card 8 looks like a courtesy and is a second,
//   undocumented behaviour sitting beside a documented one: the learner is placed on a card
//   they never reached, told nothing, and there is no way for them or for anybody they ask
//   to tell that apart from where they actually stopped. UI-SPEC E5's `partial` row and
//   `SPEC-08` both say discard, and discarding is visible — the learner sees card 1 and
//   knows something was lost. Between a failure a learner can see and one nobody can see,
//   this project takes the visible one every time. `Math.min` and `Math.max` appear nowhere
//   in this file and their absence is grepped for.
//
// A CLEAN START IS THE FIRST CARD, AND EVERY RETURN CARRIES ONE. `decodeState` never throws
// and never returns a shape a caller has to remember to branch on before it is safe to use:
// the index is always present and is always addressable. The `discarded` flag and the
// `reason` are what the caller reports to the host under `STATE-006` — a report, not an
// error, because discarding an unreadable record is the conformant behaviour and a host
// trained to treat the report as a fault will train its operators to ignore it.
//
// No imports. Everything here is `JSON` plus integer arithmetic.

/**
 * This record shape's version, independent of the content schema version and of every
 * package's semver.
 *
 * The two version lines answer different questions and tying them together breaks both. The
 * content schema version says what an AUTHOR wrote; this says what a LEARNER's stored
 * position looks like. An author can migrate a deck through three schema versions without
 * this shape moving at all.
 *
 * A monotonic integer starting at one. Bumping it discards every record in the field, so
 * the alternative is worth naming: a widget wanting continuity across a shape change keeps
 * reading and writing the old version until the old shape is genuinely gone. The stamp
 * exists so that decision is made rather than made by accident.
 */
export const STATE_VERSION = 1;

/**
 * The two keys, with their meanings, and the closed set the decoder allows.
 *
 * One character each. The MCQ's codec measured the verbose-key alternative at 64% more
 * bytes for the same information; this record is small enough that the ratio matters more
 * than the absolute number, and the meanings are written down HERE and nowhere else so
 * there is no second copy to drift.
 *
 *   `v` — the version stamp, {@link STATE_VERSION}.
 *   `i` — the current card index, counting from zero, in the deck's AUTHORED order. It is
 *         an index rather than a card identifier because D-12 fixes the order: with a fixed
 *         order the index is stable, addressable and O(1), and an identifier would make the
 *         record depend on the author not having renamed a card.
 *
 * @type {ReadonlyArray<string>}
 */
const RECORD_KEYS = Object.freeze(['v', 'i']);

/**
 * The index a clean start is at: the first card.
 *
 * Named rather than written as a literal at four return sites, because "the clean start" is
 * a decision and a bare `0` at a return is a number somebody can change one of.
 */
const FIRST_CARD = 0;

/**
 * Why a record was discarded. A closed set, because the caller reports it to the host and a
 * free-form string would make two reports of one failure look like two failures.
 *
 *   `not-a-record`         — what came back is not a record at all: a string, a number, an
 *                            array, `null`, nothing. It names the FACT rather than a format,
 *                            because the format is not this module's business — the host
 *                            encodes and the adapter parses, and what arrives here is
 *                            whatever came out of that.
 *   `unrecognised-version` — `STATE-003`: a version stamp this widget does not know.
 *   `uninterpretable`      — `STATE-004`: a recognised version whose structure does not fit,
 *                            including an unknown key.
 *   `index-out-of-range`   — a case of `STATE-004` given its own name because it is the one
 *                            an AUTHOR'S EDIT causes and the one a support conversation is
 *                            about. It is also the one whose friendly wrong answer is a
 *                            clamp, so a report that says "out of range" rather than
 *                            "uninterpretable" is what tells an operator the deck changed
 *                            under the learner rather than that the record was corrupt.
 *
 * @type {ReadonlyArray<string>}
 */
const DISCARD_REASONS = Object.freeze([
  'not-a-record',
  'unrecognised-version',
  'uninterpretable',
  'index-out-of-range',
]);

/**
 * The discard result: a clean start at the first card, and why.
 *
 * `restored` and `discarded` are BOTH always present and are always opposites, and `index`
 * is present on both outcomes. A result discriminated by the presence of a key would be
 * discriminated by `result.index === undefined` at the first call site somebody writes in a
 * hurry, and that test is also true of an index that failed to be assigned.
 *
 * @param {string} reason One of {@link DISCARD_REASONS}.
 * @returns {{restored: false, discarded: true, index: number, reason: string}}
 */
function discard(reason) {
  // The closed set is ENFORCED here rather than merely listed above. A reason outside it
  // would render as nothing at exactly the moment somebody is trying to find out what
  // happened to a learner's attempt, so an unlisted one falls back to the general reason,
  // which is always true of every discard.
  const listed = DISCARD_REASONS.includes(reason) ? reason : 'uninterpretable';
  return Object.freeze({
    restored: false,
    discarded: true,
    index: FIRST_CARD,
    reason: listed,
  });
}

/**
 * The restore result.
 *
 * @param {number} index
 * @returns {{restored: true, discarded: false, index: number, reason: null}}
 */
function restore(index) {
  return Object.freeze({ restored: true, discarded: false, index, reason: null });
}

/**
 * Build the learner's position as the RECORD that crosses the boundary.
 *
 * THE OUTPUT IS A VALUE, NOT A STRING. `DeclarableServiceCalls.writeState(scope, value)`
 * takes a JSON value and the host performs the only encoding on the write path. The MCQ's
 * codec carries the full account of what happened when a widget stringified first (the double-encoding defect):
 * three participants measured three different strings and none of them measured what was
 * stored. This module was written after that, so it never had the bug — but it would be one
 * `JSON.stringify` away from it, and that is why the note is here rather than only there.
 *
 * THIS THROWS ON A MALFORMED INDEX WHILE {@link decodeState} DISCARDS ON A MALFORMED
 * RECORD, AND THE ASYMMETRY IS DELIBERATE. The index comes from this widget's own code, so
 * a bad one is a programming error that should surface at the developer who wrote it. A bad
 * record comes from storage, so it is a learner's Tuesday and must not take the page out.
 *
 * The deck is not a parameter. Encoding cannot go out of range: the caller is on a card,
 * and a widget that could not name which card it was showing has a larger problem than this
 * function. Range is decided on the way IN, against the deck as it exists at restore time,
 * which is the only moment the question has an answer.
 *
 * @param {number} index The current card index, counting from zero.
 * @returns {{v: number, i: number}} The record, ready to be encoded once, by the host.
 * @throws {TypeError} When the index is not one this widget could have produced.
 */
export function encodeStateValue(index) {
  if (!Number.isInteger(index) || index < 0) {
    throw new TypeError('encodeStateValue expects a card index that is an integer of at least 0.');
  }
  return { v: STATE_VERSION, i: index };
}

/**
 * Measure what the position costs: the record, encoded exactly as the host will encode it.
 *
 * THIS IS THE MEASUREMENT FUNCTION AND NOT THE BOUNDARY FUNCTION. Nothing on the write path
 * calls it — {@link encodeStateValue} is what the element hands to `writeState`. What this
 * is for is the question "what does this shape cost", asked by `test/state.test.js`.
 *
 * IT IS DEFINED AS THE STRINGIFY OF {@link encodeStateValue} RATHER THAN REIMPLEMENTING THE
 * SHAPE, and that definition is the point: a measurement function carrying its own copy of
 * the shape agrees with the stored bytes on the day it is written and drifts silently
 * afterwards.
 *
 * @param {number} index The current card index, counting from zero.
 * @returns {string} The record as the host will encode it — the bytes that get stored.
 * @throws {TypeError} When the index is not one this widget could have produced.
 */
export function encodeState(index) {
  return JSON.stringify(encodeStateValue(index));
}

/**
 * Read a stored record back, or say why it was discarded — and either way, hand back a card
 * index that addresses a card.
 *
 * THE DECK LENGTH IS A PARAMETER SO THE RANGE QUESTION IS DECIDABLE HERE. The alternative
 * is a codec that returns an index and an element that checks it, which is the arrangement
 * where the clamp gets written: the check lands in rendering code, where "just show the
 * last card" is one line and looks like defensiveness. Inside the codec the question is
 * "is this record interpretable against the deck that exists now", and the answer to that
 * is a discard.
 *
 * THE RECORD IS NEVER SPREAD, MERGED OR ASSIGNED FROM. Values are read out of it by the two
 * literal keys this module names, into a fresh frozen result, and a membership test over
 * the closed key set precedes every read — so a key like `__proto__` is refused as an
 * unknown key before anything reads it. This is the ordering `packages/widget-base/src/
 * grant.js` established; do not "simplify" it.
 *
 * NO CLAMP. See this file's header. `Math.min` and `Math.max` do not appear in this module
 * and `test/state.test.js` checks the out-of-range index against the last card as well as
 * against the first, because on a one-card deck those two answers coincide and a test that
 * only asserted the first would pass for a clamp.
 *
 * @param {unknown} record The stored record, exactly as the host handed it back — a parsed
 *   value, not text.
 * @param {number} cardCount The CURRENT deck's length. An index is interpretable only
 *   against the deck that exists now.
 * @returns {{restored: true, discarded: false, index: number, reason: null}
 *   |{restored: false, discarded: true, index: number, reason: string}}
 */
export function decodeState(record, cardCount) {
  // `typeof === 'object'` rather than `instanceof Object`: an adapter may hand over values
  // taken off a null-prototype map, and a guard that consulted the prototype chain would
  // refuse a perfectly good record for a reason that has nothing to do with its contents.
  if (record === null || typeof record !== 'object' || Array.isArray(record)) {
    return discard('not-a-record');
  }

  // AN UNRECOGNISED KEY IS AN UNINTERPRETABLE STRUCTURE RATHER THAN A FIELD TO IGNORE.
  // Ignoring it is how a record written by a newer shape gets half-adopted at the old
  // version — the keys the old widget knows are read, the ones carrying the new meaning are
  // dropped, and nothing says the meaning changed. That is the partial adoption `STATE-005`
  // forbids, arriving through the door marked "be liberal in what you accept".
  const keys = Object.keys(record);
  if (!keys.every((key) => RECORD_KEYS.includes(key))) return discard('uninterpretable');

  // `STATE-003` FIRST, because a version this widget does not recognise says nothing about
  // whether the payload beneath it is well formed — and looking at it anyway is the first
  // step of the guessing this refuses to do.
  if (record.v !== STATE_VERSION) return discard('unrecognised-version');

  const index = record.i;
  if (!Number.isInteger(index) || index < 0) return discard('uninterpretable');

  // Range last, and against the deck as it is NOW. A `cardCount` that is not a usable
  // length is treated as no addressable cards rather than as permission — an unconfigured
  // or empty deck has no position to restore to, and inventing one would be the inference
  // `STATE-005` forbids.
  const length = Number.isInteger(cardCount) && cardCount > 0 ? cardCount : 0;
  if (index >= length) return discard('index-out-of-range');

  return restore(index);
}
