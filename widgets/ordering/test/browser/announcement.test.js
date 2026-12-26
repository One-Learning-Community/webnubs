// What the widget says when a learner moves something, how often it says it, in what order it
// says it relative to the focus move, and the region it must not create in order to say any of it.
//
// THE SUBJECT IS THE WIDGET'S CALLS, NOT THE HOST'S DELIVERY. `A11Y-005` puts the single live
// region in the HOST's own node tree, and `packages/viewer/src/announce.js` owns the queue, the
// per-widget fairness and the drop policy, with its own tests. A widget test that asserted what
// reached a region would be asserting the viewer through a widget, and it would go green or red
// for reasons that have nothing to do with this widget. So the recording host's `announcements`
// array is the subject throughout: it records that the call was made, with what, and how often.
//
// ══ THIS WIDGET IS THE ONE WHERE THE ANNOUNCEMENT IS THE PRIMARY FEEDBACK, NOT A COURTESY ══
//
// On every earlier widget in the line the announcement restates something a learner can already
// perceive: a radio is checked, a card is turned, a field holds what was typed. A reorder produces
// no verdict, no selection mark and no colour change — the ONLY evidence that a move happened, or
// was refused, is where the item now sits, which is precisely the thing a learner using a screen
// reader cannot glance at. So the count assertions below are not pedantry about a nice-to-have.
// One dropped announcement here is one operation a learner performed and was never told about.
//
// ══ THE COUNT IS AN ASSERTION IN ITS OWN RIGHT, IN BOTH DIRECTIONS ══
//
// `A11Y-007` forbids the host writing two announcements into the live region in the same task,
// and its rationale is why: two mutations within one task are ONE mutation as far as the
// accessibility tree is concerned, so the first is not delayed — it is never spoken. A widget
// announcing "moved up" and then "position 2 of 5" would reliably say only the second. Asserted
// as EXACTLY one rather than at least one.
//
// `A11Y-009` puts coalescing on the HOST, because the host is the only party that can see the
// whole queue. A widget-side debounce is observable ONLY as a count, and every assertion about
// announcement CONTENT would still pass with one in place. A widget that rate-limited itself would
// be guessing about a queue it cannot see and dropping the one announcement the host was about to
// deliver.
//
// ══ THE ORDERING OF FOCUS AND SPEECH IS A REAL ASSERTION AND NEEDED A REAL OBSERVABLE ══
//
// `A11Y-008` puts the focus move first. The reverse order LOSES the announcement rather than
// merely reordering it: moving focus interrupts speech in progress, so the sentence is cut off by
// the accessible name of whatever just received focus. Neither the call list nor the DOM records
// that ordering on its own, so it is made observable here — a `focusin` listener and a wrapper
// around the host's own `announce` push into ONE array, and the array is the record.
//
// <!-- planner-discipline-allow: aria-live -->
// The live attribute is NAMED in this file, in a selector, on purpose: the check that proves this
// widget creates no live region has to be able to look for one.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import enCatalog from '../../src/messages/en.json' with { type: 'json' };
import {
  all,
  controlsAt,
  mount,
  orderingConfig,
  recordingHost,
  renderedLabels,
  settle,
} from './fixture.js';

/**
 * The chord this widget happens to answer to.
 *
 * NOT NORMATIVE. See `./keyboard.test.js`'s header: §5's preamble specifies behaviour rather than
 * technique, and a conformance assertion pinning the key would fail a correct widget. It is named
 * here only because one case below has to be driven by the keyboard specifically — the ordering of
 * focus against speech is a property of the path a keyboard takes.
 */
const MOVE_CHORD_EARLIER = 'ArrowUp';

/** Every ARIA role that carries implicit live semantics. A closed list, spelled out. */
const IMPLICITLY_LIVE_ROLES = ['alert', 'status', 'log', 'marquee', 'timer'];

const LIVE_REGION_SELECTORS = [
  '[aria-live]',
  ...IMPLICITLY_LIVE_ROLES.map((role) => `[role="${role}"]`),
];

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

/**
 * @param {HTMLElement} element
 * @returns {HTMLElement[]}
 */
const liveRegions = (element) =>
  LIVE_REGION_SELECTORS.flatMap((selector) => all(element, selector));

/** @param {HTMLElement} element */
const rows = (element) => all(element, 'li.item');

/**
 * @param {HTMLElement} element
 * @param {string} label
 * @returns {HTMLElement}
 */
function rowFor(element, label) {
  const found = rows(element).find(
    (row) => row.querySelector('.item-label').textContent.trim() === label,
  );
  if (found === undefined) throw new Error(`no row is labelled "${label}"`);
  return found;
}

