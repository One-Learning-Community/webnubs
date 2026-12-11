// The vanilla reference widget — pinned build 1.0.0.
//
// THIS FILE IMPORTS NOTHING FROM THIS PROJECT AND MUST NEVER START.
//
// Not a bare specifier, not a relative path, not a constant, not a type-only import, and
// not a build configuration that pulls one in behind it. That sentence is the assertion
// this file exists to make, rather than a style note about keeping fixtures tidy, and a
// command checks it on every run.
//
// It is the artefact that proves `@webnubs/widget-base` is optional. If it ever acquires
// an import from this repository, the substrate has quietly become mandatory and the
// project's central claim is false while every test in the suite stays green — which is
// the worst shape a failure can take, because nothing goes red and nobody looks. It lives
// in continuous integration from the day the channel lands precisely so that the proof is
// not first attempted in a later phase whose purpose is to be a verdict rather than a
// debugging session.
//
// What its existence buys: it is the only file in the tree that can demonstrate the
// specification is implementable without the reference implementation. Its verdicts are
// required to be identical to the Lit twin's on every requirement, so a requirement the
// substrate satisfies by accident of its own design — rather than because the
// specification says enough to satisfy it — shows up here as a disagreement rather than
// as a paragraph somebody has to notice is missing.
//
// Everything below the exports is written out of `spec/protocol/10-host-channel.md` and
// `spec/protocol/04-standalone.md` by hand: the discovery event, the three outcomes plus
// the one the specification implies, the revision arithmetic, the widget's own no-op
// default host with its capability attenuation, and the cancellation hook. About a
// hundred lines, which is the honest price of the claim.
//
// No compiler-dependent syntax: no decorators, no TypeScript, no class field that needs a
// transform. What is written here is what runs, and a stranger who has never seen this
// repository can paste the whole file into their own project and change three strings.

/**
 * The tag name this build suggests to a host (MODULE-011).
 *
 * The `webnubs-` prefix is reserved to this project (MODULE-013), and this widget is
 * published by it. A third party copying this file must change the prefix and not merely
 * the noun: MODULE-012 requires a vendor prefix, and this one is not available to borrow.
 */
export const suggestedTagName = 'webnubs-reference-vanilla';

/**
 * What this widget calls (CHANNEL-007, CHANNEL-008).
 *
 * The same two members as the Lit twin's, in the same order, because the pair only means
 * something if both halves ask the host for the same authority. A frozen array on the main
 * module is readable without instantiating the element, so the administrator approving an
 * install, the host at connect time, and the conformance suite all read one declaration
 * from one place and none of them can be told a different story.
 *
 * The sentence it makes possible: this widget reads state and records events. It can never
 * write state and can never put anything into the host's live region — the grant built
 * below binds both of those names to functions that throw, and a real host refuses them on
 * the wire under CHANNEL-011 regardless of what this file does.
 */
export const capabilities = Object.freeze(['readState', 'recordEvent']);

/** Which pinned build this is. */
export const buildVersion = '1.0.0';

/**
 * The host-discovery event type (CHANNEL-001).
 *
 * Copied from the specification, not from a package. That is the whole exercise: a widget
 * and a host that agree on this string can talk, and nothing else about either of them has
 * to match.
 */
const HOST_EVENT_TYPE = 'webnubs:host';

/**
 * The specification revision this widget was written against (CHANNEL-003).
 *
 * A fact about when the widget was written, so it is a literal here and a literal in the
 * Lit twin. A claim that tracked whichever substrate build a widget happened to be
 * compiled against would be a claim nobody made.
 */
const PROTOCOL_REVISION = '0.3.0-draft';

/**
 * The services a widget may declare, and therefore may call (CHANNEL-008).
 *
 * Four rather than six. The other two members of the closed service surface are
 * host-initiated — preferences are pushed to a widget, and `focus()` is mandatory on every
 * widget under FOCUS-001 — so neither is declinable by a widget or refusable by a host,
 * and listing them would suggest otherwise.
 */
