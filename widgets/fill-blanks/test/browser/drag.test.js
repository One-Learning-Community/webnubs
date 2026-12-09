// webnubs-fill-blanks' word bank by drag and drop: a second interface over the same selects. A drop
// writes a select's value and fires its change, so every effect here is the keyboard's effect.
// Mouse drags go through Playwright's real mouse (`userEvent.dragAndDrop`); touch drags are
// synthesised `PointerEvent`s with `pointerType: 'touch'`, because Playwright has no touch-move
// API.

import { afterEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import {
  BANK,
  LIVE_SELECTOR,
  blanks,
  check,
  entryOf,
  mount,
  one,
  pick,
  recordingHost,
  settle,
  teardown,
} from './fixture.js';

afterEach(teardown);

const chip = (element, word) =>
  [...element.renderRoot.querySelectorAll('.bank li[data-entry]')].find(
    (item) => item.dataset.word === word,
  );
const slot = (element, index) => blanks(element)[index].closest('.slot');
const grip = (element, index) => slot(element, index).querySelector('.grip');
const ghost = (element) => element.renderRoot.querySelector('[data-drag-ghost]');

function center(target) {
  const box = target.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

function pointer(target, type, { x, y }) {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      composed: true,
      cancelable: true,
      pointerId: 7,
      pointerType: 'touch',
      isPrimary: true,
      button: type === 'pointermove' ? -1 : 0,
      clientX: x,
      clientY: y,
    }),
  );
}

/** Press on `from`, move past the threshold, move onto `to`, and lift there. */
async function touchDrag(element, from, to) {
  const start = center(from);
  const end = center(to);
  pointer(from, 'pointerdown', start);
  pointer(from, 'pointermove', { x: start.x + 10, y: start.y + 10 });
  pointer(from, 'pointermove', end);
  pointer(from, 'pointerup', end);
  await settle(element);
}

/** Press on a chip and move past the threshold, leaving the drag in progress. */
function startDrag(from) {
  const start = center(from);
  pointer(from, 'pointerdown', start);
  pointer(from, 'pointermove', { x: start.x + 20, y: start.y });
  return start;
}

describe('dragging with a mouse', () => {
  test('a bank word dropped on a blank is the same as choosing it', async () => {
    const host = recordingHost();
    const element = await mount(BANK);
    await userEvent.dragAndDrop(chip(element, 'Paris'), slot(element, 0));
    await settle(element);
    expect(blanks(element)[0].value).toBe(String(entryOf(element, 'Paris')));
    expect(host.announcements).toEqual(['Dragging Paris.', 'Paris placed in blank 1.']);
    expect(host.events.map((event) => event.verb)).toEqual(['attempt.started']);
    expect(host.writes.length).toBeGreaterThan(0);
    expect(chip(element, 'Paris').hasAttribute('data-used')).toBe(true);
  });

  test('a placed word dragged by its grip to another blank moves there', async () => {
    const host = recordingHost();
    const element = await mount(BANK);
    await pick(element, 0, entryOf(element, 'Paris'));
    await userEvent.dragAndDrop(grip(element, 0), slot(element, 1));
    await settle(element);
    expect(blanks(element).map((select) => select.value)).toEqual([
      '',
      String(entryOf(element, 'Paris')),
    ]);
    expect(host.announcements.at(-1)).toBe('Paris moved from blank 1 to blank 2.');
  });

  test('a placed word dragged back to the bank empties its blank', async () => {
    const host = recordingHost();
    const element = await mount(BANK);
    await pick(element, 1, entryOf(element, 'Seine'));
    await userEvent.dragAndDrop(grip(element, 1), one(element, '.bank'));
    await settle(element);
    expect(blanks(element)[1].value).toBe('');
    expect(host.announcements.at(-1)).toBe('Seine removed from blank 2.');
    expect(chip(element, 'Seine').hasAttribute('data-used')).toBe(false);
  });
});

describe('dragging by touch', () => {
  test('a bank word dropped on a blank is placed', async () => {
    recordingHost();
    const element = await mount(BANK);
    await touchDrag(element, chip(element, 'Seine'), slot(element, 1));
    expect(blanks(element)[1].value).toBe(String(entryOf(element, 'Seine')));
  });
});

