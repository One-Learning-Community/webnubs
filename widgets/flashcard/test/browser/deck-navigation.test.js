// The deck boundary, which is where focus goes to die — and the three decisions that keep it
// alive.
//
// ── WHY THIS FILE EARNS THE BROWSER COST ──
//
// Every important claim here is about WHICH ELEMENT ACTUALLY HOLDS FOCUS after a control
// changed state, and that is a property of a live engine rather than of a tree. An
// approximation would report that an attribute was set, which is a different fact: the failure
// this file exists to catch is that setting one particular attribute silently sends focus to
// the document body, and no DOM approximation models that.
//
// ── THE BOUNDARY CONTROL TAKES THE DISABLED-STATE ATTRIBUTE AND NEVER THE DISABLING ONE ──
//
// A control that acquires the disabling attribute WHILE IT HOLDS FOCUS destroys that focus. A
// learner tabs to next, activates until the last card, and lands on the document body with no
// announcement and no idea where they are — and nothing about that is visible to a sighted
// tester, because the screen looks correct. The disabled-state attribute conveys the same fact
// to assistive technology, keeps the control in the tab order, and keeps focus alive (N-3,
// F-12).
//
// So the same decision is tested from two sides and both sides are needed. The attribute check
// says WHAT conveys the state. The focus-survival check says WHY that was the right choice —
// and it is the half that a well-meaning change back to the disabling attribute would fail,
// while the screen still looked correct.
//
// ── NO DIRECTIONAL KEY IS INTERCEPTED, AND THE ABSENCE IS THE FEATURE ──
//
// The deck is not a selection, so the specification's keyboard model does not bind it (K-1),
// and that freedom is spent on the least inventive option available: three ordinary buttons.
// The arrow, home, end and page keys belong to the browser and to the learner's assistive
// technology for READING NAVIGATION, and a card whose back face is three paragraphs of prose
// is exactly the content read with them. Binding an arrow key to "next card" would take the
// reading cursor away from the learner in the one widget whose content is meant to be read.
//
// This also discharges the constraint that the card-navigation model must not collide with the
// flip control's own key handling: there is no collision because there is no key handling.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import enCatalog from '../../src/messages/en.json' with { type: 'json' };
import { WidgetClass } from '../../src/index.js';
import {
  all,
  mount,
  mountWithMotion,
  one,
  oneCardDeck,
  recordingHost,
  settle,
  threeCardDeck,
} from './fixture.js';

let host = null;
const mounted = [];
const strays = [];

/** @param {HTMLElement} element */
function track(element) {
  mounted.push(element);
  return element;
}

/** @param {HTMLElement} node */
function stray(node) {
  strays.push(node);
  return node;
}

beforeEach(() => {
  host = recordingHost();
});

afterEach(() => {
  host?.detach();
  host = null;
  while (mounted.length > 0) mounted.pop().remove();
  while (strays.length > 0) strays.pop().remove();
  document.body.focus?.();
});

/** The reduced-motion path is used wherever a flip happens: it makes the flip synchronous. */
const NO_MOTION = true;

/**
 * The eight keys `K-2` forbids this widget from intercepting. Closed, and spelled out.
 *
 * NAMED AS A SET RATHER THAN TESTED ONE AT A TIME, because the requirement is about the whole
 * set: a widget that took ArrowRight and left ArrowLeft alone would satisfy seven checks and
 * still have taken the learner's reading cursor.
 */
