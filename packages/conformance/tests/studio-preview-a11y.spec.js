// Automated accessibility analysis of the studio's PREVIEW PANEL, in two states, scoped to
// the panel, in three engines.
//
// WHY THIS IS A SECOND FILE RATHER THAN TWO MORE POINTS IN `studio-a11y.spec.js` (U4-10).
// That spec navigates to the bare application path, so the default bundle loads; D-29 keeps
// the preview off that bundle deliberately, and the consequences are load-bearing rather
// than tidy — its shadow-root census asserts ZERO and its passed-node floors were calibrated
// against exactly that document. Putting the preview in front of it would move all three at
// once. So the preview gets its own file, with its own navigation, its own scope and its own
// floors, and the two calibrations never touch. `studio-a11y.spec.js` passing UNCHANGED is
// this file's control: if the preview ever reaches the default screen, that spec fails and
// says so, rather than this one quietly absorbing the difference.
//
// AND WHY IT EXISTS AT ALL. The preview is the one new visual surface this phase adds — a
// panel, a stage, a widget's own open shadow root, a staleness notice and a three-row
// readout — on a project that treats WCAG 2.1 AA as a procurement gate. A new surface with
// no automated assertion anywhere is an unenforced claim, which is what `05.1-UI-SPEC.md`
// Finding 6 records. This file closes it rather than deferring it.
//
// THE BUILDER IS SCOPED, WHICH THE TWO ANALOGS ARE NOT. `studio-a11y.spec.js` and
// `flashcard-a11y.spec.js` both analyse the whole document, correctly — each of them IS the
// document it grades. This one is not: the page it loads is the studio, and an unscoped
// analysis here would re-grade the form, the toolbar and the content view, so a change to
// the studio's chrome would move this spec's numbers and the failure would point at the
// preview. Scoping to `.wn-preview` is what keeps the two calibrations independent.
//
// WHAT A GREEN RUN ESTABLISHES, AND WHAT IT DOES NOT. The same limits `studio-a11y.spec.js`
// states at length and they are not restated: automated analysis is a floor covering a
// documented minority of WCAG, and nothing here should be cited as "the preview passes WCAG
// 2.1 AA". Two things are worth adding for THIS surface. The widget on the stage renders
// against its own token fallbacks rather than the studio's, so the contrast pairs analysed
// here are not the ones `flashcard-a11y.spec.js` analysed — that is the reason this file
// analyses the widget in situ instead of trusting the widget's own spec. And the stage is a
// shadow BOUNDARY: axe traverses open roots and cannot see closed ones at all, so the count
// below is evidence about a widget whose root is open and says nothing about one that is not.
//
// ONE HOLE, MEASURED AND RECORDED RATHER THAN LEFT FOR SOMEBODY TO FIND. In the mounted
// state axe returns THREE `color-contrast` results as `incomplete` — the front face's label,
// its content, and a `<strong>` inside that content. `incomplete` is axe's cantTell, not a
// pass and not a violation: those elements paint on transparent backgrounds, which is
// correct, because the stage strips the studio's token layer so the widget renders on its
// own documented fallbacks. Their computed colours were read directly —
// `rgb(22,25,29)` and `rgb(66,74,87)` on the panel surface — and both are comfortable, but a
// computed-colour read is not what this file asserts and it is not turned into one here. The
// residue is the same residue `flashcard-a11y.spec.js` handles with its own contrast walk,
// and pointing that walk at a widget inside the studio is work this plan did not do.

import process from 'node:process';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { REQUIRE_STUDIO_APP_ENV, STUDIO_APP_BUILT, STUDIO_APP_ROOT } from '../playwright.config.js';
import { APP_PATH } from '../src/server.js';

/**
 * The page this spec grades, which is the one difference that matters.
 *
 * `studio-a11y.spec.js` navigates with NO query string and that is the whole of D-29. The
 * selection is a KEY out of a closed set the application writes down at build time, never an
 * address — see `apps/studio-harness/src/bundle-set.js`.
 */
const PREVIEW_PATH = `${APP_PATH}?bundle=flashcard`;

/** The panel, and the two things inside it this file waits on. */
const PANEL = '.wn-preview';
const STAGE = '.wn-preview__stage';
const STALE_NOTICE = '.wn-preview__stale';

