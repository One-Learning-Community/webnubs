// The three things about the live region that only a real document can show.
//
// The queue's ORDER and its SEPARATION are properties of a function and are asserted
// against one, in `test/announce.test.js`. What a function cannot show is what this file
// is for:
//
//   single-region           Exactly one live region exists across the document AND every
//                           open shadow root on the page, it belongs to the viewer, and
//                           no widget root holds one (A11Y-004, A11Y-005).
//   repeat-announcement     Announcing the same string twice mutates the DOM TWICE, in
//                           two separate tasks, observed by the platform's own
//                           MutationObserver rather than by reading a variable back.
//   live-region-visibility  The region is hidden the way that keeps it audible, and an
//                           arbitrarily long announcement changes nothing about the page
//                           (UI-SPEC A-4, E8).
//
// WHAT THIS FILE DOES NOT PROVE, STATED SO THAT NOBODY READS IT AS PROVEN. A DOM mutation
// is not speech. That two mutations occurred is necessary for two announcements and is
// not sufficient for them, and no automated check in any browser closes that gap —
// A11Y-021 exists because an undifferentiated accessibility claim is neither checkable
// nor repudiable. The speech-level claim is a human UAT item in an earlier change and is not marked
// green by anything here.
//
// EVERY FIXTURE IS COMPOSED AS DOM. `packages/eslint-config` bans markup-parsing entry
// points repo-wide, and the ban applies to a test as much as to shipped code.

import { afterEach, describe, expect, it } from 'vitest';
import { createAnnouncer, createLiveRegion } from '../../src/announce.js';

/** One turn of the task queue — the boundary A11Y-007 is specified in terms of. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Every element the platform treats as a live region.
 *
 * THE ROLES ARE LISTED ALONGSIDE THE ATTRIBUTE, DELIBERATELY. `role="status"`,
 * `role="alert"`, `role="log"`, `role="marquee"` and `role="timer"` each carry an IMPLICIT
 * live-region semantic, so a check that looked only for `aria-live` would report one
 * region on a page whose widget had marked its feedback panel `role="alert"` — which is
 * the exact implementation A11Y-005 forbids, and the exact one a developer reaches for
 * first.
 */
const LIVE_SELECTOR =
  '[aria-live], [role="status"], [role="alert"], [role="log"], [role="marquee"], [role="timer"]';

/** Nodes this file put in the document, removed after each case. */
const mounted = [];

function mount(node) {
  document.body.append(node);
  mounted.push(node);
  return node;
}

afterEach(() => {
  while (mounted.length > 0) mounted.pop().remove();
});

/**
 * Every element in the document, INCLUDING inside every open shadow root.
 *
 * A11Y-004 fixes the count at one page-wide, and a widget's content is inside a shadow
 * root by construction — `03-module-topology.md` requires those roots to be open, which
 * is what makes this walk possible at all and is the same property axe-core depends on. A
 * count taken with `document.querySelectorAll` alone would report one region on a page
 * where every widget had its own, because it would never look where widgets live.
 */
function everyElement(root = document) {
  const found = [];
  for (const element of root.querySelectorAll('*')) {
    found.push(element);
    if (element.shadowRoot) found.push(...everyElement(element.shadowRoot));
  }
  return found;
}

const liveElementsIn = (root = document) =>
  everyElement(root).filter(
    (element) => element.matches(LIVE_SELECTOR) && element.getAttribute('aria-live') !== 'off',
  );

/**
 * A stand-in for a mounted widget: a custom element with an OPEN shadow root and content
 * of its own.
 *
 * Registered once, because `customElements.define` throws on a second call for one name.
 */
const WIDGET_TAG = 'wn-live-region-fixture-widget';
if (!customElements.get(WIDGET_TAG)) {
  customElements.define(
    WIDGET_TAG,
    class extends HTMLElement {
      constructor() {
        super();
        const root = this.attachShadow({ mode: 'open' });
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'An option inside a widget';
        button.dataset.fixture = 'inside-shadow-root';
        root.append(button);
      }
    },
  );
}

