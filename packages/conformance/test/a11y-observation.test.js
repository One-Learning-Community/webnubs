// The five numbers the accessibility tier derives from one raw analysis.
//
// WHY THIS FILE EXISTS AT ALL. `analyseRaw(page)` needs a browser, a served widget and a
// rendered document, and none of those has anything to do with the property under test
// here — which is a fold over an array of plain objects. So the fold is a separate
// exported function and this file drives it directly, with manufactured raw results that
// put a known number on the other side of every branch. A test that could only reach this
// arithmetic through a real analysis would be measuring the MCQ's markup, and the numbers
// would move whenever the widget did.
//
// THE MANUFACTURED SHAPE IS THE RAW ONE, AND THAT IS LOAD-BEARING. Every node object below
// wraps a nested node object carrying `selector`, because that is what
// `tests/raw-reporter-shape.spec.js` observed a real analysis returning. If these fixtures
// used the aggregate shape's `target` field, this file would certify a fold that reads a
// field the runtime value does not have — a green suite over a function that returns
// `undefined` for every selector in production.
//
// This spec lives in `test/` (singular). `packages/conformance/tests/` is the Playwright
// directory, and the root `vitest.config.ts` node project includes
// `packages/*/test/**/*.test.{js,ts}`.

import { describe, expect, it } from 'vitest';

import { deriveObservation } from '../src/assertions/accessibility.js';

/**
 * One raw node, in the shape a real analysis returns.
 *
 * @param {string} selector The CSS selector, at `node.node.selector` and nowhere else.
 * @returns {object}
 */
const node = (selector) => ({ node: { selector, source: `<div class="${selector}"></div>` } });

/**
 * One raw entry — one RULE, with its own four node arrays.
 *
 * @param {string} id
 * @param {{passes?: object[], violations?: object[], incomplete?: object[]}} [arrays]
 * @returns {object}
 */
const rule = (id, { passes = [], violations = [], incomplete = [] } = {}) => ({
  id,
  passes,
  violations,
  incomplete,
  inapplicable: [],
});

