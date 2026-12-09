// THE FOURTH POSITIVE CONTROL: a conformant widget that puts its label where a widget author
// would naturally put it, and was failed for it.
//
// `A11Y-028` used to be graded by `announcement.includes(row.textContent)`. `textContent` is
// the whole subtree's text, so a row written as
//
//     <li>Melt the butter <button>Move earlier</button><button>Move later</button></li>
//
// has a `textContent` of "Melt the butter Move earlier Move later". The announcement "Moved
// Melt the butter to position 2 of 4" does not contain that string, so the widget was reported
// as not naming the item it moved — for an announcement that names it perfectly.
//
// THE REFERENCE IMPLEMENTATION PASSED ONLY BECAUSE OF A TECHNIQUE NO REQUIREMENT NAMES. It
// happens to wrap its label in a leaf `<span>` with nothing else inside it, which makes the
// row's `textContent` and the label coincide. A widget that wrote the same words directly into
// the row failed. That is an assertion grading markup rather than behaviour, which
// `widgets/ordering/README.md:69-73` says would fail a CORRECT widget, and this fixture is the
// correct widget it failed.
//
// ── WHAT IT CHANGES AND WHAT IT DOES NOT ──
//
// One method: the row is assembled with the label as the row's OWN text rather than as a
// child element, and the position is dropped from the rendering entirely — a widget is not
// required to render a position, only to announce one, and dropping it is what makes the row's
// own text the only text it has. Everything else is the base's, so a verdict other than
// A11Y-028 moving on this arm is a leak rather than a finding.
//
// It must pass all seven. There is nothing wrong with it.

import { ReorderControlWidget } from '../widget-base.js';

/** The tag name this build suggests to a host (MODULE-011, MODULE-012, MODULE-013). */
export const suggestedTagName = 'webnubs-reorder-label-in-row';

/** What this widget declares (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['announce']);

export class WidgetClass extends ReorderControlWidget {
  static capabilities = capabilities;

  constructor() {
    super();
    this.label = 'Reorder control whose label is the row’s own text';
  }

  /**
   * The row, with its label written straight into it.
   *
   * The base's second parameter is the item's index, used to render a position. This widget
   * renders none — see the header — so the signature takes only the identifier.
   *
   * @param {string} id
   * @returns {HTMLElement}
   */
  renderItem(id) {
    const item = document.createElement('li');
    item.setAttribute('part', 'item');
    item.dataset.id = id;
    item.tabIndex = -1;
    // THE LABEL AS A TEXT NODE OF THE ROW ITSELF. This is the whole deviation: no wrapping
    // element, so `row.textContent` is the label plus both control labels and the old
    // containment test could not match it.
    item.append(document.createTextNode(`${this.labelFor(id)} `), ...this.renderControls(id));
    return item;
  }
}