const DECLARABLE = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/**
 * The deadline this widget puts on its own state read (CHANNEL-014).
 *
 * The guarantee has to live at the caller. The failure it exists to catch is a host that
 * never resolves, and a host that never resolves is also a host that never fires a timeout
 * of its own.
 */
const READ_DEADLINE_MS = 5_000;

/**
 * Three dot-separated non-negative integers with an optional pre-release tag.
 *
 * Anchored at both ends, so a string that is not speaking this scheme at all is rejected
 * rather than partially matched.
 */
const REVISION_PATTERN = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/;

/**
 * The styles for the widget's own shadow root.
 *
 * A string handed to a constructed stylesheet's `replaceSync`, never to anything that parses
 * markup, and never to a style element, which a strict `style-src` would refuse. The first
 * distinction is the project's locked rich-text constraint and it applies to a fixture's
 * decoration exactly as it applies to a learner's content.
 */
const SHELL_STYLES = `
  :host { display: block; }
  :host([selected]) button { font-weight: 700; }
`;

/**
 * Take a revision string apart, or report that it cannot be read.
 *
 * Returns null rather than throwing. A malformed revision arrives from a host, which makes
 * it a host defect rather than a widget one, and a widget's response to a host defect is a
 * verdict rather than an exception — a throw here would be attributed to this widget by
 * every stack trace that captured it and would take out a page over a string the widget
 * did not write.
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
 * Whether this widget may adopt a host announcing a given revision (CHANNEL-004).
 *
 * Majors equal, and the host's minor at least the widget's. The direction is asymmetric on
 * purpose: services are added by a specification minor, so a newer host has everything an
 * older widget will ask for, and there is nothing an older host can do about a service it
 * has never heard of. The boundary is inclusive, and that is the case worth being careful
 * about — implemented as a strict comparison it would refuse every host of the widget's
 * own revision, which looks like a broken handshake rather than an off-by-one.
 *
 * Patch and pre-release are never consulted. A patch cannot add or remove anything a
 * widget could depend on, so consulting it would refuse a host over a difference that by
 * construction cannot matter.
 *
 * An unreadable revision on either side is incompatible. "I could not read what you are"
 * is not evidence of agreement.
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
 * Dispatch the discovery event and read the answer back off it (STANDALONE-003,
 * CHANNEL-001, CHANNEL-002).
 *
 * EVERYTHING AFTER THE DISPATCH IS STILL SYNCHRONOUS, AND THAT IS THE ENTIRE MECHANISM.
 * Dispatch runs its listeners and returns; a host that answered has already mutated the
 * detail. So "there is no host" and "there is a host and it is unusable" are both decided
 * with no timer and no guess, which is the property the split handshake exists to buy. A
 * widget that had to wait could not tell an absent host from a slow one and would have to
 * pick a number that is wrong on somebody's machine.
 *
 * The detail carries two null sentinels rather than absent keys, so "nobody answered" and
 * "somebody answered with nothing" are one case reached by one check.
 *
 * Halting the event once it has been answered is the host's obligation, inside its own
 * listener, and it must not be done here: a widget that stopped its own event would
 * prevent every host except the first from ever seeing it, which is the same bug with the
 * winner chosen the other way round.
 *
 * @param {Element} element
 * @param {string} revision
 * @returns {{kind: string, connect?: Function, hostRevision?: unknown}}
 */
function acquireHost(element, revision) {
  const detail = { version: null, connect: null };

  element.dispatchEvent(
    new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }),
  );

  // --- everything below this line is still synchronous ---

  if (typeof detail.connect !== 'function') return { kind: 'default' };

  if (!isCompatible(detail.version, revision)) {
    // CHANNEL-005: refused, and deliberately NOT replaced by the default host. On a page
    // that has a working host, a widget quietly talking to a no-op renders, accepts a
    // learner's answers, and routes every one of them into nowhere — and nobody notices
    // until a report comes back empty weeks later. Refusing visibly beats degrading
    // invisibly.
    //
    // The host's revision is carried out exactly as announced, unparsed and unrepaired. A
    // malformed revision is precisely the thing the person assembling the page needs to
    // see rather than a tidied version of it.
    return { kind: 'incompatible', hostRevision: detail.version };
  }

  return { kind: 'connect', connect: detail.connect, hostRevision: detail.version };
}

