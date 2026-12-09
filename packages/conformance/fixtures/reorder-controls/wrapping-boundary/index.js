// The negative control for A11Y-026: a widget that WRAPS at the extremity.
//
// It is the most plausible wrong answer in this directory rather than an invented one, and
// that is why it earns a fixture. A11Y-015 requires arrow navigation in a single-answer
// selection to wrap in both directions, and its rationale gives a good reason: silently doing
// nothing at the end of a list gives a learner using a screen reader no signal that anything
// happened. An implementer who has read that requirement and reaches for consistency writes
// exactly this widget.
//
// A11Y-027's rationale is where the specification argues why the mechanism inverts here.
// Wrapping a SELECTION moves the learner's attention; wrapping a REORDER moves their ANSWER —
// the first item carried past the nearest extremity lands at the far one, which is the most
// destructive single edit this pattern offers, produced by the very invocation a learner makes
// when they have already arrived where they were going, in a widget under no obligation to
// offer an undo, triggered by the learner who by construction could not see it happen. What
// A11Y-015 objects to is the SILENCE, not the stopping: A11Y-026 stops and A11Y-027 removes
// the silence.
//
// THIS ARM ANNOUNCES CORRECTLY, WHICH IS WHAT KEEPS IT A CONTROL FOR ONE REQUIREMENT. It is
// wrong about where the item goes and right about saying so, so a failure here is attributable
// to A11Y-026 and not to A11Y-027 or A11Y-028.

import { ReorderControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-reorder-wrapping';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['announce']);

export class WidgetClass extends ReorderControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Wrapping reorder control';
  }

  /**
   * The deviation, and the only one. Modular arithmetic instead of a refusal.
   *
   * @param {number} from
   * @param {number} delta
   * @returns {number}
   */
  applyMove(from, delta) {
    const total = this.order.length;
    return (((from + delta) % total) + total) % total;
  }
}
