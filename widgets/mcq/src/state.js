// The learner's work, encoded small enough that the budget question rarely comes up, and
// discarded whole when it cannot be read.
//
// SECTION 8 OF `spec/protocol/06-state.md` GIVES THREE HABITS AND THIS FILE APPLIES ALL
// THREE. They are named here rather than left to be inferred, because each one is a place a
// well-meaning refactor makes the record bigger:
//
//   1. STORE ANSWERS, NOT INTERACTIONS. The record holds the selection a learner arrived at.
//      It does not hold the path they took to it — no toggle log, no timestamps, no
//      "changed their mind twice". That history belongs in the telemetry stream, which is
//      unbounded and is read by a different audience for a different purpose.
//   2. STORE IDENTIFIERS, NOT CONTENT. The record holds option identifiers. It never holds
//      an option's label. A record that held labels would scale with the author's prose, so
//      the same question would fit in one deployment and not in another purely because
//      somebody rewrote an option, and it would break the moment an author fixed a typo.
//   3. STORE NOTHING RECOMPUTABLE. This is why the retained score is CONDITIONAL on the
//      retry policy: under the default the retained best is a fact about attempts that are
//      gone and cannot be derived from anything still present, so it is stored; under the
//      other policy the retained value is just this attempt's score, which is recomputable
//      from the selection and the answer key, so storing it would be spending bytes to say
//      something the record already says.
//
// THE MEASURED COST, AND THE TWO SHAPES THAT WERE REJECTED. The numbers are here because
// they are the argument, and because both rejected shapes are what an unguarded refactor
// produces — one by "making the keys readable", the other by "making the record
// self-describing".
//
//   | Shape                                              | Encoded bytes |
//   |----------------------------------------------------|--------------:|
//   | Unsubmitted, one option selected                    |            46 |
//   | Submitted, one selected, retained score present     |            61 |
//   | Submitted, five of eight selected, score present    |            77 |
//   | The same with verbose keys — REJECTED               |           126 |
//   | The same storing option text — REJECTED             |            98 |
//
//   The verbose-key shape costs 64% more to say the same thing. The store-the-text shape
//   costs 27% more for five short labels and, unlike every other row here, it is the only
//   one whose number is not a property of this widget at all — it scales with whatever the
//   author typed, so the same question fits in one deployment and not in another.
//
//   Measured by the shared measurement helper in `@webnubs/protocol-types/state`, in
//   `test/state-size.test.js`, against the real output of `encodeState` rather than against
//   a literal somebody typed. The two rejected shapes are kept as fixtures in that file, so
//   the comparison re-runs rather than ageing into a comment.
//
// THE WIDGET ASSUMES NO SHARE OF THE BUDGET (STATE-013). The budget is a whole-attempt total
// shared by every widget on the page plus the host's own bookkeeping, and the host is the
// allocator. Measuring and refusing is the host's job, and this module deliberately does not
// import the measurement helper: a widget that measured would be a widget one step away from
// trimming to fit, and trimming is forbidden outright. What this module contributes is to
// stay small.
//
// DISCARD IS WHOLE, NEVER PARTIAL. STATE-003 (unrecognised version), STATE-004
// (uninterpretable structure) and STATE-005 (no partial adoption, no repair, no inference)
// are one rule with three entry points, and STATE-006 makes the discard reportable. The
// failure being prevented is not a crash — it is a widget that reads a shape it half
// understands, fills in the rest, and shows a learner a plausible reconstruction of work
// they did not do. A learner cannot tell that apart from their own answers and neither can
// the person they ask about it. An empty attempt is a visible failure; a reconstructed one
// is an invisible one.
//
// A RESTORED SELECTION NAMING AN OPTION THE CONTENT NO LONGER HAS IS AN UNINTERPRETABLE
// STRUCTURE, not a list to filter. Dropping the unknown member and keeping the rest gives a
// learner a partial answer they never gave, attached to a question they cannot re-answer
// into the shape they left it in. UI-SPEC E1 and E2 both say discard, and this is the same
// argument at a smaller scale.
//
// No imports. Everything here is `JSON` plus arithmetic.

