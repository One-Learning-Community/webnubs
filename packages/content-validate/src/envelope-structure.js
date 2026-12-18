// The cross-entry pass: six facts about one envelope that JSON Schema cannot state.
//
// `packages/protocol-types/README.md` § "What the schema cannot say" is the register these
// checks answer, and it says why each is out of reach rather than merely awkward: every one
// is a relation BETWEEN two members of the `widgets` array. 2020-12 can say a great deal
// about a member on its own and almost nothing about a pair of them, and a contorted
// construct that is wrong in an edge case is worse than a plainly stated gap. So the gaps
// are stated there and closed here, imperatively, where the check can be read out loud.
//
// ── THIS IS THE VALIDATOR TIER, AND IT IS NOT THE ONLY DEFENCE ──
//
// D-04 puts the shape checks in JSON Schema and the cross-entry checks here, and has the
// host refuse independently at render time. In this repository that second half is NOT
// defence in depth: nothing on the runtime path validates the envelope at all, so the
// viewer's own refusal is the only defence a learner actually gets. `packages/viewer` is
// therefore written to repeat these checks and to import nothing from this package, and
// that duplication is a decision rather than an oversight — see
// `packages/viewer/src/container-plan.js`.
//
// ── WHAT THIS MODULE DOES NOT DO ──
//
// It does not check SHAPE. Whether `slots` is an array, whether a `slotId` is a non-empty
// string, whether `aggregationPolicy` is one of four named values — all of that is
// `content-envelope.schema.json`'s job and is expressible there. A second opinion here
// would be a second thing to keep correct, and the one that drifted would be the one nobody
// was reading. What this module reports is relations, and a malformed member is simply a
// member that participates in none.
//
// It does not throw. `validate`'s contract in `./index.js` is a verdict with every error at
// once, and it is copied here for the same two reasons: a validator that throws on the
// studio's render path takes the form down, and a caller cannot act on an exception from
// inside a validator anyway.
//
// ── KEYED BY `Map`, EVERY TIME, AND NEVER BY A BARE OBJECT ──
//
// `widgetId` is AUTHORED data: it arrives in the content envelope, which is exactly "from
// outside". `__proto__` and `constructor` resolve to something on almost any object, so a
// lookup table indexed by one of them is a lookup that can answer with a function nobody
// put there — reporting a slot as matched against an entry that does not exist, or (for
// `__proto__`) refusing to store the entry at all and reporting the slot dangling.
// `packages/widget-base/src/channel.js` lines 66-74 give the rule and
// `packages/viewer/src/context.js` follows it for the same reason.
//
// ── THIS MODULE HAS NO IMPORTS ──
//
// Same discipline as the two viewer modules named above. It holds no DOM API, reads no
// global, constructs nothing, and every input arrives as an argument. `.dependency-cruiser
// .cjs` forbids an `ajv` edge out of this package; having no edge at all is the cheapest
// way to keep that true.

/**
 * Every code {@link validateEnvelopeStructure} can report, in the order the walk can first
 * reach them.
 *
 * ENUMERATED SO A CONSUMER CAN SWITCH ON THEM EXHAUSTIVELY. A caller that mapped codes to
 * its own diagnostics would otherwise have to discover the set by reading this file, and
 * would discover a new one by shipping a default branch that said nothing.
 *
 * @type {ReadonlyArray<string>}
 */
export const ENVELOPE_STRUCTURE_CODES = Object.freeze([
  'duplicate-widget-id',
  'duplicate-slot-id',
  'dangling-slot',
  'double-claim',
  'self-claim',
  'claim-cycle',
  'slot-time-incomplete',
  'slot-time-out-of-order',
]);

/**
 * @typedef {object} StructureFault
 * @property {string} code One of {@link ENVELOPE_STRUCTURE_CODES}. Machine-readable and
 *   stable; the string a caller branches on.
 * @property {string} pointer An RFC 6901 pointer into the ENVELOPE, resolving to the member
 *   that carries the contradiction — `/widgets/2/slots/1/childWidgetId`. The same production
 *   `./index.js` reports for a config value and the install-time Ajv tier reports for a
 *   schema, so a diagnostic from any of the three names a location the same way.
 * @property {string} message What is wrong, which requirement says so, and what was not
 *   done. Read by an operator or an author, never by a learner — see `../README.md` and the
 *   viewer's own copy discipline for the other half of that split.
 */

