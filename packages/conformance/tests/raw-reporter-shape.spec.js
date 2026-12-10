// An executed check on a dependency behaviour that the published type signature does not
// describe.
//
// ── WHY THIS FILE EXISTS, AND WHY IT IS A TEST RATHER THAN A PARAGRAPH ──
//
// `@axe-core/reporter-earl`'s `createEarlReport(rawResults, url)` consumes axe's RAW
// reporter shape — `RawResult[]`, one object per RULE, each carrying its own
// `passes`/`violations`/`incomplete`/`inapplicable` node arrays. It does NOT consume the
// aggregate `AxeResults` (`{violations, passes, incomplete, inapplicable}`) that
// `AxeBuilder.analyze()` returns by default and that both existing analysers destructure.
// The fix is one line — `.options({reporter: 'raw'})` — and it changes the shape of every
// downstream helper in the accessibility tier.
//
// That the option SURVIVES was only half verified. `@axe-core/playwright` passes its
// option object verbatim into `axe.finishRun(partialResults, options)`, and axe-core
// registers a `raw` reporter that maps each rule result's node arrays through
// `mapRawNodeResults`. Both facts were read from source. That `finishRun` then HONOURS a
// non-default reporter across the `runPartial`/`finishRun` split was INFERRED. An
// inference is not an observation, and the whole accessibility tier — the verdict, the
// EARL artifact, and every helper that reads a selector — is built on top of this one.
// So it is executed here, and the proof lives in the repository rather than in a session
// transcript.
//
// ── AND WHY IT STAYS AFTER THE ASSUMPTION IS SETTLED ──
//
// `analyze()` is typed `Promise<AxeResults>` and that type does not narrow under the raw
// reporter option. The type system therefore cannot catch a helper written against the
// wrong shape, and it cannot catch a dependency bump that quietly reverts the behaviour
// either — the code would keep compiling and every selector would come back `undefined`.
// Only an executed assertion can, so this one is kept.
//
// ── WHAT THIS FILE DOES NOT CLAIM ──
//
// Nothing here grades the MCQ. It asserts the SHAPE of what an analysis returns, using
// the already-built MCQ purely because a real widget on a real page is the only way to
// get a non-empty result. `tests/mcq-a11y.spec.js` is where the MCQ is graded.
//
// ── THE WIDGET IS SERVED AND NEVER IMPORTED (CONF-01) ──
//
// Same rule as `tests/mcq-a11y.spec.js`: this package may not acquire an import edge to
// the implementation tier, so the constant below holds a PATH, the package's own listener
// serves the bytes at it, and a browser is driven at the result.

import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { startServer } from '../src/server.js';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * The widget's built distribution.
 *
 * NAMED, NOT IMPORTED. This constant holds a PATH, which is the whole distinction the
 * boundary rule draws — `tests/mcq-a11y.spec.js` names the same file the same way and
 * neither file acquires an edge by doing so.
 */
const MCQ_MODULE = resolve(HERE, '../../../widgets/mcq/dist/webnubs-widget-mcq.js');

/** Whether the widget has been built in this checkout. */
const MCQ_BUILT = existsSync(MCQ_MODULE);

/**
 * The variable that turns a missing build from a skip into a failure.
 *
 * A SKIP IS A HOLE, SO IT IS CLOSED FROM THE OTHER SIDE — copied from
 * `tests/mcq-a11y.spec.js`, whose reasoning applies here unchanged. A third party running
 * `npx @webnubs/conformance ./their-widget.js` has this package's published files and no
 * `widgets/` directory above them, so this spec skips for them. The repository's own
 * `pnpm conformance` sets the variable, and under it a forgotten build fails rather than
 * removing the gate — which matters more here than anywhere, because this spec is the only
 * thing standing between a reverted dependency behaviour and a tier full of `undefined`.
 */
const REQUIRE_MCQ_ENV = 'WEBNUBS_REQUIRE_MCQ_WIDGET';