/**
 * This record shape's version, independent of the content schema version and of every
 * package's semver.
 *
 * The two version lines answer different questions and tying them together breaks both. The
 * content schema version says what an AUTHOR wrote; this says what a LEARNER's stored work
 * looks like. A widget can change how it stores a selection without any content changing,
 * and content can migrate through three schema versions without the stored shape moving at
 * all.
 *
 * A monotonic integer starting at one. Bumping it is a deliberate act that discards every
 * record in the field, so the alternative is worth naming: a widget wanting continuity
 * across a shape change keeps reading and writing the old version until the old shape is
 * genuinely gone. The stamp exists so that decision is made rather than made by accident.
 */
export const STATE_VERSION = 1;

/**
 * The payload keys, with their meanings, and the closed set the decoder allows.
 *
 * One or two characters each, because this is the difference between the shipped shape and
 * the rejected verbose one — 77 bytes against 126 for the same information. The meanings are
 * written down HERE and nowhere else, so a reader has one place to look and there is no
 * second copy to drift.
 *
 *   `s` — selected option identifiers. Absent means the empty selection, which is the
 *         clean-start default; `"s":[]` would spend six bytes restating it.
 *   `a` — the attempt number, counting from one.
 *   `d` — present and `1` when the current attempt has been scored, so the post-submit view
 *         restores rather than the learner returning to an un-submitted form holding an
 *         answer they already committed. Absent means not yet scored; the value `0` is never
 *         written, so encountering one means the record did not come from this encoder.
 *   `h` — the retained best score, present ONLY under the retain-the-best policy. See habit
 *         three in this file's header.
 */
const PAYLOAD_KEYS = Object.freeze(['s', 'a', 'd', 'h']);

/**
 * Every key a record may carry: the version stamp and the payload's own keys.
 *
 * DERIVED RATHER THAN RESTATED, so a field added to `PAYLOAD_KEYS` cannot be written by the
 * encoder and refused by the decoder — which is what a second hand-written list eventually
 * produces.
 */
const RECORD_KEYS = Object.freeze(['v', ...PAYLOAD_KEYS]);

/**
 * The retry policy under which the retained best score is not recomputable from the
 * selection, and is therefore the only policy under which it is written.
 */
const POLICY_RETAINING_BEST = 'highest';

/**
 * Why a record was discarded. A closed set, because the caller reports it to the host and a
 * free-form string would make two reports of the same failure look like two failures.
 *
 *   `not-a-record`         — nothing was stored, or what came back is not a record at all:
 *                            a string, a number, an array, `null`. It NAMES THE FACT RATHER
 *                            THAN THE FORMAT, because the format is no longer this module's
 *                            business — the host encodes and the adapter parses, and what
 *                            arrives here is whatever `JSON.parse` produced. The case an
 *                            operator will actually meet is a STRING, which is what a record
 *                            written by the older string transport looks like; see {@link decodeState}.
 *   `unrecognised-version` — STATE-003: a version stamp this widget does not know.
 *   `uninterpretable`      — STATE-004: a recognised version whose structure does not fit.
 *   `unknown-option`       — a selection naming an option the content no longer has, which
 *                            is a case of STATE-004 given its own name because it is the one
 *                            an author's edit causes and the one a support conversation is
 *                            about.
 *
 * `not-a-string` AND `unparseable` WERE RETIRED WITH THE PARSE. Both named
 * failures of a decode step this module no longer performs, and neither is reachable: text
 * that is not JSON is refused by the adapter's `parseState`, which answers "nothing stored"
 * rather than handing the widget a fragment. Leaving them listed would have advertised two
 * reports an operator can never receive, which is a worse kind of wrong than a missing one —
 * somebody would eventually go looking for the conditions that produce them.
 */
const DISCARD_REASONS = Object.freeze([
  'not-a-record',
  'unrecognised-version',
  'uninterpretable',
  'unknown-option',
]);

/**
 * The discard result, shaped so a caller cannot forget to handle it.
 *
 * `restored` and `discarded` are BOTH always present and are always opposites. A result
 * discriminated by the presence of a key would be discriminated by `result.model === undefined`
 * at the first call site somebody writes in a hurry, and that test is also true of a model
 * that failed to be assigned.
 *
 * @param {string} reason One of {@link DISCARD_REASONS}.
 * @returns {{restored: false, discarded: true, reason: string}}
 */
