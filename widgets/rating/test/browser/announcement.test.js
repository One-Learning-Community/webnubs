// What the widget says when a learner chooses, how often it says it, and the region it must
// not create in order to say any of it.
//
// THE SUBJECT IS THE WIDGET'S CALLS, NOT THE HOST'S DELIVERY, and the two are different facts.
// `A11Y-004` puts the single live region in the HOST, in the host's own node tree;
// `packages/viewer/src/announce.js` owns the queue, the per-widget fairness and the drop
// policy, and it has its own tests. A widget test that asserted what reached a region would be
// asserting the viewer through a widget, and it would go green or red for reasons that have
// nothing to do with this widget. So the recording host's `announcements` array is the subject
// throughout: it records that the call was made, with what, and how many times.
//
// ── THE COUNT IS AN ASSERTION IN ITS OWN RIGHT ──
//
// `A11Y-009` puts coalescing on the HOST — it MAY drop or coalesce from a widget that enqueues
// faster than the queue drains — because the host is the only party that can see the whole
// queue. A widget-side debounce is only observable as a COUNT, and this widget is unusually
// exposed to the temptation: selection follows focus in a native radio group, so a learner
// arrowing across a five-point scale genuinely does produce four announcements in quick
// succession. That is correct. A widget that coalesced them would be compensating for a
// service it is forbidden to assume anything about, on the wrong side of the boundary, and
// every assertion about announcement CONTENT would still pass.
//
// ── ONE CALL, ONE STRING, AND THE REASON IS THE HOST'S REQUIREMENT RATHER THAN THIS WIDGET'S ──
//
// `A11Y-007` targets the host: it must not write an announcement into the live region in the
// same task as the one before it. So two calls for one choice hand the host two announcements
// a task apart to sequence, and "recorded" followed by "3 of 5" is either spoken as two
// fragments or assembled by the host in an order this widget never chose. The position travels
// inside the same sentence, and the assertion below is that ONE call carries BOTH facts —
// checked as one string rather than as two calls whose contents happen to be right.
//
// ── THE LIVE-REGION CHECK IS A DOM QUERY, AND THIS IS THE THIRD PLACE IT RUNS ──
//
// `test/browser/notices.test.js` queries the notice states and a full interaction; the source scan
// lives in `test/no-live-region.test.js`. This file covers the state closest to the violation: the
// moment the announcement is made. Creating a region to carry it is the single most natural
// way to implement announcing a choice — it is what somebody reaching for the obvious solution
// writes, and it works perfectly in a manual test.
//
// <!-- planner-discipline-allow: aria-live -->
// The live attribute is NAMED in this file, in a selector, on purpose: the check that proves
// this widget creates no live region has to be able to look for one.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import enCatalog from '../../src/messages/en.json' with { type: 'json' };
import { all, mount, recordingHost, scaleConfig, settle } from './fixture.js';

let host = null;
const mounted = [];

/** @param {HTMLElement} element */
function track(element) {
  mounted.push(element);
  return element;
}

beforeEach(() => {
  host = recordingHost();
});

afterEach(() => {
  host?.detach();
  host = null;
  while (mounted.length > 0) mounted.pop().remove();
  vi.restoreAllMocks();
});

/** Every ARIA role that carries implicit live semantics. A closed list, spelled out. */
const IMPLICITLY_LIVE_ROLES = ['alert', 'status', 'log', 'marquee', 'timer'];

const LIVE_REGION_SELECTORS = [
  '[aria-live]',
  ...IMPLICITLY_LIVE_ROLES.map((role) => `[role="${role}"]`),
];

/**
 * @param {HTMLElement} element
 * @returns {HTMLElement[]}
 */
const liveRegions = (element) =>
  LIVE_REGION_SELECTORS.flatMap((selector) => all(element, selector));

/**
 * The sentence, resolved from the catalog the widget ships.
 *
 * BUILT FROM THE CATALOG RATHER THAN WRITTEN OUT, so that a translator changing the sentence
 * changes this expectation with it, and a refactor of the catalog's SHAPE does not. The
 * substitution is done here by the same rule the resolver uses, which is deliberate: what is
 * under test is that the ELEMENT went through the resolver with the right values, not that the
 * resolver works — `test/browser/element.test.js` and the resolver's own callers cover that.
 *
 * @param {{label: string, n: number, total: number}} values
 * @returns {string}
 */
function expectedSentence(values) {
  const template = enCatalog['rating.announce.selected.other'];
  return template
    .replaceAll('{label}', values.label)
    .replaceAll('{n}', String(values.n))
    .replaceAll('{total}', String(values.total));
}

