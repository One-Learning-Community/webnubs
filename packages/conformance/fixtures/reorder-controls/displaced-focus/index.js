// The negative control for A11Y-025: a widget that leaves focus on the position rather than
// on the item.
//
// THE DEVIATION IS THE ONE THE REQUIREMENT'S OWN RATIONALE PREDICTS, WRITTEN OUT. A11Y-025
// says the item that moved, not the item at the new position, and explains that those are the
// same element only once the widget has re-rendered — so a widget that restores focus BY
// POSITION places focus on the item the moved one displaced. That is the precise failure the
// rule exists to prevent, and it arrives through the fix for it. This fixture reaches it
// directly rather than through a rendering race, because a control whose defect depends on
// timing is a control that fails intermittently and proves nothing on the runs it passes.
//
// WHAT IT COSTS A LEARNER, WHICH IS WHY THE CLAUSE IS NOT PEDANTRY. Focus is now on a
// different item, so the second invocation of the same operation moves that one instead. A
// learner who invokes it twice has moved two items, and the list scrambles under someone who
// cannot see it happening.
//
// Everything else about this widget is the base's: it refuses at the extremity, it announces
// both outcomes with the item and the position, and it cancels exactly the chords it acts on.

import { ReorderControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-reorder-displaced-focus';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['announce']);

export class WidgetClass extends ReorderControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Displaced-focus reorder control';
  }

  /**
   * The deviation, and the only one: focus goes to the item that was displaced.
   *
   * @param {string} id
   * @returns {void}
   */
  focusAfterMove(id) {
    const rows = [...(this.list?.children ?? [])];
    const landed = rows.findIndex((row) => row.dataset.id === id);
    if (landed < 0) return;
    // The neighbour the moved item pushed out of this position — never the moved item itself.
    const displaced = rows[landed === 0 ? landed + 1 : landed - 1];
    displaced?.focus();
  }
}
