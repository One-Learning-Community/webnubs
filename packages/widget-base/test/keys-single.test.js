// `@webnubs/widget-base/keys-single`: the single-answer keyboard pattern, written once
// (A11Y-013, A11Y-015, A11Y-016, A11Y-017; UI-SPEC K-1..K-3 and F-3).
//
// Node project, no DOM. The module touches an option through `tabIndex`, `focus()` and
// `contains()` and a group through `addEventListener` and `removeEventListener`, and nothing
// else, so the whole pattern is graded here against stubs. The stub group, stub option and
// the `keysAnsweredBy` probe are ported from `widgets/mcq/test/keys-shape.test.js`, which
// still grades the multiple-answer module (`./keys-multiple`) against the same probe (K-6). What a real
// engine adds, the tab order and real focus, is graded by each adopter's browser tests
// against its own markup.
//
// The key set is asserted over the SET, probed against the listener the module registered,
// with four control keys that must stay unanswered. A count would be satisfied by one key
// disappearing and another appearing together.

import { describe, expect, it } from 'vitest';

import { attachSingleAnswerKeys, handledKeys } from '../src/keys-single.js';

const NAVIGATION_KEYS = Object.freeze([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
]);
const ACTIVATION_KEY = ' ';
const CONTROL_KEYS = Object.freeze(['Enter', 'Tab', 'Escape', 'a']);
const PROBE_KEYS = Object.freeze([...NAVIGATION_KEYS, ACTIVATION_KEY, ...CONTROL_KEYS]);

/** An event target that records what was registered on it, and nothing else. */
function stubGroup() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, listener) {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
  };
}

/** An option with no browser behind it. `inner` is a node it contains. */
function stubOption() {
  const inner = { part: 'label' };
  return {
    tabIndex: undefined,
    focusCount: 0,
    inner,
    focus() {
      this.focusCount += 1;
    },
    contains: (node) => node === inner,
  };
}