/**
 * The sentence, resolved from the catalogue the widget ships.
 *
 * BUILT FROM THE CATALOGUE RATHER THAN WRITTEN OUT, so a translator changing the sentence changes
 * this expectation with it, and a refactor of the catalogue's SHAPE does not. The fixture has four
 * items, so the plural category is `other` — the category is chosen on the TOTAL, because the
 * total is the noun the sentence counts.
 *
 * @param {'moved'|'refused'} outcome
 * @param {{label: string, n: number, total: number}} values
 * @returns {string}
 */
function expectedAnnouncement(outcome, values) {
  return enCatalog[`ordering.announce.${outcome}.other`]
    .replaceAll('{label}', values.label)
    .replaceAll('{n}', String(values.n))
    .replaceAll('{total}', String(values.total));
}

/**
 * Move an item one place earlier by pressing its own control.
 *
 * @param {HTMLElement} element
 * @param {string} label
 * @returns {Promise<void>}
 */
async function moveEarlierByLabel(element, label) {
  const index = rows(element).indexOf(rowFor(element, label));
  controlsAt(element, index).earlier.click();
  await settle(element);
}

describe('reorder-announcement', () => {
  it('reorder-announcement makes exactly one announce call for one successful move', async () => {
    const element = track(await mount(orderingConfig()));

    await moveEarlierByLabel(element, 'Boil the water');

    expect(host.announcements).toHaveLength(1);
  });

  it('reorder-announcement makes exactly one announce call for one REFUSED move', async () => {
    // The refusal is the half that a test asserting arrangements alone cannot see. A refusal that
    // silently does nothing and a refusal that announces leave identical lists behind, and the
    // silent one is the failure `A11Y-015`'s rationale exists to prevent.
    const element = track(await mount(orderingConfig()));
    const first = renderedLabels(element)[0];

    await moveEarlierByLabel(element, first);

    expect(host.announcements).toHaveLength(1);
    expect(host.announcements[0]).toBe(
      expectedAnnouncement('refused', { label: first, n: 1, total: 4 }),
    );
  });

  it('reorder-announcement passes ONE composed string carrying both the item and its new position', async () => {
    // ONE STRING, NOT TWO CALLS WHOSE CONTENTS HAPPEN TO BE RIGHT. Asserted as a single argument
    // of type string and then as the whole sentence, because "the label is in there somewhere" is
    // also true of two fragments the host would have to assemble in an order this widget never
    // chose.
    const element = track(await mount(orderingConfig()));

    await moveEarlierByLabel(element, 'Boil the water');

    const [message] = host.announcements;
    expect(typeof message).toBe('string');
    expect(message).toBe(
      expectedAnnouncement('moved', { label: 'Boil the water', n: 3, total: 4 }),
    );
    expect(message).toContain('Boil the water');
    expect(message).toContain('3');
    expect(message).toContain('4');
  });

  it('reorder-announcement announces the label a learner reads and never the identifier that travels', async () => {
    // The two are deliberately different in the fixture — `step-boil` is neither `Boil the water`
    // nor `1` — so an announcement built from the wrong one cannot pass by coincidence. A learner
    // hearing `step-boil` is hearing a database key read aloud.
    const element = track(await mount(orderingConfig()));

    await moveEarlierByLabel(element, 'Boil the water');

    expect(host.announcements[0]).toContain('Boil the water');
    expect(host.announcements[0]).not.toContain('step-boil');
  });

  it('reorder-announcement makes one call per move in a burst and coalesces nothing', async () => {
    // `A11Y-009` PUTS COALESCING ON THE HOST. Three presses with no await between them is the
    // burst a learner walking an item up a list actually produces, and it is the shape a
    // well-meaning widget-side debounce would collapse. The debounce is observable ONLY here, as a
    // count: every assertion about content above would still pass with one in place.
    const element = track(await mount(orderingConfig()));

    // No settle between the presses. `applyMove` flushes its own update synchronously, so these
    // three land in immediate succession rather than a turn apart.
    controlsAt(element, 3).earlier.click();
    controlsAt(element, 2).earlier.click();
    controlsAt(element, 1).earlier.click();
    await settle(element);

    expect(renderedLabels(element)[0]).toBe('Boil the water');
    expect(host.announcements).toHaveLength(3);
    // ALL THREE DELIVERED AND ALL THREE DIFFERENT. A widget that dropped the middle one would
    // still make three calls if it repeated one, so the positions are checked rather than the
    // count alone: the item passed through positions 3, 2 and 1.
    expect(host.announcements).toEqual([
      expectedAnnouncement('moved', { label: 'Boil the water', n: 3, total: 4 }),
      expectedAnnouncement('moved', { label: 'Boil the water', n: 2, total: 4 }),
      expectedAnnouncement('moved', { label: 'Boil the water', n: 1, total: 4 }),
    ]);
    expect(new Set(host.announcements).size).toBe(3);
  });

  it('reorder-announcement moves focus BEFORE it speaks (A11Y-008)', async () => {
    // THE ORDERING, MADE OBSERVABLE RATHER THAN ASSUMED. Neither the call list nor the DOM records
    // it on its own, so a `focusin` listener and a wrapper around the host's own `announce` push
    // into one array and the array is the record.
    //
    // The reverse order does not merely reorder two events — it LOSES the sentence. Moving focus
    // interrupts speech in progress, so an announcement enqueued first is cut off mid-word by the
    // accessible name of whatever just received focus.
    const element = track(await mount(orderingConfig()));

    /** @type {string[]} */
    const sequence = [];
    element.renderRoot.addEventListener('focusin', () => sequence.push('focus'));
    const deliver = element.services.announce;
    element.services.announce = (message) => {
      sequence.push('announce');
      // Read at the moment of the call: if focus had not moved yet, the moved item would not be
      // the focused one here. This is the same fact as the ordering above, said in the terms a
      // screen reader experiences it.
      sequence.push(
        element.renderRoot.activeElement?.querySelector('.item-label')?.textContent.trim() ??
          '(nothing focused)',
      );
      deliver(message);
    };

    rowFor(element, 'Boil the water').focus();
    sequence.length = 0;

    await userEvent.keyboard(`{Alt>}{${MOVE_CHORD_EARLIER}}{/Alt}`);
    await settle(element);

    expect(sequence).toEqual(['focus', 'announce', 'Boil the water']);
    expect(host.announcements).toHaveLength(1);
  });

  it('reorder-announcement lets the learner keep reordering when the host announce service throws', async () => {
    // `01-element-contract.md`: a widget must not depend on announcement delivery. The arrangement
    // on screen is what the learner and the record both rest on, and a host that throws is
    // defective under `CHANNEL-015` — which makes a widget that propagated the exception a second
    // fault on top of the first, in a learner's click handler, from a widget that did nothing
    // wrong.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    host.detach();
    host = recordingHost({ announceThrows: true });

    const element = track(await mount(orderingConfig()));

    await moveEarlierByLabel(element, 'Boil the water');
    expect(renderedLabels(element)[2]).toBe('Boil the water');
    expect(host.announcements).toHaveLength(1);

    await moveEarlierByLabel(element, 'Boil the water');
    expect(renderedLabels(element)[1]).toBe('Boil the water');

    // AND IT DOES NOT RETRY. The fixture's host records BEFORE it throws, so it has already taken
    // delivery — a widget that re-sent the first announcement on the second move would show three
    // here. Two moves, two calls, whatever the host did with them.
    expect(host.announcements).toHaveLength(2);
    expect(host.writes.length).toBeGreaterThan(0);
  });

  it('reorder-announcement leaves the rendered tree carrying no live region afterwards', async () => {
    // THE STATE `./notices.test.js` CANNOT REACH: a region created to carry THIS announcement.
    // Creating one is the single most natural way to implement announcing a move — it is what
    // somebody reaching for the obvious solution writes, and it works perfectly in a manual test
    // while `A11Y-005` forbids it and two regions racing is worse than one announcement missed.
    const element = track(await mount(orderingConfig()));

    await moveEarlierByLabel(element, 'Boil the water');
    await moveEarlierByLabel(element, 'Boil the water');
    await moveEarlierByLabel(element, renderedLabels(element)[0]);

    expect(host.announcements).toHaveLength(3);
    expect(liveRegions(element)).toHaveLength(0);
  });

  it('reorder-announcement finds a region when one is planted, so the check above is not vacuous', async () => {
    const element = track(await mount(orderingConfig()));
    await moveEarlierByLabel(element, 'Boil the water');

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

  it('reorder-announcement announces nothing for a restoration', async () => {
    // A RESTORE IS NOT A MOVE. Announcing one would tell a learner an item had just moved at the
    // moment the page finished loading, which is untrue and, on a screen reader, indistinguishable
    // from somebody else having rearranged their answer.
    const config = orderingConfig();
    host.detach();
    host = recordingHost({ stored: { stateVersion: 1, payload: { o: ['step-boil', 'step-strain', 'step-wait', 'step-pour'] } } });

    const element = track(await mount(config));
    await settle(element);

    expect(renderedLabels(element)[0]).toBe('Boil the water');
    expect(host.announcements).toEqual([]);
  });
});
