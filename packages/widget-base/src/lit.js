// The `./lit` entry point. A base class, and nothing else.
//
// THIS FILE IS THE ONLY PLACE IN THE PACKAGE THAT NAMES A FRAMEWORK, AND THAT IS THE
// WHOLE REASON THE PACKAGE HAS TWO ENTRY POINTS. The main entry carries discovery, the
// revision check, the capability grant, the channel, both transports, and the default
// host, and it imports nothing at all — a vanilla `HTMLElement` implementer gets every
// one of those without inheriting Lit. What is here is the convenience for someone who
// wanted Lit anyway: the lifecycle wiring, the two overridable statics, and the refusal
// notice. It is a shortcut past about forty lines, not a privileged position, and the
// hand-rolled twin the conformance suite grades on every run is what keeps that true.
//
// It is also meant to be readable by someone who will never install it. No decorators,
// no build step implied, no syntax that needs a compiler — what is written here is what
// runs. That constraint is stricter for this file than for the fixture widgets, because
// this is the class third parties extend: a decorator here would make
// `experimentalDecorators` and a particular `useDefineForClassFields` setting a de facto
// prerequisite for using the substrate at all, which would make our toolchain a
// dependency of conformance.
//
// This module imports `lit` and `./index.js`. Two specifiers, and a test counts them.

import { LitElement, html, nothing } from 'lit';

import { PROTOCOL_REVISION, connectHost, renderHostAbsentNotice } from './index.js';

export class WebNubsElement extends LitElement {
  /**
   * The host services this widget calls (CHANNEL-008).
   *
   * WHICH DECLARATION THE HOST ACTUALLY READS IS WORTH BEING CLEAR ABOUT, BECAUSE THERE
   * ARE TWO AND THEY ARE NOT INTERCHANGEABLE. CHANNEL-007 makes the widget module's
   * frozen `capabilities` export the normative declaration — that is the one an
   * administrator reads when approving an install, the one a registry publishes, and
   * the one the conformance suite grades. This static field is the base class's own
   * copy, used to build the connect request, and a subclass overrides it so that the
   * base has something to send.
   *
   * Keep the two identical. The idiomatic way is to write the array once and use it in
   * both places:
   *
   *     export const capabilities = Object.freeze(['readState', 'writeState']);
   *     export class WidgetClass extends WebNubsElement {
   *       static capabilities = capabilities;
   *     }
   *
   * An empty array by default, and never a full grant. The permissive reading is the
   * one worth writing down because it is the one a base class is tempted into: treating
   * "declared nothing" as "no restriction" inverts CHANNEL-009 exactly, and it does so
   * silently, because every widget keeps working while the enforcement stops happening.
   */
  static capabilities = Object.freeze([]);

  /**
   * The specification revision this widget was written against (CHANNEL-003).
   *
   * Defaults to the substrate's own, because a widget built on this substrate is by
   * definition written against it. A subclass overrides it only when it deliberately
   * claims an older revision — which is a real thing to want, since CHANNEL-004 makes a
   * newer host running an older widget compatible, and a widget that never uses a
   * service added since 0.3 can keep saying so and keep working against hosts that
   * predate the addition.
   */
  static protocolRevision = PROTOCOL_REVISION;

  /**
   * Stated explicitly even though it is already Lit's default (MODULE-020).
   *
   * The reason is not an encapsulation preference. axe-core cannot traverse a closed
   * shadow root at all, so the automated accessibility tier of the conformance suite
   * does not merely fail against one — it becomes structurally impossible to run, and a
   * requirement that cannot be evaluated reports `cantTell` rather than a violation.
   * Writing the default down means a change to `closed` shows up as a visible diff
   * instead of as a deleted line nobody notices.
   */
  static shadowRootOptions = { ...LitElement.shadowRootOptions, mode: 'open' };