describe('deriveObservation folds one raw analysis into five numbers', () => {
  it('counts violating NODES rather than violating rules, and names every selector', () => {
    const observation = deriveObservation([
      rule('color-contrast', { violations: [node('.stem'), node('.option-label')] }),
    ]);

    // NODES, NOT RULES. One rule firing on two elements is two things a developer has to
    // fix. A count of rules would report 1 and read as half the work.
    expect(observation.violations).toBe(2);
    expect(observation.violatingRules).toHaveLength(1);
    expect(observation.violatingRules[0].id).toBe('color-contrast');
    expect(observation.violatingRules[0].selectors).toEqual(['.stem', '.option-label']);
  });

  it('sums passing nodes across every rule', () => {
    const observation = deriveObservation([
      rule('region', { passes: [node('.a'), node('.b'), node('.c')] }),
      rule('aria-valid-attr', { passes: [node('.d'), node('.e')] }),
    ]);

    expect(observation.passedNodes).toBe(5);
  });

  it('names every rule that reported incomplete, and only those', () => {
    const observation = deriveObservation([
      rule('color-contrast', { incomplete: [node('.tinted')] }),
      rule('region', { passes: [node('.a')] }),
    ]);

    expect(observation.incompleteRules).toEqual(['color-contrast']);
  });

  it('reports the contrast rule’s passing node count when the rule ran', () => {
    const observation = deriveObservation([
      rule('color-contrast', { passes: [node('.a'), node('.b'), node('.c'), node('.d')] }),
    ]);

    expect(observation.contrastNodes).toBe(4);
  });

  it('reports null, not zero, when the contrast rule produced no entry at all', () => {
    const observation = deriveObservation([rule('region', { passes: [node('.a')] })]);

    // NULL AND ZERO ARE DIFFERENT CLAIMS AND THE DIFFERENCE IS THE WHOLE POINT. Zero says
    // the rule ran and inspected nothing. Null says the rule did not run. `color-contrast`
    // needs computed style and layout and is the first check to vanish when an analysis is
    // not really looking at a rendered document, so collapsing the two would let the tier
    // report a clean contrast result for a run in which contrast was never checked.
    expect(observation.contrastNodes).toBeNull();
  });

  it('distinguishes a contrast rule that ran and found nothing from one that did not run', () => {
    const ranAndFoundNothing = deriveObservation([rule('color-contrast', { passes: [] })]);
    const didNotRun = deriveObservation([rule('region', { passes: [node('.a')] })]);

    expect(ranAndFoundNothing.contrastNodes).toBe(0);
    expect(didNotRun.contrastNodes).toBeNull();
    expect(ranAndFoundNothing.contrastNodes).not.toBe(didNotRun.contrastNodes);
  });

  it('folds all five numbers out of one pass over a mixed array', () => {
    const observation = deriveObservation([
      rule('color-contrast', { passes: [node('.a'), node('.b')], incomplete: [node('.tinted')] }),
      rule('region', { passes: [node('.c')], violations: [node('.orphan')] }),
      rule('label', { violations: [node('.unlabelled-1'), node('.unlabelled-2')] }),
      rule('aria-hidden-body', { passes: [] }),
    ]);

    expect(observation).toMatchObject({
      violations: 3,
      passedNodes: 3,
      contrastNodes: 2,
      incompleteRules: ['color-contrast'],
    });
    expect(observation.violatingRules).toEqual([
      { id: 'region', selectors: ['.orphan'] },
      { id: 'label', selectors: ['.unlabelled-1', '.unlabelled-2'] },
    ]);
  });

  it('carries the raw array through untouched, so the EARL artifact derives from the same observation', () => {
    // ONE OBSERVATION, TWO CONSUMERS. The verdict reads the derived numbers and the EARL
    // report reads the array. A second analysis would be a second observation of a page
    // that may have moved between them, which CONFORM-007 argues against — so the array is
    // handed back rather than discarded.
    const raw = [rule('region', { passes: [node('.a')] })];
    const observation = deriveObservation(raw);

    expect(observation.raw).toBe(raw);
  });

  it('carries a shadow-piercing selector verbatim, as the nested array axe actually returns', () => {
    // THE SELECTOR IS NOT ALWAYS A STRING, AND FOR THIS PROJECT IT USUALLY IS NOT. Measured
    // against the built MCQ: a passing node's `node.selector` came back as
    // `[["#question", ".options"]]` — a nested array naming the shadow-piercing path from
    // the document to the element, because the element is inside a shadow root. Every
    // WebNubs widget renders into a shadow root, so the array form is the ORDINARY case and
    // the plain string is the exception. Fixtures that only ever used strings would leave
    // the fold certified against a shape production never produces.
    //
    // CARRIED VERBATIM RATHER THAN JOINED OR FLATTENED. Each segment crosses a shadow
    // boundary, so `.join(' ')` produces a selector that matches nothing — a developer
    // pasting it into a console gets an empty result and concludes the finding was stale.
    const shadowSelector = [['#question', '.options']];
    const observation = deriveObservation([
      { id: 'color-contrast', violations: [{ node: { selector: shadowSelector } }] },
    ]);

    expect(observation.violatingRules[0].selectors).toEqual([shadowSelector]);
    expect(observation.violatingRules[0].selectors[0]).toBe(shadowSelector);
  });

  it('reports zeroes rather than throwing on an entry with missing node arrays', () => {
    // A rule that produced no findings of a given kind may omit the array rather than
    // carry an empty one. Throwing here would turn a quiet result into a crash that ends
    // the run with no verdict for any requirement at all.
    const observation = deriveObservation([{ id: 'region' }]);

    expect(observation).toMatchObject({
      violations: 0,
      violatingRules: [],
      incompleteRules: [],
      passedNodes: 0,
      contrastNodes: null,
    });
  });
});
