// The repeatable group, asserted where its properties actually live: a real layout
// and a real accessibility tree.
//
// FIVE OF THESE CASES CANNOT BE WRITTEN AGAINST AN APPROXIMATED DOCUMENT AT ALL.
// "No element introduces an inner scroller" is a comparison of two measured heights.
// "The control set does not reflow when a second item is added" is a comparison of
// two measured widths. Both return zero under a DOM emulation, and zero equals zero,
// so both would pass on a group with an `overflow: auto` in it.
//
// THE ANTI-VACUITY ASSERTION IS FIRST AND IS NOT OPTIONAL. Almost everything below
// is a statement about controls inside item cards, and a mount that rendered no
// items at all would satisfy most of them. So the first case counts the cards.
//
// WHAT "THE ACCESSIBLE NAME" MEANS HERE is what `chrome-builtin.test.js` says it
// means, and for the same reason: this file does not reimplement the name
// computation. For a button with no name-overriding attribute the computation is its
// contents with `aria-hidden` subtrees removed, so the case asserts both halves —
// that no such attribute is present, and that the exposed text equals the visible
// text. The icons carry `aria-hidden="true"` and no text of their own, so the two
// strings are equal exactly when no control is icon-only.

import { describe, expect, it, beforeEach } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick, ref } from 'vue';
import { FormRoot } from '../src/components.js';
import { focusField } from '../src/focus-field.js';

const WIDE = Object.freeze({ width: 1024, height: 800 });

/**
 * A deck whose cards are a repeatable group, plus an object group at the top level
 * and a second object group INSIDE the item — the nesting the sunken surface exists
 * for, and the case a flat fixture never exercises.
 *
 * A factory rather than a constant: the layout adapter memoises on the identity of
 * the schema it is handed, so a shared object would make every mount after the first
 * a cache hit.
 *
 * @returns {object}
 */
function deckSchema() {
  return {
    type: 'object',
    required: ['cards'],
    properties: {
      attribution: {
        type: 'object',
        'x-grout': { field: 'group', label: 'deck.attribution.label', order: 10 },
        properties: {
          holder: {
            type: 'string',
            'x-grout': { field: 'string', label: 'deck.holder.label', order: 10 },
          },
        },
      },
      cards: {
        type: 'array',
        items: { $ref: '#/$defs/card' },
        'x-grout': { field: 'repeat', label: 'deck.cards.label', order: 20 },
      },
    },
    $defs: {
      card: {
        type: 'object',
        required: ['term'],
        properties: {
          term: {
            type: 'string',
            'x-grout': { field: 'string', label: 'card.term.label', order: 10 },
          },
          source: {
            type: 'object',
            'x-grout': { field: 'group', label: 'card.source.label', order: 20 },
            properties: {
              cite: {
                type: 'string',
                'x-grout': { field: 'string', label: 'card.cite.label', order: 10 },
              },
            },
          },
        },
      },
    },
  };
}

/** @param {number} count @returns {object} */
const deckOf = (count) => ({
  cards: Array.from({ length: count }, (_, index) => ({ term: `term ${index}` })),
});

/**
 * Mount a form root, collecting every change it emits.
 *
 * The changes are what the reorder case asserts on. A rendered order can be right
 * while the value the studio would publish is wrong — the DOM is what an author
 * sees and the emitted array is what a learner gets, and only the second one is the
 * content.
 */
function mount(props) {
  /** @type {Array<{pointer: string, value: unknown}>} */
  const changes = [];
  const Harness = defineComponent({
    name: 'RepeatHarness',
    setup: () => () => h(FormRoot, { ...props, onChange: (change) => changes.push(change) }),
  });
  render(Harness);
  return { changes };
}

const group = () => document.querySelector('.wn-repeat');
const items = () => [...document.querySelectorAll('.wn-repeat__item')];
const controlsIn = (root) => [...root.querySelectorAll('button')];
const groupControls = () => controlsIn(group());

/** @param {Element} node @returns {string} */
const visibleText = (node) => node.textContent.replaceAll(/\s+/g, ' ').trim();

/** The text the accessible-name computation keeps: `aria-hidden` subtrees removed. */
function exposedText(node) {
  const copy = node.cloneNode(true);
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return copy.textContent.replaceAll(/\s+/g, ' ').trim();
}

/** @param {Element} node @returns {Promise<void>} */
async function click(node) {
  node.click();
  await nextTick();
  // A second turn: the confirmation moves focus after a `nextTick` of its own.
  await nextTick();
}