describe('single-region', () => {
  it('finds exactly one, in the viewer’s tree, with none in the widget’s root', () => {
    const viewerRoot = mount(document.createElement('div'));
    viewerRoot.dataset.viewerRoot = '';
    const region = createLiveRegion(document);
    viewerRoot.append(region);

    const widget = mount(document.createElement(WIDGET_TAG));

    // ANTI-VACUITY FIRST, AND IT IS THE ASSERTION THAT MAKES THE REST MEAN ANYTHING.
    // "No live region inside the widget" is satisfied outright by a walk that never
    // entered the shadow root. So prove the walk gets in before concluding anything from
    // what it did not find there.
    const insideTheRoot = everyElement().filter(
      (element) => element.dataset?.fixture === 'inside-shadow-root',
    );
    expect(insideTheRoot).toHaveLength(1);

    // The count, not "at least one". Several regions on a page is the failure, and it is a
    // failure that only shows up once more than one thing has something to say.
    const live = liveElementsIn();
    expect(live).toHaveLength(1);
    expect(live[0]).toBe(region);
    expect(viewerRoot.contains(region)).toBe(true);
    expect(liveElementsIn(widget.shadowRoot)).toEqual([]);
  });

  it('carries the politeness and the atomicity the contract fixes', () => {
    const region = mount(createLiveRegion(document));

    // Polite and FIXED (D-17). `assertive` interrupts speech in progress, which is the
    // learner being told something else, and it would fight the focus-before-speak
    // ordering the queue exists to preserve.
    expect(region.getAttribute('aria-live')).toBe('polite');
    // Two verdicts sharing a prefix would otherwise be announced as the few words that
    // differ, which is unintelligible on its own.
    expect(region.getAttribute('aria-atomic')).toBe('true');
  });

  it('counts a widget’s implicit live role, not merely the explicit attribute', () => {
    // THE PROBE IN THE OTHER DIRECTION. The case above is satisfied by a query that
    // returns exactly one element for every input — including on a page where a widget
    // has broken A11Y-005. So put the forbidden thing in the forbidden place, using a
    // ROLE rather than the attribute, and require the count to notice.
    const region = mount(createLiveRegion(document));
    const widget = mount(document.createElement(WIDGET_TAG));
    expect(liveElementsIn()).toHaveLength(1);

    const offendingPanel = document.createElement('div');
    offendingPanel.setAttribute('role', 'status');
    offendingPanel.textContent = 'Correct!';
    widget.shadowRoot.append(offendingPanel);

    const live = liveElementsIn();
    expect(live).toHaveLength(2);
    expect(live).toContain(offendingPanel);

    offendingPanel.remove();
    expect(liveElementsIn()).toEqual([region]);
  });
});

describe('repeat-announcement', () => {
  /**
   * Record what the region held each time the platform reported a mutation, with the task
   * turn it was reported in.
   *
   * A MutationObserver rather than reading `textContent` back: what a screen reader
   * responds to is a MUTATION, and an implementation that assigned the same string would
   * leave `textContent` correct while the platform saw nothing at all. That is the exact
   * failure the blank-before-rewrite repair exists for, and reading the property back
   * cannot see it.
   */
  function watch(region) {
    const seen = [];
    let turn = 0;
    const observer = new MutationObserver(() => seen.push({ turn, text: region.textContent }));
    observer.observe(region, { childList: true, characterData: true, subtree: true });

    async function advance(turns) {
      for (let index = 0; index < turns; index += 1) {
        turn += 1;
        await nextTask();
      }
      return seen;
    }

    return { seen, advance, stop: () => observer.disconnect() };
  }

  it('mutates the region twice, in two separate tasks, for one repeated string', async () => {
    const region = mount(createLiveRegion(document));
    const announcer = createAnnouncer(region);
    const watcher = watch(region);
    const VERDICT = 'Passed. 3 of 4 correct.';

    announcer.announce('widget-a', VERDICT);
    announcer.announce('widget-a', VERDICT);
    const seen = await watcher.advance(5);
    watcher.stop();

    // THE BLANK IS ASSERTED RATHER THAN TOLERATED. Without it in the expected sequence a
    // future change that removed the blanking would not fail here — it would quietly
    // collapse two announcements into one.
    expect(seen.map((entry) => entry.text)).toEqual([VERDICT, '', VERDICT]);

    // AND THE THREE ARE IN THREE DIFFERENT TASKS. Two mutations of a live region within
    // one task are ONE mutation as far as the accessibility tree is concerned, so three
    // records sharing a turn would be the same failure wearing a passing test's clothes.
    expect(new Set(seen.map((entry) => entry.turn)).size).toBe(3);
  });

  it('mutates once for one announcement — so three records is not this file’s baseline', async () => {
    // ANTI-VACUITY. Three records could be an artefact of how `textContent` assignment
    // mutates a node rather than evidence of a repair. One announcement producing exactly
    // one record is what rules that out.
    const region = mount(createLiveRegion(document));
    const announcer = createAnnouncer(region);
    const watcher = watch(region);

    announcer.announce('widget-a', 'Passed.');
    const seen = await watcher.advance(4);
    watcher.stop();

    expect(seen.map((entry) => entry.text)).toEqual(['Passed.']);
  });

  it('mutates twice for two different strings, one per task', async () => {
    const region = mount(createLiveRegion(document));
    const announcer = createAnnouncer(region);
    const watcher = watch(region);

    announcer.announce('widget-a', 'Passed. 3 of 4 correct.');
    announcer.announce('widget-b', 'Failed. 1 of 4 correct.');
    const seen = await watcher.advance(5);
    watcher.stop();

    expect(seen.map((entry) => entry.text)).toEqual([
      'Passed. 3 of 4 correct.',
      'Failed. 1 of 4 correct.',
    ]);
    expect(new Set(seen.map((entry) => entry.turn)).size).toBe(2);
  });
});

