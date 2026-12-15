// The rendered Short Answer field, analysed by an accessibility engine and measured for
// colour, in three real browser engines.
//
// ── WHY THIS FILE IS NOT THE FOURTH COPY OF THE SAME SPEC ──
//
// This is the first widget in the project with a FREE-TEXT INPUT, so its accessibility surface
// is new in kind rather than in degree. The MCQ, the Flashcard and the Rating between them
// render buttons, native radios and a fieldset; not one of them renders a labelled text field,
// an error path a learner can provoke, or a submit control. Each of those three brings a
// question the earlier specs never had to answer, and each has its own case below:
//
//   - A TEXT FIELD HAS A NAME PROBLEM THE OTHERS DO NOT. A radio's label is its label. A text
//     field can take its name from a `label`, from `aria-label`, or — the mistake this checks
//     for — from placeholder text, which disappears the moment a learner types and was never a
//     name in the first place.
//   - AN ERROR PATH IS A SURFACE ONLY A LEARNER'S MISTAKE REACHES. Nothing else here has one.
//   - A SUBMIT CONTROL IS A SECOND TAB STOP, and on one of the three engines it is not in the
//     tab order at all. See the keyboard case.
//
// ── THE WIDGET IS SERVED AND NEVER IMPORTED (CONF-02) ──
//
// `.dependency-cruiser.cjs` forbids this package an import edge to the implementation tier, and
// that prohibition is the reason the suite is worth anything: a suite that imported what it
// graded could not fail an implementation that was wrong. So this file starts the package's OWN
// listener, points it at the widget's built distribution on disk, and drives a browser at it.
// Reading bytes and handing them to a browser is not an import edge, and the three sibling
// specs name the other widgets' distributions the same way for the same reason.
//
// THE BUILT MODULE RATHER THAN THE SOURCE, DELIBERATELY. The artifact a learner receives is the
// one that externalises `lit`, `@webnubs/widget-base` and `@webnubs/markdown`, and the harness
// page's import map is what supplies them.
//
// ── WHAT A GREEN RUN ESTABLISHES, AND WHAT IT DOES NOT ──
//
// `tests/studio-a11y.spec.js` states the general limit and it holds unchanged: automated
// analysis covers a well-documented minority of WCAG, and this is a FLOOR rather than a
// certificate. Nothing here should be cited as "the Short Answer passes WCAG 2.1 AA".
//
// This project has recorded a screen-reader item as blocked pending access in three consecutive
// phases, so the DOM-and-engine layer is the only accessibility evidence it can currently
// produce. That is a reason to make this file carry its full weight, and it is also a reason to
// say plainly what it cannot reach — see the refusal-association note below, which is the one
// gap this widget has that the other three do not.
//
// ── WHAT IS ASSERTED BEYOND THE ENGINE, AND WHY EACH ONE IS HERE ──
//
//   1. THE DOCUMENTED CONTRAST FLOORS, WHICH ARE HIGHER THAN THE ENGINE'S. The engine's
//      `color-contrast` rule enforces 4.5:1 (AA 1.4.3). This project ships a high-contrast
//      DEFAULT and documents 7:1 for all text and 3:1 for control boundaries. A passing
//      `color-contrast` therefore says nothing about the floor this widget is actually held to,
//      and the sweep below is the only thing that does.
//
//   2. NO LIVE REGION IN THE RENDERED TREE. `A11Y-005` puts the single live region in the HOST,
//      and this is the third layer of that prohibition: a source scan
//      (`widgets/short-answer/test/no-live-region.test.js`) is defeated by a region composed
//      from a variable or set through `setAttribute`, and a vitest DOM query
//      (`widgets/short-answer/test/browser/notices.test.js`) sees the widget through that
//      runner's own document. THIS one sees it through the real deployment shape — the built
//      module, served over HTTP, loaded through an import map. None of the three replaces the
//      others, and this widget is the one where the prohibition is hardest to keep: it has TWO
//      surfaces that invite a `role="status"`, the refusal and the confirmation, and both work
//      perfectly on the page somebody tests them on.
//
//   3. THE LEARNER'S OWN TEXT ARRIVES AS TEXT. This is the only widget that renders a string it
//      did not choose, and this is the third layer of that prohibition too — after the lint rule
//      and the source scan — measured on the built module rather than on a transformed one.
//
//   4. THE FIELD IS OPERABLE, AND SO IS SUBMISSION, BY KEYBOARD ALONE. The widget ships no
//      keyboard module: a native text input inside a native `form` supplies caret movement,
//      selection, input-method composition and IMPLICIT SUBMISSION, and the claim that a learner
//      can therefore answer without a pointer is a claim about the PLATFORM. On this widget that
//      claim is load-bearing rather than decorative, because on one engine the submit button is
//      not reachable by Tab at all and implicit submission is the ONLY keyboard route to
//      recording an answer. See the keyboard case.
//
// ── WHAT THIS FILE CANNOT MEASURE, NAMED SO THE GAP IS NOT MISTAKEN FOR COVERAGE ──
//
// THE REFUSAL IS NOT PROGRAMMATICALLY ASSOCIATED WITH THE FIELD, AND THIS FILE RECORDS THAT
// RATHER THAN ASSERTING IT EITHER WAY. Measured on all three engines: `input.field` carries
// `aria-describedby="question"` and nothing else, and `p.hint` carries no `id`, so the sentence
// refusing an empty submission is related to the control by POSITION alone. What reaches a
// screen-reader user at the moment of the refusal is the host announcement (`A11Y-005`,
// `A11Y-007`) — one call, one string, through the region the host owns — and that is a real
// mechanism rather than a fig leaf. What it does not give is RE-DISCOVERABILITY: a learner who
// moves focus back to the field afterwards hears the name and the question and nothing about
// why their submission did nothing.
//
// This file does NOT assert the association's absence, because an assertion that the gap exists
// is an assertion that fails the day somebody closes it, and that is the wrong direction for a
// test to point. It does not assert its presence either, because it is not there. It is written
// down here and in `widgets/short-answer/README.md`'s known-gaps section, as a finding owed a
// decision. The specification is silent on it: `A11Y-001` and `A11Y-003` constrain where an
// IDREF may point and `A11Y-002` covers host-supplied text, but nothing in `07-accessibility.md`
// requires a widget to associate its own error message with its own control. That silence is the
// finding.
//
// ── WHY REAL BROWSERS, AND WHY THREE ──
//
// Computed style and layout are what a contrast measurement reads, and an approximated DOM has
// neither — `color-contrast` does not work under one at all. And the project's browser support
// claim is Chromium, Firefox and WebKit; a check that ran in one would quietly narrow the claim
// to that one, with nothing in the output saying so. On this widget the third engine earned its
// place immediately, and on a different control from the one it earned it on for the Rating.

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
 * NAMED, NOT IMPORTED. This constant holds a PATH, which is the whole distinction the boundary
 * rule draws — `tests/rating-a11y.spec.js` and `tests/viewer-csp.spec.js` name a source tree the
 * same way and neither file acquires an edge by doing so.
 */
