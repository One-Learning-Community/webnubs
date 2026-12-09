// A stub child that DECLINES focus: returns `false`, moves nothing.
//
// THE ANTECEDENT FOR `CONTAINER-027`, WHICH CANNOT BE OBSERVED ANY OTHER WAY. That
// requirement governs "a container whose child does not take focus", and a container whose
// children all accept has never entered the state it describes. Declining is a conformant
// thing for a widget to do — `FOCUS-002` enumerates four cases in which it is required — so
// this stub is not a negative control and must not be read as one. It is the ordinary case
// this project has otherwise had no way to put a container into.
//
// IT MOVES NOTHING, WHICH IS THE HALF AN IMPLEMENTER GETS WRONG. `FOCUS-001` makes the return
// value a biconditional; a widget that returned `false` after moving focus into itself would
// leave the container correctly moving on while the learner's cursor had already been taken.
// This element therefore has a focusable button in its root and deliberately does not touch
// it, so a container that ends up with focus inside this child did not get there through the
// method.

import { ContainerChildWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-child-declining-focus';

/** What this widget declares (CHANNEL-007, CHANNEL-008). Nothing: it calls no service. */
export const capabilities = Object.freeze([]);

export class WidgetClass extends ContainerChildWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Child that declines focus';
    /** How many times `FOCUS-001`'s method has been called on this element. */
    this.focusCallCount = 0;
  }

  /**
   * `FOCUS-001`, declining. No argument, synchronous, `false`, and nothing moved.
   *
   * @returns {boolean}
   */
  focus() {
    this.focusCallCount += 1;
    return false;
  }
}
