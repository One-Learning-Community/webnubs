// The host's three container-facing property writes: a child's own availability, a
// container's per-slot availability map, and a container's aggregate.
//
// ── A PROPERTY WRITE, ON `applyPreferences`'s SHAPE, AND NOT A CHANNEL FRAME ──
//
// CONTAINER-016 closes the channels between a widget and its host at three shapes, and the
// second of them — host-to-widget push — is what CONTAINER-021 obliges a host to use when it
// tells a child whether it is available. THIS REPOSITORY HAS TWO REALISATIONS OF THAT ONE
// SHAPE. `packages/widget-base/src/channel.js` carries a framed push kind, and
// `packages/viewer/src/chrome/preferences.js` writes flat properties onto the element before
// it is connected. This file is the SECOND, and the choice is deliberate rather than
// incidental: the viewer already delivers `contentLanguage`, `reducedMotion` and `contrast`
// as properties in exactly this window, so a framed push here would be a second mechanism
// for one specification shape — which is the thing CONTAINER-016's rationale warns about,
// "an unnamed mechanism gets built once per implementation, each time slightly differently".
// Two of them then have to be kept in agreement forever.
//
// Said here so the next reader does not add the other one.
//
// ── ALL THREE ARE ASSIGNED UNCONDITIONALLY, AND THE REASON IS `applyPreferences`'s OWN ──
//
// Transcribed rather than restated loosely, because the argument is exact. A conditional
// assignment reintroduces the undefined property this mechanism exists to close: a property
// left undefined is a property the widget's own default answers, silently and in either
// direction. A container initialising its own `available` to `true` shows a learner a locked
// step as though it were open, and one initialising it to `false` withholds a step nobody
// gated. Neither is the widget's call to make and neither produces an error anywhere.
//
// So the delivery fixture in `packages/viewer/test/gating.test.js` tests for PRESENCE as
// well as for value, for exactly that reason: `false` and absent look alike to a widget that
// initialises its own field to `false`, and they are not the same fact — one is the host's
// answer and the other is nobody's.
//
// ── OQ-3: TWO OF THESE THREE PUSHES ARE REQUIRED BY NO `CONTAINER` REQUIREMENT ──
//
// Recorded here rather than left to be discovered, per 05.3's D-10 and this phase's research
// Open Question 3. CONTAINER-021 obliges a host to deliver a CHILD's own availability to
// THAT CHILD, and that is the only one of the three the specification demands. The per-slot
// availability MAP pushed to the container, and the AGGREGATE pushed to the container, are
// host obligations this implementation invented.
//
// They are legitimate, and the licence is precise. CONTAINER-010 forbids a container
// COMPUTING an aggregate of its children; it does not forbid a container RECEIVING one, and
// D-16 chooses the aggregate push deliberately in order to put that boundary under real
// pressure — a container that renders a number it could not have produced is the strongest
// available demonstration that the arithmetic is the host's. The availability map is the same
// distinction one level along: the container receives booleans and decides nothing.
//
// But a legitimate invention is still an invention, and an unnamed one gets rebuilt slightly
// differently by the next implementer.
//
// ── THE MINOR THAT COULD HAVE NAMED THIS SHAPE CAME, AND DELIBERATELY DID NOT ──
//
// The `09-container.md` minor that amended CONTAINER-013 and added CONTAINER-031 had the
// question in front of it and refused it, with a reason: the push shape is something this
// building INVENTED rather than found, whereas that minor's warrant was the three holes the
// building FOUND. So the shape stays unnamed by the specification, and it stays documented
// here with its argument, which is where it was already.
//
// This is recorded as an open item owed to the completion document rather than as a gap this
// file should close on its own initiative. Nothing below has changed; what changed is that
// "may be named later" is now "was considered and left to a later decision".
//
// ── AND WHAT THE MAP MAY NOT CARRY ──
//
// See {@link availabilityRecord}. One boolean per slot id, and the argument is GT-3's.

/**
 * The property a CHILD is told its own availability through (CONTAINER-021).
 *
 * A flat boolean rather than an object, on the shape A11Y-010 and A11Y-011 name for the
 * preferences: it is the shape a vanilla implementer declares in `static properties` without
 * knowing anything about this host.
 *
 * PART OF THE WIDGET-FACING CONTRACT. A third-party child that wants to present its own
 * locked state — which is what CONTAINER-021's rationale says being told is FOR, since "a
 * widget cannot announce a state it does not know it is in" — matches this name.
 */
export const CHILD_AVAILABILITY_PROPERTY = 'available';

