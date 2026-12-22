// The rendered Flashcard deck, analysed by an accessibility engine and measured for colour,
// in three real browser engines.
//
// ── THE WIDGET IS SERVED AND NEVER IMPORTED (CONF-02) ──
//
// `.dependency-cruiser.cjs` forbids this package an import edge to the implementation tier,
// and that prohibition is the reason the suite is worth anything: a suite that imported what
// it grades could not fail an implementation that was wrong. So this file starts the
// package's OWN listener, points it at the widget's built distribution on disk, and drives a
// browser at it. Reading bytes and handing them to a browser is not an import edge, and
// `tests/mcq-a11y.spec.js` names the other widget's distribution the same way for the same
// reason.
//
// THE BUILT MODULE RATHER THAN THE SOURCE, DELIBERATELY. The artifact a learner receives is
// the one that externalises `lit` and `@webnubs/widget-base`, and the harness page's import
// map is what supplies them.
//
// ── WHAT A GREEN RUN ESTABLISHES, AND WHAT IT DOES NOT ──
//
// `tests/studio-a11y.spec.js` states the general limit and it holds unchanged: automated
// analysis covers a well-documented minority of WCAG, and this is a FLOOR rather than a
// certificate. Nothing here should be cited as "the Flashcard passes WCAG 2.1 AA".
//
// Two things are asserted BEYOND what the engine checks, because the design contract asks for
// more than the engine knows about:
//
//   1. THE DOCUMENTED CONTRAST FLOORS, WHICH ARE HIGHER THAN THE ENGINE'S. The engine's
//      `color-contrast` rule enforces 4.5:1 (AA 1.4.3). This project ships a high-contrast
//      DEFAULT and documents 7:1 for all text and 3:1 for control boundaries. A passing
//      `color-contrast` therefore says nothing about the floor this widget is actually held
//      to, and the measurement below is the only thing that does.
//
//   2. THE DIMMED BOUNDARY CONTROL, COMPOSITED (UI-SPEC N-4). At the ends of the deck the
//      navigation controls take `aria-disabled` and are dimmed by an OPACITY. What a learner
//      sees is therefore neither the token's value nor the element's computed `color` — it is
//      the composite of the two against the surface behind them. A test that read the token
//      would pass while the learner looked at something that failed, so the composite is
//      computed here and the raw value is asserted to differ from it.
//
// ── THE ENGINE REPORTS `color-contrast` AS INCOMPLETE ON THE UNFLIPPED CARD, ON ALL THREE
//    ENGINES, AND THAT IS THIS WIDGET'S SHAPE RATHER THAN A DEFECT IN THIS FILE ──
//
// Both faces are always in the document — that is what makes the disclosure state readable
// without a re-render — so the hidden face is a real box stacked on the showing one inside a
// `preserve-3d` container. The engine reports "background color could not be determined
// because it is overlapped by another element" for the three front-face nodes and cannot
// decide them. It is an INCOMPLETE rather than a violation, the rule still PASSES on three
// other nodes in the same document, and the sweep further down measures every one of those
// nodes against the documented floor by reading computed style directly, which is the
// measurement the engine declined to make. Measured on chromium, firefox and webkit,
// 2026-08-20; the flipped document reports no incomplete rule at all.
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
 * boundary rule draws — `tests/mcq-a11y.spec.js` and `tests/viewer-csp.spec.js` name a source
 * tree the same way and neither file acquires an edge by doing so.
 */
const FLASHCARD_MODULE = resolve(
  HERE,
  '../../../widgets/flashcard/dist/webnubs-widget-flashcard.js',
);

/** Whether the widget has been built in this checkout. */
const FLASHCARD_BUILT = existsSync(FLASHCARD_MODULE);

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
const REQUIRE_FLASHCARD_ENV = 'WEBNUBS_REQUIRE_FLASHCARD_WIDGET';