function discard(reason) {
  // The closed set is ENFORCED here rather than merely listed above. The caller maps a
  // reason to operator-facing copy, and a reason outside the set would render as nothing at
  // exactly the moment somebody is trying to find out what happened to a learner's attempt.
  // An unlisted reason falls back to the general one, which is always true of every discard.
  const listed = DISCARD_REASONS.includes(reason) ? reason : 'uninterpretable';
  return Object.freeze({ restored: false, discarded: true, reason: listed });
}

/**
 * The restore result.
 *
 * @param {object} model
 * @returns {{restored: true, discarded: false, model: object}}
 */
function restore(model) {
  return Object.freeze({ restored: true, discarded: false, model: Object.freeze(model) });
}

/**
 * Whether every own key of an object is in an allowlist.
 *
 * An UNRECOGNISED KEY IS AN UNINTERPRETABLE STRUCTURE RATHER THAN A FIELD TO IGNORE. Ignoring
 * it is how a record written by a newer shape gets half-adopted at the old version: the keys
 * the old widget knows are read, the ones carrying the new meaning are dropped, and nothing
 * anywhere says the meaning changed. That is precisely the partial adoption STATE-005
 * forbids, arriving through the door marked "be liberal in what you accept".
 *
 * `Object.keys` rather than `for…in`, so nothing inherited is consulted; and the record is
 * never indexed by a key that came out of it, only by the literal keys named above.
 *
 * @param {object} value
 * @param {ReadonlyArray<string>} allowed
 * @returns {boolean}
 */
function hasOnlyKnownKeys(value, allowed) {
  return Object.keys(value).every((key) => allowed.includes(key));
}

/**
 * Build the learner's work as the RECORD that crosses the boundary.
 *
 * THE OUTPUT IS A VALUE, NOT A STRING, AND THAT IS THE WHOLE OF THE FIX. This function used to
 * end in a `JSON.stringify`, and the string it returned was handed to `writeState` as the
 * value argument — where `packages/viewer/src/host.js` stringified it a SECOND time before
 * measuring it, re-quoting and escaping every `"` in the record. Three participants then
 * measured three different strings and none of them measured what was stored: this module's
 * table described the inner string, the allocator measured the doubly-escaped one, and the
 * adapter measured its own whole-map framing around the value. The host owns the encoding
 * now — which is what `DeclarableServiceCalls.writeState(scope, value: JsonValue)` always
 * said — so this function owns the SHAPE and nothing else.
 *
 * Fields are written only when they carry something. An unsubmitted attempt has no `d`, an
 * empty selection has no `s`, and a record under the policy where the retained score is
 * recomputable has no `h`. Each omission is a default restated in the decoder, and each
 * saves six to nine bytes on every record every learner writes.
 *
 * THIS THROWS ON A MALFORMED MODEL WHILE {@link decodeState} DISCARDS ON A MALFORMED RECORD,
 * AND THE ASYMMETRY IS DELIBERATE. The model comes from this widget's own code, so a bad one
 * is a programming error that should surface at the developer who wrote it; the record comes
 * from storage, so a bad one is a learner's Tuesday and must not take the page out. The
 * throws live HERE rather than in {@link encodeState}, because this is the function the
 * widget calls; leaving them with the wrapper would have made the asymmetry true only of a
 * function nothing on the write path uses.
 *
 * @param {{selectedIds?: ReadonlyArray<string>, attempt: number, scored?: boolean,
 *   retainedScore?: number}} model The widget's own state.
 * @param {string} policy The configured retry policy.
 * @returns {{stateVersion: number, payload: object}} The record, ready to be encoded once.
 * @throws {TypeError} When the model is not one this widget could have produced.
 */
