// The state map to and from the platform's single suspend field.
//
// SCORM 1.2 gives the whole attempt ONE string to keep learner state in. Everything the
// host stores for every widget on the page has to be expressible as that one value, which
// is what makes this module the narrowest point in the state path and the natural place for
// two properties to be established rather than hoped for.
//
// PROPERTY 1 — SERIALISATION IS DETERMINISTIC. Object key order in JavaScript follows
// insertion, so two runs that stored the same facts in a different order produce two
// different strings. That has three costs and the third is the one that matters: the byte
// measurement moves for a payload that did not change, an unchanged state writes a
// different value to the platform on every commit, and a diff between two support logs
// shows a change that never happened. Keys are sorted, recursively, so an unchanged state
// produces an unchanged string and a diff means something.
//
// PROPERTY 2 — NOTHING HERE CAN SHORTEN A PAYLOAD. There is no slicing operation in this
// file, no length comparison, and no "make it fit" path, because `STATE-016` forbids
// truncating and `STATE-017` forbids a partial commit. This is the same absence
// `measureStateBytes` was designed with — its result carries no string field for exactly
// this reason — and it is stated here too, because an author looking for the trimming
// helper will look wherever the serialisation is.
//
// PROPERTY 3 — THE FRAMING IS MEASURED HERE, BY THE CODE THAT WRITES IT. `STATE-012` makes
// the budget a whole-attempt total shared by every widget together with the host's own
// bookkeeping, and the host that allocates against that total is the viewer. But the viewer
// measures widget payloads, and what this module stores is those payloads inside a JSON
// object whose braces, quoted keys, colons and commas are also in the budget. So for every
// non-empty map the store's figure is the larger one, and at the capacity boundary the
// allocator admits and the store refuses.
//
// The viewer cannot close that gap itself. Doing so would mean modelling this adapter's
// encoding, which `packages/viewer/src/allocator.js`'s header refuses and a source scan
// enforces — and an allowance built on a guess is worse than none, because it turns an honest
// disagreement between two participants into a confident error in one of them. So the adapter
// declares the figure, and {@link measureStateFraming} is the declaration.
//
// IT IS IN THIS FILE AND NOT IN `index.js` FOR THE SAME REASON PROPERTY 1 IS. Two
// implementations of one encoding, free to drift apart, is exactly the defect the declaration
// exists to remove. The measurement and the serialiser have to be edited together or not at
// all, and putting them in one file is what makes that structural rather than remembered.
//
// PARSING REFUSES RATHER THAN SALVAGES. A value that is not a well-formed state payload
// comes back as the absent result, whole. It is not partially adopted, not repaired, and
// not inferred: `STATE-005` forbids all three, and the widget's own discard-to-clean-start
// behaviour under `STATE-003` and `STATE-004` is what handles the consequence. A function
// here that kept the members it recognised would paper over that behaviour by making sure
// the widget never saw a discardable payload — and would do it silently, one member at a
// time.
//
// This module imports nothing.

/**
 * How deep a state tree may nest before serialisation refuses it.
 *
 * The recursive sort in {@link stableClone} walks the tree, so a pathologically deep value
 * — or a cyclic one — would exhaust the stack rather than produce an error a caller can act
 * on. A stack overflow inside a host service is indistinguishable at the call site from the
 * host having crashed. This bound converts it into a named refusal the adapter can report
 * as an ordinary unsuccessful write.
 *
 * 64 is generous for learner state by two orders of magnitude: the measured MCQ state is
 * three levels deep. It is a guard, not a budget.
 */
const MAX_DEPTH = 64;

/**
 * A copy of `value` with every object's keys in sorted order, at every level.
 *
 * Sorting the top level alone is not enough. The values are whatever the widgets wrote, and
 * a widget that builds its state object in a different order between two attempts produces
 * a different string for the same facts — one level down, where the top-level sort cannot
 * see it.
 *
 * Arrays keep their order, because an array's order is data.
 *
 * @param {unknown} value
 * @param {number} depth
 * @returns {unknown}
 */
function stableClone(value, depth) {
  if (depth > MAX_DEPTH) {
    throw new RangeError(
      `learner state nests deeper than ${MAX_DEPTH} levels, or contains a cycle`,
    );
  }

  if (Array.isArray(value)) {
    return value.map((member) => stableClone(member, depth + 1));
  }

  if (value !== null && typeof value === 'object') {
    /** @type {Record<string, unknown>} */
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = stableClone(/** @type {Record<string, unknown>} */ (value)[key], depth + 1);
    }
    return sorted;
  }

  return value;
}

/**
 * Serialise the whole-attempt state map to the string the platform's suspend field carries.
 *
 * Takes a `Map` or a plain object keyed by state key. A `Map` is the expected form — the
 * adapter keeps one — and it is accepted rather than required because the value that comes
 * back out of {@link parseState} is a plain object, so a caller that round-trips would
 * otherwise have to convert on every write.
 *
 * The string this returns is the string that will be measured and the string that will be
 * transmitted, which is what `STATE-008` asks for: the thing measured is the thing stored.
 *
 * Throws a `RangeError` on a payload too deep to walk — see {@link MAX_DEPTH}. That is the
 * only way out of this function other than a string.
 *
 * Implements: STATE-008, STATE-016, STATE-017.
 *
 * @param {Map<string, unknown> | Record<string, unknown>} stateMap
 * @returns {string}
 */
