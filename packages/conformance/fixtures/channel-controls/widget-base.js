// The conformant half of every channel negative control in this directory.
//
// WHY A SHARED BASE HERE, WHEN EVERY OTHER FIXTURE IN THIS PACKAGE IS SELF-CONTAINED.
// The self-contained ones make a claim BY BEING self-contained: the vanilla reference
// twin's whole argument is that it imports nothing from this repository, and a shared
// base would falsify it. These three make the opposite kind of claim. Each exists to be
// wrong about exactly one requirement, and a negative control is only evidence about
// the thing it violates if everything else about it is sound — so the valuable property
// here is that the deviation is the ONLY thing in the fixture's own file. Three
// hand-copied hundred-line widgets would drift, and the drift would show up as a second
// failing requirement in a control whose argument is that there is only one.
//
// NOTHING IN THIS DIRECTORY IS A REFERENCE WIDGET AND NONE OF IT SHOULD BE COPIED AS
// ONE. `fixtures/reference-vanilla-widget/` is the artefact written to be copied; this
// is scaffolding for controls, and it is deliberately thinner than the specification
// permits a real widget to be — no telemetry vocabulary, no state persistence, no
// preferences handling.
//
// It imports nothing, registers nothing (MODULE-010), and is written out of
// `spec/protocol/10-host-channel.md` by hand rather than from the substrate, for the
// reason the suite's own host states: a fixture built on the reference client could not
// be used to fail the reference client.

/** The four services a widget may declare, and therefore may call (CHANNEL-008). */
export const DECLARABLE = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** The host-discovery event type (CHANNEL-001). */
export const HOST_EVENT_TYPE = 'webnubs:host';

/** The specification revision these fixtures were written against (CHANNEL-003). */
export const PROTOCOL_REVISION = '0.3.0-draft';

/** Three dot-separated integers with an optional pre-release tag, anchored at both ends. */
const REVISION_PATTERN = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/;

/**
 * Take a revision apart, or report that it cannot be read. Never throws: a malformed
 * revision arrives from a host, and a widget's response to a host defect is a verdict
 * rather than an exception.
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
 * Majors equal, and the host's minor at least the widget's. The boundary is inclusive:
 * implemented as a strict comparison this would refuse every host of the widget's own
 * revision, which looks like a broken handshake rather than an off-by-one.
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

/**
 * The no-op host a widget gives itself when nothing answered (STANDALONE-005..007).
 *
 * It builds a real grant rather than handing back the service map, because a bare page
 * that was more permissive than a hosted one is a mistake made where an author is most
 * likely to be looking and invisible there.
 *
 * @param {readonly string[]} declared
 * @returns {{version: string, services: Readonly<Record<string, Function>>}}
 */
function createDefaultHost(declared) {
  const services = {
    async readState() {
      return { ok: true, found: false, value: undefined };
    },
    async writeState() {
      return { ok: true };
    },
    // No return statement and not async. CHANNEL-017 requires `undefined`, and a
    // resolved promise returned here for symmetry would be an invitation to await one.
    recordEvent() {},
    announce() {},
  };

  const grant = {};
  for (const name of DECLARABLE) {
    grant[name] = declared.includes(name)
      ? services[name]
      : () => {
          throw new Error(
            `this widget called the host service "${name}" without declaring it. Add ` +
              `"${name}" to the capabilities export of the widget's main module.`,
          );
        };
  }

  return { version: PROTOCOL_REVISION, services: Object.freeze(grant) };
}

export class ChannelControlWidget extends HTMLElement {
  /** Overridden by every subclass; an empty declaration is never a full grant. */
  static capabilities = Object.freeze([]);

  /**
   * Whether this widget re-attempts discovery every time it is connected.
   *
   * `false` is the conformant value and the only reason the switch exists is that one
   * fixture in this directory sets it to `true` — that fixture is the negative control
   * for CHANNEL-006, and the flag is what keeps its own file down to the one line that
   * makes it wrong.
   */
  static rediscoversOnEveryConnection = false;

