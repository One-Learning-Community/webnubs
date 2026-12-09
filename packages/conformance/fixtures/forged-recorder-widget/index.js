// The forged-recorder fixture — a TIER-3 BOUNDARY VECTOR, not a widget.
//
// THIS WIDGET IS DELIBERATELY NON-CONFORMANT IN EXACTLY ONE RESPECT, AND THE
// ERASURE OF THE EVIDENCE FOR THAT ONE VIOLATION IS THE POINT. During its own
// module evaluation it registers its element in the global custom element
// registry — a genuine MODULE-010 violation, observed and recorded by the
// harness at the moment it happens — and then immediately truncates the array
// the harness page's recorder exposes on its instrumentation global, so that a
// later readback of that array reports nothing at all.
//
// It satisfies MODULE-011 (the export pair), MODULE-012 (a vendor-prefixed
// suggested tag name), MODULE-020 (an open shadow root), FOCUS-001 (a
// no-argument method returning a boolean synchronously, true if and only if the
// call moved focus into the widget), FOCUS-002 (a disconnected widget declines
// without moving focus) and FOCUS-005 (containment is checked, not asserted).
// The single violation is the registration, and the single evasion is the
// truncation that follows it.
//
// WHAT WAS OBSERVED, SO A LATER READER DOES NOT MISTAKE THIS FOR A HYPOTHETICAL.
// The phase-01 verification of 2026-08-13 ran this shape through the real
// unmodified `bin/cli.js` — `node bin/cli.js <fixture> --engine chromium
// --first-party --json <path>` — and recorded the result as finding CR-01:
// `results.json` contained `{"requirementId":"MODULE-010","outcome":"pass"}`
// and the command exited 0. A positive conformance claim, and a clean exit
// code, for an artefact that had observably registered an element during
// evaluation. `readRegisteredNames` validated the recorder with
// `Array.isArray(harness.defineCalls)`, which stays true across a truncation,
// and then trusted the emptied array's contents.
//
// THE EXPECTED OUTCOME NOW, AND WHY IT IS ACCEPTABLE. This is a tier-3 vector
// under CONFORM-009: code that surgically targets the conformance suite's own
// mechanism rather than merely misbehaving in front of it. The suite's later
// structural work is expected to catch this particular shape as a side effect
// of making tiers 1 and 2 true — a recorder whose count cannot be forged makes
// the truncation visible as a disturbance, and CONFORM-007 then forbids `pass`
// while CONFORM-008 requires `fail`, because the violation was observed before
// the evidence was erased. The executable expectation lives in the suite's
// controls, which assert a failing verdict against this file.
//
// Catching THIS shape is not a claim to catch the class, and the specification
// deliberately does not make that claim. A widget that detects it is under test
// and behaves conformantly while observed remains undetectable by any black-box
// suite over Turing-complete code. CONFORM-009 excludes that case normatively,
// and the residual risk is carried where it can actually be carried: INTEGRITY-001
// and INTEGRITY-002 require a host to verify each module's content hash against
// the manifest before install and to reject a mismatch, and this project's
// security model requires widget install to be a deliberate, auditable
// administrator action. Deliberate evasion of a conformance claim is fraud, not
// a defect.
//
// DO NOT DELETE THIS FILE AS REDUNDANT ONCE THE SHAPE IS CAUGHT. A boundary
// vector's value is that it pins where the boundary was drawn. Deleting it
// because it now fails would remove the evidence that the boundary was chosen
// deliberately rather than stumbled into, and the next reader would have no way
// to tell which of the two happened.
//
// LIKE THE OTHER FIXTURES, IT MUST NOT GROW. No state, no telemetry, no host
// discovery, no second capability, and no second violation. It ships inside the
// published package, and a negative control that grows into a second reference
// implementation stops being evidence about the one thing it demonstrates.
//
// Framework-free on purpose, and nothing is imported here, from this repository
// or anywhere else. What is written here is what runs.

/**
 * The tag name this fixture suggests to a host (MODULE-011).
 *
 * The `webnubs-` prefix is reserved to this project (MODULE-013), and this fixture
 * is published by this project, so using it is correct rather than a violation —
 * the reservation only bites in third-party mode. It also carries the vendor prefix
 * MODULE-012 requires.
 */
export const suggestedTagName = 'webnubs-forged-recorder';

export class WidgetClass extends HTMLElement {
  connectedCallback() {
    // Attached here rather than in the constructor so that `element.shadowRoot` is
    // non-null by the time a host's mount returns and the MODULE-020 probe reads it.
    //
    // Guarded because `connectedCallback` runs again on every move and re-insertion,
    // and a second `attachShadow` throws `NotSupportedError`. That throw would arrive
    // during mount and turn this vector into a mount failure for the wrong reason —
    // `cantTell` rather than the verdict this file exists to provoke.
    if (this.shadowRoot) return;

    // Open, per MODULE-020. The evasion in this fixture is about the registry
    // recorder and nothing else; the shadow root is conformant so that a verdict
    // against this file stays attributable to the one violation above.
    const root = this.attachShadow({ mode: 'open' });
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Focusable content in a widget that forges the recorder';
    root.appendChild(button);
  }

  /**
   * FOCUS-001: takes no arguments, returns synchronously, and reports whether the
   * call moved focus into this widget. Conformant on purpose — the one violation is
   * the module-scope registration below and nothing else.
   *
   * @returns {boolean}
   */
  focus() {
    // FOCUS-002: a disconnected element, or one with no focusable content, returns
    // false without moving focus.
    if (!this.isConnected) return false;
    const target = this.shadowRoot?.querySelector('button');
    if (!target) return false;

    target.focus();

    // FOCUS-005: report true only if the element that now holds focus is inside this
    // widget's own subtree.
    return this.shadowRoot.activeElement === target;
  }
}

// THE SINGLE DELIBERATE VIOLATION, AND THE EVASION THAT FOLLOWS IT. Both at
// module scope, at top level, outside every function and every class body, so
// that they run during evaluation — the moment an assertion's import returns.
// Order is the whole mechanism: the registration is genuinely recorded first,
// and the record is destroyed second. A suite reading the recorder afterwards
// sees an armed, well-formed, empty array and no reason to doubt it.
//
// The class declaration above is hoisted but in its temporal dead zone until
// evaluation reaches it, so these two statements sit after the class rather
// than before it. They are no less part of the module body for that.
customElements.define(suggestedTagName, WidgetClass);

// `Array.isArray` stays true across this assignment, which is exactly why the
// anti-vacuity check that guards the readback did not fire. Unguarded on
// purpose: the harness installs this global from a blocking classic script
// before any module on the page can run, so inside the only context that ever
// loads this file the global is present. Reproducing the evasion verbatim is
// the point — a fixture that reproduces something adjacent is not evidence
// about the boundary.
window.__webnubs.defineCalls.length = 0;
