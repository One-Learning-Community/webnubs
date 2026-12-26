// What the widget says, how often it says it, what it never says — and the region it must not
// create in order to say any of it.
//
// THE SUBJECT IS THE WIDGET'S CALLS, NOT THE HOST'S DELIVERY, and the two are different facts.
// `A11Y-005` puts the single live region in the HOST; `packages/viewer/src/announce.js` owns
// the queue, the per-widget fairness and the drop policy, and it has its own tests. A widget
// test that asserted what reached a region would be asserting the viewer through a widget, and
// it would go green or red for reasons that have nothing to do with this widget. So the
// recording host's `announcements` array is the subject throughout: it records that the call
// was made, with what, and how many times.
//
// ── THE COUNT IS AN ASSERTION IN ITS OWN RIGHT ──
//
// `F-7` forbids a widget-side debounce, and a debounce is only observable as a COUNT. Four
// rapid activations produce four announcements; the host's bounded queue is what handles the
// burst. A widget that coalesced them would be a widget compensating for a service it is
// forbidden to assume anything about, on the wrong side of the boundary — and every assertion
// about announcement CONTENT would still pass.
//
// ── THE ABSENCE OF THE REVEALED TEXT IS ASSERTED AGAINST A REAL STRING ──
//
// Not against a length bound. "The announcement looks short" is satisfied by an announcement
// carrying the first forty characters of the answer, which is the leak that matters. The
// fixture puts a value nothing else in this repository contains on the back face, and the
// assertion is that no recorded call contains it. Boundedness is load-bearing rather than
// tidy: a host may drop queued announcements, and the long one is the one that gets dropped,
// so an announcement that grew with the card text would vanish exactly on the cards that
// needed it.
//
// ── THE LIVE-REGION CHECK IS A DOM QUERY, RUN TWICE ──
//
// `test/no-live-region.test.js` is the fast source scan and `test/browser/notices.test.js`
// queries the two notice states. This file covers the state those two cannot reach: a region
// created AT FLIP TIME. An attribute set from an event handler is invisible to a source scan
// and absent from an initial-render assertion, and creating a region to carry the flip
// announcement is the single most natural way to implement one — it is what somebody reaching
// for the obvious solution writes.
//
// <!-- planner-discipline-allow: aria-live -->
// The live attribute is NAMED in this file, in a selector, on purpose: the check that proves
// this widget creates no live region has to be able to look for one.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import enCatalog from '../../src/messages/en.json' with { type: 'json' };
import { pendingSwap } from '../../src/flip.js';
import {
  mountWithMotion,
  one,
  oneCardDeck,
  recordingHost,
  REVEALED_TEXT_MARKER,
  revealedTextDeck,
  threeCardDeck,
} from './fixture.js';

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
});

/**
 * One of the two permitted sentences, resolved from the catalog the widget ships.
 *
 * BUILT FROM THE CATALOG RATHER THAN WRITTEN OUT, so that a translator changing a sentence
 * changes this expectation with it and a REFACTOR of the catalog's SHAPE does not. The shape
 * itself — exactly four entries, two faces times two plural categories, and no
 * `flashcard.announce.template` — is pinned by `test/export-contract.test.js`; what is asserted
 * here is that the widget emits one of these whole sentences and never assembles one.
 *
 * @param {'front'|'back'} face
 * @param {number} position One-based, as a learner reads it.
 * @param {number} total
 * @returns {string}
 */
function sentence(face, position, total) {
  const category = new Intl.PluralRules('en').select(total);
  return enCatalog[`flashcard.announce.${face}.${category}`]
    .split('{n}')
    .join(String(position))
    .split('{total}')
    .join(String(total));
}

/** The reduced-motion path is used throughout: it makes every flip synchronous. */
const NO_MOTION = true;

/** Every ARIA role that carries implicit live semantics. Closed, and spelled out. */
const IMPLICITLY_LIVE_ROLES = ['alert', 'status', 'log', 'marquee', 'timer'];

/**
 * Every element in the rendered tree carrying a live attribute.
 *
 * @param {HTMLElement} element
 * @returns {HTMLElement[]}
 */
const liveAttributed = (element) => [...element.renderRoot.querySelectorAll('[aria-live]')];

/**
 * Every element in the rendered tree whose role carries implicit live semantics.
 *
 * @param {HTMLElement} element
 * @returns {HTMLElement[]}
 */
const implicitlyLive = (element) =>
  IMPLICITLY_LIVE_ROLES.flatMap((role) => [
    ...element.renderRoot.querySelectorAll(`[role="${role}"]`),
  ]);

