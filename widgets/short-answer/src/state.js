// The learner's own words, stored as the learner wrote them — and thrown away whole when they
// cannot be read back.
//
// ══ THE DIVERGENCE THIS FILE EXISTS TO ARGUE ══
//
// Every other state codec in this repository stores an IDENTIFIER, and each of them says so in
// its header as standing advice rather than as a local preference:
//
//   - `widgets/mcq/src/state.js` — "STORE IDENTIFIERS, NOT CONTENT. The record holds option
//     identifiers. It never holds an option's label. A record that held labels would scale with
//     the author's prose, so the same question would fit in one deployment and not in another
//     purely because somebody rewrote an option, and it would break the moment an author fixed
//     a typo."
//   - `widgets/flashcard/src/state.js` — "NOT THE DECK. The deck is authored content the host
//     already has; a record that carried it would scale with the author's prose."
//   - `widgets/rating/src/state.js` — "NOT THE SCALE… a stale copy would outlive the author's
//     edit: a learner returning after a point was renamed would be restored against the scale
//     as it WAS, silently."
//
// §8 of `spec/protocol/06-state.md` states the same habit in the specification's own voice:
// "Store identifiers, not content. The option the learner picked is `b`, not the full text of
// option B. The content is in the envelope already, and duplicating it into state doubles the
// cost of every reload."
//
// THIS RECORD CARRIES CONTENT. It carries the string a learner typed, in full, unaltered. That
// is a departure from all three siblings and from the section they are quoting, and it is
// written here rather than performed silently because the next reader will otherwise read it as
// an oversight and tidy it into an identifier.
//
// ── WHY NEITHER ESCAPE IS AVAILABLE ──
//
// The siblings' argument has two halves and both of them fail here, for the same reason and in
// the same sentence: THE LEARNER INVENTED THE VALUE.
//
//   (1) THERE IS NO IDENTIFIER TO STORE INSTEAD. An option identifier exists because an AUTHOR
//       wrote it down and the content still holds it, so the record can name it and the
//       renderer can look it up. Nobody wrote down "why water boils at a lower temperature at
//       altitude, in this learner's words". There is no key, no catalogue and no lookup; there
//       is only the string, and a record that did not carry it would carry nothing at all.
//
//   (2) THE STALE-COPY HAZARD DOES NOT APPLY, AND IT IS WORTH SAYING WHY RATHER THAN ASSERTING
//       IT. The siblings fear a record that outlives the author's EDIT of the content it copied
//       — a stored label diverging from the label the author has since rewritten. A draft
//       answer copies nothing. It is not a duplicate of anything in the envelope, so there is
//       no original for it to fall out of step with. The value in the record and the value it
//       is a record OF are the same value.
//
// So the trade the siblings decline is not on offer here. What IS on offer is a smaller record
// that loses the learner's work — and a draft that was not restored is a learner's work lost,
// which is the failure this codec exists to prevent.
//
// ── WHAT IT COSTS, STATED AS A NUMBER AND NOT AS A RESERVATION ──
//
// This is the first record in the project whose size is a function of WHAT A LEARNER DID rather
// than of what an author wrote. Every earlier record is constant in the content: a fifty-point
// scale costs what a two-point one costs, because one identifier is one identifier. Here a
// learner who writes one sentence and a learner who writes four pages produce records two
// orders of magnitude apart from the same published question, and neither of them is doing
// anything wrong.
//
// The envelope is fixed and small — a version stamp, one key, and JSON's own punctuation, 14
// bytes in total — so the cost is the answer plus a constant. §8's own order-of-magnitude table
// gives "a short free-text response of 200 characters" as ~400–600 encoded bytes, MORE with
// non-ASCII, and the gap between that and the raw JSON is the adapter's: the budget is
// denominated in the bytes that arrive at the platform store after serialisation, and a Base64
// leg inflates by roughly a third before JSON escaping adds its own. `test/state.test.js`
// measures the raw record; §8's numbers are what it becomes on the wire.
//
// WHAT HAPPENS WHEN IT DOES NOT FIT IS NOT THIS MODULE'S DECISION, AND THE CHAIN IS THE WHOLE
// ANSWER TO "so what do you do about long answers":
//
//   1. `STATE-008` — the host measures the write in ENCODED BYTES of the serialised payload as
//      the adapter will transmit it. Not characters (`STATE-009`), and not the size of the
//      value before serialisation.
//   2. `STATE-012`/`STATE-013` — the budget is a WHOLE-ATTEMPT total shared by every widget on
//      the page plus the host's own bookkeeping, and the host is its allocator. This widget has
//      no share to compute and must not behave as though it had one.
//   3. `STATE-016`/`STATE-017` — a host that cannot fit the payload does not shorten it and
//      does not commit part of it. It refuses.
//   4. `STATE-014` — the refusal is REPORTED BACK to the widget that attempted the write.
//   5. `STATE-018` — and separately surfaced where an operator can observe it, which is what
//      makes the support conversation possible at all.
//   6. `STATE-019` — and the widget MUST NOT then present the learner's work as saved. The
//      element's write path is where that obligation is discharged; this module's part is to
//      hand over a record that says exactly what the learner typed, so that whatever is or is
//      not stored, nothing in between has changed it.
//
// ── WHY THIS WIDGET DOES NOT MEASURE ITS OWN STATE ──
//
// It would be one line. `test/state.test.js` measures the record from OUTSIDE, through
// `packages/protocol-types`' shared helper, and that helper is deliberately not a dependency of
// this package.
//
// A widget that measured its own state is one step from trimming it to fit. The step is short
// and it is downhill: the number is right there, the budget constant is exported, the branch
// writes itself, and the resulting code looks like care. A TRIMMED ANSWER IS A CHANGED ANSWER —
// the learner is shown, and the report records, something they did not write, and nobody is
// told. `STATE-016` forbids the shortening outright and `STATE-011` forbids a host refusing
// what its store actually has room for, which is the other half of it: a widget clamping itself
// to the provisional 4096 floor would throw away capacity a real deployment has.
//
// So the arithmetic stays with the only participant that can see the whole attempt, and this
// module contributes the one thing it can — a record that is the answer and nothing else.
//
// ── DISCARD IS WHOLE, AND ON THIS WIDGET THE PARTIAL READ IS THE DANGEROUS ONE ──
//
// `STATE-003` (unrecognised version), `STATE-004` (uninterpretable structure) and `STATE-005`
// (no partial adoption, no repair, no inference) are one rule with three entry points, and
// `STATE-006` makes the discard reportable.
//
//   A HALF-RESTORED DRAFT LOOKS TO A LEARNER EXACTLY LIKE THE ANSWER THEY WROTE. That is the
//   difference from every earlier widget and it is the reason this file refuses harder than
//   they do. A half-restored radio group is visibly a radio group with nothing selected. A
//   half-restored SENTENCE is a sentence. A learner who wrote "water boils at a lower
//   temperature because the surrounding air pressure is lower" and is handed back "water boils
//   at a lower temperature because" has been shown their own prose, cut at a word boundary,
//   with no seam anywhere — and will submit it, because it reads like something they might have
//   stopped writing. Nobody can tell that apart from a draft they genuinely abandoned mid-clause.
//
//   So there is no recovery of a readable prefix, no repair of a malformed record, and no
//   inference of what was probably meant. A record that fails to decode returns an EMPTY field
//   and a reason. An empty field is a visible loss: the learner sees that their draft is gone
//   and can decide what to do about it. Between a failure a learner can see and one nobody can
//   see, this project takes the visible one every time.
//
//   NO CLAMP AND NO TRUNCATION APPEARS IN THIS FILE, AND THEIR ABSENCE IS GREPPED FOR BY NAME.
//   `Math.min`, `Math.max`, `slice(0,` and `substring(0,` appear in this paragraph and nowhere
//   else in the file, which is exactly why `test/export-contract.test.js` runs that scan over
//   the COMMENT-STRIPPED source: a raw grep would match this sentence and report the module as
//   violating the rule it is stating. Naming them here rather than gesturing at "no trimming"
//   is deliberate — a reader who has just been told the record can outgrow the budget needs to
//   know which four spellings of the helpful fix are the ones being refused. There is no
//   arithmetic in this module at all.
//
// ── THE EMPTY DRAFT IS A VALUE AND NOT AN ABSENCE ──
//
// A record whose answer is the empty string is RESTORED, not discarded, and that is a decision
// rather than a leniency. A learner who selects their draft and deletes it has done something,
// and the host was told about it. Refusing the empty record here would mean the next mount
// found no usable record, fell back to whatever was stored before, and resurrected text the
// learner deliberately removed. Deleting your own work and finding it back is the same class of
// failure as having it trimmed: the widget contradicting the learner about what they wrote.
//
// A CLEAN START IS AN EMPTY FIELD, AND EVERY RETURN CARRIES ONE. `decodeState` never throws and
// never returns a shape a caller has to remember to branch on before it is safe to use: `value`
// is always present, and on every discard it is `null`, which is exactly what the element
// renders as an untouched field. The `discarded` flag and the `reason` are what the caller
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
 * A monotonic integer starting at one. Bumping it discards every record in the field — and on
 * THIS widget that means discarding learners' unsubmitted prose, which is a heavier consequence
 * than discarding a remembered radio selection. A shape change here wants the continuity route
 * rather than the stamp bump: keep reading and writing the old version until the old shape is
 * genuinely gone. The stamp exists so that decision is made rather than made by accident.
 */
