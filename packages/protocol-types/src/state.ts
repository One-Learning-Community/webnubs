/**
 * Types for WebNubs learner state.
 *
 * The normative definition is `spec/protocol/06-state.md`; the machine-readable
 * one is `schemas/learner-state.schema.json`. This file is the third form of the
 * same thing, and each declaration below names the `STATE-NNN` requirement it
 * implements so the join key is visible from the source rather than inferred
 * from the shape.
 *
 * This module has no imports, and it must keep having none — not even of a
 * sibling module in this package, and not even of a platform global. The
 * conformance suite depends on this package, so a dependency added here crosses
 * the conformance boundary with it, and a widget author measuring their state
 * against the budget must get the same answer in a browser, in Node, and in a
 * worker without one of them reaching for a polyfill.
 */

/**
 * A JSON value: objects, arrays, strings, numbers, booleans, and null, and
 * nothing else.
 *
 * This is a structural duplicate of the declaration in `./envelope.ts`, and the
 * duplication is deliberate. The two modules are separate published entry points
 * with no barrel between them, and importing across them to save nine lines
 * would put an edge in a package whose defining property is that it has none.
 *
 * Implements: STATE-020.
 */
export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

/**
 * The version stamp learner state carries for itself: a monotonic integer
 * greater than zero, assigned by the widget that wrote the state.
 *
 * This number is not the content envelope's `schemaVersion`, not the widget
 * package's semantic version, and not the version of the specification. Those
 * are three other facts on three other schedules — see `STATE-002`, which
 * forbids deriving the interpretation of stored state from any of them.
 *
 * Implements: STATE-001, STATE-002.
 */
export type StateVersion = number;

/**
 * What learner state is stored under: the tuple of the content instance
 * identifier and the widget identifier.
 *
 * A tuple, and specifically not a single concatenated identifier, because the
 * pair is the isolation property. Copy a page, duplicate a course, or import a
 * package twice and two live instances carry the same authoring-time
 * `widgetId`; keyed by that alone, one learner's answer on the copied page is
 * the same stored value as their answer on the original. `ENVELOPE-011`
 * requires the tuple, `ENVELOPE-012` forbids the widget-only key, and
 * `ENVELOPE-013` says the host supplies the instance component from its own
 * attempt or placement context when it has one.
 *
 * **Reducing this to one identifier is a data-isolation defect, not a
 * simplification.** It is expressed here as a tuple type precisely so that the
 * reduction has to be written out — a `string` alias would have let it happen by
 * assignment.
 *
 * Implements: ENVELOPE-011, ENVELOPE-012, ENVELOPE-013.
 */
export type StateKey = readonly [contentInstanceId: string, widgetId: string];

/**
 * A learner's stored work for one {@link StateKey}: a version stamp and an
 * opaque payload.
 *
 * The payload is opaque to everything except the widget that wrote it. A host
 * stores it, measures it, and hands it back; it never interprets it, and a
 * widget that reads a `stateVersion` it does not recognise discards the whole
 * record and starts clean rather than guessing at the payload's meaning
 * (`STATE-003`, `STATE-005`).
 *
 * Implements: STATE-001, STATE-020.
 */
export interface LearnerState {
  /**
   * Implements: STATE-001.
   */
  stateVersion: StateVersion;

  /**
   * Implements: STATE-020.
   */
  payload: JsonValue;
}