/** Two turns: a reorder writes, then the component moves focus. */
async function settle() {
  await nextTick();
  await nextTick();
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

/**
 * Move an item by keyboard from its grip: Space lifts, the keys move, Space drops.
 *
 * @param {Element} item
 * @param {string[]} keys
 */
async function keyboardMove(item, keys) {
  item.querySelector('.wn-repeat__grip').focus();
  await userEvent.keyboard(`{ }${keys.join('')}{ }`);
  await settle();
}

/** A card holding a repeat of its own: the nesting a reorder must keep to one level. */
function nestedDeckSchema() {
  const schema = deckSchema();
  schema.$defs.card.properties.hints = {
    type: 'array',
    items: {
      type: 'object',
      properties: { text: { type: 'string', 'x-grout': { field: 'string', label: 'hint.label' } } },
    },
    'x-grout': { field: 'repeat', label: 'hints.label', order: 30 },
  };
  return schema;
}

const nestedDeck = () => ({
  cards: [{ term: 'outer', hints: [{ text: 'first' }, { text: 'second' }] }, { term: 'other' }],
});

beforeEach(async () => {
  await page.viewport(WIDE.width, WIDE.height);
});

describe('a populated repeatable group', () => {
  it('renders one card per item before anything is asserted about their contents', () => {
    // ANTI-VACUITY, AND IT IS FIRST FOR A REASON. Every absence below — no second
    // control in the empty panel, no inner scroller, no icon-only control — is
    // satisfied by a group that rendered nothing at all.
    mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    expect(items()).toHaveLength(3);
    // And each card carries the item template's fields, at the item's own pointers.
    expect(items()[0].querySelectorAll('.wn-control').length).toBeGreaterThanOrEqual(2);
  });

  it('gives each item its own value rather than the first item’s', () => {
    // The composition property in one line: the adapter emits `/term` once, and the
    // three cards must read `/cards/0/term`, `/cards/1/term` and `/cards/2/term`.
    mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    const terms = items().map((item) => item.querySelector('.wn-control').value);
    expect(terms).toEqual(['term 0', 'term 1', 'term 2']);
  });

  it('renders a nested group on the sunken surface and a top-level one on the panel', () => {
    mount({ formSchema: deckSchema(), config: deckOf(1), ready: true });

    const groups = [...document.querySelectorAll('.wn-group')];
    expect(groups).toHaveLength(2);

    const nested = groups.filter((node) => node.classList.contains('wn-group--nested'));
    expect(nested).toHaveLength(1);
    expect(items()[0].contains(nested[0])).toBe(true);
  });
});

describe('a repeatable group with no items', () => {
  it('renders the empty line and the add control as the only control in the panel', () => {
    mount({ formSchema: deckSchema(), config: {}, ready: true });

    expect(group().querySelector('.wn-repeat__empty').textContent.trim()).not.toBe('');
    expect(items()).toEqual([]);

    // THE ONLY CONTROL. Not "an add control exists" — a panel with a heading, an
    // empty line and a stray disabled reorder control is the broken-form reading the
    // empty state exists to prevent.
    const anyControl = [...group().querySelectorAll('button, input, select, textarea')];
    expect(anyControl).toHaveLength(1);
    expect(anyControl[0].classList.contains('wn-repeat__add')).toBe(true);
  });
});

describe('zero, one, and many', () => {
  it('gives one item a grip and a remove cross and no move controls', () => {
    mount({ formSchema: deckSchema(), config: deckOf(1), ready: true });

    const row = items()[0];
    expect(row.querySelectorAll('.wn-repeat__grip')).toHaveLength(1);
    expect(row.querySelectorAll('.wn-repeat__remove')).toHaveLength(1);
    expect(group().querySelectorAll('.wn-repeat__move')).toHaveLength(0);
  });

  it('states the count in the header', () => {
    mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    // The count is in the header, so "many" is legible without counting.
    expect(group().querySelector('.wn-repeat__count').textContent).toContain('3');
  });
});

describe('reordering by keyboard from the grip', () => {
  it('swaps the emitted values rather than only the rendered order', async () => {
    const { changes } = mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    await keyboardMove(items()[0], ['{ArrowDown}']);

    // THE EMITTED VALUE, which is the content. A test that read the DOM alone would
    // pass on an implementation that reordered the cards and published the original
    // array.
    const last = changes.at(-1);
    expect(last.pointer).toBe('/cards');
    expect(last.value.map((card) => card.term)).toEqual(['term 1', 'term 0', 'term 2']);

    // And the document agrees, which is the second half rather than the whole.
    const terms = items().map((item) => item.querySelector('.wn-control').value);
    expect(terms).toEqual(['term 1', 'term 0', 'term 2']);
  });

  it('leaves focus on the moved item’s grip', async () => {
    mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    await keyboardMove(items()[0], ['{ArrowDown}', '{ArrowDown}']);

    expect(document.activeElement).toBe(items()[2].querySelector('.wn-repeat__grip'));
    expect(items()[2].querySelector('.wn-control').value).toBe('term 0');
  });

  it('carries an unsaved edit through the reorder', async () => {
    // The failure this catches is silent: an implementation that reordered the array
    // as the config supplied it would discard everything typed since the last
    // structural change, and the author would find out after publishing.
    const { changes } = mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });

    const typed = items()[0].querySelector('.wn-control');
    typed.value = 'edited';
    typed.dispatchEvent(new Event('input'));
    await nextTick();

    await keyboardMove(items()[0], ['{ArrowDown}']);

    expect(changes.at(-1).value.map((card) => card.term)).toEqual(['term 1', 'edited']);
  });

  it('names the item that moved when it announces the move', async () => {
    mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    await keyboardMove(items()[2], ['{ArrowUp}', '{ArrowUp}']);

    // The drop is the last thing said; the move before it named the same item.
    const live = group().querySelector('[aria-live]');
    expect(live.textContent).toBe('Dropped term 2 at position 1 of 3');
  });

  it('names the moved item at every step, not the one it displaced', async () => {
    mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    items()[2].querySelector('.wn-repeat__grip').focus();
    await userEvent.keyboard('{ }{ArrowUp}');
    await settle();

    expect(group().querySelector('[aria-live]').textContent).toBe('Moved term 2 to position 2 of 3');
    await userEvent.keyboard('{Escape}');
    await settle();
  });

  it('carries an unsaved edit through an upward drag and shows the new order', async () => {
    const { changes } = mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    const typed = items()[2].querySelector('.wn-control');
    typed.value = 'edited';
    typed.dispatchEvent(new Event('input'));
    await nextTick();

    await userEvent.dragAndDrop(items()[2].querySelector('.wn-repeat__grip'), items()[0].querySelector('.wn-repeat__grip'));
    await settle();

    expect(changes.at(-1).value.map((card) => card.term)).toEqual(['edited', 'term 0', 'term 1']);
    expect(items().map((item) => item.querySelector('.wn-control').value)).toEqual(['edited', 'term 0', 'term 1']);
  });

  it('shows the new order after a downward drag', async () => {
    const { changes } = mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    await userEvent.dragAndDrop(items()[0].querySelector('.wn-repeat__grip'), items()[1].querySelector('.wn-repeat__grip'));
    await settle();

    const order = changes.at(-1).value.map((card) => card.term);
    expect(order).not.toEqual(['term 0', 'term 1', 'term 2']);
    expect(items().map((item) => item.querySelector('.wn-control').value)).toEqual(order);
  });

  it('names a moved item by the title just typed into it', async () => {
    mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    const typed = items()[2].querySelector('.wn-control');
    typed.value = 'Paris';
    typed.dispatchEvent(new Event('input'));
    await nextTick();

    items()[2].querySelector('.wn-repeat__grip').focus();
    await userEvent.keyboard('{ }');
    await settle();
    expect(group().querySelector('[aria-live]').textContent).toBe('Picked up Paris, position 3 of 3');

    await userEvent.keyboard('{ArrowUp}');
    await settle();
    expect(group().querySelector('[aria-live]').textContent).toBe('Moved Paris to position 2 of 3');
    await userEvent.keyboard('{Escape}');
    await settle();
  });

  it('keeps the spoken text off the screen without the sortable list’s own stylesheet', async () => {
    // A strict content security policy refuses the stylesheet the sortable list injects
    // as an inline element, so the studio's own stylesheet has to hide the live region.
    // The library's own sheet is the one carrying its default ring colour; the
    // studio's sheet names the library's classes too, and must stay.
    const injected = [...document.querySelectorAll('style')].filter((style) =>
      style.textContent.includes('#1a73e8'),
    );
    expect(injected.length).toBeGreaterThan(0);
    for (const style of injected) style.remove();
    try {
      mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });
      await keyboardMove(items()[0], ['{ArrowDown}']);

      const live = group().querySelector('[aria-live]');
      expect(live.textContent).not.toBe('');
      const box = live.getBoundingClientRect();
      expect(box.width * box.height).toBeLessThanOrEqual(1);
    } finally {
      document.head.append(...injected);
    }
  });

  it('gives the sortable list’s own ring the accent colour', () => {
    mount({ formSchema: deckSchema(), config: deckOf(1), ready: true });

    const style = getComputedStyle(group());
    expect(style.getPropertyValue('--rozie-sortable-list-ring').trim()).toBe(
      style.getPropertyValue('--wn-accent').trim(),
    );
  });

  it('shows that an item is lifted, in the accent colour', async () => {
    mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });

    items()[0].querySelector('.wn-repeat__grip').focus();
    await userEvent.keyboard('{ }');
    await settle();

    const row = items()[0];
    const accent = getComputedStyle(group()).getPropertyValue('--wn-accent').trim();
    const probe = document.createElement('span');
    probe.style.color = accent;
    document.body.append(probe);
    expect(getComputedStyle(row).outlineStyle).not.toBe('none');
    expect(getComputedStyle(row).outlineColor).toBe(getComputedStyle(probe).color);
    probe.remove();

    await userEvent.keyboard('{Escape}');
    await settle();
    expect(getComputedStyle(items()[0]).outlineStyle).toBe('none');
  });

  it('drops a lifted item where it is when focus leaves the grips', async () => {
    const { changes } = mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    items()[0].querySelector('.wn-repeat__grip').focus();
    await userEvent.keyboard('{ }{ArrowDown}');
    await settle();
    // Away to a field, then to another row's grip, whose arrow key must not move the
    // item lifted earlier.
    await userEvent.click(items()[2].querySelector('.wn-control'));
    await settle();
    expect(group().querySelector('[aria-live]').textContent).toBe('Dropped term 0 at position 2 of 3');
    expect(group().querySelector('.rozie-sortable-item-lifted')).toBeNull();

    items()[2].querySelector('.wn-repeat__grip').focus();
    await userEvent.keyboard('{ArrowDown}');
    await settle();

    const writes = changes.filter((change) => change.pointer === '/cards');
    expect(writes.at(-1).value.map((card) => card.term)).toEqual(['term 1', 'term 0', 'term 2']);
    expect(document.activeElement).toBe(items()[2].querySelector('.wn-repeat__grip'));
  });

  it('lifts an item on a click that did not come from a mouse, as a screen reader sends', async () => {
    const { changes } = mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    const grip = items()[0].querySelector('.wn-repeat__grip');
    grip.focus();
    // A screen reader in browse mode turns Space or Enter on a button into a click
    // with no pointer behind it: `detail` is 0.
    grip.click();
    await settle();
    expect(group().querySelector('.rozie-sortable-item-lifted')).not.toBeNull();

    await userEvent.keyboard('{ArrowDown}{ }');
    await settle();
    expect(changes.at(-1).value.map((card) => card.term)).toEqual(['term 1', 'term 0', 'term 2']);
  });

  it('does not lift on a mouse click, which is the start of a drag', async () => {
    mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });

    await userEvent.click(items()[0].querySelector('.wn-repeat__grip'));
    await settle();

    expect(group().querySelector('.rozie-sortable-item-lifted')).toBeNull();
  });

  it('names the item by its title when Escape puts it back', async () => {
    mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    items()[0].querySelector('.wn-repeat__grip').focus();
    await userEvent.keyboard('{ }{ArrowDown}{Escape}');
    await settle();

    expect(group().querySelector('[aria-live]').textContent).toBe(
      'Cancelled. term 0 is back at position 1 of 3',
    );
  });

  it('ignores the click a browser makes from a Space press it has already lifted on', async () => {
    // Firefox can fire a button's click from Space's keyup even when the list cancelled
    // the keydown; that click has no pointer behind it, like a screen reader's.
    mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });

    const grip = items()[0].querySelector('.wn-repeat__grip');
    grip.focus();
    grip.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    grip.click();
    grip.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true }));
    await settle();

    expect(group().querySelector('.rozie-sortable-item-lifted')).not.toBeNull();
    await userEvent.keyboard('{Escape}');
    await settle();
  });

  it('puts the item back on Escape', async () => {
    const { changes } = mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });

    items()[0].querySelector('.wn-repeat__grip').focus();
    await userEvent.keyboard('{ }{ArrowDown}{Escape}');
    await settle();

    // The move is written while the item is lifted, so the content is right at every
    // moment; Escape writes the original order back.
    const writes = changes.filter((change) => change.pointer === '/cards');
    expect(writes.at(-1).value.map((card) => card.term)).toEqual(['term 0', 'term 1']);
    expect(items()[0].querySelector('.wn-control').value).toBe('term 0');
  });

  it('types a space into a field rather than picking the row up', async () => {
    const { changes } = mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });

    const input = items()[0].querySelector('.wn-control');
    input.focus();
    await userEvent.keyboard('{ }{ArrowDown}{ }');
    await settle();

    expect(input.value).toBe('term 0  ');
    expect(changes.filter((change) => change.pointer === '/cards')).toEqual([]);
  });

  it('reorders a nested repeat’s items and leaves the outer items alone', async () => {
    const { changes } = mount({ formSchema: nestedDeckSchema(), config: nestedDeck(), ready: true });

    const outer = items().find((item) => item.querySelector('.wn-repeat'));
    const inner = [...outer.querySelectorAll('.wn-repeat .wn-repeat__item')];
    await keyboardMove(inner[0], ['{ArrowDown}']);

    const last = changes.at(-1);
    expect(last.pointer).toBe('/cards/0/hints');
    expect(last.value.map((hint) => hint.text)).toEqual(['second', 'first']);
  });
});

