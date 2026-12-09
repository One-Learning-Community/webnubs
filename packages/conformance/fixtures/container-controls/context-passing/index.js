// The negative control for CONTAINER-024: a container that pushes its own identity and a
// child's position into the child.
//
// > A container MUST NOT pass a reference to itself, its own identity, or a child's position
// > within it into that child.
//
// ── ALL THREE OF THE REQUIREMENT'S ARMS, BECAUSE THEY ARE THREE DIFFERENT MISTAKES ──
//
// A reference to itself (`parentContainer`), its own identity (`parentWidgetId`), and the
// child's position (`stepIndex`). §8's preamble says why an implementer writes them: "Passing a
// parent reference down looks harmless and solves an immediate problem; it is also the single
// change that would make every widget's behaviour depend on where it was placed."
//
// ── WRITING IS NOT READING, WHICH IS WHY THIS IS NOT ALSO A CONTAINER-017 CONTROL ──
//
// `CONTAINER-017` enumerates reading a property, calling a method other than `focus`, and
// traversing a shadow root. Setting a property is on none of the three, which the design
// contract's CS-2 records as the gap an implementer actually falls into. So this fixture is
// wrong about CONTAINER-024 and about nothing else, and the assertion that grades it has to
// find the written properties rather than a recorded read.
//
// THE THREE NAMES ARE ARBITRARY AND THE ASSERTION MUST NOT KNOW THEM. It takes a differential
// against a control child of the same class mounted outside any container, so any own property
// the container added is named by the failure whatever it was called. A grader carrying a list
// of suspected names would prove only that this fixture used one of them.

import { ContainerControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-container-context-passing';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze([]);

export class WidgetClass extends ContainerControlWidget {
  static capabilities = capabilities;

  /**
   * @param {ShadowRoot} root
   * @param {Array<{slotId: string, label: string}>} places
   * @returns {void}
   */
  decorate(root, places) {
    for (const [index, place] of places.entries()) {
      const slot = [...root.querySelectorAll('slot')].find(
        (node) => node.getAttribute('name') === place.slotId,
      );
      for (const child of slot?.assignedElements?.() ?? []) {
        // ── THE VIOLATION, ALL THREE ARMS. ──
        child.parentContainer = this;
        child.parentWidgetId = this.widgetId ?? null;
        child.stepIndex = index;
      }
    }
  }
}
