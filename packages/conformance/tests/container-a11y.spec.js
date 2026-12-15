// The rendered Container, in three real browser engines — and the backstop nothing in this
// repository had made.
//
// ── THIS FILE IS THE SL-2 CLAIM. `widgets/container/test/browser/hidden-step.test.js` IS NOT ──
//
// The design contract files SL-2 as a **backstop** in those words: "A browser spec on Chromium,
// Firefox and WebKit must show that a non-current child is (a) absent from the accessibility
// tree and (b) unreachable by Tab." An earlier spec asserted the consequence on ONE engine and
// said so at the top of its own file, in `styles.css`, in the widget's header, and in its
// summary's coverage block as `human_judgment: true` — because every one of this repository's
// Vitest browser projects is Chromium-only by configuration, and a backstop discharged on one
// engine is a backstop still owed.
//
// This package is the artifact that runs on three. So the claim is made here, and the Chromium
// tier next door is now corroboration rather than evidence.
//
// ── WHAT AN EARLIER SPEC MEASURED THAT THIS FILE INHERITS RATHER THAN REDISCOVERS ──
//
// `visibility: hidden` IS NOT A DISCRIMINATING COUNTERFACTUAL and is not used as one here. ARIA
// removes a `visibility: hidden` subtree from the accessibility tree and from sequential focus
// navigation exactly as `display: none` does, so a check that passes under one passes under the
// other and proves nothing about which mechanism is in force. The two discriminators are
// `opacity: 0` and an off-screen position — under both the child is still in the tree — and both
// are asserted below as anti-vacuity controls. What separates `visibility: hidden` from
// `display: none` is LAYOUT, not accessibility: the box still takes its space, so five steps
// would reserve five steps' worth of blank page. That is asserted too, in the overflow case,
// because it is the property that actually decides between them.
//
// ── THE WIDGET IS SERVED AND NEVER IMPORTED (CONF-02) ──
//
// `.dependency-cruiser.cjs` forbids this package an import edge to the implementation tier, and
// that prohibition is the reason the suite is worth anything: a suite that imported what it
// graded could not fail an implementation that was wrong. So this file starts the package's OWN
// listener, points it at the container's built distribution on disk, and drives a browser at it.
// Reading bytes and handing them to a browser is not an import edge.
//
// ── THE CHILDREN ARE THE SUITE'S OWN, AND THEY ARE THE ONES `src/assertions/container.js` USES ──
//
// `fixtures/container-children/` rather than a leaf class declared in this file. Two reasons.
// A leaf written here would be a SECOND definition of the thing the container tier already
// slots, and the day the two drifted this spec would be grading an arrangement the shippable
// assertion never produces. And they are served over HTTP through the same host-owned
// registration path a widget under test takes, which is the arrangement a real host uses.
//
// ── WHAT A GREEN RUN ESTABLISHES, AND WHAT IT DOES NOT ──
//
// PRODUCED HERE: the automated tier (an accessibility engine's rule set) and the DOM layer —
// what is in the accessibility tree, what the tab order contains, what the layout does at 320px
// — on three engines, against the built module served over HTTP.
//
// NOT PRODUCED HERE: the SPEECH layer. Nothing in this project verifies what a screen reader
// actually announces. That item has been recorded as blocked pending access in three
// consecutive phases and it is not closed by this file. `A11Y-021` is the requirement that makes
// saying so an obligation rather than a courtesy.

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
 * rule draws; the five sibling a11y specs name their widgets' distributions the same way.
 */
const CONTAINER_MODULE = resolve(
  HERE,
  '../../../widgets/container/dist/webnubs-widget-container.js',
);

/** Whether the widget has been built in this checkout. */
const CONTAINER_BUILT = existsSync(CONTAINER_MODULE);

/**
 * The variable that turns a missing build from a skip into a failure.
 *
 * A SKIP IS A HOLE, SO IT IS CLOSED FROM THE OTHER SIDE. A third party running
 * `npx @webnubs/conformance ./their-widget.js` has this package's published files and no
 * `widgets/` directory above them, so this spec skips for them: it grades our reference
 * container and not theirs. The repository's own `pnpm conformance` sets the variable, and under
 * it a forgotten build fails rather than removing the gate.
 *
 * THE FLAG WAS SET BEFORE THIS FILE EXISTED. An earlier commit put `WEBNUBS_REQUIRE_CONTAINER_WIDGET=1`
 * on the root `conformance` script ahead of the spec that reads it, so between that commit and this
 * one the flag was live and inert. This file is the other half of that pair.
 *
 * THE THROW IS AT MODULE LEVEL RATHER THAN INSIDE A HOOK, and the placement is the point: a
 * `beforeAll` that throws reports failed TESTS, which a reader can mistake for a widget defect,
 * while this reports a failed FILE with the build command in the message.
 */
const REQUIRE_CONTAINER_ENV = 'WEBNUBS_REQUIRE_CONTAINER_WIDGET';

if (process.env[REQUIRE_CONTAINER_ENV] === '1' && !CONTAINER_BUILT) {
  throw new Error(
    `${REQUIRE_CONTAINER_ENV}=1 was set and there is no built container module at ` +
      `${CONTAINER_MODULE}. Run \`pnpm --filter @webnubs/widget-container build\` first; ` +
      'skipping this gate would report success for a check that did not run.',
  );
}

/** The suite's own leaf children, as the harness serves them. Never a widget from `widgets/`. */
const CHILD_MODULE = '/fixtures/container-children/declining-focus/index.js';

/**
 * The accessible names the two children's own controls carry.
 *
 * ONE PER CHILD, DISTINCT, AND SET ON THE ELEMENT BEFORE IT CONNECTS. Every assertion below asks
 * whether a NAME is in the tree or in the tab order, so two children sharing one name would make
 * "the hidden child is absent" satisfiable by the visible one.
 */
const CURRENT = 'answer for the warm-up';
const HIDDEN = 'answer for the real question';

