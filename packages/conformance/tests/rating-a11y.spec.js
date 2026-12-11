// The rendered Rating scale, analysed by an accessibility engine and measured for colour,
// in three real browser engines.
//
// ── THE WIDGET IS SERVED AND NEVER IMPORTED (CONF-02) ──
//
// `.dependency-cruiser.cjs` forbids this package an import edge to the implementation tier,
// and that prohibition is the reason the suite is worth anything: a suite that imported what
// it grades could not fail an implementation that was wrong. So this file starts the
// package's OWN listener, points it at the widget's built distribution on disk, and drives a
// browser at it. Reading bytes and handing them to a browser is not an import edge, and
// `tests/flashcard-a11y.spec.js` and `tests/mcq-a11y.spec.js` name the other widgets'
// distributions the same way for the same reason.
//
// THE BUILT MODULE RATHER THAN THE SOURCE, DELIBERATELY. The artifact a learner receives is
// the one that externalises `lit`, `@webnubs/widget-base` and `@webnubs/markdown`, and the
// harness page's import map is what supplies them.
//
// ── WHAT A GREEN RUN ESTABLISHES, AND WHAT IT DOES NOT ──
//
// `tests/studio-a11y.spec.js` states the general limit and it holds unchanged: automated
// analysis covers a well-documented minority of WCAG, and this is a FLOOR rather than a
// certificate. Nothing here should be cited as "the Rating passes WCAG 2.1 AA".
//
// This project has recorded a screen-reader item as blocked pending access in three
// consecutive phases, so the DOM-and-engine layer is the only accessibility evidence it can
// currently produce. That is a reason to make this file carry its full weight, and it is
// also a reason to say plainly what it cannot reach — see the radio-indicator note below.
//
// ── WHAT IS ASSERTED BEYOND THE ENGINE, AND WHY EACH ONE IS HERE ──
//
//   1. THE DOCUMENTED CONTRAST FLOORS, WHICH ARE HIGHER THAN THE ENGINE'S. The engine's
//      `color-contrast` rule enforces 4.5:1 (AA 1.4.3). This project ships a high-contrast
//      DEFAULT and documents 7:1 for all text and 3:1 for control boundaries. A passing
//      `color-contrast` therefore says nothing about the floor this widget is actually held
//      to, and the sweep below is the only thing that does.
//
//   2. NO LIVE REGION IN THE RENDERED TREE. `A11Y-005` puts the single live region in the
//      HOST, and this is the third layer of that prohibition: a source scan
//      (`widgets/rating/test/no-live-region.test.js`) is defeated by a region
//      composed from a variable or set through `setAttribute`, and a vitest DOM query
//      (`widgets/rating/test/browser/notices.test.js`) sees the widget through
//      that runner's own document. THIS one sees it through the real deployment shape — the
//      built module, served over HTTP, loaded through an import map. None of the three
//      replaces the others.
//
//   3. THE SCALE IS OPERABLE BY KEYBOARD ALONE, FROM A COLD PAGE LOAD. The widget ships no
//      keyboard module: a `fieldset` of native radios is the platform's own grouping
//      construct, and the claim that a learner can therefore answer without a pointer is a
//      claim about the PLATFORM, which is exactly the kind of claim a real engine is needed
//      to settle. It also differs across the three, which is measured below rather than
//      averaged away.
//
// ── WHAT THIS FILE CANNOT MEASURE, NAMED SO THE GAP IS NOT MISTAKEN FOR COVERAGE ──
//
// THE RADIO'S OWN INDICATOR IS PAINTED BY THE USER AGENT AND IS NOT READABLE THROUGH
// COMPUTED STYLE. `appearance` computes to `auto` on all three engines and the control
// reports `border-top-width: 0px`, so the dot and the ring a learner actually looks at are
// pixels no `getComputedStyle` call returns. What CAN be measured is `accent-color`, the
// token the engine paints them FROM, and it is measured below against the surface it is
// painted on. That is an assertion about a declared value and not about the rendered pixels,
// and it is labelled as such rather than allowed to stand in for the thing it is near.
//
// ── WHY REAL BROWSERS, AND WHY THREE ──
//
// Computed style and layout are what a contrast measurement reads, and an approximated DOM
// has neither — `color-contrast` does not work under one at all. And the project's browser
// support claim is Chromium, Firefox and WebKit; a check that ran in one would quietly
// narrow the claim to that one, with nothing in the output saying so. On this widget the
// third engine earned its place immediately: WebKit's tab order does not include a radio,
// and neither of the other two would have shown that.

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
 * boundary rule draws — `tests/flashcard-a11y.spec.js` and `tests/viewer-csp.spec.js` name a
 * source tree the same way and neither file acquires an edge by doing so.
 */
const RATING_MODULE = resolve(HERE, '../../../widgets/rating/dist/webnubs-widget-rating.js');

/** Whether the widget has been built in this checkout. */
const RATING_BUILT = existsSync(RATING_MODULE);