export const STATE_VERSION = 1;

/**
 * The two keys, with their meanings, and the closed set the decoder allows.
 *
 * One character each, on the MCQ's measurement — it put the verbose-key alternative at 64% more
 * bytes for the same information. Here the ratio matters LESS than it does anywhere else in the
 * line, because the answer dominates the envelope as soon as it is more than a few words, and
 * that is exactly why the keys stay short: the constant is the only part of this record anybody
 * can do anything about.
 *
 *   `v` — the version stamp, {@link STATE_VERSION}.
 *   `a` — the learner's answer, exactly as they typed it. Not trimmed, not collapsed, not
 *         case-folded, not normalised to any Unicode form. Every one of those is a change to
 *         the datum this widget exists to collect, none of them is reversible downstream, and a
 *         normalisation applied on the way in would make the restored draft differ from the
 *         string the telemetry stream already reported for the same attempt.
 *
 * @type {ReadonlyArray<string>}
 */
const RECORD_KEYS = Object.freeze(['v', 'a', 'z']);

/**
 * `z` — THE ENCODING FLAG. RESERVED AND DEFINED HERE; NOTHING WRITES IT.
 *
 * ── WHAT IT MEANS ──
 *
 * Present: `a` holds a compressed, base64 draft rather than the draft itself.
 * ABSENT: the draft is plain text. **Absence is the canonical "uncompressed"** — there is no
 * `z: 0` and no `z: false`, and this decoder refuses any record carrying `z` at all, on the
 * same discipline that refuses a `d` of anything but `1` in the MCQ: a value this encoder
 * never writes is evidence the record came from somewhere else, and deciding what it meant
 * is the inference `STATE-005` forbids.
 *
 * ── WHY IT IS DEFINED BEFORE IT IS USED, WHICH IS NORMALLY A MISTAKE ──
 *
 * Two things, neither of which is "we might need it later".
 *
 * First, the name is now spoken for. A later field called `z` could not be added without
 * meeting this definition, which is the cheap half.
 *
 * Second, and the reason it earns its place: a record carrying `z` was ALREADY refused, as
 * `uninterpretable`, because `z` was not a known key. That is the right outcome reached by
 * accident, and it tells a reader nothing. It is now refused as `compressed`, which tells an
 * operator reading a discard report that the draft was written by something that compresses
 * and this build cannot read it — a fact they can act on, as against a structural complaint
 * they cannot.
 *
 * ── THE CONSTRAINT ON WHOEVER IMPLEMENTS IT ──
 *
 * `v` and `z` stay OUTSIDE the compressed bytes. The version has to be readable before
 * anything can decide how to decompress, and a compressed blob that swallowed its own
 * version stamp would have to be decompressed to find out whether it could be decompressed.
 *
 * ── AND IT IS ONLY WORTH IT HERE ──
 *
 * Measured 2026-09-15: base64's 33% inflation means compression COSTS bytes below roughly
 * 150–200 characters and pays above it. This is the only widget whose state is unbounded
 * learner text. The Flashcard stores a card index, the Rating a point id, the MCQ a handful
 * of option ids — 13 to 45 bytes, an order of magnitude below the crossover. Reserving `z`
 * in those would be reserving a name for something that can never pay.
 *
 * `deflate-raw` is the format if it is ever taken: `brotli` is absent from Chromium and
 * present in Firefox and WebKit, so a draft written in one browser would be undecodable in
 * another.
 */