describe('a group with twenty items', () => {
  it('introduces no inner scroll container anywhere between its root and the cards', () => {
    mount({ formSchema: deckSchema(), config: deckOf(20), ready: true });

    expect(items()).toHaveLength(20);

    // EVERY element on the path, not just the group root. A scroller added to the
    // list, or to a wrapper somebody introduces later, is the same defect.
    const path = [group(), ...group().querySelectorAll('*')].filter(
      (node) => !items().some((item) => item.contains(node) && item !== node),
    );
    expect(path.length).toBeGreaterThan(3);

    const scrolling = path
      .filter((node) => node.scrollHeight > node.clientHeight + 1)
      .map((node) => `${node.tagName.toLowerCase()}.${node.className} ${node.scrollHeight}`);
    expect(scrolling).toEqual([]);
  });
});

describe('removing an item that holds a value', () => {
  const populated = { formSchema: deckSchema(), config: deckOf(2), ready: true };

  it('asks the question and moves focus to the confirm', async () => {
    mount(populated);

    const remove = items()[0].querySelector('.wn-repeat__remove');
    await click(remove);

    const confirm = items()[0].querySelector('.wn-repeat__confirm');
    expect(confirm).not.toBeNull();
    expect(visibleText(confirm.querySelector('.wn-repeat__confirm-question'))).not.toBe('');
    expect(document.activeElement).toBe(confirm.querySelector('.wn-button--danger'));
    // Nothing was removed by asking.
    expect(items()).toHaveLength(2);
  });

  it('cancels on the escape key and returns focus to the control that opened it', async () => {
    mount(populated);

    await click(items()[0].querySelector('.wn-repeat__remove'));
    document.activeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await nextTick();
    await nextTick();

    expect(items()[0].querySelector('.wn-repeat__confirm')).toBeNull();
    expect(items()).toHaveLength(2);
    expect(document.activeElement).toBe(items()[0].querySelector('.wn-repeat__remove'));
  });

  it('removes the item when the confirm is activated', async () => {
    const { changes } = mount(populated);

    await click(items()[0].querySelector('.wn-repeat__remove'));
    await click(items()[0].querySelector('.wn-button--danger'));

    expect(items()).toHaveLength(1);
    expect(changes.at(-1).value.map((card) => card.term)).toEqual(['term 1']);
  });
});