/**
 * The variable that turns a missing build from a skip into a failure.
 *
 * A SKIP IS A HOLE, SO IT IS CLOSED FROM THE OTHER SIDE — `playwright.config.js`'s reasoning
 * for the studio application, applied to the widget. A third party running
 * `npx @webnubs/conformance ./their-widget.js` has this package's published files and no
 * `widgets/` directory above them, so this spec skips for them: it grades our reference
 * widget and not theirs. The repository's own `pnpm conformance` sets the variable, and
 * under it a forgotten build fails rather than removing the gate.
 *
 * THE FLAG WAS SET BEFORE THIS FILE EXISTED. An earlier commit put
 * `WEBNUBS_REQUIRE_RATING_WIDGET=1` on the root `conformance` script ahead of the spec that
 * reads it, so between that commit and this one the flag was live and inert. This file is the
 * other half of that pair, and the pair is one mechanism written in two places.
 */
const REQUIRE_RATING_ENV = 'WEBNUBS_REQUIRE_RATING_WIDGET';

if (process.env[REQUIRE_RATING_ENV] === '1' && !RATING_BUILT) {
  throw new Error(
    `${REQUIRE_RATING_ENV}=1 was set and there is no built widget module at ` +
      `${RATING_MODULE}. Run \`pnpm --filter @webnubs/widget-rating build\` first; ` +
      'skipping this gate would report success for a check that did not run.',
  );
}

/** The documented text floor: WCAG 2.1 AAA 1.4.6, raised from AA by decision. */
const TEXT_CONTRAST_FLOOR = 7;

/** The documented non-text floor: AA 1.4.11, for control boundaries. */
const NON_TEXT_CONTRAST_FLOOR = 3;

/**
 * The floor on nodes the analysis inspected.
 *
 * MEASURED FROM THIS WIDGET RATHER THAN COPIED FROM EITHER OF THE OTHER TWO, and the
 * difference is the whole reason this constant is neither `45` nor `30`. Those two numbers
 * are the Flashcard's and the MCQ's, calibrated against a deck of two stacked faces and
 * against a row per answer option; this widget renders one fieldset, one legend carrying a
 * block-Markdown prompt, and one native radio and label per point. A floor calibrated against
 * either of the others says nothing about this one in either direction.
 *
 * Measured 2026-08-31 against the built module on the served harness page, through the same
 * `analyse` helper the assertions use, on the five-point fixture below. All three engines
 * agreed exactly:
 *
 *   | Engine   | Unanswered | Answered |
 *   |----------|-----------:|---------:|
 *   | chromium |         71 |       71 |
 *   | firefox  |         71 |       71 |
 *   | webkit   |         71 |       71 |
 *
 * Fifty-five is sixteen below the lowest of those six — headroom enough that an engine's own
 * rule-set moving does not turn a healthy widget red — and thirty above the larger of the two
 * degenerate documents that would otherwise pass silently: a CONFORMANT empty harness page
 * costs 16 passed nodes (measured earlier, and re-measured here at 16 on all three engines), and this
 * widget rendering only its too-few-points notice costs 25 (measured the same day, same three
 * engines). Both bounds are stated because a floor is only a floor if it sits between them,
 * and the second bound is asserted rather than described: `the floor is a floor` below runs
 * the empty-state document through the same helper and requires it to fall under.
 *
 * NODES AND NOT RULES, on `studio-a11y.spec.js`'s reasoning: the passed-RULE count is the
 * same against a page carrying one of everything and nothing else, and the passed-NODE count
 * is how much document the analysis actually looked at.
 */
const PASSED_NODE_FLOOR = 55;

/**
 * The floor on how many DISTINCT effective backgrounds the sweep must have seen.
 *
 * WITHOUT IT, "EVERY SURFACE" IS SATISFIED BY ONE. MEASURED RATHER THAN COPIED, and on this
 * widget the measurement is the smallest of the three and the reason is structural: a rating
 * scale has no correctness state, no selection tint and no second face, so its points sit on
 * the same `--wn-surface` fill as its own root. The Flashcard's three and the MCQ's four are
 * not this widget's number and copying either would fail a correct widget.
 *
 * Measured two, identically on chromium, firefox and webkit — the widget's own canvas
 * `rgb(255, 255, 255)` behind the prompt, the labels and the point boxes, and the panel fill
 * `rgb(241, 243, 245)` behind the prompt's fenced code block.
 *
 * THE SECOND SURFACE IS WHY THE FIXTURE'S PROMPT CARRIES A CODE BLOCK, and that is an
 * argument rather than a decoration. `widgets/rating/src/styles.css` declares
 * `--wn-surface-panel` on `.wn-md__pre` and nowhere else in the scale render, so a fixture
 * whose prompt is one paragraph makes this sweep see exactly ONE background — at which point
 * the floor is `1`, it is satisfied by every document including the empty-state notice, and
 * it asserts nothing at all. That was the first measurement taken here and it is recorded
 * because the next widget's plan will meet the same question: the fix is a fixture that
 * reaches the widget's real surface set, not a floor lowered to match a fixture that did not.
 *
 * The two degenerate documents this floor must clear: the empty harness page renders no
 * widget and has no surface of this widget's to count, and the too-few-points notice renders
 * exactly one, `rgb(252, 236, 234)`. Both fall under two, which is what makes this a floor
 * rather than a number.
 */
const DISTINCT_SURFACE_FLOOR = 2;

