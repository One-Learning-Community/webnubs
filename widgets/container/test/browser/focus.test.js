// Where focus goes on a step change, and where it goes when the child will not take it.
//
// ── FOUR CHILD BEHAVIOURS, AND THREE OF THEM ARE HOSTILE ──
//
// `packages/conformance/fixtures/lying-focus-widget/` and `throwing-focus-widget/` are the
// two shapes the conformance suite already grades a widget against, and a container is the
// first thing in this repository that has to SURVIVE them rather than report them. The
// leaves below are written here rather than imported from that package for the boundary
// reason `./fixture.js` states at length: the conformance suite is the artifact a third
// party runs against a widget with no file of ours in their project, so a widget test that
// reached into it would be asserting the widget against the grader's internals.
//
// So: one child that takes focus and returns `true`, one that declines and returns `false`
// without moving anything, one that LIES — returns `true` having moved nothing, which is
// `FOCUS-005`'s named failure — and one whose `focus` THROWS. Each records how many times it
// was asked, because the assertion that matters for three of the four is not what the
// container did but HOW OFTEN: `FOCUS-004` forbids a second call in response to one focus
// attempt, and `FOCUS-002`'s four cases are all states a widget cannot leave inside the same
// task, so a retry cannot succeed and a retry loop cannot terminate with a learner's cursor
// in it.
//
// ── AND FOUR NEGATIVE CASES, WHICH ARE THE ONES THAT WOULD ROT SILENTLY ──
//
// FD-1 narrows `04-UI-SPEC.md` F-3 rather than breaking it: the container moves focus ONLY in
// direct response to a learner activating one of its own controls. Never on mount, never on
// an availability change, never on a scored event from a child, never on an aggregate update.
// A widget that grabbed focus on any of those produces exactly the race `A11Y-008` exists to
// prevent while being invisible to the host that is supposed to sequence it — and it is
// invisible to every test that only ever asserts where focus DID go.

import { afterEach, describe, expect, it } from 'vitest';

import { WidgetClass } from '../../src/index.js';
import {
  boot,
  containerElement,
  inside,
  leafElements,
  moduleSeam,
  settle,
  teardown,
  widgetEntry,
} from './fixture.js';

afterEach(teardown);

/** The event a widget dispatches to find a host (CHANNEL-001, STANDALONE-003). */
const HOST_EVENT_TYPE = 'webnubs:host';

/**
 * A leaf that answers `focus()` however its subclass says, and counts the asking.
 *
 * IT IS A REAL CUSTOM ELEMENT WITH A REAL FOCUSABLE CONTROL IN AN OPEN SHADOW ROOT, because
 * the case that matters most — a child that genuinely takes focus — cannot be faked by a
 * boolean. `MODULE-020` requires the open root and axe-core cannot traverse a closed one.
 */
class FocusLeaf extends HTMLElement {
  constructor() {
    super();
    /** How many times `focus()` was called on this instance. */
    this.focusCalls = 0;
  }

  connectedCallback() {
    this.dataset.upgraded = 'leaf';

    if (this.shadowRoot === null) {
      const root = this.attachShadow({ mode: 'open' });
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'a control the child owns';
      root.append(button);
    }

    const detail = { version: null, connect: null };
    this.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));
    if (typeof detail.connect === 'function') {
      this.services = detail.connect({ capabilities: ['recordEvent'], widgetName: 'focus-leaf' });
    }
  }

  /** The control a subclass focuses when it means to. */
  get control() {
    return this.shadowRoot.querySelector('button');
  }

  /**
   * `FOCUS-001`'s method: no arguments, synchronous, boolean.
   *
   * @returns {boolean}
   */
  focus() {
    this.focusCalls += 1;
    return this.answer();
  }

  /** @returns {boolean} */
  answer() {
    return false;
  }

  /**
   * Report a scored result, as a child of a container does.
   *
   * @param {number} score
   * @returns {void}
   */
  score(score) {
    this.services.recordEvent({ verb: 'result.scored', payload: { score, complete: true } });
  }
}

/** Takes focus and says so — the only honest `true` of the four. */
class TakingLeaf extends FocusLeaf {
  answer() {
    this.control.focus();
    return this.shadowRoot.activeElement === this.control;
  }
}

