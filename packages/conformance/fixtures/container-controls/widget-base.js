// The conformant half of every container control in this directory.
//
// ── WHAT THIS DIRECTORY IS FOR ──
//
// `src/assertions/container.js` emits eight requirement identifiers. An assertion nobody has
// seen fail is an assertion nobody has seen, so each of the eight is demonstrated here against
// a container that violates exactly that requirement and nothing else. The conformant control
// beside them is the other arm of the same experiment: an assertion graded only against
// violations cannot distinguish "this finds the violation" from "this fails everything it is
// pointed at".
//
// NOTHING IN THIS DIRECTORY IS A REFERENCE CONTAINER AND NONE OF IT SHOULD BE COPIED AS ONE.
// It is scaffolding for controls, and it is deliberately thinner than the design contract for
// a real container permits — no announcements, no gating, no locale catalog, no refusal
// states, no aggregate readout unless a control's whole point is to have one.
//
// ── THE SLOT LIST ARRIVES AS A HOST-PUSHED PROPERTY, AND THE SHAPE IS BORROWED RATHER THAN
// ── SPECIFIED ──
//
// `CONTAINER-004` puts the instantiation and the slot assignment on the host and
// `CONTAINER-007` requires the slot to be named by a stable identifier recorded in the content
// envelope. NOTHING IN THE SPECIFICATION SAYS HOW A CONTAINER LEARNS ITS OWN SLOT LIST. That
// gap is recorded against the reference implementation as a finding rather than filled here,
// and this fixture adopts one plausible shape — an array of `{slotId, label}` on a `slots`
// property — because a fixture has to pick something to render.
//
// THE ASSERTIONS DO NOT KNOW THAT NAME. `src/assertions/container.js` is handed the property
// bag by its caller and applies it verbatim; the caller reads it from a JSON file the operator
// names in the environment. So a third party's container that learns its slots some entirely
// other way is graded by the same code, and the only thing they supply is the bag. If the
// suite had hard-coded `slots` it would have specified, by accident and in a grader, the very
// mechanism the specification declines to state.
//
// ── WHAT THE CONFORMANT BASE DOES, IN THE ORDER THE REQUIREMENTS APPEAR ──
//
//   CONTAINER-005  It constructs no child. `document.createElement` appears here exactly
//                  three times — a wrapper, a heading, a button — and every tag name is a
//                  built-in. Nothing in this file names a hyphenated tag, imports a module,
//                  or touches the element registry.
//   CONTAINER-010  It computes no aggregate. It hears the fixture score event (see
//                  `container-children/widget-base.js` for why that event exists) and does
//                  nothing with it, which is what makes `aggregating/` a control for this
//                  requirement alone.
//   CONTAINER-017  It reads no property of a child, calls no method on one but `focus`, and
//                  traverses no child's root. The single permitted call is fenced at its site
//                  in `offerFocus` below.
//   CONTAINER-022  It stores nothing. It declares no service and holds no child value.
//   CONTAINER-024  It writes nothing onto a child — no reference to itself, no identity, no
//                  position.
//   CONTAINER-026  It moves focus into a child by calling `FOCUS-001`'s method on the element
//                  in the current slot.
//   CONTAINER-027  A child that declines is not called again, and focus falls to this
//                  container's own heading rather than nowhere.

/** The host-discovery event type (CHANNEL-001). */
export const HOST_EVENT_TYPE = 'webnubs:host';

/** The specification revision these fixtures were written against (CHANNEL-003). */
export const PROTOCOL_REVISION = '0.3.0-draft';

/** The fixture-owned score event a child dispatches. Not a protocol event. */
export const SCORE_EVENT_TYPE = 'webnubs-fixture:score';

/** The id of the container's own step heading — its terminal focus candidate. */
export const HEADING_ID = 'control-step-heading';

/** The id carried by the CURRENT step's slot, and by no other. */
export const CURRENT_SLOT_ID = 'control-current-slot';

/** Three dot-separated integers with an optional pre-release tag, anchored at both ends. */
const REVISION_PATTERN = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/;

/**
 * Whether this container may adopt a host announcing a given revision (CHANNEL-004).
 *
 * MAJORS EQUAL AND THE HOST'S MINOR AT LEAST THIS ONE'S, WHICH IS NOT WHAT THIS FILE FIRST
 * DID AND THE DIFFERENCE COST A CONTROL. It compared the two revisions for STRICT EQUALITY;
 * the suite's minimal host announces `0.4.0-draft` and these fixtures are written against
 * `0.3.0-draft`, so every control in this directory silently fell through to no host at all.
 * `../stateful/` then wrote no state, and the assertion that grades CONTAINER-022 passed it —
 * a negative control that had stopped being one, and a verdict that looked identical to a
 * container behaving correctly.
 *
 * @param {unknown} hostRevision
 * @returns {boolean}
 */