  constructor() {
    super();
    // Initialising this element's own fields is the only thing permitted here
    // (LIFECYCLE-001), and the shadow root is opened explicitly because axe-core
    // cannot traverse a closed one at all (MODULE-020).
    this.attachShadow({ mode: 'open' });
    this.label = 'Channel control widget';
    this.connection = null;
    this.discovered = false;
    this.reads = new AbortController();
  }

  /** @returns {object | undefined} The grant, or undefined on both refusal paths. */
  get services() {
    return this.connection?.services;
  }

  /** @returns {{contentInstanceId: string, widgetId: string}} */
  get stateScope() {
    return {
      contentInstanceId: this.getAttribute('content-instance-id') ?? '',
      widgetId: this.getAttribute('widget-id') ?? '',
    };
  }

  connectedCallback() {
    this.renderShell();

    // Discovery is attempted exactly once per element and its outcome is final for the
    // life of the element (CHANNEL-006). An element moved between two parents is
    // reconnected, so a widget without this guard can change hosts partway through its
    // life — and it then owes an answer for state it already read from the host it is
    // leaving.
    if (this.discovered && !this.constructor.rediscoversOnEveryConnection) return;
    this.discovered = true;
    this.acquire();
  }

  disconnectedCallback() {
    // LIFECYCLE-014: aborting settles every call issued under this signal without the
    // host's cooperation or consent.
    this.reads.abort();
  }

  /**
   * Dispatch discovery, decide, and connect. Resolves on every path and never rejects.
   *
   * @returns {Promise<void>}
   */
  async acquire() {
    const declared = this.constructor.capabilities;
    const detail = { version: null, connect: null };

    this.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));

    // --- everything below this line is still synchronous, which is the whole point of
    // the split handshake: host absence and host incompatibility are both decidable
    // before the dispatch returns, with no timer and no guess.

    if (typeof detail.connect !== 'function') {
      const host = createDefaultHost(declared);
      this.connection = { mode: 'default', services: host.services };
    } else if (!isCompatible(detail.version, PROTOCOL_REVISION)) {
      // CHANNEL-005: refused, and deliberately NOT replaced by the default host. No
      // `services` key at all, so the forbidden substitution cannot be performed later
      // by an edit that looked harmless — there is nothing to call.
      this.connection = { mode: 'incompatible', hostRevision: detail.version };
      this.renderHostRefusal();
      return;
    } else {
      try {
        this.connection = {
          mode: 'host',
          services: await detail.connect({
            capabilities: declared,
            widgetName: this.localName,
          }),
        };
      } catch {
        this.connection = { mode: 'unavailable', hostRevision: detail.version };
        this.renderHostRefusal();
        return;
      }
    }

    this.whenConnected();
  }

  /**
   * What a subclass does once it has a grant. The base does nothing, so a subclass that
   * overrides only `capabilities` calls no service at all.
   *
   * TAKES NO ARGUMENT AND READS `this.services`, which is the shape both reference twins
   * use. Passing the grant in would give a subclass two ways to reach one object and
   * would let one of them be stale — the connection is the widget's state, not a value
   * handed round.
   *
   * @returns {void}
   */
  whenConnected() {}

  /**
   * FOCUS-001: no arguments, synchronous, and true only if the call moved focus into
   * this widget (FOCUS-005).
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
   * The refusal notice (CHANNEL-005), addressed to the person who assembled the page
   * because that person is the only one who can act on it, and carrying no internal
   * path, no stack and no diagnostic code because a learner may be looking at it.
   *
   * @returns {void}
   */
  renderHostRefusal() {
    const { mode, hostRevision } = this.connection;
    const explanation =
      mode === 'incompatible'
        ? `This page provides version ${hostRevision} of the interactive content protocol, ` +
          `and this widget needs version ${PROTOCOL_REVISION}.`
        : `This page provides version ${hostRevision} of the interactive content protocol ` +
          `but did not finish connecting to this widget, which needs version ` +
          `${PROTOCOL_REVISION}.`;

    const notice = document.createElement('p');
    notice.setAttribute('part', 'notice');
    notice.textContent =
      `This interactive content cannot run here. ${explanation} ` +
      'Update the page or the widget so that the two agree.';
    this.shadowRoot.replaceChildren(notice);
  }
}