  /**
   * `static properties` rather than decorators, for the reason in the header, and it
   * applies here with double force: this is the class third parties extend.
   *
   * One member, and it is internal state rather than a configured property. A host must
   * not be able to set the connection from outside — the outcome of discovery is the
   * widget's own decision under CHANNEL-004 and CHANNEL-006, and a settable property
   * would be a route for a page to tell a widget it is hosted when it is not.
   */
  static properties = {
    connection: { state: true },
  };

  constructor() {
    super();
    // Initialising this element's own fields is the only thing permitted here
    // (LIFECYCLE-001). No network, no learner state, no telemetry: the constructor runs
    // on upgrade, on parse, and on clone, at a moment nobody chose and possibly for an
    // element that is never inserted into a document. The host has not been acquired
    // yet and cannot be, so anything reaching for a service here is either reaching
    // around the contract or silently failing.
    this.connection = null;
  }

  /**
   * The host services this widget was granted, or `undefined` until the connection has
   * resolved and whenever the host was refused.
   *
   * `undefined` rather than a stand-in object on the refusal paths, deliberately. A
   * widget calling `this.services.readState(...)` before a connection exists gets a
   * `TypeError` naming the line, which is a mistake found in development; a stand-in
   * would resolve every call successfully and route a learner's answers into nowhere,
   * which is the failure CHANNEL-005 exists to prevent and is found weeks later by a
   * report that came back empty.
   *
   * @returns {object|undefined}
   */
  get services() {
    return this.connection?.services;
  }

  /**
   * The connection's lifetime `AbortSignal`, for passing to every request/response call.
   *
   * CHANNEL-013 invites exactly this, and using it is what makes the teardown below
   * mean something: a call issued under this signal stops being the widget's problem
   * the moment the element leaves the document.
   *
   * @returns {AbortSignal|undefined}
   */
  get hostSignal() {
    return this.connection?.signal;
  }

  connectedCallback() {
    super.connectedCallback();

    // Acquired once and only once, at first connection, and the outcome is final for
    // the life of the element (CHANNEL-006). `connectHost` memoises on the element
    // itself, so a widget moved between two parents — which reconnects it — repeats
    // nothing and re-dispatches nothing. That is why there is no guard here: the guard
    // would be a second implementation of a rule that already has one.
    const { capabilities, protocolRevision } = this.constructor;

    connectHost(this, {
      revision: protocolRevision,
      capabilities,
      // The element's own tag name, which is diagnostic text for a refusal message and
      // nothing else. It is what a widget author sees in the error, and it is the name
      // they will search their page for.
      name: this.localName,
    }).then((connection) => {
      // Assigning a reactive property is what schedules the re-render. `connectHost`
      // resolves rather than rejects on every path, including a host that failed to
      // connect, so there is no rejection branch to write and no unhandled rejection a
      // learner's page could produce.
      this.connection = connection;
    });
  }

  disconnectedCallback() {
    // LIFECYCLE-014 in full. One pending service call is a deadline, an entry in the
    // channel's pending map, and an abort listener on a signal the caller may keep for
    // the rest of the session — three leaks rather than one, per call, and on a page of
    // paged content that is per call per slide. Closing aborts the connection's
    // lifetime signal, which settles every call issued under it without the host's
    // cooperation or consent.
    //
    // Optional call because the two refusal shapes carry no teardown: there is nothing
    // to close when nothing was ever connected.
    this.connection?.close();

    // Called after, and not elided. `ReactiveElement` disconnects its own controllers
    // here, so a subclass using any Lit reactive controller would leak it — which would
    // be the same requirement violated one layer down.
    super.disconnectedCallback();
  }