/**
 * The host this widget gives itself when nothing answered (STANDALONE-005,
 * STANDALONE-006, STANDALONE-007).
 *
 * Every service resolves successfully, performs no effect, and throws nothing. The write
 * that reports success looks like a lie and is not one: a capability declaration is a
 * ceiling rather than a floor (CHANNEL-012), and a deployment that cannot persist
 * expresses that as service behaviour rather than as a withheld service. The alternative
 * would put every widget on a bare page down its failure branch permanently, which is
 * exactly the branching a standalone widget is required not to have.
 *
 * IT BUILDS A REAL GRANT, AND SKIPPING THAT WOULD BE THE INTERESTING BUG. A bare page that
 * was more permissive than a hosted one is a mistake made on the page where an author is
 * most likely to be looking, is invisible there, and surfaces only after deployment
 * against a host that refuses. It is also what makes the two reference twins grade
 * identically bare and hosted, which is what makes their agreed verdict mean anything.
 *
 * @returns {{version: string, connect: Function}}
 */
function createDefaultHost() {
  const services = {
    // A fresh object per call rather than one frozen constant: a widget owns a value this
    // host handed it, and a shared frozen response would turn a harmless mutation into a
    // TypeError thrown out of a host whose whole contract is that it does not throw.
    async readState() {
      return { ok: true, found: false, value: undefined };
    },
    async writeState() {
      return { ok: true };
    },
    // No return statement at all, and not async. CHANNEL-017 requires undefined, and a
    // resolved promise returned here for symmetry would be an invitation to await one.
    recordEvent() {},
    announce() {},
  };

  return {
    version: PROTOCOL_REVISION,

    /**
     * Build the grant (CHANNEL-010, CHANNEL-012).
     *
     * Every declarable name is present. The declared ones are bound to the service; the
     * undeclared ones are bound to a function that throws in the caller's realm, naming
     * the service, the widget, and the one line that would permit the call. Omitting them
     * instead would give the widget author a TypeError about calling undefined, which
     * names nothing and fixes nothing.
     *
     * @param {{capabilities?: readonly string[], widgetName?: string}} [request]
     * @returns {Readonly<Record<string, Function>>}
     */
    connect(request) {
      const { capabilities: declared = [], widgetName = 'This widget' } = request ?? {};

      const grant = {};
      for (const name of DECLARABLE) {
        grant[name] = declared.includes(name)
          ? services[name]
          : () => {
              throw new Error(
                `${widgetName} called the host service "${name}" without declaring it. ` +
                  `Add "${name}" to the capabilities export of the widget's main module.`,
              );
            };
      }

      // Frozen as an honesty boundary and not a security one. The widget and this object
      // share a realm and hold the same privileges; what freezing prevents is a widget
      // quietly patching a thrower out of its own grant and then claiming conformance.
      return Object.freeze(grant);
    },
  };
}

/**
 * Acquire a host and connect to it. Resolves to one of four shapes and never rejects.
 *
 * - `default` — nothing answered, so this widget talks to the no-op host above. Not an
 *   error and not a degraded mode; a widget must not branch on it.
 * - `host` — a compatible host answered and granted.
 * - `incompatible` — a host announced a revision this widget cannot use.
 * - `unavailable` — a compatible host answered and then failed to complete the
 *   connection. The specification implies this fourth outcome without naming it, and a
 *   widget that did not handle it turns a defective host into an unhandled rejection in a
 *   learner's page, with nothing rendered and no error anyone sees.
 *
 * THE TWO REFUSAL SHAPES CARRY NO SERVICES KEY AT ALL. CHANNEL-005 forbids substituting
 * the default host for a host that was refused, and leaving the key absent rather than
 * binding it to something means the forbidden substitution cannot be performed later by an
 * edit that looked harmless: there is nothing to call.
 *
 * The thrown value on the `unavailable` path is discarded rather than carried. Whatever a
 * widget puts on this object is a candidate for being rendered, and a stack or an internal
 * path rendered to a learner is a disclosure nobody authorised.
 *
 * @param {Element} element
 * @param {string} revision
 * @param {string} widgetName
 * @returns {Promise<{mode: string, hostRevision: unknown, widgetRevision: string, services?: object}>}
 */
