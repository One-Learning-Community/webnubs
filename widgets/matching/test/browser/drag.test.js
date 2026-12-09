// webnubs-matching by drag and drop: a second interface over the same slot selects. A drop
// writes a select's value and fires its change, so every effect here is the keyboard's effect.
// Mouse drags go through Playwright's real mouse (`userEvent.dragAndDrop`); touch drags are
// synthesised `PointerEvent`s with `pointerType: 'touch'`, because Playwright has no touch-move
// API.

import { afterEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import {
  LIVE_SELECTOR,
  PAIRS,
  check,
  entryOf,
  mount,
  one,
  pick,
  recordingHost,
  settle,
  slots as blanks,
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
  test('a bank answer dropped on a slot is the same as choosing it', async () => {
    const host = recordingHost();
    const element = await mount(PAIRS);
    await userEvent.dragAndDrop(chip(element, 'Paris'), slot(element, 0));
    await settle(element);
    expect(blanks(element)[0].value).toBe(String(entryOf(element, 'Paris')));
    expect(host.announcements).toEqual(['Dragging Paris.', 'Paris placed in item 1.']);
    expect(host.events.map((event) => event.verb)).toEqual(['attempt.started']);
    expect(host.writes.length).toBeGreaterThan(0);
    expect(chip(element, 'Paris').hasAttribute('data-used')).toBe(true);
  });

  test('a placed answer dragged by its grip to another slot moves there', async () => {
    const host = recordingHost();
    const element = await mount(PAIRS);
    await pick(element, 0, entryOf(element, 'Paris'));
    await userEvent.dragAndDrop(grip(element, 0), slot(element, 1));
    await settle(element);
    expect(blanks(element).map((select) => select.value)).toEqual([
      '',
      String(entryOf(element, 'Paris')),
      '',
    ]);
    expect(host.announcements.at(-1)).toBe('Paris moved from item 1 to item 2.');
  });

  test('a placed answer dragged back to the bank empties its slot', async () => {
    const host = recordingHost();
    const element = await mount(PAIRS);
    await pick(element, 1, entryOf(element, 'Rome'));
    await userEvent.dragAndDrop(grip(element, 1), one(element, '.bank'));
    await settle(element);
    expect(blanks(element)[1].value).toBe('');
    expect(host.announcements.at(-1)).toBe('Rome removed from item 2.');
    expect(chip(element, 'Rome').hasAttribute('data-used')).toBe(false);
  });
});

describe('dragging by touch', () => {
  test('a bank answer dropped on a slot is placed', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    await touchDrag(element, chip(element, 'Rome'), slot(element, 1));
    expect(blanks(element)[1].value).toBe(String(entryOf(element, 'Rome')));
  });
});

describe('what does not drag', () => {
  test('a press that moves less than 4 px does nothing', async () => {
    const host = recordingHost();
    const element = await mount(PAIRS);
    const target = chip(element, 'Paris');
    const at = center(target);
    pointer(target, 'pointerdown', at);
    pointer(target, 'pointermove', { x: at.x + 2, y: at.y + 1 });
    pointer(target, 'pointerup', at);
    await settle(element);
    expect(host.announcements).toEqual([]);
    expect(blanks(element).map((select) => select.value)).toEqual(['', '', '']);
    expect(ghost(element)).toBeNull();
  });

  test('an answer dropped back on its own slot is a cancel, not a change', async () => {
    const host = recordingHost();
    const element = await mount(PAIRS);
    await pick(element, 0, entryOf(element, 'Paris'));
    await touchDrag(element, grip(element, 0), slot(element, 0));
    expect(host.announcements.slice(1)).toEqual(['Dragging Paris.', 'Paris returned.']);
    expect(blanks(element)[0].value).toBe(String(entryOf(element, 'Paris')));
  });

  test('an answer dropped on nothing returns', async () => {
    const host = recordingHost();
    const element = await mount(PAIRS, { reducedMotion: true });
    await touchDrag(element, chip(element, 'Paris'), one(element, '.check'));
    expect(host.announcements).toEqual(['Dragging Paris.', 'Paris returned.']);
    expect(blanks(element).map((select) => select.value)).toEqual(['', '', '']);
  });

  test('a used answer does not drag, and nothing drags once checked', async () => {
    const host = recordingHost();
    const element = await mount(PAIRS);
    await pick(element, 0, entryOf(element, 'Paris'));
    await touchDrag(element, chip(element, 'Paris'), slot(element, 1));
    expect(blanks(element)[1].value).toBe('');
    await check(element);
    expect(grip(element, 0)).toBeNull();
    const before = host.announcements.length;
    await touchDrag(element, chip(element, 'Rome'), slot(element, 1));
    expect(host.announcements.length).toBe(before);
    expect(blanks(element)[1].value).toBe('');
  });
});