/**
 * @typedef {object} StructureVerdict
 * @property {boolean} valid
 * @property {ReadonlyArray<StructureFault>} faults Every fault, in document order.
 */

/**
 * Check one content envelope's cross-entry container structure.
 *
 * ── THE FIELD NAMES ARE THIS JOB'S, NOT `validate`'s ──
 *
 * `validate` returns errors carrying `instancePath`, `keyword`, `value` and `message`. A
 * fault here carries three fields and shares only `message`, deliberately. `keyword` names a
 * JSON Schema keyword and nothing in this file corresponds to one; `value` is the raw
 * authored value the studio's error chrome renders, and a relation between two entries has
 * no single value to show. Two objects with the same field names and different meanings is
 * exactly how one gets handed to a surface built for the other, so the names differ and the
 * container is called `faults` rather than `errors` for the same reason.
 *
 * ── EXACT CODE-UNIT EQUALITY, WHICH IS WHAT A `Map` LOOKUP ALREADY IS ──
 *
 * `ENVELOPE-031` requires a slot's `childWidgetId` to be compared to a `widgetId` code unit
 * by code unit, with no Unicode normalisation, no case folding and no trimming. The reason
 * is that it is the rule with ONE answer: a host that normalised would resolve a slot that a
 * host that does not would report broken, and neither could be told it was wrong — two
 * conformant readings of one document, differing in what appears on the page. `Map` keys
 * compare by SameValueZero over the string's code units, so the required rule is the default
 * here and any deviation from it would have to be written.
 *
 * ── ORDERING IS STATED, NOT INCIDENTAL ──
 *
 * Faults come back ordered by `widgets[]` index and then, within one entry, by slot index,
 * with an entry-level fault before that entry's slot-level ones. A set-derived or
 * hash-derived order was rejected outright: a verdict whose fault order varies between runs
 * makes a diff in CI look like a change, and the reader who has to decide whether it is one
 * has no way to tell. The single forward walk below is what makes the rule true rather than
 * a sort applied afterwards, which would be a second place for it to be wrong.
 *
 * @param {unknown} envelope A content envelope. Any value at all; a value carrying no
 *   `widgets` array carries no relations and is reported valid.
 * @returns {Readonly<StructureVerdict>} A verdict. This function does not throw.
 */
