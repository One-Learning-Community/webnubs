// The shared look (widget polish, 2026-12-14): a labelled bank tray of chips with grips, then a
// match table (term, slot, result) that folds to one column on a narrow page.
import { afterEach, describe, expect, test } from 'vitest';
import {
  PAIRS,
  check,
  entryOf,
  mount,
  one,
  pick,
  recordingHost,
  settle,
  slots,
  teardown,
  text,
  wait,
} from './fixture.js';

afterEach(teardown);

const all = (element, selector) => [...element.renderRoot.querySelectorAll(selector)];
const LONG = {
  pairs: [
    { prompt: 'DNS', answer: 'Turns a site’s name into the address of the server that hosts it' },
    { prompt: 'HTTP', answer: 'The language browser and server use to ask for and send pages' },
  ],
};

describe('the bank', () => {
  test('is a labelled tray of chips with grips', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    expect(one(element, '.bank').classList.contains('wn-bank')).toBe(true);
    expect(one(element, '.bank-hint').textContent.trim()).toBe(text('bank.hint'));
    const chips = all(element, '.bank li');
    expect(chips.every((chip) => chip.classList.contains('wn-chip'))).toBe(true);
    expect(chips.every((chip) => chip.querySelector('.wn-chip__grip svg.wn-icon'))).toBe(true);
    await pick(element, 0, entryOf(element, 'Paris'));
    const used = all(element, '.bank li').find((chip) => chip.dataset.word === 'Paris');
    expect(used.classList.contains('is-used')).toBe(true);
  });
});

describe('the match table', () => {
  test('puts each slot in a shared slot box, then a status after checking', async () => {
    recordingHost();
    const element = await mount(PAIRS);
    element.style.display = 'block';
    element.style.inlineSize = '800px';
    await settle(element);
    const slot = (i) => slots(element)[i].parentElement;
    expect(slot(0).classList.contains('wn-slot')).toBe(true);
    expect(slot(0).classList.contains('is-empty')).toBe(true);
    expect(one(element, '.check').classList.contains('wn-btn--primary')).toBe(true);
    await pick(element, 0, entryOf(element, 'Paris'));
    await pick(element, 1, entryOf(element, 'Oslo'));
    expect(slot(0).classList.contains('is-filled')).toBe(true);
    await check(element);
    await wait(250);
    expect(slot(0).classList.contains('is-correct')).toBe(true);
    expect(slot(1).classList.contains('is-incorrect')).toBe(true);
    expect(getComputedStyle(slots(element)[0]).borderTopColor).toBe('rgb(3, 88, 124)');
    const [right, wrong] = all(element, '.mark');
    expect(right.classList.contains('wn-status--success')).toBe(true);
    expect(wrong.classList.contains('wn-status--danger')).toBe(true);
    expect(right.querySelector('svg.wn-icon')).not.toBeNull();
    // The term, its slot and its result share one line on a wide page.
    const term = all(element, '.prompt')[0].getBoundingClientRect();
    const box = slots(element)[0].getBoundingClientRect();
    expect(box.left).toBeGreaterThan(term.right - 1);
    expect(Math.abs(box.top - term.top)).toBeLessThan(box.height);
  });

  test('folds to one column at 320px: the slot under its term, nothing overflowing', async () => {
    recordingHost();
    const element = await mount(LONG);
    element.style.display = 'block';
    element.style.inlineSize = '320px';
    await settle(element);
    await wait(50);
    const root = one(element, '.root') ?? element.renderRoot.firstElementChild;
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    for (const chip of all(element, '.bank li')) {
      expect(chip.getBoundingClientRect().right).toBeLessThanOrEqual(
        element.getBoundingClientRect().right + 1,
      );
    }
    const term = all(element, '.prompt')[0].getBoundingClientRect();
    const box = slots(element)[0].getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(term.bottom - 1);
  });

  test('keeps a usable width when its parent shrinks to fit its content', async () => {
    // Inline-size containment, which the fold's container query needs, makes the content
    // count for nothing in the widget's intrinsic width: in a flex row or an inline-block
    // the widget collapsed to a sliver (review, 2026-12-15).
    recordingHost();
    const element = await mount(LONG);
    for (const display of ['flex', 'inline-block']) {
      const parent = document.createElement('div');
      parent.style.display = display;
      element.before(parent);
      parent.append(element);
      await settle(element);
      await wait(50);
      expect(
        one(element, '.activity').getBoundingClientRect().width,
        `inside display: ${display}`,
      ).toBeGreaterThanOrEqual(250);
      parent.before(element);
      parent.remove();
    }
  });
});