const READING_KEYS = Object.freeze([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

/**
 * Dispatch a real key at a real focused control.
 *
 * `composed` because the control lives inside an open shadow root and a key that did not cross
 * the boundary would prove nothing about a listener attached outside it. `cancelable` so that
 * "was it prevented" is an answerable question — a widget that intercepted the key would say so
 * by preventing it.
 *
 * @param {EventTarget} target
 * @param {string} key
 * @returns {KeyboardEvent}
 */
function press(target, key) {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  target.dispatchEvent(event);
  return event;
}

/** The element holding focus inside the widget's own root, or null. */
const focusedIn = (element) => element.renderRoot?.activeElement ?? null;

/** Every navigation control carrying the DISABLING attribute. Must always be empty. */
const disablingAttributed = (element) => all(element, '.nav button[disabled]');

/** Every navigation control carrying the disabled-STATE attribute. Must always be both. */
const stateAttributed = (element) => all(element, '.nav button[aria-disabled]');

/** The face that is showing: the one without the inert attribute. */
const showingLabel = (element) => one(element, '.face:not([inert]) .face-label').textContent.trim();

/** What the position indicator reads. */
const positionText = (element) => one(element, '.position').textContent.trim();

/**
 * The boundary state of both controls, as one readable pair.
 *
 * @param {HTMLElement} element
 * @returns {{previous: string|null, next: string|null}}
 */
const boundaryState = (element) => ({
  previous: one(element, '.previous').getAttribute('aria-disabled'),
  next: one(element, '.next').getAttribute('aria-disabled'),
});

/**
 * A real focusable control outside the widget, so "focus did not move" has somewhere to be.
 *
 * @param {string} label
 * @returns {HTMLButtonElement}
 */
function outsideControl(label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  document.body.append(button);
  return /** @type {HTMLButtonElement} */ (stray(button));
}

/** Registered element names are permanent, so every raw mount gets its own. */
let rawDefined = 0;

/**
 * An element created and appended but NOT settled, for the focus method's declining cases.
 *
 * @param {object} config
 * @returns {HTMLElement}
 */
function createUnsettled(config) {
  rawDefined += 1;
  const tag = `webnubs-flashcard-raw-${rawDefined}`;
  customElements.define(tag, class extends WidgetClass {});
  const element = document.createElement(tag);
  element.config = config;
  element.contentInstanceId = 'instance-1';
  element.widgetId = 'deck-1';
  document.body.append(element);
  return /** @type {HTMLElement} */ (stray(element));
}

describe('deck-navigation', () => {
  it('carries the boundary state on previous at the first card and on next at the last', async () => {
    const element = track(await mount(threeCardDeck()));

    expect(boundaryState(element)).toEqual({ previous: 'true', next: 'false' });

    one(element, '.next').click();
    await settle(element);
    expect(boundaryState(element)).toEqual({ previous: 'false', next: 'false' });

    one(element, '.next').click();
    await settle(element);
    expect(boundaryState(element)).toEqual({ previous: 'false', next: 'true' });
    expect(positionText(element)).toBe('Card 3 of 3');
  });

  it('gives neither control the disabling attribute in any state, on either deck size', async () => {
    // THE PAIRING IS THE ANTI-VACUITY CHECK. The same two queries run in every state: one must
    // always return nothing and the other must always return both controls. A checker that
    // could not tell the two attributes apart would report the second as empty too, and an
    // always-empty query proves nothing about the widget.
    const many = track(await mount(threeCardDeck()));

    for (const step of [0, 1, 2]) {
      if (step > 0) {
        one(many, '.next').click();
        await settle(many);
      }
      expect(`step ${step}: ${disablingAttributed(many).length}`).toBe(`step ${step}: 0`);
      expect(`step ${step}: ${stateAttributed(many).length}`).toBe(`step ${step}: 2`);
      expect(one(many, '.previous').disabled).toBe(false);
      expect(one(many, '.next').disabled).toBe(false);
    }

    const single = track(await mountWithMotion(oneCardDeck(), NO_MOTION));
    expect(disablingAttributed(single)).toEqual([]);
    expect(stateAttributed(single)).toHaveLength(2);
    one(single, '.next').click();
    await settle(single);
    expect(disablingAttributed(single)).toEqual([]);
    expect(stateAttributed(single)).toHaveLength(2);
  });

  it('changes nothing when a control in its disabled state is activated', async () => {
    // The no-op is not silent: the position indicator still reads the position and the control
    // still announces itself as dimmed. What must not happen is a card change, a face change,
    // or an announcement that says something moved.
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    one(element, '.flip').click();
    await settle(element);
    const announcementsBefore = host.announcements.length;
    const eventsBefore = host.events.length;

    one(element, '.previous').click();
    await settle(element);

    expect(positionText(element)).toBe('Card 1 of 3');
    expect(showingLabel(element)).toBe('Back');
    expect(one(element, '.flip').getAttribute('aria-expanded')).toBe('true');
    expect(host.announcements).toHaveLength(announcementsBefore);
    expect(host.events).toHaveLength(eventsBefore);
  });

  it('presents the front face and resets the expanded state when it navigates', async () => {
    // N-2. Per-card flip state is not stored, so presenting the back of a card the learner has
    // not read yet would be incoherent — and there is nothing to restore because there is
    // nothing to store.
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));

    one(element, '.flip').click();
    await settle(element);
    expect(showingLabel(element)).toBe('Back');

    one(element, '.next').click();
    await settle(element);

    expect(positionText(element)).toBe('Card 2 of 3');
    expect(showingLabel(element)).toBe('Front');
    expect(one(element, '.face--front').hasAttribute('inert')).toBe(false);
    expect(one(element, '.face--back').hasAttribute('inert')).toBe(true);
    expect(one(element, '.flip').getAttribute('aria-expanded')).toBe('false');
    expect(one(element, '.card').classList.contains('card--flipped')).toBe(false);
  });

  it('renders a one-card deck with both controls dimmed and the flip fully operable', async () => {
    // ONE CARD IS BOTH BOUNDARIES AT ONCE, and a one-card deck is a usable deck (E3, E5
    // zero-one-many). A widget that treated "at the boundary" as "not usable" would render a
    // deck an author legitimately published as though it had failed.
    const element = track(await mountWithMotion(oneCardDeck(), NO_MOTION));

    expect(boundaryState(element)).toEqual({ previous: 'true', next: 'true' });
    expect(disablingAttributed(element)).toEqual([]);

    one(element, '.flip').click();
    await settle(element);
    expect(showingLabel(element)).toBe('Back');
    expect(one(element, '.flip').getAttribute('aria-expanded')).toBe('true');

    one(element, '.flip').click();
    await settle(element);
    expect(showingLabel(element)).toBe('Front');
    expect(one(element, '.flip').getAttribute('aria-expanded')).toBe('false');
  });

  it('reads a one-card deck in the singular plural category', async () => {
    // ENGLISH'S TWO FORMS ARE THE SAME STRING, so no assertion about the SENTENCE can name the
    // category. The discriminator available is that the catalog ships NO UNSUFFIXED key — a
    // lookup made without a count falls through both resolution tiers and renders the raw key
    // verbatim on screen. Getting a sentence at all therefore proves a plural category was
    // selected and resolved to a shipped entry. Both halves are asserted, so this fails loudly
    // if a later plan adds the unsuffixed entry and quietly removes the discriminator.
    const element = track(await mountWithMotion(oneCardDeck(), NO_MOTION));

    expect(new Intl.PluralRules('en').select(1)).toBe('one');
    expect(enCatalog['flashcard.position']).toBeUndefined();
    expect(enCatalog['flashcard.position.one']).toBeDefined();

    const expected = enCatalog['flashcard.position.one']
      .split('{n}')
      .join('1')
      .split('{total}')
      .join('1');

    expect(positionText(element)).toBe(expected);
    expect(positionText(element)).not.toContain('flashcard.position');
  });

  it('renders no completion surface at the last card', async () => {
    // N-6, and the absence is the point. Reaching the last card produces a dimmed next control
    // and nothing else. A completion screen would assert in pixels a fact this widget's
    // telemetry cannot carry — see telemetry.test.js's completion-gap block.
    const element = track(await mount(threeCardDeck()));

    const before = all(element, '.deck *')
      .map((node) => node.className)
      .sort();

    one(element, '.next').click();
    await settle(element);
    one(element, '.next').click();
    await settle(element);

    expect(
      all(element, '.deck *')
        .map((node) => node.className)
        .sort(),
    ).toEqual(before);
    expect(element.renderRoot.textContent).not.toMatch(
      /complete|congratulat|finished|well done|end of deck|start over/i,
    );
    expect(one(element, '.next').getAttribute('aria-disabled')).toBe('true');
  });

  it('puts three tab stops in the order flip, previous, next, at any deck size', async () => {
    // G-5. Three stops for a three-card deck and three for a five-hundred-card one, because one
    // card is on screen at any deck size. The order is DOM order, which is visual order, which
    // is tab order — there is no roving tabindex and no managed focus to keep in agreement.
    const before = outsideControl('before');
    const element = track(await mount(threeCardDeck()));
    const after = outsideControl('after');

    before.focus();
    expect(document.activeElement).toBe(before);

    await userEvent.tab();
    expect(focusedIn(element)).toBe(one(element, '.flip'));

    await userEvent.tab();
    expect(focusedIn(element)).toBe(one(element, '.previous'));

    await userEvent.tab();
    expect(focusedIn(element)).toBe(one(element, '.next'));

    await userEvent.tab();
    expect(document.activeElement).toBe(after);
  });
});

