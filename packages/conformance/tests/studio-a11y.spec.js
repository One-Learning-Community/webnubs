// Automated accessibility analysis of the rendered editor, at three lifecycle points,
// in three engines.
//
// WHAT A GREEN RUN HERE ESTABLISHES, AND WHAT IT DOES NOT. Automated analysis covers a
// well-documented minority of WCAG — roughly 57% of the criteria by Deque's own
// measurement, and less than that by any measure that weights the criteria a form gets
// wrong. This gate is a FLOOR. It catches an unlabelled control, an insufficient
// contrast pair, a duplicated landmark, a heading that skipped a level; it cannot see
// whether the reading order makes sense, whether an error message says anything useful,
// or whether a keyboard user can finish the task. Those obligations are asserted by the
// browser tests in the studio package — focus movement, focus scoping, the one
// live region, announcement ordering, reflow at 320px — and the remainder is manual.
// Nothing here should be cited as "the studio passes WCAG 2.1 AA".
//
// WHY REAL BROWSERS. `color-contrast` does not work under an approximated DOM at all —
// it needs computed style and layout — and it is precisely the rule the colour token
// table was computed against. A suite that ran this analysis under JSDOM would silently
// drop the one check the design work was validated by. That is also why the contrast
// rule's PRESENCE in the passed list is asserted below rather than inferred from an
// empty violation list: a rule that never ran contributes nothing to either list, and
// "no contrast violations" is exactly what a skipped contrast rule looks like.
//
// SHADOW ROOTS, STATED HONESTLY. axe-core traverses OPEN shadow roots by default and
// cannot traverse closed ones at all — a closed root does not fail this tier, it
// silently removes itself from it, which is why the specification requires
// `attachShadow({mode: 'open'})` normatively. Two facts follow and both are recorded
// rather than implied. First, a closed root is UNDETECTABLE from page script:
// `element.shadowRoot` is null for a closed root and for an element with no root, and
// nothing distinguishes them. The suite's real check for this is
// `assertOpenShadowRoot` in `src/assertions/element-contract.js`, which has the element
// under test and can tell those two apart. Second, MEASURED 2026-08-16, this page
// currently carries ZERO shadow roots: the studio is plain DOM, and the only shadow
// boundary in its neighbourhood belongs to a third-party custom field, which this
// demonstration registers none of. So the census below is a TRIPWIRE for the day one
// appears, not evidence about one today.
//
// THE ANALYSIS DEPENDENCY IS THE ONE THE PACKAGE ALREADY DECLARES. A second analysis
// engine on one page would be two copies of axe-core competing for the same document,
// which is the class of problem this repository spends real effort avoiding for Lit.

import process from 'node:process';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { REQUIRE_STUDIO_APP_ENV, STUDIO_APP_BUILT, STUDIO_APP_ROOT } from '../playwright.config.js';
import { APP_PATH } from '../src/server.js';

/**
 * The floor on inspected nodes at each of the three points.
 *
 * NODES AND NOT RULES, WHICH IS THE DIFFERENCE BETWEEN A FLOOR AND A DECORATION. The
 * passed-RULE count is 35 at all three points and would be 35 against a page carrying
 * one of everything and nothing else; the passed-NODE count is how much document the
 * analysis actually looked at.
 *
 * CALIBRATED AGAINST A BLANK DOCUMENT RATHER THAN GUESSED. Measured 2026-08-16: an
 * empty `<body>` yields FOUR passed nodes and NO `color-contrast` entry at all. The
 * live page yields 225, 311 and 405 at the three points below. The floors sit between
 * those, close enough to the measurements to catch a lifecycle step that silently did
 * nothing and far enough below to survive an ordinary edit to the demonstration.
 */
const PASSED_NODE_FLOOR = Object.freeze([150, 250, 330]);

/**
 * The floor on nodes the contrast rule itself inspected.
 *
 * PRESENCE ALONE IS NOT ENOUGH. A contrast rule that ran against one element is in the
 * passed list and establishes nothing about a form. Measured: 37, 59 and 70.
 */
const CONTRAST_NODE_FLOOR = 20;

// See `tests/studio-csp.spec.js` for the argument. Duplicated rather than shared: it is
// six lines, and a helper module in `tests/` is a published file whose only consumer is
// this repository's own two specs.
if (process.env[REQUIRE_STUDIO_APP_ENV] === '1' && !STUDIO_APP_BUILT) {
  throw new Error(
    `${REQUIRE_STUDIO_APP_ENV}=1 was set and there is no built application at ` +
      `${STUDIO_APP_ROOT}. Run \`pnpm --filter @webnubs/studio-harness build\` first; ` +
      'skipping this gate would report success for a check that did not run.',
  );
}

/**
 * Run the analysis and reduce it to the three numbers the assertions need.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<{violations: object[], passedNodes: number, contrastNodes: number|null}>}
 */
async function analyse(page) {
  // No `withTags` filter. Restricting to the WCAG tag set would narrow what can fail,
  // and a gate that runs fewer rules than it could is a gate somebody has already
  // negotiated with.
  const result = await new AxeBuilder({ page }).analyze();
  const contrast = result.passes.find((rule) => rule.id === 'color-contrast') ?? null;
  return {
    violations: result.violations,
    passedNodes: result.passes.reduce((total, rule) => total + rule.nodes.length, 0),
    contrastNodes: contrast === null ? null : contrast.nodes.length,
  };
}

/**
 * Every violation as a rule identifier and the selectors it fired on.
 *
 * REPORTED INSTEAD OF A COUNT, because "expected 3 to be 0" sends the reader to run the
 * analysis again by hand to find out what broke, and the run that found it has the
 * answer already.
 *
 * @param {object[]} violations
 * @returns {string}
 */