/**
 * The published learner-state budget.
 *
 * Three qualifiers travel with this number, and none of them is optional
 * context:
 *
 * 1. **The unit is encoded bytes after adapter serialisation** — the bytes that
 *    arrive at the platform store, not the length of a JavaScript string.
 *    Serialisation happens between an author's measurement and the store, and it
 *    inflates: Base64 by roughly a third, JSON escaping on top of that, UTF-8
 *    again for anything outside ASCII. Measuring in characters produces a number
 *    that can be half the real one. Use {@link measureStateBytes} rather than
 *    `.length` (`STATE-008`, `STATE-009`).
 *
 * 2. **The value is provisional.** 4096 is the SCORM 1.2 `suspend_data` floor,
 *    published now so widget authors have a number to design against, and
 *    pending verification against two real learning platforms. The digit may
 *    change. The structure around it — that a budget exists, that it is measured
 *    in encoded bytes, that it is a whole-attempt total, that the host allocates
 *    it, and that exceeding it fails loudly — does not.
 *
 * 3. **It is a smallest permitted maximum, not a cap.** A conformant host must
 *    be able to carry at least this much (`STATE-010`) and must not refuse more
 *    when its store has room (`STATE-011`). A widget author must not read it as
 *    the space available to them: it is a whole-attempt total shared by every
 *    widget on the page plus the host's own bookkeeping, and the host is the
 *    allocator (`STATE-012`, `STATE-013`).
 *
 * Implements: STATE-010, STATE-011, STATE-012.
 */
export const STATE_BUDGET_BYTES = 4096;

/**
 * What {@link measureStateBytes} reports.
 *
 * Every field is a number or a boolean. There is no string field, and that is
 * a design constraint rather than an omission: a measurement that could hand
 * back a shortened payload would be a trimming affordance, and `STATE-016` and
 * `STATE-017` forbid trimming and partial writes outright. An adapter author
 * looking for the "make it fit" helper must find that this package does not
 * have one.
 *
 * Implements: STATE-016, STATE-017.
 */
export interface StateMeasurement {
  /** The payload's length in UTF-8 encoded bytes. */
  readonly bytes: number;

  /** The budget it was measured against. */
  readonly budgetBytes: number;

  /** Whether {@link StateMeasurement.bytes} is within the budget. */
  readonly withinBudget: boolean;

  /**
   * How many encoded bytes over the budget the payload is; `0` when it is
   * within budget. This is the number an over-budget failure reports
   * (`STATE-014`) — it is what the write was short by, not an instruction for
   * how much to cut.
   */
  readonly overageBytes: number;
}

/**
 * The UTF-8 encoded length of a string, in bytes.
 *
 * Computed rather than delegated to `TextEncoder`, because this package targets
 * `lib: ["es2022"]` with no platform library: assuming a global here would make
 * the answer depend on where the code runs, in a helper whose entire purpose is
 * that a widget author and an adapter author get the same number. A lone
 * surrogate counts as three bytes, which is what an encoder produces for the
 * U+FFFD it substitutes.
 */
function utf8ByteLength(value: string): number {
  let bytes = 0;
  // `for…of` over a string iterates code points, not UTF-16 code units, so a
  // character outside the BMP is visited once and counted once.
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint < 0x80) bytes += 1;
    else if (codePoint < 0x800) bytes += 2;
    else if (codePoint < 0x10000) bytes += 3;
    else bytes += 4;
  }
  return bytes;
}

/**
 * Measure an already-serialised learner-state payload against the budget.
 *
 * Takes the string as the adapter will transmit it, so that the thing measured
 * is the thing stored. This function exists so that a widget author and an
 * adapter author measure the same way, rather than each writing a length check
 * and disagreeing about the unit — which is the failure `STATE-009` names.
 *
 * It reports and never modifies. The input is a string and strings are
 * immutable, and the result carries no string field, so there is no path
 * through this module by which an over-budget payload comes back shorter. That
 * absence is the point: see {@link StateMeasurement}.
 *
 * @param serialised The payload exactly as it will be transmitted.
 * @param budgetBytes The budget to measure against. Defaults to
 *   {@link STATE_BUDGET_BYTES}; pass a larger value when the host knows its
 *   store carries more, per `STATE-011`.
 *
 * Implements: STATE-008, STATE-009, STATE-014, STATE-016, STATE-017.
 */
export function measureStateBytes(
  serialised: string,
  budgetBytes: number = STATE_BUDGET_BYTES,
): StateMeasurement {
  const bytes = utf8ByteLength(serialised);
  const withinBudget = bytes <= budgetBytes;
  return {
    bytes,
    budgetBytes,
    withinBudget,
    overageBytes: withinBudget ? 0 : bytes - budgetBytes,
  };
}
