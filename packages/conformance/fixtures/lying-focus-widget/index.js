// The lying-focus fixture — a NEGATIVE CONTROL, not a widget.
//
// THIS WIDGET IS DELIBERATELY NON-CONFORMANT IN EXACTLY ONE RESPECT, AND THAT
// SINGLE VIOLATION IS THE POINT. Its `focus()` moves focus into its own shadow
// root and then returns `false`. It violates FOCUS-001, which makes the return
// value a biconditional — true if and only if the call moved focus into the
// widget — so a `false` after moving focus is a lie the caller cannot check.
//
// WHY THAT LIE MATTERS, STATED AS THE HARM RATHER THAN AS THE RULE: FOCUS-003
// requires a container that receives `false` to move on to the next focus
// candidate. So a container that believes this widget offers focus to something
// else while this widget has already taken the learner's focus. The learner's
// caret is here; the container's attention is elsewhere; and nothing in either
// party's view of the world says so.
//
// It satisfies MODULE-011 (the export pair), MODULE-012 (a vendor-prefixed
// suggested tag name), MODULE-020 (an open shadow root), and FOCUS-002 — the
// last one on purpose and precisely. Disconnected, it moves nothing and returns
// false, which is exactly the fourth enumerated decline case. That asymmetry is
// the whole design of this fixture: connected it breaks FOCUS-001, disconnected
// it satisfies FOCUS-002, and one widget therefore produces one `fail` and one
// `pass` from two different assertions in a single suite run.
//
// IT EXISTS BECAUSE THE SUITE REPORTED THIS WIDGET AS CONFORMANT, WITH EXIT
// CODE 0, UNTIL THE PHASE-01 VERIFICATION OF 2026-08-13.
// Both focus assertions keyed their result to `FOCUS-002`, so the `fail` and the
// `pass` collided in `mergeAcrossEngines`, the later `pass` overwrote the
// earlier `fail`, and the results file recorded only `FOCUS-002: pass`. An
// assertion that has never been seen to fail is a function that returns `pass`
//; a reporter that can drop a `fail` is worse, because the assertion
// did its job and the report unmade it.
//
// LIKE THE OTHER FIXTURES, IT MUST NOT GROW. No state, no telemetry, no host
// discovery, no second capability. It ships inside the published package
//, and every capability added here becomes a capability the harness
// quietly depends on and a third party mistakes for a requirement.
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
 * violation — the reservation only bites in third-party mode. It also carries
 * the vendor prefix MODULE-012 requires.
 */
export const suggestedTagName = 'webnubs-lying-focus';

export class WidgetClass extends HTMLElement {
  connectedCallback() {
    // Attached here rather than in the constructor so that `element.shadowRoot`
    // is non-null by the time `host.mount` returns and the MODULE-020 probe
    // reads it — `appendChild` has already run by then.
    //
    // Guarded because `connectedCallback` runs again on every move and
    // re-insertion, and a second `attachShadow` throws `NotSupportedError`.
    // That throw would arrive during mount and turn this control into a mount
    // failure, which is the one verdict it must never produce: the whole point
    // is to distinguish a widget that mounted and then lied from one that never
    // mounted.
    if (this.shadowRoot) return;

    // Open, per MODULE-020. axe-core cannot traverse a closed root at all, so a
    // closed one does not fail the automated accessibility tier — it makes the
    // tier impossible to run.
    const root = this.attachShadow({ mode: 'open' });
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Focusable content this widget takes without admitting it';
    root.appendChild(button);
  }

  /**
   * The single deliberate violation. Takes no arguments and returns
   * synchronously, so a `fail` cannot be attributed to arity or to a thenable
   * instead of to the dishonest return — the assertion has to compare what the
   * call did against what it said to report anything at all.
   *
   * Connected: moves focus to the button and returns false anyway. That is the
   * FOCUS-001 violation.
   *
   * Disconnected: moves nothing and returns false. That is the FOCUS-002
   * decline, satisfied honestly, and it is deliberate — it is what makes this
   * one fixture produce two results keyed to two different requirements.
   *
   * @returns {false} Always. Truthfully once, and falsely once.
   */
  focus() {
    const target = this.shadowRoot?.querySelector('button');
    if (this.isConnected && target) target.focus();
    return false;
  }
}
