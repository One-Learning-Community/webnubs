// A non-current step is genuinely hidden, and not merely invisible — asserted on ONE ENGINE.
//
// ── READ THIS BEFORE READING THE GREEN TICK: THIS FILE IS NOT THE BACKSTOP ──
//
// THIS IS THE CHROMIUM TIER AND NOTHING MORE. The repository's browser-support claim is
// Chromium, Firefox and WebKit; `packages/conformance` is the artifact that asserts across all
// three; and every one of this repository's seven Vitest browser projects is Chromium-only by
// configuration, which `widgets/container/vitest.config.ts` states in its own header for this
// package specifically. UI-SPEC SL-2 files the claim as a BACKSTOP for exactly that reason:
// "a browser spec on Chromium, Firefox and WebKit must show that a non-current child is (a)
// absent from the accessibility tree and (b) unreachable by Tab."
//
// THE THREE-ENGINE ASSERTION IS WRITTEN in `packages/conformance/tests/container-a11y.spec.js`,
// AND THAT FILE IS THE BACKSTOP. This one is corroboration. Nothing below may be cited as
// evidence about Firefox or WebKit — not because the claim is unmade, but because this file
// cannot make it, and a file that let its own pass be read as the claim would be the quietest
// way to lose it.
//
// TWO THINGS THAT SPEC MEASURED WHICH THIS FILE'S INSTRUMENTS HID, recorded here so a reader
// comparing the two does not conclude they disagree. Playwright's role SELECTOR matches this
// hidden control on WebKit while every browser-side fact — `display: none` on the wrapper,
// `checkVisibility()` false, a zero-by-zero box — says it is not rendered; and macOS restricts
// plain `Tab` to text fields, so on WebKit no button is in the tab sequence at all and the
// unreachability assertion would have passed where it could not fail. That spec uses
// `ariaSnapshot()` and a per-engine chord discovery for those two reasons. The Vitest browser
// project here runs Chromium, where neither applies.
//
// ── WHY THIS FILE EXISTS AT ALL, GIVEN THAT ──
//
// Because the ONE-engine fact was also unasserted. the repository had no precedent for it:
// nothing in this repository asserts that a `display: none` ancestor of a
// `<slot>` removes the ASSIGNED LIGHT-DOM CHILD from the accessibility tree and from
// sequential focus navigation. Research files it as assumption A1 and `./styles.js` entry 4
// provides the mechanism. Mechanism plus assumption is not evidence, and one engine's evidence
// is strictly more than none.
//
// ── TWO FACTS, TWO TESTS, BECAUSE THEY FAIL INDEPENDENTLY ──
//
// A step absent from the accessibility tree but still in the tab order is a keyboard trap with
// no visible cause: a learner tabs forward and lands inside a question they cannot see, and
// their screen reader has nothing to say about where they are. A step in the tree but out of
// the tab order is a different defect with a different cause. One test with two expectations
// would report them as one thing.
//
// ── HOW THE ACCESSIBILITY TREE IS REACHED, AND WHY IT IS NOT axe-core ──
//
// `packages/conformance/src/assertions/accessibility.js` reaches the tree through axe-core,
// and that package declares `axe-core` as a dependency. THIS PACKAGE DOES NOT AND MUST NOT:
// adding one would be a package install, which this phase forbids outright, and a widget
// package that depended on the grader would be the boundary leak `./fixture.js` refuses in the
// other direction. So this file uses the ROLE ENGINE the browser project already ships —
// `page.getByRole` from `vitest/browser`, which computes ARIA role and accessible name over
// the flattened tree, pierces open shadow roots, and excludes what ARIA says is excluded. It
// is the same KIND of instrument as axe-core (an ARIA computation over the live DOM) rather
// than a second invention, and where the two would disagree is not on this question.

import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { WidgetClass } from '../../src/index.js';
import { boot, containerElement, moduleSeam, settle, teardown, widgetEntry } from './fixture.js';

afterEach(teardown);

/** The event a widget dispatches to find a host (CHANNEL-001, STANDALONE-003). */
const HOST_EVENT_TYPE = 'webnubs:host';

