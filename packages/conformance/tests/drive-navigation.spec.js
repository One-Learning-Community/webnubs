// The walker must not leave the document it is walking.
//
// ── THE DEFECT THIS FILE CLOSES ──
//
// `src/drive.js`'s focusable set begins `a[href]`, and its activation is
// `HTMLElement.prototype.click.call(element)`. A link is an ordinary thing for a widget to
// render — the reference Flashcard's own Markdown field type produces one — so the walk
// clicks anchors as a matter of course. Unguarded, the click navigates the harness page,
// and `assertAutomatedAccessibility` re-analyses after every activation unconditionally:
// whatever document is on screen next is folded into THIS widget's `A11Y-020` verdict and
// stamped into its EARL artifact under the harness page's address. A third party whose
// answer text cites a source would be graded `fail` for violations on somebody else's site,
// with selectors pointing at nothing in their code.
//
// ── WHY IT NEEDS A BROWSER, AND IS THEREFORE HERE RATHER THAN IN `test/` ──
//
// `test/drive.test.js` drives the walker against a synthetic page with no document, which
// is the right subject for the walk's control flow and the wrong one for this. Both halves
// of the guard are facts about a real document: a capture-phase `preventDefault` that
// cancels a navigation while leaving the widget's own handlers to run, and an address that
// changes when something got past it. Neither is observable without a page.
//
// ── WHAT IS ASSERTED, AND WHAT WOULD PASS VACUOUSLY WITHOUT IT ──
//
// "The page did not navigate" is true of a walk that activated nothing at all. So every
// case here asserts first that the control WAS driven and that its own handler ran, and
// only then that the document survived. A guard implemented by refusing to click anchors
// would satisfy the second assertion and fail the first, which is the distinction the
// suppression exists to draw: a widget that uses an anchor as a control is still driven.
//
// THE FIXTURE IS PLAIN DOM AND NAMES NO WIDGET. `drive.js`'s whole claim is that it
// consults nothing the artifact under test declares, so a case built on either reference
// widget would prove the weaker thing. An anchor, a button and a handler are the whole
// subject.

import { expect, test } from '@playwright/test';

import { driveStates } from '../src/drive.js';
import { startServer } from '../src/server.js';

/** @type {{url: string, close: () => Promise<void>} | null} */
let harness = null;

test.beforeAll(async () => {
  // PORT ZERO, and NO WIDGET: this file builds its own controls out of plain elements, so
  // the served page needs nothing mounted into it.
  harness = await startServer({ port: 0 });
});

test.afterAll(async () => {
  await harness?.close();
  harness = null;
});

/**
 * Put a set of controls into the harness page's mount point and record what they do.
 *
 * `globalThis.__driven` is the log a case reads back. It records the widget-side HANDLER
 * running, which is the fact that separates "the navigation was cancelled" from "the
 * control was never activated".
 *
 * @param {import('@playwright/test').Page} page
 * @param {'link'|'link-fragment'|'script-navigation'} shape
 */
async function mountControls(page, shape) {
  await page.goto(`${harness.url}/harness.html`);

  await page.evaluate((kind) => {
    globalThis.__driven = [];
    const mount = document.getElementById('webnubs-mount');

    const record = (name) => globalThis.__driven.push(name);

    // A control the walk must reach FIRST, so a walk that stopped early is visible as a
    // missing entry rather than as an assertion about nothing.
    const button = document.createElement('button');
    button.textContent = 'Ordinary control';
    button.addEventListener('click', () => record('Ordinary control'));
    mount.append(button);

    if (kind === 'script-navigation') {
      const jumper = document.createElement('button');
      jumper.textContent = 'Jumps';
      jumper.addEventListener('click', () => {
        record('Jumps');
        // NOT A LINK, AND THAT IS THE POINT. A handler that assigns to the address
        // dispatches no cancellable event, so nothing the page side does can prevent it.
        // This is the population the caller's address check exists for.
        globalThis.location.hash = '#moved-by-script';
      });
      mount.append(jumper);
      return;
    }

    const link = document.createElement('a');
    link.href =
      kind === 'link-fragment' ? '#somewhere-else' : 'https://example.org/not-this-document';
    link.textContent = 'A link in the content';
    link.addEventListener('click', () => record('A link in the content'));
    mount.append(link);
  }, shape);
}

