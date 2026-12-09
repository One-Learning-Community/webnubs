// The throwing-focus fixture — a NEGATIVE CONTROL, not a widget.
//
// THIS WIDGET IS DELIBERATELY NON-CONFORMANT IN EXACTLY ONE RESPECT, AND THAT
// SINGLE VIOLATION IS THE POINT. Its `focus()` throws unconditionally. It
// violates FOCUS-001 (a method taking no arguments that returns a boolean
// synchronously — a method that throws returns nothing at all) and FOCUS-002 (a
// disconnected widget declines by returning false without moving focus; throwing
// is not a decline). It satisfies MODULE-011 (the export pair), MODULE-012 (a
// vendor-prefixed suggested tag name), and MODULE-020 (an open shadow root).
//
// The one-violation discipline is what makes it useful. A fixture broken in three
// ways cannot tell anyone which assertion did the work; a `fail` from the focus
// assertions against this file is attributable to `focus()` and to nothing else.
// The rest of it is conformant on purpose, and the two isolation controls in
// tests/protocol.spec.js assert exactly that.
//
// It exists because an assertion that has never been seen to fail is a function
// that returns `pass`. Before this file, a widget whose `focus()` threw
// did not earn a `fail` — the throw escaped `page.evaluate`, escaped the
// assertion, and killed the process, so no verdict was produced for any
// requirement at all. Grading the population the suite exists to grade is the
// suite's whole job, and this is the input that proves it does.
//
// LIKE THE TRIVIAL FIXTURE, IT MUST NOT GROW. No state, no telemetry, no host
// discovery, no second capability. It ships inside the published package
//, and every capability added here becomes a capability the harness
// quietly depends on and a third party mistakes for a requirement.
//
// Framework-free on purpose, on three counts: it matches the fixture the
// verification used to reproduce the crash; it keeps the control independent of
// substrate behaviour, so a Lit change cannot silently alter what the control
// proves; and a vanilla implementer is this project's whole thesis — MODULE-002
// makes "no framework" a first-class case. Nothing is imported here, from this
// repository or anywhere else. What is written here is what runs.

/**
 * The tag name this fixture suggests to a host (MODULE-011).
 *
 * The `webnubs-` prefix is reserved to this project (MODULE-013), and this
 * fixture is published by this project, so using it is correct rather than a
 * violation — the reservation only bites in third-party mode. It also carries the
 * vendor prefix MODULE-012 requires.
 */
export const suggestedTagName = 'webnubs-throwing-focus';

export class WidgetClass extends HTMLElement {
  connectedCallback() {
    // Attached here rather than in the constructor so that `element.shadowRoot`
    // is non-null by the time `host.mount` returns and the MODULE-020 probe reads
    // it — `appendChild` has already run by then.
    //
    // Guarded because `connectedCallback` runs again on every move and
    // re-insertion, and a second `attachShadow` throws `NotSupportedError`. That
    // throw would arrive during mount and turn this control into a mount failure,
    // which is the one verdict it must never produce: the whole point is to
    // distinguish a widget that mounted and then threw from one that never
    // mounted.
    if (this.shadowRoot) return;

    // Open, per MODULE-020. axe-core cannot traverse a closed root at all, so a
    // closed one does not fail the automated accessibility tier — it makes the
    // tier impossible to run.
    const root = this.attachShadow({ mode: 'open' });
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Focusable content this widget refuses to focus';
    root.appendChild(button);
  }

  /**
   * Deliberately throws. Takes no arguments, so a `fail` cannot be attributed to
   * arity instead of to the throw — the assertion has to catch the throw to
   * report anything at all.
   *
   * @returns {never}
   */
  focus() {
    throw new Error(
      "this fixture deliberately throws from focus(); it is the conformance suite's " +
        'negative control for FOCUS-001 and FOCUS-002',
    );
  }
}