const SHORT_ANSWER_MODULE = resolve(
  HERE,
  '../../../widgets/short-answer/dist/webnubs-widget-short-answer.js',
);

/** Whether the widget has been built in this checkout. */
const SHORT_ANSWER_BUILT = existsSync(SHORT_ANSWER_MODULE);

/**
 * The variable that turns a missing build from a skip into a failure.
 *
 * A SKIP IS A HOLE, SO IT IS CLOSED FROM THE OTHER SIDE — `playwright.config.js`'s reasoning for
 * the studio application, applied to the widget. A third party running
 * `npx @webnubs/conformance ./their-widget.js` has this package's published files and no
 * `widgets/` directory above them, so this spec skips for them: it grades our reference widget
 * and not theirs. The repository's own `pnpm conformance` sets the variable, and under it a
 * forgotten build fails rather than removing the gate.
 *
 * THE FLAG WAS SET BEFORE THIS FILE EXISTED. An earlier commit put
 * `WEBNUBS_REQUIRE_SHORT_ANSWER_WIDGET=1` on the root `conformance` script ahead of the spec
 * that reads it, so between that commit and this one the flag was live and inert. This file is the
 * other half of that pair, and the pair is one mechanism written in two places.
 *
 * THE THROW IS AT MODULE LEVEL RATHER THAN INSIDE A HOOK, and that placement is the point: a
 * `beforeAll` that throws reports failed TESTS, which a reader can mistake for a widget defect,
 * while this reports a failed FILE with the build command in the message. There is a standing
 * defect in this repository that this must not reproduce — `test:studio` silently skips every
 * spec and exits 0 when its application build is missing, which is a green run for a check that
 * did not happen.
 */
const REQUIRE_SHORT_ANSWER_ENV = 'WEBNUBS_REQUIRE_SHORT_ANSWER_WIDGET';