export function encodeStateValue(model, policy) {
  if (model === null || typeof model !== 'object') {
    throw new TypeError('encodeStateValue expects a state model object.');
  }
  if (!Number.isInteger(model.attempt) || model.attempt < 1) {
    throw new TypeError(
      'encodeStateValue expects an attempt number that is an integer of at least 1.',
    );
  }

  const selectedIds = model.selectedIds ?? [];
  if (!Array.isArray(selectedIds) || selectedIds.some((id) => typeof id !== 'string')) {
    throw new TypeError('encodeStateValue expects selectedIds to be an array of strings.');
  }

  const payload = {};
  // COPIED RATHER THAN ALIASED. This mattered less when the array was stringified on the
  // spot; the record is now handed to the host as a live object, so an alias would put a
  // reference to the widget's own selection inside a value another party is about to walk.
  if (selectedIds.length > 0) payload.s = [...selectedIds];
  payload.a = model.attempt;
  if (model.scored === true) payload.d = 1;

  // Habit three, in one condition. Under the other policy the retained value is this
  // attempt's score, recomputable from `s` and the answer key, and writing it would be
  // spending bytes to repeat the record back to itself.
  if (
    policy === POLICY_RETAINING_BEST &&
    typeof model.retainedScore === 'number' &&
    Number.isFinite(model.retainedScore)
  ) {
    payload.h = model.retainedScore;
  }

  // INLINE, UNDER `v`, MATCHING THE FOUR WIDGETS BUILT AFTER THIS ONE.
  //
  // This encoder wrote `{stateVersion, payload:{…}}` until 2026-09-15. The Flashcard,
  // Rating, Ordering and Short Answer all write `{v, …}` with the fields inline; the MCQ was
  // the first widget built and the convention tightened after it, and nothing came back to
  // it. The wrapper cost 31 bytes of every record — more than half of a typical one — to
  // carry information the short form carries in six.
  //
  // NO MIGRATION AND NO VERSION BUMP, BY DECISION. Nothing has shipped and no authored
  // content carries stored state, so a record from the old encoder exists only in a
  // developer's browser, where `decodeState` refuses it as `uninterpretable` and the learner
  // starts clean — `STATE-004`'s required fallback doing exactly its job. Bumping
  // `STATE_VERSION` would buy a migration path for records nobody has.
  return { v: STATE_VERSION, ...payload };
}

/**
 * Measure the learner's work: the record, encoded exactly as the host will encode it.
 *
 * THIS IS THE MEASUREMENT FUNCTION AND NO LONGER THE BOUNDARY FUNCTION. Nothing on the write
 * path calls it — {@link encodeStateValue} is what `persist()` hands to `writeState`. What
 * this is for is the question "what does this shape cost", asked by `test/state-size.test.js`
 * and by anybody reading the measured table in this file's header.
 *
 * IT IS DEFINED AS THE STRINGIFY OF {@link encodeStateValue} RATHER THAN REIMPLEMENTING THE
 * SHAPE, AND THAT DEFINITION IS THE POINT. A measurement function carrying its own copy of
 * the shape would agree with the stored bytes on the day it was written and drift from them
 * silently afterwards — one edit to the field-omission rules, applied in one of the two
 * places, and the published budget figure would describe a record nothing writes. That is
 * the exact class of defect double-encoding was: a table that was true of a string, measured honestly,
 * that no store ever held. `test/state-size.test.js` asserts the identity with `toBe` on the
 * two strings, and `packages/viewer/test/host-state-bytes.test.js` asserts that this string
 * is the one that reaches `allocator.admit`.
 *
 * @param {{selectedIds?: ReadonlyArray<string>, attempt: number, scored?: boolean,
 *   retainedScore?: number}} model The widget's own state.
 * @param {string} policy The configured retry policy.
 * @returns {string} The record as the host will encode it — the bytes that get stored.
 * @throws {TypeError} When the model is not one this widget could have produced.
 */
export function encodeState(model, policy) {
  return JSON.stringify(encodeStateValue(model, policy));
}

