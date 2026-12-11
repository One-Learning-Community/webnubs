// The rendered Ordering list, analysed by an accessibility engine and measured for colour, in
// three real browser engines — and the third keyboard pattern graded on all three.
//
// ── WHY THIS FILE IS NOT THE FIFTH COPY OF THE SAME SPEC ──
//
// The four siblings grade widgets whose keyboard model the specification FIXES. This one does
// not exist. `spec/protocol/07-accessibility.md` fixes two patterns — `A11Y-013` for a
// single-answer selection and `A11Y-014` for a multiple-answer one — and `A11Y-015` through
// `A11Y-018` elaborate those two. There is no third. Reordering is not selection: nothing is
// chosen, everything is already chosen, and what the learner changes is a relation between
// items rather than a property of one. `widgets/ordering/src/keys-reorder.js` argues that
// finding in full and the specification carries the normative text.
//
// So this file grades an interaction pattern with NO NORMATIVE TEXT BEHIND IT, which makes two
// disciplines load-bearing here that were merely good practice in the siblings:
//
//   1. IT GRADES BEHAVIOUR AND NEVER A KEY. §5's preamble specifies the keyboard model as
//      behaviour — what a learner presses and what happens — explicitly not as an
//      implementation, and `packages/widget-base/src/keys-single.js` states the consequence
//      verbatim: an assertion that pinned the technique would fail a CORRECT widget. Every keyboard case
//      below therefore DISCOVERS the chords this widget answers to by sweeping a candidate set
//      and observing which ones do the work. No assertion below names a key. A later change
//      generalises this file into a protocol-tier assertion that must hold against a third
//      party's widget which chose different keys, so the discipline pays twice.
//
//   2. IT STATES WHAT TIER OF EVIDENCE IT PRODUCES. `A11Y-021` requires an accessibility claim
//      to distinguish the automated tier from the asserted one, and this is the case where that
//      distinction bites hardest — a brand-new pattern, no normative text, and no
//      assistive-technology evidence layer available anywhere in this project.
//
// ── WHAT A GREEN RUN ESTABLISHES, AND WHAT IT DOES NOT ──
//
// PRODUCED HERE: the automated tier (an accessibility engine's rule set), and the DOM layer
// (names, roles, relations, focus, and what the keyboard actually does), on three engines,
// against the built module served over HTTP.
//
// NOT PRODUCED HERE: the SPEECH layer. Nothing in this project verifies what a screen reader
// actually announces. That item has been recorded as blocked pending access in three
// consecutive phases, and it is not closed by this file, by this widget, or by this phase.
// `tests/studio-a11y.spec.js` states the general limit and it holds unchanged: automated
// analysis covers a well-documented minority of WCAG, and this is a FLOOR rather than a
// certificate. Nothing here should be cited as "the Ordering passes WCAG 2.1 AA".
//
// That gap matters more on this widget than on any of the four before it, because the
// announcement is the ONLY channel through which a learner who cannot see the list learns that
// their move happened. On every earlier widget the announcement restates something already
// visible. Here it is the whole feedback loop, and this file can prove the string was handed to
// the host exactly once — never that anybody heard it.
//
// ── THE WIDGET IS SERVED AND NEVER IMPORTED (CONF-02) ──
//
// `.dependency-cruiser.cjs` forbids this package an import edge to the implementation tier, and
// that prohibition is the reason the suite is worth anything: a suite that imported what it
// graded could not fail an implementation that was wrong. So this file starts the package's OWN
// listener, points it at the widget's built distribution on disk, and drives a browser at it.
// Reading bytes and handing them to a browser is not an import edge, and the four sibling specs
// name the other widgets' distributions the same way for the same reason.
//
// ── WHY REAL BROWSERS, AND WHY THREE ──
//
// Computed style and layout are what a contrast measurement reads, and an approximated DOM has
// neither. And the project's browser support claim is Chromium, Firefox and WebKit; a check that
// ran in one would quietly narrow the claim to that one with nothing in the output saying so.
//
// ON THIS WIDGET THE THIRD ENGINE EARNED ITS PLACE TWICE, AND BOTH ARE RECORDED RATHER THAN
// SMOOTHED OVER — the tab-reachability case and the control-boundary case below. Neither is a
// carve-out: each asserts the measured truth per engine with the reason named, which is what
// makes a change in either direction fail rather than pass quietly.

import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { HOST_REVISION } from '../src/host/minimal-host.js';
import { startServer } from '../src/server.js';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * The widget's built distribution.
 *
 * NAMED, NOT IMPORTED. This constant holds a PATH, which is the whole distinction the boundary
 * rule draws — `tests/short-answer-a11y.spec.js` and `tests/viewer-csp.spec.js` name a source
 * tree the same way and neither file acquires an edge by doing so.
 */
const ORDERING_MODULE = resolve(
  HERE,
  '../../../widgets/ordering/dist/webnubs-widget-ordering.js',
);

/** Whether the widget has been built in this checkout. */
const ORDERING_BUILT = existsSync(ORDERING_MODULE);

/**
 * The variable that turns a missing build from a skip into a failure.
 *
 * A SKIP IS A HOLE, SO IT IS CLOSED FROM THE OTHER SIDE. A third party running
 * `npx @webnubs/conformance ./their-widget.js` has this package's published files and no
 * `widgets/` directory above them, so this spec skips for them: it grades our reference widget
 * and not theirs. The repository's own `pnpm conformance` sets the variable, and under it a
 * forgotten build fails rather than removing the gate.
 *
 * THE FLAG WAS SET BEFORE THIS FILE EXISTED. An earlier commit put `WEBNUBS_REQUIRE_ORDERING_WIDGET=1`
 * on the root `conformance` script ahead of the spec that reads it, so between that commit and this
 * one the flag was live and inert. This file is the other half of that pair.
 *
 * THE THROW IS AT MODULE LEVEL RATHER THAN INSIDE A HOOK, and that placement is the point: a
 * `beforeAll` that throws reports failed TESTS, which a reader can mistake for a widget defect,
 * while this reports a failed FILE with the build command in the message. There is a standing
 * defect in this repository that this must not reproduce — `test:studio` silently skips every
 * spec and exits 0 when its application build is missing, which is a green run for a check that
 * did not happen.
 */
const REQUIRE_ORDERING_ENV = 'WEBNUBS_REQUIRE_ORDERING_WIDGET';

