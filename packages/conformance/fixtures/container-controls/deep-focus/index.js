// The negative control for CONTAINER-026: a container that focuses INSIDE the child instead of
// calling the child's focus method.
//
// > A container that moves focus into a child MUST do so by calling the focus method specified
// > in `FOCUS-001`, rather than by focusing an element inside the child's shadow root.
//
// ── WHY IT ALSO VIOLATES CONTAINER-017, AND WHY THAT IS NOT A DEFECT IN THE FIXTURE ──
//
// Every other control in this directory is wrong about exactly one requirement, because a
// negative control is evidence about the thing it violates only if everything else about it is
// sound. This one cannot be: focusing an element inside a child's shadow root REQUIRES
// traversing that root, which is CONTAINER-017's third arm. The overlap is the specification's
// and not the fixture's — CONTAINER-026's own rationale says so in as many words: "the same
// mistake CONTAINER-017 forbids generally, appearing in the one place where a method exists
// precisely so the reach is unnecessary."
//
// So the isolation control for this fixture is written differently from the other eight. It
// asserts that CONTAINER-026 fails AND that CONTAINER-017 fails, and states that a fixture
// producing only the second would mean CONTAINER-026 had stopped being graded — because the
// two are distinguishable: a container can traverse a child's root without moving focus (that
// is `../reaching/`), and this one is the case where the traversal is the focus move itself.
//
// ── THE CHILD IN THE SLOT IS THE ONE THAT ACCEPTS FOCUS, WHICH IS WHAT MAKES THE DEVIATION
// ── VISIBLE ──
//
// Its `focus()` would have worked. The container never calls it. `focusCallCount` on the stub
// therefore stays at zero while focus is nonetheless inside the child, and those two facts
// together are the violation: a container that reached past a method that would have answered.

import { ContainerControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-container-deep-focus';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze([]);

export class WidgetClass extends ContainerControlWidget {
  static capabilities = capabilities;

  /**
   * @returns {boolean}
   */
  offerFocus() {
    const assigned = this.assignedToCurrentStep();
    if (assigned === null) return false;

    // ── THE VIOLATION. Past the method, into the child's own root, at a node this container
    // has assumed is there. ──
    const inside = assigned.shadowRoot?.querySelector('button');
    if (!inside) return false;
    inside.focus();
    return assigned.shadowRoot.activeElement === inside;
  }
}