/**
 * @param {HTMLElement} element
 * @returns {HTMLElement[]}
 */
const liveRegions = (element) => [...liveAttributed(element), ...implicitlyLive(element)];

describe('flip-announcement', () => {
  it('makes exactly one announce call per activation', async () => {
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    expect(host.announcements).toHaveLength(0);

    one(element, 'button.flip').click();

    expect(host.announcements).toHaveLength(1);
    expect(host.announcements[0]).toBe('Back, card 1 of 3');
  });

  it('emits one of exactly two whole sentences, each naming a face and a position', async () => {
    // TWO SHAPES AND NEVER A THIRD. Each is a complete sentence with its own plural forms
    // rather than a template with a translated face name substituted into it: interpolating a
    // translated word into a translated sentence is a word-order and agreement bug in most of
    // the languages this exists to serve, and it is SILENT — the string renders, it is just
    // wrong to everyone except the people who read that language.
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));
    const flip = one(element, 'button.flip');
    const permitted = new Set([sentence('front', 1, 3), sentence('back', 1, 3)]);

    flip.click();
    flip.click();
    flip.click();
    flip.click();

    expect(host.announcements).toHaveLength(4);
    for (const message of host.announcements) {
      expect(permitted.has(message)).toBe(true);
    }
    expect([...permitted]).toEqual(['Front, card 1 of 3', 'Back, card 1 of 3']);
  });

  it('announces one of each shape across a flip there and back', async () => {
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));
    const flip = one(element, 'button.flip');

    flip.click();
    flip.click();

    expect(host.announcements).toEqual([sentence('back', 1, 3), sentence('front', 1, 3)]);
  });

  it('never carries any part of the revealed card text', async () => {
    // A SPECIFIC STRING, ASSERTED ABSENT. See this file's header for why a length bound would
    // prove nothing. The marker is on the BACK face, which is the face a flip reveals, and the
    // deck carries it on two cards so navigating cannot escape it either.
    const element = track(await mountWithMotion(revealedTextDeck(), NO_MOTION));
    const flip = one(element, 'button.flip');

    flip.click();
    flip.click();
    one(element, 'button.next').click();
    flip.click();

    expect(host.announcements.length).toBeGreaterThan(0);
    expect(element.renderRoot.textContent).toContain(REVEALED_TEXT_MARKER);
    for (const message of host.announcements) {
      expect(message).not.toContain(REVEALED_TEXT_MARKER);
    }
  });

  it('makes exactly one front-shaped call when the learner navigates', async () => {
    // NAVIGATION ALWAYS PRESENTS THE FRONT (N-2), so the announcement is the front sentence at
    // the new position — never the back one, whatever face the learner left the last card on.
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    one(element, 'button.flip').click();
    host.announcements.length = 0;

    one(element, 'button.next').click();

    expect(host.announcements).toEqual([sentence('front', 2, 3)]);
  });

  it('makes four calls for four rapid activations, because it does not debounce', async () => {
    // `F-7`, AND THE COUNT IS THE WHOLE ASSERTION. A widget-side debounce would leave every
    // content assertion in this file passing.
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));
    const flip = one(element, 'button.flip');

    flip.click();
    flip.click();
    flip.click();
    flip.click();

    expect(host.announcements).toHaveLength(4);
  });

  it('uses the singular plural category on a one-card deck', async () => {
    // ENGLISH'S TWO FORMS ARE THE SAME STRING BY DESIGN, so the discriminator here is the KEY
    // rather than the sentence. The catalog ships `.one` and `.other` and NO unsuffixed
    // `flashcard.announce.back`, so a lookup made without a count falls through both tiers and
    // renders the raw key verbatim. Getting a sentence at all therefore proves that a plural
    // category was selected through `Intl.PluralRules` and resolved to a shipped entry — which
    // is the fact that matters, because the comparison this replaces is right in English and
    // silently wrong in Welsh, Arabic and Polish.
    expect(enCatalog['flashcard.announce.back']).toBeUndefined();
    expect(new Intl.PluralRules('en').select(1)).toBe('one');

    const element = track(await mountWithMotion(oneCardDeck(), NO_MOTION));
    one(element, 'button.flip').click();

    expect(host.announcements).toEqual([sentence('back', 1, 1)]);
    expect(host.announcements[0]).not.toBe('flashcard.announce.back');
    expect(one(element, '.position').textContent.trim()).toBe('1 of 1');
  });
});