if (process.env[REQUIRE_SHORT_ANSWER_ENV] === '1' && !SHORT_ANSWER_BUILT) {
  throw new Error(
    `${REQUIRE_SHORT_ANSWER_ENV}=1 was set and there is no built widget module at ` +
      `${SHORT_ANSWER_MODULE}. Run \`pnpm --filter @webnubs/widget-short-answer build\` first; ` +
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
 * MEASURED FROM THIS WIDGET RATHER THAN COPIED FROM ANY OF THE OTHER THREE, and the difference
 * is the whole reason this constant is none of `30`, `45` or `55`. Those are the MCQ's, the
 * Flashcard's and the Rating's, calibrated against a row per answer option, a deck of two
 * stacked faces, and a fieldset of five radios. This widget renders a Markdown prompt, a label,
 * one input, one button, and — only after a submission — a confirmation region. A floor
 * calibrated against any of the others says nothing about this one in either direction.
 *
 * Measured 2026-08-31 against the built module on the served harness page, through the same
 * `analyse` helper the assertions use. All three engines agreed exactly on every document:
 *
 *   | Document                                   | chromium | firefox | webkit |
 *   |--------------------------------------------|---------:|--------:|-------:|
 *   | a conformant EMPTY harness page             |       16 |      16 |     16 |
 *   | this widget's unpublishable-content notice  |       25 |      25 |     25 |
 *   | the unanswered question                     |   **51** |  **51** | **51** |
 *   | after an empty submission is refused        |   **53** |  **53** | **53** |
 *   | after an answer is recorded                 |   **56** |  **56** | **56** |
 *
 * THIRTY-EIGHT IS EXACTLY MIDWAY BETWEEN THE TWO BOUNDS, AND THE SYMMETRY IS THE ARGUMENT. The
 * usable window is (25, 51], twenty-six wide — barely more than half the Rating's forty-six — so
 * there is no room to favour one end the way that spec did (it took sixteen below its lowest
 * healthy document and still cleared its degenerate by thirty). With a window this narrow the two
 * failure modes cost the same: a floor near 51 turns an engine's rule-set moving into a red
 * widget, and a floor near 25 stops discriminating against the notice. Thirteen either way is
 * what refusing to prefer one of them looks like.
 *
 * BOTH BOUNDS ARE STATED AND THE LOWER ONE IS ASSERTED: a dedicated case runs the notice
 * document through the same helper and requires it to fall under 38, so the floor cannot go
 * decorative unnoticed.
 *
 * NODES AND NOT RULES, on `studio-a11y.spec.js`'s reasoning: the passed-RULE count is the same
 * against a page carrying one of everything and nothing else, and the passed-NODE count is how
 * much document the analysis actually looked at.
 */
const PASSED_NODE_FLOOR = 38;

/**
 * The floor on how many DISTINCT effective backgrounds the sweep must have seen.
 *
 * WITHOUT IT, "EVERY SURFACE" IS SATISFIED BY ONE. Measured three on chromium, firefox and
 * webkit against the unanswered question:
 *
 *   - the widget's own canvas `rgb(255, 255, 255)` — `--wn-surface`, behind the prompt, the
 *     label and the field;
 *   - the panel fill `rgb(241, 243, 245)` — `--wn-surface-panel`, behind the fenced code block
 *     inside the author's prompt;
 *   - the accent `rgb(21, 74, 158)` — `--wn-accent`, behind the submit control's own label,
 *     which is the ONLY light-on-dark text pairing anywhere in the widget line.
 *
 * THE COINCIDENCE WITH THE FLASHCARD'S THREE IS A COINCIDENCE, AND IT IS SAID OUT LOUD BECAUSE
 * A SHARED NUMBER IS EXACTLY WHAT A COPIED ONE LOOKS LIKE. That spec's three are a card face, a
 * flipped face and a control row; these three are a canvas, a code block and a filled button.
 * Nothing about either set implies the other, they were measured six lines apart from the
 * documents above, and the four widgets now read 2, 3, 3 and 4 — which is not the "four widgets
 * with the same floor" that Pitfall 6 names as the warning sign.
 *
 * WHY THIS WIDGET REACHES THREE WHERE THE RATING REACHED ONE. That spec measured exactly one
 * background on its first attempt and had to give its fixture a fenced code block to reach a
 * second, because a rating scale has no correctness state, no selection tint and no filled
 * control. This one has a FILLED SUBMIT BUTTON in every rendered question, so the third surface
 * arrives whatever the fixture says — and the fixture carries a fenced code block anyway, for
 * the Rating's reason, because `.wn-md__pre` is the only place `--wn-surface-panel` reaches on an
 * unanswered document.
 *
 * The degenerate document this floor must clear, measured rather than assumed: the
 * unpublishable-content notice renders exactly ONE background, `rgb(252, 236, 234)`, on all
 * three engines, and both of its paragraphs sit on it. One is under three, which is what makes
 * this a floor rather than a number, and the case below asserts it.
 */
const DISTINCT_SURFACE_FLOOR = 3;

/**
 * A short-answer question whose prompt exercises the block Markdown tier.
 *
 * THE PROMPT IS A DOCUMENT RATHER THAN A LABEL, which is the tier the form schema chose for it
 * and the reason the field takes a short name of its own instead. A paragraph with emphasis, a
 * second paragraph, and a fenced code block: the emphasis puts a second element inside the
 * prompt region, and the code block is where `--wn-surface-panel` reaches — see
 * `DISTINCT_SURFACE_FLOOR`. Neither is decoration; each is a thing the sweep would otherwise not
 * reach.
 *
 * Both fields are required by the published form schema. A fixture missing either validates
 * against a schema nobody ships — which is what `UNPUBLISHABLE` below is for.
 */
const QUESTION = {
  itemId: 'photosynthesis-summary',
  prompt:
    'In **one sentence**, say what photosynthesis produces.\n\n' +
    'The reaction is summarised as:\n\n' +
    '```\n6CO2 + 6H2O -> C6H12O6 + 6O2\n```\n',
};

/**
 * A configuration with no prompt, which renders the notice rather than a question.
 *
 * THE DEGENERATE DOCUMENT BOTH FLOORS EXIST TO EXCEED, used here as a document under test rather
 * than only as a number in a docstring. The form schema requires `prompt`, so this is an
 * authoring error caught at install time; the renderer keeps the branch anyway because content
 * reaches a renderer by routes that never passed an install gate, and this file is one of them.
 *
 * THE NOTICE REPLACES THE QUESTION ENTIRELY AND RENDERS NOTHING OPERABLE, which on this widget
 * is sharper than on any of the other three: a field beside a notice is a field a learner will
 * type into, and what they typed would be recorded against a question nobody published.
 */
const UNPUBLISHABLE = { itemId: 'photosynthesis-summary' };

/**
 * The answer the recorded-document cases submit.
 *
 * IT CARRIES MARKUP CHARACTERS ON PURPOSE, AND THE ASSERTION IS RUN ON THE ANALYSED DOCUMENT
 * RATHER THAN BESIDE IT. This is the only widget in the project that renders a string it did not
 * choose, and `widgets/short-answer/src/index.js`'s header states the prohibition it is under:
 * the learner's text goes through a Lit TEXT BINDING and through nothing else. Two layers
 * already enforce it — `eslint-plugin-lit`'s ban on the markup directives, and a
 * comment-stripped source scan naming five sinks — and both read the SOURCE. This one reads the
 * built module served over HTTP, which is the artifact a learner receives.
 *
 * THE STRING IS ALSO CHOSEN SO THAT A FAILURE WOULD BE CAUGHT TWICE. If these characters were
 * ever parsed into elements, the `img` would enter the tree with no alternative text and the
 * engine's own `image-alt` rule would fire in the same case that checks the child count — so the
 * accessibility analysis becomes a second, independent detector of a security regression.
 */
const ANSWER_WITH_MARKUP = '<img src=x onerror=alert(1)> & <b>bold</b>';

// ── COLOUR ARITHMETIC, IN NODE RATHER THAN IN THE PAGE ──
//
// The page returns the strings the engine computed and nothing else. Every conversion below runs
// here, where a failure names a value rather than disappearing into a serialised result — and
// where the three engines cannot disagree about the arithmetic, only about the styles, which is
// the thing actually under test.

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
 * COMPOSITED EVEN THOUGH THIS WIDGET DECLARES NO OPACITY ANYWHERE, and that is deliberate rather
 * than copied. The Flashcard needs this because UI-SPEC N-4 dims its boundary controls with an
 * `opacity`; this widget never disables its submit control — UI-SPEC E4, and
 * `widgets/short-answer/src/index.js` argues it — so there is no dim, and at present every call
 * below runs at full coverage and returns the declared colour exactly. A branch that read the
 * token whenever nothing was translucent would be a second measurement wearing this one's name,
 * and the first translucent thing added to this widget would take the wrong branch silently.
 *
 * Alpha in the colour itself and opacity from the element tree are the same operation applied
 * twice, so they are multiplied into one coverage before compositing.
 *
 * @param {{r: number, g: number, b: number, a?: number}} foreground
 * @param {{r: number, g: number, b: number}} background
 * @param {number} opacity The accumulated element opacity between the foreground and the element
 *   that supplied the background.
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
  if (!SHORT_ANSWER_BUILT) return;
  // PORT ZERO. Three engines run as three projects and this file may run in more than one
  // worker at a time; a fixed port would make the second one fail to bind, or worse, reach the
  // first one's listener.
  harness = await startServer({ port: 0, widget: SHORT_ANSWER_MODULE });
});

test.afterAll(async () => {
  await harness?.close();
  harness = null;
});

/**
 * Load the harness page and mount the widget.
 *
 * THE ELEMENT IS APPENDED TO THE MOUNT POINT AND NOTHING ELSE IS BUILT. The served
 * `src/harness.html` carries the landmark and the level-one heading itself (D-06, UI-SPEC H-1),
 * so constructing a second pair here would nest a landmark inside a landmark and give the
 * document two level-one headings — findings on a widget nobody edited.
 * `tests/harness-negative-control.spec.js` is what proves the page contributes nothing of its
 * own.
 *
 * SUBMISSION IS DRIVEN THROUGH THE CONTROLS RATHER THAN THROUGH A PROPERTY. The field is
 * UNCONTROLLED by design — `onSubmit` reads the live control, and the widget mirrors nothing —
 * so there is no property to assign. A value is written into the input and an `input` event is
 * dispatched, which is the event the widget's own draft and attempt paths hang off, and then the
 * submit control is activated. Setting `.value` without the event would produce a document no
 * learner can reach.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{config?: object, answer?: string | null, submitEmpty?: boolean}} [options]
 */