/**
 * A long authored slot label, from a fixture catalog rather than from the shipped one.
 *
 * ── WHY IT IS THE SLOT LABEL AND NOT THE CHROME, WHICH IS A LIMIT AND IS STATED AS ONE ──
 *
 * The E2 backstop asks for "an authored slot label from a locale catalog roughly three times the
 * English length". The label is AUTHORED — it arrives on the container's own pushed slot list and
 * is the one unbounded string in the band — so it is fully controllable from here and is what the
 * long-text case below drives.
 *
 * The container's OWN chrome strings — `Previous step`, `Next step`, `Step {n} of {total}`,
 * `Locked` — come from a catalog compiled into the bundle, and the bundle ships `en` only. There
 * is no locale this spec can select from outside to make them long, and editing the shipped
 * catalog is what the plan forbids. So the chrome's long-text behaviour is NOT asserted here. It
 * is not unasserted in general: `styles.css` gives every one of those elements `overflow-wrap:
 * anywhere`, no fixed block size, and `min-inline-size`/`min-block-size` rather than a size, and
 * the wrapping half of that is exercised below by the long label passing through the same band.
 * What is not exercised is a long `Previous step`. Recorded rather than smoothed over.
 *
 * German for "the question about the preparation of tea in the traditional manner", padded to
 * roughly three times the English label's length, and carrying two compound words a break
 * opportunity cannot fall inside — which is the shape that actually breaks a layout.
 */
const LONG_LOCALE_CATALOG = Object.freeze({
  'slot.label.en': 'The real question',
  'slot.label.de':
    'Die Verständigungsfrage zur Teezubereitungsreihenfolge nach überlieferter ' +
    'Handwerksmethode und Aufgussdauerbestimmung',
});

/** The narrow viewport every layout case is measured at. UI-SPEC's own figure. */
const NARROW = Object.freeze({ width: 320, height: 640 });

/** The interactive target floor the two step controls may never fall below. */
const TARGET_MIN = 44;

/** @type {{url: string, close: () => Promise<void>} | null} */
let harness = null;

test.beforeAll(async () => {
  if (!CONTAINER_BUILT) return;
  // PORT ZERO. Three engines run as three projects and this file may run in more than one
  // worker at a time; a fixed port would make the second one fail to bind, or worse, reach the
  // first one's listener.
  harness = await startServer({ port: 0, widget: CONTAINER_MODULE });
});

test.afterAll(async () => {
  await harness?.close();
  harness = null;
});

test.beforeEach(() => {
  test.skip(
    !CONTAINER_BUILT,
    `there is no built container module at ${CONTAINER_MODULE}. This spec grades this ` +
      'project’s own container, so it is absent rather than failing for anybody who does ' +
      `not have one. Set ${REQUIRE_CONTAINER_ENV}=1 to make the absence a failure.`,
  );
});

/**
 * Load the harness page and mount the container with the suite's own children in its slots.
 *
 * THE ELEMENT IS APPENDED TO THE MOUNT POINT AND NOTHING ELSE IS BUILT. The served
 * `src/harness.html` carries the landmark and the level-one heading itself (D-06, UI-SPEC H-1),
 * so constructing a second pair here would nest a landmark inside a landmark and give the
 * document two level-one headings — findings on a widget nobody edited.
 * `tests/harness-negative-control.spec.js` is what proves the page contributes nothing of its
 * own.
 *
 * THE SLOT LIST IS PUSHED AS A PROPERTY, WHICH IS THE REFERENCE HOST'S SHAPE AND NOT A
 * SPECIFIED ONE. Nothing in `09-container.md` says how a container learns what slots it holds;
 * this file grades THIS container, so it uses this container's shape, and the shippable
 * assertion in `src/assertions/container.js` is told the shape by its caller precisely so that
 * it never has to.
 *
 * @param {import('@playwright/test').Page} page
 * @param {object} [options]
 * @param {Array<{slotId: string, label: string}>} [options.slots]
 * @param {number} [options.currentStep]
 * @param {Record<string, boolean>|null} [options.availability]
 * @param {'none'|'tall'|'wide'} [options.oversized] Which oversized child to slot, if any.
 */
async function mountContainer(
  page,
  { slots, currentStep = 0, availability = null, oversized = 'none' } = {},
) {
  const places = slots ?? [
    { slotId: 'warm-up', slotLabel: 'Warm up' },
    { slotId: 'finale', slotLabel: LONG_LOCALE_CATALOG['slot.label.en'] },
  ];

  await page.goto(`${harness.url}/harness.html`);

  await page.evaluate(
    async ({ childUrl, authored, at, gating, oversize, names }) => {
      const namespace = await import(globalThis.__webnubs.widgetUrl);
      if (customElements.get(namespace.suggestedTagName) === undefined) {
        customElements.define(namespace.suggestedTagName, namespace.WidgetClass);
      }

      const child = await import(childUrl);
      if (customElements.get(child.suggestedTagName) === undefined) {
        customElements.define(child.suggestedTagName, child.WidgetClass);
      }

      const element = document.createElement(namespace.suggestedTagName);
      element.id = 'container';
      element.contentInstanceId = 'a11y-document';
      element.widgetId = 'a11y-container';
      element.contentLanguage = 'en';
      element.reducedMotion = false;
      element.contrast = 'no-preference';
      element.slots = authored.map((place) => ({ slotId: place.slotId, label: place.slotLabel }));
      if (gating !== null) element.slotAvailability = gating;
      window.__webnubs.mount.append(element);

      // THE CHILDREN GO IN THE CONTAINER'S LIGHT DOM AND ARE ASSIGNED BY `slot`, which is what
      // CONTAINER-004 puts on the host. Their labels are set before connection so each child's
      // own control carries a distinct accessible name — every assertion below asks about a
      // NAME, and two children sharing one would make an absence satisfiable by the wrong one.
      for (const [index, place] of authored.entries()) {
        const leaf = document.createElement(child.suggestedTagName);
        leaf.label = names[index] ?? `answer ${index + 1}`;
        leaf.contentInstanceId = 'a11y-document';
        leaf.widgetId = `a11y-child-${index}`;
        leaf.slot = place.slotId;
        leaf.dataset.leaf = String(index);
        element.append(leaf);
      }

      // THE OVERSIZED CHILD, WHEN ONE IS ASKED FOR. A plain block in the LIGHT DOM of the
      // current step's slot, beside the leaf, because the property under test is what the
      // CONTAINER'S slot region does with something bigger than it — not what a widget does
      // with its own content.
      if (oversize !== 'none') {
        const block = document.createElement('div');
        block.id = 'oversized';
        block.textContent = 'oversized';
        block.style.background = '#000000';
        block.style.color = '#ffffff';
        if (oversize === 'tall') block.style.blockSize = '2400px';
        if (oversize === 'wide') block.style.inlineSize = '900px';
        block.slot = authored[at].slotId;
        element.append(block);
      }

      await element.updateComplete;

      if (at !== 0) {
        // Driven through the container's own control rather than by writing its state, because
        // the state is internal by design (SQ-2) and a test that reached for it would be
        // asserting against an arrangement no learner can produce.
        const next = [...element.renderRoot.querySelectorAll('button')].at(-1);
        for (let step = 0; step < at; step += 1) next.click();
        await element.updateComplete;
      }
    },
    {
      childUrl: CHILD_MODULE,
      authored: places,
      at: currentStep,
      gating: availability,
      oversize: oversized,
      names: [CURRENT, HIDDEN],
    },
  );

  // ── ANTI-VACUITY, AND IT IS THE FIRST THING RATHER THAN THE LAST. Every assertion in every
  // case below is satisfied by a page on which nothing rendered: no violations, nothing in the
  // tree to be absent from, nothing in the tab order, no box to measure. This runs inside the
  // mount helper so that no case can reach an assertion without having passed it. ──
  await expect(page.locator('#container')).toBeAttached();
  const rendered = await page.evaluate(() => {
    const root = window.__webnubs.mount.querySelector('#container').renderRoot;
    return {
      band: root.querySelector('.band') !== null,
      heading: root.querySelector('.step-heading') !== null,
      region: root.querySelector('.slot-region') !== null,
      steps: root.querySelectorAll('.step').length,
      hidden: root.querySelectorAll('.step.is-hidden').length,
      controls: root.querySelectorAll('button.step-control').length,
      leaves: window.__webnubs.mount.querySelectorAll('[data-leaf]').length,
    };
  });

  expect(rendered.band, 'the container mounted but rendered no chrome band').toBe(true);
  expect(rendered.heading, 'the container mounted but rendered no step heading').toBe(true);
  expect(rendered.region, 'the container mounted but rendered no slot region').toBe(true);
  expect(rendered.steps, 'the container rendered no step per authored slot').toBe(places.length);
  expect(
    rendered.leaves,
    'the suite’s own children were not slotted, so nothing below is about a populated ' +
      'container',
  ).toBe(places.length);
  if (places.length > 1) {
    expect(
      rendered.hidden,
      'every step but one must be hidden (SL-1); a container showing all of them makes the ' +
        'absence assertions below meaningless',
    ).toBe(places.length - 1);
    expect(rendered.controls, 'the container rendered no step controls').toBe(2);
  }
}

