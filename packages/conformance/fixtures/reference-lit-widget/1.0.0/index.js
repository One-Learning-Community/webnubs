// The Lit reference widget — pinned build 1.0.0.
//
// One half of a matched pair. This half is built on `@webnubs/widget-base/lit` and gets
// discovery, the revision check, the capability grant, the refusal notice and the
// connection teardown from the substrate. The other half — the sibling
// `reference-vanilla-widget` — does the same observable things from plain `HTMLElement`
// with no import from this repository at all. The conformance suite grades both on every
// run and their verdicts are required to be identical, which is what keeps the substrate
// a convenience rather than a requirement.
//
// This widget is deliberately minimal, and that is its specification rather than an
// apology. It acquires a host, reads its own prior state with a cancellable call, records
// one telemetry event, and declares exactly the two services it uses. It is not a
// demonstration of what a widget can do and it must not grow into one: every capability
// added here is a capability the pair's agreed verdict quietly starts to depend on, and
// one the vanilla twin then has to reimplement by hand to keep the agreement meaningful.
//
// It has to be copyable by someone who has never seen this repository, so: no decorators,
// plain `static properties`, and no syntax that needs a compiler. What is written here is
// what runs.
//
// THE ONE THING HERE THAT WILL SURPRISE SOMEBODY WHO KNOWS LIT: a subclass of
// `WebNubsElement` implements `renderWidget()` and never `render()`. CHANNEL-005 is a MUST
// — a widget that discovers an incompatible host renders a notice and does not adopt the
// host — and the base class keeps that structural rather than documented. A subclass that
// overrode `render()` in the ordinary Lit way would ship its normal interface while
// talking to nothing, the first time somebody forgot to call back into the base.

import { css, html } from 'lit';

import { WebNubsElement } from '@webnubs/widget-base/lit';

/**
 * The tag name this build suggests to a host (MODULE-011).
 *
 * The export is named `suggestedTagName` and not `tagName`, because the name is what the
 * conformance suite's export-shape assertion grades MODULE-011 through MODULE-014
 * against. A widget that spelled it the other way exports a name nothing reads.
 *
 * The `webnubs-` prefix is reserved to this project (MODULE-013). A third-party widget
 * copying this file must change the prefix, not merely the noun: a suggested tag name
 * must carry a vendor prefix (MODULE-012), and `webnubs-` is not available to borrow.
 */
export const suggestedTagName = 'webnubs-reference-lit';

/**
 * What this widget calls (CHANNEL-007, CHANNEL-008).
 *
 * THIS EXPORT IS THE NORMATIVE DECLARATION, AND IT IS DELIBERATELY READABLE WITHOUT
 * INSTANTIATING THE ELEMENT. The administrator approving an install, the host at connect
 * time, and the conformance suite all read this one array from this one place, so none of
 * them can be told a different story. A value computed at construction time could differ
 * between the audit and the run, and the difference would be invisible in a manifest.
 *
 * The sentence it makes possible is the whole point of the declaration: this widget reads
 * state and records events. It can never write state, and it can never put anything into
 * the host's live region — not because it does not happen to, but because CHANNEL-011
 * makes a host refuse the call and CHANNEL-010 makes the grant hand back a thrower rather
 * than a service.
 *
 * Frozen so that the array an auditor read is the array the host enforces. That is an
 * honesty boundary rather than a security one, exactly as CHANNEL-010 says of the grant:
 * the widget and this module share a realm, and capability enforcement that holds against
 * a hostile widget lives at install time, in the audited decision to install these bytes.
 */
export const capabilities = Object.freeze(['readState', 'recordEvent']);

/** Which pinned build this is. */
export const buildVersion = '1.0.0';

/**
 * The specification revision this widget was written against (CHANNEL-003).
 *
 * A literal rather than the substrate's own constant, and the difference matters. The
 * revision a widget claims is a fact about when the widget was written, not about which
 * substrate build it happens to be compiled against — a claim that moved on its own every
 * time the substrate was upgraded would be a claim nobody made, and CHANNEL-004's refusal
 * path could never be exercised by a fixture whose claim tracked the host's.
 *
 * The vanilla twin spells the identical literal, because it has no constant to inherit.
 * That the two files agree is checkable by reading them side by side.
 */