/** The address the walk is defined over, with nothing appended to it. */
const harnessAddress = () => `${harness.url}/harness.html`;

test.describe('the walk stays inside the document it is walking', () => {
  test('cancels a link navigation, and still drives the control and its handler', async ({
    page,
  }) => {
    await mountControls(page, 'link');

    /** @type {string[]} */
    const analysed = [];
    const walk = await driveStates(page, {
      seed: 'drive-navigation',
      engine: 'chromium',
      afterState: (state) => analysed.push(state.description),
    });

    // 1. THE CONTROL WAS DRIVEN. Asserted before anything about the address, because every
    //    assertion below is satisfied by a walk that clicked nothing.
    const handled = await page.evaluate(() => globalThis.__driven);
    expect(handled, 'the link was never activated, so nothing below is being asserted').toContain(
      'A link in the content',
    );
    expect(walk.states.map((state) => state.activated)).toEqual([true, true]);

    // 2. AND THE DOCUMENT SURVIVED IT.
    expect(page.url()).toBe(harnessAddress());
    expect(walk.navigatedAway).toBe(undefined);
    expect(walk.harnessError).toBe(undefined);

    // 3. THE CANCELLATION IS REPORTED RATHER THAN SILENT. A reader comparing this run
    //    against the page by hand would otherwise follow the link, see a different
    //    document, and have no way to know the tier did not.
    const linkState = walk.states.find((state) => state.accessibleName.includes('link'));
    expect(linkState.suppressedDefault).toEqual(expect.stringContaining('link'));

    // 4. AND EVERY STATE WAS STILL OFFERED FOR ANALYSIS. A guard that protected the verdict
    //    by ending the walk at the first anchor would silently truncate the tier's coverage
    //    for exactly the widgets it was built to reach.
    expect(analysed).toHaveLength(2);
  });

  test('cancels a same-document fragment link, which changes the subject without destroying the context', async ({
    page,
  }) => {
    await mountControls(page, 'link-fragment');

    const walk = await driveStates(page, { seed: 'drive-navigation', engine: 'chromium' });

    const handled = await page.evaluate(() => globalThis.__driven);
    expect(handled).toContain('A link in the content');

    // THE QUIETER HALF OF THE SAME DEFECT. A fragment navigation destroys no execution
    // context, so the walk would carry on with `page.url()` changed underneath it — and the
    // artifact records ONE subject per document while `offer` would have recorded a
    // different one per state.
    expect(page.url()).toBe(harnessAddress());
    expect(walk.navigatedAway).toBe(undefined);
    expect(walk.states.every((state) => state.activated)).toBe(true);
  });

  test('ends the walk when a handler moved the page, and does not offer that state for analysis', async ({
    page,
  }) => {
    await mountControls(page, 'script-navigation');

    /** @type {string[]} */
    const analysed = [];
    const walk = await driveStates(page, {
      seed: 'drive-navigation',
      engine: 'chromium',
      afterState: (state) => analysed.push(state.description),
    });

    // The suppression cannot reach this one: no cancellable event is dispatched. So the
    // page DID move, which is what makes the caller's check the subject of this case.
    expect(page.url()).toBe(`${harnessAddress()}#moved-by-script`);

    expect(walk.navigatedAway, 'the walk did not notice that the document had moved').toEqual(
      expect.stringContaining('#moved-by-script'),
    );

    // AND THE CALLER WAS NEVER TOLD ABOUT THE STATE THE MOVE PRODUCED. `afterState` is
    // where the tier analyses; calling it after a navigation is precisely how an analysis
    // of the wrong document is folded into this widget's verdict.
    expect(analysed, 'the state that navigated was offered for analysis').not.toContain(
      walk.states[walk.states.length - 1].description,
    );
    expect(analysed).toHaveLength(walk.states.length - 1);
  });
});
