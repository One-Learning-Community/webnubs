// The two keyboard patterns, against real focus in a real browser.
//
// WHY THIS FILE EARNS THE BROWSER COST. Every claim here is about the tab order and about
// which element actually holds focus, and both are properties of a live engine. An
// approximation would report that `focus()` was called, which is not the same fact: an
// element removed from the tab order, hidden, or disabled takes no focus from a call, and the
// difference between "the module asked" and "the learner is there" is the whole of `A11Y-013`
// and `A11Y-014`. The `keyboard-multiple` tab traversal in particular cannot be simulated —
// it asserts what the browser's own sequential navigation does across a shadow boundary.
//
// THE FIXTURE IS BARE ON PURPOSE. The option group is built here from real focusable controls
// rather than by mounting the widget. Wiring these modules into the element and the
// integration run come later; testing against a bare fixture is what keeps this file
// independent of both, and it is also what proves the modules do not depend on the widget's
// markup — they are handed an ordered list and own nothing else.
//
// The document is composed as DOM and never as markup, per the repository-wide ban that
// `packages/eslint-config` enforces.

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { attachMultipleAnswerKeys } from '@webnubs/widget-base/keys-multiple';
import { attachSingleAnswerKeys } from '@webnubs/widget-base/keys-single';

/** The six keys `A11Y-015`, `A11Y-016` and `A11Y-017` give the single-answer group. */
const FORWARD = Object.freeze(['ArrowDown', 'ArrowRight']);
const BACKWARD = Object.freeze(['ArrowUp', 'ArrowLeft']);
const NAVIGATION_KEYS = Object.freeze([...FORWARD, ...BACKWARD, 'Home', 'End']);
const ACTIVATION_KEY = ' ';

let mounted = null;

/**
 * A group of real focusable controls inside an open shadow root, with a tab stop either side.
 *
 * The two outside controls are what make "the whole group is one stop" and "every option is
 * its own stop" assertable by traversal rather than by inspecting attributes: the question is
 * where Tab goes, and a group with no neighbours has nowhere to go.
 *
 * @param {number} count
 */
function mount(count) {
  const before = document.createElement('button');
  before.type = 'button';
  before.textContent = 'before';

  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  const group = document.createElement('div');

  const options = [];
  for (let index = 0; index < count; index += 1) {
    const option = document.createElement('button');
    option.type = 'button';
    option.textContent = `option ${index}`;
    group.append(option);
    options.push(option);
  }
  root.append(group);

  const after = document.createElement('button');
  after.type = 'button';
  after.textContent = 'after';

  document.body.append(before, host, after);
  mounted = { before, after, host, root, group, options, activations: [], detach: null };
  return mounted;
}

/** @param {ReturnType<typeof mount>} fixture */
function single(fixture) {
  fixture.detach = attachSingleAnswerKeys(fixture.group, () => fixture.options, {
    onActivate: (option, index) => fixture.activations.push(index),
  });
  return fixture;
}

/** @param {ReturnType<typeof mount>} fixture */
function multiple(fixture) {
  fixture.detach = attachMultipleAnswerKeys(fixture.group, () => fixture.options, {
    onActivate: (option, index) => fixture.activations.push(index),
  });
  return fixture;
}

/**
 * The element that actually holds focus.
 *
 * Read inside the root, because focus inside a shadow tree reports the HOST at the document
 * level. Asserting against `document.activeElement` alone would pass for any option in the
 * group and for none of them individually.
 *
 * @param {ReturnType<typeof mount>} fixture
 */
const focused = (fixture) => fixture.root.activeElement ?? document.activeElement;

/** The options currently participating in the tab order. */
const tabStops = (fixture) => fixture.options.filter((option) => option.tabIndex === 0);

