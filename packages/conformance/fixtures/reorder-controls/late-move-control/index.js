// A CONFORMANT WIDGET THE PROBE CANNOT AFFORD TO FINISH LOOKING AT.
//
// This arm is not about a requirement and not about a widget defect. It is about the
// difference between "we activated every control and none of them moved anything" and "we ran
// out of budget", which the assertion used to collapse into one verdict.
//
// `MAX_PROBED_CONTROLS` caps the control sweep at twenty-four, each probe being its own fresh
// mount. A widget whose first move control sits past index twenty-four in document order
// therefore reaches the verdict with `control === null` — exactly what a widget with NO move
// control produces. `A11Y-024` then failed it: "this widget has a move operation and no
// activatable control for it." It has eight of them. The probe never activated one.
//
// ── WHY THE SHAPE IS WHAT IT IS ──
//
// The row decorations below are not typical and are not meant to be. A boundary fixture's job
// is to cross a documented limit, and this limit can only be crossed one way: `controlsIn`
// walks the shadow root in document order, so pushing every move control past the cap means
// putting twenty-four countable things before the first one, and the first one is in the first
// row. Hence a row that carries a strip of icons.
//
// The strip is a real shape rather than an invented one. `CONTROL_SELECTOR` counts `[tabindex]`
// and `[role]`, not just focusable elements, so anything wearing a role counts — and a rich
// list row wearing status icons, badges and handles is the ordinary case rather than the
// exotic one. What is exaggerated here is the COUNT, so that one fixture crosses the line
// instead of four fixtures approaching it.
//
// ── WHY THE ICONS CARRY NO TEXT ──
//
// The assertion identifies an item by its own rendered text and recognises a move by the same
// texts appearing in a different order. An icon that contributed text would change what the
// row says and make this fixture a test of text matching rather than of the cap. `aria-label`
// is where an icon's name belongs anyway.
//
// EVERYTHING ELSE IS THE BASE'S. This widget arranges correctly, refuses at the extremity,
// announces the item and its position, keeps focus within the item that moved, and cancels
// exactly the chords it acts on. Every clause it can still be graded on must pass, or the
// fixture is evidence about something other than the cap.

import { ITEMS, ReorderControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-reorder-late-move-control';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['announce']);

/**
 * How many countable decorations each row carries before its move controls.
 *
 * CHOSEN AGAINST THE CAP AND NOT AGAINST TASTE. `MAX_PROBED_CONTROLS` is twenty-four and the
 * row itself is countable, so twenty-four decorations put the first move control at index
 * twenty-five — one past the last index the sweep reaches. A fixture that sat exactly on the
 * boundary would pass or fail on an off-by-one in the cap rather than on the behaviour.
 */
const DECORATIONS_PER_ITEM = 24;

export class WidgetClass extends ReorderControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Reorder control whose move controls sit past the probe cap';
  }

  /**
   * The icon strip, and then the move controls the base would have rendered on their own.
   *
   * The order is the whole fixture: decorations first, so that document order puts every move
   * control past the cap.
   *
   * @param {string} id
   * @returns {HTMLElement[]}
   */
  renderControls(id) {
    const decorations = Array.from({ length: DECORATIONS_PER_ITEM }, (_unused, index) => {
      const icon = document.createElement('span');
      // A role is what makes it countable, and `img` is what an icon actually is. It carries
      // no text, so it changes nothing about what the row says.
      icon.setAttribute('role', 'img');
      icon.setAttribute('aria-label', `Marker ${index + 1}`);
      icon.setAttribute('part', 'item-marker');
      return icon;
    });
    return [...decorations, ...super.renderControls(id)];
  }
}

/**
 * The item count this fixture arranges, re-exported so a reader of the test can check the
 * arithmetic without opening the base.
 */
export const ITEM_COUNT = ITEMS.length;
