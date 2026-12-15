// What a learner meets when the container has nothing in it, has only one thing in it, or has a
// string nobody translated — and the region this widget must not create, in every one of those
// states.
//
// ── WHY THIS FILE EARNS THE BROWSER COST ──
//
// Every claim here is about the shape of a rendered tree rather than the value of a string. The
// Empty state's rule is not "show this sentence"; it is that the notice REPLACES THE WHOLE
// LAYOUT — no chrome band around nothing, no controls over an empty box — which is a question
// about what is in the shadow root and nothing else. And the live-region walk has to cross a
// real open shadow root: `A11Y-005` puts exactly one region on the page and puts it in the HOST,
// and a second one inside this widget's root competes with it for a screen reader's attention
// with no rule about which wins.
//
// ── THE ABSENCES ARE ASSERTED BY ENUMERATING WHAT IS THERE ──
//
// `expect(band).toBeNull()` passes when the band is gone AND when the selector was misspelled,
// when the container never rendered, and when the fixture booted nothing. So the Empty case
// lists every element in the root and compares the whole list. A test that names what it expects
// cannot be satisfied by an empty page.
//
// ── AND THE LIVE-REGION CHECK WALKS THE TREE RATHER THAN QUERYING IT ──
//
// A query for `[aria-live]` misses `<output>`, which carries an implicit `role="status"` and is
// therefore a live region wearing a different name — UI-SPEC AG-5 had to name it explicitly for
// exactly that reason. So every node in the root is visited and four things are checked at each
// one. The walk runs in FOUR STATES, because a region created on a code path no test drives is
// invisible to a check that only ever looks at one.
//
// <!-- planner-discipline-allow: aria-live -->
// The live attribute and both live roles are NAMED in this file, in a check: the assertion that
// this widget creates no live region has to be able to look for one.
//
// ── THE SOURCE-SCAN HALF IS IN THE `no-live-region` TEST, AND NEITHER REPLACES THE OTHER ──
//
// `widgets/ordering/test/no-live-region.test.js` is the pattern: a scan of comment-stripped
// source, which sees every line including ones no test drives, but is defeated by a region
// composed from a variable or set through an attribute setter. This file is the behavioural
// half, which sees what actually ended up in the tree but only on the paths it walks. Deleting
// either loses something.

import { afterEach, describe, expect, it } from 'vitest';

import {
  boot,
  containerElement,
  containerEnvelope,
  settle,
  teardown,
  widgetEntry,
  CONTAINER_PATH,
  LEAF_PATH,
} from './fixture.js';

afterEach(teardown);

/**
 * Every element in a widget's own root, in document order, as `tag.class` strings.
 *
 * The whole tree rather than the top level, because "the notice replaces the layout" is false in
 * exactly the way a top-level check would miss: a band rendered INSIDE the notice's wrapper.
 *
 * @param {any} element
 * @returns {string[]}
 */
function tree(element) {
  /** @type {string[]} */
  const seen = [];
  const walk = (node) => {
    for (const child of node.children ?? []) {
      const classes = String(child.className ?? '').trim();
      seen.push(`${child.tagName.toLowerCase()}${classes === '' ? '' : `.${classes.replace(/\s+/g, '.')}`}`);
      walk(child);
    }
  };
  walk(element.renderRoot);
  return seen;
}

/** Every element node in a widget's own root, as nodes. */
function nodes(element) {
  /** @type {Element[]} */
  const found = [];
  const walk = (node) => {
    for (const child of node.children ?? []) {
      found.push(child);
      walk(child);
    }
  };
  walk(element.renderRoot);
  return found;
}

/**
 * The four things that make a node a live region, checked one node at a time.
 *
 * FOUR NAMED CHECKS RATHER THAN ONE SELECTOR STRING, so a failure says WHICH of them matched.
 * `status` and `alert` are named individually because those are the two UI-SPEC AG-5 and
 * `A11Y-005` name; the remaining implicitly-live roles are swept together underneath, so a role
 * nobody thought about is a failure rather than a gap.
 *
 * @param {Element} node
 * @returns {string[]} The reasons this node is a live region. Empty is the only passing answer.
 */
