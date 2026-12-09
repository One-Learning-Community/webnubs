// The evidence for a claim the whole accessibility tier's output makes.
//
// ── WHAT THIS FILE IS ──
//
// D-06 refuses rule filtering outright: no `withTags`, no disabled-rule list, no subtree
// scoping, ever. What it does instead is make the two served documents conformant on their
// own, so that any violation in a real run is attributable to the WIDGET by construction.
// `src/harness.html`'s header carries that argument in full.
//
// This file is the other half of it. A construction is only worth what its control is
// worth, and without an executed assertion that the empty page contributes zero violations,
// "every violation is the widget's" is an assumption dressed as a construction — a sentence
// in a header that nobody has ever checked, attached to a report a third party is invited
// to publish as a conformance claim about their own artifact.
//
// ── WHY DELETING IT WOULD BE WORSE THAN IT LOOKS ──
//
// Nothing in this file grades a widget, so a run that dropped it would look identical: the
// MCQ tier would still be green, the shippable tier would still emit its verdict, and the
// EARL artifact would still say what it says. The only thing that would change is that the
// tier's central claim would have stopped being backed by anything. A page-level defect
// introduced six months from now — a heading demoted, a landmark refactored away, a
// stylesheet added "just for debugging" — would then be attributed to whatever widget
// happened to be under test, and the report would name a third party's artifact for it.
//
// ── THE CONTROL'S OWN CONTROL ──
//
// An assertion that has never been seen to fail is a function that returns `pass`
// (`tests/protocol.spec.js`'s header states the rule). A negative control that has never
// been run against a non-conformant harness is exactly that, so the second describe block
// below serves a deliberately defective document and requires the control to fire, naming
// the rule. The defect is introduced by varying what is SERVED for that one test and never
// by editing the committed template: a test that rewrote a source file would leave a
// checkout's conformance depending on whether that test had finished.
//
// ── THE SAME ANALYSIS PATH AS THE TIER ──
//
// The analysis runs through `analyseRaw` from `src/assertions/accessibility.js`, which is
// what the shippable tier calls. A control that used a different path would prove something
// about a path the tier does not take.
//
// ── NO WIDGET IS NEEDED, SO NO BUILT-MODULE GUARD APPLIES ──
//
// Both documents are graded EMPTY. That is the whole point, and it means this file has no
// dependency on `widgets/` and never skips: a third party running
// `npx @webnubs/conformance ./their-widget.js` gets this control too, because the page they
// are graded on is the page it grades.

import { expect, test } from '@playwright/test';

import { analyseRaw } from '../src/assertions/accessibility.js';
import { FRAME_PATH, startServer } from '../src/server.js';

/**
 * The passed-node count an analysis of a blank document reports.
 *
 * READ FROM `tests/studio-a11y.spec.js` RATHER THAN INVENTED. That file records the
 * measurement — an empty `<body>` yields FOUR passed nodes and no `color-contrast` entry at
 * all — and `tests/mcq-a11y.spec.js` cites the same number. A second, independently chosen
 * baseline would be a second thing to keep true.
 *
 * It is a BASELINE and not a floor on this tier. Nothing here concludes anything from a
 * count above it except that the analysis looked at more than a blank page; the shippable
 * tier's floor is derived from this control's own measured counts elsewhere.
 */
const BLANK_DOCUMENT_PASSED_NODES = 4;

/**
 * The two documents this suite serves and navigates to, both graded with nothing mounted.
 *
 * `src/harness.html` and `src/frame.html`, the second named through the route constant the
 * server exports rather than as a second copy of the path. Both are covered because both get
 * navigated to and analysed, and a frame document with no landmark contributes findings to an
 * isolated-transport run that look exactly like the widget's (UI-SPEC H-5).
 */
const DOCUMENTS = Object.freeze([
  { name: 'the harness page', path: '/harness.html' },
  { name: 'the isolation frame document', path: FRAME_PATH },
]);

/** @type {{url: string, close: () => Promise<void>} | null} */
let harness = null;

test.beforeAll(async () => {
  // PORT ZERO. Three engines run as three projects and this file may run in more than one
  // worker at a time; a fixed port would make the second one fail to bind, or worse, reach
  // the first one's listener.
  //
  // NO WIDGET. `startServer` with no `widget` renders both documents with a null widget URL,
  // so nothing mounts itself and the mount point stays empty without this file doing
  // anything to keep it that way.
  harness = await startServer({ port: 0 });
});

test.afterAll(async () => {
  await harness?.close();
  harness = null;
});