async function mountField(page, { config = QUESTION, answer = null, submitEmpty = false } = {}) {
  await page.goto(`${harness.url}/harness.html`);

  await page.evaluate(
    async ({ authored, value, empty }) => {
      const mount = window.__webnubs.mount;

      const namespace = await import(globalThis.__webnubs.widgetUrl);
      if (customElements.get(namespace.suggestedTagName) === undefined) {
        customElements.define(namespace.suggestedTagName, namespace.WidgetClass);
      }

      const element = document.createElement(namespace.suggestedTagName);
      element.id = 'field';
      element.config = authored;
      element.contentInstanceId = 'a11y-document';
      element.widgetId = 'a11y-field';
      mount.append(element);

      await element.updateComplete;

      if (empty) {
        element.renderRoot.querySelector('button.submit').click();
        await element.updateComplete;
        return;
      }

      if (typeof value !== 'string') return;

      const input = element.renderRoot.querySelector('input.field');
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      element.renderRoot.querySelector('button.submit').click();
      await element.updateComplete;
    },
    { authored: config, value: answer, empty: submitEmpty },
  );

  // ── ANTI-VACUITY, AND IT IS THE FIRST THING RATHER THAN THE LAST. Every assertion in every
  // case below is satisfied by a page on which nothing rendered: no violations, no node count
  // worth a floor, no colour to measure, no control to operate. This runs inside the mount
  // helper so that no case can reach an accessibility assertion without having passed it. The
  // unpublishable fixture renders a notice instead of a question, so the structural half is
  // checked only for the documents that claim to be questions. ──
  await expect(page.locator('#field')).toBeAttached();
  const rendered = await page.evaluate(() => {
    const root = window.__webnubs.mount.querySelector('#field').renderRoot;
    return {
      form: root.querySelector('form.entry') !== null,
      prompt: root.querySelector('.prompt') !== null,
      input: root.querySelector('input.field') !== null,
      submit: root.querySelector('button.submit') !== null,
      notice: root.querySelector('.notice') !== null,
      hint: root.querySelector('.hint') !== null,
      recorded: root.querySelector('.recorded-answer')?.textContent ?? null,
    };
  });

  if (config === QUESTION) {
    expect(rendered.prompt, 'the widget mounted but rendered no prompt region').toBe(true);
    expect(rendered.form, 'the widget mounted but rendered no form').toBe(true);
    expect(rendered.input, 'the widget mounted but rendered no text field').toBe(true);
    expect(
      rendered.submit,
      'the widget mounted but rendered no submit control. It is never disabled and never ' +
        'hidden — UI-SPEC E4 — so its absence is a defect rather than a state.',
    ).toBe(true);

    // THE DOCUMENT IS THE ONE THIS CASE ASKED FOR. Without these the answered case is the
    // unanswered case under another name, and it would stay green through a change that dropped
    // the confirmation or the refusal entirely.
    if (typeof answer === 'string') {
      expect(rendered.recorded, 'the submission did not reach the confirmation region').toBe(
        answer,
      );
    } else {
      expect(rendered.recorded, 'something was recorded before the learner submitted').toBeNull();
    }
    expect(
      rendered.hint,
      submitEmpty
        ? 'the empty submission was accepted rather than refused'
        : 'the refusal is showing on a document that never made an empty submission',
    ).toBe(submitEmpty);
  } else {
    expect(rendered.notice, 'the unpublishable fixture rendered no notice').toBe(true);
    expect(
      rendered.form,
      'the unpublishable fixture rendered a form, which it must not: a field beside a notice ' +
        'is a field a learner will type into, and what they type would be recorded against a ' +
        'question nobody published',
    ).toBe(false);
  }
}

/**
 * Every violation as a rule identifier and the selectors it fired on.
 *
 * Reported instead of counted, because "expected 3 to be 0" sends the reader to run the analysis
 * again by hand to find out what broke.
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
 * THE AGGREGATE SHAPE, AS THE OTHER THREE WIDGETS' SPECS USE. The shippable tier in
 * `src/assertions/accessibility.js` takes the RAW shape instead, and the two carry the same
 * words with different structures — under the aggregate shape a rule that did not run has no
 * entry and `contrastNodes` is `null`; under the raw shape every registered rule has an entry
 * and the same situation reads `0`. Neither file is to be half-converted into the other; mixing
 * them produces helpers that report nothing while looking correct.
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
 * often the one behind it, and the widget's own canvas is on `.root`, which for the prompt's
 * descendants is several elements up. Stopping at the shadow root would measure text against
 * nothing.
 *
 * THE WALK ALSO ACCUMULATES OPACITY, AND IT STOPS WHERE THE BACKGROUND WAS FOUND. An opacity on
 * an ancestor of both the text and its surface dims the two together and changes no contrast
 * ratio; an opacity between them is the only kind a learner can see. This widget declares
 * none — see `composite` — and the walk is written to find one anyway, because the alternative
 * is a sweep that silently stops being correct the day one is added.
 *
 * WHAT COUNTS AS A CONTROL BOUNDARY HERE IS `input.field, button.submit`, AND THAT IS A
 * DEPARTURE FROM BOTH SIBLINGS WITH A REASON. The Flashcard takes `button` because all three of
 * its controls are buttons; the Rating takes `label.point` because its native radio reports no
 * border of its own and the label's box is the boundary a learner uses. This widget's two
 * controls are a text input and a button, and BOTH paint their own stroke: the field carries
 * `--wn-border` and the submit control carries `--wn-accent` as both fill and stroke. Taking
 * either sibling's selector here would collect one control or zero, and the non-text floor would
 * assert less than it looks like it does.
 *
 * THE REFUSAL'S RAIL IS COLLECTED AS A NON-CONTROL BOUNDARY RATHER THAN LEFT OUT. `p.hint`
 * carries `border-inline-start` in `--wn-danger`, and `widgets/short-answer/src/styles.css` makes
 * a specific claim about it: the RAIL carries WCAG 1.4.11 and the tint does not, so a change
 * that drops the rail because the tint "already shows the region" removes the only element
 * meeting the floor. That claim is measured in the refusal case rather than trusted.
 *
 * @param {import('@playwright/test').Page} page
 */