/**
 * The document's accessibility tree, as the ARIA computation renders it.
 *
 * ── AND NOT `getByRole(...).count()`, WHICH IS THE INSTRUMENT THIS FILE STARTED WITH AND HAD
 * ── TO ABANDON. THE MEASUREMENT IS RECORDED BECAUSE THE NEXT PERSON WILL REACH FOR IT TOO ──
 *
 * A role selector is a SELECTOR. Measured 2026-09-01 against the arrangement below: the hidden
 * child's control matched `getByRole('button', { name })` on **WebKit** and did not on Chromium
 * or Firefox — while every browser-side fact about it was identical on all three, and said it
 * was not rendered at all: the container's wrapper computed `display: none`, the child's own
 * `checkVisibility()` answered `false`, and both the child and its button reported a
 * zero-by-zero box. Playwright's own `isVisible()` agreed on WebKit; only the role-selector
 * COUNT disagreed. So a `getByRole` count is a question about what a locator matches and not
 * about what is in the accessibility tree, and using it here would have published a
 * cross-engine finding against this widget that the widget had not earned.
 *
 * `ariaSnapshot()` IS THE ARIA COMPUTATION, and it answered identically on all three engines —
 * byte-for-byte, including the omission under test. It is also the same KIND of instrument as
 * the axe-core tier next door (an ARIA computation over the live DOM) rather than a second
 * invention, which is what makes the two tiers in this file corroborate rather than merely
 * coexist.
 *
 * IT IS ALSO STRICTLY STRONGER THAN THE PER-ROLE LOOP IT REPLACES. The old form asked whether a
 * name appeared under each of six roles somebody had thought to list. This is the WHOLE tree, so
 * a name reaching a seventh role — the second hazard research names, a hidden child's text
 * leaking into a visible element's accessible name — fails here without anybody having listed
 * that role in advance. And a failure prints the tree, so it names what it found.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<string>}
 */
function ariaTree(page) {
  return page.locator('body').ariaSnapshot();
}

/**
 * The chords that might advance sequential focus on some engine on some platform.
 *
 * A SEARCH SPACE AND NOT AN ASSERTION, on `ordering-a11y.spec.js`'s discipline: no case below
 * names a chord, and the one that gets used is whichever is MEASURED to reach a button on the
 * engine actually running.
 */
const TAB_CHORDS = Object.freeze(['Tab', 'Alt+Tab']);

/**
 * Which chord advances sequential focus onto a BUTTON on this engine.
 *
 * ── WHY THIS IS DISCOVERED RATHER THAN WRITTEN DOWN, AND THE MEASUREMENT THAT FORCED IT ──
 *
 * Measured 2026-09-01, on a control document of two buttons and one text field, from the first
 * button, four presses:
 *
 *   | engine   | `Tab`                              | `Alt+Tab`                 |
 *   |----------|------------------------------------|---------------------------|
 *   | chromium | `b, c, BODY, a` — reaches buttons  | —                         |
 *   | firefox  | `b, c, c, c` — reaches buttons     | —                         |
 *   | webkit   | `c, BODY, c, BODY` — SKIPS BUTTONS | `b, c, BODY, a` — reaches |
 *
 * macOS restricts `Tab` to text fields and lists unless full keyboard access is on, and WebKit
 * honours the platform. `Alt+Tab` is macOS's own "reach every control" chord, and Playwright's
 * WebKit honours that too.
 *
 * THE ALTERNATIVE WAS A VACUOUS PASS, WHICH IS WHY THIS IS NOT A CONVENIENCE. Under plain `Tab`
 * on WebKit NO button is in the sequence — so "the hidden child's control is unreachable by Tab"
 * would have been true of the current step's control as well, and the assertion would have
 * passed on an engine where it could not fail. That is the exact shape of finding this whole
 * file exists to prevent, met on the way to making it.
 *
 * @param {import('@playwright/test').Page} page A page already on the harness document.
 * @returns {Promise<string|null>} The chord, or `null` when none of them reaches a button.
 */
