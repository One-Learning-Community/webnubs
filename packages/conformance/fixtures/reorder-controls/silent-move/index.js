// The negative control for A11Y-027: a widget that arranges correctly and says nothing.
//
// IT IS THE ARM THAT LOOKS BEST IN A SCREENSHOT AND IS WORST TO USE. Every visible thing about
// this widget is right: the item goes where it should, the extremity refuses rather than
// wrapping, focus stays within the moved item, and the chords it claims are exactly the chords
// it cancels. A sighted reviewer clicking through it finds nothing. It is unusable by the one
// learner the pattern was specified for, because the announcement is the ONLY channel through
// which somebody who cannot see the list learns that their answer changed — on every other
// widget in this repository the announcement restates something already visible, and here it
// is the whole feedback loop.
//
// IT DECLARES `announce` AND SIMPLY DOES NOT CALL IT, which is deliberate. A fixture that
// dropped the declaration would also violate nothing else but would let the verdict be read as
// a capability problem: the host would refuse the service, and the failure would be
// attributable to CHANNEL-009's enforcement rather than to this widget's silence. The
// assertion's detail distinguishes the two cases and this arm is the one that proves the
// distinction is live.

import { ReorderControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-reorder-silent';

/** What this widget declares (CHANNEL-007, CHANNEL-008). Declared, and never called. */
export const capabilities = Object.freeze(['announce']);

export class WidgetClass extends ReorderControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Silent reorder control';
  }

  /**
   * The deviation, and the only one. Neither the move nor the refusal is announced.
   *
   * @returns {void}
   */
  announceMove() {}
}
