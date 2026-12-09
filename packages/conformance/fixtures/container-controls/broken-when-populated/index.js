// The negative control for CONTAINER-001: a container that stops being a conformant WIDGET the
// moment it holds children.
//
// > A container MUST satisfy every normative requirement of this specification that applies to
// > the widget conformance target.
//
// ── WHY THE DEVIATION IS CONDITIONAL, AND WHY THAT IS THE WHOLE POINT ──
//
// CONTAINER-001 is not a requirement about containment. It is the sentence that says a
// container does not get an exemption from the element contract, the module contract, the
// channel contract or the accessibility requirements because it happens to hold other widgets.
// A fixture that was simply a broken widget would be graded by `assertFocusContract` and would
// say nothing about CONTAINER-001 that MODULE and FOCUS do not already say.
//
// So this one is a conformant widget while it is empty and a non-conformant one while it is
// populated: `focus()` returns a boolean until a child is in a slot, and `undefined`
// afterwards. `FOCUS-001` requires a method that returns a boolean synchronously, and a
// container that satisfies it only in the state nobody deploys it in is precisely the case
// CONTAINER-001 exists to close.
//
// IT IS WRONG ABOUT NOTHING ELSE. The child in the current slot still has its focus method
// called, so CONTAINER-026 is satisfied and the fixture's failure cannot be mistaken for a
// focus-delegation defect; it reads nothing, stores nothing, computes nothing, and writes
// nothing onto a child.

import { ContainerControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-container-broken-when-populated';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze([]);

export class WidgetClass extends ContainerControlWidget {
  static capabilities = capabilities;

  /**
   * `FOCUS-001` — honoured while empty, broken while populated.
   *
   * @returns {boolean | undefined}
   */
  focus() {
    const took = super.focus();
    // ── THE VIOLATION. The whole chain ran and the answer is thrown away, so the caller that
    // acted on a keystroke receives nothing where the contract promised a yes or a no. ──
    if (this.assignedToCurrentStep() !== null) return undefined;
    return took;
  }
}