/**
 * The floor on nodes inspected inside the panel, in each of the two states.
 *
 * THIS SPEC'S OWN NUMBERS, MEASURED, AND DELIBERATELY NOT `studio-a11y.spec.js`'s. Those are
 * the other page's, taken against the whole document; restating them here is precisely the
 * coupling D-29 forbids, and they would be wrong by an order of magnitude besides.
 *
 * MEASURED 2026-08-21 against the built application, and the three engines agreed exactly:
 * the mounted panel yields 47 passed nodes and the stale panel 48, in chromium, firefox and
 * webkit alike.
 *
 * WHAT THE EMPTY CASE ACTUALLY DOES, MEASURED RATHER THAN ASSUMED, because it changes what
 * this floor is for. A scoped analysis whose `include` selector matches nothing THROWS —
 * `No elements found for include in page Context` — rather than reporting zero passes and no
 * violations. So the vacuous-green failure mode the unscoped analogs guard against with a
 * floor cannot occur here; scoping fails loudly. The floor still earns its place for the
 * case scoping does not cover: a panel that is present and has stopped rendering its
 * contents. Set at 30 — below the measurement with room for an ordinary edit to the chrome,
 * and far above what the heading alone would produce.
 */
const PASSED_NODE_FLOOR = 30;

/**
 * The floor on nodes the contrast rule itself inspected inside the panel.
 *
 * PRESENCE ALONE IS NOT ENOUGH — a contrast rule that ran against one element is in the
 * passed list and establishes nothing. It matters more here than on the other page: the
 * stage resets the studio's whole token layer, so the widget inside it paints on its own
 * documented fallbacks, and those pairs are analysed nowhere else in this suite. Measured
 * 2026-08-21: 13 in the mounted state and 14 in the stale one, in all three engines.
 *
 * THE COUNT IS NOT WHAT PROVES THE SHADOW BOUNDARY WAS CROSSED, and it must not be made to.
 * Three of those thirteen are inside the widget's root and ten are panel chrome, so a floor
 * high enough to notice the widget dropping out would be a floor an ordinary chrome edit
 * breaks. The boundary is asserted directly instead, on the SHAPE of the targets — see
 * `shadowScopedNodes` below.
 */
const CONTRAST_NODE_FLOOR = 8;

// See `tests/studio-csp.spec.js` for the argument. Duplicated rather than shared: it is six
// lines, and a helper module in `tests/` is a published file whose only consumer is this
// repository's own three specs. Copying them and saying so is the same answer the dependency
// boundary gives one layer up.
if (process.env[REQUIRE_STUDIO_APP_ENV] === '1' && !STUDIO_APP_BUILT) {
  throw new Error(
    `${REQUIRE_STUDIO_APP_ENV}=1 was set and there is no built application at ` +
      `${STUDIO_APP_ROOT}. Run \`pnpm --filter @webnubs/studio-harness build\` first; ` +
      'skipping this gate would report success for a check that did not run.',
  );
}

/**
 * Run the analysis over the preview panel and its subtree, and reduce it to the three
 * numbers the assertions need.
 *
 * Duplicated from `tests/studio-a11y.spec.js` rather than shared, on the same terms as the
 * guard above, and with ONE deliberate difference: the `include`. No `withTags` filter —
 * restricting to the WCAG tag set would narrow what can fail, and a gate that runs fewer
 * rules than it could is a gate somebody has already negotiated with.
 *
 * `shadowScopedNodes` IS THE FOURTH NUMBER AND THE ANALOGS HAVE NO EQUIVALENT, because
 * neither of them analyses a widget inside somebody else's page. axe reports a target inside
 * a shadow root as a NESTED array — `[['webnubs-flashcard', '.flip']]` — and as a flat one
 * otherwise, so counting the nested ones answers "did the analysis get inside the widget"
 * directly rather than through a total that panel chrome also contributes to.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<{violations: object[], passedNodes: number, contrastNodes: number|null,
 *   shadowScopedNodes: number}>}
 */
async function analysePreview(page) {
  const result = await new AxeBuilder({ page }).include(PANEL).analyze();
  const contrast = result.passes.find((rule) => rule.id === 'color-contrast') ?? null;
  return {
    violations: result.violations,
    passedNodes: result.passes.reduce((total, rule) => total + rule.nodes.length, 0),
    contrastNodes: contrast === null ? null : contrast.nodes.length,
    shadowScopedNodes: result.passes.reduce(
      (total, rule) => total + rule.nodes.filter((node) => Array.isArray(node.target[0])).length,
      0,
    ),
  };
}

