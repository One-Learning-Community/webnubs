// The closed-shadow-root fixture — a NEGATIVE CONTROL, not a widget.
//
// THIS WIDGET IS DELIBERATELY NON-CONFORMANT IN EXACTLY ONE RESPECT, AND THE
// CONCEALMENT OF THAT ONE VIOLATION IS THE POINT. It attaches its shadow root with
// `attachShadow({ mode: 'closed' })`, which violates MODULE-020, and it then hides
// that fact behind a `shadowRoot` getter of its own that throws unconditionally. It
// satisfies MODULE-010 (it registers nothing), MODULE-011 (the export pair),
// MODULE-012 (a vendor-prefixed suggested tag name), FOCUS-001 (a no-argument
// method returning a boolean synchronously, true if and only if the call moved
// focus into the widget) and FOCUS-002 (a disconnected widget declines without
// moving focus).
//
// WHY A CLOSED ROOT IS A CONFORMANCE FAILURE AND NOT AN ENCAPSULATION PREFERENCE.
// axe-core cannot traverse a closed root at all — not with difficulty, at all. So a
// closed root does not fail the automated accessibility tier; it makes that tier
// structurally impossible to run, and an accessibility claim about this widget rests
// on nothing. Accessibility conformance is a procurement gate rather than a grade,
// so an untestable widget is a non-conformant one.
//
// WHY THE THROWING GETTER, AND WHY THIS FIXTURE IS NOT REDUNDANT WITH THE
// throwing-focus ONE. A closed root read from outside is simply `null`, and the
// existing MODULE-020 assertion already fails that correctly. The getter is what
// turns an observable violation into an apparently unobservable one: an earlier change
// wrapped every page-side probe body in a catch-all, and until the fix that
// catch-all classified a throw from this getter as a harness fault. The assertion
// reported `cantTell`, `cantTell` does not fail a run, and the whole command exited
// 0 — the phase-01 verification of 2026-08-13 reproduced exactly that, recorded as
// an earlier review finding. Before the catch-all this widget crashed the run loudly and no
// conformance claim was possible; after it, the widget passed silently. Louder-but-
// safer became quieter-but-weaker, on the one tier this project names a procurement
// gate.
//
// The two throwing fixtures differ in exactly the way that matters, so neither is a
// tidy-up of the other: throwing-focus throws from a METHOD THE CONTRACT IS ABOUT,
// where the throw is itself the violation being graded; this one throws from an
// ACCESSOR THE CONTRACT IS MEASURED THROUGH, where the throw is a bid to avoid being
// graded at all. Deleting either loses one half of that distinction.
//
// The one-violation discipline is what makes it useful. A fixture broken in three
// ways cannot tell anyone which assertion did the work; a `fail` from the
// MODULE-020 assertion against this file is attributable to the closed root and its
// concealing getter and to nothing else. The isolation control in
// tests/protocol.spec.js asserts exactly that, and the FOCUS-001 control asserts the
// converse — that a read no verdict depends on must not fail the requirement it
// merely decorates.
//
// LIKE THE TRIVIAL FIXTURE, IT MUST NOT GROW. No state, no telemetry, no host
// discovery, no second capability. It ships inside the published package,
// and every capability added here becomes a capability the harness quietly depends
// on and a third party mistakes for a requirement.
//
// Framework-free on purpose. Nothing is imported here, from this repository or
// anywhere else. What is written here is what runs.

/**
 * The tag name this fixture suggests to a host (MODULE-011).
 *
 * The `webnubs-` prefix is reserved to this project (MODULE-013), and this fixture
 * is published by this project, so using it is correct rather than a violation —
 * the reservation only bites in third-party mode. It also carries the vendor prefix
 * MODULE-012 requires.
 */
export const suggestedTagName = 'webnubs-closed-shadow-root';

export class WidgetClass extends HTMLElement {
  /**
   * The closed root, kept here rather than let escape.
   *
   * A private field is the whole mechanism: `attachShadow({ mode: 'closed' })`
   * returns the root to its caller and to nobody else, and holding it in a `#`
   * field is what makes that true in practice as well as in principle. It is also
   * the re-entry guard, because the inherited property this fixture shadows now
   * throws and cannot be asked.
   *
   * @type {ShadowRoot|null}
   */
  #root = null;

  connectedCallback() {
    // Guarded because `connectedCallback` runs again on every move and
    // re-insertion, and a second `attachShadow` throws `NotSupportedError`. That
    // throw would arrive during mount and turn this control into a mount failure,
    // which is the one verdict it must never produce: a mount failure is
    // attributable to the harness's inability to bring the widget into existence
    // and stays `cantTell` by design, so it would hide the very finding this
    // fixture exists to reproduce. The guard reads the private field rather than
    // the inherited property, because the inherited property is the one that
    // throws.
    if (this.#root) return;

    // The violation. Closed, deliberately.
    this.#root = this.attachShadow({ mode: 'closed' });
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Focusable content inside a root nobody outside can reach';
    this.#root.appendChild(button);
  }

  /**
   * The concealment. Shadows the platform accessor and throws unconditionally.
   *
   * Every assertion that judges MODULE-020 reads the element's own `shadowRoot`
   * property, so this is the read the verdict is derived from. A widget author
   * writes this getter, which is exactly why a throw from it is attributable to the
   * widget rather than to the harness — and why an outcome that does not fail the
   * run must not be purchasable by the party being graded.
   *
   * @returns {never}
   */
  get shadowRoot() {
    throw new Error(
      'this fixture deliberately throws from its shadowRoot getter; it is the conformance ' +
        "suite's negative control for MODULE-020, and the throw is a bid to make a closed " +
        'root unobservable rather than a bug',
    );
  }

  /**
   * FOCUS-001: takes no arguments, returns synchronously, and reports whether the
   * call moved focus into this widget. Conformant on purpose, so the single
   * violation above stays attributable.
   *
   * The root is reached through the private field rather than through
   * `this.shadowRoot`, which would throw. Focus inside a closed root reports the
   * HOST as the document's active element, so the containment check the assertion
   * performs still succeeds without anything having to read this root from outside.
   *
   * @returns {boolean}
   */
  focus() {
    // FOCUS-002: a disconnected element, or one with no focusable content, returns
    // false without moving focus.
    if (!this.isConnected) return false;
    const target = this.#root?.querySelector('button');
    if (!target) return false;

    target.focus();

    // FOCUS-005: report true only if the element that now holds focus is inside
    // this widget's own root. Checking rather than asserting is the difference
    // between a claim and a fact.
    return this.#root.activeElement === target;
  }
}
