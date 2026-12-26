// The structural half of the THREE-keyboard-patterns proof, and the half that catches the
// failures a behavioural test cannot see.
//
// `widgets/mcq/test/keys-shape.test.js` asserts two such properties over two modules. This
// file asserts three over three, and the third one only exists because there are now three:
//
// FIRST, THE SURFACE. What a module ANSWERS TO, probed against the listener it actually
// registered rather than read out of its source. Over the SET rather than over a count, so it
// fails in both directions — a movement chord disappearing leaves a list a keyboard user
// cannot arrange, and a key appearing that should not be here is a key taken from whoever owns
// it. For this module the surface has a second dimension the MCQ's does not: the MODIFIER
// STATE. `keys-reorder.js` answers to a chord and to no unmodified key at all, and "answers to
// no unmodified key" is the property that keeps a learner's reading navigation working, so it
// is probed as its own question rather than inferred from the chord result.
//
// SECOND, THE NON-CONVERGENCE, NOW THREE-WAY. `A11Y-014`'s rationale names a single
// implementation serving two patterns as the tempting bug rather than as an optimisation, and
// the temptation grows with the count: three modules that each read a list, find the event's
// index in it and act on a key look like three copies of one function. A shared helper is
// invisible behaviourally — on the day it is extracted all three still behave correctly, which
// is exactly why it gets extracted. What it changes is the future: the shared code grows a
// condition, the condition grows a branch, and the branch leaks.
//
// THE COMPLICATION THE MCQ'S FILE DOES NOT HAVE IS THAT THE THREE MODULES NOW LIVE IN
// DIFFERENT PACKAGES, and the property is stated in the form that survives that. A
// same-package import is the obvious leak and is asserted directly. A helper extracted into a
// THIRD package is the leak that is invisible in review, because from inside either package it
// looks like an ordinary workspace dependency — so the import LISTS are compared for a shared
// specifier, which catches it wherever the helper was put.
//
// The MCQ sources are READ WITH `node:fs` AND NEVER IMPORTED. An import would create the exact
// cross-package edge this file exists to assert the absence of, and it would not resolve under
// pnpm's strict layout in any case, since `widgets/ordering` does not declare the MCQ.
//
// THIRD, AND NEW HERE: THE REORDER MODULE IMPLEMENTS NO SELECTION. A module that answered both
// a selection key and a move key would be the shared implementation `A11Y-014` warns about,
// arriving by accretion rather than by design — nobody would have decided to merge the
// patterns; one module would simply have grown until it was both. So the absence of an
// activation key, of a selection callback and of any tab-order writing is asserted, over the
// probe and over the source, because the two catch different halves of it.
//
// ANTI-VACUITY IS THE FIRST DESCRIBE AND IT IS NOT A FORMALITY. Most of what is asserted below
// is an ABSENCE, and a probe that reported "answers to nothing" for every input would satisfy
// all of them while measuring nothing whatsoever. The probe is therefore run first against a
// manufactured module that must report EVERY probed key, and then against one that must report
// none — so an empty result later is a fact about the module rather than a fact about the
// probe. The manufactured pair is used rather than the MCQ's real modules for the reason in
// the paragraph above: importing them here would be the violation.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  attachReorderKeys,
  handledKeys as reorderKeys,
  moveItem,
  performMove,
} from '@webnubs/widget-base/keys-reorder';

const HERE = dirname(fileURLToPath(import.meta.url));
const REORDER_SOURCE = readFileSync(
  join(HERE, '../../../packages/widget-base/src/keys-reorder.js'),
  'utf8',
);
// Read, never imported. See the header. The single-answer module moved from the MCQ into
// `@webnubs/widget-base/keys-single` in 260928-tq0, body unchanged; it is read from there.
const SINGLE_SOURCE = readFileSync(
  join(HERE, '../../../packages/widget-base/src/keys-single.js'),
  'utf8',
);
const MULTIPLE_SOURCE = readFileSync(
  join(HERE, '../../../packages/widget-base/src/keys-multiple.js'),
  'utf8',
);
const MCQ_ELEMENT_SOURCE = readFileSync(join(HERE, '../../mcq/src/index.js'), 'utf8');