describe('deck-boundary-focus', () => {
  it('leaves focus on the next control after activating all the way to the last card', async () => {
    // ── THE CASE THE WHOLE DESIGN DECISION EXISTS FOR ──
    const element = track(await mount(threeCardDeck()));
    const next = one(element, '.next');

    next.focus();
    expect(focusedIn(element)).toBe(next);

    next.click();
    await settle(element);
    one(element, '.next').click();
    await settle(element);

    expect(positionText(element)).toBe('Card 3 of 3');
    expect(one(element, '.next').getAttribute('aria-disabled')).toBe('true');

    // Named rather than compared, so the failure line SAYS where focus went. `expected
    // <body> not to be <body>` is a true report of the defect and a useless one.
    expect(document.activeElement === document.body ? 'FOCUS ON BODY' : 'focus inside').toBe(
      'focus inside',
    );

    expect(
      focusedIn(element),
      'A control that acquired the DISABLING attribute while it held focus would have sent ' +
        'focus to the document body: the learner activates to the end of the deck and lands ' +
        'nowhere, with no announcement and no idea where they are, while the screen still ' +
        'looks correct. The disabled-STATE attribute conveys the same state to assistive ' +
        'technology, keeps the control in the tab order, and keeps focus alive (N-3, F-12). ' +
        'If this assertion is failing with focus on the document body, the boundary control ' +
        'has been given the disabling attribute — put it back.',
    ).toBe(one(element, '.next'));

    // From outside the shadow boundary the focused element reads as the host, which is the
    // other half of "focus is still inside the widget".
    expect(document.activeElement).toBe(element);
  });

  it('moves no focus when the card is flipped', async () => {
    // F-11. After a flip, focus stays on the flip control, whose own state just changed. A
    // widget that moved focus to the newly revealed face would produce exactly the race the
    // host's announcement ordering exists to prevent, while being invisible to the host that
    // is meant to sequence it.
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));
    const flip = one(element, '.flip');

    flip.focus();
    flip.click();
    await settle(element);

    expect(showingLabel(element)).toBe('Back');
    expect(focusedIn(element)).toBe(one(element, '.flip'));
  });

  it('moves no focus when the deck is navigated', async () => {
    const element = track(await mount(threeCardDeck()));
    const anchor = outsideControl('anchor');

    anchor.focus();
    one(element, '.next').click();
    await settle(element);

    expect(positionText(element)).toBe('Card 2 of 3');
    expect(document.activeElement).toBe(anchor);
    expect(focusedIn(element)).toBeNull();
  });
});