export function validateEnvelopeStructure(envelope) {
  const entries = Array.isArray(/** @type {any} */ (envelope)?.widgets)
    ? /** @type {Array<unknown>} */ (/** @type {any} */ (envelope).widgets)
    : [];

  /** @type {StructureFault[]} */
  const faults = [];

  // ── PASS 1: THE ENTRY INDEX, AND THE DUPLICATES IT REVEALS ──
  //
  // Two passes rather than one, because a slot may name an entry that appears LATER in the
  // array — the order of `widgets` is the order of the page, not a declaration order — so a
  // single forward walk would report a forward reference as dangling.

  /** @type {Map<string, {entry: any, index: number}>} */
  const byWidgetId = new Map();
  /** @type {Map<number, string>} The index of each entry that repeats an earlier identity. */
  const duplicateAt = new Map();

  entries.forEach((entry, index) => {
    const widgetId = /** @type {any} */ (entry)?.widgetId;
    if (typeof widgetId !== 'string' || widgetId.length === 0) return;

    if (byWidgetId.has(widgetId)) {
      duplicateAt.set(index, widgetId);
      return;
    }
    byWidgetId.set(widgetId, { entry, index });
  });

  // ── PASS 2: THE RELATIONS, IN DOCUMENT ORDER ──

  /**
   * Which container claimed each child, and from which slot.
   *
   * A `Map` for the reason this file's header gives, and the value carries the FIRST
   * claimant's coordinates so a double claim can name both sides. A bare set of claimed
   * identities would report the contradiction and leave the reader to find the other half.
   *
   * @type {Map<string, {containerWidgetId: string, slotId: string, index: number, slotIndex: number}>}
   */
  const claimedBy = new Map();

  entries.forEach((entry, index) => {
    const duplicated = duplicateAt.get(index);
    if (duplicated !== undefined) {
      const first = /** @type {{index: number}} */ (byWidgetId.get(duplicated));
      faults.push(
        fault(
          'duplicate-widget-id',
          `/widgets/${index}/widgetId`,
          `Two entries of this envelope carry the widgetId "${duplicated}" — this one and ` +
            `the entry at index ${first.index}. ENVELOPE-007 requires it to be unique within ` +
            'an envelope, and ENVELOPE-031 requires a slot to name EXACTLY ONE other entry: ' +
            'with a duplicate admitted, every lookup silently answers with the first of them ' +
            'and "exactly one" becomes "at least one" everywhere. Nothing was resolved ' +
            'against the second entry.',
        ),
      );
    }

    const slots = /** @type {any} */ (entry)?.slots;

    // ABSENT IS NOT EMPTY (ENVELOPE-031). An entry with no `slots` is an ordinary widget and
    // is not entered here at all; an entry whose `slots` is present and empty IS a container
    // — one that composes nothing yet — and is walked, producing nothing. A `slots?.length`
    // test anywhere would collapse the two, which is why the test is for the array.
    if (!Array.isArray(slots)) return;

    const containerWidgetId = String(/** @type {any} */ (entry)?.widgetId);

    /**
     * The slot identities already seen ON THIS ENTRY, to the index that first carried each.
     *
     * PER ENTRY RATHER THAN PER ENVELOPE, because a `slotId` is the name one container knows
     * one of ITS OWN places by (ENVELOPE-031, CONTAINER-007). Two different containers each
     * naming a slot `intro` is not a relation at all, and a document-wide set would report it
     * as one — refusing a page that is entirely well formed.
     *
     * A `Map` rather than a `Set` so the fault can name BOTH slots: a fault naming only the
     * second leaves an author to search the array for the first, and the two together are
     * the contradiction. Keyed by `Map` for this file's header reason besides.
     *
     * @type {Map<string, number>}
     */
    const slotIdFirstAt = new Map();

    slots.forEach((slot, slotIndex) => {
      const pointer = `/widgets/${index}/slots/${slotIndex}/childWidgetId`;
      const rawSlotId = /** @type {any} */ (slot)?.slotId;
      const slotId = String(rawSlotId);
      const childWidgetId = /** @type {any} */ (slot)?.childWidgetId;

      // ONE FAULT PER SLOT, ON A STATED PRECEDENCE, AND THE PRECEDENCE IS THE ARGUMENT.
      // A repeated slotId comes first, for two reasons. Every other message below names the
      // slot BY its id, and "in slot intro" identifies nothing when two slots answer to it.
      // And its render-time consequence is the most severe of the set: shadow-DOM assignment
      // gives every light-DOM node named for a slot to the FIRST `<slot name=…>` in tree
      // order, so the repeated place is empty for the whole session; the availability record
      // a gate is evaluated against is keyed by slotId, so the two collapse to one key and
      // one gate is silently discarded; and `checkGates` builds its declared set from the
      // same ids, so a condition naming the shadowed slot validates cleanly. A learner
      // reaches a step that is blank forever and no layer says anything.
      // A slot that names nothing findable can say nothing else about itself, so dangling
      // comes next. A container naming its own identity is the degenerate cycle and is a
      // more specific statement than a longer cycle, so self-claim comes before the double
      // claim, and a refused second claim claims nothing. A cycle (ENVELOPE-047) is a property
      // of several surviving claims together, so it is found after this walk, among the claims
      // that remain. Emitting several faults for one slot would make the count a function of
      // the precedence rather than of the document.

      // SHAPE IS NOT THIS MODULE'S SUBJECT. A `slotId` that is not a non-empty string
      // participates in no relation and is left whole to `content-envelope.schema.json`; two
      // slots both MISSING one are two shape faults rather than one duplicate, and stringing
      // them both to "undefined" here would invent a relation out of two absences.
      if (typeof rawSlotId === 'string' && rawSlotId.length > 0) {
        const firstAt = slotIdFirstAt.get(rawSlotId);
        if (firstAt !== undefined) {
          faults.push(
            fault(
              'duplicate-slot-id',
              `/widgets/${index}/slots/${slotIndex}/slotId`,
              `The container "${containerWidgetId}" carries two slots named "${slotId}" — ` +
                `this one and the slot at index ${firstAt}. ENVELOPE-031 makes a slotId the ` +
                'identity of ONE place within one container, and every host mechanism that ' +
                'reads it is keyed by it: the second place would receive no child and stay ' +
                'empty for the whole session, and the availability record a gate is ' +
                'evaluated against would collapse the two to one key and discard one gate ' +
                'with nothing reporting it. Nothing was placed in the repeated slot and no ' +
                'container was assembled from this entry.',
            ),
          );
          return;
        }
        slotIdFirstAt.set(rawSlotId, slotIndex);
      }

      const child =
        typeof childWidgetId === 'string' && childWidgetId.length > 0
          ? byWidgetId.get(childWidgetId)
          : undefined;

      if (child === undefined) {
        faults.push(
          fault(
            'dangling-slot',
            pointer,
            `The container "${containerWidgetId}" claims, in slot "${slotId}", a child ` +
              `"${String(childWidgetId)}" that no entry of this envelope carries. ` +
              'ENVELOPE-031 requires a slot’s childWidgetId to equal the widgetId of ' +
              'exactly one other entry, compared code unit by code unit with no Unicode ' +
              'normalisation, no case folding and no trimming. No child was resolved for ' +
              'that slot and no container was assembled from this entry.',
          ),
        );
        return;
      }

      if (childWidgetId === /** @type {any} */ (entry)?.widgetId) {
        faults.push(
          fault(
            'self-claim',
            pointer,
            `The container "${containerWidgetId}" claims itself, in slot "${slotId}". A ` +
              'container is not one of its own children; ENVELOPE-031 requires a slot to name ' +
              'ANOTHER entry, and the cycle has no reading a host could render. Nothing was ' +
              'placed in that slot and no container was assembled from this entry.',
          ),
        );
        return;
      }

      const first = claimedBy.get(childWidgetId);
      if (first !== undefined) {
        faults.push(
          fault(
            'double-claim',
            pointer,
            `The child "${String(childWidgetId)}" is claimed twice: by the container ` +
              `"${first.containerWidgetId}" in slot "${first.slotId}", and again by ` +
              `"${containerWidgetId}" in slot "${slotId}". A widget appears in exactly one ` +
              'place; the two claims contradict each other and neither is more authoritative ' +
              'than the other, so neither was honoured. ENVELOPE-040 refuses the second claim ' +
              'rather than resolving it, because a container that rendered ' +
              'under one would have decided something the author did not.',
          ),
        );
        return;
      }

      claimedBy.set(childWidgetId, { containerWidgetId, slotId, index, slotIndex });
    });

    const timeFault = slotTimeFault(slots, index, containerWidgetId);
    if (timeFault !== null) faults.push(timeFault);
  });

  faults.push(...cycleFaults(claimedBy));

  return Object.freeze({ valid: faults.length === 0, faults: Object.freeze([...faults]) });
}

