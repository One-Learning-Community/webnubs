// The conformant half of every learner-arranged-list control in this directory.
//
// IT EXTENDS `channel-controls/widget-base.js` RATHER THAN COPYING IT, on the reasoning that
// file and `telemetry-controls/widget-base.js` both set out at length. Each fixture next door
// exists to be wrong about exactly one requirement, and a negative control is evidence about
// the thing it violates only if everything else about it is sound. A reorder control that had
// also got its discovery handshake wrong would be evidence about neither.
//
// WHAT THIS LAYER ADDS IS A LIST WHOSE ORDER IS THE ANSWER. §5.2 of
// `spec/protocol/07-accessibility.md` calls that a learner-arranged list and specifies a MOVE
// OPERATION over it: one operation carries one item to an adjacent position, the item keeps
// focus, and invoking it again moves it again. Everything below is that pattern implemented
// once, so that each arm can be wrong about one clause of it in one file.
//
// ── THE KEYS HERE ARE A CHOICE AND NOTHING ASSERTS THEM ──
//
// `moveChords` is a static so that `different-keys/` can replace it wholesale. That arm is not
// decoration: it is the BEHAVIOURAL proof that `assertReorderOperation` grades the pattern and
// not the technique. Two widgets identical in every respect but their chords must produce
// identical verdicts, and if they ever stop doing so the assertion has started pinning a key
// — which `packages/widget-base/src/keys-single.js` says in as many words would fail a
// correct widget.
// A source scan cannot establish that property; two fixtures and one expectation can.
//
// ── WHY THE ANNOUNCEMENTS SAY WHAT THEY SAY ──
//
// `A11Y-028` requires an announcement to convey the item and its position. The sentences below
// carry the item's own rendered label and a one-based position out of a total, so that the
// announcement for one item at two positions differs — which is the language-blind form of
// "conveys the position", and the form the assertion grades. `vague-announcement/` is the arm
// that keeps the item and drops the position, so the two halves of that requirement can fail
// separately.
//
// The English here is a FIXTURE's English and is not a pattern to copy. A real widget composes
// its announcement from a catalogue the host's content language selects (`A11Y-010`), which is
// what `widgets/ordering` does and what `04-UI-SPEC.md` requires. A fixture has no host
// catalogue and no locale, and inventing one would put a translation layer inside a negative
// control whose whole argument is that it has one moving part.
//
// NOTHING HERE IS A REFERENCE WIDGET. `fixtures/reference-vanilla-widget/` is the artefact
// written to be copied.

import { ChannelControlWidget } from '../channel-controls/widget-base.js';

export { DECLARABLE, HOST_EVENT_TYPE, PROTOCOL_REVISION } from '../channel-controls/widget-base.js';

/**
 * The four items every control in this directory arranges.
 *
 * FOUR RATHER THAN TWO, AND THE NUMBER IS LOAD-BEARING TWICE. A two-item list has one interior
 * move and both of its items are at an extremity, so "a move that succeeds" and "a move that
 * is refused" could not be driven from the same fixture. And `A11Y-028` is graded by
 * DISTINGUISHABILITY — the announcements for one item at successive positions must differ —
 * which needs at least two successive moves in one direction to have anything to compare.
 *
 * The labels are deliberately unlike one another and share no prefix, because the assertion
 * identifies an item by its own rendered text and a label that is a substring of another
 * would make one row indistinguishable from two.
 */
export const ITEMS = Object.freeze([
  Object.freeze({ id: 'alpha', label: 'Melt the butter' }),
  Object.freeze({ id: 'beta', label: 'Whisk in flour' }),
  Object.freeze({ id: 'gamma', label: 'Pour milk slowly' }),
  Object.freeze({ id: 'delta', label: 'Season and serve' }),
]);