async function connectHost(element, revision, widgetName) {
  const acquired = acquireHost(element, revision);

  if (acquired.kind === 'incompatible') {
    return {
      mode: 'incompatible',
      hostRevision: acquired.hostRevision,
      widgetRevision: revision,
    };
  }

  if (acquired.kind === 'default') {
    const host = createDefaultHost();
    return {
      mode: 'default',
      hostRevision: host.version,
      widgetRevision: revision,
      services: host.connect({ capabilities, widgetName }),
    };
  }

  try {
    // Awaited rather than called directly, because a real host's connect is asynchronous:
    // over an isolated transport it has a port to exchange before it can answer. The
    // default host's is synchronous and awaits identically, so the two are one path.
    const services = await acquired.connect({ capabilities, widgetName });
    return {
      mode: 'host',
      hostRevision: acquired.hostRevision,
      widgetRevision: revision,
      services,
    };
  } catch {
    return {
      mode: 'unavailable',
      hostRevision: acquired.hostRevision,
      widgetRevision: revision,
    };
  }
}

/**
 * One half of the state key: the property a host set, else the attribute, else empty.
 *
 * @param {HTMLElement & Record<string, unknown>} element
 * @param {string} property
 * @param {string} attribute
 * @returns {string}
 */
function readScopePart(element, property, attribute) {
  const value = element[property];
  if (typeof value === 'string') return value;
  return element.getAttribute(attribute) ?? '';
}

export class WidgetClass extends HTMLElement {
  /**
   * This widget's verdict on a configuration (LIFECYCLE-027..029): it reads none, so it refuses
   * none. The Lit twin's base answers the same for a widget with no schema that shows its
   * activity before a configuration, and the twins must agree on every verdict.
   *
   * @returns {Array<{pointer: string, message: string}>}
   */
  static checkConfig() {
    return [];
  }

  constructor() {
    super();

    // Initialising this element's own fields is the only thing permitted here
    // (LIFECYCLE-001). No network access (LIFECYCLE-002), no reading or writing learner
    // state (LIFECYCLE-003), no telemetry (LIFECYCLE-004). The constructor runs on
    // upgrade, on parse, and on clone — at a moment nobody chose, possibly for an element
    // that is never inserted into a document — and the host has not been acquired yet.
    //
    // The shadow root is opened explicitly (MODULE-020), and the reason is not an
    // encapsulation preference: axe-core cannot traverse a closed root at all, so the
    // automated accessibility tier of the conformance suite does not merely fail against
    // one — it becomes structurally impossible to run.
    this.attachShadow({ mode: 'open' });

    this.label = 'Reference widget (vanilla)';
    this.selected = false;
    this.connection = null;
    this.discovered = false;

    // This widget's cancellation hook (CHANNEL-013), aborted on disconnection below. The
    // platform's own primitive, which is why the specification can require it without
    // naming a library, and why the Lit twin's line is the same line.
    this.reads = new AbortController();
  }

  /**
   * The services this widget was granted, or undefined until the connection has resolved
   * and on both refusal paths.
   *
   * Undefined rather than a stand-in object, deliberately. A call before a connection
   * exists is then a TypeError naming the line, found in development; a stand-in would
   * resolve every call successfully and route a learner's answers into nowhere.
   *
   * @returns {object | undefined}
   */
  get services() {
    return this.connection?.services;
  }

