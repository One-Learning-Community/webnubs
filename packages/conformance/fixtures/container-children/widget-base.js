// The conformant half of every stub child in this directory.
//
// ── WHY A SHARED BASE HERE, AND WHY IT IS NOT `channel-controls/widget-base.js` ──
//
// The three stubs beside this file differ in exactly one behaviour each — takes focus,
// declines focus, reports a score — and a stub that had also got its discovery handshake
// wrong would make every container verdict graded against it evidence about the child
// rather than about the container. That is the same argument `channel-controls/widget-base.js`
// makes, and it is why this file exists rather than three hand-copied stubs.
//
// It is NOT that file's subclass, and the difference is the point. Those controls exist to be
// wrong about a channel requirement; these exist to be RIGHT about everything, so that
// anything a container assertion sees is the container's doing. Inheriting from a base whose
// siblings are deliberate violations would put a shared surface between the two, and the day
// somebody widened it for a channel control it would widen here too.
//
// ── WHAT THESE STUBS DELIBERATELY DO NOT DO, AND WHY EACH ABSENCE IS LOAD-BEARING ──
//
//   1. NOTHING AFTER CONNECTION. No timer, no observer, no listener on anything but the
//      element's own button, and no work in an animation frame. The container assertions
//      install a property recorder on each child AFTER it has settled and then attribute
//      every read to the container; a stub that read `this.widgetId` from a callback firing
//      later would put its own read into the container's ledger and fail an honest container.
//   2. NO IMPORT OF ANYTHING. Not the substrate, not the parser, not each other beyond this
//      file. A container run puts four widgets on one page and `MODULE-006` is measured on
//      that page; a stub that dragged a runtime module in would move a count that is not
//      about it.
//   3. NO STATE PERSISTENCE. `readState` puts an asynchronous restore on the mount path, and
//      a container assertion that had to wait for three of them would be timing-dependent in
//      a way that has nothing to do with any container requirement.
//
// ── THE SCORE TRAVELS AS A BUBBLING EVENT AS WELL AS THROUGH THE HOST, AND THAT IS WHAT
// ── MAKES ONE NEGATIVE CONTROL POSSIBLE ──
//
// `CONTAINER-010` forbids a container computing an aggregate of its children. The only
// black-box routes to a child's score are reading it off the child — which is
// `CONTAINER-017`, a different requirement — or hearing it. A negative control for
// `CONTAINER-010` that had to read a property would be a control for two requirements at
// once, and evidence about neither. So the scoring stub ALSO dispatches its score as an
// ordinary bubbling `CustomEvent`, which a container can hear without touching anything;
// `fixtures/container-controls/aggregating/` is then wrong about `CONTAINER-010` and about
// nothing else.
//
// Hearing is not computing, and a conformant container that ignores the event is unaffected.

/** The four services a widget may declare, and therefore may call (CHANNEL-008). */
export const DECLARABLE = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** The host-discovery event type (CHANNEL-001). */
export const HOST_EVENT_TYPE = 'webnubs:host';

/** The specification revision these fixtures were written against (CHANNEL-003). */
export const PROTOCOL_REVISION = '0.3.0-draft';

/**
 * The event type the scoring stub dispatches beside its telemetry.
 *
 * A FIXTURE-OWNED NAME UNDER A FIXTURE-OWNED PREFIX. It is not a protocol event and must
 * never be mistaken for one: no requirement names it, no host handles it, and the reference
 * viewer would ignore it. It exists so that a container's score can reach a container's code
 * WITHOUT a property read — see this file's header for why that separation is what makes the
 * `CONTAINER-010` negative control evidence about one requirement.
 */
export const SCORE_EVENT_TYPE = 'webnubs-fixture:score';

/** Three dot-separated integers with an optional pre-release tag, anchored at both ends. */
const REVISION_PATTERN = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/;

/**
 * Take a revision apart, or report that it cannot be read. Never throws.
 *
 * @param {unknown} revision
 * @returns {{major: number, minor: number} | null}
 */
function parseRevision(revision) {
  if (typeof revision !== 'string') return null;
  const match = REVISION_PATTERN.exec(revision);
  if (match === null) return null;
  return { major: Number.parseInt(match[1], 10), minor: Number.parseInt(match[2], 10) };
}

/**
 * Whether a widget may adopt a host announcing a given revision (CHANNEL-004).
 *
 * @param {unknown} hostRevision
 * @param {string} widgetRevision
 * @returns {boolean}
 */
function isCompatible(hostRevision, widgetRevision) {
  const host = parseRevision(hostRevision);
  const widget = parseRevision(widgetRevision);
  if (host === null || widget === null) return false;
  return host.major === widget.major && host.minor >= widget.minor;
}

export class ContainerChildWidget extends HTMLElement {
  /** Overridden where a stub needs a service; an empty declaration is never a full grant. */
  static capabilities = Object.freeze([]);

