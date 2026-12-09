// The negative control for CONTAINER-027: a container that retries a child which declined.
//
// > A container whose child does not take focus MUST apply the declined-focus obligation
// > specified in `FOCUS-003`, offering focus to the next candidate child in its own sequence.
//
// ── A RETRY IS NOT THE OBLIGATION, AND IT IS THE OBVIOUS WRONG ANSWER ──
//
// `FOCUS-003` says a caller that receives `false` moves on to the next candidate.
// `FOCUS-004` is the other half: no retry, ever, because `FOCUS-002`'s four decline cases are
// all states a widget cannot leave inside the same task, so a retry cannot succeed and a retry
// loop cannot terminate — with a learner's cursor in it. A container that tries twice looks to
// its author like being thorough. It is a hang with a `for` loop in front of it.
//
// THE DEVIATION IS THE SECOND CALL AND NOTHING ELSE. After it, this container falls to its own
// heading exactly as the conformant base does, so focus is not left nowhere and the fixture is
// not also wrong about the giving-up half of the same requirement. One deviation, so the
// verdict is about one thing. `focusCallCount` on the declining stub reads 2 where the
// conformant control leaves it at 1, and that difference is the whole of the evidence.

import { ContainerControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-container-retrying-focus';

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
    try {
      if (assigned.focus() === true) return true;
      // ── THE VIOLATION. One focus attempt, two calls to the same child's method. ──
      return assigned.focus() === true;
    } catch {
      return false;
    }
  }
}