/**
 * @param {HTMLElement} element
 * @param {number} index
 * @returns {Promise<void>}
 */
async function choose(element, index) {
  all(element, 'input[type="radio"]')[index].click();
  await settle(element);
}

describe('rating-announcement', () => {
  it('rating-announcement makes exactly one announce call per recorded choice', async () => {
    const element = track(await mount(scaleConfig()));

    await choose(element, 3);

    expect(host.announcements).toHaveLength(1);
  });

  it('rating-announcement passes one composed string carrying both the label and the position', async () => {
    // ONE STRING, NOT TWO CALLS WHOSE CONTENTS HAPPEN TO BE RIGHT. Asserted as a single
    // argument of type string, then as the whole sentence — because "the label is in there
    // somewhere" is also true of two fragments the host would have to assemble.
    const element = track(await mount(scaleConfig()));

    await choose(element, 3);

    const [message] = host.announcements;
    expect(typeof message).toBe('string');
    expect(message).toBe(expectedSentence({ label: 'Agree', n: 4, total: 5 }));
    expect(message).toContain('Agree');
    expect(message).toContain('4');
    expect(message).toContain('5');
  });

  it('rating-announcement announces the label a learner reads and never the identifier that travels', async () => {
    // The two are deliberately different in the fixture, so an announcement built from the
    // wrong one cannot pass by coincidence. A learner hearing `agree` instead of `Agree` is
    // hearing a database key read aloud.
    const element = track(await mount(scaleConfig()));

    await choose(element, 0);

    const [message] = host.announcements;
    expect(message).toContain('Strongly disagree');
    expect(message).not.toContain('disagree-strong');
  });

  it('rating-announcement makes one call per choice and does not coalesce a burst', async () => {
    // `A11Y-009` puts coalescing on the host. Four choices in quick succession are four
    // announcements, and the host's bounded queue is what handles the burst. A widget-side
    // debounce is only observable here, as a count.
    const element = track(await mount(scaleConfig()));

    await choose(element, 0);
    await choose(element, 1);
    await choose(element, 2);
    await choose(element, 3);

    expect(host.announcements).toHaveLength(4);
    expect(new Set(host.announcements).size).toBe(4);
  });

  it('rating-announcement leaves the rendered tree carrying no live region afterwards', async () => {
    // THE STATE THE NOTICE FILE CANNOT REACH: a region created to carry THIS announcement.
    const element = track(await mount(scaleConfig()));

    await choose(element, 3);

    expect(host.announcements).toHaveLength(1);
    expect(liveRegions(element)).toHaveLength(0);
  });

  it('rating-announcement finds a region when one is planted, so the check above is not vacuous', async () => {
    const element = track(await mount(scaleConfig()));
    await choose(element, 3);

    for (const [attribute, value] of [
      ['aria-live', 'polite'],
      ...IMPLICITLY_LIVE_ROLES.map((role) => ['role', role]),
    ]) {
      const planted = document.createElement('p');
      planted.setAttribute(attribute, value);
      element.renderRoot.append(planted);

      expect(liveRegions(element), `${attribute}="${value}"`).toHaveLength(1);

      planted.remove();
    }

    expect(liveRegions(element)).toHaveLength(0);
  });

  it('rating-announcement records the choice even when the host announce service throws', async () => {
    // `01-element-contract.md`: a widget must not depend on announcement delivery. The
    // selected radio's own state is what a screen reader reads back on the control itself, so
    // a dropped announcement costs the learner the summary and never the fact.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ announceThrows: true });

    const element = track(await mount(scaleConfig()));
    await choose(element, 3);

    const checked = all(element, 'input[type="radio"]').find((input) => input.checked);
    expect(checked.value).toBe('agree');
    expect(host.events.some((event) => event.verb === 'item.responded')).toBe(true);
    expect(host.stored).toEqual({ stateVersion: 1, payload: { p: 'agree' } });
  });

  it('rating-announcement announces nothing for a restoration', async () => {
    // A RESTORE IS NOT A CHOICE. Announcing one would tell a learner they had just selected
    // something at the moment the page finished loading, which is both untrue and, on a
    // screen reader, indistinguishable from an answer somebody else gave.
    const config = scaleConfig();
    host.detach();
    host = recordingHost({ stored: { stateVersion: 1, payload: { p: 'agree' } } });

    const element = track(await mount(config));
    await settle(element);

    const checked = all(element, 'input[type="radio"]').find((input) => input.checked);
    expect(checked.value).toBe('agree');
    expect(host.announcements).toEqual([]);
  });
});