describe('cancelling', () => {
  test('Escape cancels a drag in progress and removes the ghost', async () => {
    const host = recordingHost();
    const element = await mount(PAIRS, { reducedMotion: true });
    startDrag(chip(element, 'Paris'));
    expect(ghost(element)).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle(element);
    expect(ghost(element)).toBeNull();
    expect(host.announcements).toEqual(['Dragging Paris.', 'Paris returned.']);
  });

  test('with reducedMotion a cancel removes the ghost at once', async () => {
    recordingHost();
    const element = await mount(PAIRS, { reducedMotion: true });
    const target = chip(element, 'Paris');
    const at = startDrag(target);
    pointer(target, 'pointerup', { x: at.x + 20, y: at.y + 400 });
    expect(ghost(element)).toBeNull();
  });

  test('without reducedMotion the returning ghost is removed within its limit', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    const target = chip(element, 'Paris');
    const at = startDrag(target);
    pointer(target, 'pointercancel', at);
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(ghost(element)).toBeNull();
    expect(target.hasAttribute('data-dragging')).toBe(false);
  });

  test('disconnecting mid-drag leaves no ghost and no listener behind', async () => {
    const host = recordingHost();
    const element = await mount(PAIRS);
    startDrag(chip(element, 'Paris'));
    element.remove();
    expect(ghost(element)).toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(host.announcements).toEqual(['Dragging Paris.']);
  });
});

describe('lost pointer capture', () => {
  test('a press whose capture is lost does not block the next drag', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    const target = chip(element, 'Paris');
    pointer(target, 'pointerdown', center(target));
    pointer(target, 'lostpointercapture', center(target));
    await touchDrag(element, chip(element, 'Rome'), slot(element, 1));
    expect(blanks(element)[1].value).toBe(String(entryOf(element, 'Rome')));
  });

  test('a started drag whose capture is lost cancels and removes its ghost', async () => {
    const host = recordingHost();
    const element = await mount(PAIRS, { reducedMotion: true });
    const target = chip(element, 'Paris');
    const at = startDrag(target);
    pointer(target, 'lostpointercapture', at);
    expect(ghost(element)).toBeNull();
    expect(host.announcements).toEqual(['Dragging Paris.', 'Paris returned.']);
    await touchDrag(element, chip(element, 'Rome'), slot(element, 1));
    expect(blanks(element)[1].value).toBe(String(entryOf(element, 'Rome')));
  });
});

describe('scrolling while dragging', () => {
  test('a touch drag held near the bottom edge scrolls the page, and stops when it ends', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    const spacer = document.createElement('div');
    spacer.style.height = '3000px';
    document.body.append(spacer);
    try {
      const target = chip(element, 'Paris');
      const at = startDrag(target);
      pointer(target, 'pointermove', { x: at.x, y: window.innerHeight - 4 });
      await new Promise((resolve) => setTimeout(resolve, 200));
      const scrolled = window.scrollY;
      expect(scrolled).toBeGreaterThan(0);
      pointer(target, 'pointerup', { x: at.x, y: window.innerHeight - 4 });
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(window.scrollY).toBe(scrolled);
    } finally {
      spacer.remove();
      window.scrollTo(0, 0);
    }
  });
});

describe('the markup drag adds', () => {
  test('a filled slot has a grip: hidden, empty, not focusable, on the select’s line', async () => {
    recordingHost();
    const element = await mount(PAIRS);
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

  test('bank answers carry their entry, and no live region exists', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    const entries = [...element.renderRoot.querySelectorAll('.bank li')].map((item) =>
      Number(item.dataset.entry),
    );
    expect([...entries].sort()).toEqual([0, 1, 2, 3]);
    expect(element.renderRoot.querySelector(LIVE_SELECTOR)).toBeNull();
  });

  test('a drag and a keyboard choice leave the same record and the same telemetry', async () => {
    const dragged = recordingHost();
    const first = await mount(PAIRS);
    await userEvent.dragAndDrop(chip(first, 'Paris'), slot(first, 0));
    await settle(first);
    await check(first);
    const byDrag = { record: dragged.writes.at(-1), events: dragged.events };
    teardown();

    const chosen = recordingHost();
    const second = await mount(PAIRS);
    await pick(second, 0, entryOf(second, 'Paris'));
    await check(second);
    expect(chosen.writes.at(-1)).toEqual(byDrag.record);
    expect(chosen.events).toEqual(byDrag.events);
  });
});

describe('review follow-ups', () => {
  test('a drag fires a change that does not leave the shadow root, as a native one does not', async () => {
    recordingHost();
    const element = await mount(PAIRS);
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

  test('an answer dropped anywhere on a row, such as its prompt, goes into that row', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    const prompt = element.renderRoot.querySelectorAll('.prompt')[1];
    await touchDrag(element, chip(element, 'Rome'), prompt);
    expect(blanks(element)[1].value).toBe(String(entryOf(element, 'Rome')));
  });

  test('dragging still works after the element is moved in the page', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    element.remove();
    document.body.append(element);
    await settle(element);
    await touchDrag(element, chip(element, 'Paris'), slot(element, 0));
    expect(blanks(element)[0].value).toBe(String(entryOf(element, 'Paris')));
  });
});