describe('removing an item that holds nothing', () => {
  it('removes it on the first activation with no confirmation', async () => {
    // Confirming the deletion of nothing is friction with no protective value, and
    // an author who pressed Add and changed their mind is the commonest case there
    // is.
    const { changes } = mount({ formSchema: deckSchema(), config: { cards: [{}] }, ready: true });

    expect(items()).toHaveLength(1);
    await click(items()[0].querySelector('.wn-repeat__remove'));

    expect(document.querySelector('.wn-repeat__confirm')).toBeNull();
    expect(items()).toEqual([]);
    expect(changes.at(-1).value).toEqual([]);
  });

  it('still confirms for an item holding only a false boolean', async () => {
    // The complement, and the one a falsy test gets wrong. `false` is a value an
    // author chose; `needs-attention.js` makes the same distinction from the other
    // side.
    mount({
      formSchema: deckSchema(),
      config: { cards: [{ term: '', starred: false }] },
      ready: true,
    });

    await click(items()[0].querySelector('.wn-repeat__remove'));

    expect(document.querySelector('.wn-repeat__confirm')).not.toBeNull();
    expect(items()).toHaveLength(1);
  });
});

describe('every control in the group', () => {
  it('has an accessible name equal to its visible text, or a catalog name when icon-only', () => {
    mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });

    const controls = groupControls();
    expect(controls.length).toBeGreaterThanOrEqual(5);

    // The two icon-only controls, the grip and the remove cross, are named from the
    // catalog after the row they act on. The cross shows the same words as a tooltip.
    const iconOnly = controls.filter(
      (button) =>
        button.classList.contains('wn-repeat__grip') || button.classList.contains('wn-repeat__remove'),
    );
    expect(iconOnly.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Reorder term 0',
      'Remove term 0',
      'Reorder term 1',
      'Remove term 1',
    ]);
    for (const button of iconOnly) expect(exposedText(button)).toBe('');
    const crosses = iconOnly.filter((button) => button.classList.contains('wn-repeat__remove'));
    for (const cross of crosses) expect(cross.title).toBe(cross.getAttribute('aria-label'));

    // Every other control: nothing overrides the name, and the contents the
    // computation keeps are the contents a reader sees.
    const labelled = controls.filter((button) => !iconOnly.includes(button));
    const overridden = labelled
      .filter(
        (button) =>
          button.hasAttribute('aria-label') ||
          button.hasAttribute('aria-labelledby') ||
          button.hasAttribute('title'),
      )
      .map(visibleText);
    expect(overridden).toEqual([]);
    const mismatched = labelled
      .filter((button) => exposedText(button) === '' || exposedText(button) !== visibleText(button))
      .map((button) => `${button.className}: "${visibleText(button)}"`);
    expect(mismatched).toEqual([]);
  });

  it('describes the grip with the keyboard instructions', async () => {
    mount({ formSchema: deckSchema(), config: deckOf(1), ready: true });
    // The sortable list mints the instructions' id once it has mounted.
    await settle();

    const grip = items()[0].querySelector('.wn-repeat__grip');
    const described = document.getElementById(grip.getAttribute('aria-describedby'));
    // The catalog's words, not the sortable list's own English default.
    expect(described.textContent).toBe(
      'Press Space or Enter to pick up, and again to drop. Use the up and down arrow keys to move, Home and End to jump to the start or end, and Escape to cancel.',
    );
  });

  it('names an untitled row’s controls by its number', () => {
    mount({ formSchema: deckSchema(), config: { cards: [{ term: 'a' }, {}] }, ready: true });

    expect(items()[1].querySelector('.wn-repeat__grip').getAttribute('aria-label')).toBe(
      'Reorder Item 2',
    );
  });
});

