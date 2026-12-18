// Who holds whom: the container structure read off the envelope, and top-level derived
// from it by SUBTRACTION.
//
// `top-level = widgets \ ⋃(claims of every container)`. Nothing in the envelope marks a
// widget as slotted, and adding such a marker is the one shape D-03 rules out: a duplicated
// fact that can disagree with the container's own claim is exactly the failure
// ENVELOPE-028's closed schema exists to prevent, and the disagreement would be silent —
// two conformant readings of one document, differing in which widget appears on the page.
// Subtraction cannot disagree with the claim because it is computed FROM the claim.
//
// A PAGE WITH NO CONTAINER BEHAVES IDENTICALLY TO ONE BEFORE THIS FILE EXISTED. No entry
// carries `slots`, so nothing is claimed, so every entry is top-level in authored order and
// every position is its place on the page. That property is not incidental — it is what
// makes this file safe to put on the boot path of every viewer rather than only of a
// viewer whose content happens to compose.
//
// ── KEYED BY `Map`, EVERY TIME, AND NEVER BY A BARE OBJECT ──
//
// `widgetId` and `slotId` are AUTHORED data: they arrive in the content envelope, which is
// exactly "from outside". `__proto__` and `constructor` resolve to something on almost any
// object, so a lookup table indexed by one of them is a lookup that can answer with a
// function nobody put there. `packages/widget-base/src/channel.js` lines 66-74 give the
// rule and `context.js` follows it for the same reason.
//
// ── THIS MODULE HAS NO IMPORTS ──
//
// Same discipline as `context.js` and `aggregate.js`. It holds no DOM API, reads no global,
// constructs nothing, and every input arrives as an argument — which is what lets it be
// driven under Node against plain objects while the browser tier drives it with real
// content.
//
// ── ALL FOUR OF D-03'S CONTRADICTIONS REFUSE HERE, AND A FIFTH BESIDE THEM ──
//
// D-03 names four structural contradictions that must refuse LOUDLY rather than resolve to
// a winner, on the same footing the viewer already refuses an integrity mismatch:
//
//   dangling-slot                a slot naming a `widgetId` no entry carries
//   double-claim                 one `widgetId` claimed by two containers
//   self-claim                   a container naming itself
//   claim-cycle                  containers holding one another in a ring (ENVELOPE-047)
//
// None of them resolves to a winner, and that is the whole point rather than a stylistic
// preference: a container that RENDERED under a contradiction would have decided something
// the author did not, and the learner is graded against whatever it decided. There is no
// symptom. Refusal is the only answer that cannot silently mis-grade.
//
//   duplicate-slot-id            two slots of ONE container sharing a `slotId`
//
// The fifth is not one of D-03's four and is not derived from it. It is here on D-03's
// REASONING rather than by its letter, because it is the same failure with no symptom at
// all: shadow-DOM assignment gives every light-DOM node named for a slot to the FIRST
// `<slot name=…>` in tree order, so the repeated place is blank for the whole session; the
// availability record `container-push.js` builds is keyed by `slotId`, so the two collapse
// to one key and one gate is discarded; and `checkGates` builds its declared set from the
// same ids, so a condition naming the shadowed slot validates cleanly. Nothing renders, and
// nothing reports. `content-validate` reports it at the validator tier under the same code,
// and — per the paragraph below — that tier is not on any runtime path here.
//
// ── THIS FILE IMPORTS NOTHING FROM `packages/content-validate`, AND THAT IS A DECISION ──
//
// `@webnubs/content-validate/envelope-structure` performs the same four checks (and closes
// `ENVELOPE-007` uniqueness besides). Repeating them here reads as defence in depth, and
// belt-and-braces code is the first thing a later reader deletes. IT IS NOT DEFENCE IN
// DEPTH. Nothing on this repository's runtime path validates a content envelope: the viewer
// imports no validator, `packages/studio-editor` carries no duplicate check, and the
// envelope schema's only consumer in the tree is a `protocol-types` test. A viewer that
// delegated this to the validator tier would be delegating to nobody, and the learner would
// get no defence at all. The duplication is the defence, and
// `test/container-refusal.test.js` asserts the absence of the import rather than leaving
// this paragraph to be believed.
//
// ── ONE CONTRADICTION PER PAGE REACHES A MOUNT POINT, AND THE REST OF THE PAGE RENDERS ──
//
// `planContainers` throws at the FIRST contradiction in document order; the call site in
// `../index.js` records it against the offending container and falls back to {@link
// flatPlan}, so every other widget on the page still gets a mount box (UI-SPEC M-3). A page
// carrying two structurally broken containers therefore shows the refusal on the first and
// renders the second as an ordinary top-level widget with no children — recorded as a
// known thinness rather than left to be discovered.