const describeViolations = (violations) =>
  violations
    .map(
      (rule) => `${rule.id}: ${rule.nodes.map((node) => JSON.stringify(node.target)).join(', ')}`,
    )
    .join('\n') || '(none)';

test.describe('the rendered editor is free of detectable accessibility violations', () => {
  test.skip(!STUDIO_APP_BUILT, 'the studio application is not built in this checkout');

  test('at three lifecycle points, each exposing markup the others do not', async ({ page }) => {
    await page.goto(APP_PATH);

    // ── POINT 1 — on open, notice present, disclosure collapsed. ──
    await expect(page.locator('.wn-migration__heading-text')).toHaveText(
      'Content updated from version 1 to version 4',
    );
    await expect(page.locator('.wn-migration__step')).toHaveCount(0);
    const onOpen = await analyse(page);

    expect(
      onOpen.passedNodes,
      'the analysis on open inspected too few nodes to be about this form. An analysis ' +
        'that ran against a blank document reports four and no violations, which is ' +
        'indistinguishable from a clean pass unless this floor is here.',
    ).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR[0]);
    expect(describeViolations(onOpen.violations), 'accessibility violations on open').toBe(
      '(none)',
    );
    expect(
      onOpen.contrastNodes,
      'the contrast rule did not run on open. It is the check most likely to be silently ' +
        'skipped — it needs computed style and layout — and it is the one the colour token ' +
        'table was computed against, so its absence is a hole rather than a pass.',
    ).toBeGreaterThanOrEqual(CONTRAST_NODE_FLOOR);

    // ── POINT 2 — disclosure expanded, the group grown, one remove control confirming. ──
    await page.locator('.wn-migration__disclosure').click();
    await expect(page.locator('.wn-migration__step')).toHaveCount(3);
    await page.locator('.wn-repeat__add').first().click();
    await expect(page.locator('.wn-repeat__remove')).toHaveCount(3);
    // The confirmation state replaces the remove control with a question and two
    // answers, which is markup no other point in this lifecycle renders.
    await page.locator('.wn-repeat__remove').first().click();
    await expect(page.locator('.wn-repeat__confirm')).toHaveCount(1);
    const expanded = await analyse(page);

    expect(
      expanded.passedNodes,
      'the analysis with the chain expanded and the group grown inspected too few nodes',
    ).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR[1]);
    expect(
      describeViolations(expanded.violations),
      'accessibility violations with the chain expanded and a remove control confirming',
    ).toBe('(none)');
    expect(
      expanded.contrastNodes,
      'the contrast rule did not run at point 2',
    ).toBeGreaterThanOrEqual(CONTRAST_NODE_FLOOR);

    // ── POINT 3 — after a refused publish, with a field carrying its error chrome. ──
    await page.keyboard.press('Escape');
    await expect(page.locator('.wn-repeat__confirm')).toHaveCount(0);
    await page.locator('.wn-button--publish').click();
    await expect(page.locator('.wn-refusal')).toBeVisible();
    // A field holding a value its subschema refuses, so the error chrome is rendered by
    // the ORDINARY validation path rather than by the refusal — two different pieces of
    // markup, and the analysis should see both on one document.
    const title = page.locator('[data-wn-pointer="/title"] input');
    await title.fill('');
    await title.blur();
    await expect(page.locator('[data-wn-pointer="/title"]')).toHaveAttribute(
      'data-wn-invalid',
      'true',
    );
    const refused = await analyse(page);

    expect(
      refused.passedNodes,
      'the analysis after a refused publish inspected too few nodes',
    ).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR[2]);
    expect(
      describeViolations(refused.violations),
      'accessibility violations with the refusal summary and error chrome rendered',
    ).toBe('(none)');
    expect(
      refused.contrastNodes,
      'the contrast rule did not run at point 3',
    ).toBeGreaterThanOrEqual(CONTRAST_NODE_FLOOR);

    // EACH POINT SAW STRICTLY MORE THAN THE ONE BEFORE IT, WHICH IS THE ASSERTION THAT
    // MAKES "THREE POINTS" MEAN THREE. Three analyses of one unchanged document would
    // satisfy every floor above and would be one analysis reported three times — the
    // failure mode of a lifecycle step whose click landed on nothing.
    const inspected = `${onOpen.passedNodes}, ${expanded.passedNodes}, ${refused.passedNodes}`;
    const notAdvancing =
      'the three analyses did not inspect strictly more markup each time ' +
      `(${inspected}), so at least one lifecycle step rendered nothing new and this gate ` +
      'covered less than it reports.';
    expect(expanded.passedNodes, notAdvancing).toBeGreaterThan(onOpen.passedNodes);
    expect(refused.passedNodes, notAdvancing).toBeGreaterThan(expanded.passedNodes);

    // THE SHADOW-ROOT CENSUS. A tripwire rather than evidence — see this file's header.
    // Counted through open roots only, because a closed one is invisible from here.
    const shadowRoots = await page.evaluate(() => {
      let found = 0;
      const walk = (root) => {
        for (const element of root.querySelectorAll('*')) {
          if (element.shadowRoot === null) continue;
          found += 1;
          walk(element.shadowRoot);
        }
      };
      walk(document);
      return found;
    });
    expect(
      shadowRoots,
      'this page now carries shadow roots, and it carried none when this gate was ' +
        'written. That is not a failure — it means the automated tier can now be made to ' +
        'cover a shadow boundary, and that the openness of each root has become a real ' +
        "question. Extend `src/assertions/element-contract.js`'s open-root check to " +
        'whatever mounted them, then raise this number deliberately.',
    ).toBe(0);
  });
});