/**
 * ENVELOPE-047: the surviving claims form no cycle. One `claim-cycle` fault per claim on a
 * cycle, in document order.
 *
 * Every entry has at most one surviving claimant, so following claimants upward from any entry
 * either reaches an unclaimed entry (the top level) or loops. A loop can never hang beneath a
 * top-level entry — that would give a member a second parent, which the walk above already
 * refused as a double claim — so every cycle found here is rootless, and its members are on no
 * page at all.
 *
 * @param {Map<string, {containerWidgetId: string, slotId: string, index: number, slotIndex: number}>} claimedBy
 * @returns {StructureFault[]}
 */
function cycleFaults(claimedBy) {
  /** @type {Set<string>} Entries already known to reach the top level or to sit on a cycle. */
  const settled = new Set();
  /** @type {Set<string>} */
  const onCycle = new Set();

  for (const start of claimedBy.keys()) {
    /** @type {string[]} */
    const path = [];
    /** @type {Set<string>} */
    const inPath = new Set();
    let current = start;
    while (claimedBy.has(current) && !settled.has(current) && !inPath.has(current)) {
      path.push(current);
      inPath.add(current);
      current = /** @type {{containerWidgetId: string}} */ (claimedBy.get(current))
        .containerWidgetId;
    }
    if (inPath.has(current)) {
      for (const member of path.slice(path.indexOf(current))) onCycle.add(member);
    }
    for (const visited of path) settled.add(visited);
  }

  return [...onCycle]
    .map(
      (child) =>
        /** @type {{containerWidgetId: string, slotId: string, index: number, slotIndex: number}} */ ({
          child,
          ...claimedBy.get(child),
        }),
    )
    .sort((x, y) => x.index - y.index || x.slotIndex - y.slotIndex)
    .map((claim) =>
      fault(
        'claim-cycle',
        `/widgets/${claim.index}/slots/${claim.slotIndex}/childWidgetId`,
        `The container "${claim.containerWidgetId}" claims, in slot "${claim.slotId}", the ` +
          `entry "${/** @type {any} */ (claim).child}", and following the claims upward from ` +
          'there returns to it: these containers hold one another in a ring, so none of them ' +
          'is on the page. ENVELOPE-047 forbids a cycle of claims. Nothing on the cycle was ' +
          'assembled.',
      ),
    );
}