describe('adding an item', () => {
  it('appends one and renders its fields empty', async () => {
    const { changes } = mount({ formSchema: deckSchema(), config: deckOf(1), ready: true });

    await click(document.querySelector('.wn-repeat__add'));

    expect(items()).toHaveLength(2);
    expect(changes.at(-1).pointer).toBe('/cards');
    expect(changes.at(-1).value).toHaveLength(2);
    expect(items()[1].querySelector('.wn-control').value).toBe('');
  });
});

describe('an asset field inside a repeatable group', () => {
  it('tells the picker what it accepts and its absolute pointer', async () => {
    const schema = {
      type: 'object',
      properties: {
        cards: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              image: {
                type: 'object',
                required: ['src', 'alt'],
                properties: {
                  src: { type: 'string', 'x-grout': { field: 'url', label: 'card.image.src' } },
                  alt: { type: 'string', 'x-grout': { field: 'string', label: 'card.image.alt' } },
                },
                'x-grout': {
                  field: 'asset-ref',
                  label: 'card.image.label',
                  order: 10,
                  accept: ['image/*'],
                },
              },
            },
          },
          'x-grout': { field: 'repeat', label: 'deck.cards.label', order: 10 },
        },
      },
    };
    const calls = [];
    const { changes } = mount({
      formSchema: schema,
      config: { cards: [{}, {}] },
      ready: true,
      pickAsset: async (request) => {
        calls.push(request);
        return calls.length === 1
          ? { outcome: 'cancelled' }
          : { outcome: 'chosen', asset: { src: 'https://x.test/b.svg', alt: 'A boat' } };
      },
    });

    expect(items()).toHaveLength(2);
    await click(items()[1].querySelector('.wn-asset-ref__pick'));

    expect(calls).toEqual([{ accept: ['image/*'], kind: 'image', pointer: '/cards/1/image' }]);
    expect(changes).toEqual([]);

    // A chosen file is written at the item's own asset, whole.
    await click(items()[1].querySelector('.wn-asset-ref__pick'));
    await expect.poll(() => changes.length).toBe(1);
    expect(changes[0]).toEqual({
      pointer: '/cards/1/image',
      value: { src: 'https://x.test/b.svg', alt: 'A boat' },
    });
  });
});

/**
 * A deck whose cards are big enough for the list layout: a string `id` ahead of a
 * markdown-inline `front` (which titles the row), and a markdown `back`.
 *
 * @returns {object}
 */
function bigDeckSchema() {
  return {
    type: 'object',
    properties: {
      cards: {
        type: 'array',
        items: {
          type: 'object',
          required: ['front'],
          properties: {
            id: { type: 'string', 'x-grout': { field: 'string', label: 'card.id.label', order: 10 } },
            front: {
              type: 'string',
              minLength: 1,
              'x-grout': { field: 'markdown-inline', label: 'card.front.label', order: 20 },
            },
            back: { type: 'string', 'x-grout': { field: 'markdown', label: 'card.back.label', order: 30 } },
          },
        },
        'x-grout': { field: 'repeat', label: 'deck.cards.label', order: 10 },
      },
    },
  };
}

/** Eight cards; the first front holds markdown and the sixth is blank. */
const bigDeckOf = (count = 8) => ({
  cards: Array.from({ length: count }, (_, index) => ({
    id: `c${index}`,
    front: index === 0 ? '**light**' : index === 5 ? '' : `front ${index}`,
    back: '',
  })),
});

const picks = () => [...document.querySelectorAll('.wn-repeat__pick')];
const shownItems = () => items().filter((item) => !item.hidden);
/** The index row holding a pick: its grip and the pick itself. */
const pickRow = (pick) => pick.closest('.wn-repeat__index-row');
const currentPick = () => picks().findIndex((pick) => pick.getAttribute('aria-current') === 'true');