/**
 * A leaf whose accessible name says which step it is in.
 *
 * ITS CONTROL IS IN AN OPEN SHADOW ROOT, WHICH IS THE HARD CASE AND THE REAL ONE. The claim
 * under test is about a light-DOM child assigned to a slot inside the CONTAINER's shadow root,
 * whose own focusable content is inside a THIRD root. Three boundaries, and the hiding has to
 * cross all of them — which is what makes "the flattened tree" the operative phrase in SL-2
 * rather than a technicality.
 */
class NamedLeaf extends HTMLElement {
  connectedCallback() {
    this.dataset.upgraded = 'leaf';

    if (this.shadowRoot === null) {
      const root = this.attachShadow({ mode: 'open' });
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `answer for ${this.widgetId}`;
      root.append(button);
    }

    const detail = { version: null, connect: null };
    this.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));
    if (typeof detail.connect === 'function') {
      this.services = detail.connect({ capabilities: ['recordEvent'], widgetName: 'named-leaf' });
    }
  }

  /** `FOCUS-001`. It declines, so no case here can pass because focus went into a child. */
  focus() {
    return false;
  }
}

const CONTAINER_PATH = './container.js';
const LEAF_PATH = './named-leaf.js';

/** The accessible name of each child's own control. */
const CURRENT = 'answer for child-alpha';
const HIDDEN = 'answer for child-beta';

/**
 * Boot a two-step container. Step 1 is current; step 2 is the hidden one under test.
 */
async function scenario() {
  const content = {
    schemaVersion: 1,
    contentInstanceId: 'hidden-step-instance',
    widgets: [
      widgetEntry(
        { widgetId: 'assembly', path: CONTAINER_PATH },
        {
          slots: [
            { slotId: 'intro', childWidgetId: 'child-alpha', label: 'Warm up' },
            { slotId: 'finale', childWidgetId: 'child-beta', label: 'The real question' },
          ],
          aggregationPolicy: 'mean',
          unattemptedChildPolicy: 'exclude-from-denominator',
        },
      ),
      widgetEntry({ widgetId: 'child-alpha', path: LEAF_PATH }),
      widgetEntry({ widgetId: 'child-beta', path: LEAF_PATH }),
    ],
  };

  const resolveModule = moduleSeam(
    new Map([
      [CONTAINER_PATH.slice(1), WidgetClass],
      [LEAF_PATH.slice(1), NamedLeaf],
    ]),
  );

  const booted = await boot(content, { resolveModule });
  const container = containerElement(booted.root);
  const wrappers = [...container.renderRoot.querySelectorAll('.step')];
  return {
    ...booted,
    container,
    currentWrapper: wrappers[0],
    hiddenWrapper: wrappers[1],
  };
}

/** How many nodes the role engine reports under one accessible name. */
const inTree = (name) => page.getByRole('button', { name }).elements().length;

/** The element that holds focus, followed through every open shadow root. */
function deepActive() {
  let node = document.activeElement;
  while (node?.shadowRoot?.activeElement != null) node = node.shadowRoot.activeElement;
  return node;
}

/**
 * Press Tab from a known anchor and record EVERY element that receives focus.
 *
 * A LIST, NOT A PREDICATE. The plan's own wording is the reason: the hidden child's control
 * must be absent from a SEQUENCE a reader can see, rather than absent from an assertion that
 * would read the same if the walk had stopped after one press. So the walk always runs its
 * full budget and the whole record is what the expectation is written against.
 *
 * @param {number} presses
 * @returns {Promise<string[]>}
 */
async function tabWalk(presses = 8) {
  const anchor = document.createElement('button');
  anchor.type = 'button';
  anchor.textContent = 'walk anchor';
  document.body.prepend(anchor);
  anchor.focus();

  /** @type {string[]} */
  const seen = [];
  for (let press = 0; press < presses; press += 1) {
    await userEvent.tab();
    const node = deepActive();
    seen.push(node === null || node === document.body ? 'BODY' : node.textContent.trim());
  }

  anchor.remove();
  return seen;
}

