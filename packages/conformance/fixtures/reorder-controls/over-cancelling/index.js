// The negative control for A11Y-029: a widget that cancels the default action of every key it
// receives, and acts on two of them.
//
// THE REQUIREMENT IS AN EQUALITY BECAUSE BOTH HALVES FAIL IN PRACTICE AND THEY FAIL IN
// OPPOSITE DIRECTIONS. This arm breaks the half that is invisible from inside the widget: it
// takes keys away from the learner's assistive technology, which uses the arrows and the
// extremity keys for reading and for navigating the surrounding content. A11Y-018's rationale
// states the general form of that mistake, and nothing in the widget's own behaviour reports
// it — the moves still work, the announcements are still right, and the only symptom is that a
// learner's screen reader has stopped being able to read the page the widget sits in.
//
// IT IS THE ONE-LINE VERSION OF A DEFECT THAT ARRIVES BY A REASONABLE ROUTE: an implementer who
// has been told to prevent the default action, and prevents it before working out whether this
// event is theirs. The fix is to prevent after deciding and not before, which is what the base
// does.
//
// THE SWEEP'S UNCLAIMED CANDIDATES ARE WHAT CATCHES IT, and that is why the candidate set has
// to be wider than any one widget's answer. Against a probe that pressed only this widget's own
// two chords, the acted set and the prevented set would both be those two and the equality
// would hold.

import { ReorderControlWidget, chordOf } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-reorder-over-cancelling';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['announce']);

export class WidgetClass extends ReorderControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Over-cancelling reorder control';
  }

  /**
   * The deviation, and the only one: the cancellation happens before the decision.
   *
   * @param {KeyboardEvent} event
   * @returns {void}
   */
  onKeyDown(event) {
    event.preventDefault();
    const delta = this.constructor.moveChords[chordOf(event)];
    if (delta === undefined) return;
    const id = event.target?.closest?.('li')?.dataset?.id;
    if (id === undefined) return;
    this.moveById(id, delta);
  }
}