const COMPRESSION_KEY = 'z';

/**
 * What a discarded record restores to.
 *
 * Named rather than written as a literal at three return sites, because "there is no draft to
 * show" is a decision and a bare `null` at a return is a value somebody can change one of. It
 * is `null` rather than `undefined` so the discriminated result survives `JSON.stringify` in a
 * diagnostic — a caller printing a discard result should see the draft was cleared, not see the
 * key vanish. It is also deliberately NOT the empty string: an empty string is a draft the
 * learner emptied, and the two outcomes must not be spelled the same.
 */
const NO_DRAFT = null;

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
 *                            including an unknown key and an `a` that is not a string.
 *
 * THERE IS NO FOURTH REASON, AND THE ABSENCE IS THE DIVERGENCE SHOWING THROUGH AGAIN. The MCQ
 * and the Rating each carry a membership reason — `unknown-option`, `unknown-point` — for the
 * record naming something the author has since deleted. That reason exists because their stored
 * value must be looked up in current content. This record's value is not looked up in anything:
 * a learner's sentence cannot stop being in the content, because it was never in the content.
 * The decode question here is "is this a record of the shape I write" and nothing else, which
 * is why {@link decodeState} takes one argument where theirs take two.
 *
 * @type {ReadonlyArray<string>}
 */