describe('deck-keys-inert', () => {
  it('intercepts no reading key while the flip control is focused', async () => {
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));
    const flip = one(element, '.flip');
    flip.focus();

    for (const key of READING_KEYS) {
      const event = press(flip, key);

      expect(`${key}: ${event.defaultPrevented}`).toBe(`${key}: false`);
      expect(`${key}: ${positionText(element)}`).toBe(`${key}: Card 1 of 3`);
      expect(`${key}: ${showingLabel(element)}`).toBe(`${key}: Front`);
      expect(`${key}: ${one(element, '.flip').getAttribute('aria-expanded')}`).toBe(
        `${key}: false`,
      );
    }
  });

  it('intercepts no reading key while a navigation control is focused', async () => {
    // Asserted on the middle card, where BOTH controls are live: a key intercepted here would
    // have somewhere to go in either direction, which is the state in which an accidental
    // binding actually moves something.
    const element = track(await mountWithMotion(threeCardDeck(), NO_MOTION));
    one(element, '.next').click();
    await settle(element);
    expect(positionText(element)).toBe('Card 2 of 3');

    for (const key of READING_KEYS) {
      const target = one(element, '.next');
      target.focus();
      const event = press(target, key);

      expect(`${key}: ${event.defaultPrevented}`).toBe(`${key}: false`);
      expect(`${key}: ${positionText(element)}`).toBe(`${key}: Card 2 of 3`);
      expect(`${key}: ${showingLabel(element)}`).toBe(`${key}: Front`);
      expect(`${key}: ${focusedIn(element) === target}`).toBe(`${key}: true`);
    }

    expect(host.events.filter((event) => event.verb === 'progress.changed')).toHaveLength(1);
  });
});