if (process.env[REQUIRE_FLASHCARD_ENV] === '1' && !FLASHCARD_BUILT) {
  throw new Error(
    `${REQUIRE_FLASHCARD_ENV}=1 was set and there is no built widget module at ` +
      `${FLASHCARD_MODULE}. Run \`pnpm --filter @webnubs/widget-flashcard build\` first; ` +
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
 * MEASURED FROM THIS WIDGET RATHER THAN COPIED FROM THE OTHER ONE, and the difference is the
 * whole reason this constant is not `30`. This widget is structurally smaller than the MCQ —
 * one card, two faces, three controls and one indicator, against a widget that renders a row
 * per answer option — so a floor calibrated against that one says nothing about this one in
 * either direction.
 *
 * Measured 2026-08-20 against the built module on the served harness page, through the same
 * analysis helper the assertions use. All three engines agreed exactly:
 *
 *   | Engine   | Initial render | Flipped |
 *   |----------|---------------:|--------:|
 *   | chromium |             58 |      60 |
 *   | firefox  |             58 |      60 |
 *   | webkit   |             58 |      60 |
 *
 * Forty-five is thirteen below the lowest of those six, which is headroom enough that an
 * engine's own rule-set moving does not turn a healthy widget red. It is also well above the
 * two degenerate documents either of which would otherwise pass silently: a CONFORMANT empty
 * harness page costs 16 passed nodes (identical on all three engines) and this widget
 * rendering only its empty-deck notice costs 25 (measured the same day, same three engines).
 * Both fire this floor, which is what makes it a floor rather than a number.
 *
 * NODES AND NOT RULES, on `studio-a11y.spec.js`'s reasoning: the passed-RULE count is the
 * same against a page carrying one of everything and nothing else, and the passed-NODE count
 * is how much document the analysis actually looked at.
 */
const PASSED_NODE_FLOOR = 45;

/**
 * The floor on how many DISTINCT effective backgrounds the sweep must have seen.
 *
 * WITHOUT IT, "EVERY SURFACE" IS SATISFIED BY ONE. MEASURED RATHER THAN COPIED, for the same
 * reason the node floor is: this widget has fewer distinct surfaces than the MCQ, because it
 * has no selection state and no correctness state and therefore no tinted rows. Measured
 * two, identically on all three engines — the card surface behind the showing face, the flip
 * strip and the navigation row, and the panel fill behind the other face. It was three until
 * the widget polish (2026-12-14) made the flip strip an outlined control rather than an
 * accent fill. The MCQ's four is not this widget's number and copying it would fail a
 * correct widget.
 */
const DISTINCT_SURFACE_FLOOR = 2;

/**
 * A three-card deck with rich text on one front, plain text elsewhere.
 *
 * THREE CARDS RATHER THAN ONE, so the position indicator reads a plural and — on the first
 * card — the previous control is at a boundary while the next control is not. That puts the
 * dimmed and the undimmed navigation states on ONE screen, which is what makes the composite
 * measurement below non-vacuous: the two are compared against each other.
 *
 * A card is a front and a back, with no `id`: the published form schema closes each card over its
 * properties, so a fixture carrying anything it does not list is a deck nobody could publish.
 */
const DECK = {
  cards: [
    { front: 'What is the **capital** of France?', back: 'Paris.' },
    { front: 'What is the capital of Japan?', back: 'Tokyo.' },
    { front: 'What is the capital of Peru?', back: 'Lima.' },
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
 * THE ONE MEASUREMENT THIS PHASE ADDS, AND THE REASON IT IS NOT OPTIONAL. UI-SPEC N-4 dims
 * the navigation controls at the ends of the deck with an `opacity` rather than by
 * substituting a lighter token, so no token in the system holds the value on screen. The
 * dimmed label's declared colour clears the text floor by a wide margin and the value a
 * learner reads clears it by far less; the dimmed BOUNDARY is the one that decides the
 * shipped opacity at all. Reading either from the token would be measuring a number nobody
 * looks at.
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
  if (!FLASHCARD_BUILT) return;
  // PORT ZERO. Three engines run as three projects and this file may run in more than one
  // worker at a time; a fixed port would make the second one fail to bind, or worse, reach
  // the first one's listener.
  harness = await startServer({ port: 0, widget: FLASHCARD_MODULE });
});

test.afterAll(async () => {
  await harness?.close();
  harness = null;
});

/**
 * Load the harness page, mount the deck, and optionally flip it.
 *
 * THE ELEMENT IS APPENDED TO THE MOUNT POINT AND NOTHING ELSE IS BUILT. The served
 * `src/harness.html` carries the landmark and the level-one heading itself (D-06, UI-SPEC
 * H-1), so constructing a second pair here would nest a landmark inside a landmark and give
 * the document two level-one headings — findings on a widget nobody edited. The reason the
 * page needs that structure at all is stated in that document's header, which is the layer
 * that owns it; `tests/harness-negative-control.spec.js` is what proves the page contributes
 * nothing of its own.
 *
 * THE PREFERENCE IS PUSHED AS A PROPERTY, WHICH IS THE ONLY ROUTE A REAL HOST HAS. A11Y-011
 * puts the obligation on the host and A11Y-012 forbids a widget determining reduced motion by
 * reading its own environment, so setting a duration custom property here would exercise the
 * stylesheet and assert nothing about the contract.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{flip?: boolean, reducedMotion?: boolean, deck?: object}} [options]
 */
async function mountDeck(page, { flip = false, reducedMotion = false, deck = DECK } = {}) {
  await page.goto(`${harness.url}/harness.html`);

  await page.evaluate(
    async ({ config, shouldFlip, motion }) => {
      const mount = window.__webnubs.mount;

      const namespace = await import(globalThis.__webnubs.widgetUrl);
      customElements.define(namespace.suggestedTagName, namespace.WidgetClass);

      const element = document.createElement(namespace.suggestedTagName);
      element.id = 'deck';
      element.config = config;
      element.reducedMotion = motion;
      element.contentInstanceId = 'a11y-document';
      element.widgetId = 'a11y-deck';
      mount.append(element);

      await element.updateComplete;

      if (!shouldFlip) return;

      element.renderRoot.querySelector('button.flip').click();
      await element.updateComplete;
      // The face swap lands at the rotation's MIDPOINT on the animated path, so the state
      // the analysis reads is waited for rather than assumed to have arrived. Under the
      // reduced-motion preference it has already landed and this wait costs the run its
      // duration and nothing else.
      await new Promise((settle) => setTimeout(settle, 600));
      await element.updateComplete;
    },
    { config: deck, shouldFlip: flip, motion: reducedMotion },
  );

  // ── ANTI-VACUITY, AND IT IS THE FIRST THING RATHER THAN THE LAST. Every assertion in
  // every case below is satisfied by a page on which nothing rendered: no violations, no
  // node count worth a floor, no colour to measure, no boundary to composite. This runs
  // inside the mount helper so that no case can reach an accessibility assertion without
  // having passed it. ──
  await expect(page.locator('#deck')).toBeAttached();
  const rendered = await page.evaluate(() => {
    const root = window.__webnubs.mount.querySelector('#deck').renderRoot;
    return {
      card: root.querySelector('.card') !== null,
      faces: root.querySelectorAll('.face').length,
      controls: root.querySelectorAll('button.flip, button.previous, button.next').length,
    };
  });
  expect(rendered.card, 'the widget mounted but rendered no card').toBe(true);
  expect(
    rendered.faces,
    'both faces are always in the document; the mount rendered a different number',
  ).toBe(2);
  expect(rendered.controls, 'the widget mounted but did not render its three controls').toBe(3);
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
 * THE AGGREGATE SHAPE, AS THE OTHER WIDGET'S SPEC USES. The shippable tier in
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
 * THE EFFECTIVE BACKGROUND IS WALKED ACROSS THE SHADOW BOUNDARY. A face's own background is
 * often the one behind it, and the widget's own canvas is on its HOST, one shadow boundary up
 * from every element in here. Stopping at the shadow root would measure text against nothing.
 *
 * THE WALK ALSO ACCUMULATES OPACITY, AND IT STOPS WHERE THE BACKGROUND WAS FOUND. An opacity
 * on an ancestor of both the text and its surface dims the two together and changes no
 * contrast ratio; an opacity between them is the only kind a learner can see, which is
 * exactly the dimmed navigation control. Accumulating past the surface would report a
 * darkening nobody experiences.
 *
 * THE FACE THAT IS NOT SHOWING IS INCLUDED DELIBERATELY. It carries `inert` and
 * `aria-hidden`, so it is out of the accessibility tree — and it is on screen the moment the
 * learner flips, painted on the panel fill, which is one of the three surfaces this widget
 * has. Excluding it would drop a surface a learner reads.
 *
 * @param {import('@playwright/test').Page} page
 */
function readColours(page) {
  return page.evaluate(() => {
    const element = window.__webnubs.mount.querySelector('#deck');
    const root = element.renderRoot;

    // ALPHA IS PARSED WITH A REGULAR EXPRESSION RATHER THAN BY SPLITTING ON A COMMA, and
    // the difference is the whole of whether this function works. A browser reports a
    // transparent background as `rgba(0, 0, 0, 0)`; splitting that on commas leaves ` 0)`,
    // whose `Number` is `NaN`, and `NaN !== 0` is true — so the naive form treats every
    // transparent element as opaque and reports `rgba(0, 0, 0, 0)` as the surface behind the
    // text. Both navigation controls declare a transparent fill, so the naive form would
    // report them on a non-colour and collapse this widget's three surfaces to two.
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
    const icons = [];

    for (const node of root.querySelectorAll('*')) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') continue;

      // An icon is a non-text graphic: its stroke is the control's colour (`currentColor`),
      // and on an icon-only control it is the whole visible label.
      if (node.localName === 'svg' && node.classList.contains('wn-icon')) {
        // The control around an icon may paint its own surface (a round button does), which
        // stops `surfaceOf` before it reaches that control's opacity. The opacity of every
        // ancestor applies to the glyph, so it is multiplied here up to the host.
        const surface = surfaceOf(node);
        let opacity = 1;
        for (let up = node; up !== null && up !== undefined;) {
          if (up.nodeType === Node.ELEMENT_NODE) opacity *= ownOpacity(up);
          up = up.parentElement ?? null;
        }
        icons.push({
          label: `${node.parentElement?.localName}.${node.parentElement?.classList[0] ?? ''}`,
          colour: style.color,
          background: surface.background,
          opacity,
          dimmed: node.closest('[aria-disabled="true"]') !== null,
        });
      }

      if (holdsOwnText(node)) {
        const surface = surfaceOf(node);
        text.push({
          label: `${node.localName}.${node.className}`,
          colour: style.color,
          background: surface.background,
          opacity: surface.opacity,
          dimmed: node.closest('[aria-disabled="true"]') !== null,
          sample: node.textContent.trim().slice(0, 40),
        });
      }

      // Every bordered element, WITH whether it is a control. The split is made here and
      // judged in Node, because the contract draws it explicitly: a control boundary carries
      // 1.4.11's floor and a decorative divider is exempt. Collecting only the controls would
      // make the exemption invisible and therefore un-auditable.
      //
      // MEASURED: since the widget polish (2026-12-14) this widget draws decorative edges in
      // `--wn-border-subtle`: the stacked card edges behind the deck and the dashed rule
      // between a face and the flip strip. Neither bounds a control. The controls are
      // measured on their side edges below, which are `--wn-border`.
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
          // A control is something a learner operates: all three of this widget's are
          // buttons. Nothing else in its tree is.
          isControl: node.matches('button'),
          // N-3: at the ends of the deck a navigation control takes the disabled STATE and
          // stays focusable. The dim is an opacity, which is why the composite exists.
          dimmed: node.getAttribute('aria-disabled') === 'true',
          // The SIDE edge, which every bordered thing here draws: the flip strip's top edge
          // is a dashed subtle rule dividing it from the face above, a divider rather than
          // the control's boundary, and its sides and foot are the boundary.
          colour:
            style.borderInlineStartWidth !== '0px'
              ? style.borderInlineStartColor
              : style.borderTopColor,
          background: surface.background,
          opacity: surface.opacity * ownOpacity(node),
        });
      }
    }

    return { text, boundaries, icons };
  });
}