describe('container-hidden-step-absent-from-a11y-tree', () => {
  it('container-hidden-step-absent-from-a11y-tree keeps the hidden child out of the tree and in the light DOM', async () => {
    const { root, container, hiddenWrapper } = await scenario();

    // ── THE CURRENT STEP'S CHILD IS IN THE TREE, WHICH IS WHAT MAKES THE NEXT LINE MEAN
    // SOMETHING. Without it, a page that rendered nothing at all would satisfy the absence. ──
    expect(inTree(CURRENT)).toBe(1);

    // ── AND THE NON-CURRENT STEP'S CHILD IS NOT. No role, no accessible name, no node. ──
    expect(inTree(HIDDEN)).toBe(0);

    // ── IT CONTRIBUTES NO ACCESSIBLE NAME ANYWHERE EITHER, UNDER ANY ROLE ON THIS PAGE, which
    // is the second hazard research names. The project forbids cross-root IDREFs (`A11Y-001`),
    // so a hidden child's text should not be able to reach a visible element's name — and
    // "should" is why it is asserted rather than reasoned about.
    //
    // `page.getByText` IS DELIBERATELY NOT USED HERE, AND FINDING OUT WHY COST A FAILING RUN.
    // It is a TEXT matcher rather than an accessibility-tree query: it matches the hidden
    // child's text content at full strength, because text content is a property of the DOM and
    // survives a `display: none` ancestor exactly as the light-DOM presence asserted below
    // does. Using it here would have asserted the opposite of what this test is for. The role
    // engine is the instrument that applies ARIA's own exclusions, so the query is by ROLE AND
    // NAME across every role this page contains. ──
    for (const role of ['button', 'group', 'heading', 'link', 'region', 'textbox']) {
      expect(page.getByRole(role, { name: HIDDEN }).elements()).toHaveLength(0);
    }

    // ── AND IT IS STILL THERE. This is the FIRST hazard research names, and the two facts are
    // pinned apart here rather than conflated because the trap is code that infers visibility
    // from presence. The viewer's `contextTable.all()` still sees this child, aggregation still
    // counts it in the denominator, and `CONTAINER-021` still tells it its own availability —
    // all of which require it to exist. Hidden from assistive technology is not removed. ──
    const hiddenChild = [...root.querySelectorAll('[data-upgraded="leaf"]')].find(
      (leaf) => leaf.widgetId === 'child-beta',
    );
    expect(hiddenChild).toBeDefined();
    expect(hiddenChild.isConnected).toBe(true);
    expect(container.contains(hiddenChild)).toBe(true);
    expect(hiddenChild.shadowRoot.querySelector('button').textContent).toBe(HIDDEN);

    // ── THE MECHANISM IS `display: none` ON THE CONTAINER'S OWN WRAPPER, AND NOTHING ON THE
    // CHILD (SL-2, CS-2). Read off the computed style rather than off the class name, so a
    // stylesheet that stopped applying the rule fails here instead of passing on a class. ──
    expect(getComputedStyle(hiddenWrapper).display).toBe('none');
    expect(hiddenChild.hasAttribute('hidden')).toBe(false);
    expect(hiddenChild.hasAttribute('inert')).toBe(false);
    expect(hiddenChild.getAttribute('style')).toBe(null);
  });

  it('container-hidden-step-absent-from-a11y-tree fails under opacity, which is the counterfactual that discriminates', async () => {
    const { hiddenWrapper } = await scenario();
    expect(inTree(HIDDEN)).toBe(0);

    // ── `opacity: 0` HIDES NOTHING, AND `./styles.js` ENTRY 4 SAYS SO IN THOSE WORDS. The
    // child stays in the accessibility tree. This is the anti-vacuity control: an absence that
    // held under every alternative mechanism would be an absence this test was not measuring. ──
    hiddenWrapper.style.display = 'block';
    hiddenWrapper.style.opacity = '0';
    expect(inTree(HIDDEN)).toBe(1);

    // ── SO DOES AN OFF-SCREEN POSITION — "same failure as opacity, with extra machinery". ──
    hiddenWrapper.style.opacity = '';
    hiddenWrapper.style.position = 'absolute';
    hiddenWrapper.style.left = '-9999px';
    expect(inTree(HIDDEN)).toBe(1);

    // ── AND RESTORING THE MECHANISM RESTORES THE ABSENCE, so the two readings above are about
    // the mechanism rather than about something that changed once and stayed changed. ──
    hiddenWrapper.removeAttribute('style');
    expect(getComputedStyle(hiddenWrapper).display).toBe('none');
    expect(inTree(HIDDEN)).toBe(0);
  });

  it('container-hidden-step-absent-from-a11y-tree records what visibility:hidden does NOT prove', async () => {
    const { hiddenWrapper } = await scenario();

    // ── THIS PLAN ASKED FOR `visibility: hidden` AS THE COUNTERFACTUAL AND IT DOES NOT
    // DISCRIMINATE, WHICH IS WORTH A TEST RATHER THAN A CORRECTION NOBODY SEES. ARIA removes
    // BOTH `display: none` and `visibility: hidden` subtrees from the accessibility tree and
    // from sequential focus navigation, so a check that passes under `display: none` passes
    // under `visibility: hidden` too — and a counterfactual that cannot fail proves nothing.
    //
    // `./styles.js` entry 4 is already right about why SL-2 rejects it, and the reason is
    // LAYOUT rather than accessibility: "removes it from the tree but the box still takes its
    // space, so five steps would reserve five steps' worth of blank page". That is asserted
    // here, because it is the property that actually separates the two mechanisms. ──
    hiddenWrapper.style.display = 'block';
    hiddenWrapper.style.visibility = 'hidden';

    expect(inTree(HIDDEN)).toBe(0);
    expect(hiddenWrapper.getBoundingClientRect().height).toBeGreaterThan(0);

    hiddenWrapper.removeAttribute('style');
    expect(getComputedStyle(hiddenWrapper).display).toBe('none');
    expect(hiddenWrapper.getBoundingClientRect().height).toBe(0);
  });
});