const PROTOCOL_REVISION = '0.3.0-draft';

/**
 * The deadline this widget puts on its own state read (CHANNEL-014).
 *
 * Owned by the caller and composed into the call's signal below, because the failure the
 * deadline exists to catch is a host that never resolves — and a host that never resolves
 * is also a host that never fires a timeout of its own.
 */
const READ_DEADLINE_MS = 5_000;

export class WidgetClass extends WebNubsElement {
  /**
   * The base class's own copy of the declaration, used to build the connect request.
   *
   * Two declarations, and they are not interchangeable: the module export above is what
   * the host, the auditor and the suite read, and this static is what the base class
   * sends. Written as the same frozen array rather than a second literal, so they cannot
   * drift apart in an edit that only touched one of them.
   */
  static capabilities = capabilities;

  /** The revision this widget claims (CHANNEL-003). See the constant above. */
  static protocolRevision = PROTOCOL_REVISION;

  /**
   * Stated explicitly even though the base class already sets it (MODULE-020).
   *
   * The reason is not an encapsulation preference. axe-core cannot traverse a closed
   * shadow root at all, so the automated accessibility tier of the conformance suite does
   * not merely fail against one — it becomes structurally impossible to run, and a
   * requirement that cannot be evaluated reports `cantTell` rather than a violation.
   * Writing the value down means a change to `closed` shows up as a visible diff instead
   * of as a deleted line nobody notices.
   */
  static shadowRootOptions = { ...WebNubsElement.shadowRootOptions, mode: 'open' };

  /**
   * `static properties` rather than decorators. Decorators would make
   * `experimentalDecorators` and a particular `useDefineForClassFields` setting a de facto
   * prerequisite for copying this file, which would make our toolchain a dependency of
   * conformance — the exact thing the conformance boundary exists to prevent.
   *
   * The two scope components are properties rather than constants because a widget does
   * not know where it lives until a host tells it. The protocol names the state key's two
   * parts — a content instance and a widget, per `06-state.md` — and leaves how a widget
   * learns them unspecified (10-host-channel.md §3.1). The reference viewer sets them as
   * properties; a host writing markup can use the two attributes. Declared here, both work.
   * The vanilla twin reads the same pair, property first.
   */
  static properties = {
    label: { type: String },
    selected: { type: Boolean, reflect: true },
    contentInstanceId: { type: String, attribute: 'content-instance-id' },
    widgetId: { type: String, attribute: 'widget-id' },
  };

  static styles = css`
    :host {
      display: block;
    }

    :host([selected]) button {
      font-weight: 700;
    }
  `;

  constructor() {
    super();
    // Initialising this element's own fields is the only thing permitted here
    // (LIFECYCLE-001). No network access (LIFECYCLE-002), no reading or writing learner
    // state (LIFECYCLE-003), no telemetry (LIFECYCLE-004). The constructor runs on
    // upgrade, on parse, and on clone — at a moment nobody chose, possibly for an element
    // that is never inserted into a document — and the host has not been acquired yet, so
    // anything reaching for a service here is either reaching around the contract or
    // silently failing.
    this.label = 'Reference widget (Lit)';
    this.selected = false;
    this.contentInstanceId = '';
    this.widgetId = '';

    // The widget's own cancellation hook (CHANNEL-013), aborted on disconnection below.
    //
    // The substrate also exposes the connection's lifetime as `this.hostSignal`, and this
    // widget deliberately keeps a controller of its own beside it. A widget owns the
    // calls it issues; the connection owns the connection. Keeping the two separate is
    // also what makes the vanilla twin a twin rather than an approximation — it has no
    // substrate to borrow a signal from, so the code it writes by hand is the code
    // written here, line for line.
    //
    // Not a reactive property: nothing renders from it, and a settable one would let a
    // page cancel a widget's calls from outside.
    this.reads = new AbortController();
  }

  /**
   * The state key this widget reads and writes under (`06-state.md`).
   *
   * The tuple rather than either half. A widget-only key makes one learner's answer on a
   * copied page appear on every other copy of it, which is the cross-contamination the
   * two-part key exists to prevent.
   *
   * @returns {{contentInstanceId: string, widgetId: string}}
   */
  get stateScope() {
    return { contentInstanceId: this.contentInstanceId, widgetId: this.widgetId };
  }