describe('deck-focus-method', () => {
  it('takes no arguments, returns true, and lands focus on the flip control', async () => {
    // F-9 and F-10. The flip is the widget's primary action and the only control meaningful on
    // every card — including the last, where a navigation control is dimmed and does nothing,
    // which is why the answer is asserted there too.
    const element = track(await mount(threeCardDeck()));
    const anchor = outsideControl('anchor');
    anchor.focus();

    expect(element.focus.length).toBe(0);

    const moved = element.focus();

    expect(moved).toBe(true);
    expect(focusedIn(element)).toBe(one(element, '.flip'));

    one(element, '.next').click();
    await settle(element);
    one(element, '.next').click();
    await settle(element);
    anchor.focus();

    expect(positionText(element)).toBe('Card 3 of 3');
    expect(element.focus()).toBe(true);
    expect(focusedIn(element)).toBe(one(element, '.flip'));
  });

  it('returns false without moving focus when it is not connected to the document', async () => {
    // FOCUS-002's fourth case, reached by a caller holding a reference across a re-render.
    // Focus on a disconnected element goes nowhere the learner can see, so a widget that
    // returned true would have told the caller a lie the caller cannot check cheaply.
    const element = track(await mount(threeCardDeck()));
    const anchor = outsideControl('anchor');

    // The positive control first, so the false below is a fact about disconnection rather than
    // about a widget that never focused anything.
    expect(element.focus()).toBe(true);
    anchor.focus();

    element.remove();
    mounted.pop();

    expect(element.isConnected).toBe(false);
    expect(element.focus()).toBe(false);
    expect(document.activeElement).toBe(anchor);
  });

  it('returns false without moving focus when there is no focusable content', async () => {
    // A deck that could not be shown has nothing to turn over, so both notice states are
    // FOCUS-002's first case. Asserted against the empty deck, which is the one an author can
    // actually produce.
    const element = track(await mount({ cards: [] }));
    const anchor = outsideControl('anchor');
    anchor.focus();

    expect(one(element, '.notice')).not.toBeNull();
    expect(one(element, '.flip')).toBeNull();
    expect(element.focus()).toBe(false);
    expect(document.activeElement).toBe(anchor);
  });

  it('returns false without moving focus when it is inside a hidden region', async () => {
    // FOCUS-002's second case. The region is hidden from OUTSIDE the widget, which is how it
    // happens in a real page — a collapsed accordion panel, a tab that is not the current one
    // — and the widget has no way to know about it except by asking whether it is visible.
    const element = track(await mount(threeCardDeck()));
    const anchor = outsideControl('anchor');
    const region = stray(document.createElement('div'));
    document.body.append(region);

    anchor.focus();
    region.style.display = 'none';
    region.append(element);
    await settle(element);

    expect(one(element, '.flip')).not.toBeNull();
    expect(element.focus()).toBe(false);
    expect(document.activeElement).toBe(anchor);
    expect(focusedIn(element)).toBeNull();

    // The positive control, in the same case and on the same element: revealing the region and
    // asking again returns true. Without it, a false here would be satisfied by a widget that
    // had lost its controls in the move rather than by one that checked its own visibility.
    region.style.display = '';
    await settle(element);
    expect(element.focus()).toBe(true);
    expect(focusedIn(element)).toBe(one(element, '.flip'));
  });

  it('returns false without moving focus before anything has been rendered', async () => {
    // FOCUS-002's third case. The element is in the document and its root exists, but the deck
    // has not been rendered into it, so there is no control to land on and nothing to report.
    const anchor = outsideControl('anchor');
    anchor.focus();

    const element = createUnsettled(threeCardDeck());

    expect(element.focus()).toBe(false);
    expect(document.activeElement).toBe(anchor);

    // Settled afterwards so the element is left in a state its own teardown can handle, and so
    // the case cannot pass merely because the element never worked.
    await settle(element);
    expect(element.focus()).toBe(true);
  });
});