/** Declines, without moving focus. `FOCUS-002`'s contract, honoured. */
class DecliningLeaf extends FocusLeaf {
  answer() {
    return false;
  }
}

/** Returns `true` having moved nothing — `FOCUS-005`'s named failure. */
class LyingLeaf extends FocusLeaf {
  answer() {
    return true;
  }
}

/** Throws instead of answering. */
class ThrowingLeaf extends FocusLeaf {
  answer() {
    throw new Error('this widget refuses to answer FOCUS-001');
  }
}

const CONTAINER_PATH = './container.js';
const TAKING_PATH = './taking-leaf.js';
const DECLINING_PATH = './declining-leaf.js';
const LYING_PATH = './lying-leaf.js';
const THROWING_PATH = './throwing-leaf.js';

/**
 * A seam publishing the real container and all four leaf behaviours.
 *
 * @returns {(url: string) => Promise<string>}
 */
function seam() {
  return moduleSeam(
    new Map([
      [CONTAINER_PATH.slice(1), WidgetClass],
      [TAKING_PATH.slice(1), TakingLeaf],
      [DECLINING_PATH.slice(1), DecliningLeaf],
      [LYING_PATH.slice(1), LyingLeaf],
      [THROWING_PATH.slice(1), ThrowingLeaf],
    ]),
  );
}

/**
 * A two-step container whose second child behaves however the case needs.
 *
 * THE FIRST STEP IS ALWAYS A DECLINING LEAF, so no case can pass because focus happened to
 * already be inside the child the container was about to offer it to.
 *
 * @param {string} secondPath
 * @param {object} [overrides] Applied to the container's own entry.
 * @returns {object}
 */
function envelope(secondPath, overrides = {}) {
  return {
    schemaVersion: 1,
    contentInstanceId: 'focus-instance',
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
          ...overrides,
        },
      ),
      widgetEntry({ widgetId: 'child-alpha', path: DECLINING_PATH }),
      widgetEntry({ widgetId: 'child-beta', path: secondPath }),
    ],
  };
}

/**
 * Boot one case and hand back the parts every case reaches for.
 *
 * @param {string} secondPath
 * @param {object} [overrides]
 */
async function scenario(secondPath, overrides) {
  const booted = await boot(envelope(secondPath, overrides), { resolveModule: seam() });
  const container = containerElement(booted.root);
  const leaves = leafElements(booted.root);
  return {
    ...booted,
    container,
    first: leaves.find((leaf) => leaf.widgetId === 'child-alpha'),
    second: leaves.find((leaf) => leaf.widgetId === 'child-beta'),
    next: inside(container, '[part="next"]'),
    previous: inside(container, '[part="previous"]'),
    heading: inside(container, '[part="step-heading"]'),
  };
}

/**
 * The element that actually holds focus, followed through every open shadow root.
 *
 * `document.activeElement` reports the outermost shadow HOST, which for a container holding a
 * child holding a button is the container — three boundaries away from the node the learner's
 * caret is in. A test that asserted on the outer answer would pass for a container that
 * focused itself and for one that focused the child, which are the two outcomes under test.
 *
 * @returns {Element | null}
 */
function deepActive() {
  let node = document.activeElement;
  while (node?.shadowRoot?.activeElement != null) node = node.shadowRoot.activeElement;
  return node;
}

/** Activate a control the way a learner reaching it by keyboard does. */
function activate(control) {
  control.focus();
  control.click();
}