/**
 * A five-point agreement scale whose prompt exercises the block Markdown tier.
 *
 * FIVE POINTS RATHER THAN TWO, so the group is a real group: a two-point scale is still a
 * scale (the form schema's `minItems` says so) but it puts only one arrow step between the
 * ends, and the keyboard case below is measuring movement THROUGH a group rather than
 * between its two members.
 *
 * THE PROMPT IS A DOCUMENT RATHER THAN A LABEL, which is the tier the form schema chose for
 * it: a paragraph with emphasis, and a fenced code block. The emphasis puts a second element
 * inside the legend, and the code block is this widget's only second surface — see
 * `DISTINCT_SURFACE_FLOOR`. Neither is decoration; each is a thing the sweep would otherwise
 * not reach.
 *
 * The per-point `id` and `label` are both required by the published form schema. A fixture
 * without them validates against a schema nobody ships.
 */
const SCALE = {
  itemId: 'course-satisfaction',
  prompt:
    'How strongly do you **agree** that this course met your expectations?\n\n' +
    '```\nconst answer = 42;\n```\n',
  points: [
    { id: 'disagree-strong', label: 'Strongly disagree' },
    { id: 'disagree', label: 'Disagree' },
    { id: 'neutral-point', label: 'Neither agree nor disagree' },
    { id: 'agree', label: 'Agree' },
    { id: 'agree-strong', label: 'Strongly agree' },
  ],
};

/**
 * A one-point scale, which is the too-few-points notice rather than a scale.
 *
 * THE DEGENERATE DOCUMENT THE NODE FLOOR EXISTS TO EXCEED, used here as a document under test
 * rather than only as a number in a docstring. The form schema's `minItems: 2` makes this an
 * authoring error caught at install time; the renderer keeps the branch anyway because
 * content reaches a renderer by routes that never passed an install gate, and this file is
 * one of them.
 */
const ONE_POINT = {
  itemId: 'course-satisfaction',
  prompt: 'How strongly do you agree that this course met your expectations?',
  points: [{ id: 'only', label: 'Only point' }],
};

// ── COLOUR ARITHMETIC, IN NODE RATHER THAN IN THE PAGE ──
//
// The page returns the strings the engine computed and nothing else. Every conversion below
// runs here, where a failure names a value rather than disappearing into a serialised
// result — and where the three engines cannot disagree about the arithmetic, only about the
// styles, which is the thing actually under test.

/** @param {string} value An `rgb(…)` or `rgba(…)` string as a browser reports one. */
function parseRgb(value) {
  const numbers = String(value).match(/[\d.]+/g);
  if (numbers === null || numbers.length < 3) return null;
  const [r, g, b, a = '1'] = numbers;
  return { r: Number(r), g: Number(g), b: Number(b), a: Number(a) };
}

/** @param {number} channel 0–255 */
const toLinear = (channel) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** WCAG relative luminance. @param {{r: number, g: number, b: number}} rgb */
const luminance = ({ r, g, b }) =>
  0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

/**
 * WCAG contrast ratio between two opaque colours.
 *
 * @param {{r: number, g: number, b: number}} a
 * @param {{r: number, g: number, b: number}} b
 * @returns {number}
 */