function liveRegionReasons(node) {
  const reasons = [];
  if (node.hasAttribute('aria-live')) reasons.push('aria-live');
  if (node.getAttribute('role') === 'status') reasons.push('role=status');
  if (node.getAttribute('role') === 'alert') reasons.push('role=alert');
  if (node.tagName === 'OUTPUT') reasons.push('<output>');

  // The rest of the roles with implicit live semantics. Not part of the four, and here so that
  // the four are a floor rather than a ceiling.
  const role = node.getAttribute('role');
  if (role === 'log' || role === 'marquee' || role === 'timer') reasons.push(`role=${role}`);
  return reasons;
}

/**
 * Walk a widget's whole root and report every live region in it, with the node count walked.
 *
 * The count is returned rather than discarded because "no live regions found" is what a walk
 * over zero nodes reports too.
 *
 * @param {any} element
 * @returns {{walked: number, regions: string[]}}
 */
function liveRegionScan(element) {
  const all = nodes(element);
  const regions = all.flatMap((node) =>
    liveRegionReasons(node).map((reason) => `${node.tagName.toLowerCase()}: ${reason}`),
  );
  return { walked: all.length, regions };
}

/** A container with exactly one slot: a sequence with no ends (SQ-5). */
const singleStepEnvelope = () => ({
  schemaVersion: 1,
  contentInstanceId: 'notices-single-step',
  widgets: [
    widgetEntry(
      { widgetId: 'assembly', path: CONTAINER_PATH },
      {
        slots: [{ slotId: 'only', childWidgetId: 'child-alpha', label: 'The only step' }],
        aggregationPolicy: 'mean',
        unattemptedChildPolicy: 'exclude-from-denominator',
      },
    ),
    widgetEntry({ widgetId: 'child-alpha', path: LEAF_PATH }),
  ],
});

/**
 * Boot with the document declaring a language this bundle ships no catalog for.
 *
 * DRIVEN THROUGH A REAL LANGUAGE TAG rather than by deleting a key from the imported catalog.
 * `A11Y-010` makes the content language the host's to push, `preferences.js` reads it off the
 * document, and `zz` resolves to no catalog — so every key falls through to the tier-two
 * treatment by the route a real host takes. Mutating the shipped catalog object instead would
 * leak into every other case in the project's suite, and would test the resolver rather than
 * whether the component goes through it.
 *
 * @param {object} content
 * @returns {Promise<{root: HTMLElement, viewer: any}>}
 */
async function bootUntranslated(content) {
  const previous = document.documentElement.getAttribute('lang');
  document.documentElement.setAttribute('lang', 'zz');
  try {
    return await boot(content);
  } finally {
    if (previous === null) document.documentElement.removeAttribute('lang');
    else document.documentElement.setAttribute('lang', previous);
  }
}

