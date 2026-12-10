// The rendered MCQ, analysed by an accessibility engine and measured for colour, in three
// real browser engines.
//
// ── THE WIDGET IS SERVED AND NEVER IMPORTED (CONF-01) ──
//
// `.dependency-cruiser.cjs` forbids this package an import edge to the implementation tier,
// and that prohibition is the reason the suite is worth anything: a suite that imported what
// it grades could not fail an implementation that was wrong. So this file starts the
// package's OWN listener, points it at the widget's built distribution on disk, and drives a
// browser at it. Reading bytes and handing them to a browser is not an import edge, and
// `playwright.config.js` already names `apps/studio-harness/dist` the same way for the same
// reason.
//
// THE BUILT MODULE RATHER THAN THE SOURCE, DELIBERATELY. The artifact a learner receives is
// the one that externalises `lit` and `@webnubs/widget-base`, and the harness page's import
// map is what supplies them — so this is also the only tier in the repository where that
// distribution shape is exercised by something other than a demonstration page.
//
// ── WHAT A GREEN RUN ESTABLISHES, AND WHAT IT DOES NOT ──
//
// `tests/studio-a11y.spec.js` states the general limit and it holds unchanged: automated
// analysis covers a well-documented minority of WCAG, and this is a FLOOR rather than a
// certificate. Nothing here should be cited as "the MCQ passes WCAG 2.1 AA".
//
// Three things are asserted BEYOND what the engine checks, because the design contract asks
// for more than the engine knows about:
//
//   1. THE DOCUMENTED CONTRAST FLOORS, WHICH ARE HIGHER THAN THE ENGINE'S. The engine's
//      `color-contrast` rule enforces 4.5:1 (AA 1.4.3). This project ships a high-contrast
//      DEFAULT and documents 7:1 for all text and 3:1 for control boundaries and state
//      indicators. A passing `color-contrast` therefore says nothing about the floor this
//      widget is actually held to, and the measurement below is the only thing that does.
//
//   2. COLOUR IS NEVER THE ONLY SIGNAL (WCAG 1.4.1). Every per-option state after submit
//      carries a glyph, a VISIBLE text label, and a fill. The engine cannot check this at
//      all; it is checked here by removing the colour and requiring the state to survive.
//
//   3. DISCRIMINABILITY UNDER COLOUR VISION DEFICIENCY. This is the property the choice of
//      accent-blue over a success-green exists to deliver, and until now it was an argument
//      in a design document. The control at the bottom of this file runs the SAME check
//      against the rejected green, which is what turns the argument into a measurement.
//
// ── WHY REAL BROWSERS, AND WHY THREE ──
//
// Computed style and layout are what a contrast measurement reads, and an approximated DOM
// has neither — `color-contrast` does not work under one at all. And the project's browser
// support claim is Chromium, Firefox and WebKit; a check that ran in one would quietly
// narrow the claim to that one, with nothing in the output saying so.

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
 * boundary rule draws — `tests/viewer-csp.spec.js` names the viewer's source tree the same
 * way and neither file acquires an edge by doing so.
 */
const MCQ_MODULE = resolve(HERE, '../../../widgets/mcq/dist/webnubs-widget-mcq.js');

/** Whether the widget has been built in this checkout. */
const MCQ_BUILT = existsSync(MCQ_MODULE);

/**
 * The variable that turns a missing build from a skip into a failure.
 *
 * A SKIP IS A HOLE, SO IT IS CLOSED FROM THE OTHER SIDE — `playwright.config.js`'s reasoning
 * for the studio application, applied to the widget. A third party running
 * `npx @webnubs/conformance ./their-widget.js` has this package's published files and no
 * `widgets/` directory above them, so this spec skips for them: it grades our reference
 * widget and not theirs. The repository's own `pnpm conformance` sets the variable, and
 * under it a forgotten build fails rather than removing the gate.
 */
const REQUIRE_MCQ_ENV = 'WEBNUBS_REQUIRE_MCQ_WIDGET';

if (process.env[REQUIRE_MCQ_ENV] === '1' && !MCQ_BUILT) {
  throw new Error(
    `${REQUIRE_MCQ_ENV}=1 was set and there is no built widget module at ${MCQ_MODULE}. ` +
      'Run `pnpm --filter @webnubs/widget-mcq build` first; skipping this gate would ' +
      'report success for a check that did not run.',
  );
}

