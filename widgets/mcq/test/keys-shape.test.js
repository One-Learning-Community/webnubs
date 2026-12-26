// The structural half of the two-keyboard-patterns proof, and the half that catches the
// failure a behavioural test cannot see.
//
// TWO PROPERTIES ARE ASSERTED HERE AND NEITHER IS OBSERVABLE BY PRESSING A KEY.
//
// FIRST, THE ABSENCE. `A11Y-018` forbids the multiple-answer selection from intercepting the
// four directional keys or the two extremity keys AT ALL. A behavioural test asks "did focus
// move?" and passes for a module that intercepts every one of those keys and does nothing
// with them — which is still the violation, because the learner's assistive technology uses
// those keys for reading navigation and a handler that swallows them has taken them away.
// What is asserted instead is the SET of keys the module answers to, probed against the
// listener it actually registered. Over the set rather than over a count, so it fails in both
// directions: a navigation key appearing is `A11Y-018`, and the activation key disappearing
// is a question a keyboard user cannot answer, and a count of one is satisfied by both
// mistakes made together.
//
// SECOND, THE NON-CONVERGENCE. UI-SPEC `K-6` forbids the two patterns sharing a keyboard
// implementation, and `A11Y-014`'s rationale names a single implementation for both as the
// tempting bug rather than as an optimisation. A shared helper is invisible behaviourally —
// on the day it is extracted both modules still behave correctly, which is exactly why it
// gets extracted. What it changes is the future: the shared code grows a condition, the
// condition grows a branch, and the branch leaks. So the import lists are compared directly.
//
// ANTI-VACUITY IS THE FIRST CASE AND IT IS NOT A FORMALITY. Every assertion about the
// multiple-answer module is an ABSENCE, and a probe that reported "answers to nothing" for
// every input would satisfy all of them while measuring nothing whatsoever. The probe is
// therefore run against the single-answer module first, where it must report the full
// navigation set — so the empty result that follows is a fact about the module rather than a
// fact about the probe.
//
// THE SINGLE-ANSWER MODULE NOW LIVES IN `@webnubs/widget-base/keys-single`, and K-6 is asserted
// beside `@webnubs/widget-base/keys-multiple`, which followed it there on 2026-12-25. K-6 is
// still asserted: the comparisons below read both modules' sources from that package.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  attachMultipleAnswerKeys,
  handledKeys as multipleKeys,
} from '@webnubs/widget-base/keys-multiple';
import {
  attachSingleAnswerKeys,
  handledKeys as singleKeys,
} from '@webnubs/widget-base/keys-single';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, '../src');
const SINGLE_SOURCE = readFileSync(
  join(HERE, '../../../packages/widget-base/src/keys-single.js'),
  'utf8',
);
const MULTIPLE_SOURCE = readFileSync(
  join(HERE, '../../../packages/widget-base/src/keys-multiple.js'),
  'utf8',
);
const ELEMENT_SOURCE = readFileSync(join(SRC, 'index.js'), 'utf8');

/**
 * The six keys `A11Y-018` places off limits to the multiple-answer group.
 *
 * NAMED HERE AND DELIBERATELY NOT IN `keys-multiple.js`. That module must not contain these
 * literals at all — a comparison against one of them is an interception even when the branch
 * body is empty — so the names live in the file that checks for them.
 */
const NAVIGATION_KEYS = Object.freeze([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
]);

/** The key that activates a control of either kind. */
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
 * EVERY SOURCE-LEVEL CHECK BELOW RUNS ON THIS AND NOT ON THE RAW TEXT. Both modules explain
 * at length why they must not share an implementation and which keys the other one owns, so a
 * scan of the raw text would match the EXPLANATION and report each module as violating the
 * rule it documents. `export-contract.test.js` found the same defect on its first run; the
 * helper is re-derived here rather than imported from it, because importing a test file into
 * a test file would register that file's suites inside this one.
 *
 * @param {string} source
 * @returns {string}
 */