describe('container-empty-state', () => {
  it('container-empty-state replaces the whole layout rather than framing nothing (E1, L-0)', async () => {
    const { root } = await boot(containerEnvelope({ slots: [] }));
    const container = containerElement(root);

    // ── THE WHOLE TREE, ENUMERATED. This is the assertion, and its form is the point: it names
    // every element the Empty state renders, so a band, a controls row, a slot region or a
    // readout appearing here is a failure by construction rather than by four separate
    // `toBeNull` checks somebody could forget to add a fifth to. ──
    expect(tree(container)).toEqual(['div.root', 'div.notice', 'p.notice-heading', 'p.notice-body']);

    // And the sentences are the shipped ones. C-1: the fault is named and it is not the
    // learner's; the two sentences describe content PUBLISHED empty rather than content that
    // failed to load, which is a different fact and says so.
    const text = container.renderRoot.textContent.replace(/\s+/g, ' ').trim();
    expect(text).toContain('This activity has no steps');
    expect(text).toContain('Ask whoever published this content to correct it.');
    expect(text.toLowerCase()).not.toContain('your');
  });

  it('container-empty-state renders no slot, no control and no readout even after the host pushes one', async () => {
    // A CONTAINER WITH NOTHING IN IT CAN STILL BE PUSHED AN AGGREGATE, and the Empty state must
    // not grow a score line when it is. This is the code path the enumeration above cannot
    // reach, because it only ever looks at the state the container booted into.
    const { root } = await boot(containerEnvelope({ slots: [] }));
    const container = containerElement(root);

    container.aggregate = { state: 'scored', value: 0.5 };
    container.slotAvailability = { nothing: false };
    await settle();

    expect(tree(container)).toEqual(['div.root', 'div.notice', 'p.notice-heading', 'p.notice-body']);
  });

  it('container-empty-state wraps within the notice with no inner scroller at 320px (E5)', async () => {
    // ── THE OVERFLOW ROW, MEASURED RATHER THAN INSPECTED ──
    //
    // `scrollWidth` exceeding `clientWidth` is exactly the condition "there is content the
    // learner cannot see without scrolling this box", and it is what a horizontal scroller
    // inside a notice looks like from the outside. 320px is the narrowest viewport the contract
    // designs for, and the Empty body is the longest string this widget ships.
    const { root } = await boot(containerEnvelope({ slots: [] }));
    root.style.width = '320px';
    const container = containerElement(root);
    await settle();

    const notice = container.renderRoot.querySelector('.notice');
    expect(notice.scrollWidth).toBeLessThanOrEqual(notice.clientWidth);

    // AND THE BOX IS REALLY NARROW, so the equality above is not the equality of a box that was
    // never constrained. 320 minus the rail and the padding, whatever the tokens make those.
    expect(notice.clientWidth).toBeGreaterThan(0);
    expect(notice.clientWidth).toBeLessThanOrEqual(320);
    expect(getComputedStyle(notice).overflowX).toBe('visible');
  });
});

describe('container-single-step-no-controls', () => {
  it('container-single-step-no-controls renders neither control AND still says where the learner is (SQ-5)', async () => {
    // ── BOTH HALVES, AND THE SECOND IS THE ONE THAT WOULD ROT ──
    //
    // A case that only checked the controls are gone would pass on a container that had also
    // concealed the position — which is the plausible over-correction, because "there is no
    // sequence" reads like a reason to hide the sequence chrome as well. `Step 1 of 1` is not
    // redundant: it tells a learner this activity is one step rather than the first of several.
    const { root } = await boot(singleStepEnvelope());
    const container = containerElement(root);

    expect(container.renderRoot.querySelector('.controls')).toBeNull();
    expect(container.renderRoot.querySelectorAll('.step-control')).toHaveLength(0);
    expect(container.renderRoot.querySelector('.step-status').textContent.replace(/\s+/g, ' ').trim()).toBe('Step 1 of 1');

    // THE WHOLE TREE, so "no controls" is a statement about what is rendered rather than about
    // one selector. The band, the heading, the status line and the one slot are all still here.
    expect(tree(container)).toEqual([
      'div.root',
      'div.band',
      'p.step-heading',
      'p.step-status',
      'span.step-position',
      'div.slot-region',
      'div.step.is-current',
      'slot',
    ]);
  });

  it('container-single-step-no-controls is not the Empty state wearing a different name', async () => {
    // ANTI-VACUITY ACROSS THE TWO STATES. Both cases above would pass against a container that
    // rendered the Empty notice for a one-slot list, because a notice has no controls either.
    const { root } = await boot(singleStepEnvelope());
    const container = containerElement(root);

    expect(container.renderRoot.querySelector('.notice')).toBeNull();
    expect(container.renderRoot.querySelector('slot')).not.toBeNull();
    expect(container.renderRoot.querySelector('.step-heading').textContent.trim()).toBe('The only step');
  });
});