describe('the list layout', () => {
  const big = (count) => ({ formSchema: bigDeckSchema(), config: bigDeckOf(count), ready: true });

  it('renders one pick per item and shows only the selected item', () => {
    mount(big());

    expect(picks()).toHaveLength(8);
    expect(items()).toHaveLength(8);
    expect(shownItems()).toHaveLength(1);
    expect(currentPick()).toBe(0);
    expect(shownItems()[0].dataset.wnItem).toBe('0');
  });

  it('titles rows from the front, as plain text', () => {
    mount(big());

    expect(visibleText(picks()[0])).toContain('light');
    expect(visibleText(picks()[0])).not.toContain('*');
    expect(visibleText(picks()[1])).toContain('front 1');
    expect(visibleText(picks()[5])).toContain('Untitled');
  });

  it('shows the item position in the form heading', async () => {
    mount(big());

    await click(picks()[3]);

    expect(currentPick()).toBe(3);
    expect(shownItems()).toHaveLength(1);
    expect(visibleText(shownItems()[0].querySelector('.wn-repeat__item-title'))).toContain('4 of 8');
  });

  it('selects and focuses a new item on add', async () => {
    mount(big());

    await click(group().querySelector('.wn-repeat__add'));

    expect(picks()).toHaveLength(9);
    expect(currentPick()).toBe(8);
    expect(shownItems()[0].contains(document.activeElement)).toBe(true);
  });

  it('gives each row a grip and the card no move controls', () => {
    mount(big(3));

    expect(picks().map((pick) => pickRow(pick).querySelectorAll('.wn-repeat__grip').length)).toEqual([1, 1, 1]);
    expect(group().querySelectorAll('.wn-repeat__move')).toHaveLength(0);
    expect(shownItems()[0].querySelector('.wn-repeat__item-header .wn-repeat__remove')).not.toBeNull();
  });

  it('keeps a moved item selected and focus on its grip', async () => {
    const { changes } = mount(big());
    await click(picks()[3]);

    await keyboardMove(pickRow(picks()[3]), ['{ArrowUp}']);

    expect(changes.at(-1).value.map((card) => card.id).slice(0, 4)).toEqual(['c0', 'c1', 'c3', 'c2']);
    expect(currentPick()).toBe(2);
    expect(visibleText(picks()[2])).toContain('front 3');
    expect(shownItems()[0].querySelector('.wn-control').value).toBe('c3');
    expect(document.activeElement).toBe(pickRow(picks()[2]).querySelector('.wn-repeat__grip'));
  });

  it('shows the rows in their new order after an upward drag', async () => {
    const { changes } = mount(big(3));
    await click(picks()[1]);

    await userEvent.dragAndDrop(
      pickRow(picks()[1]).querySelector('.wn-repeat__grip'),
      pickRow(picks()[0]).querySelector('.wn-repeat__grip'),
    );
    await settle();

    expect(changes.at(-1).value.map((card) => card.id)).toEqual(['c1', 'c0', 'c2']);
    // The rows on screen, in document order, say the same as the content.
    expect(picks().map((pick) => visibleText(pick))).toEqual(['1front 1', '2light', '3front 2']);
    expect(currentPick()).toBe(0);
  });

  it('opens a hidden item when a field in it is focused from outside the editor', async () => {
    // The gallery's Missing links and the editor's problem list call `focusField` with
    // no reveal of their own.
    mount(big());

    const outcome = focusField('/cards/4/front');
    expect(outcome.outcome).toBe('control');
    expect(items()[4].contains(document.activeElement)).toBe(true);
    await settle();
    expect(currentPick()).toBe(4);
    expect(shownItems()).toEqual([items()[4]]);
  });

  it('keeps the same item selected when another item moves past it', async () => {
    mount(big());
    await click(picks()[2]);

    await keyboardMove(pickRow(picks()[0]), ['{ArrowDown}', '{ArrowDown}', '{ArrowDown}']);

    expect(currentPick()).toBe(1);
    expect(visibleText(picks()[1])).toContain('front 2');
    expect(shownItems()[0].querySelector('.wn-control').value).toBe('c2');
  });

  it('selects the neighbour after a remove', async () => {
    mount({ formSchema: bigDeckSchema(), config: { cards: [{}, { front: 'b' }, { front: 'c' }] }, ready: true });

    // The first card is empty, so Remove takes it at once.
    await click(shownItems()[0].querySelector('.wn-repeat__remove'));

    expect(picks()).toHaveLength(2);
    expect(currentPick()).toBe(0);
    expect(visibleText(picks()[0])).toContain('b');
    expect(document.activeElement).toBe(picks()[0]);
  });

  it('selects the new last item after removing the last', async () => {
    mount({ formSchema: bigDeckSchema(), config: { cards: [{ front: 'a' }, {}] }, ready: true });
    await click(picks()[1]);

    await click(shownItems()[0].querySelector('.wn-repeat__remove'));

    expect(picks()).toHaveLength(1);
    expect(currentPick()).toBe(0);
  });

  it('shows the empty line and focuses Add after removing the only item', async () => {
    mount({ formSchema: bigDeckSchema(), config: { cards: [{}] }, ready: true });

    await click(shownItems()[0].querySelector('.wn-repeat__remove'));

    expect(picks()).toHaveLength(0);
    expect(group().querySelector('.wn-repeat__empty')).not.toBeNull();
    expect(document.activeElement).toBe(group().querySelector('.wn-repeat__add'));
  });

  it('marks a row whose hidden item has an error after a publish attempt', async () => {
    // The embedder's validator, which is what puts a verdict on a field at all.
    const validateField = (pointer, value) =>
      pointer.endsWith('/front') && (value === undefined || value === '') ? 'Front is required.' : null;
    mount({ ...big(), validateField });

    document.querySelector('form').requestSubmit();
    await nextTick();
    await nextTick();

    const marker = picks()[5].querySelector('.wn-repeat__pick-attention');
    expect(marker).not.toBeNull();
    expect(visibleText(marker)).toBe('Needs attention');
    expect(picks()[1].querySelector('.wn-repeat__pick-attention')).toBeNull();
  });

  it('moves a row’s error marker with the item when it is reordered', async () => {
    const validateField = (pointer, value) =>
      pointer.endsWith('/front') && (value === undefined || value === '') ? 'Front is required.' : null;
    mount({ ...big(), validateField });
    document.querySelector('form').requestSubmit();
    await nextTick();

    await keyboardMove(pickRow(picks()[5]), ['{ArrowUp}']);

    const marked = picks()
      .map((pick, index) => (pick.querySelector('.wn-repeat__pick-attention') ? index : -1))
      .filter((index) => index >= 0);
    expect(marked).toEqual([4]);
  });

  it('shifts error markers down when an earlier item is removed', async () => {
    const validateField = (pointer, value) =>
      pointer.endsWith('/front') && (value === undefined || value === '') ? 'Front is required.' : null;
    const config = { cards: [{}, { front: 'b' }, { front: '' }] };
    mount({ formSchema: bigDeckSchema(), config, ready: true, validateField });
    document.querySelector('form').requestSubmit();
    await nextTick();

    // The first card is empty, so Remove takes it at once.
    await click(shownItems()[0].querySelector('.wn-repeat__remove'));

    const marked = picks()
      .map((pick, index) => (pick.querySelector('.wn-repeat__pick-attention') ? index : -1))
      .filter((index) => index >= 0);
    expect(marked).toEqual([1]);
  });

  it('drops a removed item’s error, so the next publish is not refused for it', async () => {
    const validateField = (pointer, value) =>
      pointer.endsWith('/front') && (value === undefined || value === '') ? 'Front is required.' : null;
    const onSubmit = [];
    mount({
      formSchema: bigDeckSchema(),
      config: { cards: [{ front: 'a' }, { front: '', back: 'x' }] },
      ready: true,
      validateField,
      onSubmit: (event) => onSubmit.push(event),
    });
    document.querySelector('form').requestSubmit();
    await nextTick();
    await click(picks()[1]);

    // Card 2 holds a value, so Remove asks first.
    await click(shownItems()[0].querySelector('.wn-repeat__remove'));
    await click(shownItems()[0].querySelector('.wn-button--danger'));

    expect(picks()).toHaveLength(1);
    expect(picks()[0].querySelector('.wn-repeat__pick-attention')).toBeNull();
  });

  it('forgets a half-asked removal when another item is picked', async () => {
    mount(big());
    await click(shownItems()[0].querySelector('.wn-repeat__remove'));
    expect(shownItems()[0].querySelector('.wn-repeat__confirm')).not.toBeNull();

    await click(picks()[3]);
    await click(picks()[0]);

    expect(shownItems()[0].querySelector('.wn-repeat__confirm')).toBeNull();
  });

  it('introduces no inner scroll container', () => {
    mount(big(20));

    const scrolling = [group(), ...group().querySelectorAll('*')]
      .filter((node) => node.scrollHeight > node.clientHeight + 1)
      .filter((node) => !node.matches('textarea, input, .wn-control'))
      .map((node) => `${node.tagName.toLowerCase()}.${node.className}`);
    expect(scrolling).toEqual([]);
  });

  it('gives every control an accessible name equal to its visible text, grips excepted', () => {
    mount(big(3));

    const controls = [...group().querySelectorAll('button')].filter(
      (button) => !button.closest('.wn-repeat__item > :not(.wn-repeat__item-header)'),
    );
    const grips = controls.filter((button) => button.classList.contains('wn-repeat__grip'));
    expect(grips.map((grip) => grip.getAttribute('aria-label'))).toEqual([
      'Reorder light',
      'Reorder front 1',
      'Reorder front 2',
    ]);
    const labelled = controls.filter((button) => !grips.includes(button));
    expect(labelled.length).toBeGreaterThan(5);
    for (const control of labelled) {
      expect(control.hasAttribute('aria-label')).toBe(false);
      expect(exposedText(control)).toBe(visibleText(control));
      expect(visibleText(control)).not.toBe('');
    }
  });
});