describe('container-focus-delegation', () => {
  it('container-focus-delegation calls FOCUS-001 on the element in the current slot, exactly once', async () => {
    const { container, first, second, next } = await scenario(TAKING_PATH);

    // Nothing has been asked yet: a container moves focus on a learner's action and on
    // nothing else, and mount is not one (FD-1).
    expect(first.focusCalls).toBe(0);
    expect(second.focusCalls).toBe(0);

    activate(next);
    await settle();

    // ── FOCUS IS INSIDE THE CHILD, IN THE CHILD'S OWN CONTROL. Not on the container, not on
    // the container's heading, not on the mount box the host interposed. ──
    expect(deepActive()).toBe(second.control);
    expect(second.shadowRoot.activeElement).toBe(second.control);

    // ── ONE CALL. `FOCUS-004` forbids a second in response to one focus attempt. ──
    expect(second.focusCalls).toBe(1);

    // ── AND THE CHILD THE LEARNER LEFT WAS NEVER ASKED. The chain names the CURRENT step's
    // slot and has no expression that could name another one. ──
    expect(first.focusCalls).toBe(0);

    // The container reports the move honestly to anything that asks it directly (FD-5).
    expect(container.focus()).toBe(true);
    expect(second.focusCalls).toBe(2);
  });

  it('container-focus-delegation stops when a child lies, and does not hunt for the rest of the task', async () => {
    const { second, next, heading } = await scenario(LYING_PATH);

    activate(next);
    await settle();

    // ── ONE CALL, AND NO SECOND ONE. This is the assertion the lying case exists for: a
    // container that did not trust the boolean would verify, find focus elsewhere, and try
    // again — which is `FOCUS-004`'s violation and a spin with a learner's cursor in it. ──
    expect(second.focusCalls).toBe(1);

    // ── AND THE FALLBACK DID NOT FIRE. `FOCUS-005` puts the lie on the widget: a `true`
    // "makes a container stop searching, and the learner's focus is left wherever it happened
    // to be". Left where it was is exactly what happened — on the control the learner
    // pressed — and the container's own heading was never offered. ──
    expect(deepActive()).not.toBe(heading);
    expect(deepActive()).toBe(next);

    // Nothing further happens once the task ends, either.
    await settle();
    expect(second.focusCalls).toBe(1);
  });

  it('container-focus-delegation survives a child whose focus throws, without deadlocking', async () => {
    const { second, next, heading, container } = await scenario(THROWING_PATH);

    // The activation itself must not throw out of the learner's click handler.
    expect(() => activate(next)).not.toThrow();
    await settle();

    // ── ONE CALL, A DETERMINISTIC LANDING, AND THE STEP STILL CHANGED. A throw is treated as
    // a decline: the terminal candidate takes focus and the container carries on. ──
    expect(second.focusCalls).toBe(1);
    expect(deepActive()).toBe(heading);
    expect(container.currentStep).toBe(1);

    // A throwing child cannot make the container hunt for a way in.
    await settle();
    expect(second.focusCalls).toBe(1);
  });
});

describe('container-focus-declined-falls-to-heading', () => {
  it('container-focus-declined-falls-to-heading lands on the step heading, which is programmatic-only', async () => {
    const { second, next, heading } = await scenario(DECLINING_PATH);

    activate(next);
    await settle();

    // ── ONE ASK, ONE DECLINE, ONE TERMINAL CANDIDATE (FD-3). ──
    expect(second.focusCalls).toBe(1);
    expect(deepActive()).toBe(heading);

    // ── AND IT IS REACHABLE ONLY PROGRAMMATICALLY (KB-1). `tabindex="-1"` is what makes the
    // terminal candidate a place focus can be PUT without becoming a stop a learner tabs
    // through — the heading is a paragraph, and a paragraph in the tab order is a stop that
    // answers nothing. ──
    expect(heading.getAttribute('tabindex')).toBe('-1');
    expect(heading.tabIndex).toBe(-1);

    // ── NEVER `<body>`. That is the fallback FD-3 rules out by name: focus at the top of the
    // document is focus a keyboard learner has to walk back down to. ──
    expect(deepActive()).not.toBe(document.body);
  });

  it('container-focus-declined-falls-to-heading does not retry the child and does not loop', async () => {
    const { first, second, next, previous } = await scenario(DECLINING_PATH);

    activate(next);
    await settle();
    expect(second.focusCalls).toBe(1);
    expect(first.focusCalls).toBe(0);

    // ── A SECOND, SEPARATE FOCUS ATTEMPT IS ALLOWED TO ASK AGAIN. `FOCUS-004` binds one
    // attempt, not one lifetime, and a container that never asked a declining child twice
    // would leave a child that became focusable unreachable forever. ──
    activate(previous);
    await settle();
    expect(first.focusCalls).toBe(1);
    expect(second.focusCalls).toBe(1);
  });
});