function stripComments(source) {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}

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
 * An option with no browser behind it.
 *
 * Both modules are written to touch an option through `tabIndex`, `focus()` and `contains()`
 * and nothing else, which is what lets the key surface be probed with no DOM present at all.
 */
function stubOption() {
  return {
    tabIndex: undefined,
    focusCount: 0,
    focus() {
      this.focusCount += 1;
    },
    contains: () => false,
  };
}

/**
 * The set of keys a module answers to, probed against the listener it registered.
 *
 * "Answers to" is defined as any observable response: preventing the default, moving focus,
 * or delivering an activation. A module that compared a key and then did nothing at all would
 * not be caught by this — and that is deliberate, because the same case is caught by the
 * source-level scan below, and the two checks catch different halves of the same violation.
 *
 * @param {(group: unknown, getOptions: () => unknown[], handlers: object) => () => void} attach
 * @param {number} optionCount
 * @returns {Set<string>}
 */
function keysAnsweredBy(attach, optionCount = 3) {
  const group = stubGroup();
  const options = Array.from({ length: optionCount }, stubOption);
  const activations = [];
  const detach = attach(group, () => options, {
    onActivate: (option, index) => activations.push(index),
  });

  const totalFocusCalls = () => options.reduce((total, option) => total + option.focusCount, 0);
  const answered = new Set();

  for (const key of PROBE_KEYS) {
    const activationsBefore = activations.length;
    const focusCallsBefore = totalFocusCalls();
    let prevented = false;
    const event = {
      key,
      target: options[0],
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      preventDefault() {
        prevented = true;
      },
    };
    for (const listener of group.listeners.get('keydown') ?? []) listener(event);
    if (
      prevented ||
      activations.length > activationsBefore ||
      totalFocusCalls() > focusCallsBefore
    ) {
      answered.add(key);
    }
  }

  detach();
  return answered;
}