describe('compact rows', () => {
  /** Distractor words: one string field per item. @returns {object} */
  const wordsSchema = () => ({
    type: 'object',
    properties: {
      words: {
        type: 'array',
        items: {
          type: 'object',
          properties: { word: { type: 'string', 'x-grout': { field: 'string', label: 'word.label' } } },
        },
        'x-grout': { field: 'repeat', label: 'words.label' },
      },
    },
  });

  /** @param {Element} a @param {Element} b */
  const sameLine = (a, b) => {
    const box = b.getBoundingClientRect();
    const middle = box.top + box.height / 2;
    const line = a.getBoundingClientRect();
    return middle >= line.top && middle <= line.bottom;
  };

  it('puts the grip, a one-field item and the remove cross on one line, cross at the far right', () => {
    mount({ formSchema: wordsSchema(), config: { words: [{ word: 'a' }, { word: 'b' }, { word: 'c' }] }, ready: true });

    expect(picks()).toHaveLength(0);
    const row = items()[1];
    const input = row.querySelector('.wn-control');
    const grip = row.querySelector('.wn-repeat__grip');
    const cross = row.querySelector('.wn-repeat__remove');
    expect(input.getBoundingClientRect().height).toBeGreaterThan(0);
    expect(sameLine(input, grip)).toBe(true);
    expect(sameLine(input, cross)).toBe(true);
    expect(grip.getBoundingClientRect().right).toBeLessThanOrEqual(input.getBoundingClientRect().left);
    expect(cross.getBoundingClientRect().left).toBeGreaterThanOrEqual(input.getBoundingClientRect().right);
    // Far right: nothing in the row sits further along than the cross.
    const rowRight = row.getBoundingClientRect().right;
    expect(rowRight - cross.getBoundingClientRect().right).toBeLessThan(24);
  });

  it('keeps a several-field item on one line with its grip and cross', () => {
    mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });

    const row = items()[0];
    const fields = row.querySelector('.wn-repeat__row-fields');
    expect(sameLine(fields, row.querySelector('.wn-repeat__grip'))).toBe(true);
    expect(sameLine(fields, row.querySelector('.wn-repeat__remove'))).toBe(true);
  });

  it('centres the grip and cross on a several-field item rather than pinning them to its foot', () => {
    mount({ formSchema: deckSchema(), config: deckOf(1), ready: true });

    const row = items()[0];
    const fields = row.querySelector('.wn-repeat__row-fields').getBoundingClientRect();
    const middle = fields.top + fields.height / 2;
    for (const control of [row.querySelector('.wn-repeat__grip'), row.querySelector('.wn-repeat__remove')]) {
      const box = control.getBoundingClientRect();
      expect(Math.abs(box.top + box.height / 2 - middle)).toBeLessThan(4);
    }
  });

  it('paints the remove cross in the danger colour', () => {
    mount({ formSchema: wordsSchema(), config: { words: [{ word: 'a' }] }, ready: true });

    const cross = items()[0].querySelector('.wn-repeat__remove');
    const danger = getComputedStyle(group()).getPropertyValue('--wn-danger').trim();
    expect(danger).not.toBe('');
    const probe = document.createElement('span');
    probe.style.color = danger;
    document.body.append(probe);
    expect(getComputedStyle(cross).color).toBe(getComputedStyle(probe).color);
    probe.remove();
  });

  it('asks about a held value on a line of its own under the row', async () => {
    mount({ formSchema: wordsSchema(), config: { words: [{ word: 'a' }, { word: 'b' }] }, ready: true });

    const row = items()[0];
    await click(row.querySelector('.wn-repeat__remove'));

    const confirm = row.querySelector('.wn-repeat__confirm');
    expect(confirm).not.toBeNull();
    expect(confirm.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      row.querySelector('.wn-control').getBoundingClientRect().bottom,
    );
  });

  it('marks a listed group so a stylesheet can tell the layouts apart', () => {
    mount({ formSchema: bigDeckSchema(), config: bigDeckOf(2), ready: true });

    expect(group().classList.contains('wn-repeat--list')).toBe(true);
  });

  it('keeps a gap between compact rows', () => {
    mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });

    const [first, second] = items().map((item) => item.getBoundingClientRect());
    expect(second.top - first.bottom).toBeGreaterThan(0);
  });

  it('shows the item number on the row', () => {
    mount({ formSchema: wordsSchema(), config: { words: [{ word: 'a' }, { word: 'b' }] }, ready: true });

    expect(visibleText(items()[1].querySelector('.wn-repeat__row-pos'))).toBe('2');
  });
});

