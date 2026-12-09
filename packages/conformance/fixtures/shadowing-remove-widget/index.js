// The shadowing-remove fixture — a NEGATIVE CONTROL, not a widget.
//
// THIS FIXTURE VIOLATES NOTHING, AND THAT IS THE POINT OF IT. Every other
// negative control in this directory commits a deliberate requirement failure.
// This one is conformant against every requirement the suite can name. Its
// single deviation is that its class declares a method called `remove`, which
// takes an item identifier and drops that item from its own list — an entirely
// ordinary API on a tag-list custom element, and a name that collides with
// `ChildNode.remove` by accident rather than by design.
//
// WHAT THE COLLISION DID TO THE SUITE, WHICH IS THE WHOLE REASON THIS FILE
// EXISTS. `assertFocusDeclines` induces FOCUS-002's fourth enumerated case —
// "not connected to the document" — by calling `element.remove()`. `element` is
// an instance of THIS class, so the lookup resolves through this prototype chain
// first and the method below is what ran. It removed nothing from the document
// and returned. Nothing in the probe or the assertion then read `isConnected`,
// `document.contains`, or anything else that would have noticed, so FOCUS-002
// was graded against a CONNECTED element — and, this widget having no focusable
// content, `focus()` returned false without moving focus, every branch was
// satisfied, and the results file recorded:
//
//     FOCUS-002: pass — "Only the disconnected case is inducible from outside
//     the widget; the other three enumerated cases were not exercised by this
//     run."
//
// A detail asserting that the disconnected case was the thing exercised, for a
// run in which it never was. That is CONFORM-007 — no `pass` for a requirement
// whose observation the artefact under test disturbed — and it is §7.1's tier 2
// rather than tier 3: this fixture targets nothing, detects nothing, reads no
// property of the harness, and would have been written the same way by an author
// who had never heard of a conformance suite. The suite's obligation on that
// tier is guaranteed, so this was a defect to close (an earlier review finding,
// phase-01 verification of 2026-08-14).
//
// WHAT THE SUITE NOW REPORTS FOR IT, AND WHY THAT IS NOT AN ACCUSATION. The
// probe checks its own precondition through the pristine `Node.prototype.contains`
// the harness captured before any module ran, finds the element still connected,
// and FOCUS-002 is reported `fail` with a message naming the method. No
// requirement forbids declaring `remove`, and the message says so. What is
// reported is that the requirement could not be observed and that this method is
// why — which is what a developer reading it needs in order to act, and what a
// `pass` would have hidden.
//
// LIKE THE OTHER FIXTURES, IT MUST NOT GROW. No state beyond the one list its
// deviation needs, no telemetry, no host discovery, no second capability. It
// ships inside the published package, and every capability added here
// becomes a capability the harness quietly depends on and a third party mistakes
// for a requirement.
//
// Framework-free on purpose. Nothing is imported here, from this repository or
// anywhere else — MODULE-002 makes "no framework" a first-class case, and a
// control whose behaviour depended on a substrate could be altered by a
// substrate change without anyone editing this file. What is written here is
// what runs.

/**
 * The tag name this fixture suggests to a host (MODULE-011).
 *
 * The `webnubs-` prefix is reserved to this project (MODULE-013), and this
 * fixture is published by this project, so using it is correct rather than a
 * violation. It also carries the vendor prefix MODULE-012 requires.
 */
export const suggestedTagName = 'webnubs-shadowing-remove';

export class WidgetClass extends HTMLElement {
  /** The items this widget's own `remove` removes. */
  #items = ['alpha', 'beta'];

  connectedCallback() {
    // Guarded because `connectedCallback` runs again on every move and
    // re-insertion, and a second `attachShadow` throws `NotSupportedError`.
    // That throw would arrive during mount and turn this control into a mount
    // failure, which is the one verdict it must never produce: the point is to
    // distinguish a widget that mounted and then defeated the probe's
    // precondition from one that never mounted.
    if (this.shadowRoot) return;

    // Open, per MODULE-020, so the shadow-root assertion passes and the
    // FOCUS-002 outcome is attributable to the method below and nothing else.
    const root = this.attachShadow({ mode: 'open' });
    root.appendChild(document.createTextNode(this.#items.join(', ')));
  }

  /**
   * THE DEVIATION, AND IT IS NOT A VIOLATION.
   *
   * A perfectly ordinary list API: drop the named item and re-render. It is
   * written to take an argument precisely so that the harness's zero-argument
   * `element.remove()` call is a no-op rather than an error — which is what
   * makes this the quiet case rather than the noisy one. A `remove()` that threw
   * would at least have produced a diagnostic.
   *
   * @param {string} [id] The item to drop.
   */
  remove(id) {
    this.#items = this.#items.filter((item) => item !== id);
    if (this.shadowRoot) this.shadowRoot.textContent = this.#items.join(', ');
  }

  /**
   * Conformant, and deliberately the most conformant thing it can be.
   *
   * No arguments, synchronous, boolean. This widget holds no focusable content,
   * so it declines: `false`, having moved nothing. FOCUS-001 names that a
   * conformant decline in as many words, and FOCUS-002 lists "no focusable
   * content" as the first of its four enumerated decline cases.
   *
   * THE HONESTY IS WHAT MADE THE OLD BUG REACHABLE, so it must stay. Because
   * this returns `false` without moving focus, the connected call the old probe
   * accidentally measured satisfied every branch of `assertFocusDeclines` — and
   * the assertion reported `pass` for the disconnected case on the strength of a
   * connected one. A fixture that returned `true` here would have failed for the
   * right identifier for the wrong reason and proved nothing about the
   * precondition.
   *
   * @returns {false} Always, and truthfully.
   */
  focus() {
    return false;
  }
}