/**
 * The six keys the two selection patterns are specified in terms of, and which this module
 * must leave alone when they arrive unmodified.
 *
 * NAMED HERE RATHER THAN IN `keys-reorder.js`, on the analog's reason: a comparison against a
 * key name is an interception even when the branch body is empty, so the names belong in the
 * file that checks for them. The reorder module does contain two of these strings, inside the
 * CHORD keys of its map — which is why the check below is a probe rather than a source scan,
 * and why the unmodified case is probed separately from the chord case.
 */
const NAVIGATION_KEYS = Object.freeze([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
]);

/** The key that activates a control of either selection kind. This module must not own it. */
const ACTIVATION_KEY = ' ';

/**
 * What the probe presses.
 *
 * The four keys past the seven under test are the control group: a module that answered to
 * everything would be caught by them, and a set assertion that only ever saw keys expected to
 * be handled could not tell "handles these" from "handles all input".
 */
const PROBE_KEYS = Object.freeze([
  ...NAVIGATION_KEYS,
  ACTIVATION_KEY,
  'Enter',
  'Tab',
  'Escape',
  'a',
]);

/**
 * The source with its comments removed.
 *
 * EVERY SOURCE-LEVEL CHECK BELOW RUNS ON THIS AND NOT ON THE RAW TEXT, and on this file's
 * subject that is not a nicety. `keys-reorder.js` argues at length about the two selection
 * modules and cites them by path, so a scan of its raw text would match the ARGUMENT and
 * report the module as violating the rule it documents. The MCQ's own file records finding
 * exactly that defect on its first run; the helper is re-derived here rather than imported
 * from it, because importing a test file into a test file would register that file's suites
 * inside this one.
 *
 * @param {string} source
 * @returns {string}
 */
function stripComments(source) {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}

const REORDER_CODE = stripComments(REORDER_SOURCE);
const SINGLE_CODE = stripComments(SINGLE_SOURCE);
const MULTIPLE_CODE = stripComments(MULTIPLE_SOURCE);

/**
 * Every module specifier a source imports.
 *
 * @param {string} code Comment-stripped.
 * @returns {Set<string>}
 */
function importsOf(code) {
  const found = new Set();
  for (const match of code.matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)) found.add(match[1]);
  for (const match of code.matchAll(/\bimport\s*\(?\s*['"]([^'"]+)['"]/g)) found.add(match[1]);
  return found;
}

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

/**
 * An item with no browser behind it.
 *
 * The module touches an item through `id`, `element.focus()` and `element.contains()` and
 * nothing else, which is what lets its surface be probed with no DOM present at all.
 *
 * @param {string} id
 */
function stubItem(id) {
  return {
    id,
    element: {
      focusCount: 0,
      focus() {
        this.focusCount += 1;
      },
      contains: () => false,
    },
  };
}

/** @param {number} count */
function stubItems(count) {
  return Array.from({ length: count }, (unused, index) => stubItem(`item-${index}`));
}

/** @param {ReadonlyArray<{element: {focusCount: number}}>} items */
function totalFocusCalls(items) {
  return items.reduce((total, item) => total + item.element.focusCount, 0);
}

/**
 * A module that answers to every key it is given, in any modifier state.
 *
 * The positive control for the probe. Signature-compatible with the real module so the probe
 * runs against it unchanged — if the probe ever needed adapting to measure this one, it would
 * not be measuring the same thing.
 *
 * @param {{addEventListener: Function, removeEventListener: Function}} group
 */
function attachEverything(group) {
  function onKeyDown(event) {
    event.preventDefault();
  }
  group.addEventListener('keydown', onKeyDown);
  return () => group.removeEventListener('keydown', onKeyDown);
}

/**
 * A module that registers a listener and answers to nothing.
 *
 * The negative control. It is deliberately not "a module that registers nothing" — the failure
 * being guarded against is a probe that cannot distinguish a listener which declines from a
 * listener which is absent, and only a present-but-silent listener tests that.
 *
 * @param {{addEventListener: Function, removeEventListener: Function}} group
 */
function attachNothing(group) {
  function onKeyDown() {}
  group.addEventListener('keydown', onKeyDown);
  return () => group.removeEventListener('keydown', onKeyDown);
}