const DISCARD_REASONS = Object.freeze([
  'not-a-record',
  'unrecognised-version',
  'uninterpretable',
  // A case of `STATE-004` given its own name, on the precedent of the Rating's
  // `unknown-point` and the Ordering's `unknown-item`: the record is well formed and this
  // build simply cannot read it, which is a different sentence to an operator than "the
  // structure is wrong".
  'compressed',
]);

/**
 * The discard result: no draft, and why.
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
  // learner's draft, so an unlisted one falls back to the general reason, which is always true
  // of every discard.
  const listed = DISCARD_REASONS.includes(reason) ? reason : 'uninterpretable';
  return Object.freeze({ restored: false, discarded: true, value: NO_DRAFT, reason: listed });
}

/**
 * The restore result.
 *
 * @param {string} value The learner's draft, exactly as it was stored.
 * @returns {{restored: true, discarded: false, value: string, reason: null}}
 */
function restore(value) {
  return Object.freeze({ restored: true, discarded: false, value, reason: null });
}

/**
 * Build the learner's draft as the RECORD that crosses the boundary.
 *
 * THE OUTPUT IS A VALUE, NOT A STRING. `DeclarableServiceCalls.writeState(scope, value)` takes
 * a JSON value and the host performs the only encoding on the write path. The MCQ's codec
 * carries the full account of what happened when a widget stringified first (the double-encoding defect): three
 * participants measured three different strings and none of them measured what was stored. That
 * failure is worse on this widget than on that one, because here the measurement is the whole
 * question — a record whose size is a learner's to determine is a record whose measurement has
 * to be the host's, on the bytes the host itself produced.
 *
 * THE STRING IS COPIED AND NOT INSPECTED. No length is taken, no whitespace is trimmed, no
 * content is examined. The one thing checked is that a string is what arrived, because anything
 * else is this widget handing its own bug to a host.
 *
 * THIS THROWS ON A MALFORMED DRAFT WHILE {@link decodeState} DISCARDS ON A MALFORMED RECORD,
 * AND THE ASYMMETRY IS DELIBERATE. The value comes from this widget's own control — it was read
 * off the field this module rendered — so a non-string is a programming error that should
 * surface at the developer who wrote it. A bad record comes from storage, so it is a learner's
 * Tuesday and must not take the page out.
 *
 * THE EMPTY STRING IS ACCEPTED, which is where this differs from the Rating's encoder and why.
 * There, an empty identifier could not name a point and was therefore always a fault. Here an
 * empty draft is a fact about what the learner did: they cleared the field. See the header.
 *
 * @param {string} answer The learner's draft, exactly as typed.
 * @returns {{v: number, a: string}} The record, ready to be encoded once, by the host.
 * @throws {TypeError} When the draft is not a string this widget could have read off its field.
 */
