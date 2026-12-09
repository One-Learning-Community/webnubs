// The negative control for A11Y-028's OTHER half: a widget that announces every move, says
// where the item went, and never says which item it was.
//
// IT IS THE MIRROR OF `vague-announcement/`, AND UNTIL NOW THE CLAUSE IT BREAKS HAD NO CONTROL
// AT ALL. `A11Y-028` asks for two facts. `vague-announcement/` withholds the position, so the
// position half has been watched to fail. The naming half had never been watched to fail
// anything — and an assertion nobody has seen fail is indistinguishable from an assertion that
// cannot fail, which is a class of defect this repository has found in itself more than once.
//
// It matters more here than it would elsewhere, because the naming check was in fact WRONG in
// the other direction: it demanded the announcement contain the row's whole `textContent`,
// which on a row carrying its own move controls is the label plus both control labels. It
// failed correct widgets and had no arm that made it fail an incorrect one. Fixing it without
// adding this fixture would have replaced an over-strict check nobody had tested with a
// permissive one nobody had tested.
//
// ── WHY THE SENTENCE IS THE ONE BELOW ──
//
// "Moved to position 2 of 4." is not a strawman either. It is what an implementer writes when
// the announcement is composed by the list rather than by the item — the list knows where
// things went and has to be asked for the label. To a learner who cannot see the screen it says
// that something moved somewhere, which is the puzzle A11Y-028 exists to prevent: they must
// read the whole list back to discover what they just did.
//
// AND IT MUST NOT BE RESCUED BY A POSITION. The row renders a position of its own, so an
// announcement carrying a number could be mistaken for one carrying a name. It is not: a bare
// number is not a name, it is the fact the OTHER half of this requirement grades, and letting
// it satisfy both halves would collapse a two-part requirement into one.
//
// EVERYTHING ELSE IS THE BASE'S. It arranges correctly, refuses at the extremity, keeps focus
// within the item that moved, cancels exactly the chords it acts on, and announces on every
// move and every refusal — so A11Y-027 passes and only A11Y-028 moves.

import { ReorderControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-reorder-unnamed';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['announce']);

export class WidgetClass extends ReorderControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Unnamed-announcement reorder control';
  }

  /**
   * The deviation, and the only one: the position, and no item.
   *
   * The two sentences differ at every position, so the DISTINGUISHABILITY half of A11Y-028 is
   * satisfied and cannot be what fails. Only the naming half is broken here.
   *
   * @param {string} id
   * @param {number} index
   * @param {boolean} refused
   * @returns {void}
   */
  announceMove(id, index, refused) {
    const position = index + 1;
    const total = this.order.length;
    this.services?.announce(
      refused
        ? `Did not move. Still at position ${position} of ${total}.`
        : `Moved to position ${position} of ${total}.`,
    );
  }
}