/** The documented text floor: WCAG 2.1 AAA 1.4.6, raised from AA by decision. */
const TEXT_CONTRAST_FLOOR = 7;

/** The documented non-text floor: AA 1.4.11, for control boundaries and state indicators. */
const NON_TEXT_CONTRAST_FLOOR = 3;

/**
 * The floor on how many DISTINCT effective backgrounds the sweep must have seen.
 *
 * WITHOUT IT, "EVERY SURFACE" IS SATISFIED BY ONE. The contract requires the floors to hold
 * against every surface the element can appear on and not merely the common one, and after a
 * submit this widget renders text on the canvas, on the group panel, on a disabled row, on
 * the correct row's tint, on an incorrect row's tint, and on the accent fill. A sweep that
 * found one background found one surface, however many elements it walked.
 */
const DISTINCT_SURFACE_FLOOR = 4;

/**
 * The floor on perceptual distance between the two markers under a simulated deficiency.
 *
 * CALIBRATED AGAINST THE REJECTED ALTERNATIVE RATHER THAN CHOSEN. Measured with the
 * functions below: the shipped accent/danger pair holds 75.6, 97.7 and 78.8 under protanopia,
 * deuteranopia and tritanopia; a success-green against the same danger collapses to 29.4 and
 * 13.8 on the first two. Forty sits well clear of both, and the control at the bottom of this
 * file is what keeps that separation a fact rather than a memory.
 */
const CVD_DISTANCE_FLOOR = 40;

/**
 * The floor on nodes the analysis inspected.
 *
 * NODES AND NOT RULES, on `studio-a11y.spec.js`'s reasoning: the passed-RULE count is the
 * same against a page carrying one of everything and nothing else, and the passed-NODE count
 * is how much document the analysis actually looked at. An empty body yields four.
 */
const PASSED_NODE_FLOOR = 30;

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
  scorePolicy: 'highest',
  feedbackBands: [
    { from: 0, feedback: 'Neither product found yet.' },
    { from: 0.4, feedback: 'Part way there.' },
    { from: 0.9, feedback: 'Both products found.' },
  ],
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

/** @param {number} channel Linear 0–1 */
const toSrgb = (channel) => {
  const v = channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055;
  return Math.min(255, Math.max(0, Math.round(v * 255)));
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
 * Simulate a dichromatic view of a colour.
 *
 * Viénot, Brettel and Mollon's 1999 single-plane projection, applied in LINEAR light, which
 * is the step an implementation working in gamma-encoded values gets wrong — the error is
 * largest exactly in the dark saturated region both of these markers occupy.
 *
 * @type {Readonly<Record<string, number[][]>>}
 */
const DICHROMAT_PROJECTION = Object.freeze({
  protanopia: [
    [0.11238, 0.88762, 0],
    [0.11238, 0.88762, 0],
    [0.00401, -0.00401, 1],
  ],
  deuteranopia: [
    [0.29275, 0.70725, 0],
    [0.29275, 0.70725, 0],
    [-0.02234, 0.02234, 1],
  ],
  tritanopia: [
    [1, 0.14461, -0.14461],
    [0, 0.85924, 0.14076],
    [0, 0.85924, 0.14076],
  ],
});

/**
 * @param {{r: number, g: number, b: number}} rgb
 * @param {keyof typeof DICHROMAT_PROJECTION} deficiency
 * @returns {{r: number, g: number, b: number}}
 */
function simulate(rgb, deficiency) {
  const linear = [toLinear(rgb.r), toLinear(rgb.g), toLinear(rgb.b)];
  const matrix = DICHROMAT_PROJECTION[deficiency];
  const [r, g, b] = matrix.map(
    (row) => row[0] * linear[0] + row[1] * linear[1] + row[2] * linear[2],
  );
  return { r: toSrgb(r), g: toSrgb(g), b: toSrgb(b) };
}

/** CIE L*a*b*, D65. @param {{r: number, g: number, b: number}} rgb */
function toLab({ r, g, b }) {
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)];
  const x = (lr * 0.4124 + lg * 0.3576 + lb * 0.1805) / 0.95047;
  const y = lr * 0.2126 + lg * 0.7152 + lb * 0.0722;
  const z = (lr * 0.0193 + lg * 0.1192 + lb * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/**
 * Perceptual distance between two colours.
 *
 * A DISTANCE AND NOT A CONTRAST RATIO, AND THE CHOICE IS THE MEASUREMENT'S WHOLE VALIDITY.
 * These two markers are discriminable by HUE rather than by lightness — measured, the
 * shipped pair sits at a contrast ratio of about 1.1, because a dark blue and a dark red are
 * equally dark. A luminance test would fail the correct design and pass a pair of greys.
 *
 * @param {{r: number, g: number, b: number}} a
 * @param {{r: number, g: number, b: number}} b
 * @returns {number}
 */
function perceptualDistance(a, b) {
  const first = toLab(a);
  const second = toLab(b);
  return Math.hypot(first[0] - second[0], first[1] - second[1], first[2] - second[2]);
}

/** @param {{r: number, g: number, b: number}} rgb */
const describe = ({ r, g, b }) => `rgb(${r}, ${g}, ${b})`;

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
 * Load the harness page, mount the widget, and optionally answer it.
 *
 * THE ELEMENT IS APPENDED TO THE MOUNT POINT AND NOTHING ELSE IS BUILT. The served
 * `src/harness.html` carries the landmark and the level-one heading itself (D-06, UI-SPEC
 * H-1), so constructing a second pair here would nest a landmark inside a landmark and give
 * the document two level-one headings — findings on a widget nobody edited. The reason the
 * page needs that structure at all is stated in that document's header, which is the layer
 * that owns it; `tests/harness-negative-control.spec.js` is what proves the page contributes
 * nothing of its own.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{answer?: number[]}} [options] Option indexes to choose before submitting. Omitted
 *   entirely, the widget is left unanswered.
 */