function readColours(page) {
  return page.evaluate(() => {
    const element = window.__webnubs.mount.querySelector('#field');
    const root = element.renderRoot;

    // ALPHA IS PARSED WITH A REGULAR EXPRESSION RATHER THAN BY SPLITTING ON A COMMA, and the
    // difference is the whole of whether this function works. A browser reports a transparent
    // background as `rgba(0, 0, 0, 0)`; splitting that on commas leaves ` 0)`, whose `Number` is
    // `NaN`, and `NaN !== 0` is true — so the naive form treats every transparent element as
    // opaque and reports `rgba(0, 0, 0, 0)` as the surface behind the text. The prompt's
    // paragraphs, the label and the form in this widget declare no fill, so the naive form would
    // report most of the question on a non-colour and collapse three surfaces to one.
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
          // This element painted no surface, so its own opacity dims what is inside it against
          // whatever surface is found further up.
          opacity *= ownOpacity(current);
        }
        // The host is where the walk leaves a shadow tree.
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
          label: `${node.localName}.${node.classList[0] ?? ''}`,
          colour: style.color,
          background: surface.background,
          opacity: surface.opacity,
          sample: node.textContent.trim().slice(0, 40),
        });
      }

      // Every bordered element, WITH whether it is a control. The split is made here and judged
      // in Node, because the contract draws it explicitly: a control boundary carries 1.4.11's
      // floor and a decorative divider is exempt. Collecting only the controls would make the
      // exemption invisible and therefore un-auditable.
      const widths = [
        style.borderTopWidth,
        style.borderInlineStartWidth,
        style.borderBottomWidth,
      ].map(Number.parseFloat);
      if (widths.some((width) => width > 0)) {
        // The surface a BORDER sits on is the parent's, not the element's own — and the
        // element's own opacity is then additional to whatever the parent accumulated, because
        // the border is painted at it and the parent's surface is not.
        const surface = surfaceOf(node.parentElement ?? node);
        boundaries.push({
          label: `${node.localName}.${node.classList[0] ?? ''}`,
          isControl: node.matches('input.field, button.submit'),
          colour:
            style.borderTopWidth !== '0px' ? style.borderTopColor : style.borderInlineStartColor,
          fill: style.backgroundColor,
          background: surface.background,
          opacity: surface.opacity * ownOpacity(node),
        });
      }
    }

    return { text, boundaries };
  });
}