describe('a boolean field', () => {
  /** One boolean with a description. @returns {object} */
  const flagSchema = () => ({
    type: 'object',
    properties: {
      correct: {
        type: 'boolean',
        'x-grout': { field: 'boolean', label: 'flag.label', description: 'flag.description' },
      },
    },
  });

  it('draws the box at its own size, beside its label on one line', () => {
    mount({ formSchema: flagSchema(), config: { correct: true }, ready: true });

    const box = document.querySelector('.wn-control--checkbox').getBoundingClientRect();
    const label = document.querySelector('.wn-field__label').getBoundingClientRect();
    expect(box.width).toBeLessThan(32);
    expect(box.right).toBeLessThanOrEqual(label.left);
    const middle = box.top + box.height / 2;
    expect(middle).toBeGreaterThanOrEqual(label.top);
    expect(middle).toBeLessThanOrEqual(label.bottom);
  });

  it('keeps its description under the label, not under the box', () => {
    mount({ formSchema: flagSchema(), config: { correct: true }, ready: true });

    const label = document.querySelector('.wn-field__label').getBoundingClientRect();
    const description = document.querySelector('.wn-field__description').getBoundingClientRect();
    expect(description.top).toBeGreaterThanOrEqual(label.bottom);
    expect(Math.abs(description.left - label.left)).toBeLessThan(2);
  });
});

describe('a problem with the list as a whole', () => {
  const SENTENCE = 'Mark exactly one.';

  /** Mount with a list problem that the test can replace, as a second Save does. */
  function mountWith(listErrors) {
    const held = ref(listErrors);
    const Harness = defineComponent({
      setup: () => () =>
        h(FormRoot, { formSchema: deckSchema(), config: deckOf(2), ready: true, listErrors: held.value }),
    });
    render(Harness);
    return held;
  }
  const shown = () => group().querySelector('.wn-repeat__error');
  const described = () =>
    (group().getAttribute('aria-describedby') ?? '')
      .split(' ')
      .filter(Boolean)
      .map((id) => document.getElementById(id).textContent.trim());

  it('is shown under the heading, read with the group, and marks no item', async () => {
    mountWith({ '/cards': SENTENCE });
    await nextTick();
    expect(visibleText(shown())).toBe(SENTENCE);
    expect(described()).toEqual([SENTENCE]);
    expect(group().classList.contains('wn-repeat--invalid')).toBe(true);
    expect(document.querySelector('.wn-field--invalid, .wn-repeat__pick-attention')).toBeNull();
  });

  it('does not move the items sideways', async () => {
    const held = mountWith({});
    await nextTick();
    const left = () => items()[0].getBoundingClientRect().left;
    const before = left();
    held.value = { '/cards': SENTENCE };
    await nextTick();
    expect(shown()).not.toBeNull();
    expect(left()).toBe(before);
  });

  it('shows nothing when the problem is somewhere else', async () => {
    mountWith({ '/cards/0/term': SENTENCE });
    await nextTick();
    expect(shown()).toBeNull();
    expect(group().hasAttribute('aria-describedby')).toBe(false);
  });

  it('follows the embedder: the next Save may find another, or none', async () => {
    const held = mountWith({ '/cards': SENTENCE });
    await nextTick();
    held.value = { '/cards': 'Add a card.' };
    await nextTick();
    expect(visibleText(shown())).toBe('Add a card.');
    held.value = {};
    await nextTick();
    expect(shown()).toBeNull();
  });

  it('never stops a submit: the host asks again each time', async () => {
    const submits = [];
    const Harness = defineComponent({
      setup: () => () =>
        h(FormRoot, {
          formSchema: deckSchema(),
          config: deckOf(1),
          ready: true,
          listErrors: { '/cards': SENTENCE },
          publish: async (sent) => submits.push(sent),
        }),
    });
    render(Harness);
    document.querySelector('form').requestSubmit();
    await nextTick();
    await nextTick();
    expect(submits).toHaveLength(1);
  });
});