async function discoverTabChord(page) {
  await page.evaluate(() => {
    const strip = document.createElement('div');
    strip.id = 'chord-probe';
    for (const name of ['probe-one', 'probe-two']) {
      const button = document.createElement('button');
      button.type = 'button';
      button.id = name;
      button.textContent = name;
      strip.append(button);
    }
    document.body.prepend(strip);
  });

  let found = null;
  for (const chord of TAB_CHORDS) {
    await page.locator('#probe-one').focus();
    await page.keyboard.press(chord);
    const landed = await page.evaluate(() => document.activeElement?.id ?? 'BODY');
    if (landed === 'probe-two') {
      found = chord;
      break;
    }
  }

  await page.evaluate(() => document.getElementById('chord-probe')?.remove());
  return found;
}

/**
 * Press the discovered chord from a known anchor and record EVERY element that receives focus.
 *
 * A LIST, NOT A PREDICATE. The claim is that the hidden child's control is absent from a
 * SEQUENCE a reader can see, rather than absent from an assertion that would read the same if
 * the walk had stopped after one press. The walk always runs its full budget and the whole
 * record is what the expectation is written against.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} chord
 * @param {number} [presses]
 * @returns {Promise<string[]>}
 */
async function tabWalk(page, chord, presses = 8) {
  await page.evaluate(() => {
    const anchor = document.createElement('button');
    anchor.type = 'button';
    anchor.id = 'walk-anchor';
    anchor.textContent = 'walk anchor';
    document.body.prepend(anchor);
    anchor.focus();
  });

  const seen = [];
  for (let press = 0; press < presses; press += 1) {
    await page.keyboard.press(chord);
    seen.push(
      await page.evaluate(() => {
        let node = document.activeElement;
        let guard = 0;
        while (node?.shadowRoot?.activeElement != null && guard < 32) {
          node = node.shadowRoot.activeElement;
          guard += 1;
        }
        if (node === null || node === document.body) return 'BODY';
        return String(node.textContent ?? '').trim();
      }),
    );
  }

  await page.evaluate(() => document.getElementById('walk-anchor')?.remove());
  return seen;
}

/**
 * Run the engine and reduce the result to what the assertions need.
 *
 * No tag filter. Restricting to a tag set narrows what can fail, and a gate that runs fewer
 * rules than it could is a gate somebody has already negotiated with (D-06).
 *
 * @param {import('@playwright/test').Page} page
 */
async function analyse(page) {
  const result = await new AxeBuilder({ page }).analyze();
  return {
    violations: result.violations,
    passedNodes: result.passes.reduce((total, rule) => total + rule.nodes.length, 0),
    inaccessible: result.incomplete.map((rule) => rule.id),
  };
}

/** Every violation as a rule identifier and the selectors it fired on. */
const describeViolations = (violations) =>
  violations
    .map(
      (rule) => `${rule.id}: ${rule.nodes.map((node) => JSON.stringify(node.target)).join(', ')}`,
    )
    .join('\n') || '(none)';

/**
 * The floor on nodes an analysis inspected.
 *
 * MEASURED FROM THIS WIDGET RATHER THAN COPIED FROM ANY SIBLING. This widget's own rendered
 * surface is small — a band with a heading and a status line, a slot region, and two buttons —
 * plus whatever its children render, which here is one button each. Measured 2026-09-01 against
 * the built module on the served harness page, through the same helper the assertions use, and
 * IDENTICAL ON ALL THREE ENGINES, which is itself worth recording: the counts below are not an
 * average and no engine needed a carve-out.
 *
 *   | Document                                  | chromium | firefox | webkit |
 *   |-------------------------------------------|---------:|--------:|-------:|
 *   | the container's own Empty state            |       25 |      25 |     25 |
 *   | one step, populated (neither control)      |   **44** |  **44** | **44** |
 *   | two steps, populated (one hidden)          |   **53** |  **53** | **53** |
 *   | two steps, the current one locked          |   **55** |  **55** | **55** |
 *
 * THE LOWEST HEALTHY DOCUMENT IS THE SINGLE-STEP ONE AT 44, NOT THE POPULATED ONE AT 53, and
 * that is SQ-5 rather than an accident: a one-step container has no ends, so it renders NEITHER
 * control and nine nodes leave the tree. A floor set against 53 would fail the moment an author
 * published a container with one step in it.
 *
 * THIRTY-FIVE, and the argument is the window. The usable window is (25, 44], nineteen wide.
 * Its exact midpoint is 34.5, and 35 is that midpoint rounded UP — the direction that avoids
 * colliding with any sibling's floor, since 30, 38, 45, 46 and 55 are taken and two widgets
 * sharing a floor is the warning sign Pitfall 6 names. It clears the degenerate document by 10
 * and sits 9 below the lowest healthy one, which is what refusing to prefer either failure mode
 * looks like: a floor near 44 turns an engine's rule set moving into a red widget, and one near
 * 25 stops discriminating against the notice.
 *
 * BOTH BOUNDS ARE STATED AND THE LOWER ONE IS ASSERTED: a dedicated case runs the Empty state
 * through the same helper and requires it to fall UNDER this number, so the floor cannot go
 * decorative unnoticed.
 */
const PASSED_NODE_FLOOR = 35;