if (process.env[REQUIRE_MCQ_ENV] === '1' && !MCQ_BUILT) {
  throw new Error(
    `${REQUIRE_MCQ_ENV}=1 was set and there is no built widget module at ${MCQ_MODULE}. ` +
      'Run `pnpm --filter @webnubs/widget-mcq build` first; skipping this gate would ' +
      'report success for a check that did not run.',
  );
}

/** A question with two keys and two distractors — the fewest D-11 permits. */
const QUESTION = {
  stem: 'Which of these are **products** of photosynthesis?',
  multipleAnswer: true,
  options: [
    { id: 'glucose', label: 'Glucose', correct: true },
    { id: 'oxygen', label: 'Oxygen', correct: true },
    { id: 'co2', label: 'Carbon dioxide', correct: false },
    { id: 'chlorophyll', label: 'Chlorophyll', correct: false },
  ],
  passThreshold: 0.75,
};

/** @type {{url: string, close: () => Promise<void>} | null} */
let harness = null;

test.beforeAll(async () => {
  if (!MCQ_BUILT) return;
  // PORT ZERO. Three engines run as three projects and this file may run in more than one
  // worker at a time; a fixed port would make the second one fail to bind, or worse, reach
  // the first one's listener.
  harness = await startServer({ port: 0, widget: MCQ_MODULE });
});

test.afterAll(async () => {
  await harness?.close();
  harness = null;
});

/**
 * Load the harness page and append the widget to its mount point.
 *
 * NOTHING IS BUILT AROUND THE ELEMENT. The served `src/harness.html` carries the landmark
 * and the level-one heading itself (D-06, UI-SPEC H-1), so a second pair constructed here
 * would nest a landmark inside a landmark. This file asserts the SHAPE of a raw result
 * rather than grading a document, so the nesting would never have failed anything here —
 * which is exactly why it is worth removing rather than leaving: a page-level defect that
 * fails nothing is a page-level defect nobody finds.
 *
 * @param {import('@playwright/test').Page} page
 */
async function mountQuestion(page) {
  await page.goto(`${harness.url}/harness.html`);

  await page.evaluate(async (question) => {
    const mount = window.__webnubs.mount;

    const namespace = await import(globalThis.__webnubs.widgetUrl);
    customElements.define(namespace.suggestedTagName, namespace.WidgetClass);

    const element = document.createElement(namespace.suggestedTagName);
    element.id = 'question';
    element.config = question;
    element.contentInstanceId = 'raw-shape-document';
    element.widgetId = 'raw-shape-question';
    mount.append(element);

    await element.updateComplete;
  }, QUESTION);

  // ── ANTI-VACUITY, AND IT IS FIRST RATHER THAN LAST. Every shape assertion below is
  // about what an analysis of a POPULATED document returns. An analysis of a blank one
  // returns the same TYPE, so the shape assertions would all hold against a page on which
  // nothing rendered — and the file would certify the raw reporter using an observation
  // that never touched a widget. ──
  await expect(page.locator('#question')).toBeAttached();
  const optionCount = await page.evaluate(
    () =>
      window.__webnubs.mount.querySelector('#question').renderRoot.querySelectorAll('.option')
        .length,
  );
  expect(optionCount, 'the widget mounted but rendered no options').toBe(QUESTION.options.length);
}

