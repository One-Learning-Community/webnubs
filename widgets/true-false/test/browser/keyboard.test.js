// The single-answer radio semantics of the mounted nub, against real focus in a real browser
// (A11Y-013, A11Y-015, A11Y-016, A11Y-017).
//
// The module is `@webnubs/widget-base/keys-single`, unit-tested there, and the MCQ's own
// `keyboard.test.js` grades it against a bare fixture. This file grades the other half: that the nub
// wires it to the options it renders, that the stop sits on the chosen option, and that
// movement never selects. Keys are dispatched on the focused option as the MCQ's test does;
// Tab and Space go through `userEvent`, because the tab order and the activation key are
// properties of the live engine.

import { afterEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import {
  VALID,
  checkedStates,
  choose,
  mount,
  one,
  options,
  recordingHost,
  settle,
  teardown,
} from './fixture.js';

const TRUE = 0;
const FALSE = 1;

const outside = [];

afterEach(() => {
  for (const node of outside.splice(0)) node.remove();
  teardown();
});

/** A real tab stop placed before the nub, so a Tab into the nub can be traversed. */
function stopBefore(element) {
  const before = document.createElement('button');
  before.type = 'button';
  before.textContent = 'before';
  element.before(before);
  outside.push(before);
  return before;
}

/** The element that holds focus inside the nub's root. */
const focused = (element) => element.shadowRoot.activeElement;

/** The options in the tab order. */
const stops = (element) => options(element).filter((option) => option.tabIndex === 0);

/**
 * @param {Element} target
 * @param {string} key
 */
function press(target, key) {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  target.dispatchEvent(event);
  return event;
}

describe('one tab stop (A11Y-013)', () => {
  test('exactly one option is in the tab order: True, when nothing is chosen', async () => {
    recordingHost();
    const element = await mount(VALID);
    expect(stops(element)).toEqual([options(element)[TRUE]]);
    expect(options(element).map((option) => option.tabIndex)).toEqual([0, -1]);
  });

  test('the stop sits on the chosen option', async () => {
    recordingHost();
    const element = await mount(VALID);
    await choose(element, FALSE);
    element.shadowRoot.activeElement?.blur();
    await settle(element);
    expect(stops(element)).toEqual([options(element)[FALSE]]);
  });

  test('a restored choice carries the stop', async () => {
    recordingHost({
      stored: {
        stateVersion: 1,
        payload: { attempt: 1, response: false, checked: false, best: null },
      },
    });
    const element = await mount(VALID);
    expect(stops(element)).toEqual([options(element)[FALSE]]);
  });

  test('Try again after choosing False puts focus on True, the reset stop', async () => {
    // The stop resets to True when the new attempt clears the choice, and the focus move that
    // Try again asks for lands on the stop as it is AFTER that reset, not before it.
    recordingHost();
    const element = await mount(VALID);
    await choose(element, FALSE);
    one(element, '.check').click();
    await settle(element);
    one(element, '.retry').click();
    await settle(element);
    expect(checkedStates(element)).toEqual(['false', 'false']);
    expect(focused(element)).toBe(options(element)[TRUE]);
    expect(stops(element)).toEqual([options(element)[TRUE]]);
  });

  test('Tab enters the group at one option and leaves it at the next control', async () => {
    recordingHost();
    const element = await mount(VALID);
    stopBefore(element).focus();

    await userEvent.tab();
    expect(focused(element)).toBe(options(element)[TRUE]);

    await userEvent.tab();
    expect(focused(element)).toBe(one(element, '.check'));
  });
});

describe('movement wraps, and does not select (A11Y-015, A11Y-016, A11Y-017)', () => {
  for (const key of ['ArrowDown', 'ArrowRight']) {
    test(`${key} moves forward and wraps from False to True`, async () => {
      const host = recordingHost();
      const element = await mount(VALID);
      options(element)[TRUE].focus();

      expect(press(options(element)[TRUE], key).defaultPrevented).toBe(true);
      expect(focused(element)).toBe(options(element)[FALSE]);

      press(options(element)[FALSE], key);
      expect(focused(element)).toBe(options(element)[TRUE]);
      expect(stops(element)).toEqual([options(element)[TRUE]]);

      await settle(element);
      expect(checkedStates(element)).toEqual(['false', 'false']);
      expect(host.events).toEqual([]);
      expect(host.writes).toEqual([]);
    });
  }

  for (const key of ['ArrowUp', 'ArrowLeft']) {
    test(`${key} moves backward and wraps from True to False`, async () => {
      const host = recordingHost();
      const element = await mount(VALID);
      options(element)[TRUE].focus();

      expect(press(options(element)[TRUE], key).defaultPrevented).toBe(true);
      expect(focused(element)).toBe(options(element)[FALSE]);
      expect(stops(element)).toEqual([options(element)[FALSE]]);

      press(options(element)[FALSE], key);
      expect(focused(element)).toBe(options(element)[TRUE]);

      await settle(element);
      expect(checkedStates(element)).toEqual(['false', 'false']);
      expect(host.events).toEqual([]);
    });
  }

  test('Home goes to True and End goes to False', async () => {
    recordingHost();
    const element = await mount(VALID);
    options(element)[TRUE].focus();

    expect(press(options(element)[TRUE], 'End').defaultPrevented).toBe(true);
    expect(focused(element)).toBe(options(element)[FALSE]);

    expect(press(options(element)[FALSE], 'Home').defaultPrevented).toBe(true);
    expect(focused(element)).toBe(options(element)[TRUE]);
  });
});

describe('selection', () => {
  test('Space selects the focused option', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    options(element)[TRUE].focus();
    press(options(element)[TRUE], 'ArrowDown');

    await userEvent.keyboard(' ');
    await settle(element);

    expect(checkedStates(element)).toEqual(['false', 'true']);
    expect(host.events).toEqual([{ verb: 'attempt.started', payload: {} }]);
  });

  test('a click selects, and choosing the chosen option again leaves it chosen', async () => {
    recordingHost();
    const element = await mount(VALID);
    await choose(element, TRUE);
    expect(checkedStates(element)).toEqual(['true', 'false']);
    await choose(element, TRUE);
    expect(checkedStates(element)).toEqual(['true', 'false']);
  });
});
