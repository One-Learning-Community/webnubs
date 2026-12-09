// The negative control for A11Y-028: a widget that announces every move, names the item, and
// never says where it went.
//
// IT SPLITS A11Y-028 FROM A11Y-027, WHICH IS THE WHOLE REASON IT COSTS A FIXTURE. `silent-move/`
// says nothing and fails A11Y-027; this one says something on every move and every refusal, so
// A11Y-027 passes against it. What it withholds is the position — and the two identifiers would
// otherwise produce identical verdicts on every input this package can build, which is what a
// requirement that has quietly stopped being graded looks like from the outside.
//
// AND IT IS WHY THE POSITION IS GRADED BY DISTINGUISHABILITY RATHER THAN BY READING. The words
// belong to the host under A11Y-010, so no assertion can parse this sentence — or any sentence
// — in a language it does not know. What it can observe is that the announcement for this item
// at position two and at position four is the same string, byte for byte. A string that does
// not change when the position changes conveys no position in any language, and that is the
// property the assertion measures.
//
// The announcement below is not a strawman. "Moved Whisk in flour." is what an implementer
// writes when they have read A11Y-028's first half and stopped at the comma; it tells a learner
// their answer changed and leaves them to discover how by reading the whole list again.

import { ReorderControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-reorder-vague';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['announce']);

export class WidgetClass extends ReorderControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Vague-announcement reorder control';
  }

  /**
   * The deviation, and the only one: the item, and no position.
   *
   * @param {string} id
   * @param {number} index
   * @param {boolean} refused
   * @returns {void}
   */
  announceMove(id, index, refused) {
    const label = this.labelFor(id);
    this.services?.announce(refused ? `${label} did not move.` : `Moved ${label}.`);
  }
}