if (process.env[REQUIRE_ORDERING_ENV] === '1' && !ORDERING_BUILT) {
  throw new Error(
    `${REQUIRE_ORDERING_ENV}=1 was set and there is no built widget module at ` +
      `${ORDERING_MODULE}. Run \`pnpm --filter @webnubs/widget-ordering build\` first; ` +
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
 * MEASURED FROM THIS WIDGET RATHER THAN COPIED FROM ANY OF THE OTHER FOUR, and the difference is
 * the whole reason this constant is none of `30`, `45`, `55` or `38`. Those are the MCQ's, the
 * Flashcard's, the Rating's and the Short Answer's, calibrated against a row per answer option, a
 * deck of two stacked faces, a fieldset of five radios, and a single labelled text field. This
 * widget renders an ordered list of four rows, each carrying a position, a label and TWO move
 * controls — nine controls in all before anything is submitted. A floor calibrated against any of
 * the others says nothing about this one in either direction.
 *
 * Measured 2026-08-31 against the built module on the served harness page, through the same
 * `analyse` helper the assertions use. All three engines agreed EXACTLY on every document:
 *
 *   | Document                                    | chromium | firefox | webkit |
 *   |---------------------------------------------|---------:|--------:|-------:|
 *   | a conformant EMPTY harness page              |       16 |      16 |     16 |
 *   | this widget's too-few-items notice           |       25 |      25 |     25 |
 *   | the unarranged question                      |  **144** | **144** |**144** |
 *   | after one move by keyboard                   |  **144** | **144** |**144** |
 *   | after the arrangement is submitted           |   **66** |  **66** | **66** |
 *
 * THE LOWEST HEALTHY DOCUMENT IS THE SUBMITTED ONE AT 66, NOT THE UNARRANGED ONE AT 144, AND
 * THAT INVERSION IS THIS WIDGET'S ALONE. Every sibling renders MORE markup once the learner has
 * answered — the Short Answer adds a confirmation region, the Flashcard reveals a face. This one
 * renders LESS: `renderItem` stops emitting the move controls once the attempt is committed, so
 * eight buttons leave the tree and the confirmation is a single paragraph. The floor must
 * therefore clear the SUBMITTED document, which is less than half the unarranged one; a floor set
 * against 144 would fail the moment a learner submitted.
 *
 * FORTY-SIX, AND THE ARGUMENT IS THE SYMMETRY. The usable window is (25, 66], forty-one wide.
 * Its exact midpoint is 45.5 — twenty and a half either way — and 46 is that midpoint rounded to
 * an integer. The rounding direction is not free: 45 is the Flashcard's floor, and two widgets
 * sharing a floor is the warning sign Pitfall 6 names, so the collision is avoided by rounding UP
 * rather than by moving off the midpoint. The result clears the degenerate document by 21 and
 * sits 20 below the lowest healthy one, which is what refusing to prefer either failure mode
 * looks like: a floor near 66 turns an engine's rule set moving into a red widget, and a floor
 * near 25 stops discriminating against the notice.
 *
 * BOTH BOUNDS ARE STATED AND THE LOWER ONE IS ASSERTED: a dedicated case runs the notice document
 * through the same helper and requires it to fall under 46, so the floor cannot go decorative
 * unnoticed.
 *
 * NODES AND NOT RULES, on `studio-a11y.spec.js`'s reasoning: the passed-RULE count is the same
 * against a page carrying one of everything and nothing else, and the passed-NODE count is how
 * much document the analysis actually looked at.
 */
const PASSED_NODE_FLOOR = 46;

/**
 * The floor on how many DISTINCT effective backgrounds the sweep must have seen.
 *
 * WITHOUT IT, "EVERY SURFACE" IS SATISFIED BY ONE. Measured three on chromium, firefox and webkit
 * against the unarranged question:
 *
 *   - the widget's own canvas `rgb(255, 255, 255)` — `--wn-surface`, behind the prompt, the
 *     instruction, every position, every item label and every move control;
 *   - the panel fill `rgb(241, 243, 245)` — `--wn-surface-panel`, behind the fenced code block
 *     inside the author's prompt;
 *   - the submit control's own fill, which is the USER AGENT'S rather than this project's and is
 *     therefore a different colour on each engine: `rgb(239, 239, 239)` on chromium,
 *     `rgb(233, 233, 237)` on firefox, `rgb(192, 192, 192)` on webkit. See the control-boundary
 *     case, which is where that fact is confronted rather than noted in passing.
 *
 * THE COUNT IS THE SAME ON ALL THREE AND THE THIRD COLOUR IS NOT, WHICH IS WHY THIS FLOOR COUNTS
 * SURFACES RATHER THAN NAMING THEM. An assertion listing the three colours would fail on two
 * engines out of three while the widget was behaving identically on all of them.
 *
 * THE THIRD SURFACE IS THE FIXTURE'S DOING AND THAT IS DELIBERATE, ON THE RATING'S LESSON. That
 * spec measured exactly one background on its first attempt and had to give its fixture a fenced
 * code block to reach a second, because `.wn-md__pre` is the only place `--wn-surface-panel`
 * reaches on an unanswered document. `QUESTION` below carries a fenced code block for that
 * reason; without it this widget reaches TWO, and the floor would have been satisfied by a
 * measurement that never looked at a panel.
 *
 * The degenerate document this floor must clear, measured rather than assumed: the too-few-items
 * notice renders exactly ONE background, `rgb(252, 236, 234)`, on all three engines, and both of
 * its paragraphs sit on it. One is under three, which is what makes this a floor rather than a
 * number, and the case below asserts it.
 */
const DISTINCT_SURFACE_FLOOR = 3;

/**
 * The candidate chords the keyboard sweep probes.
 *
 * THIS LIST IS NOT AN ASSERTION ABOUT WHAT THE WIDGET ANSWERS TO — IT IS THE SEARCH SPACE. No
 * case below requires any particular member of it to work. The sweep presses each one against a
 * freshly mounted widget and records two facts: whether the arrangement changed, and whether the
 * widget cancelled the key's default action. The assertions are then written over those two SETS,
 * which is what lets this file grade a widget that chose entirely different keys.
 *
 * It spans the plausible space rather than the implemented one: bare directional keys, each of
 * the four modifiers over a vertical arrow, the horizontal arrows, the extremity keys, and the
 * two activation keys. A widget answering to any of them is graded identically by everything
 * below.
 *
 * THE UNCLAIMED MEMBERS ARE THE ANTI-VACUITY CONTROL AND THEY ARE IN THE SAME SWEEP, which is why
 * the list has to be wider than any one widget's answer. Without members this widget does NOT
 * answer to, "the claimed set is cancelled and the unclaimed set is not" would be a statement
 * about the empty set on one side of the comparison.
 */
const CANDIDATE_CHORDS = Object.freeze([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Alt+ArrowUp',
  'Alt+ArrowDown',
  'Alt+ArrowLeft',
  'Alt+ArrowRight',
  'Control+ArrowUp',
  'Control+ArrowDown',
  'Meta+ArrowUp',
  'Shift+ArrowUp',
  'Alt+Home',
  'Alt+End',
  'Home',
  'End',
  'PageDown',
  'Enter',
]);

/**
 * An ordering question whose prompt exercises the block Markdown tier.
 *
 * THE DECLARED ORDER IS THE TARGET ORDER and the learner is shown its reverse — the form schema
 * argues that decision and `widgets/ordering/authoring/en.json` warns the author about it. So the
 * rendered starting arrangement here is `Strain, Wait, Pour, Boil`, which is what every
 * measurement in this file was taken against.
 *
 * FOUR ITEMS RATHER THAN THE SCHEMA'S MINIMUM OF TWO. A two-item list has one interior move and
 * both of its items are at a boundary, so "a move that succeeds" and "a move that is refused"
 * could not be driven from the same fixture without the boundary case and the movement case
 * sharing a row. Four gives two interior positions and two extremities.
 *
 * The fenced code block is not decoration — see `DISTINCT_SURFACE_FLOOR`. The emphasis puts a
 * second element inside the prompt region.
 */
const QUESTION = {
  itemId: 'tea-sequence',
  prompt:
    'Put the steps of **making tea** in the right order.\n\n' +
    'The traditional sequence is summarised as:\n\n' +
    '```\nboil -> pour -> wait -> strain\n```\n',
  items: [
    { id: 'boil', label: 'Boil the water' },
    { id: 'pour', label: 'Pour it over the leaves' },
    { id: 'wait', label: 'Wait three minutes' },
    { id: 'strain', label: 'Strain into a cup' },
  ],
};

/**
 * A configuration with too few items to arrange, which renders the notice rather than a question.
 *
 * THE DEGENERATE DOCUMENT BOTH FLOORS EXIST TO EXCEED, used here as a document under test rather
 * than only as a number in a docstring. The form schema requires two items, so this is an
 * authoring error caught at install time; the renderer keeps the branch anyway because content
 * reaches a renderer by routes that never passed an install gate, and this file is one of them.
 *
 * THE NOTICE REPLACES THE QUESTION ENTIRELY AND RENDERS NOTHING OPERABLE. A list of one has no
 * order to get right — there is exactly one arrangement and the learner cannot be wrong — so
 * rendering it beside a submit control would record a perfect score against a question nobody
 * published.
 */
const TOO_FEW_ITEMS = {
  itemId: 'tea-sequence',
  prompt: 'There is only one step here.',
  items: [{ id: 'boil', label: 'Boil the water' }],
};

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
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/**
 * What a learner actually sees where a translucent colour is painted over a surface.
 *
 * COMPOSITED EVEN THOUGH THIS WIDGET'S OWN STYLESHEET DECLARES NO OPACITY, and on this widget
 * that branch is NOT hypothetical the way it is on the Short Answer: WebKit paints the submit
 * control's label in `rgba(0, 0, 0, 0.847)`, which is a translucent foreground supplied by the
 * user agent rather than by this project. A sweep that read the declared colour would report that
 * pairing as pure black on silver and overstate its contrast.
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
  if (!ORDERING_BUILT) return;
  // PORT ZERO. Three engines run as three projects and this file may run in more than one worker
  // at a time; a fixed port would make the second one fail to bind, or worse, reach the first
  // one's listener.
  harness = await startServer({ port: 0, widget: ORDERING_MODULE });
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
 * `tests/harness-negative-control.spec.js` is what proves the page contributes nothing of its own.
 *
 * A RECORDING HOST IS INSTALLED ONLY WHERE AN ANNOUNCEMENT IS UNDER TEST, and the asymmetry is
 * deliberate rather than untidy. The floors above were measured with NO host, matching the four
 * siblings; a host grants `readState`, which puts an asynchronous restore on the mount path and
 * would make every node count in this file depend on a race that has nothing to do with
 * accessibility. Where an announcement IS the thing being graded there is no alternative — a
 * widget with no host announces into the no-op default host of `STANDALONE-005` and the string
 * goes nowhere observable.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{config?: object, host?: boolean, spacer?: boolean, watchKeys?: boolean}} [options]
 */
async function mountList(
  page,
  { config = QUESTION, host = false, spacer = false, watchKeys = false } = {},
) {
  await page.goto(`${harness.url}/harness.html`);

  await page.evaluate(
    async ({ authored, wantHost, wantSpacer, wantKeys, hostRevision }) => {
      globalThis.__spoken = [];
      globalThis.__keys = [];

      if (wantHost) {
        // The split handshake of CHANNEL-002: the revision goes on synchronously so host
        // presence is decidable before the dispatch returns, and only the grant is allowed to
        // take time. `stopPropagation` is what makes this the nearest host.
        addEventListener(
          'webnubs:host',
          (event) => {
            const detail = event.detail;
            if (detail === null || typeof detail !== 'object') return;
            detail.version = hostRevision;
            detail.connect = async () =>
              Object.freeze({
                announce: (text) => globalThis.__spoken.push(text),
                recordEvent: () => {},
                readState: async () => null,
                writeState: async () => {},
                requestPreferences: async () => ({}),
              });
            event.stopPropagation();
          },
          true,
        );
      }

      const namespace = await import(globalThis.__webnubs.widgetUrl);
      if (customElements.get(namespace.suggestedTagName) === undefined) {
        customElements.define(namespace.suggestedTagName, namespace.WidgetClass);
      }

      const element = document.createElement(namespace.suggestedTagName);
      element.id = 'list';
      element.config = authored;
      element.contentInstanceId = 'a11y-document';
      element.widgetId = 'a11y-list';
      document.getElementById('webnubs-mount').append(element);

      await element.updateComplete;

      if (wantKeys) {
        // A document-level listener in the BUBBLE phase runs AFTER the widget's own delegated
        // listener, so `defaultPrevented` reports whether the widget cancelled the key. In the
        // capture phase it would run first and report `false` for everything.
        document.addEventListener('keydown', (event) => {
          globalThis.__keys.push({ key: event.key, prevented: event.defaultPrevented });
        });
      }

      if (wantSpacer) {
        // Height the document can actually scroll through, added AFTER the widget so the widget
        // stays at the top. Without it the scroll observation below is vacuous.
        const filler = document.createElement('div');
        filler.id = 'scroll-spacer';
        filler.style.height = '4000px';
        document.body.append(filler);
      }
    },
    {
      authored: config,
      wantHost: host,
      wantSpacer: spacer,
      wantKeys: watchKeys,
      hostRevision: HOST_REVISION,
    },
  );

  // ── ANTI-VACUITY, AND IT IS THE FIRST THING RATHER THAN THE LAST. Every assertion in every
  // case below is satisfied by a page on which nothing rendered: no violations, no node count
  // worth a floor, no colour to measure, no control to operate. This runs inside the mount helper
  // so that no case can reach an accessibility assertion without having passed it. ──
  await expect(page.locator('#list')).toBeAttached();
  const rendered = await page.evaluate(() => {
    const root = document.getElementById('list').renderRoot;
    return {
      group: root.querySelector('fieldset.arrangement') !== null,
      prompt: root.querySelector('legend.prompt') !== null,
      instruction: root.querySelector('p.instruction') !== null,
      items: root.querySelectorAll('li.item').length,
      moves: root.querySelectorAll('button.move').length,
      submit: root.querySelector('button.submit') !== null,
      notice: root.querySelector('.notice') !== null,
    };
  });

  if (config === QUESTION) {
    expect(rendered.group, 'the widget mounted but rendered no grouping fieldset').toBe(true);
    expect(rendered.prompt, 'the widget mounted but rendered no prompt').toBe(true);
    expect(
      rendered.instruction,
      'the widget mounted but rendered no standing instruction. Both prior-art families for ' +
        'explicit-move reordering agree that an instruction discoverable only after the learner ' +
        'has tried something is an instruction for somebody who no longer needs it.',
    ).toBe(true);
    expect(rendered.items, 'the list did not render one row per authored item').toBe(
      QUESTION.items.length,
    );
    expect(
      rendered.moves,
      'the list did not render two move controls per row. They are never disabled, including at ' +
        'the ends of the list, so a short count is a defect rather than a state.',
    ).toBe(QUESTION.items.length * 2);
    expect(rendered.submit, 'the widget rendered no submit control').toBe(true);
  } else {
    expect(rendered.notice, 'the degenerate fixture rendered no notice').toBe(true);
    expect(
      rendered.items,
      'the degenerate fixture rendered an arrangeable list, which it must not: a list of one ' +
        'has exactly one arrangement, so a learner cannot be wrong and the score is meaningless',
    ).toBe(0);
  }
}

/** The rendered arrangement, as the labels a learner reads, in order. */
const readOrder = (page) =>
  page.evaluate(() =>
    [...document.getElementById('list').renderRoot.querySelectorAll('span.item-label')].map(
      (node) => node.textContent.trim(),
    ),
  );

/** Put focus on one row, the way the move operation itself does. */
const focusRow = (page, index) =>
  page.evaluate((position) => {
    document.getElementById('list').renderRoot.querySelectorAll('li.item')[position].focus();
  }, index);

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
 * THE AGGREGATE SHAPE, AS THE OTHER FOUR WIDGETS' SPECS USE. The shippable tier in
 * `src/assertions/accessibility.js` takes the RAW shape instead, and the two carry the same words
 * with different structures — under the aggregate shape a rule that did not run has no entry and
 * `contrastNodes` is `null`; under the raw shape every registered rule has an entry and the same
 * situation reads `0`. Neither file is to be half-converted into the other.
 *
 * No tag filter. Restricting to a tag set narrows what can fail, and a gate that runs fewer rules
 * than it could is a gate somebody has already negotiated with.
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
 * THE EFFECTIVE BACKGROUND IS WALKED ACROSS THE SHADOW BOUNDARY. An item label's own background
 * is transparent and the widget's canvas is on `.root`, several elements up. Stopping at the
 * shadow root would measure text against nothing.
 *
 * WHAT COUNTS AS A CONTROL BOUNDARY HERE IS `button.move, button.submit`, AND THE TWO ARE THEN
 * SPLIT AGAIN IN NODE BY WHETHER THIS PROJECT STYLED THEM. That second split is this widget's
 * own and the control-boundary case argues it in full: `.move` carries a rule in
 * `widgets/ordering/src/styles.css` and `.submit` carries none, so their appearance comes from two
 * different authors and WCAG 1.4.11 treats those two cases differently in as many words.
 *
 * `li.item` IS COLLECTED AS A NON-CONTROL BOUNDARY RATHER THAN LEFT OUT. Each row paints its own
 * stroke, and collecting only the controls would make the 1.4.11 exemption for a decorative
 * divider invisible and therefore un-auditable.
 *
 * @param {import('@playwright/test').Page} page
 */
function readColours(page) {
  return page.evaluate(() => {
    const root = document.getElementById('list').renderRoot;

    // ALPHA IS PARSED WITH A REGULAR EXPRESSION RATHER THAN BY SPLITTING ON A COMMA, and the
    // difference is the whole of whether this function works. A browser reports a transparent
    // background as `rgba(0, 0, 0, 0)`; splitting that on commas leaves ` 0)`, whose `Number` is
    // `NaN`, and `NaN !== 0` is true — so the naive form treats every transparent element as
    // opaque and reports `rgba(0, 0, 0, 0)` as the surface behind the text. Almost every element
    // in this widget declares no fill, so the naive form would collapse three surfaces to one.
    const opacityOf = (value) => {
      const parts = String(value).match(/[\d.]+/g);
      if (parts === null) return 0;
      return parts.length >= 4 ? Number(parts[3]) : 1;
    };

    const ownOpacity = (node) => {
      const value = Number.parseFloat(getComputedStyle(node).opacity);
      return Number.isFinite(value) ? value : 1;
    };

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
          opacity *= ownOpacity(current);
        }
        current = current.parentElement ?? current.getRootNode?.().host ?? null;
      }
      return { background: 'rgb(255, 255, 255)', opacity };
    };

    /** Whether a node holds text of its own rather than only descendants. */
    const holdsOwnText = (node) =>
      [...node.childNodes].some(
        (child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim() !== '',
      );

    // Whether any rule in this widget's own stylesheets modifies the element's APPEARANCE. This
    // is what distinguishes a control this project styled from one whose appearance is entirely
    // the user agent's — the distinction WCAG 1.4.11 draws and the control-boundary case turns
    // on.
    //
    // "APPEARANCE" IS NARROWED TO THE PROPERTIES THE CRITERION IS ABOUT, AND THE NARROWING IS
    // THE WHOLE OF WHETHER THIS FUNCTION ANSWERS THE RIGHT QUESTION. 1.4.11 governs "visual
    // information required to identify user interface components and states" — the stroke, the
    // fill and the focus indication. It does not govern layout. This widget's stylesheet carries
    // a blanket `.root *, .root ::before, .root ::after { box-sizing: inherit }` reset, which
    // matches EVERY element in the tree including the submit control; counting that as author
    // styling would report every control as styled and quietly retire the exception for all of
    // them, which is the opposite error to the one the exception invites. A reset that inherits
    // a box model changes no visual information that identifies anything.
    const APPEARANCE_PROPERTIES = [
      'border',
      'background',
      'outline',
      'box-shadow',
      'color',
      'appearance',
      '-webkit-appearance',
    ];
    const stylesAppearance = (rule) => {
      const declarations = rule.style;
      if (declarations === undefined || declarations === null) return false;
      for (let index = 0; index < declarations.length; index += 1) {
        const property = declarations[index];
        if (APPEARANCE_PROPERTIES.some((name) => property === name || property.startsWith(`${name}-`)))
          return true;
      }
      return false;
    };
    const styleSheetsOf = (shadowRoot) => [
      ...(shadowRoot.adoptedStyleSheets ?? []),
      ...[...shadowRoot.querySelectorAll('style')].map((node) => node.sheet).filter(Boolean),
    ];
    const authorRulesFor = (node) => {
      const matched = [];
      const cosmetic = [];
      for (const sheet of styleSheetsOf(root)) {
        let rules;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of rules) {
          if (typeof rule.selectorText !== 'string') continue;
          for (const selector of rule.selectorText.split(',')) {
            const trimmed = selector.trim();
            if (trimmed === '') continue;
            // A selector the engine refuses — a pseudo-element among them — is not a match.
            let hit;
            try {
              hit = node.matches(trimmed);
            } catch {
              hit = false;
            }
            if (!hit) continue;
            if (stylesAppearance(rule)) matched.push(trimmed);
            else cosmetic.push(trimmed);
          }
        }
      }
      return { appearance: matched, other: cosmetic };
    };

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

      const widths = [
        style.borderTopWidth,
        style.borderInlineStartWidth,
        style.borderBottomWidth,
      ].map(Number.parseFloat);
      if (widths.some((width) => width > 0)) {
        // The surface a BORDER sits on is the parent's, not the element's own — and the
        // element's own opacity is then additional to whatever the parent accumulated.
        const surface = surfaceOf(node.parentElement ?? node);
        boundaries.push({
          label: `${node.localName}.${node.className}`,
          isControl: node.matches('button.move, button.submit'),
          authorRules: authorRulesFor(node),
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

/**
 * Press every candidate chord against a freshly mounted widget and record what it did.
 *
 * THE ONE PLACE ANY KEY IS NAMED IN THIS FILE, AND IT NAMES ALL OF THEM RATHER THAN THE RIGHT
 * ONE. What comes back is two sets — the chords that changed the arrangement, and the chords the
 * widget cancelled — and every assertion is written over those sets.
 *
 * FRESHLY MOUNTED PER CHORD, because a move is not idempotent: reusing one document would make
 * each chord's result depend on every chord before it, and the second press of a working chord
 * against an item now at the boundary is a refusal rather than a move.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<Array<{chord: string, reordered: boolean, prevented: boolean}>>}
 */
async function sweepChords(page) {
  const observations = [];
  for (const chord of CANDIDATE_CHORDS) {
    await mountList(page, { watchKeys: true });
    const before = await readOrder(page);
    // An INTERIOR row, so a chord in either direction has somewhere to go and a working chord
    // is not mistaken for a boundary refusal.
    await focusRow(page, 1);
    await page.keyboard.press(chord);
    const after = await readOrder(page);
    const seen = await page.evaluate(() => globalThis.__keys);
    const last = seen.at(-1) ?? null;
    observations.push({
      chord,
      reordered: before.join(' ') !== after.join(' '),
      prevented: last !== null && last.prevented === true,
    });
  }
  return observations;
}

test.describe('the rendered Ordering list, analysed and measured', () => {
  test.skip(!ORDERING_BUILT, 'the Ordering widget is not built in this checkout');

  test('carries no detectable accessibility violation, unarranged, moved, and submitted', async ({
    page,
  }) => {
    await mountList(page);
    const unarranged = await analyse(page);

    expect(
      unarranged.passedNodes,
      'the analysis inspected too few nodes to be about this widget. An analysis of a ' +
        'conformant but empty harness page reports sixteen and no violations, and this widget ' +
        'rendering only its too-few-items notice reports twenty-five — both of which are ' +
        'indistinguishable from a clean pass unless this floor is here.',
    ).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
    expect(
      describeViolations(unarranged.violations),
      'accessibility violations on the unarranged question',
    ).toBe('(none)');
    expect(
      unarranged.contrastNodes,
      'the contrast rule did not run. It is the check most likely to be silently skipped — it ' +
        'needs computed style and layout — and its absence is a hole rather than a pass.',
    ).toBeGreaterThanOrEqual(1);
    expect(
      unarranged.inaccessible.join(', ') || '(none)',
      'the engine reported a rule it could not decide. The Flashcard reports `color-contrast` ' +
        'as incomplete on its unflipped card because it stacks two faces; this widget stacks ' +
        'nothing, so an undecidable rule here is a change rather than a known condition.',
    ).toBe('(none)');

    // ── MOVED: the same markup in a different order. Measured 144 unarranged and 144 after a
    // move, identically on all three engines — an EQUALITY rather than the Short Answer's
    // strict increase, because reordering renders no element that was not already there. ──
    const chords = await sweepChords(page);
    const working = chords.filter((entry) => entry.reordered);
    expect(
      working.length,
      'no candidate chord reordered the list, so the keyboard sweep graded nothing',
    ).toBeGreaterThanOrEqual(1);

    await mountList(page);
    await focusRow(page, 1);
    await page.keyboard.press(working[0].chord);
    const moved = await analyse(page);

    expect(describeViolations(moved.violations), 'accessibility violations after a move').toBe(
      '(none)',
    );
    expect(moved.passedNodes).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
    expect(moved.inaccessible.join(', ') || '(none)').toBe('(none)');
    expect(
      moved.passedNodes,
      'moving an item changed how much markup the analysis inspected. A reorder renders the ' +
        'same elements in a different order and adds none, so a count that moved means the ' +
        'move rendered or removed something it should not have.',
    ).toBe(unarranged.passedNodes);

    // ── SUBMITTED: STRICTLY FEWER NODES, WHICH IS THIS WIDGET'S ALONE. `renderItem` stops
    // emitting the move controls once the attempt is committed, so eight buttons leave the tree.
    // Every sibling grows on answering; this one shrinks, and the floor has to clear the
    // SMALLER document. Measured 66 on all three engines. ──
    await mountList(page);
    await page.evaluate(() => {
      document.getElementById('list').renderRoot.querySelector('button.submit').click();
    });
    const submitted = await analyse(page);

    expect(
      describeViolations(submitted.violations),
      'accessibility violations on the submitted arrangement',
    ).toBe('(none)');
    expect(
      submitted.passedNodes,
      'the submitted document fell below the node floor. It is the SMALLEST healthy document ' +
        'this widget renders — the move controls are gone — which is what the floor was ' +
        'calibrated against.',
    ).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
    expect(
      submitted.passedNodes,
      'submitting did not reduce the inspected markup. The move controls are removed once the ' +
        'attempt is committed, so a count that did not fall means the learner can still edit an ' +
        'answer that has already been recorded.',
    ).toBeLessThan(unarranged.passedNodes);
    expect(
      await page.evaluate(
        () => document.getElementById('list').renderRoot.querySelectorAll('button.move').length,
      ),
      'the move controls survived submission, so a recorded arrangement is still editable',
    ).toBe(0);
  });

  test('the floors are floors: the too-few-items notice falls under both', async ({ page }) => {
    // ── THE LOWER BOUND OF BOTH FLOORS, ASSERTED RATHER THAN DESCRIBED. A floor stated in a
    // docstring is a floor nobody re-checks. This case runs the degenerate document through the
    // same helpers and requires it to FAIL both. ──
    await mountList(page, { config: TOO_FEW_ITEMS });
    const degenerate = await analyse(page);

    expect(
      describeViolations(degenerate.violations),
      'accessibility violations on the too-few-items notice, which a learner can reach',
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
    await mountList(page);
    // Only the text half here. The boundaries are the next case's subject, because on this
    // widget they need an argument about WCAG 1.4.11's author-unmodified exception that would
    // bury the text sweep if it lived in the same case.
    const { text } = await readColours(page);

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

    // ── EVERY MOVE CONTROL WAS IN THE SWEEP, not just one. Eight identical controls is exactly
    // the shape where a selector that matched the first would look like it had covered them. ──
    const moveText = text.filter((entry) => entry.label.trim() === 'button.move');
    expect(
      moveText.length,
      'the sweep did not measure two move controls per row. They carry the only text in this ' +
        'widget that sits inside a control, so a short count means the sweep missed them.',
    ).toBe(QUESTION.items.length * 2);
  });

  test('holds the non-text floor on the controls this project styled, and records the one it does not', async ({
    page,
  }, testInfo) => {
    // ══ THE HARDEST CASE IN THIS FILE, AND THE ONE THAT WOULD HAVE BEEN A CARVE-OUT IF WRITTEN
    // CARELESSLY. Measured 2026-08-31 on all three engines, the boundary of `button.submit`
    // reads:
    //
    //     chromium 21.00:1   firefox 3.19:1   webkit 1.82:1
    //
    // WebKit is BELOW the 3:1 non-text floor. Chromium is above it by a mile. Firefox clears it
    // by 0.19. The three disagree because none of those colours is this project's: `.submit` has
    // NO RULE in `widgets/ordering/src/styles.css` — the element renders sixteen classes and the
    // stylesheet declares fourteen of them — so the control's entire appearance is the user
    // agent's default, and the three user agents draw a button differently.
    //
    // WCAG 1.4.11 ANTICIPATES EXACTLY THIS AND EXEMPTS IT, IN ITS OWN WORDS: the criterion
    // applies to "visual information required to identify user interface components and states,
    // EXCEPT for inactive components or WHERE THE APPEARANCE OF THE COMPONENT IS DETERMINED BY
    // THE USER AGENT AND NOT MODIFIED BY THE AUTHOR". A control this project never styled is the
    // exception's central case, not a loophole found for it.
    //
    // SO THE FLOOR IS NOT LOWERED AND NOTHING IS EXCLUDED. Every control this project STYLED is
    // held to 3:1 on all three engines. The unstyled one is held to the exception's own
    // PRECONDITION instead — that no author rule reaches it — which is a condition this file can
    // check and which is the thing that would silently stop being true. The day somebody adds a
    // rule for `.submit`, the exception evaporates, WebKit's 1.82:1 becomes a real AA failure,
    // and the assertion below fails on the commit that caused it rather than at an audit two
    // phases later.
    //
    // THIS IS A RECORDED FINDING AND IT IS OWED A DECISION, not a resolved question. It is
    // written up in `widgets/ordering/README.md`'s known gaps and in this plan's summary, and
    // `widgets/ordering/src/styles.css` is not this plan's file to change. The debt itself is
    // already carried as an equality ledger by
    // `widgets/ordering/test/token-fallbacks.test.js`. ══
    await mountList(page);
    const { boundaries } = await readColours(page);

    const controls = boundaries.filter((entry) => entry.isControl);
    expect(
      [...new Set(controls.map((entry) => entry.label.trim()))].sort().join(', '),
      'the sweep did not find both kinds of control boundary. A short list means the sweep ' +
        'missed one rather than that the widget has one.',
    ).toBe('button.move, button.submit');
    expect(
      controls.filter((entry) => entry.label.trim() === 'button.move').length,
      'the sweep did not find every move control',
    ).toBe(QUESTION.items.length * 2);

    const styled = controls.filter((entry) => entry.authorRules.appearance.length > 0);
    const unstyled = controls.filter((entry) => entry.authorRules.appearance.length === 0);

    expect(
      [...new Set(styled.map((entry) => entry.label.trim()))].join(', '),
      'the set of controls this project styles has changed. The move controls carry rules in ' +
        '`widgets/ordering/src/styles.css`; if another control has joined them it is now subject ' +
        'to the full non-text floor and must be measured, not exempted.',
    ).toBe('button.move');

    // ── THE FLOOR, ON EVERY STYLED CONTROL, ON ALL THREE ENGINES. Measured 4.52:1 on chromium,
    // firefox and webkit alike. ──
    const boundaryFailures = [];
    for (const entry of styled) {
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
      `control boundaries below the documented ${NON_TEXT_CONTRAST_FLOOR}:1 floor, among the ` +
        'controls this project styles',
    ).toBe('(none)');

    // ── THE RULE DETECTOR IS NOT BLIND, WHICH IS WHAT MAKES THE NEXT ASSERTION WORTH ANYTHING.
    // "No author rule modifies its appearance" is trivially true of a detector that cannot read
    // the stylesheet at all — `adoptedStyleSheets` unavailable, `cssRules` throwing on a
    // cross-origin sheet, a selector syntax the engine refuses. So the unstyled control is
    // required to be matched by the blanket `box-sizing` reset, which is a rule the detector can
    // only report by having genuinely parsed and matched the widget's own stylesheet. ──
    for (const entry of unstyled) {
      expect(
        entry.authorRules.other.length,
        `no rule of any kind was found matching ${entry.label.trim()}, which means this ` +
          'detector read no stylesheet rather than that the control is unstyled. Every element ' +
          'in this widget matches its blanket box-sizing reset.',
      ).toBeGreaterThanOrEqual(1);
    }

    // ── AND THE EXCEPTION'S PRECONDITION, ASSERTED RATHER THAN ASSUMED. ──
    expect(
      unstyled.map((entry) => entry.label.trim()).join(', '),
      'the submit control has acquired an author rule. WCAG 1.4.11 exempts a component whose ' +
        'appearance is determined by the user agent AND NOT MODIFIED BY THE AUTHOR; styling it ' +
        'at all ends the exemption, and its boundary then has to meet 3:1 on every engine — ' +
        `which on ${testInfo.project.name} it currently does not do by default. Add the ` +
        'measurement to this case rather than deleting this assertion.',
    ).toBe('button.submit');

    // The measured ratios are REPORTED on every run so the finding stays visible rather than
    // living only in this comment, and so a change on any engine is legible in the output.
    for (const entry of unstyled) {
      const background = parseRgb(entry.background);
      const colour = parseRgb(entry.colour);
      const ratio = contrast(composite(colour, background, entry.opacity), background);
      console.log(
        `[ordering] user-agent-determined control ${entry.label.trim()} on ` +
          `${testInfo.project.name}: boundary ${entry.colour} on ${entry.background} = ` +
          `${ratio.toFixed(2)}:1 (WCAG 1.4.11 author-unmodified exception applies)`,
      );
    }
  });

  test('exposes the list as a sequence, with every item’s position programmatically determinable', async ({
    page,
  }) => {
    await mountList(page);

    const structure = await page.evaluate(() => {
      const root = document.getElementById('list').renderRoot;
      const list = root.querySelector('ol.items');
      const rows = [...root.querySelectorAll('li.item')];
      return {
        listTag: list === null ? null : list.localName,
        listRole: list === null ? null : list.getAttribute('role'),
        rowParentIsList: rows.every((row) => row.parentElement === list),
        rowTags: [...new Set(rows.map((row) => row.localName))],
        positions: rows.map((row) => row.querySelector('span.item-position')?.textContent.trim()),
        labels: rows.map((row) => row.querySelector('span.item-label')?.textContent.trim()),
        focusable: rows.map((row) => row.getAttribute('tabindex')),
      };
    });

    // ── THE LIST IS AN `ol`, WHICH IS A CLAIM RATHER THAN A CONTAINER CHOICE. The thing on
    // screen is a sequence; a plain container would leave a learner using a screen reader to
    // work that out from the visible numbers, which they cannot see. An `ol` of `li` carries
    // set size and position in set to the accessibility tree for free, in every engine. ──
    expect(structure.listTag, 'the arrangement is not rendered as an ordered list').toBe('ol');
    expect(
      structure.listRole,
      'the ordered list carries an explicit role, which can only weaken what `ol` already means',
    ).toBeNull();
    expect(structure.rowTags.join(', '), 'the rows are not list items').toBe('li');
    expect(
      structure.rowParentIsList,
      'a row is not a direct child of the list, so the engine will not count it as a member',
    ).toBe(true);

    // ── AND THE POSITION IS ALSO RENDERED AS TEXT, which duplicates what the list already
    // conveys and is accepted for that reason rather than overlooked: a stylesheet counter is
    // invisible to a screen reader in several engines and unselectable everywhere, and this is
    // the one positional signal that survives with all colour removed. ──
    expect(
      structure.positions,
      'the rows do not render their positions as text, so the only positional signal is one a ' +
        'stylesheet could remove',
    ).toEqual(QUESTION.items.map((_, index) => String(index + 1)));
    expect(
      structure.labels.filter((label) => typeof label === 'string' && label !== '').length,
      'a row rendered no label',
    ).toBe(QUESTION.items.length);

    // ── EVERY ROW IS A PROGRAMMATIC FOCUS TARGET AND NONE IS A TAB STOP. A negative tabindex
    // adds no stop; it makes the row focusable by `focus()`, which is what the move operation
    // calls to keep focus on the item that moved. The TAB-ORDER MODEL ITSELF IS AN OPEN
    // QUESTION the specification decides, and this asserts what the element does today without
    // claiming it is the answer. ──
    expect(
      structure.focusable,
      'a row is not a programmatic focus target, so the move operation cannot keep focus on the ' +
        'item it moved',
    ).toEqual(QUESTION.items.map(() => '-1'));
  });

  test('names each move control by what it does and which item it does it to, without crossing a root', async ({
    page,
  }) => {
    await mountList(page);

    const naming = await page.evaluate(() => {
      const root = document.getElementById('list').renderRoot;
      const rows = [...root.querySelectorAll('li.item')];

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

      return {
        dangling,
        controls: rows.flatMap((row) => {
          const label = row.querySelector('span.item-label').textContent.trim();
          return [...row.querySelectorAll('button.move')].map((button) => ({
            itemLabel: label,
            printed: button.textContent.trim(),
            name: button.getAttribute('aria-label'),
            type: button.getAttribute('type'),
            disabled: button.disabled,
            labelledBy: button.getAttribute('aria-labelledby'),
          }));
        }),
      };
    });

    expect(naming.controls.length).toBe(QUESTION.items.length * 2);

    for (const control of naming.controls) {
      // ── TWO STRINGS PER CONTROL AND NEITHER IS REDUNDANT. The printed words say what the
      // control does; the accessible name says what it does AND to which item. A control
      // printed and named "Move earlier" is one of a column of eight identical controls to a
      // learner using a screen reader, who is told the direction and never the thing. ──
      expect(control.printed, 'a move control renders no visible text').toBeTruthy();
      expect(control.name, 'a move control carries no accessible name').toBeTruthy();
      expect(
        control.name.includes(control.printed),
        `the accessible name "${control.name}" does not contain the printed words ` +
          `"${control.printed}". WCAG 2.5.3 Label in Name: a speech-input user says the words ` +
          'they can see, and a name that dropped them leaves the control unaddressable.',
      ).toBe(true);
      expect(
        control.name.includes(control.itemLabel),
        `the accessible name "${control.name}" does not name the item it acts on ` +
          `("${control.itemLabel}"), so eight controls are announced as two`,
      ).toBe(true);

      // ── RESOLVED FROM THE CATALOGUE RATHER THAN COMPOSED HERE. `resolveText` returns the KEY
      // itself when no entry exists, so a name still carrying its dotted key is a catalogue
      // that lost the string — and the name a learner hears is a developer identifier. ──
      expect(
        /(^|\s)ordering\.[a-z.]+(\s|$)/.test(control.name),
        `the accessible name "${control.name}" is a catalog KEY rather than a translated string`,
      ).toBe(false);
      expect(
        /(^|\s)ordering\.[a-z.]+(\s|$)/.test(control.printed),
        `the printed label "${control.printed}" is a catalog KEY rather than a translated string`,
      ).toBe(false);

      expect(
        control.type,
        'a move control is not `type="button"`, so it will submit something',
      ).toBe('button');
      expect(
        control.disabled,
        'a move control is disabled. It is never disabled, including at the ends of the list — ' +
          'a disabled control cannot take focus and announces nothing about why it is ' +
          'unavailable, which is the standard way a learner using a screen reader gets stuck.',
      ).toBe(false);
      expect(
        control.labelledBy,
        'a move control takes its name from an IDREF rather than its own label',
      ).toBeNull();
    }

    // ── EVERY NAME IS DISTINCT, which is the property the item label exists to produce and the
    // one a translator can break without touching a line of code. ──
    const names = naming.controls.map((control) => control.name);
    expect(
      new Set(names).size,
      `the ${names.length} move controls produced ${new Set(names).size} distinct accessible ` +
        'names. Two controls sharing a name is a learner being told the direction and never ' +
        'which item, which is the whole reason the name carries the label.',
    ).toBe(names.length);

    // ── NO CROSS-ROOT IDREF (A11Y-001, A11Y-003). A reference that leaves the root does not
    // resolve to nothing loudly — it resolves to nothing silently, and the label simply is not
    // there. Every IDREF in the tree is resolved against THIS root. ──
    expect(
      naming.dangling.join(', ') || '(none)',
      'an ARIA IDREF in this widget’s root names an element that root does not contain. It ' +
        'resolves to nothing, and nothing in the DOM reports the failure.',
    ).toBe('(none)');
  });

  test('is reorderable by keyboard alone, and the same move is reachable by activating a control', async ({
    page,
  }) => {
    // ── BEHAVIOUR, NEVER A KEY. The sweep discovers what this widget answers to; the assertions
    // are written over what it found. A widget that chose different keys is graded identically,
    // which is what a generalisation needs when it turns this into a protocol-tier assertion.
    // ──
    const observations = await sweepChords(page);
    const working = observations.filter((entry) => entry.reordered).map((entry) => entry.chord);

    expect(
      working.length,
      `no chord out of the ${CANDIDATE_CHORDS.length} probed reordered the list. A reorder ` +
        'widget that cannot be operated from the keyboard fails WCAG 2.1.1 Level A outright.',
    ).toBeGreaterThanOrEqual(1);

    // ── THE MOVE ITSELF, AND FOCUS FOLLOWING THE ITEM RATHER THAN THE POSITION. This is the
    // single behavioural fact every source in the explicit-move family states, and it is what
    // makes consecutive moves possible: without it the second press moves whatever item landed
    // under the old focus, so a learner pressing the same key twice moves two different items
    // and the list scrambles under them. ──
    for (const chord of working) {
      await mountList(page);
      const before = await readOrder(page);
      await focusRow(page, 1);
      const subject = before[1];
      await page.keyboard.press(chord);
      const after = await readOrder(page);

      expect(after, `pressing a working chord left the arrangement unchanged`).not.toEqual(before);
      expect(
        [...after].sort(),
        'a move changed WHICH items are in the list rather than only their order',
      ).toEqual([...before].sort());

      const settled = await page.evaluate(() => {
        const root = document.getElementById('list').renderRoot;
        const active = root.activeElement;
        const row = active === null ? null : (active.closest?.('li.item') ?? null);
        return {
          onARow: row !== null,
          label: row === null ? null : row.querySelector('span.item-label').textContent.trim(),
          outlineWidth: active === null ? null : getComputedStyle(active).outlineWidth,
        };
      });

      expect(
        settled.onARow,
        'focus left the list when an item moved. A learner who moves an item and finds ' +
          'themselves somewhere else has lost their place and cannot make a second move.',
      ).toBe(true);
      expect(
        settled.label,
        'focus is on a different item than the one that moved. Focusing the NEW INDEX rather ' +
          'than the moved item puts focus on whatever the move displaced, so the next press ' +
          'moves the wrong row — the exact failure the identity rule exists to prevent.',
      ).toBe(subject);
      expect(
        Number.parseFloat(settled.outlineWidth),
        `the focused row reports a ${settled.outlineWidth} outline. A keyboard learner who ` +
          'cannot see where they are is not being served by a row they can reach.',
      ).toBeGreaterThanOrEqual(2);
    }

    // ── AND THE SAME MOVE BY ACTIVATING A CONTROL, WHICH IS ONE OPERATION AND NOT TWO. The
    // element's move controls call the same exported operation the key listener calls, so a
    // learner using a pointer who cannot drag and a learner using only a keyboard travel the
    // identical path — same boundary rule, same focus rule, same single announcement. This
    // asserts the OUTCOMES match rather than trusting that the paths do.
    //
    // WCAG 2.5.7 Dragging Movements is Level AA and was introduced in WCAG 2.2, so it is NOT
    // binding on this project's 2.1 gate and nothing here claims it. Its Understanding document
    // is nonetheless why the shape is worth asserting: keyboard equivalence for a dragging
    // operation does not satisfy the criterion unless the equivalent operation also provides
    // controls that can be clicked or tapped. ──
    await mountList(page);
    const beforeKey = await readOrder(page);
    await focusRow(page, 1);
    await page.keyboard.press(working[0]);
    const afterKey = await readOrder(page);

    await mountList(page);
    const beforeClick = await readOrder(page);
    const afterClick = await page.evaluate(async () => {
      const root = document.getElementById('list').renderRoot;
      const row = root.querySelectorAll('li.item')[1];
      // The FIRST control on the row, which is the same direction the sweep's first working
      // chord took — both are "move this item one place earlier".
      row.querySelector('button.move').click();
      await document.getElementById('list').updateComplete;
      return [...root.querySelectorAll('span.item-label')].map((node) => node.textContent.trim());
    });

    expect(beforeClick, 'the two runs did not start from the same arrangement').toEqual(beforeKey);
    expect(
      afterClick,
      'activating the move control and pressing the key produced DIFFERENT arrangements from ' +
        'the same starting state. They are meant to be one operation reached two ways; two ' +
        'implementations diverge the first time one of them is changed, and the divergence is ' +
        'invisible because both still work.',
    ).toEqual(afterKey);
  });

  test('refuses a move at the boundary, announces the refusal, and never wraps', async ({
    page,
  }) => {
    const observations = await sweepChords(page);
    const working = observations.filter((entry) => entry.reordered).map((entry) => entry.chord);
    expect(working.length).toBeGreaterThanOrEqual(1);

    // ── THE BOUNDARY REFUSES AND THE REFUSAL IS ANNOUNCED. `A11Y-015` requires arrow navigation
    // in a single-answer SELECTION to wrap, and its rationale gives the reason: silently doing
    // nothing at the end of a list gives a learner using a screen reader no signal that anything
    // happened. That reason is honoured here in full — the refusal IS announced — and its
    // mechanism is inverted, because wrapping a selection moves the learner's ATTENTION while
    // wrapping a reorder moves their ANSWER. The first item pressed "earlier" would land last,
    // which is the most destructive single edit available in this widget, produced by the key a
    // learner presses when they have already arrived where they were going. ──
    let refusals = 0;
    for (const chord of working) {
      // Both extremities, so whichever direction this chord travels, one of the two is a
      // boundary for it. A chord that moved an item at BOTH ends is a chord that wraps.
      for (const index of [0, QUESTION.items.length - 1]) {
        await mountList(page, { host: true });
        const before = await readOrder(page);
        await focusRow(page, index);
        await page.keyboard.press(chord);
        const after = await readOrder(page);
        const spoken = await page.evaluate(() => globalThis.__spoken);

        if (after.join(' ') === before.join(' ')) {
          refusals += 1;
          expect(
            spoken.length,
            'a refused move announced nothing, or announced more than once. A learner who ' +
              'cannot see the list and is told nothing cannot tell a refusal from a widget ' +
              'that has stopped responding; `A11Y-007` forbids two announcements in one task ' +
              'because the accessibility tree treats them as one and speaks only the last.',
          ).toBe(1);
          expect(
            /(^|\s)ordering\.[a-z.]+(\s|$)/.test(String(spoken[0])),
            `the refusal announced a catalog KEY ("${spoken[0]}") rather than a sentence`,
          ).toBe(false);
          expect(
            String(spoken[0]).trim(),
            'the refusal announced an empty string',
          ).not.toBe('');
        } else {
          // The move succeeded, so this end is not a boundary for this chord's direction. What
          // must NOT have happened is a wrap.
          expect(
            after[index],
            'an item at one end of the list moved to the other end. This is wrapping, and it ' +
              'is the single most destructive edit available here: there is no undo, and the ' +
              'learner who triggers it is by construction the one who could not see it happen.',
          ).not.toBe(before[index]);
          const travelled = Math.abs(after.indexOf(before[index]) - index);
          expect(
            travelled,
            `the item travelled ${travelled} places from a single press. A move is one place; ` +
              'a longer jump is a different operation with its own boundary question.',
          ).toBe(1);
        }
      }
    }

    expect(
      refusals,
      'no chord was refused at either extremity, which means every direction wrapped or the ' +
        'boundary was never reached. The refusal is the behaviour under test here.',
    ).toBeGreaterThanOrEqual(1);

    // ── AND A SUCCESSFUL MOVE ANNOUNCES EXACTLY ONCE TOO, so the refusal count above is not
    // being met by a widget that announces on every keystroke. ──
    await mountList(page, { host: true });
    await focusRow(page, 1);
    await page.keyboard.press(working[0]);
    const spokenOnMove = await page.evaluate(() => globalThis.__spoken);
    expect(
      spokenOnMove.length,
      'a successful move did not produce exactly one announcement',
    ).toBe(1);
  });

  test('cancels the default action of every chord it claims, and of no other', async ({ page }) => {
    // ══ THE DURABLE THREE-ENGINE KEYBOARD ASSERTION, AND THE REASON THIS FILE EXISTS RATHER
    // THAN THE PACKAGE'S OWN KEYBOARD TEST.
    //
    // Measurement out of band showed that BOTH engine-level claims in
    // `widgets/ordering/src/keys-reorder.js`'s Choice 6 are FALSE as written. The chord this
    // widget claims is NOT unclaimed by the platform: on macOS it is the page-scroll binding, on
    // all three engines, worth roughly a viewport per press. The design survives only because
    // that default is SUPPRESSIBLE and the module happens to call `preventDefault`.
    //
    // That was an incidental property of the code. It is asserted here, and it could not be
    // asserted where it was found: `widgets/ordering/vitest.config.ts` is chromium-only by
    // design, and a claim about what three engines do cannot be made by one. This package is
    // where three engines actually run, so this is the assertion's correct and only home. An
    // earlier measurement recorded that debt as owed here; this case is the payment.
    //
    // IT IS WRITTEN AS BEHAVIOUR AND NAMES NO KEY, which is also what makes it specifiable: "a
    // widget MUST cancel the default action of any chord it claims" is a sentence the specification
    // can put in normative text without fixing a technique. It is the one engine-uniform finding
    // that measurement produced, and a protocol-tier assertion can generalise this case unchanged.
    //
    // THE CONTROL IS IN THE SAME SWEEP. The candidate list is deliberately wider than any one
    // widget's answer, so the chords this widget does NOT claim are measured by the same
    // machinery in the same run. Without them "the claimed set is cancelled" would be a
    // statement about a set nothing distinguishes from everything. ══
    const observations = await sweepChords(page);

    const reordered = observations.filter((entry) => entry.reordered).map((entry) => entry.chord);
    const cancelled = observations.filter((entry) => entry.prevented).map((entry) => entry.chord);
    const untouched = observations.filter(
      (entry) => !entry.reordered && !entry.prevented,
    );

    expect(
      reordered.length,
      'no candidate chord reordered the list, so there is no claimed set to compare',
    ).toBeGreaterThanOrEqual(1);
    expect(
      untouched.length,
      `every one of the ${CANDIDATE_CHORDS.length} candidate chords was claimed by this widget, ` +
        'so this case has no control and its comparison is vacuous. A widget claiming every key ' +
        'has taken the reading-navigation keys away from the learner’s assistive technology.',
    ).toBeGreaterThanOrEqual(1);

    expect(
      [...cancelled].sort().join(', '),
      'the set of chords this widget CANCELS is not the set it ACTS ON. Cancelling a key it ' +
        'does not act on takes that key away from the platform and from the learner’s assistive ' +
        'technology. Acting on a key without cancelling it lets the platform’s own binding run ' +
        'as well — which on this pattern means the page scrolls roughly a viewport every time ' +
        'the learner moves an item, on all three engines.',
    ).toBe([...reordered].sort().join(', '));

    // ── AND THE SCROLL ITSELF, OBSERVED RATHER THAN INFERRED, WITH A CONTROL THAT PROVES THE
    // OBSERVATION WORKS. `defaultPrevented` above is the direct evidence; this is the
    // consequence a learner would actually experience, and the unclaimed key that DOES scroll is
    // what stops "the page did not move" from being true of a page that could not move. ──
    const scrollAfter = async (chord) => {
      await mountList(page, { spacer: true });
      const extent = await page.evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight,
      );
      await focusRow(page, 1);
      const before = await page.evaluate(() => window.scrollY);
      await page.keyboard.press(chord);
      // A FIXED SETTLE, WHICH IS THE RIGHT INSTRUMENT FOR A NEGATIVE ASSERTION AND NOT
      // LAZINESS. A scroll is applied off the event task and reading `scrollY` in the next
      // round trip catches the page mid-flight — measured here as a control key reporting zero
      // pixels while a standalone probe of the same key reported six hundred. There is nothing
      // to wait FOR when the expected outcome is that nothing happens, so the wait is a
      // duration; it is generous rather than tight because a short one would turn a real
      // regression into an intermittent pass.
      await page.waitForTimeout(250);
      const after = await page.evaluate(() => window.scrollY);
      return { extent, delta: after - before };
    };

    const claimed = await scrollAfter(reordered[0]);
    expect(
      claimed.extent,
      'the document could not scroll, so observing that it did not scroll proves nothing',
    ).toBeGreaterThan(1000);
    expect(
      claimed.delta,
      'the page scrolled while the learner moved an item. The chord this widget claims is the ' +
        'platform’s page-scroll binding on macOS, so a learner arranging a list would be thrown ' +
        'a screenful per move.',
    ).toBe(0);

    // THE CONTROL KEY MUST SCROLL DOWNWARD, AND THAT IS A PROPERTY OF THE PROBE RATHER THAN OF
    // THE WIDGET. Focusing a row scrolls it into view, and this widget sits at the top of the
    // harness document, so the page is at offset zero when the key is pressed — an upward key
    // has nowhere to go and would report a delta of zero for a reason that has nothing to do
    // with cancellation. The control is therefore chosen from the unclaimed set by preference
    // for a downward key rather than by position.
    const DOWNWARD_KEYS = ['PageDown', 'End', 'ArrowDown'];
    const unclaimed = new Set(untouched.map((entry) => entry.chord));
    const controlChord = DOWNWARD_KEYS.find((chord) => unclaimed.has(chord));
    expect(
      controlChord,
      `none of ${DOWNWARD_KEYS.join(', ')} was left unclaimed by this widget, so this case has ` +
        'no downward key to prove the probe can see a scroll. A widget claiming all of them ' +
        'needs a different control key here, not a deleted one.',
    ).toBeDefined();

    const control = await scrollAfter(controlChord);
    expect(
      control.delta,
      `pressing ${controlChord} — a key this widget does not claim — moved the page by ` +
        `${control.delta}px. It must move the page, or the assertion above is satisfied by a ` +
        'probe that cannot see a scroll at all.',
    ).toBeGreaterThan(0);
  });

  test('is reachable by Tab where the platform puts its controls in the tab order', async ({
    page,
  }, testInfo) => {
    await mountList(page);

    await page.keyboard.press('Tab');
    const firstStop = await page.evaluate(() => {
      const root = document.getElementById('list').renderRoot;
      const active = root.activeElement;
      return active === null
        ? null
        : { tag: `${active.localName}.${active.className}`, name: active.getAttribute('aria-label') };
    });

    // ── THE ENGINE DIFFERENCE THAT IS A PLATFORM FACT RATHER THAN A WIDGET DEFECT, ASSERTED PER
    // ENGINE RATHER THAN SKIPPED ON THE ODD ONE OUT. macOS excludes buttons, radios and
    // checkboxes from the tab sequence unless Full Keyboard Access is on, and Playwright's
    // WebKit inherits that default. The Short Answer found the same rule on its submit button
    // and the Rating on a radio; this widget finds it on every control it has, which is why the
    // consequence is worse here and is written up rather than cited.
    //
    // A SKIP WOULD LEAVE A HOLE EXACTLY WHERE THE INTERESTING BEHAVIOUR IS. Asserting the
    // measured truth means that if WebKit's default ever changes, or if chromium's stops
    // reaching the control, this case says so. Measured 2026-08-31 on all three.
    //
    // THE RULE IS MACOS'S, NOT WEBKIT'S. Linux WebKit (GitHub's runner, 2026-12-09) puts the
    // controls in the tab order like the other engines, so the no-stop branch is for WebKit
    // on macOS only. ──
    if (testInfo.project.name === 'webkit' && process.platform === 'darwin') {
      expect(
        firstStop,
        'WebKit reached a control by Tab, which its platform default does not do. That is a ' +
          'BETTER outcome than the one recorded here — update this case and the measurement in ' +
          'its comment rather than deleting the branch.',
      ).toBeNull();
    } else {
      expect(
        firstStop === null ? null : firstStop.tag,
        `one Tab from a cold page load did not reach a move control on ${testInfo.project.name}`,
      ).toBe('button.move');
      expect(
        firstStop.name,
        'the first control reached by Tab carries no accessible name, so a learner arriving ' +
          'there is told nothing about what it does or which item it acts on',
      ).toBeTruthy();
    }
  });

  test('renders no live region of its own, through the real deployment shape', async ({ page }) => {
    // ── THE THIRD AND OUTERMOST LAYER OF THE `A11Y-005` PROHIBITION. The other two are a source
    // scan (`widgets/ordering/test/no-live-region.test.js`), which is defeated by a region
    // composed from a variable or set through `setAttribute`, and a vitest DOM query, which sees
    // the widget through that runner's own document. THIS one sees it through the real
    // deployment shape — the built module, served over HTTP, loaded through an import map.
    //
    // AND THIS WIDGET IS THE ONE WHERE THE PROHIBITION IS HARDEST TO KEEP. Every move and every
    // refusal produces a sentence a learner needs to hear, which is exactly what a
    // `role="status"` is for; it works perfectly on the page somebody tests it on; and it is a
    // conformance violation, because two live regions on a page is two readers racing to speak
    // and the one the host owns is the one that sequences correctly. The announcement goes
    // through the granted service and nowhere else — which the announcement cases above measure
    // from the other side. ──
    const observations = await sweepChords(page);
    const working = observations.filter((entry) => entry.reordered).map((entry) => entry.chord);

    const documents = [
      ['the unarranged question', async () => mountList(page, { host: true })],
      [
        'a moved arrangement',
        async () => {
          await mountList(page, { host: true });
          await focusRow(page, 1);
          await page.keyboard.press(working[0]);
        },
      ],
      [
        'a refused move at the boundary',
        async () => {
          await mountList(page, { host: true });
          await focusRow(page, 0);
          await page.keyboard.press(working[0]);
        },
      ],
      [
        'the submitted arrangement',
        async () => {
          await mountList(page, { host: true });
          await page.evaluate(() => {
            document.getElementById('list').renderRoot.querySelector('button.submit').click();
          });
        },
      ],
      ['the too-few-items notice', async () => mountList(page, { config: TOO_FEW_ITEMS })],
    ];

    for (const [name, build] of documents) {
      await build();
      const regions = await page.evaluate(() => {
        const root = document.getElementById('list').renderRoot;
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
});