/**
 * Every code {@link ContainerPlanError} can carry, in the order a slot walk can reach them.
 *
 * ENUMERABLE FROM THE MODULE so a diagnostic reader can switch on them exhaustively, rather
 * than discovering the set by reading this file and discovering a new one by shipping a
 * default branch that says nothing.
 *
 * `ENVELOPE-007` document uniqueness is NOT among them, and the omission is deliberate.
 * {@link planContainers} takes the first entry on a duplicate and says so below; a second
 * enforcement point here would be a second thing to keep correct, and the one that drifted
 * would be the one nobody was reading. `@webnubs/content-validate/envelope-structure`
 * reports it, because that is a fact about the DOCUMENT rather than about what a learner is
 * shown. The five below are repeated by this host precisely because they decide what a
 * learner is shown — including `duplicate-slot-id`, which is a fact about ONE entry rather
 * than about the document, and which decides whether a step is blank forever.
 *
 * @type {ReadonlyArray<string>}
 */
export const CONTAINER_STRUCTURE_CODES = Object.freeze([
  'duplicate-slot-id',
  'dangling-slot',
  'self-claim',
  'double-claim',
  'claim-cycle',
]);

/**
 * The two catalog keys every structural refusal renders — UI-SPEC CW-8.
 *
 * ONE KEY PAIR FOR EVERY CODE, on `chrome/mount.js`'s own reasoning for the integrity
 * refusals: the learner-facing distinction between a dangling slot, a double claim, a self
 * claim, a ring of claims and a repeated slot id is nil — all of them mean this part of
 * the activity is not here and whoever published it has to fix it — and inventing a copy per
 * code would be one more chance each to leak an internal. No new surface, no new treatment,
 * no new placement.
 *
 * @type {Readonly<{headingKey: string, bodyKey: string}>}
 */
export const CONTAINER_STRUCTURE_NOTICE = Object.freeze({
  headingKey: 'viewer/mount/structure/heading',
  bodyKey: 'viewer/mount/structure/body',
});

/**
 * A structural contradiction in the container structure of one envelope.
 *
 * Built on `WidgetIntegrityError`'s shape — a stable machine-readable `code`, a message
 * written for an operator, and a `detail` bag — because the two are the same kind of thing
 * arriving by different routes, and a second error shape would be a second thing for
 * `chrome/mount.js` to know about.
 *
 * IT NAMES THE CONTAINER RATHER THAN THE SLOT, because the container's mount point is where
 * the refusal is rendered: UI-SPEC E1's `error` row puts a structurally invalid container's
 * refusal at that container's own place in the flow, and M-3 keeps the rest of the page
 * unaffected. A refusal that could not say which mount point it belonged to would have to
 * take down the page.
 *
 * ── THREE FIELDS AND THREE AUDIENCES, WHICH IS WHY THEY ARE SEPARATE ──
 *
 * `code` is machine-readable and is deliberately NOT the learner-facing string. `message`
 * and `detail` are the OPERATOR's: they name the container, the slot and the child, because
 * somebody has to be able to find the fault in the document, and they carry no module path,
 * no URL, no hash and no stack — `LIFECYCLE-026`'s list, which binds a diagnostic too.
 * `noticeCopy` is the LEARNER's, and it is two catalog keys rather than a sentence: the
 * learner-facing surface renders the catalog string and NOTHING from this object, so the
 * guarantee that no identifier reaches a learner is an absence of a path rather than a
 * filter somebody has to keep correct. `04-UI-SPEC.md` C-2 makes the same split for a
 * configVersion mismatch.
 */
export class ContainerPlanError extends Error {
  /**
   * @param {string} message
   * @param {{code: string, widgetId: string, detail?: object}} details
   */
  constructor(message, { code, widgetId, detail = {} }) {
    super(message);
    this.name = 'ContainerPlanError';
    this.code = code;
    this.widgetId = widgetId;
    this.detail = Object.freeze({ ...detail });
    this.noticeCopy = CONTAINER_STRUCTURE_NOTICE;
  }
}

