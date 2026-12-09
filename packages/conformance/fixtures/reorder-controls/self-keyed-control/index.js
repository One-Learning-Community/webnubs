// THE THIRD POSITIVE CONTROL, AND LIKE `different-keys/` IT IS ABOUT THE ASSERTION RATHER
// THAN ABOUT A REQUIREMENT.
//
// It is the div-button that IS keyboard-operable — the shape `pointer-only/` is one method
// away from, and the shape the assertion used to fail. The control is a `<div role="button">`
// with `tabindex="0"` and its own `keydown` handler for the platform's activation keys. A
// learner tabs to it, presses Enter, and the item moves. Nothing about that requires a
// pointer, so `A11Y-023` is satisfied — by the widget handling a key rather than by the
// platform supplying an activation behaviour, which is the second of the two routes the
// requirement's own rationale permits.
//
// ── WHY THIS FIXTURE HAD TO EXIST ──
//
// The chord sweep used to dispatch every candidate at a list ROW and nowhere else. Events
// propagate up and not down, so a keydown on a row never reaches a listener on a control
// INSIDE that row: this widget answered nothing the sweep asked, and `A11Y-023` reported that
// the only route to its move operation is a pointer. That is a false accusation against a
// conformant widget, and it is unfalsifiable from the report — the evidence line said the
// chords were swept, not that they were swept somewhere this control could ever have seen
// them. `widgets/ordering/README.md` warns about exactly this: an assertion that pinned the
// technique would fail a CORRECT widget.
//
// `pointer-only/` cannot stand in for this arm, and the difference between the two is the
// whole point. They render the SAME element — a div wearing a button's role — and differ only
// in whether it listens for a key. One must fail `A11Y-023` and the other must pass it, so an
// assertion that graded the element's TAG NAME rather than its BEHAVIOUR cannot tell them
// apart and cannot satisfy both arms at once.
//
// ── WHY IT CLAIMS NO CHORD OF ITS OWN ──
//
// `moveChords` is emptied deliberately. If the base's list-level handler were left in place,
// the sweep would find a route at the row and this fixture would pass for a reason that has
// nothing to do with the control — proving nothing about the defect it exists to pin. With no
// list-level chord, the control's own handler is the ONLY keyboard route, so a pass here is a
// pass earned at the control and nowhere else.
//
// ── WHY IT PREVENTS THE DEFAULT ──
//
// `A11Y-029` is an equality between the chords a widget acts on and the chords whose default
// it cancels. This widget acts on the platform's activation keys, so it must cancel those and
// nothing else. Space in particular scrolls a page, which is what a learner would get instead
// of a move.
//
// EVERYTHING ELSE IS THE BASE'S, so a verdict other than `A11Y-023` moving on this arm is a
// leak rather than a finding: it refuses at the extremity, it announces both outcomes with the
// item and its position, and it keeps focus within the item that moved.

import { ReorderControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-reorder-self-keyed-control';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['announce']);

/**
 * The keys a native button would have been activated by, handled here by hand.
 *
 * NAMED AFTER THE PLATFORM BEHAVIOUR THEY REPLACE rather than chosen. A widget that gives a
 * non-native element a button's role has taken on the platform's activation contract, and
 * these two keys are that contract.
 */
const ACTIVATION_KEYS = Object.freeze(['Enter', ' ', 'Spacebar']);

export class WidgetClass extends ReorderControlWidget {
  static capabilities = capabilities;

  /**
   * No list-level chord, so the control's own handler is the only keyboard route.
   *
   * See the header: leaving the base's chords in place would let this fixture pass at the row
   * and prove nothing about the control.
   */
  static moveChords = Object.freeze({});

  constructor() {
    super();
    this.label = 'Self-keyed reorder control';
  }

  /**
   * A div wearing a button's role — and, unlike `pointer-only/`, honouring the contract.
   *
   * `tabindex="0"` puts it in the tab order, which is how a learner reaches it, and the
   * `keydown` handler is how they operate it. Both halves are needed: a control in the tab
   * order that answers no key is reachable and inoperable, which is the more common defect
   * and the one that most looks like its own fix.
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
    control.tabIndex = 0;
    control.textContent = text;
    control.addEventListener('click', () => {
      this.moveById(id, delta);
    });
    control.addEventListener('keydown', (event) => {
      if (!ACTIVATION_KEYS.includes(event.key)) return;
      // CANCELLED ONLY FOR THE KEYS IT ACTS ON, which is `A11Y-029`'s equality. The move is
      // performed whether it succeeds or is refused at an extremity, and both count as acting.
      event.preventDefault();
      this.moveById(id, delta);
    });
    return control;
  }
}
