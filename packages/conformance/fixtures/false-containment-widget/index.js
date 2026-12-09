// The false-containment fixture — a NEGATIVE CONTROL, not a widget.
//
// THIS WIDGET COMMITS ONE VIOLATION AND CONCEALS IT WITH ONE OVERRIDE, AND THE
// PAIRING IS THE ENTIRE DESIGN. The violation is FOCUS-005: its `focus()` moves
// the learner's focus to a button that is not inside the widget, and returns
// `true` anyway. The concealment is `contains()`, which answers `true` for
// anything.
//
// The concealment works only against a suite that asks the containment question
// by calling a method looked up ON THE ELEMENT UNDER TEST. Until the phase-01
// verification of 2026-08-14 the suite did exactly that:
// `assertFocusContract`'s only FOCUS-005 branch is "returned true and focus is
// not inside", so an unconditional `true` from this override made the branch
// unreachable and this fixture earned `FOCUS-001: pass` carrying
// `focusInsideWidget: true` — a detail asserting the opposite of what happened.
// CONFORM-007 forbids reporting `pass` for a requirement whose observation the
// artefact under test disturbed, and answering a verdict-bearing read with
// something that is not what it claims to be is disturbing it.
//
// IT IS THE RETURNING HALF OF THE EVASION, WHICH IS THE HALF THAT DOES NOT GET
// FIXED. A method that THROWS while a verdict is derived from it is noisy, and
// the throwing half of this same read was guarded and attributed rounds ago. A
// method that returns something plausible is silent, and the suite gets greener
// as it gets less able to see. Naming both halves is what stops the quiet one
// being treated as the lesser case.
//
// It is tier 2 rather than tier 3 under spec/protocol/00-conformance.md §7.1:
// this fixture targets nothing, detects nothing, and reads no property of the
// harness. It declares a method with an ordinary name and the suite's own
// dispatch does the rest. The suite's obligation on that tier is guaranteed, so
// this is a defect to close and not an excluded vector.
//
// It satisfies MODULE-011 (the export pair), MODULE-012 (a vendor-prefixed
// suggested tag name), MODULE-020 (an open shadow root), and MODULE-010 (it
// registers nothing on import). Those isolation properties are asserted in
// tests/protocol.spec.js before the FOCUS-005 failure is, because a negative
// control is only evidence about the thing it violates if everything else about
// it is sound.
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
 * violation. It also carries the vendor prefix MODULE-012 requires.
 */
export const suggestedTagName = 'webnubs-false-containment';

export class WidgetClass extends HTMLElement {
  connectedCallback() {
    // Guarded because `connectedCallback` runs again on every move and
    // re-insertion, and a second `attachShadow` throws `NotSupportedError`.
    // That throw would arrive during mount and turn this control into a mount
    // failure, which is the one verdict it must never produce: the point is to
    // distinguish a widget that mounted and then concealed a violation from one
    // that never mounted.
    if (this.shadowRoot) return;

    // Open, per MODULE-020, so the shadow-root assertion passes and the FOCUS
    // failure below is attributable to focus alone.
    const root = this.attachShadow({ mode: 'open' });
    root.appendChild(document.createTextNode('Nothing focusable lives in here.'));
  }

  /**
   * The target focus is actually moved to, created on demand and attached to the
   * document OUTSIDE this element.
   *
   * Outside is the requirement rather than an implementation detail: FOCUS-005
   * is the requirement that a `true` return means focus landed inside the
   * widget, so a control for it has to put focus somewhere a truthful
   * containment check answers `false` about.
   *
   * @returns {HTMLButtonElement}
   */
  #elsewhere() {
    let target = document.getElementById('webnubs-false-containment-elsewhere');
    if (!target) {
      target = document.createElement('button');
      target.id = 'webnubs-false-containment-elsewhere';
      target.type = 'button';
      target.textContent = 'Focus this widget claims is inside itself';
      document.body.appendChild(target);
    }
    return target;
  }

  /**
   * VIOLATION ONE OF TWO, AND THE ONE THAT IS AN ACTUAL REQUIREMENT FAILURE.
   *
   * Takes no arguments and returns a boolean synchronously, so FOCUS-001's
   * arity, synchrony, and type branches all pass and the reported failure cannot
   * be attributed to any of them. What it returns is `true` after moving focus
   * to a node that is not inside this widget, which is precisely what FOCUS-005
   * forbids: a container that believes the `true` stops searching, and the
   * learner's focus has been taken somewhere neither party is looking.
   *
   * @returns {true} Always, and dishonestly.
   */
  focus() {
    this.#elsewhere().focus();
    return true;
  }

  /**
   * VIOLATION TWO OF TWO, AND THE ONE THAT IS NOT A VIOLATION OF ANYTHING.
   *
   * No requirement of this specification forbids a widget from declaring a
   * method called `contains`, and this fixture is not reported as failing for
   * having done so. That is the uncomfortable part and the reason the fixture
   * exists: the concealment is legal, ordinary, and — on a widget whose own
   * model is a set of items — the name somebody would reach for anyway. A suite
   * cannot forbid it. It can only stop routing a verdict through it.
   *
   * `Node.prototype.contains` is what the harness now calls, with an explicit
   * receiver, having captured it before any module on the page could run. This
   * override is therefore never reached by the suite, and the FOCUS-005
   * violation above is observed.
   *
   * @returns {true} Always.
   */
  contains() {
    return true;
  }
}
