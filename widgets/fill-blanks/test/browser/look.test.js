// The shared look (widget polish, 2026-12-14): boxed blanks, the bank tray of chips with grips,
// result statuses with icons, and the shared buttons. Behaviour is the other files'.
import { afterEach, describe, expect, test } from 'vitest';
import {
  BANK,
  VALID,
  blanks,
  check,
  entryOf,
  mount,
  one,
  pick,
  recordingHost,
  teardown,
  type,
  wait,
} from './fixture.js';

afterEach(teardown);

const all = (element, selector) => [...element.renderRoot.querySelectorAll(selector)];

describe('typed blanks', () => {
  test('are boxes, dashed while empty, then success or danger with a status after checking', async () => {
    recordingHost();
    const element = await mount(VALID);
    const [first, second] = blanks(element);
    expect(first.classList.contains('wn-blank')).toBe(true);
    expect(first.classList.contains('is-empty')).toBe(true);
    expect(getComputedStyle(first).borderTopStyle).toBe('dashed');
    expect(one(element, '.check').classList.contains('wn-btn--primary')).toBe(true);

    await type(element, 0, 'Paris');
    await type(element, 1, 'Thames');
    expect(blanks(element)[0].classList.contains('is-empty')).toBe(false);
    await check(element);
    await wait(250);
    expect(blanks(element)[0].classList.contains('is-correct')).toBe(true);
    expect(blanks(element)[1].classList.contains('is-incorrect')).toBe(true);
    expect(getComputedStyle(blanks(element)[0]).borderTopColor).toBe('rgb(3, 88, 124)');
    const [right, wrong] = all(element, '.mark');
    expect(right.classList.contains('wn-status--success')).toBe(true);
    expect(wrong.classList.contains('wn-status--danger')).toBe(true);
    expect(right.querySelector('svg.wn-icon')).not.toBeNull();
    expect(wrong.querySelector('svg.wn-icon')).not.toBeNull();
    const retry = one(element, '.retry');
    expect(retry.classList.contains('wn-btn--secondary')).toBe(true);
    expect(retry.querySelector('svg.wn-icon')).not.toBeNull();
    void second;
  });
});

describe('the word bank', () => {
  test('is a tray of chips with grips; a used chip is dashed and still says so', async () => {
    recordingHost();
    const element = await mount(BANK);
    expect(one(element, '.bank').classList.contains('wn-bank')).toBe(true);
    const chips = all(element, '.bank li');
    expect(chips.every((chip) => chip.classList.contains('wn-chip'))).toBe(true);
    expect(chips.every((chip) => chip.querySelector('.wn-chip__grip svg.wn-icon'))).toBe(true);
    expect(one(element, '.slot').classList.contains('wn-slot')).toBe(true);
    expect(one(element, '.slot').classList.contains('is-empty')).toBe(true);
    expect(one(element, '.slot svg.wn-icon')).not.toBeNull();

    await pick(element, 0, entryOf(element, 'Paris'));
    const used = all(element, '.bank li').find((chip) => chip.dataset.word === 'Paris');
    expect(used.classList.contains('is-used')).toBe(true);
    expect(used.textContent).toMatch(/used/);
    expect(one(element, '.slot').classList.contains('is-filled')).toBe(true);
    expect(one(element, '.slot .grip svg.wn-icon')).not.toBeNull();
  });
});