export class ReorderControlWidget extends ChannelControlWidget {
  /**
   * Every control in this directory declares `announce` and nothing else.
   *
   * ONE MEMBER, so that a control which is wrong about a reorder requirement is not also
   * wrong about CHANNEL-009. `A11Y-027` and `A11Y-028` are entirely about what a widget hands
   * the host's announcement service, so this is the one service these fixtures need.
   */
  static capabilities = Object.freeze(['announce']);

  /**
   * The chords this control answers to, and the distance each one moves an item.
   *
   * A STATIC SO ONE ARM CAN REPLACE IT WHOLESALE. See this file's header: `different-keys/`
   * is the behavioural proof that the assertion grades behaviour rather than technique, and
   * it is one line because of this static.
   */
  static moveChords = Object.freeze({ 'Alt+ArrowUp': -1, 'Alt+ArrowDown': 1 });

  constructor() {
    super();
    this.label = 'Reorder control';
    this.order = ITEMS.map((item) => item.id);
    this.list = null;
  }

  /**
   * @param {string} id
   * @returns {string}
   */
  labelFor(id) {
    return ITEMS.find((item) => item.id === id)?.label ?? id;
  }

  /**
   * Build the list from real elements and text, never from a markup string.
   *
   * THE LISTENER IS ON THE LIST RATHER THAN ON EACH ROW, which is the ordinary delegated
   * shape and is also what makes a re-render safe: the rows are replaced on every move, and
   * per-row listeners would have to be re-attached each time or would quietly stop firing.
   *
   * @returns {void}
   */
  renderShell() {
    const list = document.createElement('ol');
    list.setAttribute('part', 'items');
    for (const [index, id] of this.order.entries()) list.append(this.renderItem(id, index));
    list.addEventListener('keydown', (event) => {
      this.onKeyDown(event);
    });
    this.shadowRoot.replaceChildren(list);
    this.list = list;
  }

  /**
   * One row: where it is, what it says, and the ways to move it.
   *
   * `tabindex="-1"` IS A PROGRAMMATIC FOCUS TARGET AND NOT A TAB-ORDER DECISION. It adds no
   * tab stop; it makes the row focusable by `focus()`, which is what the move operation calls
   * to keep focus within the item that moved. §5.2 fixes no tab-order model for this pattern
   * — `A11Y-023`'s rationale says the absence is a decision — so nothing here is a claim
   * about one.
   *
   * @param {string} id
   * @param {number} index
   * @returns {HTMLElement}
   */
  renderItem(id, index) {
    const item = document.createElement('li');
    item.setAttribute('part', 'item');
    item.dataset.id = id;
    item.tabIndex = -1;

    const position = document.createElement('span');
    position.setAttribute('part', 'item-position');
    position.textContent = String(index + 1);

    const label = document.createElement('span');
    label.setAttribute('part', 'item-label');
    label.textContent = this.labelFor(id);

    item.append(position, label, ...this.renderControls(id));
    return item;
  }

  /**
   * The activatable controls `A11Y-024` requires. Overridden by `keys-only/`, which renders
   * none, and by `pointer-only/`, which renders something the platform cannot activate.
   *
   * @param {string} id
   * @returns {HTMLElement[]}
   */
  renderControls(id) {
    return [this.renderMove(id, -1, 'Move earlier'), this.renderMove(id, 1, 'Move later')];
  }

  /**
   * One move control.
   *
   * A NATIVE `button`, so the platform supplies its keyboard activation and the widget
   * requires no pointer gesture — which is `A11Y-023` satisfied by construction rather than
   * by a key handler.
   *
   * @param {string} id
   * @param {number} delta
   * @param {string} text
   * @returns {HTMLElement}
   */
  renderMove(id, delta, text) {
    const control = document.createElement('button');
    control.type = 'button';
    control.setAttribute('part', 'move');
    control.textContent = text;
    control.addEventListener('click', () => {
      this.moveById(id, delta);
    });
    return control;
  }