  /**
   * The render entry point, and it is `final` in spirit: a subclass overrides
   * {@link renderWidget} instead.
   *
   * THE INDIRECTION IS THE ENFORCEMENT AND IT IS WORTH THE SURPRISE IT COSTS. CHANNEL-005
   * is a MUST: a widget that discovers an incompatible host renders a notice and does
   * not adopt the host. If the notice lived in a `render()` a subclass overrode in the
   * ordinary way, then every subclass author would have to remember to call back into
   * it, and the one who forgot would ship a widget that renders its normal interface
   * while talking to nothing at all. Structural beats documented: a subclass that
   * implements `renderWidget` cannot skip the check, and a subclass that overrides
   * `render` anyway has made a visible, deliberate choice.
   *
   * @returns {unknown}
   */
  render() {
    const mode = this.connection?.mode;

    if (mode === 'incompatible' || mode === 'unavailable') {
      return this.renderHostRefusal(mode);
    }

    // `host-absent` IS DELIBERATELY NOT IN THAT LIST, AND THE OMISSION IS THE DESIGN
    // RATHER THAN A GAP. Those two are refusals: a host is present on the page and cannot
    // be used, so the widget must not render an interface it would route into nowhere.
    // D-15's condition is the opposite — no host is present at all, the widget has the
    // no-op default host that STANDALONE-005 requires, and it stays completely usable. It
    // gets a banner above its own content, added below, rather than a replacement for it.
    // Refusing to render here would take a working activity away from a learner on top of
    // failing to record it: one broken page turned into two failures.
    return this.renderWidget();
  }

  /**
   * Add the host-absent banner once the widget's own content is in the root.
   *
   * ABOVE THE CONTENT AND FIRST IN READING ORDER, WHICH IS THE ACCESSIBILITY MECHANISM
   * AND NOT A LAYOUT PREFERENCE. Nothing announces this notice and nothing may: there is
   * no host, so there is no announcement service to call, and a widget creating a live
   * region to compensate is a conformance violation rather than a workaround (A11Y-005).
   * Reading-order primacy is the whole of what carries it to a screen reader.
   *
   * Built as DOM in `./host-absent-notice.js` rather than as a template returned from
   * `render`, because it must survive whatever a subclass does. `renderWidget` is a
   * subclass's method; a notice composed inside the value it returns is a notice a
   * subclass can drop by overriding one function, and the whole point of this surface is
   * that it appears on a page where things have already gone wrong. Inserted before Lit's
   * own range, so re-rendering the widget leaves it alone and it leaves the widget alone.
   *
   * Idempotent at the notice's end, so the repeated calls this hook produces are one
   * banner and one console diagnostic (UI-SPEC V-2).
   *
   * @param {Map<string, unknown>} changed
   * @returns {void}
   */
  updated(changed) {
    super.updated(changed);

    if (this.connection?.mode !== 'host-absent') return;

    renderHostAbsentNotice(this.renderRoot);
  }

  /**
   * What a subclass implements. The default renders nothing, so a base class instance
   * on a page is blank rather than broken.
   *
   * @returns {unknown}
   */
  renderWidget() {
    return nothing;
  }

  /**
   * The refusal notice (CHANNEL-005).
   *
   * ADDRESSED TO THE PERSON WHO ASSEMBLED THE PAGE, BECAUSE THEY ARE THE ONLY ONE WHO
   * CAN ACT ON IT — and written knowing a learner may be the one looking at it. So it
   * names the two revisions and the fact that they do not match, in words a content
   * author can act on, and it carries no internal path, no stack, no module URL, and no
   * diagnostic code (LIFECYCLE-026). A diagnostic aimed past the reader at a developer
   * is both useless to the person in front of it and a disclosure nobody authorised.
   *
   * Built from a tagged template, never from a string handed to a directive that parses
   * markup. The project's lint configuration bans those, and this is the one place in
   * the phase that renders text into a shadow root — so it is also the one place where
   * that ban has something to catch.
   *
   * @param {string} mode Which refusal this is.
   * @returns {unknown}
   */
  renderHostRefusal(mode) {
    const { hostRevision, widgetRevision } = this.connection;

    const explanation =
      mode === 'incompatible'
        ? `This page provides version ${hostRevision} of the interactive content protocol, ` +
          `and this widget needs version ${widgetRevision}.`
        : `This page provides version ${hostRevision} of the interactive content protocol ` +
          'but did not finish connecting to this widget.';

    return html`
      <p part="notice">
        This interactive content cannot run here. ${explanation} Update the page or the widget so
        that the two agree.
      </p>
    `;
  }
}