test.describe('the raw reporter option, executed rather than inferred', () => {
  test.skip(!MCQ_BUILT, 'the MCQ widget is not built in this checkout');

  test('analyze() under reporter raw returns a per-rule array carrying nested node selectors', async ({
    page,
  }) => {
    await mountQuestion(page);

    // ONE ANALYSIS. Not because one is enough to settle the shape, but because the tier
    // this file exists to justify performs exactly one, and a spike that ran two would be
    // proving a property of a call pattern nothing downstream uses.
    //
    // NO `withTags`, NO `disableRules`, NO `include()` — for the same reason the two
    // existing analysers apply none: restricting the rule set narrows what can appear in
    // the result, and this file is asserting what appears in the result.
    const raw = await new AxeBuilder({ page }).options({ reporter: 'raw' }).analyze();

    // ── THE ASSERTION THAT SETTLES A1 ──
    //
    // The aggregate shape is an OBJECT with `violations`/`passes`/`incomplete`/
    // `inapplicable` keys. The raw shape is an ARRAY with one entry per rule. If the
    // reporter option were dropped anywhere along `runPartial`/`finishRun`, this is the
    // line that goes red — and it goes red loudly, where a helper reading the wrong shape
    // would instead go quiet and report `undefined` for everything it touched.
    expect(
      Array.isArray(raw),
      "the raw reporter option did not survive AxeBuilder's runPartial/finishRun path: " +
        'analyze() returned the aggregate AxeResults object rather than a RawResult[] ' +
        'array. @axe-core/reporter-earl consumes the array, so the whole accessibility ' +
        'tier derives from it.',
    ).toBe(true);

    expect(
      raw.length,
      'the raw array is empty, so nothing below is being asserted about anything',
    ).toBeGreaterThan(0);

    // Every entry is a per-RULE object. The rule identifier is the join key the verdict
    // reports and the EARL artifact records, so an entry without one is unusable even if
    // the array shape is right.
    for (const entry of raw) {
      expect(typeof entry.id, `a raw entry carried a non-string id: ${JSON.stringify(entry)}`).toBe(
        'string',
      );
      expect(entry.id.length, 'a raw entry carried an empty rule id').toBeGreaterThan(0);
    }

    // ── THE NESTED SELECTOR PATH, ASSERTED BY NAME ──
    //
    // Under the AGGREGATE shape a node's selector lives at `node.target` — an array — and
    // that is the field `describeViolations` in `tests/mcq-a11y.spec.js` reads. Under the
    // RAW shape the node object wraps another node object and the selector lives at
    // `node.node.selector`. A helper written against `target` here yields `undefined` for
    // every selector and produces a finding that looks empty rather than one that looks
    // wrong. Naming the correct path in an executed assertion is what stops the next
    // helper being written against the familiar field.
    const withPasses = raw.filter(
      (entry) => Array.isArray(entry.passes) && entry.passes.length > 0,
    );
    expect(
      withPasses.length,
      'no raw entry carried a non-empty passes array, so the nested node shape below was ' +
        'never observed',
    ).toBeGreaterThan(0);

    const sampleNode = withPasses[0].passes[0];
    expect(
      typeof sampleNode.node,
      `a raw passing node exposed no nested node object: ${JSON.stringify(sampleNode)}`,
    ).toBe('object');
    expect(
      typeof sampleNode.node.selector,
      "a raw passing node's nested node object exposed no selector. This is the field the " +
        "accessibility tier reads instead of the aggregate shape's node.target.",
    ).not.toBe('undefined');

    // And the aggregate field is absent, which is the other half of the same fact. Without
    // this line the assertion above is satisfied by a shape that carries BOTH, and a helper
    // reading `target` would keep working here and break somewhere else.
    expect(
      sampleNode.target,
      "a raw node carried the aggregate shape's target field as well as the nested " +
        'selector, so reading the wrong one would go unnoticed in this spec',
    ).toBeUndefined();

    // ── THE RULE MOST LIKELY TO BE SILENTLY SKIPPED ──
    //
    // `color-contrast` needs computed style and layout, which is why it is the rule that
    // disappears first when an analysis is not really looking at a rendered document. Its
    // presence in the raw array is what says the raw path is carrying the whole rule set
    // and not a degraded subset of it.
    const ruleIds = new Set(raw.map((entry) => entry.id));
    expect(
      ruleIds.has('color-contrast'),
      'the raw array carried no color-contrast entry. It is the check most likely to be ' +
        'silently skipped, and its absence from the raw path is a hole rather than a pass.',
    ).toBe(true);
  });
});
