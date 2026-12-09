// The trivial fixture widget — pinned build 1.0.0.
//
// THIS WIDGET IS DELIBERATELY BORING, AND THAT IS ITS SPECIFICATION, NOT AN
// APOLOGY. Its only job is to prove the harness plumbing works end to end: that a
// real ES module loads over HTTP with no bundler, that lifecycle checks run
// against a real element in a real browser, and that results report per
// requirement identifier. It is not a demonstration of what a widget can do and
// it must not grow into one. Every capability added here becomes a capability the
// harness quietly depends on, and a capability a third party reading this file
// mistakes for a requirement. If you want to show what a widget can do, write a
// widget.
//
// It also has to be copyable by someone who has never seen this repository. So:
// no decorators, plain `static properties`, no syntax that needs a compiler, and
// no import of anything from this project. What is written here is what runs.
//
// The sibling directory holds build 1.1.0. Two pinned builds exist because the
// case that matters — two versions of one widget coexisting on a page — is
// untestable with one, and because a test asserting "both rendered" must be able
// to tell them apart rather than pass on one element rendered twice. The rendered
// build identifier is that difference and is the only difference.

import { LitElement, css, html } from 'lit';

/**
 * The tag name this build suggests to a host (MODULE-011).
 *
 * Both pinned builds export the same name on purpose. Resolving a collision
 * between them is the host's job, not the widget's — MODULE-016 gives
 * registration to the host and MODULE-017 keys its cache by the pinned module
 * URL — and a fixture whose two builds suggested different names would make that
 * unexercisable.
 *
 * The `webnubs-` prefix is reserved to this project (MODULE-013). A third-party
 * widget copying this file must change the prefix, not merely the noun: a
 * suggested tag name must carry a vendor prefix (MODULE-012), and `webnubs-` is
 * not available to borrow.
 */
export const suggestedTagName = 'webnubs-trivial';

/** Which pinned build this is. The 1.1.0 build reports a different value. */
export const buildVersion = '1.0.0';

export class WidgetClass extends LitElement {
  // Stated explicitly even though it is already Lit's default. MODULE-020 makes
  // an open shadow root normative, and the reason is not encapsulation
  // preference: axe-core cannot traverse a closed root at all, so the automated
  // accessibility tier does not fail against one — it becomes structurally
  // impossible to run. Writing the default down means a change to `closed` shows
  // up as a visible diff instead of as a deleted line nobody notices.
  static shadowRootOptions = { ...LitElement.shadowRootOptions, mode: 'open' };

  // `static properties` rather than decorators. Decorators would make
  // `experimentalDecorators` and a particular `useDefineForClassFields` setting a
  // de facto prerequisite for copying this file, which would make our toolchain a
  // dependency of conformance — the exact thing the conformance boundary exists
  // to prevent.
  static properties = {
    label: { type: String },
    selected: { type: Boolean, reflect: true },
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
    // (LIFECYCLE-001). No network access (LIFECYCLE-002), no reading or writing
    // learner state (LIFECYCLE-003), no telemetry (LIFECYCLE-004). The
    // constructor runs on upgrade, on parse, and on clone — at a moment nobody
    // chose, possibly for an element that is never inserted into a document — and
    // the host has not been acquired yet, so anything reaching for a service here
    // is either reaching around the contract or silently failing.
    this.label = 'Trivial widget';
    this.selected = false;
  }

  /**
   * FOCUS-001: takes no arguments, returns synchronously, and reports whether the
   * call moved focus into this widget.
   *
   * @returns {boolean}
   */
  focus() {
    // FOCUS-002: a disconnected element, or one with no focusable content,
    // returns false without moving focus.
    if (!this.isConnected) return false;
    const target = this.renderRoot?.querySelector('button');
    if (!target) return false;

    target.focus();

    // FOCUS-005: report true only if the element that now holds focus is inside
    // this widget's own subtree. Checking rather than asserting is the difference
    // between a claim and a fact, and the difference matters: a caller that
    // believes a false `true` stops looking and leaves the learner's focus
    // wherever it happened to be.
    return this.renderRoot.activeElement === target;
  }

  toggle() {
    this.selected = !this.selected;
  }

  render() {
    return html`
      <button type="button" part="control" @click=${this.toggle}>${this.label}</button>
      <p part="build">build ${buildVersion}</p>
    `;
  }
}