describe('live-region-visibility', () => {
  /**
   * Whether an element has been removed from the accessibility tree by being hidden.
   *
   * These are the two declarations UI-SPEC's A-4 table forbids, and it forbids them
   * because either one turns this into an announcement channel that announces nothing —
   * and does it silently, which is the whole class of failure this subsystem lives
   * inside.
   */
  function hiddenFromAccessibilityTree(element) {
    const computed = getComputedStyle(element);
    return computed.display === 'none' || computed.visibility === 'hidden';
  }

  it('is visually hidden by the clip technique and not by either forbidden declaration', () => {
    const region = mount(createLiveRegion(document));
    const computed = getComputedStyle(region);

    expect(hiddenFromAccessibilityTree(region)).toBe(false);

    // ONE PIXEL, NOT ZERO. A zero-sized element is dropped from the accessibility tree by
    // some engines, which is the same silent silencing by another route.
    expect(computed.width).toBe('1px');
    expect(computed.height).toBe('1px');
    expect(computed.position).toBe('absolute');
    expect(computed.overflow).toBe('hidden');
    expect(computed.clipPath).toBe('inset(50%)');
    // So a long message cannot wrap inside a one-pixel box and give the page a scroll
    // height (UI-SPEC E8).
    expect(computed.whiteSpace).toBe('nowrap');
  });

  it('would notice either forbidden declaration — the predicate discriminates', () => {
    // THE PROBE. `hiddenFromAccessibilityTree` returning `false` for the region is
    // satisfied by a predicate that returns `false` for everything, and a predicate that
    // did would let the region be silenced with no test failing anywhere.
    const withDisplay = mount(createLiveRegion(document));
    withDisplay.style.setProperty('display', 'none');
    expect(hiddenFromAccessibilityTree(withDisplay)).toBe(true);

    const withVisibility = mount(createLiveRegion(document));
    withVisibility.style.setProperty('visibility', 'hidden');
    expect(hiddenFromAccessibilityTree(withVisibility)).toBe(true);
  });

  it('gives the page no scroll height however long the announcement is', async () => {
    const region = mount(createLiveRegion(document));
    const announcer = createAnnouncer(region);

    const before = {
      height: document.documentElement.scrollHeight,
      width: document.documentElement.scrollWidth,
    };

    // Far longer than any real verdict, and far longer than the viewport. `aria-atomic`
    // means length affects speech duration and nothing visual, so there is no visual
    // failure mode to trade against here.
    const enormous = 'Passed. 3 of 4 correct. '.repeat(2000);
    announcer.announce('widget-a', enormous);
    await nextTask();

    expect(region.textContent).toBe(enormous);
    expect(document.documentElement.scrollHeight).toBe(before.height);
    expect(document.documentElement.scrollWidth).toBe(before.width);

    // THE CONTROL, WITHOUT WHICH THE ASSERTION ABOVE IS A MEASUREMENT THAT CANNOT MOVE.
    // The same text in an unclipped element must change the page, or "the page did not
    // change" says nothing about the clip.
    const unclipped = mount(document.createElement('div'));
    unclipped.textContent = enormous;
    expect(document.documentElement.scrollHeight).toBeGreaterThan(before.height);

    unclipped.remove();
    expect(document.documentElement.scrollHeight).toBe(before.height);
  });
});