/**
 * Every violation as a rule identifier and the selectors it fired on.
 *
 * Duplicated from `tests/studio-a11y.spec.js`, verbatim, for the reason given above.
 * Reported instead of a count, because "expected 3 to be 0" sends the reader to run the
 * analysis again by hand and the run that found it has the answer already.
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

test.describe('the studio preview panel is free of detectable accessibility violations', () => {
  test.skip(!STUDIO_APP_BUILT, 'the studio application is not built in this checkout');

  test('in the mounted state and in the stale state, which render different markup', async ({
    page,
  }) => {
    await page.goto(PREVIEW_PATH);

    // ── THE PANEL IS MOUNTED, AND THE WIDGET IS ON THE STAGE. ──
    //
    // ANTI-VACUITY, AND THIS ONE IS NOT DECORATIVE. The panel has two ABSENCE states — the
    // nothing-to-preview line and the never-became-available line — and both render a short
    // paragraph inside `.wn-preview` that would satisfy a scoped analysis with no
    // violations. Waiting on the STAGE's element child is what distinguishes "the widget
    // rendered and was analysed" from "the panel said it had nothing to show". The whole
    // phase caught this class of hole four times before this file existed.
    await expect(page.locator(PANEL)).toBeVisible();
    await expect(page.locator(`${STAGE} > *`)).toHaveCount(1);

    // The widget's own open shadow root, counted through the stage. It is the boundary the
    // analysis has to cross to be about the widget at all, and axe cannot cross a closed
    // one — so a widget that closed its root would silently remove itself from this gate,
    // and this assertion is where that would be caught rather than inferred.
    const stageShadowRoots = await page.evaluate((stage) => {
      const child = document.querySelector(stage)?.firstElementChild ?? null;
      return child === null || child.shadowRoot === null ? 0 : 1;
    }, STAGE);
    expect(
      stageShadowRoots,
      'the element on the stage exposes no open shadow root, so the analysis below cannot ' +
        'see inside the widget and this gate is about the panel chrome only',
    ).toBe(1);

    await expect(page.locator(STALE_NOTICE)).toHaveCount(0);
    const mounted = await analysePreview(page);

    expect(
      mounted.passedNodes,
      'the analysis inspected too few nodes to be about the preview panel. An analysis ' +
        'scoped to an element that is not there reports zero and no violations, which is ' +
        'indistinguishable from a clean pass unless this floor is here.',
    ).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
    expect(
      describeViolations(mounted.violations),
      'accessibility violations with the widget mounted on the stage',
    ).toBe('(none)');
    expect(
      mounted.contrastNodes,
      'the contrast rule did not run inside the panel. It needs computed style and layout, ' +
        'so it is the check most likely to be silently skipped — and the stage resets the ' +
        "studio's token layer, so these pairs are analysed nowhere else in this suite.",
    ).toBeGreaterThanOrEqual(CONTRAST_NODE_FLOOR);
    expect(
      mounted.shadowScopedNodes,
      'no analysed node lay inside the widget\'s shadow root, so this run graded the panel ' +
        'chrome and nothing else. Every number above would be satisfied by a panel with an ' +
        'empty stage in it, which is the shape of a widget that failed to render.',
    ).toBeGreaterThan(0);

    // ── THE STALE STATE, WHICH IS A SECOND RUN AND NOT A SECOND ASSERTION. ──
    //
    // The notice exists ONLY here: the preview holds the last document that could be
    // rendered, and the notice is the if-and-only-if consequence of the document the author
    // now has differing from the one on the element. One analysis cannot cover both states,
    // so there are two.
    //
    // TYPED WITHOUT LEAVING THE FIELD, DELIBERATELY. The settle moment is the blur; typing
    // and staying is exactly the condition the notice describes.
    await page.locator('[data-wn-pointer="/cards/0/front"] textarea').first().fill('Rewritten');
    await expect(page.locator(STALE_NOTICE)).toHaveCount(1);
    const stale = await analysePreview(page);

    expect(
      stale.passedNodes,
      'the stale analysis inspected too few nodes to be about the preview panel',
    ).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
    expect(
      describeViolations(stale.violations),
      'accessibility violations with the staleness notice rendered',
    ).toBe('(none)');
    expect(stale.contrastNodes, 'the contrast rule did not run in the stale state').toBeGreaterThanOrEqual(
      CONTRAST_NODE_FLOOR,
    );

    // THE STALE STATE SAW STRICTLY MORE MARKUP, WHICH IS WHAT MAKES "TWO STATES" MEAN TWO.
    // Two analyses of one unchanged panel would satisfy every floor above and would be one
    // analysis reported twice — the failure mode of a notice that rendered nothing.
    expect(
      stale.passedNodes,
      'the stale analysis did not inspect strictly more markup than the mounted one ' +
        `(${mounted.passedNodes}, ${stale.passedNodes}), so the staleness notice rendered ` +
        'nothing and this gate covered less than it reports.',
    ).toBeGreaterThan(mounted.passedNodes);
  });
});
