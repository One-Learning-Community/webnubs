// The negative control for A11Y-023: a widget whose move operation can only be reached with a
// pointer.
//
// IT IS THE DIV-BUTTON, WHICH IS THE MOST COMMON ACCESSIBILITY DEFECT ON THE WEB AND THE ONE
// THAT LOOKS MOST LIKE ITS OWN FIX. The control carries a button role, so an accessibility
// engine's rule set is content with it and a reviewer reading the markup sees a button. It is
// not one: the platform synthesises no activation behaviour for a role, so a learner who
// reaches it and presses the platform's own activation key gets nothing. This widget also
// claims no chord, so there is no second route.
//
// A11Y-023 IS ABOUT WHAT THE WIDGET REQUIRES AND NOT ABOUT WHAT A USER AGENT OFFERS, which is
// why the requirement is phrased as pointer-free reachability and deliberately not as a count
// of tab stops — that rationale is written into the requirement itself. This widget requires a
// pointer gesture. A learner who cannot make one cannot answer the question at all.
//
// IT STILL PASSES A11Y-024, AND THAT IS CORRECT RATHER THAN A GAP. The move IS exposed as an
// activatable control; the control is simply one only a pointer can activate. The two clauses
// are different obligations and this fixture is what keeps them from collapsing into one.
//
// EVERYTHING ELSE IS THE BASE'S, so the failure is attributable to the control's nature and to
// nothing else: it refuses at the extremity, it announces both outcomes with the item and its
// position, and it keeps focus within the item that moved.

import { ReorderControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-reorder-pointer-only';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['announce']);

export class WidgetClass extends ReorderControlWidget {
  static capabilities = capabilities;

  /** No chord at all, so the control is the only route and the control needs a pointer. */
  static moveChords = Object.freeze({});

  constructor() {
    super();
    this.label = 'Pointer-only reorder control';
  }

  /**
   * The deviation, and the only one: a div wearing a button's role.
   *
   * @param {string} id
   * @param {number} delta
   * @param {string} text
   * @returns {HTMLElement}
   */
  renderMove(id, delta, text) {
    const control = document.createElement('div');
    control.setAttribute('role', 'button');
    control.setAttribute('part', 'move');
    control.textContent = text;
    control.addEventListener('click', () => {
      this.moveById(id, delta);
    });
    return control;
  }
}