describe('keys-shape', () => {
  describe('the probe discriminates, so an empty result means something', () => {
    it('reports the full navigation set for the single-answer module', () => {
      // If this ever goes empty, every absence asserted below is vacuous and the suite would
      // still be green. It is first for that reason.
      expect(keysAnsweredBy(attachSingleAnswerKeys)).toEqual(
        new Set([...NAVIGATION_KEYS, ACTIVATION_KEY]),
      );
    });

    it('reports nothing for the four keys neither module owns', () => {
      for (const key of ['Enter', 'Tab', 'Escape', 'a']) {
        expect(keysAnsweredBy(attachSingleAnswerKeys).has(key)).toBe(false);
        expect(keysAnsweredBy(attachMultipleAnswerKeys).has(key)).toBe(false);
      }
    });
  });

  describe('the multiple-answer module registers no navigation-key handler (A11Y-018)', () => {
    it('answers to the activation key and to nothing else', () => {
      // The SET, not a count. A navigation key appearing fails this; the activation key
      // disappearing fails it too.
      expect(keysAnsweredBy(attachMultipleAnswerKeys)).toEqual(new Set([ACTIVATION_KEY]));
    });

    it('answers to no navigation key, named one at a time', () => {
      const answered = keysAnsweredBy(attachMultipleAnswerKeys);
      for (const key of NAVIGATION_KEYS) {
        expect(`${key}: ${answered.has(key)}`).toBe(`${key}: false`);
      }
    });

    it('holds for a group of one option, which stays this pattern rather than becoming the other', () => {
      // UI-SPEC E2 `zero-one-many`. A one-option multiple-answer question is one
      // independently tabbable control, and D-11 exists so it does not flip when an author
      // adds a second correct answer.
      expect(keysAnsweredBy(attachMultipleAnswerKeys, 1)).toEqual(new Set([ACTIVATION_KEY]));
    });

    it('registers a listener for one event type only', () => {
      // A `keyup` or `keypress` interceptor would carry the same keys past the check above.
      const group = stubGroup();
      const detach = attachMultipleAnswerKeys(group, () => [stubOption()], {
        onActivate: () => {},
      });
      expect([...group.listeners.keys()]).toEqual(['keydown']);
      detach();
      expect([...(group.listeners.get('keydown') ?? [])]).toHaveLength(0);
    });

    it('names no navigation key in its source, so a comparison cannot hide in an empty branch', () => {
      // The probe above cannot see a comparison whose branch body does nothing. This can.
      for (const key of NAVIGATION_KEYS) {
        expect(`${key}: ${MULTIPLE_CODE.includes(key)}`).toBe(`${key}: false`);
      }
    });

    it('takes no option out of the tab order', () => {
      const options = [stubOption(), stubOption(), stubOption()];
      const detach = attachMultipleAnswerKeys(stubGroup(), () => options, { onActivate: () => {} });
      expect(options.map((option) => option.tabIndex)).toEqual([0, 0, 0]);
      detach();
    });
  });

  describe('the declared key set is read from the implementation rather than restated', () => {
    it('agrees with what the multiple-answer module answers to', () => {
      expect(new Set(multipleKeys)).toEqual(keysAnsweredBy(attachMultipleAnswerKeys));
    });

    it('agrees with what the single-answer module answers to', () => {
      expect(new Set(singleKeys)).toEqual(keysAnsweredBy(attachSingleAnswerKeys));
    });
  });

  describe('the two patterns share no implementation (K-6)', () => {
    it('shares no imported module between them', () => {
      const shared = [...importsOf(SINGLE_CODE)].filter((specifier) =>
        importsOf(MULTIPLE_CODE).has(specifier),
      );
      // A helper extracted to serve both is the shape K-6 forbids, and it is invisible to
      // every behavioural test on the day it is extracted.
      expect(shared).toEqual([]);
    });

    it('neither module imports the other', () => {
      expect([...importsOf(SINGLE_CODE)].some((s) => s.includes('keys-multiple'))).toBe(false);
      expect([...importsOf(MULTIPLE_CODE)].some((s) => s.includes('keys-single'))).toBe(false);
    });

    it('the import reader finds imports when a source has them', () => {
      // Without this, "they share nothing" is satisfied by a reader that finds nothing.
      const found = importsOf(stripComments(ELEMENT_SOURCE));
      expect(found.has('lit')).toBe(true);
      expect(found.size).toBeGreaterThanOrEqual(3);
    });

    it('the comment stripper removes both comment forms', () => {
      // Both modules argue at length about the other one. Without stripping, the source
      // scans above would match the argument rather than the code.
      expect(stripComments('const a = 1; // ArrowDown\n')).not.toContain('ArrowDown');
      expect(stripComments('/* Home */\nconst a = 1;')).not.toContain('Home');
      expect(stripComments('/* x */ const a = 1; // y').trim()).toBe('const a = 1;');
    });

    it('the stripped sources are still the modules and not empty text', () => {
      expect(SINGLE_CODE).toContain('attachSingleAnswerKeys');
      expect(MULTIPLE_CODE).toContain('attachMultipleAnswerKeys');
    });
  });

  describe('both modules refuse to attach without what they exist to deliver to', () => {
    it('refuses a missing activation callback', () => {
      // Attaching without it would take the activation key away from the control and deliver
      // it nowhere: a question the learner cannot answer, and nothing reporting why.
      expect(() => attachSingleAnswerKeys(stubGroup(), () => [])).toThrow(TypeError);
      expect(() => attachMultipleAnswerKeys(stubGroup(), () => [])).toThrow(TypeError);
    });

    it('refuses a group that is not an event target and an accessor that is not a function', () => {
      expect(() => attachSingleAnswerKeys({}, () => [], { onActivate: () => {} })).toThrow(
        TypeError,
      );
      expect(() => attachMultipleAnswerKeys({}, () => [], { onActivate: () => {} })).toThrow(
        TypeError,
      );
      expect(() => attachSingleAnswerKeys(stubGroup(), null, { onActivate: () => {} })).toThrow(
        TypeError,
      );
      expect(() => attachMultipleAnswerKeys(stubGroup(), null, { onActivate: () => {} })).toThrow(
        TypeError,
      );
    });
  });
});