  /**
   * The state key this widget reads under: the content instance and the widget together.
   *
   * A widget-only key makes one learner's answer on a copied page appear on every other
   * copy of it, which is the cross-contamination the two-part key exists to prevent.
   *
   * The protocol names the two parts and leaves how a widget learns them unspecified
   * (10-host-channel.md §3.1). The reference viewer sets them as the `contentInstanceId` and
   * `widgetId` properties, so those are read first; the `content-instance-id` and `widget-id`
   * attributes are the fallback for a host that writes markup. The Lit twin accepts the same
   * pair, as reactive properties with those attribute names.
   *
   * @returns {{contentInstanceId: string, widgetId: string}}
   */
  get stateScope() {
    return {
      contentInstanceId: readScopePart(this, 'contentInstanceId', 'content-instance-id'),
      widgetId: readScopePart(this, 'widgetId', 'widget-id'),
    };
  }

  connectedCallback() {
    this.renderShell();

    // Discovery is attempted exactly once per element and its outcome is final for the
    // life of the element (CHANNEL-006). The guard is here rather than implied, because
    // an element moved between two parents is reconnected, and a widget that re-dispatched
    // on every reconnection could change hosts partway through its life — which owes an
    // answer for state it already read from the host it is leaving, and there is no good
    // answer. What makes the once-only rule safe is the host-side obligation of
    // STANDALONE-011: a host listens before it registers the element and before it
    // connects the element to the document.
    if (this.discovered) return;
    this.discovered = true;

    connectHost(this, PROTOCOL_REVISION, this.localName).then((connection) => {
      this.connection = connection;

      // One check covers both refusals, because both carry no services.
      if (connection.services === undefined) {
        this.renderHostRefusal();
        return;
      }

      this.restoreState();
    });
  }

  disconnectedCallback() {
    // LIFECYCLE-014. Aborting settles every call issued under this signal without the
    // host's cooperation or consent, which is the only form of the guarantee available:
    // one pending call is a deadline, a pending-map entry and an abort listener at once,
    // and on a page of paged content that is three leaks per call per slide.
    this.reads.abort();
  }

  /**
   * Read whatever the learner left behind, and start clean when there is nothing.
   *
   * LIFECYCLE-019 falls straight out of the one-shape rule rather than needing a branch of
   * its own: a read that was unsuccessful and a read that succeeded and found nothing are
   * both "no prior state", and both leave the widget exactly as its constructor left it.
   *
   * @returns {Promise<void>}
   */
  async restoreState() {
    // Two cancellations composed into one: this widget's own hook, aborted when the
    // element leaves the document, and the caller-owned deadline. Cancellation is
    // best-effort at the host — a host that ignores it is conformant and merely wasteful —
    // so what this buys is that the widget stops waiting, not that the host stops working.
    const signal = AbortSignal.any([this.reads.signal, AbortSignal.timeout(READ_DEADLINE_MS)]);

    let answer;
    try {
      answer = await this.services.readState(this.stateScope, { signal });
    } catch {
      // A service call must not reject (CHANNEL-015), so reaching this line means the host
      // is defective. The response to a host defect is a verdict rather than an exception:
      // treat it as no prior state and carry on. The alternative is an unhandled rejection
      // in a learner's page, from a widget that did nothing wrong.
      return;
    }

    if (answer?.ok !== true || answer.found !== true) return;
    this.setSelected(answer.value?.selected === true);
  }

  /**
   * FOCUS-001: takes no arguments, returns synchronously, and reports whether the call
   * moved focus into this widget.
   *
   * @returns {boolean}
   */
  focus() {
    // FOCUS-002: a disconnected element, or one with no focusable content, returns false
    // without moving focus. A widget showing the refusal notice has no control to focus,
    // and reports so rather than pretending.
    if (!this.isConnected) return false;
    const target = this.shadowRoot?.querySelector('button');
    if (!target) return false;

    target.focus();

    // FOCUS-005: report true only if the element that now holds focus is inside this
    // widget's own subtree. Checking rather than asserting is the difference between a
    // claim and a fact, and the difference matters: a caller that believes a false `true`
    // stops looking and leaves the learner's focus wherever it happened to be.
    return this.shadowRoot.activeElement === target;
  }