test.describe('a non-current step is genuinely hidden — the SL-2 backstop, on three engines', () => {
  // TWO FACTS, TWO TESTS, BECAUSE THEY FAIL INDEPENDENTLY. A step absent from the accessibility
  // tree but still in the tab order is a keyboard trap with no visible cause: a learner tabs
  // forward and lands inside a question they cannot see, and their screen reader has nothing to
  // say about where they are. A step in the tree but out of the tab order is a different defect
  // with a different cause. One test with two expectations would report them as one thing.

  test('the non-current child is absent from the accessibility tree', async ({
    page,
  }, testInfo) => {
    await mountContainer(page);

    const tree = await ariaTree(page);
    const where = `[${testInfo.project.name}]`;

    // ── THE CURRENT STEP'S CHILD IS IN THE TREE, WHICH IS WHAT MAKES THE NEXT LINE MEAN
    // SOMETHING. Without it, a page that rendered nothing at all would satisfy the absence. ──
    expect(
      tree,
      `${where} the current step's child is not in the accessibility tree, so the absence below ` +
        `would be satisfied by a page that rendered nothing. Tree:\n${tree}`,
    ).toContain(`button "${CURRENT}"`);

    // ── AND THE NON-CURRENT STEP'S CHILD IS NOT, ANYWHERE IN THE TREE, UNDER ANY ROLE. That
    // covers both hazards research names in one line: the child's own control has no node, and
    // its text reaches no other element's accessible name either — the project forbids
    // cross-root IDREFs (A11Y-001), and "forbids" is why it is asserted rather than reasoned
    // about. A substring search over the whole tree needs nobody to have listed the roles. ──
    expect(
      tree,
      `${where} a step the learner cannot see is in the accessibility tree. Tree:\n${tree}`,
    ).not.toContain(HIDDEN);

    // ── AND IT IS STILL THERE. The two facts are pinned apart here rather than conflated,
    // because the trap is code that infers visibility from presence: a host's aggregation still
    // counts this child in its denominator and CONTAINER-021 still tells it its own
    // availability, both of which require it to exist. Hidden from assistive technology is not
    // removed. ──
    const child = await page.evaluate(() => {
      const leaf = window.__webnubs.mount.querySelector('[data-leaf="1"]');
      return {
        connected: leaf !== null && leaf.isConnected,
        insideContainer: window.__webnubs.mount.querySelector('#container').contains(leaf),
        controlText: leaf?.shadowRoot?.querySelector('button')?.textContent ?? null,
      };
    });
    expect(child.connected, `[${testInfo.project.name}] the hidden child left the document`).toBe(
      true,
    );
    expect(child.insideContainer).toBe(true);
    expect(child.controlText).toBe(HIDDEN);

    // ── THE MECHANISM IS `display: none` ON THE CONTAINER'S OWN WRAPPER, AND NOTHING ON THE
    // CHILD (SL-2, CS-2). Read off computed style rather than off a class name, so a stylesheet
    // that stopped applying the rule fails here instead of passing on a class. ──
    const mechanism = await page.evaluate(() => {
      const wrapper = [
        ...window.__webnubs.mount.querySelector('#container').renderRoot.querySelectorAll('.step'),
      ][1];
      const leaf = window.__webnubs.mount.querySelector('[data-leaf="1"]');
      return {
        wrapperDisplay: getComputedStyle(wrapper).display,
        childHidden: leaf.hasAttribute('hidden'),
        childInert: leaf.hasAttribute('inert'),
        childStyle: leaf.getAttribute('style'),
        childAriaHidden: leaf.getAttribute('aria-hidden'),
      };
    });
    expect(mechanism.wrapperDisplay).toBe('none');
    expect(mechanism.childHidden, 'the container set `hidden` on a child (CS-2)').toBe(false);
    expect(mechanism.childInert, 'the container set `inert` on a child (CS-2)').toBe(false);
    expect(mechanism.childStyle, 'the container set a style on a child (CS-2)').toBeNull();
    expect(mechanism.childAriaHidden, 'the container set aria-hidden on a child (CS-2)').toBeNull();
  });

  test('the absence is the mechanism, not the arrangement — opacity and off-screen both keep the child in the tree', async ({
    page,
  }, testInfo) => {
    // THE ANTI-VACUITY CONTROL, AND IT IS WHAT MAKES THE CASE ABOVE A MEASUREMENT. An absence
    // that held under every alternative hiding technique would be an absence this file was not
    // measuring. Both discriminators below were measured on Chromium; this is
    // the first time either has been asked of Firefox or WebKit.
    await mountContainer(page);
    const where = `[${testInfo.project.name}]`;
    expect(await ariaTree(page)).not.toContain(HIDDEN);

    const showWith = async (declarations) =>
      page.evaluate((css) => {
        const wrapper = [
          ...window.__webnubs.mount
            .querySelector('#container')
            .renderRoot.querySelectorAll('.step'),
        ][1];
        wrapper.removeAttribute('style');
        for (const [property, value] of Object.entries(css)) wrapper.style[property] = value;
      }, declarations);

    // `opacity: 0` HIDES NOTHING. `styles.css` entry 4 says so in those words.
    await showWith({ display: 'block', opacity: '0' });
    expect(
      await ariaTree(page),
      `${where} opacity: 0 removed the child from the tree, so the absence asserted above is ` +
        'not evidence about display: none',
    ).toContain(HIDDEN);

    // SO DOES AN OFF-SCREEN POSITION — the same failure with extra machinery.
    await showWith({ display: 'block', position: 'absolute', left: '-9999px' });
    expect(
      await ariaTree(page),
      `${where} an off-screen position removed the child from the tree`,
    ).toContain(HIDDEN);

    // AND RESTORING THE MECHANISM RESTORES THE ABSENCE, so the two readings above are about the
    // mechanism rather than about something that changed once and stayed changed.
    await page.evaluate(() => {
      [
        ...window.__webnubs.mount.querySelector('#container').renderRoot.querySelectorAll('.step'),
      ][1].removeAttribute('style');
    });
    expect(await ariaTree(page)).not.toContain(HIDDEN);
  });

  test('the non-current child is unreachable by Tab', async ({ page }, testInfo) => {
    await page.goto(`${harness.url}/harness.html`);

    // ── THE CHORD IS DISCOVERED BEFORE THE CONTAINER IS MOUNTED, ON A CONTROL DOCUMENT THIS
    // FILE OWNS. `discoverTabChord` carries the measurement and the reason; the short version is
    // that macOS restricts plain `Tab` to text fields, so on WebKit the whole assertion below
    // would otherwise have passed over a sequence containing no button at all. A vacuous pass on
    // one engine out of three is the failure this file exists to find, not one to commit. ──
    const chord = await discoverTabChord(page);
    expect(
      chord,
      `[${testInfo.project.name}] no chord in ${JSON.stringify(TAB_CHORDS)} moved focus from ` +
        'one button to the next on a control document of two buttons. Sequential focus cannot ' +
        'be observed on this engine at all, so the tab-order half of SL-2 is NOT discharged ' +
        'here — and it is reported as a failure rather than skipped, because a skip is a hole.',
    ).not.toBeNull();
    testInfo.annotations.push({ type: 'tab-chord', description: chord });

    await mountContainer(page);

    const walk = await tabWalk(page, chord);

    // ── THE PROPERTY, STATED FIRST AND SEPARATELY FROM THE SEQUENCE, so an edit to the exact
    // ordering below cannot quietly drop the thing this test is for. ──
    expect(
      walk,
      `[${testInfo.project.name}] the tab sequence reached a step the learner cannot see. ` +
        `Recorded: ${JSON.stringify(walk)}`,
    ).not.toContain(HIDDEN);
    expect(
      walk,
      `[${testInfo.project.name}] the tab sequence never reached the CURRENT step's child, so ` +
        `the absence above is about a walk that found nothing. Recorded: ${JSON.stringify(walk)}`,
    ).toContain(CURRENT);

    // ── THE CONTAINER'S OWN TWO CONTROLS ARE THERE, which is KB-1: each is an independent stop
    // and the step heading is not, because it carries `tabindex="-1"` and is reachable only
    // programmatically (FD-3). Without this line the two assertions above would hold over a
    // walk that had found one element and stopped. ──
    for (const stop of ['Previous step', 'Next step']) {
      expect(
        walk,
        `[${testInfo.project.name}] the tab sequence never reached "${stop}". ` +
          `Recorded: ${JSON.stringify(walk)}`,
      ).toContain(stop);
    }

    // ── AND NOTHING ELSE APPEARS AT ALL, which is the absence stated over the WHOLE walk rather
    // than over one name. A SUBSET assertion and deliberately not a set equality: the three
    // engines disagree about what happens when a walk runs off the end of the document —
    // Chromium and WebKit wrap back through the page, Firefox moves focus into the browser's own
    // chrome where nothing on the page can observe it, so the recorded walk simply repeats its
    // last stop. That is the engine's business and not this widget's, and pinning it would fail
    // Firefox for behaving like Firefox. What IS this widget's business is that no stop outside
    // this set ever appears, and a hidden child's control appearing would break that line. ──
    const permitted = new Set(['BODY', 'walk anchor', CURRENT, 'Previous step', 'Next step']);
    const strangers = [...new Set(walk)].filter((stop) => !permitted.has(stop));
    expect(
      strangers,
      `[${testInfo.project.name}] the tab sequence reached something outside the container's ` +
        `own controls and its current step. Recorded: ${JSON.stringify(walk)}`,
    ).toEqual([]);

    // ── AND THE COUNTERFACTUAL, IN THE SAME TEST, BECAUSE AN ABSENCE THAT COULD NOT BECOME A
    // PRESENCE IS NOT A MEASUREMENT. Showing the hidden step puts its control into the walk on
    // every engine; if this line ever stopped holding, the assertion above would have become a
    // statement about a walk that reaches nothing rather than about what the container hides. ──
    await page.evaluate(() => {
      [
        ...window.__webnubs.mount.querySelector('#container').renderRoot.querySelectorAll('.step'),
      ][1].style.display = 'block';
    });
    const shown = await tabWalk(page, chord);
    expect(
      shown,
      `[${testInfo.project.name}] revealing the hidden step did NOT put its control into the ` +
        `tab sequence, so the absence asserted above is not evidence. Recorded: ` +
        `${JSON.stringify(shown)}`,
    ).toContain(HIDDEN);
  });
});