export function encodeStateValue(answer) {
  if (typeof answer !== 'string') {
    throw new TypeError('encodeStateValue expects the learner draft as a string.');
  }
  return { v: STATE_VERSION, a: answer };
}

/**
 * Serialise what the draft costs: the record, encoded exactly as the host will encode it.
 *
 * THIS IS NOT A MEASUREMENT AND IT IS NOT ON THE WRITE PATH. It returns the STRING; it does not
 * return a number, it takes no budget, and nothing in this package calls it. What it exists for
 * is the question "what does this shape serialise to", asked by `test/state.test.js` from
 * outside the module, which then counts the bytes with the shared helper from
 * `packages/protocol-types` — a package this one deliberately does not depend on.
 *
 * The distinction is the header's: a widget that could count its own bytes is a widget one step
 * from trimming to fit. Returning the string keeps the counting outside, where `STATE-008` and
 * `STATE-014` put it.
 *
 * IT IS DEFINED AS THE STRINGIFY OF {@link encodeStateValue} RATHER THAN REIMPLEMENTING THE
 * SHAPE, and that definition is the point: a helper carrying its own copy of the shape agrees
 * with the stored bytes on the day it is written and drifts silently afterwards.
 *
 * @param {string} answer The learner's draft, exactly as typed.
 * @returns {string} The record as the host will encode it — the bytes that get stored.
 * @throws {TypeError} When the draft is not a string this widget could have read off its field.
 */
export function encodeState(answer) {
  return JSON.stringify(encodeStateValue(answer));
}

/**
 * Read a stored draft back, or say why it was discarded — and either way, hand back something
 * the element can render.
 *
 * ONE ARGUMENT, WHERE THE MCQ'S AND THE RATING'S TAKE TWO. Theirs need the current content
 * because their stored value is an identifier that must still exist in it. Nothing about a
 * learner's sentence is decidable against the author's question, so passing the configuration
 * in here would be passing a value with nothing to do — and a parameter with nothing to do is
 * where somebody eventually writes a comparison.
 *
 * THE RECORD IS NEVER SPREAD, MERGED OR ASSIGNED FROM. Values are read out of it by the two
 * literal keys this module names, into a fresh frozen result, and a membership test over the
 * closed key set precedes every read — so a key like `__proto__` is refused as an unknown key
 * before anything reads it. This is the ordering `packages/widget-base/src/grant.js`
 * established; do not "simplify" it.
 *
 * NO REPAIR, NO PREFIX, NO INFERENCE. See this file's header: a half-restored sentence is
 * indistinguishable from a sentence, which is what makes the partial read the dangerous failure
 * on this widget rather than the merely untidy one.
 *
 * @param {unknown} record The stored record, exactly as the host handed it back — a parsed
 *   value, not text.
 * @returns {{restored: true, discarded: false, value: string, reason: null}
 *   |{restored: false, discarded: true, value: null, reason: string}}
 */
export function decodeState(record) {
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

  // AFTER the version check and BEFORE the draft is read. A record that claims compression
  // is refused whole rather than read as plain text — reading a base64 blob as a draft would
  // hand the learner their own work as line noise, which is the one outcome worse than
  // starting clean.
  if (Object.hasOwn(record, COMPRESSION_KEY)) return discard('compressed');

  const value = record.a;

  // A STRING OR NOTHING. The empty string passes deliberately (see {@link encodeStateValue});
  // every non-string is uninterpretable, including the ones that would coerce quietly.
  if (typeof value !== 'string') return discard('uninterpretable');

  return restore(value);
}