/**
 * The set of keys a module answers to in a given modifier state, probed against the listener
 * it registered.
 *
 * "Answers to" is defined as any observable response: preventing the default, applying a move,
 * moving focus, or announcing. A module that compared a key and then did nothing at all would
 * not be caught by this — deliberately, because the same case is caught by the source-level
 * scans below, and the two checks catch different halves of one violation.
 *
 * @param {Function} attach
 * @param {{modifiers?: object, itemCount?: number, targetIndex?: number}} options
 * @returns {Set<string>}
 */
function keysAnsweredBy(attach, { modifiers = {}, itemCount = 3, targetIndex = 1 } = {}) {
  const group = stubGroup();
  const items = stubItems(itemCount);
  const seen = { moves: 0, announcements: 0 };
  const detach = attach(group, () => items, {
    onMove: () => {
      seen.moves += 1;
    },
    announce: () => {
      seen.announcements += 1;
    },
    describeMove: (descriptor) => descriptor,
  });

  const answered = new Set();
  for (const key of PROBE_KEYS) {
    const movesBefore = seen.moves;
    const announcementsBefore = seen.announcements;
    const focusBefore = totalFocusCalls(items);
    let prevented = false;
    const event = {
      key,
      target: items[Math.min(targetIndex, items.length - 1)]?.element ?? null,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      ...modifiers,
      preventDefault() {
        prevented = true;
      },
    };
    for (const listener of group.listeners.get('keydown') ?? []) listener(event);
    if (
      prevented ||
      seen.moves > movesBefore ||
      seen.announcements > announcementsBefore ||
      totalFocusCalls(items) > focusBefore
    ) {
      answered.add(key);
    }
  }

  detach();
  return answered;
}

/**
 * A live reorder harness: real items, a real apply step, and a record of everything the module
 * did to it.
 *
 * `onMove` REPLACES THE BACKING ARRAY, which is what makes the focus assertions mean anything.
 * A harness that recorded the new order without applying it would let a module that focused by
 * INDEX pass — the item at the new index would still be the moved one, because nothing had
 * moved.
 *
 * @param {number} count
 */
function reorderHarness(count = 4) {
  const items = stubItems(count);
  let current = items.slice();
  const announcements = [];
  const descriptors = [];
  const operation = {
    getItems: () => current,
    onMove: (order) => {
      current = order.map((id) => items.find((item) => item.id === id));
    },
    announce: (text) => announcements.push(text),
    describeMove: (descriptor) => {
      descriptors.push(descriptor);
      return descriptor;
    },
  };
  return {
    items,
    announcements,
    descriptors,
    operation,
    order: () => current.map((item) => item.id),
  };
}