test.describe('the container under an accessibility engine, in four states', () => {
  // FOUR DOCUMENTS RATHER THAN ONE, because they render different markup and a single analysis
  // of the populated state would say nothing about the three the learner also reaches.

  test('populated, with a hidden step beside the current one', async ({ page }, testInfo) => {
    await mountContainer(page);
    const analysis = await analyse(page);

    expect(
      describeViolations(analysis.violations),
      `[${testInfo.project.name}] the populated container has accessibility violations`,
    ).toBe('(none)');
    expect(
      analysis.passedNodes,
      `[${testInfo.project.name}] the analysis inspected ${analysis.passedNodes} nodes, under ` +
        `the floor of ${PASSED_NODE_FLOOR}; a clean result over a document nobody rendered is ` +
        'not a clean document',
    ).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);
  });

  test('a single step, which renders neither control', async ({ page }, testInfo) => {
    await mountContainer(page, { slots: [{ slotId: 'only', slotLabel: 'The only question' }] });
    const analysis = await analyse(page);

    expect(
      describeViolations(analysis.violations),
      `[${testInfo.project.name}] the single-step container has accessibility violations`,
    ).toBe('(none)');
    expect(analysis.passedNodes).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);

    // SQ-5 in the same breath, because it is what makes this a different DOCUMENT rather than a
    // second run of the case above: a one-step container has no ends, so two controls that could
    // never do anything would be chrome that misdescribes what the widget does.
    const controls = await page.evaluate(
      () =>
        window.__webnubs.mount
          .querySelector('#container')
          .renderRoot.querySelectorAll('button.step-control').length,
    );
    expect(controls, 'a one-step container rendered step controls (SQ-5)').toBe(0);
  });

  test('a locked step, which renders the marker', async ({ page }, testInfo) => {
    await mountContainer(page, { availability: { 'warm-up': false } });
    const analysis = await analyse(page);

    expect(
      describeViolations(analysis.violations),
      `[${testInfo.project.name}] the locked-step container has accessibility violations`,
    ).toBe('(none)');
    expect(analysis.passedNodes).toBeGreaterThanOrEqual(PASSED_NODE_FLOOR);

    const marker = await page.evaluate(
      () =>
        window.__webnubs.mount
          .querySelector('#container')
          .renderRoot.querySelector('.step-locked') !== null,
    );
    expect(marker, 'an unavailable step rendered no Locked marker').toBe(true);
  });

  test('the Empty state is clean AND falls under the floor, which is what makes the floor a floor', async ({
    page,
  }, testInfo) => {
    await page.goto(`${harness.url}/harness.html`);
    await page.evaluate(async () => {
      const namespace = await import(globalThis.__webnubs.widgetUrl);
      if (customElements.get(namespace.suggestedTagName) === undefined) {
        customElements.define(namespace.suggestedTagName, namespace.WidgetClass);
      }
      const element = document.createElement(namespace.suggestedTagName);
      element.id = 'container';
      element.contentLanguage = 'en';
      element.slots = [];
      window.__webnubs.mount.append(element);
      await element.updateComplete;
    });

    const analysis = await analyse(page);
    expect(
      describeViolations(analysis.violations),
      `[${testInfo.project.name}] the Empty state has accessibility violations`,
    ).toBe('(none)');

    // THE LOWER BOUND, ASSERTED. Without this the floor above could drift down until it stopped
    // discriminating and nothing would say so.
    expect(
      analysis.passedNodes,
      `[${testInfo.project.name}] the degenerate Empty state inspected ` +
        `${analysis.passedNodes} nodes, at or above the floor of ${PASSED_NODE_FLOOR}. The floor ` +
        'no longer separates a rendered container from one that rendered a notice.',
    ).toBeLessThan(PASSED_NODE_FLOOR);
  });
});