/** A keydown event; `prevented` records `preventDefault`. */
function keyEvent(key, target, modifiers = {}) {
  return {
    key,
    target,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    ...modifiers,
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
}

/** Dispatch to every listener registered for `type`. */
function dispatch(group, type, event) {
  for (const listener of group.listeners.get(type) ?? []) listener(event);
  return event;
}

/** Attach to a fresh group of `count` stub options, recording activations. */
function setup(count = 3) {
  const group = stubGroup();
  const options = Array.from({ length: count }, stubOption);
  const activations = [];
  const detach = attachSingleAnswerKeys(group, () => options, {
    onActivate: (option, index) => activations.push({ option, index }),
  });
  return { group, options, activations, detach };
}

const tabIndices = (options) => options.map((option) => option.tabIndex);
const focusCounts = (options) => options.map((option) => option.focusCount);

/**
 * The set of keys the module answers to, probed against the listener it registered: any
 * observable response (preventing the default, moving focus, delivering an activation).
 */
function keysAnsweredBy(optionCount = 3) {
  const { group, options, activations, detach } = setup(optionCount);
  const totalFocusCalls = () => options.reduce((total, option) => total + option.focusCount, 0);
  const answered = new Set();

  for (const key of PROBE_KEYS) {
    const activationsBefore = activations.length;
    const focusCallsBefore = totalFocusCalls();
    const event = dispatch(group, 'keydown', keyEvent(key, options[0]));
    if (
      event.prevented ||
      activations.length > activationsBefore ||
      totalFocusCalls() > focusCallsBefore
    ) {
      answered.add(key);
    }
  }

  detach();
  return answered;
}

describe('the key set', () => {
  it('answers exactly the four directional keys, the two extremity keys and Space', () => {
    expect(keysAnsweredBy()).toEqual(new Set([...NAVIGATION_KEYS, ACTIVATION_KEY]));
  });

  it('leaves Enter, Tab, Escape and a letter alone', () => {
    const answered = keysAnsweredBy();
    for (const key of CONTROL_KEYS) expect(`${key}: ${answered.has(key)}`).toBe(`${key}: false`);
  });

  it('declares the set it answers, read from the implementation', () => {
    expect(Object.isFrozen(handledKeys)).toBe(true);
    expect(new Set(handledKeys)).toEqual(keysAnsweredBy());
    expect(handledKeys).toHaveLength(7);
  });
});

describe('one stop in the tab order (A11Y-013, K-1)', () => {
  it('puts the stop on the first of three options at attach, and focuses nothing (F-3)', () => {
    const { options } = setup(3);
    expect(tabIndices(options)).toEqual([0, -1, -1]);
    expect(focusCounts(options)).toEqual([0, 0, 0]);
  });

  it('moves the stop to a focused option without calling focus()', () => {
    const { group, options } = setup(3);
    dispatch(group, 'focusin', { target: options[2] });
    expect(tabIndices(options)).toEqual([-1, -1, 0]);
    expect(focusCounts(options)).toEqual([0, 0, 0]);
  });

  it('ignores a focus-in from outside the options', () => {
    const { group, options } = setup(3);
    dispatch(group, 'focusin', { target: { elsewhere: true } });
    expect(tabIndices(options)).toEqual([0, -1, -1]);
  });
});

describe('movement', () => {
  /**
   * Press `key` on option `from` of three, and report where the stop and the focus went.
   */
  function press(key, from) {
    const { group, options } = setup(3);
    const event = dispatch(group, 'keydown', keyEvent(key, options[from]));
    return {
      prevented: event.prevented,
      stop: tabIndices(options).indexOf(0),
      stops: tabIndices(options).filter((value) => value === 0).length,
      focused: focusCounts(options),
    };
  }

  it.each([
    ['ArrowDown', 0, 1],
    ['ArrowRight', 0, 1],
    ['ArrowDown', 2, 0],
    ['ArrowRight', 2, 0],
    ['ArrowUp', 2, 1],
    ['ArrowLeft', 2, 1],
    ['ArrowUp', 0, 2],
    ['ArrowLeft', 0, 2],
    ['Home', 2, 0],
    ['Home', 1, 0],
    ['End', 0, 2],
    ['End', 1, 2],
  ])(
    '%s from option %i reaches option %i, moving the stop and the focus together',
    (key, from, to) => {
      const result = press(key, from);
      expect(result.prevented).toBe(true);
      expect(result.stop).toBe(to);
      expect(result.stops).toBe(1);
      const expected = [0, 0, 0];
      expected[to] = 1;
      expect(result.focused).toEqual(expected);
    },
  );

  it('answers a key whose target is inside an option', () => {
    const { group, options } = setup(3);
    const event = dispatch(group, 'keydown', keyEvent('ArrowDown', options[1].inner));
    expect(event.prevented).toBe(true);
    expect(tabIndices(options)).toEqual([-1, -1, 0]);
    expect(options[2].focusCount).toBe(1);
  });

  it('ignores a key whose target is not an option or inside one', () => {
    const { group, options } = setup(3);
    const event = dispatch(group, 'keydown', keyEvent('ArrowDown', { elsewhere: true }));
    expect(event.prevented).toBe(false);
    expect(tabIndices(options)).toEqual([0, -1, -1]);
    expect(focusCounts(options)).toEqual([0, 0, 0]);
  });

  it.each(['altKey', 'ctrlKey', 'metaKey'])(
    'leaves a chord with %s alone, unprevented',
    (modifier) => {
      const { group, options, activations } = setup(3);
      for (const key of [...NAVIGATION_KEYS, ACTIVATION_KEY]) {
        const event = dispatch(group, 'keydown', keyEvent(key, options[1], { [modifier]: true }));
        expect(`${key}: ${event.prevented}`).toBe(`${key}: false`);
      }
      expect(tabIndices(options)).toEqual([0, -1, -1]);
      expect(focusCounts(options)).toEqual([0, 0, 0]);
      expect(activations).toEqual([]);
    },
  );
});

describe('activation', () => {
  it('Space activates the option it came from, moves nothing, and is prevented', () => {
    const { group, options, activations } = setup(3);
    const event = dispatch(group, 'keydown', keyEvent(ACTIVATION_KEY, options[1]));
    expect(event.prevented).toBe(true);
    expect(activations).toHaveLength(1);
    expect(activations[0].option).toBe(options[1]);
    expect(activations[0].index).toBe(1);
    expect(tabIndices(options)).toEqual([0, -1, -1]);
    expect(focusCounts(options)).toEqual([0, 0, 0]);
  });
});

describe('a one-option group (UI-SPEC E1 zero-one-many)', () => {
  it('targets the one option with every movement key', () => {
    const { group, options } = setup(1);
    expect(tabIndices(options)).toEqual([0]);
    for (const key of NAVIGATION_KEYS) {
      const event = dispatch(group, 'keydown', keyEvent(key, options[0]));
      expect(`${key}: ${event.prevented}`).toBe(`${key}: true`);
    }
    expect(tabIndices(options)).toEqual([0]);
    expect(options[0].focusCount).toBe(NAVIGATION_KEYS.length);
  });

  it('still activates on Space', () => {
    const { group, options, activations } = setup(1);
    dispatch(group, 'keydown', keyEvent(ACTIVATION_KEY, options[0]));
    expect(activations.map(({ index }) => index)).toEqual([0]);
  });

  it('answers the same key set as a group of three', () => {
    expect(keysAnsweredBy(1)).toEqual(new Set([...NAVIGATION_KEYS, ACTIVATION_KEY]));
  });
});

describe('attach refusals', () => {
  const onActivate = () => {};

  it('refuses a group without addEventListener', () => {
    expect(() => attachSingleAnswerKeys({}, () => [], { onActivate })).toThrow(TypeError);
    expect(() => attachSingleAnswerKeys(null, () => [], { onActivate })).toThrow(TypeError);
  });

  it('refuses a getOptions that is not a function', () => {
    expect(() => attachSingleAnswerKeys(stubGroup(), null, { onActivate })).toThrow(TypeError);
    expect(() => attachSingleAnswerKeys(stubGroup(), [], { onActivate })).toThrow(TypeError);
  });

  it('refuses a missing onActivate', () => {
    expect(() => attachSingleAnswerKeys(stubGroup(), () => [])).toThrow(TypeError);
    expect(() => attachSingleAnswerKeys(stubGroup(), () => [], {})).toThrow(TypeError);
  });

  it('registers nothing when it refuses', () => {
    const group = stubGroup();
    expect(() => attachSingleAnswerKeys(group, () => [])).toThrow(TypeError);
    expect(group.listeners.size).toBe(0);
  });

  it('tolerates an accessor with nothing to give', () => {
    const group = stubGroup();
    const detach = attachSingleAnswerKeys(group, () => null, { onActivate });
    const event = dispatch(group, 'keydown', keyEvent('ArrowDown', { elsewhere: true }));
    expect(event.prevented).toBe(false);
    detach();
  });
});

describe('detach', () => {
  it('removes both listeners and leaves the tab indices as they stand', () => {
    const { group, options, detach } = setup(3);
    expect([...group.listeners.keys()].sort()).toEqual(['focusin', 'keydown']);
    dispatch(group, 'keydown', keyEvent('End', options[0]));
    expect(tabIndices(options)).toEqual([-1, -1, 0]);

    detach();

    expect(group.listeners.get('keydown')?.size).toBe(0);
    expect(group.listeners.get('focusin')?.size).toBe(0);
    expect(tabIndices(options)).toEqual([-1, -1, 0]);
    const event = dispatch(group, 'keydown', keyEvent('Home', options[2]));
    expect(event.prevented).toBe(false);
    expect(tabIndices(options)).toEqual([-1, -1, 0]);
  });
});