/**
 * @param {Element} target
 * @param {string} key
 * @returns {KeyboardEvent}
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

afterEach(() => {
  mounted?.detach?.();
  mounted?.before.remove();
  mounted?.host.remove();
  mounted?.after.remove();
  mounted = null;
});

describe('keyboard-single', () => {
  it('puts exactly one option in the tab order, and attaching moves no focus', () => {
    const fixture = single(mount(3));

    // F-3: the module never moves focus on its own initiative. Attaching is its own
    // initiative, and a widget that grabbed focus while rendering would produce exactly the
    // race A11Y-008 exists to sequence while being invisible to the host sequencing it.
    expect(document.activeElement).toBe(document.body);

    expect(tabStops(fixture)).toEqual([fixture.options[0]]);
    expect(fixture.options.map((option) => option.tabIndex)).toEqual([0, -1, -1]);
  });

  it('is one stop for the whole group when a learner tabs through it (A11Y-013)', async () => {
    const fixture = single(mount(3));
    fixture.before.focus();

    await userEvent.tab();
    expect(focused(fixture)).toBe(fixture.options[0]);

    // The next Tab leaves the group entirely. If any option other than the roving one were
    // still in the tab order, this would land on it instead — which is the other pattern
    // applied to the wrong question.
    await userEvent.tab();
    expect(document.activeElement).toBe(fixture.after);
  });

  it('wraps forward past the last option to the first (A11Y-015)', () => {
    for (const key of FORWARD) {
      const fixture = single(mount(3));
      fixture.options[2].focus();

      const event = press(fixture.options[2], key);

      expect(`${key}: ${event.defaultPrevented}`).toBe(`${key}: true`);
      expect(`${key}: ${focused(fixture).textContent}`).toBe(`${key}: option 0`);
      expect(`${key}: ${tabStops(fixture)[0].textContent}`).toBe(`${key}: option 0`);
      afterEachCleanup();
    }
  });

  it('wraps backward before the first option to the last (A11Y-015)', () => {
    for (const key of BACKWARD) {
      const fixture = single(mount(3));
      fixture.options[0].focus();

      const event = press(fixture.options[0], key);

      expect(`${key}: ${event.defaultPrevented}`).toBe(`${key}: true`);
      expect(`${key}: ${focused(fixture).textContent}`).toBe(`${key}: option 2`);
      expect(`${key}: ${tabStops(fixture)[0].textContent}`).toBe(`${key}: option 2`);
      afterEachCleanup();
    }
  });

  it('moves one option at a time in the middle of the list', () => {
    const fixture = single(mount(4));
    fixture.options[1].focus();

    press(fixture.options[1], 'ArrowDown');
    expect(focused(fixture)).toBe(fixture.options[2]);

    press(fixture.options[2], 'ArrowUp');
    expect(focused(fixture)).toBe(fixture.options[1]);
  });

  it('reaches the first and the last option with the extremity keys (A11Y-016, A11Y-017)', () => {
    const fixture = single(mount(4));
    fixture.options[1].focus();

    const toLast = press(fixture.options[1], 'End');
    expect(toLast.defaultPrevented).toBe(true);
    expect(focused(fixture)).toBe(fixture.options[3]);

    const toFirst = press(fixture.options[3], 'Home');
    expect(toFirst.defaultPrevented).toBe(true);
    expect(focused(fixture)).toBe(fixture.options[0]);
  });

  it('keeps the stop and the focused element in agreement after every move', () => {
    const fixture = single(mount(4));
    fixture.options[0].focus();

    for (const key of NAVIGATION_KEYS) {
      press(focused(fixture), key);
      const stops = tabStops(fixture);
      expect(`${key}: ${stops.length}`).toBe(`${key}: 1`);
      expect(`${key}: ${stops[0] === focused(fixture)}`).toBe(`${key}: true`);
    }
  });

  it('follows focus the learner moved by other means, so the group is re-entered where they left', () => {
    const fixture = single(mount(3));

    // Not a key press. Reaching an option by pointer or by assistive technology must move the
    // stop with it — otherwise Shift+Tab back into the group lands somewhere the learner
    // never was. Rewriting a tab index moves nothing, so F-3 is intact.
    fixture.options[2].focus();
    expect(tabStops(fixture)).toEqual([fixture.options[2]]);
  });

  it('behaves for a group of one option rather than throwing (UI-SPEC E1 zero-one-many)', () => {
    const fixture = single(mount(1));
    fixture.options[0].focus();

    for (const key of NAVIGATION_KEYS) {
      expect(() => press(fixture.options[0], key)).not.toThrow();
      expect(`${key}: ${focused(fixture) === fixture.options[0]}`).toBe(`${key}: true`);
      expect(`${key}: ${fixture.options[0].tabIndex}`).toBe(`${key}: 0`);
    }
  });

  it('delivers the activation key to the callback and consumes it', () => {
    const fixture = single(mount(3));
    fixture.options[1].focus();

    const event = press(fixture.options[1], ACTIVATION_KEY);

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.activations).toEqual([1]);
    // Activation is not movement: the learner stays where they answered.
    expect(focused(fixture)).toBe(fixture.options[1]);
  });

  it('leaves a key it does not handle to the browser', () => {
    const fixture = single(mount(3));
    fixture.options[1].focus();

    const event = press(fixture.options[1], 'Escape');

    expect(event.defaultPrevented).toBe(false);
    expect(focused(fixture)).toBe(fixture.options[1]);
    expect(fixture.activations).toEqual([]);
  });
});

describe('keyboard-multiple', () => {
  it('exposes every option as an independently tabbable control (A11Y-014)', () => {
    const fixture = multiple(mount(3));

    expect(fixture.options.map((option) => option.tabIndex)).toEqual([0, 0, 0]);
    // No option is removed from the tab order. A roving stop here is an audit finding.
    expect(tabStops(fixture)).toHaveLength(3);
    expect(document.activeElement).toBe(document.body);
  });

  it('reaches every option by sequential tab navigation (A11Y-014, K-4)', async () => {
    const fixture = multiple(mount(3));
    fixture.before.focus();

    for (const option of fixture.options) {
      await userEvent.tab();
      expect(focused(fixture)).toBe(option);
    }

    await userEvent.tab();
    expect(document.activeElement).toBe(fixture.after);
  });

  it('does not intercept the navigation keys at all (A11Y-018, K-5)', () => {
    const fixture = multiple(mount(3));
    fixture.options[1].focus();

    for (const key of NAVIGATION_KEYS) {
      const event = press(fixture.options[1], key);

      // Not consumed: the event reaches the browser and the learner's assistive technology,
      // which use these keys for reading navigation. Intercepting one in order to do nothing
      // with it is still intercepting it.
      expect(`${key}: ${event.defaultPrevented}`).toBe(`${key}: false`);
      expect(`${key}: ${focused(fixture) === fixture.options[1]}`).toBe(`${key}: true`);
      expect(`${key}: ${fixture.activations.length}`).toBe(`${key}: 0`);
      expect(`${key}: ${tabStops(fixture).length}`).toBe(`${key}: 3`);
    }
  });

  it('delivers the activation key to the callback and consumes it', () => {
    const fixture = multiple(mount(3));
    fixture.options[2].focus();

    const event = press(fixture.options[2], ACTIVATION_KEY);

    expect(event.defaultPrevented).toBe(true);
    expect(fixture.activations).toEqual([2]);
    expect(focused(fixture)).toBe(fixture.options[2]);
  });

  it('is still a multi-select control with exactly one option (UI-SPEC E2 zero-one-many)', () => {
    const fixture = multiple(mount(1));
    fixture.options[0].focus();

    // One option, and it is a checkbox rather than a radio: independently tabbable, and no
    // navigation key is taken. D-11 makes the mode explicit so this does not flip the moment
    // an author adds a second correct answer.
    expect(fixture.options[0].tabIndex).toBe(0);
    for (const key of NAVIGATION_KEYS) {
      expect(`${key}: ${press(fixture.options[0], key).defaultPrevented}`).toBe(`${key}: false`);
    }
    press(fixture.options[0], ACTIVATION_KEY);
    expect(fixture.activations).toEqual([0]);
  });
});

/** Tear down a fixture built inside a loop, so each iteration starts from nothing. */
function afterEachCleanup() {
  mounted?.detach?.();
  mounted?.before.remove();
  mounted?.host.remove();
  mounted?.after.remove();
  mounted = null;
}