/**
 * @typedef {object} SlotPlacement
 * @property {string} slotId The stable identifier the container knows this place by
 *   (ENVELOPE-031, CONTAINER-007).
 * @property {string} label The authored plain-text name of the child this slot holds
 *   (ENVELOPE-032).
 * @property {number} [at] The authored time of this slot, in seconds (ENVELOPE-044). Present
 *   only when the slot carries one; an untimed placement has no `at` key at all.
 * @property {string} childWidgetId The claimed child's identity. HOST-SIDE ONLY — it is
 *   never pushed into the container, because CONTAINER-024's whole subject is a child's
 *   identity and position travelling through container code.
 * @property {object} entry The claimed child's own widget entry.
 * @property {number} position The child's zero-based place among its parent's children
 *   (D-18).
 */

/**
 * @typedef {object} ContainerPlan
 * @property {ReadonlyArray<object>} topLevel The entries that no container claimed, in
 *   authored order.
 * @property {Map<string, ReadonlyArray<SlotPlacement>>} slotsOf Container `widgetId` to its
 *   ordered slot list. A container with `slots: []` is present here with an empty array,
 *   because ENVELOPE-031 makes an absent `slots` and an empty one different facts.
 * @property {Map<string, string>} claimedBy Child `widgetId` to the container that claimed
 *   it.
 * @property {Map<object, Readonly<{parent: string | null, position: number}>>} placementOf
 *   Each entry to what the context table records for it. Keyed by the ENTRY OBJECT rather
 *   than by `widgetId`, on the reason `byRef` in `index.js` gives for its own key: identity
 *   is exact, whereas a `widgetId` lookup would be a second place depending on
 *   ENVELOPE-007's uniqueness holding and would silently pick the first of two duplicates.
 */

/**
 * Read the container structure off an envelope's widget list.
 *
 * @param {unknown} widgets The envelope's `widgets` array.
 * @returns {Readonly<ContainerPlan>}
 * @throws {ContainerPlanError} On a structural contradiction. See this file's header for
 *   which of D-03's four are refused in this slice and which plan brings the rest.
 */