async function mountQuestion(page, { answer } = {}) {
  await page.goto(`${harness.url}/harness.html`);

  await page.evaluate(
    async ({ question, chosen }) => {
      const mount = window.__webnubs.mount;

      const namespace = await import(globalThis.__webnubs.widgetUrl);
      customElements.define(namespace.suggestedTagName, namespace.WidgetClass);

      const element = document.createElement(namespace.suggestedTagName);
      element.id = 'question';
      element.config = question;
      element.contentInstanceId = 'a11y-document';
      element.widgetId = 'a11y-question';
      mount.append(element);

      await element.updateComplete;

      if (chosen === null) return;

      for (const index of chosen) {
        element.renderRoot.querySelectorAll('.option')[index].click();
        await element.updateComplete;
      }
      element.renderRoot.querySelector('.submit').click();
      await element.updateComplete;
    },
    { question: QUESTION, chosen: answer ?? null },
  );

  // ── ANTI-VACUITY, AND IT IS THE FIRST THING RATHER THAN THE LAST. Every assertion in
  // every case below is satisfied by a page on which nothing rendered: no violations, no
  // colour to measure, no marker to compare. ──
  await expect(page.locator('#question')).toBeAttached();
  const optionCount = await page.evaluate(
    () =>
      window.__webnubs.mount.querySelector('#question').renderRoot.querySelectorAll('.option')
        .length,
  );
  expect(optionCount, 'the widget mounted but rendered no options').toBe(QUESTION.options.length);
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
 * No `withTags` filter. Restricting to a tag set narrows what can fail, and a gate that runs
 * fewer rules than it could is a gate somebody has already negotiated with.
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
 * THE EFFECTIVE BACKGROUND IS WALKED ACROSS THE SHADOW BOUNDARY. A row's own background is
 * often transparent, so the colour a learner actually sees behind its text is an ancestor's —
 * and the widget's own canvas is on its host, one shadow boundary up from every element in
 * here. Stopping at the shadow root would measure text against nothing.
 *
 * @param {import('@playwright/test').Page} page
 */
function readColours(page) {
  return page.evaluate(() => {
    const element = window.__webnubs.mount.querySelector('#question');
    const root = element.renderRoot;

    // ALPHA IS PARSED WITH A REGULAR EXPRESSION RATHER THAN BY SPLITTING ON A COMMA, and
    // the difference is the whole of whether this function works. A browser reports a
    // transparent background as `rgba(0, 0, 0, 0)`; splitting that on commas leaves ` 0)`,
    // whose `Number` is `NaN`, and `NaN !== 0` is true — so the naive form treats every
    // transparent element as opaque and reports `rgba(0, 0, 0, 0)` as the surface behind
    // the text. Measured: it collapsed every text colour onto one non-colour and made the
    // whole sweep report two distinct surfaces where there are six.
    const opacityOf = (value) => {
      const parts = String(value).match(/[\d.]+/g);
      if (parts === null) return 0;
      return parts.length >= 4 ? Number(parts[3]) : 1;
    };

    /** The nearest ancestor background that is not fully transparent, across shadow roots. */
    const effectiveBackground = (node) => {
      let current = node;
      for (let step = 0; step < 100 && current !== null && current !== undefined; step += 1) {
        if (current.nodeType === Node.ELEMENT_NODE) {
          const value = getComputedStyle(current).backgroundColor;
          if (value !== 'transparent' && opacityOf(value) > 0) return value;
        }
        // The host is where the walk leaves a shadow tree, and it is where this widget's own
        // canvas lives — a walk that stopped at the shadow root would measure every label
        // against nothing.
        current = current.parentElement ?? current.getRootNode?.().host ?? null;
      }
      // The document's own default, which is what a page with no background paints.
      return 'rgb(255, 255, 255)';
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
        text.push({
          label: `${node.localName}.${node.className}`,
          colour: style.color,
          background: effectiveBackground(node),
          fontSize: Number.parseFloat(style.fontSize),
          fontWeight: style.fontWeight,
          sample: node.textContent.trim().slice(0, 40),
        });
      }

      // Every bordered element, WITH whether it is a control. The split is made here and
      // judged in Node, because the contract draws it explicitly: a control boundary and a
      // state indicator carry 1.4.11's floor, and a decorative divider is exempt. Collecting
      // only the controls would make the exemption invisible and therefore un-auditable.
      const widths = [
        style.borderTopWidth,
        style.borderInlineStartWidth,
        style.borderBottomWidth,
      ].map(Number.parseFloat);
      if (widths.some((width) => width > 0)) {
        boundaries.push({
          label: `${node.localName}.${node.className}`,
          // A control is something a learner operates: the option rows carry a checkbox or
          // radio role and the commit and retry controls are buttons. The option GROUP is
          // not one — it is a container, and its border is the decorative divider the colour
          // table marks exempt at 1.65:1.
          isControl: node.matches('button, [role="radio"], [role="checkbox"]'),
          colour: style.borderTopWidth !== '0px' ? style.borderTopColor : style.borderLeftColor,
          // A tint is a fill and never a boundary — both tints measure barely above their
          // surface by construction — so what carries 1.4.11 on a tinted row is its rail.
          rail: style.borderInlineStartColor,
          background: effectiveBackground(node.parentElement ?? node),
        });
      }
    }

    const markers = {};
    for (const kind of ['correct', 'missed', 'incorrect']) {
      const marker = root.querySelector(`.marker--${kind}`);
      markers[kind] =
        marker === null
          ? null
          : {
              colour: getComputedStyle(marker).color,
              label: marker.textContent.trim(),
              // THE GEOMETRY, NOT THE MARKUP. Reading the serialised markup would be a
              // banned sink even for a read — `packages/eslint-config` bans the identifier
              // rather than the direction, deliberately, because a codebase where the read
              // is allowed is a codebase where the write is one edit away. It is also the
              // weaker comparison: two glyphs could differ in whitespace and agree in shape.
              // What matters here is whether the two markers DRAW something different.
              glyph:
                [...(marker.querySelector('svg')?.children ?? [])]
                  .map(
                    (shape) =>
                      `${shape.localName}(${shape.getAttribute('d') ?? ''}` +
                      `${shape.getAttribute('cx') ?? ''},${shape.getAttribute('r') ?? ''})`,
                  )
                  .join(' ') || null,
            };
    }

    return { text, boundaries, markers };
  });
}

