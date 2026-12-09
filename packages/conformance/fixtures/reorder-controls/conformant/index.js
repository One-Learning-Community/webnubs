// The POSITIVE control for all seven of §5.2: a widget that arranges a list correctly.
//
// IT IS HERE FOR THE SAME REASON THE DEVIANT ARMS ARE. An assertion graded only against
// widgets that violate it cannot distinguish "this finds the violation" from "this fails
// everything it is pointed at", and an assertion graded only against conformant ones cannot
// distinguish "this passes the conformant case" from "this returns pass". The arms in this
// directory are one experiment, and the isolation controls in tests/protocol.spec.js assert
// that each produces the verdict vector it was built for rather than merely that the run went
// green.
//
// This arm adds nothing to the base. That is what makes it the positive control: any verdict
// it earns is a verdict the shared implementation earned, so a deviant arm's failure is
// attributable to its single override and to nothing else.

import { ReorderControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-reorder-conformant';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['announce']);

export class WidgetClass extends ReorderControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Conformant reorder control';
  }
}