/**
 * Read a stored record back, or say why it was discarded.
 *
 * Every failure returns the same shape carrying a reason, and the caller reports the discard
 * to the host. The report is not an error — discarding an unreadable record is the conformant
 * behaviour, and a host trained to treat the report as a fault will train its operators to
 * ignore it. What the report buys is the ability to answer "the learner says their work
 * vanished", which otherwise has two indistinguishable answers.
 *
 * THIS TAKES THE ALREADY-PARSED RECORD, NOT THE STORED TEXT, SINCE THE MOVE TO A VALUE. The host
 * performs the only encoding on the write path and the adapter's `parseState` performs the
 * only decode on the read path, so by the time a record arrives here it is a JavaScript
 * value. Parsing again would have meant a second encoding to parse, which is the double-encoding defect.
 *
 * REMOVING THE PARSE REMOVED NOTHING THAT WAS PROTECTING ANYTHING, and it is worth being
 * explicit about that because it looks like it should have. The parse never sanitised: an
 * attacker-controlled string parses into an attacker-controlled object either way. What
 * makes an object that came off a platform store safe to read is everything BELOW this
 * point — the record is never spread, merged, or assigned from; values are read out of it
 * by the literal keys this module names and copied into a fresh object; and a membership
 * test precedes every read, which is the ordering `packages/widget-base/src/grant.js`
 * established. So a key like `__proto__` is refused as an unknown key before anything reads
 * it, exactly as it was before. Do not "simplify" that block now that no parse precedes it.
 *
 * The one thing the parse did carry was a guarantee about the TYPE of what followed, and the
 * `not-a-record` guard below replaces it: anything that is not a plain object is discarded
 * whole. The case that will actually occur is a STRING — a record written before this change
 * is sitting in stores as text, and it comes back as text. `STATE_VERSION` was deliberately
 * not bumped for it (the record's shape did not change, only its transport), so such a
 * record discards to a clean start under a named reason the widget reports. That is
 * STATE-003/STATE-005's designed behaviour for an uninterpretable record rather than a
 * silent loss.
 *
 * @param {unknown} record The stored record, exactly as the host handed it back — a parsed
 *   value, not text.
 * @param {ReadonlyArray<{id?: unknown}>} options The CURRENT content's option list. A
 *   selection is interpretable only against the options that exist now.
 * @returns {{restored: true, discarded: false, model: object}
 *   |{restored: false, discarded: true, reason: string}}
 */
export function decodeState(record, options) {
  // `typeof === 'object'` RATHER THAN `instanceof Object`. `parseState` hands over values
  // taken off a null-prototype map, and a guard that consulted the prototype chain would
  // refuse a perfectly good record for a reason that has nothing to do with its contents.
  if (record === null || typeof record !== 'object' || Array.isArray(record)) {
    return discard('not-a-record');
  }
  if (!hasOnlyKnownKeys(record, RECORD_KEYS)) return discard('uninterpretable');

  // STATE-003 first, because a version this widget does not recognise says nothing about
  // whether the payload beneath it is well formed — and looking at the payload anyway is the
  // first step of the guessing this refuses to do.
  if (record.v !== STATE_VERSION) return discard('unrecognised-version');

  // THE RECORD IS THE PAYLOAD. The key-set check above already bounded it to `v` plus the
  // payload's own keys, so there is no nested object left to validate.
  const payload = record;

  const attempt = payload.a;
  if (!Number.isInteger(attempt) || attempt < 1) return discard('uninterpretable');

  let scored = false;
  if (Object.hasOwn(payload, 'd')) {
    // `1` is the only value ever written. A `0` is not a false; it is evidence the record
    // came from somewhere else, and guessing which somewhere is the inference STATE-005
    // forbids.
    if (payload.d !== 1) return discard('uninterpretable');
    scored = true;
  }

  let retainedScore;
  if (Object.hasOwn(payload, 'h')) {
    if (typeof payload.h !== 'number' || !Number.isFinite(payload.h)) {
      return discard('uninterpretable');
    }
    if (payload.h < 0 || payload.h > 1) return discard('uninterpretable');
    retainedScore = payload.h;
  }

  let selectedIds = [];
  if (Object.hasOwn(payload, 's')) {
    const stored = payload.s;
    if (!Array.isArray(stored)) return discard('uninterpretable');
    if (stored.some((id) => typeof id !== 'string' || id.length === 0)) {
      return discard('uninterpretable');
    }
    // A selection is a set. A list with a repeat in it did not come from this encoder, and
    // deciding what the repeat meant is inference.
    if (new Set(stored).size !== stored.length) return discard('uninterpretable');

    const known = new Set();
    if (Array.isArray(options)) {
      for (const option of options) {
        if (option !== null && typeof option === 'object' && typeof option.id === 'string') {
          known.add(option.id);
        }
      }
    }
    // THE WHOLE RECORD, NOT THE UNKNOWN MEMBERS. Filtering here would hand a learner a
    // subset of an answer they gave, with no way to tell that it was trimmed and no way to
    // put back what is missing.
    if (stored.some((id) => !known.has(id))) return discard('unknown-option');

    selectedIds = [...stored];
  }

  return restore({ selectedIds, attempt, scored, retainedScore });
}