describe('container-catalog-fallback', () => {
  it('container-catalog-fallback renders the KEY ITSELF, verbatim, and nothing around it (CW-3)', async () => {
    // Phase 3's I-2. Never blank, never a hardcoded English string, and never the key with
    // decoration around it: a raw `container.empty.heading` on screen is searchable and
    // obviously wrong, a blank notice reads as a design decision, and an English fallback is
    // worst of the three because it looks finished.
    const { root } = await bootUntranslated(containerEnvelope({ slots: [] }));
    const container = containerElement(root);

    // EXACT EQUALITY, NOT `toContain`. `toContain` would pass on `Missing: container.empty.heading`
    // and on the key inside a longer English sentence, which are the two decorated forms the
    // contract rules out.
    expect(container.renderRoot.querySelector('.notice-heading').textContent.trim()).toBe('container.empty.heading');
    expect(container.renderRoot.querySelector('.notice-body').textContent.trim()).toBe('container.empty.body');
  });

  it('container-catalog-fallback renders a CONTROL name it cannot resolve as the key, never as a blank name', async () => {
    // THE SAME RULE WHERE IT MATTERS MOST ON THIS WIDGET. A blank notice is an unhelpful
    // sentence; a blank accessible name is a BUTTON NOBODY CAN IDENTIFY, on a widget a learner
    // operates through two buttons and nothing else. The visible text IS the accessible name
    // here (CW-1, C-3), so the key on screen is also the key a screen reader says.
    const { root } = await bootUntranslated(containerEnvelope());
    const container = containerElement(root);

    expect(container.renderRoot.querySelector('[part="previous"]').textContent.trim()).toBe('container.previous.label');
    expect(container.renderRoot.querySelector('[part="next"]').textContent.trim()).toBe('container.next.label');
    expect(container.renderRoot.querySelector('.step-position').textContent.trim()).toBe('container.step.position');
  });

  it('container-catalog-fallback marks the unresolved string, and does not mark a resolved one', async () => {
    // `04-UI-SPEC.md` E4's `partial` row: the key is shown verbatim in the muted treatment.
    // Asserted as the class the stylesheet keys the colour off, because the colour itself is a
    // token a platform may legitimately override — the CLAIM is that the widget marks the string
    // as unresolved, not that it paints one particular hex value.
    //
    // AND THE SECOND HALF IS THE ANTI-VACUITY: a class applied unconditionally would satisfy the
    // first half exactly, and would put the muted colour on every notice this widget renders.
    const { root: untranslated } = await bootUntranslated(containerEnvelope({ slots: [] }));
    const unresolved = containerElement(untranslated);
    expect(unresolved.renderRoot.querySelector('.notice-heading').classList.contains('unresolved')).toBe(true);
    expect(unresolved.renderRoot.querySelector('.notice-body').classList.contains('unresolved')).toBe(true);

    const { root: english } = await boot(containerEnvelope({ slots: [] }));
    const resolved = containerElement(english);
    expect(resolved.renderRoot.querySelector('.notice-heading').classList.contains('unresolved')).toBe(false);
    expect(resolved.renderRoot.querySelector('.notice-body').classList.contains('unresolved')).toBe(false);
  });

  it('container-catalog-fallback leaves the author own label alone, because a label is not a key', async () => {
    // THE DISTINCTION A FALLBACK RULE MOST EASILY LOSES. `Warm up` is the AUTHOR's slot label,
    // in whatever language they wrote the content in; it is in no catalog, this bundle cannot
    // translate it, and a fallback that reached for a key here would blank the one string on
    // screen that was never ours to resolve.
    const { root } = await bootUntranslated(containerEnvelope());
    const container = containerElement(root);

    expect(container.renderRoot.querySelector('.step-heading').textContent.trim()).toBe('Warm up');
    expect(container.renderRoot.querySelector('.step-heading').classList.contains('unresolved')).toBe(false);
  });
});