  /**
   * The first render after the host has been acquired, and the only place this widget
   * reads state.
   *
   * `this.services` is `undefined` until the connection resolves and on both refusal
   * paths, so this one check covers "not connected yet", "incompatible host", and "a host
   * that answered and then failed to connect" without branching on which it is.
   *
   * @param {Map<string, unknown>} changed
   */
  updated(changed) {
    super.updated(changed);
    if (!changed.has('connection') || this.services === undefined) return;
    this.restoreState();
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
    // Two cancellations composed into one, which is what CHANNEL-013's rationale means by
    // "composes for free": the widget's own hook, aborted when this element leaves the
    // document, and the caller-owned deadline of CHANNEL-014. Cancellation is best-effort
    // at the host — a host that ignores it is conformant and merely wasteful — so what
    // this buys is that the widget stops waiting, not that the host stops working.
    const signal = AbortSignal.any([this.reads.signal, AbortSignal.timeout(READ_DEADLINE_MS)]);

    let answer;
    try {
      answer = await this.services.readState(this.stateScope, { signal });
    } catch {
      // CHANNEL-015 says a service call must not reject, so reaching this line means the
      // host is defective. The widget's response to a host defect is a verdict rather
      // than an exception: treat it as no prior state and render. The alternative is an
      // unhandled rejection in a learner's page, from a widget that did nothing wrong.
      return;
    }

    if (answer?.ok !== true || answer.found !== true) return;
    this.selected = answer.value?.selected === true;
  }

  /**
   * FOCUS-001: takes no arguments, returns synchronously, and reports whether the call
   * moved focus into this widget.
   *
   * @returns {boolean}
   */
  focus() {
    // FOCUS-002: a disconnected element, or one with no focusable content, returns false
    // without moving focus.
    if (!this.isConnected) return false;
    const target = this.renderRoot?.querySelector('button');
    if (!target) return false;

    target.focus();

    // FOCUS-005: report true only if the element that now holds focus is inside this
    // widget's own subtree. Checking rather than asserting is the difference between a
    // claim and a fact, and the difference matters: a caller that believes a false `true`
    // stops looking and leaves the learner's focus wherever it happened to be.
    return this.renderRoot.activeElement === target;
  }

  toggle() {
    this.selected = !this.selected;

    // Fire and forget, never awaited. CHANNEL-017 makes this service return `undefined`
    // precisely so there is nothing to await, and LIFECYCLE-021 forbids a widget
    // depending on a response — a widget that awaited telemetry would have made it a
    // blocking step of its own rendering while satisfying the letter of both.
    //
    // The verb is one of the four TELEMETRY-001 enumerates. A free-form name is how a
    // vocabulary stops being a vocabulary, and every dashboard built on one is built on a
    // coincidence.
    //
    // One argument, the whole event (TELEMETRY-002). An earlier revision of this file
    // passed the verb and the payload as two arguments, and a cold implementer copying
    // it would have shipped telemetry no host can read (spec questions, cold run 1, C4).
    //
    // Optional call because the two refusal shapes carry no services at all: on a page
    // whose host this widget refused, there is nothing to record into and nothing to
    // pretend with.
    this.services?.recordEvent({
      verb: 'item.responded',
      payload: { itemId: 'selection', itemKind: 'choice', response: this.selected },
    });
  }

  /**
   * What a subclass of `WebNubsElement` implements instead of `render()`. See the header.
   *
   * @returns {unknown}
   */
  renderWidget() {
    return html`
      <button type="button" part="control" @click=${this.toggle}>${this.label}</button>
      <p part="build">build ${buildVersion}</p>
    `;
  }

  disconnectedCallback() {
    // LIFECYCLE-014. Aborting settles every call issued under this signal without the
    // host's cooperation or consent, which is the only form of the guarantee available:
    // one pending call is a deadline, a pending-map entry and an abort listener at once,
    // and on a page of paged content that is three leaks per call per slide.
    this.reads.abort();

    // Called after, and not elided. The base class closes the connection here and
    // `ReactiveElement` disconnects its own controllers, so omitting this would violate
    // the same requirement one layer down.
    super.disconnectedCallback();
  }
}
