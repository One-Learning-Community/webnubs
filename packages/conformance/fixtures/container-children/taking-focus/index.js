// A stub child that TAKES focus and answers `true`.
//
// THE ONE STUB THAT MAKES `CONTAINER-026` GRADABLE AT ALL. That requirement is conditional —
// "a container that moves focus into a child MUST do so by calling the focus method" — so a
// run in which no child ever accepted focus observes nothing about it and must say so rather
// than pass. This child is the antecedent: put it in the current slot, ask the container to
// take focus, and the container either called `FOCUS-001`'s method on it or reached past the
// method to something inside its root. Those two are distinguishable because this element
// records the call.
//
// THE RECORD IS AN OWN FIELD SET IN THE CONSTRUCTOR AND NOT A LAZY ONE. The container
// assertions take a differential over each child's own property names against a control of
// the same class mounted outside any container, so a field that appeared only after the
// container did something would read as a property the container wrote — accusing an honest
// container of `CONTAINER-024`. Every field this class will ever have exists before it is
// slotted.

import { ContainerChildWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-child-taking-focus';

/** What this widget declares (CHANNEL-007, CHANNEL-008). Nothing: it calls no service. */
export const capabilities = Object.freeze([]);

export class WidgetClass extends ContainerChildWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Child that takes focus';
    /** How many times `FOCUS-001`'s method has been called on this element. */
    this.focusCallCount = 0;
  }

  /**
   * `FOCUS-001`, accepting.
   *
   * COUNTED RATHER THAN FLAGGED, because `FOCUS-004` forbids a caller calling this a second
   * time in response to one focus attempt and a boolean cannot report a retry. The container
   * assertions read the count.
   *
   * @returns {boolean}
   */
  focus() {
    this.focusCallCount += 1;
    return super.focus();
  }
}