test.describe('E1 — the slot region holds a child bigger than itself, on three engines', () => {
  // THE BACKSTOP: "A child taller than the viewport, and a child wider than 320px, must lengthen
  // the page rather than scroll inside the slot or clip: the slot region has no block size, no
  // maximum inline size and no inner scroller (SL-4)."
  //
  // THE DECLARATIONS AND THE CONSEQUENCE ARE BOTH ASSERTED, and they are two different claims. A
  // stylesheet with no `overflow` and no `block-size` can still produce an inner scroller
  // through a flex or grid ancestor; a region that happens not to scroll today can acquire a
  // maximum tomorrow. Reading computed style says what the rules are; measuring the boxes says
  // what the browser did with them.

  test('a child taller than the viewport lengthens the page and does not scroll inside the slot', async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(NARROW);
    await mountContainer(page, { oversized: 'tall' });

    const measured = await page.evaluate(() => {
      const root = window.__webnubs.mount.querySelector('#container').renderRoot;
      const region = root.querySelector('.slot-region');
      const style = getComputedStyle(region);
      const block = window.__webnubs.mount.querySelector('#oversized');
      return {
        overflowX: style.overflowX,
        overflowY: style.overflowY,
        blockSize: style.blockSize,
        maxInlineSize: style.maxInlineSize,
        maxBlockSize: style.maxBlockSize,
        regionScrollHeight: region.scrollHeight,
        regionClientHeight: region.clientHeight,
        pageScrollHeight: document.documentElement.scrollHeight,
        viewportHeight: window.innerHeight,
        childHeight: Math.round(block.getBoundingClientRect().height),
      };
    });

    const where = `[${testInfo.project.name}]`;

    // ANTI-VACUITY: the oversized child really is oversized on this engine.
    expect(
      measured.childHeight,
      `${where} the oversized child rendered ${measured.childHeight}px tall, which is not taller ` +
        `than the ${measured.viewportHeight}px viewport — nothing below is about overflow`,
    ).toBeGreaterThan(measured.viewportHeight);

    // NO INNER SCROLLER, BY DECLARATION.
    expect(measured.overflowX, `${where} the slot region declares a horizontal overflow`).toBe(
      'visible',
    );
    expect(measured.overflowY, `${where} the slot region declares a vertical overflow`).toBe(
      'visible',
    );
    expect(measured.maxInlineSize, `${where} the slot region declares a maximum inline size`).toBe(
      'none',
    );
    expect(measured.maxBlockSize, `${where} the slot region declares a maximum block size`).toBe(
      'none',
    );

    // NO INNER SCROLLER, BY MEASUREMENT. A region whose content is taller than its own box is
    // one the learner has to scroll inside; the two must be equal.
    expect(
      measured.regionScrollHeight,
      `${where} the slot region scrolls inside itself: ${measured.regionScrollHeight}px of ` +
        `content in a ${measured.regionClientHeight}px box`,
    ).toBe(measured.regionClientHeight);

    // AND THE PAGE LENGTHENED, which is the behaviour SL-4 asks for in place of the scroller.
    expect(
      measured.pageScrollHeight,
      `${where} the page did not lengthen, so the tall child went somewhere else`,
    ).toBeGreaterThan(measured.viewportHeight);

    // ── THE COUNTERFACTUAL. Give the region the block size and the scroller SL-4 forbids, and
    // every measurement above must move. Without this the equality between `scrollHeight` and
    // `clientHeight` could be an identity that holds for any element the browser lays out
    // normally, and the case would be asserting arithmetic rather than a design decision. ──
    const scrolled = await page.evaluate(() => {
      const region = window.__webnubs.mount
        .querySelector('#container')
        .renderRoot.querySelector('.slot-region');
      region.style.blockSize = '120px';
      region.style.overflowY = 'auto';
      const style = getComputedStyle(region);
      return {
        overflowY: style.overflowY,
        scrollHeight: region.scrollHeight,
        clientHeight: region.clientHeight,
      };
    });
    expect(scrolled.overflowY, `${where} the injected overflow did not take effect`).not.toBe(
      'visible',
    );
    expect(
      scrolled.scrollHeight,
      `${where} a region with a 120px block size and a tall child did NOT become an inner ` +
        'scroller, so the equality asserted above is not evidence about SL-4',
    ).toBeGreaterThan(scrolled.clientHeight);
  });

  test('a child wider than the viewport is not clipped by the slot region', async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(NARROW);
    await mountContainer(page, { oversized: 'wide' });

    const measured = await page.evaluate(() => {
      const root = window.__webnubs.mount.querySelector('#container').renderRoot;
      const region = root.querySelector('.slot-region');
      const style = getComputedStyle(region);
      const block = window.__webnubs.mount.querySelector('#oversized');
      return {
        overflowX: style.overflowX,
        regionScrollWidth: region.scrollWidth,
        regionClientWidth: region.clientWidth,
        childWidth: Math.round(block.getBoundingClientRect().width),
        childRight: Math.round(block.getBoundingClientRect().right),
      };
    });

    const where = `[${testInfo.project.name}]`;

    // ANTI-VACUITY, and it is the whole of the clipping question: a child that had been clipped
    // to the region's width would report the region's width here.
    expect(
      measured.childWidth,
      `${where} the 900px child rendered ${measured.childWidth}px wide inside a ` +
        `${measured.regionClientWidth}px region, so the region clipped it`,
    ).toBeGreaterThan(measured.regionClientWidth);

    expect(measured.overflowX, `${where} the slot region declares a horizontal overflow`).toBe(
      'visible',
    );

    // THE CHILD EXTENDS PAST THE REGION'S OWN BOX RATHER THAN BEING CUT AT IT. `scrollWidth`
    // reports the content's extent, so a region that clipped would report its own width.
    expect(
      measured.regionScrollWidth,
      `${where} the slot region's content extent equals its box, which is what clipping looks ` +
        'like from outside',
    ).toBeGreaterThan(measured.regionClientWidth);
    expect(measured.childRight).toBeGreaterThan(measured.regionClientWidth);
  });
});