  /**
   * @param {boolean} selected
   * @returns {void}
   */
  setSelected(selected) {
    this.selected = selected;
    this.toggleAttribute('selected', selected);
  }

  toggle() {
    this.setSelected(!this.selected);

    // Fire and forget, never awaited. CHANNEL-017 makes this service return undefined
    // precisely so there is nothing to await, and LIFECYCLE-021 forbids a widget depending
    // on a response — a widget that awaited telemetry would have made it a blocking step
    // of its own rendering while satisfying the letter of both.
    //
    // The verb is one of the four TELEMETRY-001 enumerates. A free-form name is how a
    // vocabulary stops being a vocabulary, and every dashboard built on one is built on a
    // coincidence.
    //
    // One argument, the whole event (TELEMETRY-002). An earlier revision of this file
    // passed the verb and the payload as two arguments, and a cold implementer copying
    // it would have shipped telemetry no host can read (spec questions, cold run 1, C4).
    this.services?.recordEvent({
      verb: 'item.responded',
      payload: { itemId: 'selection', itemKind: 'choice', response: this.selected },
    });
  }

  /**
   * Build the widget's own interface, from real elements and text.
   *
   * Never from a markup string. Building DOM rather than parsing it is the project's
   * locked constraint, and it costs six lines here.
   *
   * @returns {void}
   */
  renderShell() {
    if (this.shadowRoot.childElementCount > 0) return;

    // An adopted sheet rather than a style element: a host page under `style-src 'self'`
    // refuses a `<style>` element, and a content security policy does not govern a sheet
    // built in script. Built from this element's own document's window, because a sheet
    // may be adopted only by the document that constructed it. Appended to the adopted list
    // rather than assigned over it, so a sheet something else adopted into this root first
    // (widget-base's host-absent banner, for one) keeps its styles.
    const Sheet = this.ownerDocument.defaultView?.CSSStyleSheet;
    if (typeof Sheet === 'function') {
      const sheet = new Sheet();
      sheet.replaceSync(SHELL_STYLES);
      this.shadowRoot.adoptedStyleSheets = [...this.shadowRoot.adoptedStyleSheets, sheet];
    }

    const control = document.createElement('button');
    control.type = 'button';
    control.setAttribute('part', 'control');
    control.textContent = this.label;
    control.addEventListener('click', () => this.toggle());

    const build = document.createElement('p');
    build.setAttribute('part', 'build');
    build.textContent = `build ${buildVersion}`;

    this.shadowRoot.replaceChildren(control, build);
  }

  /**
   * Render the refusal notice, replacing the widget's interface (CHANNEL-005).
   *
   * ADDRESSED TO THE PERSON WHO ASSEMBLED THE PAGE, BECAUSE THEY ARE THE ONLY ONE WHO CAN
   * ACT ON IT — and written knowing a learner may be the one looking at it. It names the
   * two revisions and the fact that they do not match, and it carries no internal path, no
   * stack, no module URL and no diagnostic code. A diagnostic aimed past the reader at a
   * developer is both useless to the person in front of it and a disclosure nobody
   * authorised.
   *
   * @returns {void}
   */
  renderHostRefusal() {
    const { mode, hostRevision, widgetRevision } = this.connection;

    const explanation =
      mode === 'incompatible'
        ? `This page provides version ${hostRevision} of the interactive content protocol, ` +
          `and this widget needs version ${widgetRevision}.`
        : `This page provides version ${hostRevision} of the interactive content protocol ` +
          'but did not finish connecting to this widget.';

    const notice = document.createElement('p');
    notice.setAttribute('part', 'notice');
    notice.textContent =
      `This interactive content cannot run here. ${explanation} ` +
      'Update the page or the widget so that the two agree.';

    this.shadowRoot.replaceChildren(notice);
  }
}