test.describe('the rendered Short Answer field, analysed and measured', () => {
  test.skip(!SHORT_ANSWER_BUILT, 'the Short Answer widget is not built in this checkout');

  test('carries no detectable accessibility violation, unanswered and with an answer recorded', async ({
    page,
  }) => {
    await mountField(page);
    const unanswered = await analyse(page);

    expect(
      unanswered.passedNodes,
      'the analysis inspected too few nodes to be about this widget. An analysis of a ' +
        'conformant but empty harness page reports sixteen and no violations, and this widget ' +
        'rendering only its unpublishable-content notice reports twenty-five — both of which ' +
        'are indistinguishable from a clean pass unless this floor is here.',
    ).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
    expect(
      describeViolations(unanswered.violations),
      'accessibility violations on the unanswered question',
    ).toBe('(none)');
    expect(
      unanswered.contrastNodes,
      'the contrast rule did not run. It is the check most likely to be silently skipped — it ' +
        'needs computed style and layout — and its absence is a hole rather than a pass.',
    ).toBeGreaterThanOrEqual(1);
    expect(
      unanswered.inaccessible.join(', ') || '(none)',
      'the engine reported a rule it could not decide. The Flashcard reports `color-contrast` ' +
        'as incomplete on its unflipped card because it stacks two faces; this widget stacks ' +
        'nothing, so an undecidable rule here is a change rather than a known condition.',
    ).toBe('(none)');

    // ── RECORDED: the confirmation region exists and holds the learner's string. That is NEW
    // markup, unlike the Rating — where answering changes an attribute and a font weight and
    // renders no element, so that spec asserts the two node counts EQUAL. Here the relation is
    // the Flashcard's: strictly greater. Measured 51 unanswered and 56 recorded, identically on
    // all three engines. ──
    await mountField(page, { answer: ANSWER_WITH_MARKUP });
    const recorded = await analyse(page);

    expect(
      describeViolations(recorded.violations),
      'accessibility violations with an answer recorded',
    ).toBe('(none)');
    expect(recorded.passedNodes).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
    expect(recorded.contrastNodes).toBeGreaterThanOrEqual(1);
    expect(recorded.inaccessible.join(', ') || '(none)').toBe('(none)');
    expect(
      recorded.passedNodes,
      'the recorded document did not inspect strictly more markup than the unanswered one. ' +
        'Submitting renders a confirmation region that was not in the tree, so a count that ' +
        'did not grow means the confirmation is missing and the mount helper found the string ' +
        'somewhere else.',
    ).toBeGreaterThan(unanswered.passedNodes);

    // ── THE LEARNER'S OWN TEXT IS TEXT, MEASURED THROUGH THE DEPLOYMENT SHAPE. The submitted
    // string carries an `img` tag, an `onerror` attribute, an ampersand and a `b` tag. Lit
    // inserts a child text node; it does not parse. If any of that had been parsed, the
    // confirmation would hold child ELEMENTS and the engine's `image-alt` rule would have fired
    // above — which is why the violation assertion and this one are in the same case. ──
    const rendering = await page.evaluate(() => {
      const root = window.__webnubs.mount.querySelector('#field').renderRoot;
      const cell = root.querySelector('.recorded-answer');
      return {
        text: cell?.textContent ?? null,
        childElements: cell?.childElementCount ?? null,
        smuggled: root.querySelectorAll('img, b, script, iframe, object, embed').length,
      };
    });
    expect(
      rendering.text,
      'the confirmation region does not hold the learner’s string exactly as typed',
    ).toBe(ANSWER_WITH_MARKUP);
    expect(
      rendering.childElements,
      'the learner’s answer produced child ELEMENTS inside the confirmation region, which ' +
        'means something on that path parsed it. It must reach the page through a Lit text ' +
        'binding and through nothing else.',
    ).toBe(0);
    expect(
      rendering.smuggled,
      'an element was constructed from the learner’s own string somewhere in this widget’s ' +
        'root. No markup string is formed by this module from any source.',
    ).toBe(0);
  });

  test('the floor is a floor: the unpublishable-content notice falls under it', async ({
    page,
  }) => {
    // ── THE LOWER BOUND OF BOTH FLOORS, ASSERTED RATHER THAN DESCRIBED. A floor stated in a
    // docstring is a floor nobody re-checks. This case runs the degenerate document through the
    // same helpers and requires it to FAIL both. If the notice ever grows past 38 inspected
    // nodes or past three surfaces, the floors stop discriminating and this case says so on the
    // day it happens rather than at the next audit. ──
    await mountField(page, { config: UNPUBLISHABLE });
    const degenerate = await analyse(page);

    expect(
      describeViolations(degenerate.violations),
      'accessibility violations on the unpublishable-content notice, which a learner can reach',
    ).toBe('(none)');
    expect(
      degenerate.passedNodes,
      `the notice inspected ${degenerate.passedNodes} nodes, which is at or above ` +
        `PASSED_NODE_FLOOR (${PASSED_NODE_FLOOR}). The floor's job is to fail when the widget ` +
        'rendered nothing much and the engine reported a clean sweep of it, so a degenerate ' +
        'document that satisfies the floor makes the floor decorative.',
    ).toBeLessThan(PASSED_NODE_FLOOR);

    const { text } = await readColours(page);
    const surfaces = new Set(text.map((entry) => entry.background));
    expect(
      surfaces.size,
      `the notice rendered ${surfaces.size} distinct backgrounds, which is at or above ` +
        `DISTINCT_SURFACE_FLOOR (${DISTINCT_SURFACE_FLOOR}). Both of its paragraphs sit on the ` +
        'danger tint and nothing else of this widget is rendered, so a count that reaches the ' +
        'floor means the floor has stopped telling a question from a refusal to show one.',
    ).toBeLessThan(DISTINCT_SURFACE_FLOOR);
  });

  test('holds the documented contrast floors on every surface it renders on', async ({ page }) => {
    await mountField(page);
    const { text, boundaries } = await readColours(page);

    expect(text.length, 'no text was found inside the widget').toBeGreaterThan(0);

    const surfaces = new Set(text.map((entry) => entry.background));
    expect(
      surfaces.size,
      `the sweep saw ${surfaces.size} distinct backgrounds. "Every surface" is satisfied by one ` +
        'background however many elements were walked, so this floor is what makes the ' +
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
          `${entry.label} ("${entry.sample}") ${entry.colour} at opacity ${entry.opacity} ` +
            `reads as ${describe(seen)} on ${entry.background} = ${ratio.toFixed(2)}:1`,
        );
      }
    }

    expect(
      failures.join('\n') || '(none)',
      `text below the documented ${TEXT_CONTRAST_FLOOR}:1 floor. This project ships a ` +
        'high-contrast DEFAULT rather than a high-contrast mode, and the engine’s own contrast ' +
        'rule enforces 4.5:1 — so a passing engine says nothing about this floor.',
    ).toBe('(none)');

    // ── THE ONE LIGHT-ON-DARK PAIRING IN THE WIDGET LINE, ASSERTED AS PRESENT RATHER THAN LEFT
    // TO THE SWEEP. Every other string in every other widget is dark text on a light fill; the
    // submit control's label is `--wn-on-accent` on `--wn-accent`. The sweep above measures it
    // like any other pair, and this makes sure it was IN the sweep — a submit control that
    // stopped carrying its own fill would silently remove the only instance of the case. ──
    const onAccent = text.filter((entry) => entry.background === 'rgb(21, 74, 158)');
    expect(
      onAccent.map((entry) => entry.label).join(', ') || '(none)',
      'no text was measured on the accent fill. The submit control is the only light-on-dark ' +
        'pairing anywhere in this widget line, so its absence from the sweep means the sweep ' +
        'no longer covers the case rather than that the case is fine.',
    ).toBe('button.submit');

    // ── AND THE NON-TEXT FLOOR, on the two boundaries a learner uses to find the controls. ──
    const controls = boundaries.filter((entry) => entry.isControl);
    expect(
      controls
        .map((entry) => entry.label)
        .sort()
        .join(', '),
      'the sweep did not find both control boundaries. The field carries `--wn-border` and the ' +
        'submit control carries `--wn-accent` as both fill and stroke; a short list means the ' +
        'sweep missed one rather than that the widget has one.',
    ).toBe('button.submit, input.field');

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

  test('refuses an empty submission in text on a bounded region, not by colour alone', async ({
    page,
  }) => {
    // ── THE ONE SURFACE ONLY A LEARNER'S MISTAKE REACHES, AND THE ONLY ERROR PATH IN THE WIDGET
    // LINE. The control is never disabled — UI-SPEC E4, because a disabled control cannot take
    // focus and announces nothing about why it is unavailable — so an empty submission is
    // something a learner can and will do, and what happens next is a sentence rather than a
    // silence. ──
    await mountField(page, { submitEmpty: true });
    const refused = await analyse(page);

    expect(
      describeViolations(refused.violations),
      'accessibility violations on the refusal document',
    ).toBe('(none)');
    expect(refused.passedNodes).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
    expect(refused.inaccessible.join(', ') || '(none)').toBe('(none)');

    // ── IT IS A SENTENCE, WHICH IS WHAT MAKES IT NOT COLOUR ALONE. WCAG 1.4.1 is satisfied by
    // the text and not by the tint; the tint and the rail are what make the text findable, and
    // the measurements below are about them. A refusal that were only a red box would pass every
    // contrast assertion in this file and tell a learner nothing. ──
    const refusal = await page.evaluate(() => {
      const root = window.__webnubs.mount.querySelector('#field').renderRoot;
      const hint = root.querySelector('.hint');
      return {
        text: hint?.textContent.trim() ?? null,
        unresolved: hint?.classList.contains('unresolved') ?? null,
        submitDisabled: root.querySelector('button.submit')?.disabled ?? null,
        fieldPresent: root.querySelector('input.field') !== null,
      };
    });
    expect(
      refusal.text,
      'the refusal rendered no text of its own. A learner who submits an empty field and sees ' +
        'only a coloured box has been told nothing they can act on.',
    ).toBeTruthy();
    expect(
      refusal.unresolved,
      'the refusal is rendering its catalog KEY rather than a sentence, which means the ' +
        'runtime catalog no longer carries the string',
    ).toBe(false);
    expect(
      refusal.submitDisabled,
      'the submit control was disabled by the refusal. UI-SPEC E4: a disabled control cannot ' +
        'take focus and announces nothing about why it is unavailable, which is the standard ' +
        'way a learner using a screen reader gets stuck.',
    ).toBe(false);
    expect(refusal.fieldPresent, 'the refusal removed the field the learner must type into').toBe(
      true,
    );

    // ── THE RAIL CARRIES 1.4.11 AND THE TINT DOES NOT, WHICH IS A CLAIM
    // `widgets/short-answer/src/styles.css` MAKES IN PROSE AND THIS MEASURES. Both numbers are
    // asserted, in opposite directions, because the failure this guards against is a tidying
    // pass that drops the rail on the ground that the tint "already shows the region". Measured
    // 8.87:1 for the rail and 1.15:1 for the tint, on all three engines. ──
    const { boundaries, text } = await readColours(page);
    const rail = boundaries.find((entry) => entry.label.trim() === 'p.hint');
    expect(
      rail === undefined ? '(no rail found)' : 'found',
      'the refusal region carries no boundary at all. The inline-start rail is the only ' +
        'element of the invalid chrome that meets the non-text contrast floor.',
    ).toBe('found');

    const railRatio = contrast(parseRgb(rail.colour), parseRgb(rail.background));
    expect(
      Number(railRatio.toFixed(2)),
      `the refusal's rail reads ${railRatio.toFixed(2)}:1 against the surface it is painted on, ` +
        `below the documented ${NON_TEXT_CONTRAST_FLOOR}:1. It is the only part of the invalid ` +
        'chrome that carries WCAG 1.4.11.',
    ).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_FLOOR);

    const tintRatio = contrast(parseRgb(rail.fill), parseRgb(rail.background));
    expect(
      Number(tintRatio.toFixed(2)),
      `the refusal's TINT now reads ${tintRatio.toFixed(2)}:1 against the canvas, at or above ` +
        `the ${NON_TEXT_CONTRAST_FLOOR}:1 non-text floor. That is not a pass — it means the ` +
        'fill has been darkened into something that looks like a boundary, and the next ' +
        'tidying pass will drop the rail because the tint "already shows the region". The tint ' +
        'is a FILL and never a boundary.',
    ).toBeLessThan(NON_TEXT_CONTRAST_FLOOR);

    // The refusal's own text is measured against the tint it sits on, at the full text floor.
    const onTint = text.filter((entry) => entry.background === 'rgb(252, 236, 234)');
    expect(
      onTint.length,
      'no text was measured on the danger tint, so the refusal’s own sentence was not swept',
    ).toBeGreaterThanOrEqual(1);
    for (const entry of onTint) {
      const ratio = contrast(parseRgb(entry.colour), parseRgb(entry.background));
      expect(
        Number(ratio.toFixed(2)),
        `${entry.label} reads ${ratio.toFixed(2)}:1 on the danger tint, below the documented ` +
          `${TEXT_CONTRAST_FLOOR}:1`,
      ).toBeGreaterThanOrEqual(TEXT_CONTRAST_FLOOR);
    }
  });

  test('names the field from its visible label and describes it with the author’s question, without crossing a root', async ({
    page,
  }) => {
    await mountField(page);

    const wiring = await page.evaluate(() => {
      const root = window.__webnubs.mount.querySelector('#field').renderRoot;
      const input = root.querySelector('input.field');
      const label = root.querySelector('label.field-label');
      const prompt = root.querySelector('.prompt');

      const IDREF_ATTRIBUTES = [
        'aria-labelledby',
        'aria-describedby',
        'aria-controls',
        'aria-owns',
        'aria-errormessage',
        'aria-details',
        'aria-flowto',
        'aria-activedescendant',
        'for',
      ];
      const dangling = [];
      for (const node of root.querySelectorAll('*')) {
        for (const attribute of IDREF_ATTRIBUTES) {
          const value = node.getAttribute(attribute);
          if (value === null || value.trim() === '') continue;
          for (const id of value.trim().split(/\s+/)) {
            if (root.getElementById(id) === null) {
              dangling.push(`${node.localName}[${attribute}="${id}"]`);
            }
          }
        }
      }

      const describedBy = input?.getAttribute('aria-describedby') ?? null;
      return {
        placeholder: input?.getAttribute('placeholder') ?? null,
        ariaLabel: input?.getAttribute('aria-label') ?? null,
        ariaLabelledBy: input?.getAttribute('aria-labelledby') ?? null,
        labelFor: label?.getAttribute('for') ?? null,
        inputId: input?.id ?? null,
        labelText: label?.textContent.trim() ?? null,
        labelUnresolved: label?.classList.contains('unresolved') ?? null,
        describedBy,
        describesThePrompt:
          describedBy !== null &&
          describedBy
            .trim()
            .split(/\s+/)
            .every((id) => prompt !== null && root.getElementById(id) === prompt),
        dangling,
      };
    });

    // ── THE NAME IS THE VISIBLE LABEL. `label[for]` to `input[id]`, both rendered into this
    // module's own root, which is the association A11Y-001 permits and A11Y-003 asks for. ──
    expect(wiring.labelFor, 'the label names no control').toBeTruthy();
    expect(wiring.inputId, 'the field carries no identifier for a label to name').toBeTruthy();
    expect(
      wiring.labelFor,
      'the label’s `for` does not name the field, so the name is coming from somewhere else ' +
        'or from nowhere',
    ).toBe(wiring.inputId);

    // ── AND IT IS NOT A PLACEHOLDER. This is the mistake a text field makes that a radio
    // cannot: placeholder text reads as a label, computes as one in some engines, and vanishes
    // the moment the learner types — taking the name with it. The field carries none at all,
    // which is stronger than carrying one alongside a real label. ──
    expect(
      wiring.placeholder,
      'the field carries placeholder text. A placeholder is not a name: it disappears when the ' +
        'learner types, it fails 1.4.3 at most engines’ default rendering, and a control whose ' +
        'name vanishes on first keystroke is a control a learner cannot re-identify.',
    ).toBeNull();

    // ── AND IT IS THE VISIBLE STRING, NOT A SECOND ONE HIDDEN BESIDE IT. A visually hidden
    // label next to a different `aria-label` satisfies a screen reader and fails WCAG 2.5.3 for
    // a speech-input user, who says the words they can see. ──
    expect(
      wiring.ariaLabel,
      'the field carries an `aria-label` beside a visible label. Two names is WCAG 2.5.3 Label ' +
        'in Name failing quietly: a speech-input user says the words they can see.',
    ).toBeNull();
    expect(
      wiring.ariaLabelledBy,
      'the field takes its name from an IDREF rather than its own label',
    ).toBeNull();
    expect(wiring.labelText, 'the visible label renders no text').toBeTruthy();
    expect(
      wiring.labelUnresolved,
      'the field’s label is rendering its catalog KEY rather than a translated string, so the ' +
        'name a learner hears is a developer identifier',
    ).toBe(false);

    // ── AND THE AUTHOR'S QUESTION IS THE DESCRIPTION, WHICH IS WHERE THIS WIDGET DEPARTS FROM
    // THE RATING. That widget puts its prompt in a `legend`, so the prompt IS the group's name.
    // Here a `fieldset` would be a group of one and its legend would become the input's
    // accessible name — block-tier Markdown flattened into a run-on string announced on every
    // focus. So the prompt is a region, attached as a description, read after the name. ──
    expect(
      wiring.describedBy,
      'the field is not described by anything, so the author’s question reaches a screen-reader ' +
        'user only by being physically above the box',
    ).toBeTruthy();
    expect(
      wiring.describesThePrompt,
      'the field’s description does not resolve to the prompt region this module rendered',
    ).toBe(true);

    // ── NO CROSS-ROOT IDREF, WHICH IS THE SHADOW-BOUNDARY RULE THIS PROJECT STATES NORMATIVELY
    // (A11Y-001, A11Y-003). A reference that leaves the root does not resolve to nothing
    // loudly — it resolves to nothing silently, and the label simply is not there. Every IDREF
    // in the tree is resolved against THIS root, so one that pointed at the host document would
    // arrive here as a dangling reference. ──
    expect(
      wiring.dangling.join(', ') || '(none)',
      'an ARIA IDREF in this widget’s root names an element that root does not contain. It ' +
        'resolves to nothing, and nothing in the DOM reports the failure.',
    ).toBe('(none)');
  });

  test('renders no live region of its own, through the real deployment shape', async ({ page }) => {
    // ── THE THIRD LAYER OF THE `A11Y-005` PROHIBITION, and the only one that sees the built
    // module served over HTTP. The other two are a source scan and a vitest DOM query; each is
    // defeated by something the others catch, and this one is defeated by neither a
    // variable-composed attribute nor a runner's own document.
    //
    // ALL FOUR DOCUMENTS, BECAUSE THIS WIDGET HAS THE MOST INVITING PAIR IN THE LINE. The
    // refusal and the confirmation are both surfaces a `role="status"` would make a screen
    // reader speak; both work perfectly on the page somebody tests them on; and both are
    // conformance violations, because two live regions on a page is two readers racing to speak
    // and the one the host owns is the one that sequences correctly. Each goes through the
    // granted announcement service and nowhere else. ──
    for (const [name, options] of [
      ['the unanswered question', {}],
      ['the refusal of an empty submission', { submitEmpty: true }],
      ['the confirmation of a recorded answer', { answer: ANSWER_WITH_MARKUP }],
      ['the unpublishable-content notice', { config: UNPUBLISHABLE }],
    ]) {
      await mountField(page, options);
      const regions = await page.evaluate(() => {
        const root = window.__webnubs.mount.querySelector('#field').renderRoot;
        return [
          ...root.querySelectorAll(
            '[aria-live], [role="alert"], [role="status"], [role="log"], [role="marquee"], [role="timer"], output',
          ),
        ].map((node) => `${node.localName}[${node.getAttribute('role') ?? 'aria-live'}]`);
      });
      expect(
        regions.join(', ') || '(none)',
        `${name} rendered a live region. A11Y-005 puts the single region in the HOST: two ` +
          'regions racing is worse than one announcement missed, because the learner hears one ' +
          'of them and there is no rule for which.',
      ).toBe('(none)');
    }
  });

  test('is operable by keyboard alone, from a cold page load', async ({ page }, testInfo) => {
    await mountField(page);

    // ── ONE TAB REACHES THE FIELD, ON ALL THREE ENGINES. A native text input is in the tab
    // order everywhere, which is the whole reason this widget ships no keyboard module: caret
    // movement, selection and input-method composition are the platform's, in every engine,
    // with no code here to review or to get wrong. ──
    await page.keyboard.press('Tab');
    const afterFirstTab = await page.evaluate(() => {
      const active = window.__webnubs.mount.querySelector('#field').renderRoot.activeElement;
      return active === null ? null : `${active.localName}.${active.classList[0] ?? ''}`;
    });
    expect(
      afterFirstTab,
      `one Tab from a cold page load did not reach the field on ${testInfo.project.name}. The ` +
        'claim that a learner can answer without a pointer rests entirely on the native input ' +
        'being in the tab order.',
    ).toBe('input.field');

    // ── THE SECOND TAB STOP, AND THE ENGINE DIFFERENCE THAT IS A PLATFORM FACT RATHER THAN A
    // WIDGET DEFECT. On chromium and firefox a second Tab reaches the submit control. On WebKit
    // it does not: macOS excludes buttons, radios and checkboxes from the tab sequence unless
    // Full Keyboard Access is on, and Playwright's WebKit inherits that default — focus leaves
    // the shadow root entirely. Measured 2026-08-31 on all three.
    //
    // THIS IS ASSERTED PER ENGINE RATHER THAN SKIPPED ON THE ODD ONE OUT. A skip would leave a
    // hole exactly where the interesting behaviour is; asserting the measured truth means that
    // if WebKit's default ever changes, or if chromium's stops reaching the control, this case
    // says so. The Rating found the same platform rule on a radio; this widget finds it on a
    // button, which is why it is measured here rather than cited from there.
    //
    // THE RULE IS MACOS'S, NOT WEBKIT'S. Linux WebKit (GitHub's runner, 2026-12-09) reaches
    // the submit control on Tab like the other engines, so the no-stop branch is for WebKit
    // on macOS only. ──
    await page.keyboard.press('Tab');
    const afterSecondTab = await page.evaluate(() => {
      const active = window.__webnubs.mount.querySelector('#field').renderRoot.activeElement;
      return active === null ? null : `${active.localName}.${active.classList[0] ?? ''}`;
    });

    if (testInfo.project.name === 'webkit' && process.platform === 'darwin') {
      expect(
        afterSecondTab,
        'WebKit reached the submit control on Tab, which its platform default does not do. ' +
          'That is a better outcome than the one recorded here — update this case and the ' +
          'measurement in its comment rather than deleting the branch.',
      ).toBeNull();
    } else {
      expect(
        afterSecondTab,
        `a second Tab did not reach the submit control on ${testInfo.project.name}`,
      ).toBe('button.submit');
    }

    // ── AND THIS IS WHY THE WIDGET RENDERS A `form`. Implicit submission — Enter in a
    // single-line field — is supplied by every engine, and on WebKit it is the ONLY keyboard
    // route to recording an answer, because the button above is not in the tab order. A widget
    // that had used a button with a click handler instead would be operable by keyboard on two
    // engines out of three and nothing in a single-engine run would have said so.
    //
    // Asserted UNCONDITIONALLY, on all three, from a cold load with no pointer event anywhere in
    // this case. ──
    await mountField(page);
    await page.keyboard.press('Tab');
    await page.keyboard.type('Glucose and oxygen.');
    await page.keyboard.press('Enter');

    const submitted = await page.evaluate(() => {
      const root = window.__webnubs.mount.querySelector('#field').renderRoot;
      const active = root.activeElement;
      return {
        recorded: root.querySelector('.recorded-answer')?.textContent ?? null,
        focus: active === null ? null : `${active.localName}.${active.classList[0] ?? ''}`,
        outlineWidth: active === null ? null : getComputedStyle(active).outlineWidth,
      };
    });

    expect(
      submitted.recorded,
      'Enter in the field did not record the answer. Implicit submission is the only keyboard ' +
        'route to submitting on WebKit, so a widget without it is operable by keyboard on two ' +
        'engines out of three.',
    ).toBe('Glucose and oxygen.');
    expect(
      submitted.focus,
      'submitting moved focus away from the field. Nothing in this widget moves focus, and a ' +
        'learner who submits and finds themselves somewhere else has lost their place.',
    ).toBe('input.field');
    expect(
      Number.parseFloat(submitted.outlineWidth),
      `the focused field reports a ${submitted.outlineWidth} outline. The stylesheet declares ` +
        '`--wn-focus-ring-width` with a 2px fallback on `:focus-visible`, and a keyboard ' +
        'learner who cannot see where they are is not being served by a field they can reach.',
    ).toBeGreaterThanOrEqual(2);
  });
});