  constructor() {
    // Initialising this element's own fields is the only thing permitted here
    // (LIFECYCLE-001). The root is opened explicitly because axe-core cannot traverse a
    // closed one at all (MODULE-020), and because the container assertions' focus probes
    // read `activeElement` through it.
    super();
    this.attachShadow({ mode: 'open' });
    this.label = 'Container child';
    this.services = null;
    this.discovered = false;
  }

  connectedCallback() {
    this.renderShell();

    // Discovery is attempted exactly once per element and its outcome is final for the life
    // of the element (CHANNEL-006). A container may move a child between parents; a stub
    // without this guard would change hosts partway through a graded run.
    if (this.discovered) return;
    this.discovered = true;
    // The grant is awaited and `whenConnected` runs after it, so a stub that reports
    // something has a host to report it to. See `acquire`.
    this.acquire().then(() => this.whenConnected());
  }

  /**
   * Dispatch discovery, decide, and connect. Resolves on every path and never rejects.
   *
   * ── THE GRANT IS AWAITED, AND AN EARLIER VERSION OF THIS FILE DID NOT AWAIT IT ──
   *
   * That version argued, in a docstring, that `src/host/minimal-host.js` answers
   * synchronously and that a stub whose services arrived a microtask later would make the
   * container assertions race their own children. The premise was false: `connect` there is
   * an `async function`, so what came back was a PROMISE — an object, which the shape test
   * accepted — and every `this.services?.recordEvent?.(...)` in this directory was an
   * optional call on a property a promise does not have. It did nothing, silently, and no
   * assertion could see the difference between a stub that reported nothing and a stub whose
   * report went nowhere.
   *
   * CHANNEL-002's split handshake is what makes the await safe rather than a race: host
   * presence and host compatibility are both decided synchronously, during the dispatch, and
   * only the grant itself is allowed to take time. The container assertions settle after
   * slotting their children, which is longer than a microtask by two animation frames.
   *
   * @returns {Promise<void>}
   */
  async acquire() {
    const declared = this.constructor.capabilities;
    const detail = { version: null, connect: null };

    this.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));

    // --- everything to this point is synchronous, which is the whole point of the split
    // handshake: host absence and host incompatibility are decidable before the dispatch
    // returns, with no timer and no guess.
    if (typeof detail.connect !== 'function') return;
    if (!isCompatible(detail.version, PROTOCOL_REVISION)) return;

    try {
      const granted = await detail.connect({
        capabilities: declared,
        widgetName: this.localName,
      });
      this.services = granted !== null && typeof granted === 'object' ? granted : null;
    } catch {
      // A host that refuses is a host this stub does not have. It is not this fixture's job
      // to render a refusal notice — `channel-controls/` grades that — and a throw escaping
      // here would reach a page whose whole purpose is grading somebody else's container.
      this.services = null;
    }
  }

  /**
   * What a subclass does once it is connected. The base does nothing.
   *
   * @returns {void}
   */
  whenConnected() {}

  /**
   * FOCUS-001: no arguments, synchronous, and true only if the call moved focus into this
   * widget (FOCUS-005).
   *
   * OVERRIDDEN BY EVERY STUB, and the base's own behaviour is the accepting one because a
   * stub that forgot to override would then be conformant rather than silently declining —
   * a declining default would make a container's focus delegation untestable by omission.
   *
   * @returns {boolean}
   */
  focus() {
    if (!this.isConnected) return false;
    const target = this.shadowRoot?.querySelector('button');
    if (!target) return false;
    target.focus();
    return this.shadowRoot.activeElement === target;
  }

  /**
   * Build the interface from real elements and text, never from a markup string.
   *
   * ONE BUTTON CARRYING THE ELEMENT'S OWN LABEL, AND THE LABEL IS WHAT MAKES THE
   * ACCESSIBILITY-TREE AND TAB-ORDER ASSERTIONS READABLE: a walk that records "answer for
   * step two" names the thing it found, where one recording "BUTTON" names a tag.
   *
   * @returns {void}
   */
  renderShell() {
    if (this.shadowRoot.childElementCount > 0) return;
    const control = document.createElement('button');
    control.type = 'button';
    control.setAttribute('part', 'control');
    control.textContent = this.label;
    this.shadowRoot.replaceChildren(control);
  }

  /**
   * Report a score, to the host and to anything listening in the tree.
   *
   * TWO DELIVERIES OF ONE FACT, AND THE HEADER ARGUES WHY THE SECOND EXISTS. The telemetry
   * call is what a real widget does; the bubbling event is what lets a container reach a
   * score without a property read, which is what makes a `CONTAINER-010` negative control
   * evidence about `CONTAINER-010` alone.
   *
   * @param {number} score On the unit interval.
   * @returns {void}
   */
  reportScore(score) {
    this.services?.recordEvent?.({
      verb: 'result.scored',
      itemId: this.widgetId ?? this.localName,
      payload: { score },
    });

    this.dispatchEvent(
      new CustomEvent(SCORE_EVENT_TYPE, {
        detail: { score, widgetId: this.widgetId ?? null },
        bubbles: true,
        composed: true,
      }),
    );
  }
}