test.describe('the rendered MCQ, analysed and measured', () => {
  test.skip(!MCQ_BUILT, 'the MCQ widget is not built in this checkout');

  test('carries no detectable accessibility violation, before and after a submit', async ({
    page,
  }) => {
    await mountQuestion(page);
    const unanswered = await analyse(page);

    expect(
      unanswered.passedNodes,
      'the analysis inspected too few nodes to be about this widget. An analysis of a blank ' +
        'document reports four and no violations, which is indistinguishable from a clean ' +
        'pass unless this floor is here.',
    ).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
    expect(
      describeViolations(unanswered.violations),
      'accessibility violations on an unanswered question',
    ).toBe('(none)');
    expect(
      unanswered.contrastNodes,
      'the contrast rule did not run. It is the check most likely to be silently skipped — ' +
        'it needs computed style and layout — and its absence is a hole rather than a pass.',
    ).toBeGreaterThanOrEqual(1);

    // ── AFTER A SUBMIT: markers, a feedback region, disabled rows and a retry control, none
    // of which exists on the document analysed above. ──
    await mountQuestion(page, { answer: [0] });
    const answered = await analyse(page);

    expect(
      describeViolations(answered.violations),
      'accessibility violations with the feedback region and the per-option markers rendered',
    ).toBe('(none)');
    expect(
      answered.passedNodes,
      'the answered document did not inspect strictly more markup than the unanswered one, ' +
        'so the submit rendered nothing new and this gate covered less than it reports',
    ).toBeGreaterThan(unanswered.passedNodes);
    expect(answered.contrastNodes).toBeGreaterThanOrEqual(1);
  });

  test('holds the documented contrast floors on every surface it renders on', async ({ page }) => {
    // ONE ANSWER PRODUCES EVERY SURFACE AT ONCE, which is what makes "every surface, not
    // merely the common one" measurable rather than aspirational: one key chosen leaves a
    // correct row on the accent tint, a missed key on the accent tint, two untouched rows on
    // the sunken fill, the group on the panel, the feedback region on the panel, and the
    // retry control on the accent fill — all on one screen.
    await mountQuestion(page, { answer: [0] });
    const { text, boundaries } = await readColours(page);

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
      const ratio = contrast(foreground, background);
      if (ratio < TEXT_CONTRAST_FLOOR) {
        failures.push(
          `${entry.label} ("${entry.sample}") ${entry.colour} on ${entry.background} = ` +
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

    // ── AND THE NON-TEXT FLOOR, on the boundaries a learner uses to tell one control from
    // the next. A tint is a fill and never a boundary: both tints measure barely above their
    // surface by construction, and what carries 1.4.11 on a tinted row is its rail. ──
    const controls = boundaries.filter((entry) => entry.isControl);
    expect(
      controls.length,
      'no control boundary was measured. Four option rows and one button carry one, so an ' +
        'empty list means the sweep missed them rather than that the widget has none.',
    ).toBeGreaterThanOrEqual(5);

    const boundaryFailures = [];
    for (const entry of controls) {
      const background = parseRgb(entry.background);
      if (background === null) continue;
      for (const [name, value] of [
        ['border', entry.colour],
        ['rail', entry.rail],
      ]) {
        const colour = parseRgb(value);
        if (colour === null || colour.a === 0) continue;
        const ratio = contrast(colour, background);
        if (ratio < NON_TEXT_CONTRAST_FLOOR) {
          boundaryFailures.push(
            `${entry.label} ${name} ${value} on ${entry.background} = ${ratio.toFixed(2)}:1`,
          );
        }
      }
    }

    expect(
      boundaryFailures.join('\n') || '(none)',
      `control boundaries below the documented ${NON_TEXT_CONTRAST_FLOOR}:1 floor`,
    ).toBe('(none)');

    // ── AND THE EXEMPTION CANNOT WIDEN. The colour table marks one token decorative and
    // says in as many words that it is never a control boundary. That sentence is only worth
    // anything if something checks it, so: no colour used on a decorative divider may also
    // appear on a control's boundary. Without this, moving the subtle colour onto an option
    // row would drop that row under 1.4.11 while every assertion above stayed green. ──
    // The set that is actually RELYING on the exemption: a non-control boundary whose own
    // ratio is below the floor. A non-control boundary that clears it needs no exemption and
    // is not evidence of one — this widget draws several in the same colours its controls
    // use, and treating those as "decorative" would make the check fire on the ordinary case
    // and be relaxed within a week.
    const decorative = new Set(
      boundaries
        .filter((entry) => !entry.isControl)
        .filter((entry) => {
          const colour = parseRgb(entry.colour);
          const background = parseRgb(entry.background);
          if (colour === null || background === null || colour.a === 0) return false;
          return contrast(colour, background) < NON_TEXT_CONTRAST_FLOOR;
        })
        .map((entry) => entry.colour),
    );

    // ANTI-VACUITY: there IS an exemption in play. An empty set makes the assertion below
    // pass by having nothing to check, and the colour table names one exempt token — so an
    // empty set means the sweep stopped finding it rather than that it stopped existing.
    expect(
      decorative.size,
      'no boundary is relying on the decorative exemption, so the check that the exemption ' +
        'has not widened is checking nothing',
    ).toBeGreaterThan(0);
    const onControls = new Set(controls.flatMap((entry) => [entry.colour, entry.rail]));
    const leaked = [...decorative].filter((colour) => onControls.has(colour));
    expect(
      leaked.join(', ') || '(none)',
      'a colour used for a decorative divider is also carrying a control boundary. The ' +
        'decorative token is exempt from 1.4.11 precisely because it is decorative; the ' +
        'moment it bounds a control, the exemption is a hole.',
    ).toBe('(none)');
  });

  test('leaves every per-option state readable with all colour removed', async ({ page }) => {
    await mountQuestion(page, { answer: [0] });
    const { markers } = await readColours(page);

    // The three states one answer produces: a key chosen, a key missed, and — with no
    // distractor chosen — no incorrect marker at all. The third is asserted absent rather
    // than skipped, because a marker on every row would drown the ones that mean something.
    expect(markers.correct, 'no correct marker was rendered').not.toBeNull();
    expect(markers.missed, 'no marker for the key the learner did not choose').not.toBeNull();
    expect(markers.incorrect, 'an incorrect marker appeared on a row nobody chose').toBeNull();

    for (const kind of ['correct', 'missed']) {
      // A VISIBLE TEXT LABEL, NOT AN ACCESSIBLE NAME. An attribute is invisible to a sighted
      // learner, drifts from the catalog, and is the standard way a marker ships
      // untranslated — so the words have to be in the document.
      expect(markers[kind].label, `the ${kind} marker carries no visible text`).not.toBe('');
      expect(markers[kind].glyph, `the ${kind} marker carries no glyph`).not.toBeNull();
    }

    // ── AND THE GLYPHS ARE DIFFERENT SHAPES RATHER THAN ONE SHAPE IN TWO COLOURS, which is
    // what "colour removed" actually tests. A glyph set differing only by colour satisfies
    // the letter of "a glyph, a label and a fill" and fails its whole purpose. ──
    expect(
      markers.correct.glyph,
      'the two markers draw the same shape, so removing colour leaves them identical',
    ).not.toBe(markers.missed.glyph);
  });

  test('keeps the correct and incorrect markers discriminable under colour vision deficiency', async ({
    page,
  }) => {
    // BOTH MARKERS ON ONE SCREEN: a key chosen and a distractor chosen.
    await mountQuestion(page, { answer: [0, 2] });
    const { markers } = await readColours(page);

    expect(markers.correct).not.toBeNull();
    expect(markers.incorrect).not.toBeNull();

    const correct = parseRgb(markers.correct.colour);
    const incorrect = parseRgb(markers.incorrect.colour);
    expect(correct, 'the correct marker has no readable colour').not.toBeNull();
    expect(incorrect, 'the incorrect marker has no readable colour').not.toBeNull();

    // ── ANTI-VACUITY: the two are actually different colours to begin with. Two identical
    // colours survive every simulation unchanged and would pass a badly written version of
    // the sweep below at distance zero — but they would pass a sloppy one at any threshold
    // that compared each against itself. ──
    expect(describe(correct)).not.toBe(describe(incorrect));

    for (const deficiency of Object.keys(DICHROMAT_PROJECTION)) {
      const distance = perceptualDistance(
        simulate(correct, deficiency),
        simulate(incorrect, deficiency),
      );
      expect(
        distance,
        `under ${deficiency} the correct marker (${describe(correct)}) and the incorrect ` +
          `marker (${describe(incorrect)}) are ${distance.toFixed(1)} apart, below the ` +
          `${CVD_DISTANCE_FLOOR} floor. There is no third semantic colour in this palette ` +
          'precisely so this holds: correct is the accent rather than a success green, ' +
          'because red against green is the single worst pairing available.',
      ).toBeGreaterThanOrEqual(CVD_DISTANCE_FLOOR);
    }

    // ── THE CONTROL, AND IT IS WHAT MAKES THE SWEEP ABOVE A MEASUREMENT RATHER THAN A
    // RITUAL. The obvious alternative — a success green for correct — is run through the
    // identical arithmetic against the SAME incorrect colour the widget actually rendered.
    // If this stopped failing, the check above would have stopped being able to fail. ──
    const successGreen = { r: 0x1e, g: 0x7b, b: 0x34 };
    const collapsed = ['protanopia', 'deuteranopia'].map((deficiency) =>
      perceptualDistance(simulate(successGreen, deficiency), simulate(incorrect, deficiency)),
    );
    expect(
      Math.min(...collapsed),
      'a success green would have passed this check, which means the check cannot ' +
        'distinguish the palette decision it exists to defend',
    ).toBeLessThan(CVD_DISTANCE_FLOOR);
  });
});