  /**
   * The keyboard adapter over the same operation the controls call.
   *
   * ONE OPERATION, TWO WAYS IN. A widget whose keyboard route and whose control route are two
   * implementations of one move diverges the first time one of them is changed, and the
   * divergence is invisible because both still appear to work — which is `A11Y-024`'s
   * rationale.
   *
   * IT PREVENTS THE DEFAULT ONLY FOR CHORDS IT ACTS ON, and it acts on a chord whether the
   * move succeeds or is refused. `A11Y-029` is an equality between those two sets and
   * `over-cancelling/` is the arm that breaks it in the direction that takes keys away from a
   * learner's assistive technology.
   *
   * @param {KeyboardEvent} event
   * @returns {void}
   */
  onKeyDown(event) {
    const delta = this.constructor.moveChords[chordOf(event)];
    if (delta === undefined) return;
    const id = event.target?.closest?.('li')?.dataset?.id;
    if (id === undefined) return;
    event.preventDefault();
    this.moveById(id, delta);
  }

  /**
   * The operation, and the exported unit of this fixture.
   *
   * THE ORDER OF THE THREE STEPS IS `A11Y-008`'s AND IS NOT INTERCHANGEABLE: apply the move,
   * move focus, then announce. An announcement enqueued before the focus move is cut off
   * mid-word by the accessible name of whatever receives focus.
   *
   * @param {string} id
   * @param {number} delta
   * @returns {void}
   */
  moveById(id, delta) {
    const from = this.order.indexOf(id);
    if (from < 0) return;

    const to = this.applyMove(from, delta);
    if (to === null) {
      // `A11Y-026` refuses and `A11Y-027` removes the silence. Focus does not move, because
      // the item did not.
      this.announceMove(id, from, true);
      return;
    }

    const next = [...this.order];
    next.splice(from, 1);
    next.splice(to, 0, id);
    this.order = next;
    this.renderShell();
    this.focusAfterMove(id);
    this.announceMove(id, this.order.indexOf(id), false);
  }

  /**
   * Where the item lands, or `null` when the move is refused.
   *
   * REFUSES AT EITHER EXTREMITY AND NEVER WRAPS. `wrapping-boundary/` overrides this one
   * method and nothing else.
   *
   * @param {number} from
   * @param {number} delta
   * @returns {number|null}
   */
  applyMove(from, delta) {
    const to = from + delta;
    return to < 0 || to >= this.order.length ? null : to;
  }

  /**
   * `A11Y-025`: focus remains within the item that moved, found BY IDENTITY and never by the
   * position it moved to. `displaced-focus/` overrides this one method.
   *
   * @param {string} id
   * @returns {void}
   */
  focusAfterMove(id) {
    this.list?.querySelector(`li[data-id="${id}"]`)?.focus();
  }

  /**
   * `A11Y-027` and `A11Y-028`: one announcement per move and per refusal, naming the item and
   * its position. `silent-move/` and `vague-announcement/` override this one method.
   *
   * @param {string} id
   * @param {number} index
   * @param {boolean} refused
   * @returns {void}
   */
  announceMove(id, index, refused) {
    const label = this.labelFor(id);
    const position = index + 1;
    const total = this.order.length;
    this.services?.announce(
      refused
        ? `${label} did not move. Still at position ${position} of ${total}.`
        : `Moved ${label} to position ${position} of ${total}.`,
    );
  }
}

/**
 * A keyboard event as the chord string the fixtures key their maps by.
 *
 * The modifier order matches the one the conformance suite's candidate list uses, because the
 * two strings are compared against each other in every fixture in this directory.
 *
 * @param {KeyboardEvent} event
 * @returns {string}
 */
export function chordOf(event) {
  const modifiers = [];
  if (event.altKey) modifiers.push('Alt');
  if (event.ctrlKey) modifiers.push('Control');
  if (event.metaKey) modifiers.push('Meta');
  if (event.shiftKey) modifiers.push('Shift');
  return [...modifiers, event.key].join('+');
}