export function serialiseState(stateMap) {
  const entries = stateMap instanceof Map ? [...stateMap.entries()] : Object.entries(stateMap);

  /** @type {Record<string, unknown>} */
  const sorted = {};
  for (const [key, value] of entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    sorted[key] = stableClone(value, 1);
  }

  return JSON.stringify(sorted);
}

/**
 * What {@link serialiseState} writes BEYOND the entries' own values, in encoded bytes.
 *
 * Given the keys a record would hold, this returns the exact difference between the
 * serialised record and the sum of each entry's own serialised value. The adapter hands it to
 * the viewer's allocator, which adds it to the whole-attempt total it allocates against
 * (`STATE-012`), so that the arithmetic the operator report shows adds up to what this store
 * actually holds (`STATE-018`).
 *
 * THE FIGURE IS EXACT AND NOT AN ESTIMATE, and `test/suspend-framing.test.js` pins the
 * equation over a corpus rather than over one payload. An allowance that is merely close
 * makes the allocator refuse writes that fit, or admit writes this store will refuse — and
 * the second is silent in the direction that loses a learner's work.
 *
 * THE KEYS GO THROUGH `JSON.stringify` RATHER THAN HAVING TWO ADDED FOR THE QUOTES.
 * `ENVELOPE-007` places no character restriction and no length bound on a `widgetId`, so a
 * key carrying a quote, a backslash or a three-byte character is authorable content rather
 * than a hypothetical — and it is what the serialiser below will itself emit, so asking the
 * same function is what keeps the two from disagreeing.
 *
 * Derived from the shape `JSON.stringify` produces for an object, which is what
 * {@link serialiseState} returns: `{` and `}`, then per entry its quoted key and a colon,
 * then a comma between each adjacent pair. Key ORDER does not matter here and the keys are
 * deliberately not sorted: sorting moves bytes around without adding or removing any.
 *
 * Implements: STATE-008, STATE-012, STATE-018.
 *
 * @param {Iterable<string>} keys The state keys the record would hold. A `Map`'s `keys()` and
 *   a plain array are both accepted, because a caller has one or the other and converting at
 *   every call site is a conversion somebody eventually forgets.
 * @returns {number} A whole number of encoded UTF-8 bytes, never fewer than 2.
 */
export function measureStateFraming(keys) {
  const encoder = new TextEncoder();
  let total = 2; // `{` and `}`, written for every record including the empty one.
  let count = 0;

  for (const key of keys) {
    // The quoted key exactly as the serialiser will write it, plus the `:` after it.
    total += encoder.encode(JSON.stringify(String(key))).length + 1;
    count += 1;
  }

  // One comma between each adjacent pair, so none at all for an empty or single-entry record.
  return total + Math.max(0, count - 1);
}

/**
 * Read the platform's suspend field back into a state map.
 *
 * Returns `null` for every value that is not a well-formed state payload — unparseable,
 * empty, a JSON value that is not an object, or an object carrying a key that must not
 * become a property name. One return value for all of them, deliberately: the caller's next
 * move is identical in every case, which is to behave as though nothing was stored.
 *
 * NOTHING IS SALVAGED. A payload that parses but is not the right shape is refused whole
 * rather than filtered down to the members that look right. `STATE-005` forbids partial
 * adoption, and the widget's clean-start behaviour is what is supposed to happen next.
 *
 * The result has a null prototype. The keys came off a platform store, which means they
 * came from somewhere this process does not control, and an object built from untrusted
 * keys with the ordinary prototype is one property name away from being a lookup that hits
 * something it did not store. A key literally named `__proto__` is refused outright rather
 * than merely rendered harmless here, because the object does not stay here — it is handed
 * on, and the next holder may not have a null prototype.
 *
 * Implements: STATE-003, STATE-004, STATE-005.
 *
 * @param {unknown} serialised The value read back from the platform's suspend field.
 * @returns {Record<string, unknown> | null} The state map, or `null` for "nothing stored".
 */
export function parseState(serialised) {
  if (typeof serialised !== 'string' || serialised === '') return null;

  /** @type {unknown} */
  let parsed;
  try {
    parsed = JSON.parse(serialised);
  } catch {
    // No binding on the catch: a parse error's message quotes the input, and the input is a
    // learner's stored state. There is nothing here for a later edit to log.
    return null;
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

  const keys = Object.keys(parsed);
  if (keys.includes('__proto__')) return null;

  /** @type {Record<string, unknown>} */
  const map = Object.create(null);
  for (const key of keys) {
    map[key] = /** @type {Record<string, unknown>} */ (parsed)[key];
  }
  return map;
}
