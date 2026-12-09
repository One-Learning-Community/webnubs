// The two deck-level states that exist before any card does, plus the two absences that are
// requirements, against a real element in a real engine.
//
// WHY THIS FILE EARNS THE BROWSER COST. Every claim here is about what a learner's browser
// actually put in a shadow root. The two notices are UI-SPEC E5's `empty` and `error` rows,
// and what makes them right is not the string — it is that the deck is REPLACED rather than
// decorated, which is a question about the rendered tree. The live-region absence is the same
// kind of claim one level up: `A11Y-005` forbids this widget creating a live region, and the
// only honest subject for that is the DOM, because a source scan is defeated by a comment and
// an approximated shadow root is not the thing the requirement is about.
//
// THE LIVE-REGION CHECK IS A DOM QUERY AND NOT A GREP, AND THE DIFFERENCE MATTERS HERE MORE
// THAN USUAL. The flip announcement is new here, and creating a region to carry it is the
// single most natural way to implement one — it is what somebody reaching for the obvious
// solution writes. A grep over `src/index.js` would miss a region composed from a variable,
// added by an `updated` hook, or set through `setAttribute`. The query below sees all three.
//
// THE ABSENT-KEY CASE IS DRIVEN THROUGH A REAL LANGUAGE TAG rather than by calling the
// resolver directly. A host is free to push any content language, and `zz` resolves to no
// catalog this bundle ships — so the notice renders its KEYS, which is Phase 3's I-2 observed
// as a learner would observe it. Testing the resolver as a function would prove the function
// works and say nothing about whether the component goes through it.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { all, deckConfig, mount, one, recordingHost } from './fixture.js';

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
 * Every ARIA role that carries implicit live semantics.
 *
 * Spelled out rather than derived, because the point is the CLOSED list: a role added to this
 * widget that is not here is a role nobody considered, and the assertion below is written so
 * that adding one shows up as a failure rather than as a query that quietly matched nothing.
 */
const IMPLICITLY_LIVE_ROLES = ['alert', 'status', 'log', 'marquee', 'timer'];

/** Every selector that would find a live region, however it was created. */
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

describe('deck-empty', () => {
  it('renders the no-cards notice for a deck with an empty cards array', async () => {
    const element = track(await mount(deckConfig({ cards: [] })));

    expect(one(element, '.notice-heading').textContent.trim()).toBe('This deck has no cards');
    expect(one(element, '.notice-body').textContent.trim()).toBe(
      'The deck was published without any cards in it. There is nothing to show. ' +
        'Ask whoever published this content to correct it.',
    );
  });

  it('renders no card frame and no stub card', async () => {
    // UI-SPEC E5 `empty`: "never an empty card frame and never a stub card". An empty frame
    // is what a renderer produces when it maps over an empty array without checking first,
    // and it looks to a learner exactly like a card that failed to load.
    const element = track(await mount(deckConfig({ cards: [] })));

    expect(one(element, '.card')).toBeNull();
    expect(all(element, 'button')).toHaveLength(0);
  });
});

describe('deck-error', () => {
  it('renders the error notice for content that fails the widget-supplied schema', async () => {
    const element = track(await mount({ cards: 'not an array' }));

    expect(one(element, '.notice-heading').textContent.trim()).toBe(
      'This deck could not be loaded',
    );
    expect(one(element, '.notice-body').textContent.trim()).toBe(
      'The deck was published in a form this activity cannot read, so it has not been shown. ' +
        'This is a packaging fault, not a problem with your work. ' +
        'Ask an administrator to check the content.',
    );
  });

  it('renders no card and no partial deck when only some cards are usable', async () => {
    // THE CASE THE REQUIREMENT IS ACTUALLY ABOUT. One good card and one malformed one is not
    // a deck with a bad card in it — it is a deck nobody wrote, and a learner studying the
    // half that happened to parse is studying content that was never published.
    const element = track(
      await mount({ cards: [{ front: 'Fine', back: 'Also fine' }, { front: 42 }] }),
    );

    expect(one(element, '.card')).toBeNull();
    expect(element.renderRoot.textContent).not.toContain('Also fine');
    expect(one(element, '.notice')).not.toBeNull();
  });
});

describe('deck-unconfigured', () => {
  it('renders neither notice and nothing interactive before a configuration arrives', async () => {
    // NOT AN ERROR, AND THE DISTINCTION IS THE WHOLE OF THIS CASE. `LIFECYCLE-023` makes the
    // configuration a property a host sets, and there is a window — however short — in which
    // the element has upgraded and the property has not been written. Rendering the error
    // notice there would accuse a host of publishing broken content for the crime of setting
    // a property on the next line.
    const element = track(await mount(undefined));

    expect(one(element, '.notice')).toBeNull();
    expect(one(element, '.card')).toBeNull();
    expect(all(element, 'button')).toHaveLength(0);
  });
});

describe('catalog-fallback', () => {
  it('renders the key itself, verbatim, when the catalog has no entry for it', async () => {
    // Phase 3's I-2. Never blank and never an English fallback: a raw key on screen is
    // searchable and obviously wrong, a blank notice reads as a design decision, and an
    // English fallback is worst of the three because it looks finished.
    const element = track(await mount(deckConfig({ cards: [] }), { contentLanguage: 'zz' }));

    expect(one(element, '.notice-heading').textContent.trim()).toBe('flashcard.empty.heading');
    expect(one(element, '.notice-body').textContent.trim()).toBe('flashcard.empty.body');
  });
});

describe('no-live-region', () => {
  it('creates no live region in the empty state', async () => {
    const element = track(await mount(deckConfig({ cards: [] })));

    expect(liveRegions(element)).toHaveLength(0);
  });

  it('creates no live region in the error state', async () => {
    const element = track(await mount({ cards: 'not an array' }));

    expect(liveRegions(element)).toHaveLength(0);
  });

  it('finds a live region when one is present, so the query above is not vacuous', async () => {
    // ANTI-VACUITY. Six selectors that matched nothing prove nothing: a typo in any of them,
    // or a `querySelectorAll` that stopped traversing the shadow root, produces exactly the
    // empty result the two assertions above want. This manufactures one region per selector
    // and requires the query to find it.
    const element = track(await mount(deckConfig({ cards: [] })));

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