test.describe('the rendered Flashcard, analysed and measured', () => {
  test.skip(!FLASHCARD_BUILT, 'the Flashcard widget is not built in this checkout');

  test('carries no detectable accessibility violation, before and after a flip', async ({
    page,
  }) => {
    await mountDeck(page);
    const initial = await analyse(page);

    expect(
      initial.passedNodes,
      'the analysis inspected too few nodes to be about this widget. An analysis of a ' +
        'conformant but empty harness page reports sixteen and no violations, and this ' +
        'widget rendering only its empty-deck notice reports twenty-five — both of which ' +
        'are indistinguishable from a clean pass unless this floor is here.',
    ).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
    expect(
      describeViolations(initial.violations),
      'accessibility violations on the front face of the first card',
    ).toBe('(none)');
    expect(
      initial.contrastNodes,
      'the contrast rule did not run. It is the check most likely to be silently skipped — ' +
        'it needs computed style and layout — and its absence is a hole rather than a pass.',
    ).toBeGreaterThanOrEqual(1);

    // ── AFTER A FLIP: the back face is the one in the accessibility tree, the front carries
    // `inert` and `aria-hidden`, and the flip control reports itself expanded — none of
    // which is true of the document analysed above. ──
    await mountDeck(page, { flip: true });
    const flipped = await analyse(page);

    expect(
      describeViolations(flipped.violations),
      'accessibility violations with the back face disclosed',
    ).toBe('(none)');
    expect(
      flipped.passedNodes,
      'the flipped document did not inspect strictly more markup than the initial one, so ' +
        'the flip rendered nothing new and this gate covered less than it reports',
    ).toBeGreaterThan(initial.passedNodes);
    expect(flipped.contrastNodes).toBeGreaterThanOrEqual(1);
  });

  test('carries no detectable accessibility violation under the reduced-motion preference', async ({
    page,
  }) => {
    // A THIRD ANALYSED STATE, BECAUSE THE PREFERENCE CHANGES WHAT IS RENDERED. Under it the
    // rotation container takes `card--static` and the face swap happens in the activation's
    // own task rather than at an animation midpoint, so the document an assistive technology
    // reads is reached by a different path. An accessibility claim made only against the
    // default render is a claim about half the widget.
    await mountDeck(page, { reducedMotion: true });
    const still = await analyse(page);

    expect(
      still.passedNodes,
      'the reduced-motion analysis inspected too few nodes to be about this widget',
    ).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
    expect(
      describeViolations(still.violations),
      'accessibility violations under the reduced-motion preference',
    ).toBe('(none)');
    expect(still.contrastNodes).toBeGreaterThanOrEqual(1);

    await mountDeck(page, { flip: true, reducedMotion: true });
    const stillFlipped = await analyse(page);

    expect(
      describeViolations(stillFlipped.violations),
      'accessibility violations on the reduced-motion flip, where the face swap and the ' +
        'expanded state land in one task',
    ).toBe('(none)');
    expect(
      stillFlipped.passedNodes,
      'the reduced-motion flip did not inspect strictly more markup than the reduced-motion ' +
        'initial render, so the collapsed flip rendered nothing new',
    ).toBeGreaterThan(still.passedNodes);
    expect(stillFlipped.contrastNodes).toBeGreaterThanOrEqual(1);
  });

  test('holds the documented contrast floors on every surface it renders on', async ({ page }) => {
    // THE FIRST CARD OF A THREE-CARD DECK PRODUCES EVERY SURFACE AND BOTH CONTROL STATES AT
    // ONCE: the showing face and the navigation row on the card surface, the other face on
    // the panel fill, the flip control's label on the accent fill, the previous control
    // dimmed at the start of the deck, and the next control undimmed beside it.
    await mountDeck(page);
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
      // COMPOSITED, ALWAYS — not only for the dimmed control. A branch that composited the
      // dimmed case and read the token everywhere else would be two measurements with one
      // name, and the next translucent thing added to this widget would take the wrong
      // branch silently. At full opacity the composite is the declared colour exactly.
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

    // ── AND THE NON-TEXT FLOOR, on the boundaries a learner uses to tell one control from
    // the next. ──
    const controls = boundaries.filter((entry) => entry.isControl);
    expect(
      controls.length,
      'no control boundary was measured. The flip control and both navigation controls carry ' +
        'one, so a short list means the sweep missed them rather than that the widget has none.',
    ).toBeGreaterThanOrEqual(3);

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
  });

  test('holds both floors on the dimmed navigation control, against the composited value', async ({
    page,
  }) => {
    // ── THE ONE CONTRAST MEASUREMENT THIS PHASE ADDS (UI-SPEC N-4). ──
    //
    // At the start of the deck the previous control takes `aria-disabled` and STAYS
    // FOCUSABLE, dimmed by an opacity rather than by a lighter token. WCAG 1.4.11 would
    // exempt an inactive component's boundary outright; this project does not take that
    // exemption, because a learner can still reach the control with a key. So the floors
    // apply to it, and they apply to the value on screen rather than to the token — which is
    // a value no stylesheet holds and only this composite produces.
    //
    // SINCE THE WIDGET POLISH (2026-12-14) THE NAVIGATION CONTROLS ARE ROUND ARROW BUTTONS
    // WITH NO PRINTED WORD: the name is `aria-label`, and what a learner sees is the arrow.
    // The arrow is a non-text graphic, so it is held to the non-text floor where the printed
    // label was held to the text floor.
    await mountDeck(page);
    const { boundaries, icons } = await readColours(page);

    const dimmedGlyph = icons.find((entry) => entry.dimmed);
    const dimmedBoundary = boundaries.find((entry) => entry.isControl && entry.dimmed);
    const litBoundary = boundaries.find((entry) => entry.isControl && !entry.dimmed);

    // ANTI-VACUITY: the dimmed state is actually on screen, and it is actually dimmed. At
    // full opacity every assertion below is the ordinary undimmed measurement wearing this
    // test's name, and it would stay green through a change that removed the dim entirely.
    expect(
      dimmedGlyph,
      'no control reported the disabled state, so nothing here is dimmed',
    ).toBeDefined();
    expect(dimmedBoundary, 'no control BOUNDARY reported the disabled state').toBeDefined();
    expect(litBoundary, 'no undimmed control boundary was found to compare against').toBeDefined();
    expect(
      dimmedGlyph.opacity,
      'the dimmed control is at full opacity, so the composite below is the declared colour ' +
        'and this case is measuring the undimmed widget under another name',
    ).toBeLessThan(1);

    const glyphColour = parseRgb(dimmedGlyph.colour);
    const glyphSurface = parseRgb(dimmedGlyph.background);
    const seenGlyph = composite(glyphColour, glyphSurface, dimmedGlyph.opacity);

    // ── AND THE COMPOSITE IS NOT THE TOKEN. This is the assertion that proves the
    // arithmetic ran: a version of this file that read the declared colour would produce the
    // same value here and pass every ratio below. ──
    expect(
      describe(seenGlyph),
      'the composited arrow is identical to its declared colour, so this case is reading the ' +
        'token after all and would pass against a dim that made the control unreadable',
    ).not.toBe(describe(glyphColour));

    const glyphRatio = contrast(seenGlyph, glyphSurface);
    expect(
      glyphRatio,
      `the dimmed control's arrow reads as ${describe(seenGlyph)} on ` +
        `${dimmedGlyph.background} = ${glyphRatio.toFixed(2)}:1, below the documented ` +
        `${NON_TEXT_CONTRAST_FLOOR}:1 floor. The declared colour is ${dimmedGlyph.colour}; ` +
        'the opacity is what a learner sees and the token is not.',
    ).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_FLOOR);

    const boundaryColour = parseRgb(dimmedBoundary.colour);
    const boundarySurface = parseRgb(dimmedBoundary.background);
    const seenBoundary = composite(boundaryColour, boundarySurface, dimmedBoundary.opacity);
    const boundaryRatio = contrast(seenBoundary, boundarySurface);

    expect(
      boundaryRatio,
      `the dimmed control's boundary reads as ${describe(seenBoundary)} on ` +
        `${dimmedBoundary.background} = ${boundaryRatio.toFixed(2)}:1, below the documented ` +
        `${NON_TEXT_CONTRAST_FLOOR}:1 floor. THE BOUNDARY IS THE MEASUREMENT THAT DECIDES ` +
        'THE OPACITY — the arrow clears its floor at dims the boundary does not survive.',
    ).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_FLOOR);

    // ── AND THE DIM IS A DIM RATHER THAN A REPAINT. Two controls sit side by side in the
    // same row with the same declared boundary; the dimmed one must read LOWER than its
    // neighbour, or the state is not being signalled visually at all and the opacity above
    // was measured on something that is not the disabled state. ──
    const litRatio = contrast(
      composite(
        parseRgb(litBoundary.colour),
        parseRgb(litBoundary.background),
        litBoundary.opacity,
      ),
      parseRgb(litBoundary.background),
    );
    expect(
      boundaryRatio,
      `the dimmed control's boundary (${boundaryRatio.toFixed(2)}:1) does not read lower ` +
        `than its undimmed neighbour's (${litRatio.toFixed(2)}:1), so the disabled state is ` +
        'carrying no visual signal of its own',
    ).toBeLessThan(litRatio);
  });
});
