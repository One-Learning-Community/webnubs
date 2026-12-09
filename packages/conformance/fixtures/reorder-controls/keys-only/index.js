// The negative control for A11Y-024: a widget with a move operation and no control for it.
//
// IT IS THE MIRROR OF `pointer-only/` AND THE PAIR IS THE POINT. That one can be reached only
// with a pointer; this one only with a keyboard. Between them they establish that A11Y-023 and
// A11Y-024 are two obligations rather than one written twice, and that the assertion decides
// them independently.
//
// THE ROUTE THIS WIDGET LEAVES OUT IS NOT A CONVENIENCE. A11Y-024's rationale gives two reasons
// for requiring the control, and this fixture has both defects: a learner who uses a pointer
// but cannot perform a dragging gesture has no route to the operation at all, and a control
// route added later would be a second implementation of one move — which diverges the first
// time either is changed, invisibly, because both still appear to work.
//
// IT IS ALSO THE ARM THAT EXERCISES THE ASSERTION'S SECOND DISCOVERY ROUTE. With no control
// that moves anything, the control sweep finds nothing, and the operation is discovered by the
// chord sweep instead. A widget that failed A11Y-024 and was then reported `cantTell` on the
// other six would be let off every clause but the one it broke, which is the outcome this arm
// exists to make impossible.

import { ReorderControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-reorder-keys-only';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['announce']);

export class WidgetClass extends ReorderControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Keyboard-only reorder control';
  }

  /**
   * The deviation, and the only one: no move control is rendered at all.
   *
   * @returns {HTMLElement[]}
   */
  renderControls() {
    return [];
  }
}