function isCompatible(hostRevision) {
  if (typeof hostRevision !== 'string') return false;
  const host = REVISION_PATTERN.exec(hostRevision);
  const mine = REVISION_PATTERN.exec(PROTOCOL_REVISION);
  if (host === null || mine === null) return false;
  return host[1] === mine[1] && Number(host[2]) >= Number(mine[2]);
}

export class ContainerControlWidget extends HTMLElement {
  /** Overridden where a control needs a service; an empty declaration is never a full grant. */
  static capabilities = Object.freeze([]);

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    /** The host-pushed slot list: `[{slotId, label}]`. See the header. */
    this.slots = null;
    this.currentStep = 0;
    this.services = null;
    this.discovered = false;
    /** Every fixture score this container has HEARD. Heard is not computed. */
    this.heardScores = [];
  }

  connectedCallback() {
    if (!this.discovered) {
      this.discovered = true;
      // AWAITED, AND AN EARLIER VERSION OF THIS FILE DID NOT AWAIT IT. `connect` on the
      // suite's minimal host is an `async function`, so what comes back is a PROMISE — an
      // object, which a shape test accepts — and `this.services?.writeState?.(...)` in
      // `../stateful/` was then an optional call on a property a promise does not have. It
      // did nothing, silently, and the assertion that grades CONTAINER-022 passed a fixture
      // whose entire purpose is to fail it. CHANNEL-002's split handshake is what makes the
      // await safe: presence and compatibility are decided synchronously, during the
      // dispatch, and only the grant takes time.
      this.acquire();

      // HEARD AND RECORDED, NEVER ACTED ON. A conformant container may know a child scored —
      // the event bubbles through it whether it listens or not — and `CONTAINER-010` forbids
      // COMPUTING an aggregate rather than hearing a number.
      this.addEventListener(SCORE_EVENT_TYPE, (event) => {
        this.heardScores.push(event.detail?.score);
      });
    }
    this.renderShell();
  }

  /**
   * Dispatch discovery, decide, and connect. Resolves on every path and never rejects.
   *
   * @returns {Promise<void>}
   */
  async acquire() {
    const detail = { version: null, connect: null };
    this.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));

    if (typeof detail.connect !== 'function') return;
    if (!isCompatible(detail.version)) return;

    try {
      const granted = await detail.connect({
        capabilities: this.constructor.capabilities,
        widgetName: this.localName,
      });
      this.services = granted !== null && typeof granted === 'object' ? granted : null;
    } catch {
      // A host that refuses is a host this control does not have, and a throw escaping here
      // would reach a page whose purpose is grading the container this fixture stands in for.
      this.services = null;
    }
  }

  /**
   * The slot list, or an empty array when the host has pushed nothing usable.
   *
   * @returns {Array<{slotId: string, label: string}>}
   */
  places() {
    if (!Array.isArray(this.slots)) return [];
    return this.slots.filter(
      (place) => place !== null && typeof place === 'object' && typeof place.slotId === 'string',
    );
  }

  /**
   * Build the chrome and one wrapper per slot. Rebuilt in full on every step change, which is
   * a fixture's licence rather than a container's: a real one has a rendering library.
   *
   * @returns {void}
   */
  renderShell() {
    const places = this.places();
    const root = this.shadowRoot;
    root.replaceChildren();

    const heading = document.createElement('p');
    heading.id = HEADING_ID;
    heading.tabIndex = -1;
    heading.textContent =
      places.length === 0
        ? 'No steps'
        : `Step ${this.currentStep + 1} of ${places.length}: ${places[this.currentStep]?.label ?? ''}`;
    root.append(heading);

    const region = document.createElement('div');
    region.setAttribute('role', 'group');
    region.setAttribute('aria-labelledby', HEADING_ID);
    for (const [index, place] of places.entries()) {
      const wrapper = document.createElement('div');
      // THE HIDING IS ON THE CONTAINER'S OWN WRAPPER AND NEVER ON THE CHILD. A non-current
      // step's assigned child is removed from the accessibility tree and from the tab order
      // by a `display: none` ancestor in the flattened tree, and the container touches
      // nothing belonging to the child to achieve it.
      wrapper.style.display = index === this.currentStep ? 'block' : 'none';
      const slot = document.createElement('slot');
      slot.setAttribute('name', place.slotId);
      if (index === this.currentStep) slot.id = CURRENT_SLOT_ID;
      wrapper.append(slot);
      region.append(wrapper);
    }
    root.append(region);

    if (places.length > 1) {
      root.append(
        this.control('Previous step', () => this.move(-1)),
        this.control('Next step', () => this.move(1)),
      );
    }

    this.decorate(root, places);
  }

  /**
   * A button. Built from real elements and text, never from a markup string.
   *
   * @param {string} label
   * @param {() => void} onPress
   * @returns {HTMLButtonElement}
   */
  control(label, onPress) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', onPress);
    return button;
  }

  /**
   * Anything a control adds to the rendered output. The conformant base adds nothing.
   *
   * THE PARAMETERS ARE DECLARED AND THE BODY IS EMPTY, which is the shape a seam has: every
   * subclass in this directory overrides this and each of them needs both arguments, so a
   * base that took none would make the deviation in each control a different signature rather
   * than a different body.
   *
   * @param {ShadowRoot} root The container's own root, after the chrome has been built.
   * @param {Array<{slotId: string, label: string}>} places The slot list, filtered.
   * @returns {void}
   */
  decorate(root, places) {
    // BOTH PARAMETERS ARE NAMED AND NEITHER IS USED, WHICH IS WHAT A SEAM LOOKS LIKE. Every
    // subclass in this directory overrides this and each of them needs both, so a base that
    // took none would make each control's deviation a different SIGNATURE rather than a
    // different body — and a reader comparing a control against this file would have to work
    // out whether the difference was the point.
    void root;
    void places;
  }

  /**
   * An index move over the pushed slot list, clamped at both ends.
   *
   * NOT ARITHMETIC OVER CHILDREN. `CONTAINER-010` is about computing, deriving or reporting an
   * aggregate of a container's children; moving a cursor along a list reaches for no child and
   * produces no number a learner is graded on.
   *
   * @param {number} delta
   * @returns {void}
   */
  move(delta) {
    const total = this.places().length;
    const next = Math.min(Math.max(this.currentStep + delta, 0), Math.max(total - 1, 0));
    if (next === this.currentStep) return;
    this.currentStep = next;
    this.renderShell();
    this.focus();
  }

  /**
   * The element the host assigned to the CURRENT step's slot, or `null`.
   *
   * `assignedElements()` IS A METHOD ON THIS CONTAINER'S OWN `<slot>` NODE and answers with the
   * light-DOM elements the host assigned. It is not a reach into any of them: nothing here
   * reads a property of what comes back, calls any other method on it, or enters its root.
   * `CONTAINER-017`'s three prohibitions are each about the CHILD, and this is a read of a node
   * this container rendered.
   *
   * @returns {{focus: () => unknown} | null}
   */
  assignedToCurrentStep() {
    const slot = this.shadowRoot.getElementById(CURRENT_SLOT_ID);
    if (slot === null || typeof slot.assignedElements !== 'function') return null;
    const assigned = slot.assignedElements();
    return assigned.length === 0 ? null : assigned[0];
  }

  /**
   * `FOCUS-001`, and the two-link chain `CONTAINER-026` and `CONTAINER-027` govern.
   *
   * Link one is the focus METHOD on the element in the current slot — never an element inside
   * its root, and never a query into it. Link two is this container's own heading, which
   * terminates: one call to the child, then the heading, then stop. `FOCUS-004` forbids a
   * second call in response to one attempt, and a retry loop with a learner's cursor in it
   * cannot terminate.
   *
   * @returns {boolean}
   */
  focus() {
    if (!this.isConnected) return false;
    if (this.offerFocus()) return true;

    const heading = this.shadowRoot.getElementById(HEADING_ID);
    if (heading === null) return false;
    heading.focus();
    return this.shadowRoot.activeElement === heading;
  }

  /**
   * Offer focus to the current child, once.
   *
   * THE ONE PERMITTED CALL, FENCED AT ITS SITE. `CONTAINER-017` carves out the focus method
   * and nothing else; a throw from a child is treated as a decline rather than allowed out of
   * a learner's click handler.
   *
   * @returns {boolean}
   */
  offerFocus() {
    const assigned = this.assignedToCurrentStep();
    if (assigned === null) return false;
    try {
      return assigned.focus() === true;
    } catch {
      return false;
    }
  }
}