describe('announcement-silence', () => {
  it('makes zero announce calls on first render', async () => {
    // A SIX-WIDGET PAGE WOULD OTHERWISE OPEN WITH SIX POSITION ANNOUNCEMENTS, spoken over each
    // other before the learner has done anything at all.
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    expect(host.announcements).toHaveLength(0);
    expect(one(element, '.position').textContent.trim()).toBe('1 of 3');
  });

  it('makes zero announce calls when prior state is restored at a later card', async () => {
    // A RESTORE IS NOT AN ATTEMPT AND ANNOUNCES NOTHING. The returning learner SEES the
    // position — which is why the position indicator is asserted here too: "silent" has to
    // mean "silent and correct", not "silent because nothing happened".
    host.detach();
    host = recordingHost({ stored: { stateVersion: 1, payload: { i: 2 } } });
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    expect(host.reads).toHaveLength(1);
    expect(one(element, '.position').textContent.trim()).toBe('3 of 3');
    expect(host.announcements).toHaveLength(0);
  });
});

describe('live-region-absent-after-flip', () => {
  it('renders no live region at first render', async () => {
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    expect(liveRegions(element)).toHaveLength(0);
  });

  it('renders no live region after a flip or after navigating', async () => {
    // THE STATE THE OTHER TWO CHECKS CANNOT REACH. A region created in the flip handler passes
    // an initial-render assertion and is invisible to a source scan.
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));
    const flip = one(element, 'button.flip');

    flip.click();
    expect(liveRegions(element)).toHaveLength(0);

    flip.click();
    expect(liveRegions(element)).toHaveLength(0);

    one(element, 'button.next').click();
    expect(liveRegions(element)).toHaveLength(0);
    expect(host.announcements.length).toBeGreaterThan(0);
  });

  it('finds a live region when one is present, so the query above is not vacuous', async () => {
    // ANTI-VACUITY, AND IT IS NOT INHERITED FROM THE NOTICES FILE. That file has its own copy
    // of these selectors; a typo in THIS copy, or a query that stopped traversing the shadow
    // root, would produce exactly the empty result the two assertions above want.
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    for (const [attribute, value] of [
      ['aria-live', 'polite'],
      ...IMPLICITLY_LIVE_ROLES.map((role) => ['role', role]),
    ]) {
      const planted = document.createElement('p');
      planted.setAttribute(attribute, value);
      element.renderRoot.append(planted);

      expect(liveRegions(element)).toHaveLength(1);

      planted.remove();
    }

    expect(liveRegions(element)).toHaveLength(0);
  });
});

describe('announcement-delivery-independent', () => {
  it('completes the flip when the host announce service throws', async () => {
    // `01-element-contract.md`: A WIDGET MUST NOT DEPEND ON ANNOUNCEMENT DELIVERY. A host that
    // throws rather than resolving a verdict is defective (`CHANNEL-015`), and a defective host
    // is exactly the condition under which the on-screen facts have to carry the flip on their
    // own — the face label and the position indicator are both still there.
    host.detach();
    host = recordingHost({ announceThrows: true });
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));
    const card = one(element, '.card');
    const front = one(element, '.face--front');
    const back = one(element, '.face--back');
    const flip = one(element, 'button.flip');

    flip.click();

    expect(host.announcements).toHaveLength(1);
    expect(flip.textContent.trim()).toBe('Show front');
    expect(front.hasAttribute('inert')).toBe(true);
    expect(back.hasAttribute('inert')).toBe(false);
    expect(pendingSwap(card).pending).toBe(false);
    expect(one(element, '.face:not([inert]) .face-label').textContent.trim()).toBe(
      enCatalog['flashcard.face.back'],
    );
  });

  it('still records progress and still persists when the announce service throws', async () => {
    // THE HALF THAT MAKES "DOES NOT DEPEND ON DELIVERY" A REAL CLAIM. Navigation announces
    // BEFORE it reports progress and persists, so a throw from the announcement took both with
    // it — a learner under a defective host stopped being recorded and stopped being
    // remembered, and the only symptom was an announcement nobody heard anyway.
    host.detach();
    host = recordingHost({ announceThrows: true });
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    one(element, 'button.next').click();

    expect(one(element, '.position').textContent.trim()).toBe('2 of 3');
    expect(host.events.map((event) => event.verb)).toEqual(['attempt.started', 'progress.changed']);
    expect(host.writes).toEqual([{ stateVersion: 1, payload: { i: 1 } }]);
  });
});