describe('container-hidden-step-not-tabbable', () => {
  it('container-hidden-step-not-tabbable never lands inside a step the learner cannot see', async () => {
    await scenario();

    const walk = await tabWalk();

    // ── THE WHOLE SEQUENCE, SO THE ABSENCE IS AN ABSENCE FROM A LIST. ──
    expect(walk).toEqual([
      CURRENT,
      'Previous step',
      'Next step',
      'BODY',
      'walk anchor',
      CURRENT,
      'Previous step',
      'Next step',
    ]);

    // ── AND STATED AGAIN AS THE PROPERTY, so a future edit to the sequence above cannot
    // quietly drop the thing the test is for. ──
    expect(walk).not.toContain(HIDDEN);
    expect(walk).toContain(CURRENT);

    // The step heading is in the sequence nowhere: `tabindex="-1"` makes it reachable only
    // programmatically (KB-1), which is what lets it be FD-3's terminal candidate without
    // becoming a tab stop that answers nothing.
    expect(walk).not.toContain('Warm up');
  });

  it('container-hidden-step-not-tabbable fails under opacity, which is the keyboard trap it exists to catch', async () => {
    const { hiddenWrapper } = await scenario();

    // ── THE TRAP, BUILT DELIBERATELY. `opacity: 0` leaves the child tabbable, so a learner
    // tabs forward out of the visible step and lands inside a question that is not on the
    // screen — with nothing visible to explain where they went. This is the failure the test
    // above exists to catch, and building it here is the proof that the test can catch it. ──
    hiddenWrapper.style.display = 'block';
    hiddenWrapper.style.opacity = '0';

    const trapped = await tabWalk();
    expect(trapped).toContain(HIDDEN);

    hiddenWrapper.removeAttribute('style');
    await settle(1);

    const restored = await tabWalk();
    expect(restored).not.toContain(HIDDEN);
  });
});