export function planContainers(widgets) {
  const entries = Array.isArray(widgets) ? widgets : [];

  /**
   * Entry by its authored identity.
   *
   * FIRST WINS ON A DUPLICATE, AND THAT IS NOT THIS FILE'S RULE TO MAKE. ENVELOPE-007's
   * document-uniqueness is not expressible in JSON Schema and is checked by
   * `packages/content-validate`; a second enforcement point here would be a second thing to
   * keep correct, and the one that drifted would be the one nobody was reading.
   *
   * @type {Map<string, object>}
   */
  const byWidgetId = new Map();
  for (const entry of entries) {
    const widgetId = /** @type {any} */ (entry)?.widgetId;
    if (typeof widgetId !== 'string' || widgetId.length === 0) continue;
    if (!byWidgetId.has(widgetId)) byWidgetId.set(widgetId, entry);
  }

  /** @type {Map<string, ReadonlyArray<SlotPlacement>>} */
  const slotsOf = new Map();
  /** @type {Map<string, string>} */
  const claimedBy = new Map();

  /**
   * Which slot of which container made each claim.
   *
   * A SECOND MAP RATHER THAN A RICHER `claimedBy`, because `claimedBy` is part of this
   * module's published shape — `index.js` and the context table read it as child to parent —
   * and widening its value to carry a slot identifier would change a contract for the sake of
   * a diagnostic. This one is local, and it exists so a double-claim refusal can name BOTH
   * slots: a fault naming only the second would leave an operator to search the document for
   * the first, and the two together are the contradiction.
   *
   * @type {Map<string, string>} child `widgetId` → the claiming slot's `slotId`.
   */
  const claimedBySlot = new Map();

  for (const entry of entries) {
    const slots = /** @type {any} */ (entry)?.slots;

    // ABSENT IS NOT EMPTY (ENVELOPE-031). An entry with no `slots` is an ordinary widget and
    // is not entered here at all; an entry whose `slots` is present and empty IS a container
    // — one that composes nothing yet — and is entered with an empty list. A `slots?.length`
    // test anywhere would collapse the two, which is why the test is for the array.
    if (!Array.isArray(slots)) continue;

    const containerWidgetId = /** @type {any} */ (entry).widgetId;

    // AN ENTRY WITH NO IDENTITY CANNOT CLAIM ANYTHING, AND THE TWO LOOPS MUST AGREE ABOUT
    // WHAT A `widgetId` IS. `byWidgetId` above already refuses to index an entry whose
    // `widgetId` is not a non-empty string; without the same test here an entry carrying
    // `slots` and no identity becomes a container keyed by `undefined` — `slotsOf`,
    // `claimedBy` and the context table's `parent` all take that value, and `context.js`
    // refuses it by throwing a `TypeError`. That throw lands inside `answerDiscovery`, a
    // listener for the composed `webnubs:host` event, where DOM dispatch reports it to the
    // global error handler and returns normally: the widget sees `detail.connect === null`,
    // takes its no-host branch, and runs for the rest of the page's life with no state, no
    // telemetry, no announcements and no attribution. Skipping here costs the malformed
    // entry its slots and nothing else.
    if (typeof containerWidgetId !== 'string' || containerWidgetId.length === 0) continue;

    /** @type {SlotPlacement[]} */
    const placed = [];

    /**
     * The slot identities already seen ON THIS ENTRY, to the position that first carried each.
     *
     * PER ENTRY RATHER THAN PER PAGE. A `slotId` names one place within ONE container
     * (ENVELOPE-031, CONTAINER-007), so two different containers each calling a slot `intro`
     * is not a contradiction, and a page-wide set would refuse a page that is well formed.
     * A `Map` rather than a `Set` so the refusal can name BOTH slots, for the reason
     * `claimedBySlot` above gives for existing.
     *
     * @type {Map<string, number>}
     */
    const slotIdFirstAt = new Map();

    for (const [position, slot] of slots.entries()) {
      const childWidgetId = /** @type {any} */ (slot)?.childWidgetId;

      // EXACT CODE-UNIT EQUALITY, WHICH IS WHAT A `Map` LOOKUP ALREADY IS. ENVELOPE-031
      // requires the comparison be made with no Unicode normalisation, no case folding and
      // no trimming, and the reason is that it is the rule with one answer: a host that
      // normalised would resolve a slot a host that does not would report broken, and
      // neither could be told it was wrong. `Map` keys compare by SameValueZero over the
      // string's code units, so the required rule is the default here and any deviation
      // from it would have to be written.
      const child = typeof childWidgetId === 'string' ? byWidgetId.get(childWidgetId) : undefined;

      const slotId = /** @type {any} */ (slot)?.slotId;

      // A REPEATED SLOT ID REFUSES FIRST, AND IT IS FIRST FOR TWO REASONS. Every message
      // below names the slot BY its id, and "in slot intro" identifies nothing when two
      // slots answer to it. And its consequence is the one with no symptom: the repeated
      // place would render an empty box for the whole session while the availability record
      // and the declared-gate set both collapsed the two ids to one key — see this file's
      // header. `content-validate` reports the same code at the validator tier.
      //
      // SHAPE IS NOT THIS FUNCTION'S SUBJECT, on the same reasoning that keeps the four
      // below about relations: a `slotId` that is not a non-empty string participates in no
      // relation, and calling two absences a duplicate would invent one.
      if (typeof slotId === 'string' && slotId.length > 0) {
        const firstAt = slotIdFirstAt.get(slotId);
        if (firstAt !== undefined) {
          throw new ContainerPlanError(
            `The container "${String(containerWidgetId)}" carries two slots named ` +
              `"${slotId}": the one at position ${firstAt} and the one at position ` +
              `${position}. A slotId is the identity of ONE place within one container ` +
              '(ENVELOPE-031), and every host mechanism that reads it is keyed by it — the ' +
              'repeated place would receive no child and stay blank for the whole session, ' +
              'and one of the two slots’ gates would be discarded with nothing reporting ' +
              'it. The container was not mounted (D-03).',
            {
              code: 'duplicate-slot-id',
              widgetId: String(containerWidgetId),
              detail: {
                slotId,
                position,
                firstPosition: firstAt,
              },
            },
          );
        }
        slotIdFirstAt.set(slotId, position);
      }

      // ONE REFUSAL PER SLOT, ON A STATED PRECEDENCE, AND THE PRECEDENCE IS THE ARGUMENT.
      // A slot that names nothing findable can say nothing else about itself, so dangling
      // comes first. A container naming its own identity is the degenerate cycle and the most
      // specific statement of one, so self-claim precedes the double claim. A longer ring
      // (ENVELOPE-047) is a property of several claims together and is found after this walk.
      // `packages/content-validate/src/envelope-structure.js` applies the same order,
      // deliberately: the two tiers are independent, but a page that refused for one reason
      // here and a different one there would make a diagnostic pair impossible to read.

      if (child === undefined) {
        throw new ContainerPlanError(
          `The container "${String(containerWidgetId)}" claims, in slot ` +
            `"${String(slotId)}", a child "${String(childWidgetId)}" that no entry of this ` +
            'envelope carries. ENVELOPE-031 requires a slot to name the widgetId of exactly ' +
            'one other entry, compared code unit by code unit. The container was not ' +
            'mounted: a container that silently dropped a step would show a learner a ' +
            'shorter activity than the one the author published, and nothing would report ' +
            'it (D-03).',
          {
            code: 'dangling-slot',
            widgetId: String(containerWidgetId),
            detail: {
              slotId: String(slotId),
              childWidgetId: String(childWidgetId),
            },
          },
        );
      }

      if (childWidgetId === containerWidgetId) {
        throw new ContainerPlanError(
          `The container "${String(containerWidgetId)}" claims itself, in slot ` +
            `"${String(slotId)}". A container is not one of its own children and the cycle ` +
            'has no reading a host could render. The container was not mounted; nothing was ' +
            'placed in that slot and no winner was chosen between the two readings (D-03).',
          {
            code: 'self-claim',
            widgetId: String(containerWidgetId),
            detail: {
              slotId: String(slotId),
              childWidgetId: String(childWidgetId),
            },
          },
        );
      }

      const firstClaimant = claimedBy.get(childWidgetId);
      if (firstClaimant !== undefined) {
        throw new ContainerPlanError(
          `The child "${String(childWidgetId)}" is claimed twice: by the container ` +
            `"${String(firstClaimant)}" in slot "${String(claimedBySlot.get(childWidgetId))}", ` +
            `and again by "${String(containerWidgetId)}" in slot "${String(slotId)}". A ` +
            'widget appears in exactly one place, and neither claim is more authoritative ' +
            'than the other. The container was not mounted: honouring either would decide ' +
            'something the author did not, and the learner would be graded against it ' +
            '(D-03, ENVELOPE-040).',
          {
            code: 'double-claim',
            widgetId: String(containerWidgetId),
            detail: {
              slotId: String(slotId),
              childWidgetId: String(childWidgetId),
              claimedBy: String(firstClaimant),
              claimedBySlotId: String(claimedBySlot.get(childWidgetId)),
            },
          },
        );
      }

      claimedBy.set(childWidgetId, containerWidgetId);
      claimedBySlot.set(childWidgetId, String(slotId));
      placed.push(
        Object.freeze({
          slotId,
          label: /** @type {any} */ (slot).label,
          ...(Object.hasOwn(Object(slot), 'at') ? { at: /** @type {any} */ (slot).at } : {}),
          childWidgetId,
          entry: child,
          position,
        }),
      );
    }

    slotsOf.set(containerWidgetId, Object.freeze(placed));
  }

  // ── A RING OF CLAIMS (ENVELOPE-047) ──
  //
  // Each slot above was fine on its own, so only following claims upward finds this. Every
  // entry has one claimant at most, so the walk from any container either reaches the top
  // level or loops, and a loop is rootless: its members would be placed by nobody and shown
  // nowhere. Refused, naming the first container on the ring in document order, so the
  // refusal renders at a mount point a reader can find.
  const ring = firstRing(entries, claimedBy);
  if (ring !== undefined) {
    const names = ring.map((id) => `"${id}"`).join(', ');
    throw new ContainerPlanError(
      `The containers ${names} hold one another in a ring: the claims, followed upward and starting at ` +
        `"${ring[0]}", return to it, so none of them has a place on the page. ENVELOPE-047 ` +
        'forbids a cycle of claims. The page was not assembled from any container’s slots; ' +
        `this refusal is shown at "${ring[0]}" and every other widget renders on its own.`,
      { code: 'claim-cycle', widgetId: ring[0], detail: { ring } },
    );
  }

  // THE SUBTRACTION. Everything no container actually PLACED, in authored order.
  //
  // KEYED BY ENTRY IDENTITY RATHER THAN BY `widgetId`, and the difference is a whole widget on
  // the page. `byWidgetId` takes the first entry on a duplicate, so a container that claims a
  // duplicated id places exactly ONE of the two entries carrying it — but a `claimedBy.has()`
  // test reads the STRING and removes BOTH, and the one that was never placed then appears
  // nowhere: not top-level, not in any slot, not in `slotsOf`. That is precisely the silent
  // shortening the `dangling-slot` message above says must never happen — a learner shown a
  // shorter activity than the one the author published, with nothing reporting it (D-03).
  // Identity cannot express that state, because the set is built FROM the placements. It is
  // also why `placementOf` is keyed by the entry object rather than by `widgetId`.
  /** @type {Set<object>} */
  const placedEntries = new Set();
  for (const placed of slotsOf.values()) {
    for (const slot of placed) placedEntries.add(slot.entry);
  }
  const topLevel = entries.filter((entry) => !placedEntries.has(entry));

  return Object.freeze({
    topLevel: Object.freeze(topLevel),
    slotsOf,
    claimedBy,
    placementOf: placementsFor(topLevel, slotsOf),
  });
}