/**
 * Every violating rule as an identifier and the selectors it fired on.
 *
 * REPORTED INSTEAD OF COUNTED, because "expected 3 to be 0" sends the reader to run the
 * analysis again by hand to find out what broke — `tests/mcq-a11y.spec.js` draws the same
 * distinction for the same reason.
 *
 * THE SELECTORS ARE CARRIED VERBATIM. Under the raw reporter a node's selector is often a
 * NESTED ARRAY naming a shadow-piercing path rather than a string, and joining the segments
 * produces a selector that matches nothing, because each segment crosses a shadow boundary.
 * `JSON.stringify` renders either form without flattening it.
 *
 * @param {{id: string, selectors: unknown[]}[]} violatingRules
 * @returns {string}
 */
const describeViolations = (violatingRules) =>
  violatingRules
    .map((rule) => `${rule.id}: ${rule.selectors.map((value) => JSON.stringify(value)).join(', ')}`)
    .join('\n') || '(none)';

test.describe('the served documents, analysed with nothing mounted', () => {
  for (const { name, path } of DOCUMENTS) {
    test(`${name} contributes zero accessibility violations of its own`, async ({ page }) => {
      await page.goto(`${harness.url}${path}`);

      // ── ANTI-VACUITY, AND IT IS FIRST RATHER THAN LAST. Every assertion below is
      // satisfied by a page on which nothing was served at all: a document that failed to
      // render reports no violations, which is exactly what a clean control looks like. So
      // the check that the document arrived and is in the state being graded — attached and
      // EMPTY — comes before anything is concluded from an empty violation list. ──
      const mount = page.locator('#webnubs-mount');
      await expect(
        mount,
        'the document served no mount point, so nothing was graded',
      ).toBeAttached();
      await expect(
        mount,
        'the mount point is not empty, so this is not the empty-page control it reports being',
      ).toBeEmpty();

      const { violations, violatingRules, passedNodes } = await analyseRaw(page);

      expect(
        passedNodes,
        `the analysis inspected ${passedNodes} nodes. An analysis of a blank document ` +
          `reports ${BLANK_DOCUMENT_PASSED_NODES} and no violations, which is ` +
          'indistinguishable from a clean control unless this baseline is here.',
      ).toBeGreaterThan(BLANK_DOCUMENT_PASSED_NODES);

      expect(
        describeViolations(violatingRules),
        'this document contributes violations of its own, so "every violation in a real run ' +
          'is the widget\'s" is no longer a construction — it is an assumption, and the ' +
          'findings above would be attributed to whatever widget was under test. Fix the ' +
          'document. Do not filter the rule.',
      ).toBe('(none)');

      expect(violations, 'violating nodes on a document with nothing mounted').toBe(0);
    });
  }
});

test.describe("the control's own control", () => {
  test('a harness document with its landmark removed makes the control fire', async ({ page }) => {
    const target = `${harness.url}/harness.html`;

    // THE DEFECT IS INTRODUCED IN WHAT IS SERVED FOR THIS ONE TEST, NEVER IN THE COMMITTED
    // TEMPLATE. A test that edited `src/harness.html` would make a checkout's conformance
    // depend on whether that test had finished — and on a three-engine run, on which engine
    // reached it first. The document is fetched exactly as the server rendered it and its
    // landmark tags are removed on the way through, so everything else about it, including
    // the generated import map, is the real thing.
    await page.route(target, async (route) => {
      const response = await route.fetch();
      const served = await response.text();
      await route.fulfill({
        body: served.replaceAll('<main>', '').replaceAll('</main>', ''),
        contentType: 'text/html; charset=utf-8',
      });
    });

    await page.goto(target);

    // The same anti-vacuity check, and it does more work here than above: a request that
    // failed outright would also produce a non-empty violation list further down, for
    // reasons having nothing to do with the defect this test introduced.
    const mount = page.locator('#webnubs-mount');
    await expect(mount, 'the defective document served no mount point').toBeAttached();
    await expect(mount).toBeEmpty();

    const { violatingRules } = await analyseRaw(page);
    const firedRules = violatingRules.map((rule) => rule.id);

    expect(
      firedRules.length,
      'the control reported nothing against a document with no landmark at all. It therefore ' +
        'reports nothing against a page-level defect, and its green result above establishes ' +
        'nothing whatsoever.',
    ).toBeGreaterThan(0);

    // NAMED, NOT COUNTED. A non-zero length is satisfied by any violation from any cause —
    // including one this test introduced by accident — so the rule the removed landmark is
    // supposed to trip is asserted by name.
    expect(
      firedRules,
      `a document with no landmark fired ${describeViolations(violatingRules)} but not the ` +
        'rule that names the missing landmark, so the control is firing for some other reason',
    ).toContain('landmark-one-main');
  });
});