describe('what does not drag', () => {
  test('a press that moves less than 4 px does nothing', async () => {
    const host = recordingHost();
    const element = await mount(BANK);
    const target = chip(element, 'Paris');
    const at = center(target);
    pointer(target, 'pointerdown', at);
    pointer(target, 'pointermove', { x: at.x + 2, y: at.y + 1 });
    pointer(target, 'pointerup', at);
    await settle(element);
    expect(host.announcements).toEqual([]);
    expect(blanks(element).map((select) => select.value)).toEqual(['', '']);
    expect(ghost(element)).toBeNull();
  });

  test('a word dropped back on its own blank is a cancel, not a change', async () => {
    const host = recordingHost();
    const element = await mount(BANK);
    await pick(element, 0, entryOf(element, 'Paris'));
    await touchDrag(element, grip(element, 0), slot(element, 0));
    expect(host.announcements.slice(1)).toEqual(['Dragging Paris.', 'Paris returned.']);
    expect(blanks(element)[0].value).toBe(String(entryOf(element, 'Paris')));
  });

  test('a word dropped on nothing returns', async () => {
    const host = recordingHost();
    const element = await mount(BANK, { reducedMotion: true });
    await touchDrag(element, chip(element, 'Paris'), one(element, '.check'));
    expect(host.announcements).toEqual(['Dragging Paris.', 'Paris returned.']);
    expect(blanks(element).map((select) => select.value)).toEqual(['', '']);
  });

  test('a used word does not drag, and nothing drags once checked', async () => {
    const host = recordingHost();
    const element = await mount(BANK);
    await pick(element, 0, entryOf(element, 'Paris'));
    await touchDrag(element, chip(element, 'Paris'), slot(element, 1));
    expect(blanks(element)[1].value).toBe('');
    await check(element);
    expect(grip(element, 0)).toBeNull();
    const before = host.announcements.length;
    await touchDrag(element, chip(element, 'Seine'), slot(element, 1));
    expect(host.announcements.length).toBe(before);
    expect(blanks(element)[1].value).toBe('');
  });
});

describe('cancelling', () => {
  test('Escape cancels a drag in progress and removes the ghost', async () => {
    const host = recordingHost();
    const element = await mount(BANK, { reducedMotion: true });
    startDrag(chip(element, 'Paris'));
    expect(ghost(element)).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle(element);
    expect(ghost(element)).toBeNull();
    expect(host.announcements).toEqual(['Dragging Paris.', 'Paris returned.']);
  });

  test('with reducedMotion a cancel removes the ghost at once', async () => {
    recordingHost();
    const element = await mount(BANK, { reducedMotion: true });
    const target = chip(element, 'Paris');
    const at = startDrag(target);
    pointer(target, 'pointerup', { x: at.x + 20, y: at.y + 400 });
    expect(ghost(element)).toBeNull();
  });

  test('without reducedMotion the returning ghost is removed within its limit', async () => {
    recordingHost();
    const element = await mount(BANK);
    const target = chip(element, 'Paris');
    const at = startDrag(target);
    pointer(target, 'pointercancel', at);
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(ghost(element)).toBeNull();
    expect(target.hasAttribute('data-dragging')).toBe(false);
  });

  test('disconnecting mid-drag leaves no ghost and no listener behind', async () => {
    const host = recordingHost();
    const element = await mount(BANK);
    startDrag(chip(element, 'Paris'));
    element.remove();
    expect(ghost(element)).toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(host.announcements).toEqual(['Dragging Paris.']);
  });
});

describe('the markup drag adds', () => {
  test('a filled blank has a grip: hidden, empty, not focusable, on the select’s line', async () => {
    recordingHost();
    const element = await mount(BANK);
    expect(grip(element, 0)).toBeNull();
    await pick(element, 0, entryOf(element, 'Paris'));
    const handle = grip(element, 0);
    expect(handle.getAttribute('aria-hidden')).toBe('true');
    expect(handle.textContent).toBe('');
    expect(handle.tabIndex).toBe(-1);
    const g = handle.getBoundingClientRect();
    const s = blanks(element)[0].getBoundingClientRect();
    expect(g.width).toBeGreaterThan(0);
    expect(Math.abs(g.top + g.height / 2 - (s.top + s.height / 2))).toBeLessThan(s.height / 2);
    expect(g.right).toBeLessThanOrEqual(s.left + 1);
  });

  test('bank words carry their entry, and no live region exists', async () => {
    recordingHost();
    const element = await mount(BANK);
    const entries = [...element.renderRoot.querySelectorAll('.bank li')].map((item) =>
      Number(item.dataset.entry),
    );
    expect([...entries].sort()).toEqual([0, 1, 2]);
    expect(element.renderRoot.querySelector(LIVE_SELECTOR)).toBeNull();
  });

  test('the typed presentation renders no grips and no draggable words', async () => {
    recordingHost();
    const element = await mount({ passage: 'A {{b}} c' });
    expect(element.renderRoot.querySelector('.grip, [data-entry]')).toBeNull();
  });
});

describe('review follow-ups', () => {
  test('a drag fires a change that does not leave the shadow root, as a native one does not', async () => {
    recordingHost();
    const element = await mount(BANK);
    const seen = [];
    const listener = (event) => seen.push(event.type);
    document.addEventListener('change', listener);
    try {
      await touchDrag(element, chip(element, 'Paris'), slot(element, 0));
      expect(blanks(element)[0].value).toBe(String(entryOf(element, 'Paris')));
      expect(seen).toEqual([]);
    } finally {
      document.removeEventListener('change', listener);
    }
  });

  test('dragging still works after the element is moved in the page', async () => {
    recordingHost();
    const element = await mount(BANK);
    element.remove();
    document.body.append(element);
    await settle(element);
    await touchDrag(element, chip(element, 'Paris'), slot(element, 0));
    expect(blanks(element)[0].value).toBe(String(entryOf(element, 'Paris')));
  });
});