/**
 * The first ring of claims, starting at its first member in document order, in claim order.
 *
 * @param {ReadonlyArray<unknown>} entries
 * @param {Map<string, string>} claimedBy Child `widgetId` to its claiming container.
 * @returns {string[] | undefined}
 */
function firstRing(entries, claimedBy) {
  for (const entry of entries) {
    const start = /** @type {any} */ (entry)?.widgetId;
    if (typeof start !== 'string' || !claimedBy.has(start)) continue;
    /** @type {string[]} */
    const path = [];
    let current = start;
    while (claimedBy.has(current) && !path.includes(current)) {
      path.push(current);
      current = /** @type {string} */ (claimedBy.get(current));
    }
    if (current === start) return path;
  }
  return undefined;
}

/**
 * How deep an entry sits: 1 at the top level, one more for each container above it.
 *
 * CONTAINER-003 asks for a diagnostic past depth three, and this is the number it reads.
 *
 * @param {Readonly<ContainerPlan>} plan
 * @param {string} widgetId
 * @returns {number}
 */
export function depthOf(plan, widgetId) {
  let depth = 1;
  let current = widgetId;
  /** @type {Set<string>} */
  const seen = new Set();
  while (plan.claimedBy.has(current) && !seen.has(current)) {
    seen.add(current);
    current = /** @type {string} */ (plan.claimedBy.get(current));
    depth += 1;
  }
  return depth;
}