function contrast(a, b) {
  const first = luminance(a);
  const second = luminance(b);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * What a learner actually sees where a translucent colour is painted over a surface.
 *
 * COMPOSITED EVEN THOUGH THIS WIDGET DECLARES NO OPACITY ANYWHERE, and that is deliberate
 * rather than copied. The Flashcard needs this because UI-SPEC N-4 dims its boundary controls
 * with an `opacity`; this widget has no disabled state and no dim, so at present every call
 * below runs at full coverage and returns the declared colour exactly. A branch that read the
 * token whenever nothing was translucent would be a second measurement wearing this one's
 * name, and the first translucent thing added to this widget would take the wrong branch
 * silently. The arithmetic stays; the case that exercises it does not exist yet, and that is
 * stated here rather than left for a reader to infer from a test that never fails.
 *
 * Alpha in the colour itself and opacity from the element tree are the same operation applied
 * twice, so they are multiplied into one coverage before compositing.
 *
 * @param {{r: number, g: number, b: number, a?: number}} foreground
 * @param {{r: number, g: number, b: number}} background
 * @param {number} opacity The accumulated element opacity between the foreground and the
 *   element that supplied the background.
 * @returns {{r: number, g: number, b: number}}
 */
function composite(foreground, background, opacity) {
  const coverage = Math.max(0, Math.min(1, opacity * (foreground.a ?? 1)));
  return {
    r: coverage * foreground.r + (1 - coverage) * background.r,
    g: coverage * foreground.g + (1 - coverage) * background.g,
    b: coverage * foreground.b + (1 - coverage) * background.b,
  };
}

/** @param {{r: number, g: number, b: number}} rgb */
const describe = ({ r, g, b }) => `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;

/** @type {{url: string, close: () => Promise<void>} | null} */
let harness = null;

test.beforeAll(async () => {
  if (!RATING_BUILT) return;
  // PORT ZERO. Three engines run as three projects and this file may run in more than one
  // worker at a time; a fixed port would make the second one fail to bind, or worse, reach
  // the first one's listener.
  harness = await startServer({ port: 0, widget: RATING_MODULE });
});

test.afterAll(async () => {
  await harness?.close();
  harness = null;
});

/**
 * Load the harness page and mount the scale.
 *
 * THE ELEMENT IS APPENDED TO THE MOUNT POINT AND NOTHING ELSE IS BUILT. The served
 * `src/harness.html` carries the landmark and the level-one heading itself (D-06, UI-SPEC
 * H-1), so constructing a second pair here would nest a landmark inside a landmark and give
 * the document two level-one headings — findings on a widget nobody edited. The reason the
 * page needs that structure at all is stated in that document's header, which is the layer
 * that owns it; `tests/harness-negative-control.spec.js` is what proves the page contributes
 * nothing of its own.
 *
 * ANSWERING IS DRIVEN THROUGH THE CONTROL RATHER THAN THROUGH A PROPERTY. `click()` on the
 * radio produces the same `change` the platform produces for a learner; assigning
 * `selectedId` would reach the render without going through the event the widget's whole
 * response path hangs off, and the document analysed would be one no learner can reach.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{answer?: boolean, config?: object}} [options]
 */
async function mountScale(page, { answer = false, config = SCALE } = {}) {
  await page.goto(`${harness.url}/harness.html`);

  await page.evaluate(
    async ({ authored, shouldAnswer }) => {
      const mount = window.__webnubs.mount;

      const namespace = await import(globalThis.__webnubs.widgetUrl);
      customElements.define(namespace.suggestedTagName, namespace.WidgetClass);

      const element = document.createElement(namespace.suggestedTagName);
      element.id = 'scale';
      element.config = authored;
      element.contentInstanceId = 'a11y-document';
      element.widgetId = 'a11y-scale';
      mount.append(element);

      await element.updateComplete;

      if (!shouldAnswer) return;

      element.renderRoot.querySelectorAll('input[type="radio"]')[2].click();
      await element.updateComplete;
    },
    { authored: config, shouldAnswer: answer },
  );

  // ── ANTI-VACUITY, AND IT IS THE FIRST THING RATHER THAN THE LAST. Every assertion in
  // every case below is satisfied by a page on which nothing rendered: no violations, no
  // node count worth a floor, no colour to measure, no control to operate. This runs inside
  // the mount helper so that no case can reach an accessibility assertion without having
  // passed it. The one-point fixture renders a notice instead of a scale, so the structural
  // half is checked only for the documents that claim to be scales. ──
  await expect(page.locator('#scale')).toBeAttached();
  const rendered = await page.evaluate(() => {
    const root = window.__webnubs.mount.querySelector('#scale').renderRoot;
    return {
      scale: root.querySelector('fieldset.scale') !== null,
      legend: root.querySelector('legend.prompt') !== null,
      points: root.querySelectorAll('input[type="radio"]').length,
      notice: root.querySelector('.notice') !== null,
      checked: root.querySelectorAll('input[type="radio"]:checked').length,
    };
  });

  if (config === SCALE) {
    expect(rendered.scale, 'the widget mounted but rendered no fieldset').toBe(true);
    expect(rendered.legend, 'the scale rendered without the legend that names it').toBe(true);
    expect(
      rendered.points,
      'the widget mounted but did not render one control per authored point',
    ).toBe(SCALE.points.length);
    // THE ANSWERED DOCUMENT IS ACTUALLY ANSWERED. Without this the answered case is the
    // unanswered case under another name, and it would stay green through a change that
    // dropped the response entirely.
    expect(
      rendered.checked,
      answer ? 'the click did not select a point' : 'a point was selected before the learner chose',
    ).toBe(answer ? 1 : 0);
  } else {
    expect(rendered.notice, 'the one-point fixture rendered no notice').toBe(true);
    expect(rendered.scale, 'the one-point fixture rendered a scale, which it must not').toBe(false);
  }
}

/**
 * Every violation as a rule identifier and the selectors it fired on.
 *
 * Reported instead of counted, because "expected 3 to be 0" sends the reader to run the
 * analysis again by hand to find out what broke.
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

/**
 * Run the engine and reduce the result to what the assertions need.
 *
 * THE AGGREGATE SHAPE, AS THE OTHER TWO WIDGETS' SPECS USE. The shippable tier in
 * `src/assertions/accessibility.js` takes the RAW shape instead, and the two carry the same
 * words with different structures — under the aggregate shape a rule that did not run has no
 * entry and `contrastNodes` is `null`; under the raw shape every registered rule has an entry
 * and the same situation reads `0`. Neither file is to be half-converted into the other;
 * mixing them produces helpers that report nothing while looking correct.
 *
 * No tag filter. Restricting to a tag set narrows what can fail, and a gate that runs fewer
 * rules than it could is a gate somebody has already negotiated with.
 *
 * @param {import('@playwright/test').Page} page
 */
async function analyse(page) {
  const result = await new AxeBuilder({ page }).analyze();
  const contrastRule = result.passes.find((rule) => rule.id === 'color-contrast') ?? null;
  return {
    violations: result.violations,
    passedNodes: result.passes.reduce((total, rule) => total + rule.nodes.length, 0),
    contrastNodes: contrastRule === null ? null : contrastRule.nodes.length,
    inaccessible: result.incomplete.map((rule) => rule.id),
  };
}

/**
 * Every rendered colour pair inside the widget, read from computed style.
 *
 * THE EFFECTIVE BACKGROUND IS WALKED ACROSS THE SHADOW BOUNDARY. A label's own background is
 * often the one behind it, and the widget's own canvas is on its HOST, one shadow boundary up
 * from every element in here. Stopping at the shadow root would measure text against nothing.
 *
 * THE WALK ALSO ACCUMULATES OPACITY, AND IT STOPS WHERE THE BACKGROUND WAS FOUND. An opacity
 * on an ancestor of both the text and its surface dims the two together and changes no
 * contrast ratio; an opacity between them is the only kind a learner can see. This widget
 * declares none today — see `composite` — and the walk is written to find one anyway, because
 * the alternative is a sweep that silently stops being correct the day one is added.
 *
 * WHAT COUNTS AS A CONTROL BOUNDARY HERE IS `label.point`, AND THAT IS A DEPARTURE FROM THE
 * FLASHCARD WITH A REASON. That file takes `button`, because all three of its controls are
 * buttons. This widget's control is a native radio inside a wrapping label, and the radio
 * reports `border-top-width: 0px` on all three engines because the user agent paints it: the
 * boundary a learner actually uses to tell one point from the next is the label's box, which
 * carries the `--wn-border` stroke, the 44px minimum target and the pointer cursor. Taking
 * `button` here would collect ZERO controls and the non-text floor would assert nothing.
 *
 * @param {import('@playwright/test').Page} page
 */
function readColours(page) {
  return page.evaluate(() => {
    const element = window.__webnubs.mount.querySelector('#scale');
    const root = element.renderRoot;

    // ALPHA IS PARSED WITH A REGULAR EXPRESSION RATHER THAN BY SPLITTING ON A COMMA, and
    // the difference is the whole of whether this function works. A browser reports a
    // transparent background as `rgba(0, 0, 0, 0)`; splitting that on commas leaves ` 0)`,
    // whose `Number` is `NaN`, and `NaN !== 0` is true — so the naive form treats every
    // transparent element as opaque and reports `rgba(0, 0, 0, 0)` as the surface behind the
    // text. The fieldset, the legend and every label span in this widget declare no fill, so
    // the naive form would report the whole scale on a non-colour and collapse this widget's
    // two surfaces to one.
    const opacityOf = (value) => {
      const parts = String(value).match(/[\d.]+/g);
      if (parts === null) return 0;
      return parts.length >= 4 ? Number(parts[3]) : 1;
    };

    /** The declared opacity of one element, defaulting to fully opaque. */
    const ownOpacity = (node) => {
      const value = Number.parseFloat(getComputedStyle(node).opacity);
      return Number.isFinite(value) ? value : 1;
    };

    /**
     * The nearest ancestor background that is not fully transparent, across shadow roots,
     * together with the opacity accumulated on the way to it.
     */
    const surfaceOf = (node) => {
      let opacity = 1;
      let current = node;
      for (let step = 0; step < 100 && current !== null && current !== undefined; step += 1) {
        if (current.nodeType === Node.ELEMENT_NODE) {
          const style = getComputedStyle(current);
          const value = style.backgroundColor;
          if (value !== 'transparent' && opacityOf(value) > 0) {
            return { background: value, opacity };
          }
          // This element painted no surface, so its own opacity dims what is inside it
          // against whatever surface is found further up.
          opacity *= ownOpacity(current);
        }
        // The host is where the walk leaves a shadow tree, and it is where this widget's own
        // canvas lives — a walk that stopped at the shadow root would measure every label
        // against nothing.
        current = current.parentElement ?? current.getRootNode?.().host ?? null;
      }
      // The document's own default, which is what a page with no background paints.
      return { background: 'rgb(255, 255, 255)', opacity };
    };

    /** Whether a node holds text of its own rather than only descendants. */
    const holdsOwnText = (node) =>
      [...node.childNodes].some(
        (child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim() !== '',
      );

    const text = [];
    const boundaries = [];

    for (const node of root.querySelectorAll('*')) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') continue;

      if (holdsOwnText(node)) {
        const surface = surfaceOf(node);
        text.push({
          label: `${node.localName}.${node.className}`,
          colour: style.color,
          background: surface.background,
          opacity: surface.opacity,
          sample: node.textContent.trim().slice(0, 40),
        });
      }

      // Every bordered element, WITH whether it is a control. The split is made here and
      // judged in Node, because the contract draws it explicitly: a control boundary carries
      // 1.4.11's floor and a decorative divider is exempt. Collecting only the controls would
      // make the exemption invisible and therefore un-auditable.
      //
      // MEASURED: this widget takes NO decorative exemption, because it renders no
      // non-control boundary at all. Its only stroke is the point box's, and that box IS the
      // control. If a divider is ever added, the MCQ spec's exemption block is what to copy.
      const widths = [
        style.borderTopWidth,
        style.borderInlineStartWidth,
        style.borderBottomWidth,
      ].map(Number.parseFloat);
      if (widths.some((width) => width > 0)) {
        // The surface a BORDER sits on is the parent's, not the element's own — and the
        // element's own opacity is then additional to whatever the parent accumulated,
        // because the border is painted at it and the parent's surface is not.
        const surface = surfaceOf(node.parentElement ?? node);
        boundaries.push({
          label: `${node.localName}.${node.className}`,
          isControl: node.matches('label.point'),
          colour: style.borderTopWidth !== '0px' ? style.borderTopColor : style.borderLeftColor,
          background: surface.background,
          opacity: surface.opacity * ownOpacity(node),
        });
      }
    }

    // The token the user agent paints the radio's dot and ring FROM, read off the control
    // itself and reported beside the surface it sits on. Not the painted pixels — see this
    // file's header.
    const radios = [...root.querySelectorAll('input[type="radio"]')].map((node) => ({
      appearance: getComputedStyle(node).appearance,
      accentColor: getComputedStyle(node).accentColor,
      background: surfaceOf(node.parentElement).background,
    }));

    return { text, boundaries, radios };
  });
}

test.describe('the rendered Rating scale, analysed and measured', () => {
  test.skip(!RATING_BUILT, 'the Rating widget is not built in this checkout');

  test('carries no detectable accessibility violation, unanswered and answered', async ({
    page,
  }) => {
    await mountScale(page);
    const unanswered = await analyse(page);

    expect(
      unanswered.passedNodes,
      'the analysis inspected too few nodes to be about this widget. An analysis of a ' +
        'conformant but empty harness page reports sixteen and no violations, and this ' +
        'widget rendering only its too-few-points notice reports twenty-five — both of ' +
        'which are indistinguishable from a clean pass unless this floor is here.',
    ).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
    expect(
      describeViolations(unanswered.violations),
      'accessibility violations on the unanswered scale',
    ).toBe('(none)');
    expect(
      unanswered.contrastNodes,
      'the contrast rule did not run. It is the check most likely to be silently skipped — ' +
        'it needs computed style and layout — and its absence is a hole rather than a pass.',
    ).toBeGreaterThanOrEqual(1);

    // ── ANSWERED: one radio is checked, its label takes the selected weight, and the
    // widget has emitted its response. The accessibility tree differs from the document
    // above even though the element count does not. ──
    await mountScale(page, { answer: true });
    const answered = await analyse(page);

    expect(
      describeViolations(answered.violations),
      'accessibility violations with a point selected',
    ).toBe('(none)');
    expect(answered.passedNodes).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
    expect(answered.contrastNodes).toBeGreaterThanOrEqual(1);

    // ── A DEPARTURE FROM THE FLASHCARD, MEASURED RATHER THAN ASSUMED. That spec requires
    // the flipped document to inspect STRICTLY MORE markup than the initial one, because a
    // flip renders a face that was not in the tree. Answering this widget renders no new
    // element: the same five radios, one of them now checked. Measured 71 and 71 on all
    // three engines. So the equality is asserted instead — a change that started rendering
    // extra markup on answer, or stopped rendering a point, would fail here — and the fact
    // that the response actually landed is asserted in the mount helper, on the checked
    // count, which is where it can be seen rather than inferred from a node total. ──
    expect(
      answered.passedNodes,
      'the answered document inspected a different amount of markup from the unanswered ' +
        'one. Selecting a point changes an attribute and a font weight and renders no new ' +
        'element, so these two counts are expected to be identical; a difference means one ' +
        'of the two documents is not what this case thinks it is.',
    ).toBe(unanswered.passedNodes);
  });

  test('the floor is a floor: the empty-state document falls under it', async ({ page }) => {
    // ── THE SECOND BOUND OF `PASSED_NODE_FLOOR`, ASSERTED RATHER THAN DESCRIBED. A floor
    // stated in a docstring is a floor nobody re-checks. This case runs the degenerate
    // document — a one-point scale, which renders the notice instead — through the same
    // helper and requires it to FAIL the floor. If the notice ever grows past 55 inspected
    // nodes, the floor stops discriminating and this case says so on the day it happens
    // rather than at the next audit. ──
    await mountScale(page, { config: ONE_POINT });
    const degenerate = await analyse(page);

    expect(
      describeViolations(degenerate.violations),
      'accessibility violations on the too-few-points notice, which a learner can reach',
    ).toBe('(none)');
    expect(
      degenerate.passedNodes,
      `the too-few-points notice inspected ${degenerate.passedNodes} nodes, which is at or ` +
        `above PASSED_NODE_FLOOR (${PASSED_NODE_FLOOR}). The floor's job is to fail when the ` +
        'widget rendered nothing much and the engine reported a clean sweep of it, so a ' +
        'degenerate document that satisfies the floor makes the floor decorative.',
    ).toBeLessThan(PASSED_NODE_FLOOR);
  });

  test('holds the documented contrast floors on every surface it renders on', async ({ page }) => {
    await mountScale(page);
    const { text, boundaries, radios } = await readColours(page);

    expect(text.length, 'no text was found inside the widget').toBeGreaterThan(0);

    const surfaces = new Set(text.map((entry) => entry.background));
    expect(
      surfaces.size,
      `the sweep saw ${surfaces.size} distinct backgrounds. "Every surface" is satisfied by ` +
        'one background however many elements were walked, so this floor is what makes the ' +
        'measurement mean what it says.',
    ).toBeGreaterThanOrEqual(DISTINCT_SURFACE_FLOOR);

    const failures = [];
    for (const entry of text) {
      const foreground = parseRgb(entry.colour);
      const background = parseRgb(entry.background);
      if (foreground === null || background === null) continue;
      // COMPOSITED, ALWAYS. At full opacity the composite is the declared colour exactly, so
      // this costs nothing today and is the branch that stays correct when it does not.
      const seen = composite(foreground, background, entry.opacity);
      const ratio = contrast(seen, background);
      if (ratio < TEXT_CONTRAST_FLOOR) {
        failures.push(
          `${entry.label} ("${entry.sample}") ${entry.colour} at opacity ` +
            `${entry.opacity} reads as ${describe(seen)} on ${entry.background} = ` +
            `${ratio.toFixed(2)}:1`,
        );
      }
    }

    expect(
      failures.join('\n') || '(none)',
      `text below the documented ${TEXT_CONTRAST_FLOOR}:1 floor. This project ships a ` +
        'high-contrast DEFAULT rather than a high-contrast mode, and the engine’s own ' +
        'contrast rule enforces 4.5:1 — so a passing engine says nothing about this floor.',
    ).toBe('(none)');

    // ── AND THE NON-TEXT FLOOR, on the boundary a learner uses to tell one point from the
    // next. ──
    const controls = boundaries.filter((entry) => entry.isControl);
    expect(
      controls.length,
      'no control boundary was measured. Every point box carries one, so a short list means ' +
        'the sweep missed them rather than that the widget has none.',
    ).toBe(SCALE.points.length);

    const boundaryFailures = [];
    for (const entry of controls) {
      const background = parseRgb(entry.background);
      const colour = parseRgb(entry.colour);
      if (background === null || colour === null || colour.a === 0) continue;
      const seen = composite(colour, background, entry.opacity);
      const ratio = contrast(seen, background);
      if (ratio < NON_TEXT_CONTRAST_FLOOR) {
        boundaryFailures.push(
          `${entry.label} boundary ${entry.colour} at opacity ${entry.opacity} reads as ` +
            `${describe(seen)} on ${entry.background} = ${ratio.toFixed(2)}:1`,
        );
      }
    }

    expect(
      boundaryFailures.join('\n') || '(none)',
      `control boundaries below the documented ${NON_TEXT_CONTRAST_FLOOR}:1 floor`,
    ).toBe('(none)');

    // ── THE RADIO'S ACCENT TOKEN, MEASURED AS A TOKEN AND LABELLED AS ONE. The dot and the
    // ring a learner looks at are painted by the user agent from this value, and no
    // `getComputedStyle` call returns those pixels — `appearance` is `auto` and the control
    // reports no border of its own. Asserting the token is strictly weaker than asserting
    // the paint, and it is asserted anyway because a token that failed here could not
    // possibly produce a passing paint. ──
    expect(radios.length, 'no radio was found to read an accent from').toBe(SCALE.points.length);
    const accentFailures = [];
    for (const radio of radios) {
      expect(
        radio.appearance,
        'the radio no longer reports the platform appearance, so the user agent may have ' +
          'stopped painting it and this widget may now owe an indicator of its own',
      ).toBe('auto');
      const accent = parseRgb(radio.accentColor);
      const background = parseRgb(radio.background);
      if (accent === null || background === null) continue;
      const ratio = contrast(accent, background);
      if (ratio < NON_TEXT_CONTRAST_FLOOR) {
        accentFailures.push(
          `accent-color ${radio.accentColor} on ${radio.background} = ${ratio.toFixed(2)}:1`,
        );
      }
    }
    expect(
      accentFailures.join('\n') || '(none)',
      `the accent the user agent paints the radio's indicator from is below the documented ` +
        `${NON_TEXT_CONTRAST_FLOOR}:1 floor against the surface it sits on. This is the ` +
        'token and not the pixels; a failure here is certain to be a real one, and a pass ' +
        'here does not establish that the painted indicator clears the floor.',
    ).toBe('(none)');
  });

  test('renders no live region of its own, through the real deployment shape', async ({ page }) => {
    // ── THE THIRD LAYER OF THE `A11Y-005` PROHIBITION, and the only one that sees the built
    // module served over HTTP. The other two are a source scan and a vitest DOM query; each
    // is defeated by something the others catch, and this one is defeated by neither a
    // variable-composed attribute nor a runner's own document. Both notice states are
    // included because a notice is the thing that most looks like it wants announcing, and
    // it is the branch where a region would be added by somebody trying to help. ──
    for (const [name, config] of [
      ['the scale', SCALE],
      ['the too-few-points notice', ONE_POINT],
    ]) {
      await mountScale(page, { config });
      const regions = await page.evaluate(() => {
        const root = window.__webnubs.mount.querySelector('#scale').renderRoot;
        return [
          ...root.querySelectorAll(
            '[aria-live], [role="alert"], [role="status"], [role="log"], [role="marquee"], [role="timer"], output',
          ),
        ].map((node) => `${node.localName}[${node.getAttribute('role') ?? 'aria-live'}]`);
      });
      expect(
        regions.join(', ') || '(none)',
        `${name} rendered a live region. A11Y-005 puts the single region in the HOST: two ` +
          'regions racing is worse than one announcement missed, because the learner hears ' +
          'one of them and there is no rule for which.',
      ).toBe('(none)');
    }
  });

  test('is operable by keyboard alone, from a cold page load', async ({ page }, testInfo) => {
    await mountScale(page);

    // ── WHERE ONE TAB LANDS, AND THE ENGINE DIFFERENCE THAT IS A PLATFORM FACT RATHER THAN A
    // WIDGET DEFECT. On chromium and firefox one Tab from a cold load reaches the first
    // radio. On WebKit it does not: macOS excludes radios, checkboxes and buttons from the
    // tab sequence unless Full Keyboard Access is on, and Playwright's WebKit inherits that
    // default — focus stays on the body. Measured 2026-08-31 on all three.
    //
    // THIS IS ASSERTED PER ENGINE RATHER THAN SKIPPED ON THE ODD ONE OUT. A skip would leave
    // a hole exactly where the interesting behaviour is; asserting the measured truth means
    // that if WebKit's default ever changes, or if chromium's stops reaching the control,
    // this case says so. What is asserted UNCONDITIONALLY is the part that is the widget's
    // own: once the group has focus, it is a group.
    //
    // THE RULE IS MACOS'S, NOT WEBKIT'S. Linux WebKit (GitHub's runner, 2026-12-09) reaches
    // the radio on Tab like the other engines, so the no-stop branch is for WebKit on macOS
    // only. ──
    await page.keyboard.press('Tab');
    const afterTab = await page.evaluate(() => {
      const root = window.__webnubs.mount.querySelector('#scale').renderRoot;
      const active = root.activeElement;
      return { tag: active?.localName ?? null, value: active?.value ?? null };
    });

    if (testInfo.project.name === 'webkit' && process.platform === 'darwin') {
      expect(
        afterTab.tag,
        'WebKit reached the radio on Tab, which its platform default does not do. That is a ' +
          'better outcome than the one recorded here — update this case and the measurement ' +
          'in its comment rather than deleting the branch.',
      ).toBeNull();
    } else {
      expect(
        afterTab.tag,
        `one Tab from a cold page load did not reach a control on ${testInfo.project.name}. ` +
          'This widget ships no keyboard module and no tabindex: the claim that a learner ' +
          'can answer without a pointer rests entirely on the fieldset of native radios ' +
          'being in the tab order.',
      ).toBe('input');
      expect(
        afterTab.value,
        'Tab reached a radio other than the first authored point, so the group is not being ' +
          'entered at its start',
      ).toBe(SCALE.points[0].id);
    }

    // ── THE GROUP IS A GROUP, ON ALL THREE ENGINES. Focus is placed on the first point and
    // the arrow key is the only input from here on. Selection follows focus in a native
    // radio group, which is the platform's behaviour and the reason this widget emits a
    // response at each stop — see `renderPoint`'s docstring. ──
    await page.evaluate(() => {
      window.__webnubs.mount
        .querySelector('#scale')
        .renderRoot.querySelectorAll('input[type="radio"]')[0]
        .focus();
    });

    const focused = await page.evaluate(() => {
      const root = window.__webnubs.mount.querySelector('#scale').renderRoot;
      const active = root.activeElement;
      return {
        value: active?.value ?? null,
        checked: active?.checked ?? null,
        outlineWidth: active === null ? null : getComputedStyle(active).outlineWidth,
        outlineStyle: active === null ? null : getComputedStyle(active).outlineStyle,
      };
    });
    expect(focused.value, 'focus did not land on the first point').toBe(SCALE.points[0].id);
    expect(
      focused.checked,
      'placing focus on the first point selected it. A learner who tabs into the group has ' +
        'not answered yet, and a scale that records an answer for arriving is recording ' +
        'something the learner did not say.',
    ).toBe(false);
    expect(
      Number.parseFloat(focused.outlineWidth),
      `the focused point reports a ${focused.outlineWidth} outline. The stylesheet declares ` +
        '`--wn-focus-ring-width` with a 2px fallback on `:focus-visible`, and a keyboard ' +
        'learner who cannot see where they are is not being served by a group they can ' +
        'reach.',
    ).toBeGreaterThanOrEqual(2);

    await page.keyboard.press('ArrowRight');
    const afterArrow = await page.evaluate(() => {
      const root = window.__webnubs.mount.querySelector('#scale').renderRoot;
      const active = root.activeElement;
      return {
        value: active?.value ?? null,
        checked: active?.checked ?? null,
        checkedCount: root.querySelectorAll('input[type="radio"]:checked').length,
      };
    });

    expect(
      afterArrow.value,
      'the arrow key did not move focus to the next point, so the fieldset of native radios ' +
        'is not behaving as one group and this widget owes the keyboard module it does not ship',
    ).toBe(SCALE.points[1].id);
    expect(afterArrow.checked, 'the arrowed-to point was focused but not selected').toBe(true);
    expect(
      afterArrow.checkedCount,
      'more than one point is selected at once, which is not a scale: the radios are not ' +
        'sharing a group name',
    ).toBe(1);
  });
});