/**
 * The property a CONTAINER receives its per-slot availability map through.
 *
 * Not required by any CONTAINER requirement. See this file's header.
 */
export const SLOT_AVAILABILITY_PROPERTY = 'slotAvailability';

/**
 * The property a CONTAINER receives its aggregate through (D-16).
 *
 * Not required by any CONTAINER requirement either, and the name is the one that
 * already shipped: it is here so the contract is written down in one place rather than
 * spelled out at a call site in `index.js`.
 */
export const AGGREGATE_PROPERTY = 'aggregate';

/**
 * The per-slot availability map, in the form the container is handed it.
 *
 * ── ONE BOOLEAN PER SLOT ID, AND NOTHING ELSE ON IT (GT-3) ──
 *
 * No condition, no sibling identifier, no aspect name, no aspect value, and above all no
 * reason string. A reason on this push would put a SIBLING's state onto the container's
 * surface — the container would learn that `intro` has not been attempted, which is a fact
 * about another widget's learner state that it has no business holding. CONTAINER-019's
 * rationale calls exactly that "a worse privilege leak than the direct element access
 * CONTAINER-017 forbids — worse because it is sanctioned, and therefore nobody looks at it".
 * A reason field would be that leak with the sanction written down: nobody would have to
 * break a rule to use it.
 *
 * The container is third-party code and everything on this object is visible to it and to
 * anything it is composed with. That is why the refusal below is a THROW rather than a
 * filter: silently dropping a non-boolean would let a caller add a richer value, see it
 * disappear, and not know why — and the next hand would "fix" it by widening the push.
 *
 * ── A PLAIN OBJECT HERE, THOUGH EVERY MAP INSIDE THE HOST IS A `Map` ──
 *
 * The host's own tables are `Map`s because a slotId is authored data. This one crosses into
 * a widget, where a plain keyed object is what a third-party implementer can read without
 * knowing anything about this host, and it is what serialises — which is what lets GT-3 be
 * asserted on the BYTES rather than on a property read that a getter could answer twice.
 * `Object.create(null)` is what makes that safe: with no prototype, a slot called `__proto__`
 * is an ordinary own key rather than a write through to `Object.prototype`.
 *
 * Frozen, because a container has no business editing the map it was handed.
 *
 * @param {ReadonlyMap<string, boolean>} availability
 * @returns {Readonly<Record<string, boolean>>}
 */
export function availabilityRecord(availability) {
  const record = Object.create(null);

  for (const [slotId, available] of availability) {
    if (typeof available !== 'boolean') {
      throw new TypeError(
        `The availability pushed for the slot "${String(slotId)}" is not a boolean. The map ` +
          'a container receives carries one boolean per slot id and nothing else — no ' +
          'condition, no sibling identifier, no aspect name, no aspect value and no reason ' +
          'string — because a container is third-party code and anything on this object is ' +
          'a fact about a sibling’s learner state that it can read, store, or key its own ' +
          'behaviour on.',
      );
    }

    Object.defineProperty(record, slotId, {
      value: available,
      enumerable: true,
      writable: false,
      configurable: false,
    });
  }

  return Object.freeze(record);
}

/**
 * Tell one child whether it is available (CONTAINER-021).
 *
 * A NON-OBJECT OR `null` TARGET IS A NO-OP RATHER THAN A THROW, exactly as `applyPreferences`
 * handles it and for the same reason: a host that failed to mount a widget because it could
 * not write a property would be a worse outcome than the one this returns, and this function
 * is called from the mount path where a refusal has somewhere better to be rendered.
 *
 * @param {Element & {available?: boolean}} element
 * @param {boolean} available
 * @returns {void}
 */
export function applyChildAvailability(element, available) {
  if (element === null || typeof element !== 'object') return;

  /** @type {any} */ (element)[CHILD_AVAILABILITY_PROPERTY] = available;
}

/**
 * Hand one container its per-slot availability map and its aggregate.
 *
 * Both written every time this is called, in the absent arm as much as in the scored one.
 * See this file's header for why neither is conditional.
 *
 * @param {Element} element
 * @param {{availability: ReadonlyMap<string, boolean>, aggregate: Readonly<object>}} values
 * @returns {void}
 */
export function applyContainerPush(element, { availability, aggregate }) {
  if (element === null || typeof element !== 'object') return;

  /** @type {any} */ (element)[SLOT_AVAILABILITY_PROPERTY] = availabilityRecord(availability);
  /** @type {any} */ (element)[AGGREGATE_PROPERTY] = aggregate;
}