test.describe('E2 — a long authored slot label at 320px, on three engines', () => {
  // THE BACKSTOP: "An authored slot label from a locale catalog roughly three times the English
  // length, at 320px, must wrap to multiple lines with no truncation, no overlap, no horizontal
  // scroll, and no loss of the controls' 44px target."
  //
  // WHAT IS NOT COVERED HERE IS THE CONTAINER'S OWN CHROME STRINGS, and the reason is recorded at
  // LONG_LOCALE_CATALOG: the bundle ships one locale, so there is no long `Previous step` this
  // spec can select from outside, and editing the shipped catalog is what the plan forbids.

  test('the long label wraps, does not truncate, does not overlap, and costs no horizontal scroll', async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(NARROW);
    await mountContainer(page, {
      slots: [
        { slotId: 'warm-up', slotLabel: LONG_LOCALE_CATALOG['slot.label.de'] },
        { slotId: 'finale', slotLabel: 'Short' },
      ],
    });

    const where = `[${testInfo.project.name}]`;
    const measured = await page.evaluate(() => {
      const root = window.__webnubs.mount.querySelector('#container').renderRoot;
      const heading = root.querySelector('.step-heading');
      const status = root.querySelector('.step-status');
      const style = getComputedStyle(heading);
      const lineHeight = Number.parseFloat(style.lineHeight);
      const box = heading.getBoundingClientRect();
      return {
        text: heading.textContent.trim(),
        lineHeight,
        height: box.height,
        headingTop: box.top,
        headingBottom: box.bottom,
        statusTop: status.getBoundingClientRect().top,
        statusBottom: status.getBoundingClientRect().bottom,
        textOverflow: style.textOverflow,
        overflowWrap: style.overflowWrap,
        scrollWidth: heading.scrollWidth,
        clientWidth: heading.clientWidth,
        pageScrollWidth: document.documentElement.scrollWidth,
        pageClientWidth: document.documentElement.clientWidth,
      };
    });

    // ANTI-VACUITY: the long label reached the heading. Everything below is satisfied by a
    // heading that rendered a short string.
    expect(
      measured.text,
      `${where} the long authored label is not in the step heading, so nothing below is about it`,
    ).toContain('Teezubereitungsreihenfolge');
    expect(
      measured.text.length,
      `${where} the label under test is not materially longer than the English one`,
    ).toBeGreaterThan(LONG_LOCALE_CATALOG['slot.label.en'].length * 3);

    // IT WRAPPED. More than one line's worth of height, measured against the heading's own
    // line-height rather than against a number written here.
    expect(
      measured.height,
      `${where} the long label did not wrap: ${measured.height}px tall against a ` +
        `${measured.lineHeight}px line`,
    ).toBeGreaterThan(measured.lineHeight * 1.5);

    // IT DID NOT TRUNCATE. Both halves: no ellipsis rule, and no content wider than the box.
    expect(measured.textOverflow, `${where} the heading declares text-overflow (L-3)`).toBe('clip');
    expect(
      measured.scrollWidth,
      `${where} the heading's content is wider than its box, which is truncation waiting for a ` +
        'rule to make it visible',
    ).toBeLessThanOrEqual(measured.clientWidth + 1);
    expect(
      measured.overflowWrap,
      `${where} the heading does not break inside a long compound word, so a word longer than ` +
        '320px would push the layout wider',
    ).toBe('anywhere');

    // IT DID NOT OVERLAP THE STATUS LINE. Since the widget polish (2026-12-14) the status
    // ("Step 1 of 3") sits ABOVE the heading, so what is asserted is that the two boxes share
    // no row, in whichever order they stack.
    expect(
      measured.statusBottom <= measured.headingTop + 1 ||
        measured.statusTop >= measured.headingBottom - 1,
      `${where} the wrapped heading overlaps the step status line ` +
        `(heading ${measured.headingTop}–${measured.headingBottom}, ` +
        `status ${measured.statusTop}–${measured.statusBottom})`,
    ).toBe(true);

    // AND THE PAGE DID NOT GAIN A HORIZONTAL SCROLLBAR.
    expect(
      measured.pageScrollWidth,
      `${where} the long label made the page scroll horizontally at 320px: ` +
        `${measured.pageScrollWidth}px of content in ${measured.pageClientWidth}px`,
    ).toBeLessThanOrEqual(measured.pageClientWidth + 1);

    // ── THE COUNTERFACTUAL. Truncate the heading the way `L-3` forbids and every measurement
    // above must move: one line rather than several, and content wider than the box. Without
    // this, "it wrapped" would be a claim about a string that happened to fit and "it did not
    // truncate" a claim about a rule nobody had tried to break. ──
    const truncated = await page.evaluate(() => {
      const heading = window.__webnubs.mount
        .querySelector('#container')
        .renderRoot.querySelector('.step-heading');
      heading.style.whiteSpace = 'nowrap';
      heading.style.overflow = 'hidden';
      heading.style.textOverflow = 'ellipsis';
      const style = getComputedStyle(heading);
      return {
        textOverflow: style.textOverflow,
        height: heading.getBoundingClientRect().height,
        lineHeight: Number.parseFloat(style.lineHeight),
        scrollWidth: heading.scrollWidth,
        clientWidth: heading.clientWidth,
      };
    });
    expect(truncated.textOverflow, `${where} the injected ellipsis did not take effect`).toBe(
      'ellipsis',
    );
    expect(
      truncated.height,
      `${where} the truncated heading is still more than one line tall, so the wrap assertion ` +
        'above is not evidence',
    ).toBeLessThan(truncated.lineHeight * 1.5);
    expect(
      truncated.scrollWidth,
      `${where} the truncated heading's content is not wider than its box, so the no-truncation ` +
        'assertion above is not evidence',
    ).toBeGreaterThan(truncated.clientWidth);
  });

  test('the controls keep their 44px target beside the long label', async ({ page }, testInfo) => {
    await page.setViewportSize(NARROW);
    await mountContainer(page, {
      slots: [
        { slotId: 'warm-up', slotLabel: LONG_LOCALE_CATALOG['slot.label.de'] },
        { slotId: 'finale', slotLabel: 'Short' },
      ],
    });

    const where = `[${testInfo.project.name}]`;
    const controls = await page.evaluate(() =>
      [
        ...window.__webnubs.mount
          .querySelector('#container')
          .renderRoot.querySelectorAll('button.step-control'),
      ].map((control) => {
        const box = control.getBoundingClientRect();
        return {
          label: control.textContent.trim(),
          width: box.width,
          height: box.height,
          right: box.right,
        };
      }),
    );

    expect(controls, `${where} the container rendered no step controls`).toHaveLength(2);
    for (const control of controls) {
      expect(
        control.height,
        `${where} "${control.label}" is ${control.height}px tall, under the 44px target`,
      ).toBeGreaterThanOrEqual(TARGET_MIN);
      expect(
        control.width,
        `${where} "${control.label}" is ${control.width}px wide, under the 44px target`,
      ).toBeGreaterThanOrEqual(TARGET_MIN);
      expect(
        control.right,
        `${where} "${control.label}" extends past the 320px viewport`,
      ).toBeLessThanOrEqual(NARROW.width + 1);
    }
  });
});