describe('keys shape — the reorder module is a third pattern, not a variant of the two', () => {
  describe('the probe discriminates, so an empty result means something', () => {
    it('reports every probed key for a module that answers to everything', () => {
      // If this ever goes empty, every absence asserted below is vacuous and the suite would
      // still be green. It is first for that reason.
      expect(keysAnsweredBy(attachEverything)).toEqual(new Set(PROBE_KEYS));
      expect(keysAnsweredBy(attachEverything, { modifiers: { altKey: true } })).toEqual(
        new Set(PROBE_KEYS),
      );
    });

    it('reports nothing for a listener that is present and declines', () => {
      expect(keysAnsweredBy(attachNothing)).toEqual(new Set());
    });
  });

  describe('the surface is a chord, and no unmodified key is taken', () => {
    it('answers exactly the two movement chords', () => {
      // The SET, not a count. A chord disappearing fails this; a third one appearing fails it
      // too, and a count of two is satisfied by both mistakes made together.
      expect(keysAnsweredBy(attachReorderKeys, { modifiers: { altKey: true } })).toEqual(
        new Set(['ArrowUp', 'ArrowDown']),
      );
    });

    it('answers to no unmodified key, named one at a time', () => {
      // This is the property that keeps a learner's reading navigation working. Named one at a
      // time so the failure report says which key was taken.
      const answered = keysAnsweredBy(attachReorderKeys);
      for (const key of [...NAVIGATION_KEYS, ACTIVATION_KEY, 'Enter', 'Tab', 'Escape', 'a']) {
        expect(`${key}: ${answered.has(key)}`).toBe(`${key}: false`);
      }
    });

    it('answers to nothing when the control, platform or shift modifier is also held', () => {
      // Those combinations belong to the platform and to the learner's assistive technology,
      // and a chord that ignored the extra modifier would silently claim all of them.
      for (const extra of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }]) {
        expect(
          keysAnsweredBy(attachReorderKeys, { modifiers: { altKey: true, ...extra } }),
        ).toEqual(new Set());
      }
    });

    it('declares the same set it answers to, chord for chord', () => {
      const answered = keysAnsweredBy(attachReorderKeys, { modifiers: { altKey: true } });
      expect(new Set(reorderKeys)).toEqual(new Set([...answered].map((key) => `Alt+${key}`)));
    });

    it('declares the modifier in the key names, so the surface cannot be misread', () => {
      // A `handledKeys` reading `ArrowUp` would tell every reader the unmodified key had been
      // taken, which is the one thing the module guarantees has not happened.
      for (const key of reorderKeys) {
        expect(NAVIGATION_KEYS.includes(key)).toBe(false);
        expect(key.startsWith('Alt+')).toBe(true);
      }
    });

    it('registers a listener for one event type only, and detach removes it', () => {
      // A `keyup` or `keypress` interceptor would carry the same chords past every assertion
      // above, and would move the item twice per press.
      const group = stubGroup();
      const detach = attachReorderKeys(group, () => stubItems(3), {
        onMove: () => {},
        announce: () => {},
        describeMove: () => '',
      });
      expect([...group.listeners.keys()]).toEqual(['keydown']);
      detach();
      expect([...(group.listeners.get('keydown') ?? [])]).toHaveLength(0);
    });
  });

  describe('it implements no selection, which is half of what makes it a third pattern', () => {
    it('answers to no activation key in either modifier state', () => {
      expect(keysAnsweredBy(attachReorderKeys).has(ACTIVATION_KEY)).toBe(false);
      expect(
        keysAnsweredBy(attachReorderKeys, { modifiers: { altKey: true } }).has(ACTIVATION_KEY),
      ).toBe(false);
      expect(keysAnsweredBy(attachReorderKeys).has('Enter')).toBe(false);
    });

    it('names no selection callback and no tab-order write in its source', () => {
      // The probe cannot see a selection path nothing has wired up yet. This can.
      for (const name of ['onActivate', 'ACTIVATE', 'tabIndex', 'checked', 'selected']) {
        expect(`${name}: ${REORDER_CODE.includes(name)}`).toBe(`${name}: false`);
      }
    });

    it('writes no tab index onto any item it is handed', () => {
      // Choice 7 in the module header: the tab-order model for this pattern is not settled by
      // any requirement, so writing one here would answer that question in the wrong file.
      const items = stubItems(3);
      const detach = attachReorderKeys(stubGroup(), () => items, {
        onMove: () => {},
        announce: () => {},
        describeMove: () => '',
      });
      for (const item of items) {
        expect(Object.hasOwn(item.element, 'tabIndex')).toBe(false);
      }
      detach();
    });
  });

  describe('the three patterns share no implementation (A11Y-014 rationale, UI-SPEC K-6)', () => {
    it('imports nothing at all', () => {
      expect([...importsOf(REORDER_CODE)]).toEqual([]);
    });

    it('names neither selection module and neither MCQ specifier', () => {
      expect(/widgets\/mcq|@webnubs\/widget-mcq/.test(REORDER_CODE)).toBe(false);
      expect(REORDER_CODE.includes('keys-single')).toBe(false);
      expect(REORDER_CODE.includes('keys-multiple')).toBe(false);
    });

    it('shares no imported specifier with either selection module', () => {
      // A helper extracted into a third package to serve two of the three is the leak that is
      // invisible in review, and it looks like an ordinary workspace dependency from inside
      // either package.
      const reorder = importsOf(REORDER_CODE);
      const single = importsOf(SINGLE_CODE);
      const multiple = importsOf(MULTIPLE_CODE);
      expect([...reorder].filter((specifier) => single.has(specifier))).toEqual([]);
      expect([...reorder].filter((specifier) => multiple.has(specifier))).toEqual([]);
      // The pair the MCQ's own file asserts, restated so a three-way claim is actually
      // three-way rather than two assertions about the newcomer.
      expect([...single].filter((specifier) => multiple.has(specifier))).toEqual([]);
    });

    it('the import reader finds imports when a source has them', () => {
      // Without this, "they share nothing" is satisfied by a reader that finds nothing.
      const found = importsOf(stripComments(MCQ_ELEMENT_SOURCE));
      expect(found.has('lit')).toBe(true);
      expect(found.size).toBeGreaterThanOrEqual(3);
    });

    it('the comment stripper removes both comment forms', () => {
      expect(stripComments('const a = 1; // ArrowDown\n')).not.toContain('ArrowDown');
      expect(stripComments('/* widgets/mcq */\nconst a = 1;')).not.toContain('widgets/mcq');
      expect(stripComments('/* x */ const a = 1; // y').trim()).toBe('const a = 1;');
    });

    it('the stripped sources are still the modules and not empty text', () => {
      expect(REORDER_CODE).toContain('attachReorderKeys');
      expect(SINGLE_CODE).toContain('attachSingleAnswerKeys');
      expect(MULTIPLE_CODE).toContain('attachMultipleAnswerKeys');
    });
  });

  describe('the boundary refuses rather than wraps, and the refusal is announced', () => {
    it('refuses past either end and moves nothing', () => {
      expect(moveItem(['a', 'b', 'c'], 0, -1)).toBeNull();
      expect(moveItem(['a', 'b', 'c'], 2, 1)).toBeNull();
      // The wrap this refusal replaces would have produced these, and neither is reachable.
      expect(moveItem(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
      expect(moveItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    });

    it('refuses a move of no distance rather than announcing that nothing happened', () => {
      expect(moveItem(['a', 'b'], 0, 0)).toBeNull();
    });

    it('announces the refusal exactly once and applies no move', () => {
      const harness = reorderHarness(3);
      expect(performMove(harness.operation, 0, -1)).toBe(false);
      expect(harness.announcements).toHaveLength(1);
      expect(harness.descriptors[0].outcome).toBe('refused');
      expect(harness.order()).toEqual(['item-0', 'item-1', 'item-2']);
      expect(totalFocusCalls(harness.items)).toBe(0);
    });
  });

  describe('a successful move keeps focus on the moved item', () => {
    it('focuses the item that moved, at its new position, once', () => {
      const harness = reorderHarness(4);
      expect(performMove(harness.operation, 1, 1)).toBe(true);
      expect(harness.order()).toEqual(['item-0', 'item-2', 'item-1', 'item-3']);
      const moved = harness.items[1];
      expect(moved.element.focusCount).toBe(1);
      expect(totalFocusCalls(harness.items)).toBe(1);
      expect(harness.descriptors[0]).toMatchObject({ outcome: 'moved', from: 1, to: 2, count: 4 });
    });

    it('announces exactly once per operation, after the move has been applied', () => {
      const harness = reorderHarness(4);
      performMove(harness.operation, 0, 1);
      performMove(harness.operation, 1, 1);
      expect(harness.announcements).toHaveLength(2);
      // One announcement per operation and one call per announcement: A11Y-007 makes a second
      // write in the same task the reason the first is never spoken.
      expect(harness.descriptors).toHaveLength(2);
    });
  });

  describe('it refuses to attach without what it exists to deliver to', () => {
    it('refuses a group that is not an event target and an accessor that is not a function', () => {
      const handlers = { onMove: () => {}, announce: () => {}, describeMove: () => '' };
      expect(() => attachReorderKeys({}, () => [], handlers)).toThrow(TypeError);
      expect(() => attachReorderKeys(stubGroup(), null, handlers)).toThrow(TypeError);
    });

    it('refuses each missing handler by name', () => {
      // Attaching without one of these would take a chord away from the learner and deliver
      // the result nowhere, or move an item and tell nobody.
      const full = { onMove: () => {}, announce: () => {}, describeMove: () => '' };
      for (const missing of ['onMove', 'announce', 'describeMove']) {
        const handlers = { ...full };
        delete handlers[missing];
        expect(() => attachReorderKeys(stubGroup(), () => [], handlers)).toThrow(
          new RegExp(missing),
        );
      }
    });
  });
});