/**
 * ENVELOPE-045: a slot's time is on every slot of an entry or on none, and never earlier than
 * the slot before it. At most one fault per entry, the first in slot order.
 *
 * WHY ORDER AND TIME MUST AGREE. Array order is the container's presentation order
 * (ENVELOPE-031), and on a timeline so is the time. Were they allowed to disagree, a host and a
 * container could each pick one, and pick differently. Equal times are allowed: two children
 * at one moment are presented one after the other, in array order, at a single pause.
 *
 * Only `at`'s PRESENCE is judged here. Its shape (a non-negative number) is the schema's, so a
 * slot carrying `at: "90"` is a shape fault there and is compared here only if it is a number.
 *
 * @param {ReadonlyArray<unknown>} slots
 * @param {number} index The entry's place in `widgets`.
 * @param {string} containerWidgetId
 * @returns {StructureFault | null}
 */
function slotTimeFault(slots, index, containerWidgetId) {
  const timed = slots.map((slot) => Object.hasOwn(Object(slot), 'at'));
  if (!timed.includes(true)) return null;

  const untimedAt = timed.indexOf(false);
  if (untimedAt !== -1) {
    return fault(
      'slot-time-incomplete',
      `/widgets/${index}/slots/${untimedAt}`,
      `The container "${containerWidgetId}" gives some of its slots a time and not the slot ` +
        `at index ${untimedAt}. ENVELOPE-045 requires a time on every slot of an entry or on ` +
        'none: a timed presentation has no moment at which to present a child that has no ' +
        'time. No container was assembled from this entry.',
    );
  }

  for (let at = 1; at < slots.length; at += 1) {
    const before = /** @type {any} */ (slots[at - 1]).at;
    const here = /** @type {any} */ (slots[at]).at;
    if (typeof before === 'number' && typeof here === 'number' && here < before) {
      return fault(
        'slot-time-out-of-order',
        `/widgets/${index}/slots/${at}/at`,
        `The container "${containerWidgetId}" places the slot at index ${at} at ${here} ` +
          `seconds, before the slot ahead of it at ${before}. ENVELOPE-045 requires slot ` +
          'order and time order to agree, because each is the order the learner meets the ' +
          'children in. No container was assembled from this entry.',
      );
    }
  }

  return null;
}

/**
 * One fault, frozen, with its three keys written in a fixed order.
 *
 * THE KEY ORDER IS PART OF THE DETERMINISM CLAIM. `JSON.stringify` emits own string keys in
 * insertion order, so two faults built through this one constructor serialise their fields
 * in the same sequence — which is what lets the byte-identity assertion in
 * `test/envelope-structure.test.js` be about the fault ORDER rather than about whichever
 * branch happened to assemble the object.
 *
 * @param {string} code
 * @param {string} pointer
 * @param {string} message
 * @returns {StructureFault}
 */
function fault(code, pointer, message) {
  return Object.freeze({ code, pointer, message });
}