describe('container-live-region-absent', () => {
  it('container-live-region-absent creates no region in any of the four states (A11Y-005, AG-5)', async () => {
    // ── FOUR STATES, BECAUSE A REGION CREATED ON ONE PATH IS INVISIBLE TO A CHECK ON ANOTHER ──
    //
    // Populated, empty, single-step and populated-with-the-current-step-locked. The last is the
    // one worth having: the lock is the fact that most looks like it wants announcing, and
    // reaching for a region to carry it is what somebody implementing GT-4 in a hurry writes.
    // It works perfectly in a manual test, which is exactly what makes it a browser case rather
    // than a code review.
    const populated = containerElement((await boot(containerEnvelope())).root);
    const empty = containerElement((await boot(containerEnvelope({ slots: [] }))).root);
    const single = containerElement((await boot(singleStepEnvelope())).root);

    const locked = containerElement((await boot(containerEnvelope())).root);
    locked.slotAvailability = { intro: false, finale: true };
    await settle();
    expect(locked.renderRoot.querySelector('.step-locked')).not.toBeNull();

    const scans = {
      populated: liveRegionScan(populated),
      empty: liveRegionScan(empty),
      single: liveRegionScan(single),
      locked: liveRegionScan(locked),
    };

    for (const [state, scan] of Object.entries(scans)) {
      expect(scan.regions, `${state} contains a live region`).toEqual([]);
    }

    // ── THE WALK IS VISIBLY NON-TRIVIAL. "No live regions found" is also what a walk over zero
    // nodes reports, so every state asserts it actually visited something, and the populated
    // state — the richest tree this widget renders — asserts a floor high enough that a walk
    // that stopped at the first level could not reach it. ──
    // The four counts are MEASURED against the trees these states render — 22, 4, 8 and 23, the
    // last being the populated tree plus the `Locked` marker. (22, not 13, since the widget polish:
    // the steps bar and its two segments, and an arrow icon of three nodes in each control.) Exact rather than a floor, and
    // deliberately so: a change to the rendered tree should bring somebody back to this file to
    // re-run the walk, rather than sliding under a lower bound that was chosen to be safe.
    expect(scans.populated.walked).toBe(22);
    expect(scans.empty.walked).toBe(4);
    expect(scans.single.walked).toBe(8);
    expect(scans.locked.walked).toBe(23);
  });

  it('container-live-region-absent creates none across a complete interaction either', async () => {
    // THE STATE THE INITIAL-RENDER SCAN CANNOT REACH: a region created AT ANNOUNCE TIME. Making
    // one to carry the step announcement is the single most natural way to implement announcing
    // a step change — and the container really does announce, so this case drives the exact
    // handler where the violation would be written.
    const { root, viewer } = await boot(containerEnvelope());
    const container = containerElement(root);
    const said = [];
    viewer.internals.announcer.onWrite((text) => {
      if (text !== '') said.push(text);
    });

    container.renderRoot.querySelector('[part="next"]').click();
    await settle();
    container.renderRoot.querySelector('[part="next"]').click();
    await settle();
    container.renderRoot.querySelector('[part="previous"]').click();
    await settle();

    // The announcements really happened, so the absence below is not the absence of any
    // announcement at all.
    expect(said).toHaveLength(3);
    expect(liveRegionScan(container).regions).toEqual([]);
  });

  it('container-live-region-absent finds the region it is looking for when there is one', async () => {
    // ── THE INSTRUMENT, PROVED AGAINST A KNOWN POSITIVE ──
    //
    // Four negative results in four states are also what a scan with a typo in every check
    // returns. The host's own region is the control: `A11Y-004` puts exactly one on the page,
    // this scan is pointed at it, and it must be found. If this case ever goes green while
    // reporting nothing, every other case in this describe block is worthless.
    const { root } = await boot(containerEnvelope());
    const container = containerElement(root);

    const hostRegion = document.querySelector('[data-wn-live-region]');
    expect(hostRegion).not.toBeNull();
    expect(liveRegionReasons(hostRegion).length).toBeGreaterThan(0);

    // AND THE HOST'S ONE IS NOT INSIDE THIS WIDGET, which is the whole arrangement `A11Y-005`
    // specifies: one region, owned by the host, outside every widget's root.
    expect(container.renderRoot.contains(hostRegion)).toBe(false);

    // The three shapes a widget-created region takes, each proved detectable on a node this
    // test builds — so the four checks are known to work rather than known to be spelled.
    const live = document.createElement('div');
    live.setAttribute('aria-live', 'polite');
    expect(liveRegionReasons(live)).toEqual(['aria-live']);

    const status = document.createElement('div');
    status.setAttribute('role', 'status');
    expect(liveRegionReasons(status)).toEqual(['role=status']);

    const alert = document.createElement('div');
    alert.setAttribute('role', 'alert');
    expect(liveRegionReasons(alert)).toEqual(['role=alert']);

    // `<output>` is the one UI-SPEC AG-5 had to name explicitly, because its live semantics are
    // implicit and a query for `[aria-live]` or a live role misses it entirely.
    expect(liveRegionReasons(document.createElement('output'))).toEqual(['<output>']);
  });
});