/**
 * The plan a viewer falls back to when the structure refused.
 *
 * EVERY ENTRY TOP-LEVEL, WHICH IS WHAT A PAGE WITH NO CONTAINER IS. The offending
 * container's own mount point renders the refusal; the rest of the page renders, which is
 * UI-SPEC M-3 applied to a structural fault rather than to an integrity one. The
 * alternative — rendering nothing at all — would make one bad slot list cost a learner
 * every activity on the page.
 *
 * @param {unknown} widgets
 * @returns {Readonly<ContainerPlan>}
 */
export function flatPlan(widgets) {
  const entries = Array.isArray(widgets) ? [...widgets] : [];
  return Object.freeze({
    topLevel: Object.freeze(entries),
    slotsOf: new Map(),
    claimedBy: new Map(),
    placementOf: placementsFor(entries, new Map()),
  });
}

/**
 * What the context table records for every entry: its parent and its place within it.
 *
 * D-18. A top-level widget's `parent` is `null` and its position is its place on the page; a
 * child's `parent` is the claiming container's `widgetId` and its position is its place
 * among that container's children. A page-wide index on a nested child describes nothing
 * anyone would ask for and drifts as unrelated parts of the page change, which is why the
 * two readings are not merely different but one of them is useless.
 *
 * @param {ReadonlyArray<object>} topLevel
 * @param {Map<string, ReadonlyArray<SlotPlacement>>} slotsOf
 * @returns {Map<object, Readonly<{parent: string | null, position: number}>>}
 */
function placementsFor(topLevel, slotsOf) {
  /** @type {Map<object, Readonly<{parent: string | null, position: number}>>} */
  const placementOf = new Map();

  topLevel.forEach((entry, position) => {
    placementOf.set(entry, Object.freeze({ parent: null, position }));
  });

  for (const [containerWidgetId, placed] of slotsOf) {
    for (const slot of placed) {
      placementOf.set(
        slot.entry,
        Object.freeze({ parent: containerWidgetId, position: slot.position }),
      );
    }
  }

  return placementOf;
}
