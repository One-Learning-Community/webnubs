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
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-vue';
import { defineComponent, h, nextTick } from 'vue';
import { FormRoot } from '../src/components.js';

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
  it('renders both reorder controls disabled with one item', () => {
    mount({ formSchema: deckSchema(), config: deckOf(1), ready: true });

    const reorder = controlsIn(items()[0]).filter((button) =>
      button.classList.contains('wn-repeat__control'),
    );
    // Move up, move down, remove — all three present.
    expect(reorder).toHaveLength(3);
    expect(reorder[0].disabled).toBe(true);
    expect(reorder[1].disabled).toBe(true);
  });

  it('gives the one-item control set the same measured width as the two-item one', async () => {
    // The reflow property, measured. A control set that grew when a second item
    // appeared would move Remove sideways under somebody's pointer — which is how a
    // person deletes the item they were trying to reorder.
    mount({ formSchema: deckSchema(), config: deckOf(1), ready: true });
    const alone = items()[0].querySelector('.wn-repeat__item-controls').getBoundingClientRect();

    document.body.replaceChildren();
    mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });
    await nextTick();
    const paired = items()[0].querySelector('.wn-repeat__item-controls').getBoundingClientRect();

    expect(alone.width).toBeGreaterThan(0);
    expect(paired.width).toBe(alone.width);
  });

  it('disables move-up on the first item and move-down on the last, and states the count', () => {
    mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    const reorderOf = (item) =>
      controlsIn(item).filter((button) => button.classList.contains('wn-repeat__control'));

    const [first, middle, last] = items().map(reorderOf);

    expect([first[0].disabled, first[1].disabled]).toEqual([true, false]);
    expect([middle[0].disabled, middle[1].disabled]).toEqual([false, false]);
    expect([last[0].disabled, last[1].disabled]).toEqual([false, true]);

    // The count is in the header, so "many" is legible without counting.
    expect(group().querySelector('.wn-repeat__count').textContent).toContain('3');
  });
});

describe('reordering by control', () => {
  it('swaps the emitted values rather than only the rendered order', async () => {
    const { changes } = mount({ formSchema: deckSchema(), config: deckOf(3), ready: true });

    const moveDown = controlsIn(items()[0])[1];
    expect(moveDown.disabled).toBe(false);
    await click(moveDown);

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

  it('carries an unsaved edit through the reorder', async () => {
    // The failure this catches is silent: an implementation that reordered the array
    // as the config supplied it would discard everything typed since the last
    // structural change, and the author would find out after publishing.
    const { changes } = mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });

    const typed = items()[0].querySelector('.wn-control');
    typed.value = 'edited';
    typed.dispatchEvent(new Event('input'));
    await nextTick();

    await click(controlsIn(items()[0])[1]);

    expect(changes.at(-1).value.map((card) => card.term)).toEqual(['term 1', 'edited']);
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
  it('has an accessible name equal to its visible text', () => {
    mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });

    const controls = groupControls();
    expect(controls.length).toBeGreaterThanOrEqual(7);

    // Half one: nothing overrides the name, so the computation is the contents.
    const overridden = controls
      .filter(
        (button) =>
          button.hasAttribute('aria-label') ||
          button.hasAttribute('aria-labelledby') ||
          button.hasAttribute('title'),
      )
      .map(visibleText);
    expect(overridden).toEqual([]);

    // Half two: the contents the computation keeps are the contents a reader sees,
    // which is false for an icon-only control and true only when the glyph is
    // accompanied by visible text.
    const mismatched = controls
      .filter((button) => exposedText(button) === '' || exposedText(button) !== visibleText(button))
      .map((button) => `${button.className}: "${visibleText(button)}"`);
    expect(mismatched).toEqual([]);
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
                type: 'string',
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
    mount({
      formSchema: schema,
      config: { cards: [{ image: '' }, { image: '' }] },
      ready: true,
      pickAsset: async (request) => {
        calls.push(request);
        return { outcome: 'cancelled' };
      },
    });

    expect(items()).toHaveLength(2);
    await click(items()[1].querySelector('.wn-asset-ref__pick'));

    expect(calls).toEqual([{ accept: ['image/*'], kind: 'image', pointer: '/cards/1/image' }]);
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

  it('keeps a moved item selected and focus on a move control', async () => {
    mount(big());
    await click(picks()[3]);

    await click(shownItems()[0].querySelectorAll('.wn-repeat__control')[0]);

    expect(currentPick()).toBe(2);
    expect(visibleText(picks()[2])).toContain('front 3');
    const focused = document.activeElement;
    expect(focused.classList.contains('wn-repeat__control')).toBe(true);
    expect(shownItems()[0].contains(focused)).toBe(true);
  });

  it('keeps focus on a move control when the item reaches the top', async () => {
    mount(big());
    await click(picks()[1]);

    await click(shownItems()[0].querySelectorAll('.wn-repeat__control')[0]);

    expect(currentPick()).toBe(0);
    expect(document.activeElement.disabled).toBe(false);
    expect(shownItems()[0].contains(document.activeElement)).toBe(true);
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
    await click(picks()[5]);

    await click(shownItems()[0].querySelectorAll('.wn-repeat__move')[0]);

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

  it('gives every control an accessible name equal to its visible text', () => {
    mount(big(3));

    const controls = [...group().querySelectorAll('button')].filter(
      (button) => !button.closest('.wn-repeat__item > :not(.wn-repeat__item-header)'),
    );
    expect(controls.length).toBeGreaterThan(5);
    for (const control of controls) {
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

  it('puts a one-field item and its controls on one line at a wide viewport', () => {
    mount({ formSchema: wordsSchema(), config: { words: [{ word: 'a' }, { word: 'b' }, { word: 'c' }] }, ready: true });

    expect(picks()).toHaveLength(0);
    const row = items()[1];
    const input = row.querySelector('.wn-control').getBoundingClientRect();
    const remove = row.querySelector('.wn-repeat__remove').getBoundingClientRect();
    expect(input.height).toBeGreaterThan(0);
    // The control's middle falls inside the input's vertical extent: same line.
    const middle = remove.top + remove.height / 2;
    expect(middle).toBeGreaterThanOrEqual(input.top);
    expect(middle).toBeLessThanOrEqual(input.bottom);
  });

  it('gives a several-field item the full width and puts its controls under it', () => {
    // Three short fields beside three labelled buttons squeeze every input to nothing in
    // a narrow form, so a row only shares its line with the controls when it has one field.
    mount({ formSchema: deckSchema(), config: deckOf(2), ready: true });

    const row = items()[0];
    const fields = row.querySelector('.wn-repeat__row-fields').getBoundingClientRect();
    const controls = row.querySelector('.wn-repeat__item-controls').getBoundingClientRect();
    expect(controls.top).toBeGreaterThanOrEqual(fields.bottom);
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