describe('container-focus-delegation', () => {
  it('container-focus-delegation returns false without moving focus in all four FOCUS-002 cases', async () => {
    // ── CASE FOUR: NOT CONNECTED TO THE DOCUMENT. ──
    // THE SNAPSHOT IS TAKEN AFTER THE STATE CHANGE AND NOT BEFORE IT, in this case and in
    // case two. Removing a subtree that holds focus, or hiding it, makes the BROWSER reset
    // focus to `<body>` — so a snapshot taken beforehand would be asserting that the platform
    // did that, and would fail for a container that behaved perfectly. What is under test is
    // whether the `focus()` CALL moves anything, so the comparison brackets the call.
    const disconnected = await scenario(TAKING_PATH);
    disconnected.container.remove();
    expect(disconnected.container.isConnected).toBe(false);
    const before = deepActive();
    expect(disconnected.container.focus()).toBe(false);
    expect(disconnected.second.focusCalls).toBe(0);
    expect(deepActive()).toBe(before);

    // ── CASE THREE: NOT YET HYDRATED. Connected, in the document, and its first update has
    // not run — so its root holds no heading and no slot. ──
    const fresh = new disconnected.container.constructor();
    document.body.append(fresh);
    expect(fresh.isConnected).toBe(true);
    expect(fresh.hasUpdated).toBe(false);
    expect(fresh.focus()).toBe(false);
    fresh.remove();

    // ── CASE TWO: INSIDE A HIDDEN OR COLLAPSED REGION. The same mechanism SL-2 applies to a
    // non-current step, applied to the container itself. ──
    const hidden = await scenario(TAKING_PATH);
    hidden.root.style.display = 'none';
    const beforeHidden = deepActive();
    expect(hidden.container.focus()).toBe(false);
    expect(hidden.second.focusCalls).toBe(0);
    expect(deepActive()).toBe(beforeHidden);
    hidden.root.style.display = '';

    // ── CASE ONE: NO FOCUSABLE CONTENT. An empty slot list renders the Empty state, which has
    // no step heading and no slot — so there is nothing to offer focus to. ──
    const empty = await boot(envelope(TAKING_PATH, { slots: [] }), { resolveModule: seam() });
    const emptyContainer = containerElement(empty.root);
    expect(inside(emptyContainer, '[part="step-heading"]')).toBe(null);
    document.body.focus();
    const beforeEmpty = deepActive();
    expect(emptyContainer.focus()).toBe(false);
    expect(deepActive()).toBe(beforeEmpty);
  });

  it('container-focus-delegation moves focus on a control activation and on nothing else', async () => {
    const { container, second, next, root } = await scenario(TAKING_PATH);

    // ── ON MOUNT: NOTHING. `04-UI-SPEC.md` M-4's page of widgets narrating its own
    // construction is the audible form of this, and the visible form is a caret that moved
    // while the learner was reading something else. ──
    expect(container.renderRoot.activeElement).toBe(null);
    expect(second.focusCalls).toBe(0);

    // Park focus somewhere outside the container, so every case below has one answer to
    // change and a change is visible.
    const anchor = document.createElement('button');
    anchor.type = 'button';
    root.before(anchor);
    anchor.focus();
    expect(deepActive()).toBe(anchor);

    // ── ON AN AVAILABILITY CHANGE: NOTHING (GT-1, FD-1). ──
    container.slotAvailability = { intro: true, finale: false };
    await settle();
    expect(deepActive()).toBe(anchor);
    expect(second.focusCalls).toBe(0);

    // ── ON A SCORED EVENT FROM A CHILD: NOTHING (SQ-1, AN-4). ──
    leafElements(root)
      .find((leaf) => leaf.widgetId === 'child-alpha')
      .score(1);
    await settle();
    expect(deepActive()).toBe(anchor);
    expect(second.focusCalls).toBe(0);

    // ── ON AN AGGREGATE UPDATE: NOTHING. The aggregate is a status the learner READS rather
    // than one they are TOLD, and it is certainly not one they are moved to. ──
    container.aggregate = { state: 'scored', value: 0.5 };
    await settle();
    expect(deepActive()).toBe(anchor);
    expect(second.focusCalls).toBe(0);

    // ── AND ON A CONTROL ACTIVATION: EXACTLY ONCE. The four negatives above are only worth
    // having beside a positive that fires, or they are four assertions about a container that
    // never moves focus at all. ──
    activate(next);
    await settle();
    expect(second.focusCalls).toBe(1);
    expect(deepActive()).toBe(second.control);

    anchor.remove();
  });
});
