// The recording host and the mount helper the Flashcard's browser files share.
//
// THE HOST IS BUILT HERE RATHER THAN IMPORTED FROM THE CONFORMANCE SUITE, and that is a
// boundary rule rather than a preference. The conformance suite is the artifact a third
// party runs against a widget they wrote with no file of ours in their project; a widget
// test that reached into it would be asserting the widget against the grader's internals,
// and the grader would stop being independent of the thing it grades. What is needed here is
// small enough to say in one object: four services that record what they were given.
//
// THE HANDSHAKE IS THE SPECIFIED ONE AND NOT A STUB OF IT. The widget dispatches a composed,
// bubbling discovery event and a host answers it DURING THAT DISPATCH by writing a revision
// and a connect function onto the event's detail — everything after the dispatch returns is
// still synchronous, which is what lets a widget tell an absent host from a slow one with no
// timer. Halting the event is the host's own obligation, and it is done below for the reason
// the substrate's comment gives: without it an outer host would also answer and overwrite the
// nearest one's answer.
//
// This is `widgets/mcq/test/browser/fixture.js` with the deck's shapes in place of the
// question's. The copy is deliberate on the same terms the mirror test's is.

import { PROTOCOL_REVISION } from '@webnubs/widget-base';
import { WidgetClass } from '../../src/index.js';

/** The event a widget dispatches to find a host (CHANNEL-001, STANDALONE-003). */
const HOST_EVENT_TYPE = 'webnubs:host';

/** Registered element names are permanent, so every mount gets its own. */
let defined = 0;

/**
 * A host that records everything a widget hands it.
 *
 * `announcements` IS THE INSPECTABLE ARRAY THE ANNOUNCEMENT ASSERTIONS READ, and it records
 * the widget's CALLS rather than a live region's contents. Those are two different facts and
 * only the first one is this widget's to keep: `A11Y-005` puts the region in the host, and a
 * test that asserted delivery would be asserting `packages/viewer`'s queue through a widget.
 *
 * `announceThrows` MAKES THE SERVICE DEFECTIVE ON PURPOSE. `01-element-contract.md` says a
 * widget must not depend on announcement delivery, and the only honest subject for that claim
 * is a host that fails. Every fact an announcement carries is also on screen — the face label
 * and the position indicator — so a flip driven against this host must still complete.
 *
 * `recordEventThrows` IS THE SAME DEFECT ONE SERVICE OVER, AND IT REACHES FURTHER.
 * `CHANNEL-015` makes every genuine failure a resolved verdict, so a host that throws from
 * `recordEvent` is defective on exactly the terms a host that throws from `announce` is. The
 * reason it needs its own subject is statement order: navigation records the attempt and
 * reports progress BEFORE it persists, so an unguarded throw from either took the learner's
 * saved position with it — a strictly worse outcome than a dropped announcement, because a
 * position is not also on screen tomorrow.
 *
 * @param {{stored?: unknown, announceThrows?: boolean, recordEventThrows?: boolean, read?: 'never', write?: 'never'}} [options]
 *   `stored` is the record the
 *   read reports; it is the JSON value a host round-trips, not a string, because the write
 *   operation takes a value and the host performs the only encoding on the path.
 *   `read: 'never'` and `write: 'never'` make that call return a promise that never settles:
 *   the host CHANNEL-014's widget-owned deadline exists to survive.
 * @returns {object}
 */
export function recordingHost(options = {}) {
  const host = {
    events: [],
    announcements: [],
    reads: [],
    writes: [],
    // The `signal` each write carried, in call order: a write under an aborted signal is one a
    // real host refuses, so a test can tell a live write from a dead one.
    writeSignals: [],
    // The `signal` each read carried, so a test can see the widget abort the one it handed over.
    readSignals: [],
    stored: options.stored,
    announceThrows: options.announceThrows === true,
    recordEventThrows: options.recordEventThrows === true,
    detach: () => {},
  };

  const never = () => new Promise(() => {});

  const services = {
    async readState(scope, callOptions) {
      host.reads.push(scope);
      host.readSignals.push(callOptions?.signal);
      if (options.read === 'never') return never();
      if (host.stored === undefined) return { ok: true, found: false };
      return { ok: true, found: true, value: host.stored };
    },

    async writeState(scope, value, callOptions) {
      host.writes.push(value);
      host.writeSignals.push(callOptions?.signal);
      if (options.write === 'never') return never();
      host.stored = value;
      return { ok: true };
    },

    recordEvent(event) {
      // RECORDED BEFORE THE THROW, for the reason `announce` states below and for one more
      // that belongs to this service alone: a host that enqueues and THEN fails has already
      // taken the event, so a widget that retried on the next interaction would emit it
      // twice. Modelling the harder of the two shapes is what makes the widget's
      // once-only decision assertable rather than assumed.
      host.events.push(event);
      if (host.recordEventThrows) {
        throw new Error('recordingHost: the recordEvent service is defective on purpose');
      }
    },

    announce(message) {
      // RECORDED BEFORE THE THROW, AND THE ORDER IS THE POINT. A defective host that failed
      // before recording would make "the widget called announce" and "the announcement was
      // delivered" the same observation, which is exactly the conflation the throwing case
      // exists to separate.
      host.announcements.push(message);
      if (host.announceThrows) {
        throw new Error('recordingHost: the announce service is defective on purpose');
      }
    },
  };

  const listener = (event) => {
    event.detail.version = PROTOCOL_REVISION;
    event.detail.connect = () => services;
    event.stopPropagation();
  };

  document.addEventListener(HOST_EVENT_TYPE, listener);
  host.detach = () => document.removeEventListener(HOST_EVENT_TYPE, listener);

  return host;
}

/**
 * Let the connection resolve and every render land.
 *
 * A fixed number of turns rather than a wait on one promise, because several asynchronous
 * steps have to complete in order — the connect promise and the render each of them
 * schedules — and a test that awaited only the last one it knows about would be a test that
 * passes for a while.
 *
 * @param {HTMLElement} element
 * @returns {Promise<void>}
 */
export async function settle(element) {
  for (let turn = 0; turn < 8; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (element?.updateComplete !== undefined) await element.updateComplete;
  }
}

/**
 * Mount one Flashcard against a host, as a fresh element registration.
 *
 * `config` is passed through EXACTLY as given, including `undefined`. The no-configuration
 * case is a real state this widget renders and a helper that substituted a default for it
 * would make that state untestable.
 *
 * @param {object|undefined} config The authored configuration.
 * @param {object} [properties] Anything else the host pushes.
 * @param {{deadlineMs?: number}} [options] `deadlineMs` shortens the case class's
 *   `stateDeadlineMs`, the seam a test uses to reach CHANNEL-014's deadline in milliseconds.
 * @returns {Promise<HTMLElement>}
 */
export async function mount(config, properties = {}, options = {}) {
  defined += 1;
  const tag = `webnubs-flashcard-case-${defined}`;
  const deadlineMs = options.deadlineMs;
  customElements.define(
    tag,
    deadlineMs === undefined
      ? class extends WidgetClass {}
      : class extends WidgetClass {
          static stateDeadlineMs = deadlineMs;
        },
  );

  const element = document.createElement(tag);
  element.config = config;
  element.contentInstanceId = 'instance-1';
  element.widgetId = 'deck-1';
  Object.assign(element, properties);

  document.body.append(element);
  await settle(element);
  return element;
}

/**
 * @param {HTMLElement} element
 * @param {string} selector
 * @returns {HTMLElement|null}
 */
export const one = (element, selector) => element.renderRoot.querySelector(selector);

/**
 * @param {HTMLElement} element
 * @param {string} selector
 * @returns {HTMLElement[]}
 */
export const all = (element, selector) => [...element.renderRoot.querySelectorAll(selector)];

/**
 * A deck with two cards, each with an identifier, a front and a back.
 *
 * THE PER-CARD `id` IS REQUIRED BY THE PUBLISHED SCHEMA AND IS NOT DECORATION. Learner state
 * stores identifiers rather than content, so a card's identity has to survive an author
 * rewriting its front. A fixture without it is a fixture that validates against a schema
 * nobody ships, and every assertion built on it is an assertion about a deck no author could
 * have published.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function deckConfig(overrides = {}) {
  return {
    cards: [
      { id: 'card-1', front: 'What is the **capital** of France?', back: 'Paris.' },
      { id: 'card-2', front: 'What is the capital of Japan?', back: 'Tokyo.' },
    ],
    ...overrides,
  };
}

/**
 * Mount one Flashcard with the reduced-motion preference PUSHED, either way.
 *
 * **THE PREFERENCE ARRIVES AS A PROPERTY, WHICH IS THE ONLY ROUTE A REAL HOST HAS.**
 * `A11Y-011` puts the obligation on the host and `A11Y-012` forbids a widget determining the
 * preference by reading its own environment, so a test that set `--wn-motion-duration-flip`
 * on the element directly would be exercising the stylesheet and asserting nothing about the
 * contract — and it would pass against a widget that ignored the pushed property entirely,
 * which is the one defect this argument exists to catch. It is pushed BEFORE CONNECTION for
 * the same reason every other pushed property is: `LIFECYCLE-023` makes these properties a
 * host sets before the widget first renders, and the flip's whole timing is decided from the
 * value that reached the cascade.
 *
 * Both directions are exposed rather than only the true one. The animated path is not the
 * default-by-omission — it is the other half of the pair `F-6` requires covering, and naming
 * it at the call site is what keeps a reader from reading an absent argument as an oversight.
 *
 * @param {object|undefined} config The authored configuration.
 * @param {boolean} reducedMotion The preference, exactly as a host would push it.
 * @param {object} [properties] Anything else the host pushes.
 * @returns {Promise<HTMLElement>}
 */
export async function mountWithMotion(config, reducedMotion, properties = {}) {
  return mount(config, { ...properties, reducedMotion });
}

/**
 * A three-card deck, plain text on both faces.
 *
 * PLAIN TEXT ON PURPOSE. The flip and navigation cases assert which face is showing and what
 * was announced; rich text in those fixtures would put the Markdown renderer between the
 * behaviour and the assertion, so a renderer regression would surface as a flip failure.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function threeCardDeck(overrides = {}) {
  return {
    cards: [
      { id: 'card-1', front: 'First prompt', back: 'First answer' },
      { id: 'card-2', front: 'Second prompt', back: 'Second answer' },
      { id: 'card-3', front: 'Third prompt', back: 'Third answer' },
    ],
    ...overrides,
  };
}

/**
 * A one-card deck, for the boundary cases and the singular plural category.
 *
 * ONE CARD IS BOTH BOUNDARIES AT ONCE, which is what makes it the right fixture for the
 * navigation no-op: previous and next are simultaneously at the end of the deck, so a
 * control that took the disabling attribute rather than the disabled-state attribute would
 * destroy focus on the learner's very first activation.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function oneCardDeck(overrides = {}) {
  return {
    cards: [{ id: 'only-card', front: 'The only prompt', back: 'The only answer' }],
    ...overrides,
  };
}

/**
 * The string the announcement must never contain, and the deck that carries it.
 *
 * **A DISTINCTIVE VALUE RATHER THAN A LENGTH BOUND, AND THE DIFFERENCE IS THE WHOLE
 * ASSERTION.** "The announcement looks short" proves nothing — it is satisfied by an
 * announcement that carries the first forty characters of the answer, which is exactly the
 * leak that matters. A string no other part of this repository contains, asserted absent from
 * every recorded call, proves the boundedness the design depends on: a host may drop queued
 * announcements and the long one is the one that gets dropped, so an announcement that grew
 * with the card text would be an announcement that vanished on the cards that needed it.
 */
export const REVEALED_TEXT_MARKER = 'zarquonflumoxbatterypersimmon';

/**
 * A deck whose back face carries {@link REVEALED_TEXT_MARKER}.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function revealedTextDeck(overrides = {}) {
  return {
    cards: [
      {
        id: 'marked-card',
        front: 'What is the marker?',
        back: `The answer is ${REVEALED_TEXT_MARKER} and nothing else.`,
      },
      {
        id: 'second-marked-card',
        front: 'And on the second card?',
        back: `Still ${REVEALED_TEXT_MARKER}.`,
      },
    ],
    ...overrides,
  };
}

/**
 * A deck whose back face carries a paragraph, a list and a fenced code block.
 *
 * THE BACK IS THE BLOCK TIER AND THE FRONT IS THE INLINE ONE, so this fixture is what makes
 * the difference between them observable on one card rather than across two decks. The fenced
 * block is included because it is the single permitted inner scroller in this project, and a
 * tier that silently flattened it would look correct in every other fixture.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function blockTierDeck(overrides = {}) {
  return {
    cards: [
      {
        id: 'block-card',
        front: '# A heading in the inline tier',
        back: [
          'A paragraph of prose.',
          '',
          '- first item',
          '- second item',
          '',
          '```',
          'const answer = 42;',
          '```',
        ].join('\n'),
      },
    ],
    ...overrides,
  };
}

/**
 * An address that satisfies the scheme policy, and one that does not.
 *
 * THE REFUSED ONE IS REFUSED BY SCHEME RATHER THAN BY REACHABILITY, which is a different
 * failure from a load error and gets a different answer on screen: a refused address renders
 * the card's description AS TEXT, and a failed load renders the image-unavailable line. A
 * fixture that conflated them would make either answer satisfy both cases.
 *
 * IT IS AN `ftp:` ADDRESS RATHER THAN THE SCRIPT-URL SPELLING, and that is not squeamishness.
 * The permitted set is `https:` and `http:`, so every other scheme takes the same branch — the
 * widget's refusal is a set-membership test and has no special case for the dangerous one. The
 * shared lint configuration bans the script-URL form outright, and writing one into a fixture
 * to prove a refusal would mean suppressing one of this project's own security rules in order
 * to demonstrate a security behaviour, which is a bad trade for a value that exercises exactly
 * the same code path.
 */
export const PERMITTED_IMAGE = 'https://example.org/webnubs-fixture-image.png';
export const REFUSED_IMAGE = 'ftp://example.org/webnubs-fixture-image.png';

/**
 * A deck with an image and its required description.
 *
 * `alt` IS NOT OPTIONAL ONCE `image` IS SET — the published schema makes it conditionally
 * required through `dependentSchemas`, so a fixture without it is a deck no author could
 * publish and the widget would render the error notice for it.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function imageDeck(overrides = {}) {
  return {
    cards: [
      {
        id: 'image-card',
        front: 'What is shown here?',
        back: 'A fixture image.',
        image: PERMITTED_IMAGE,
        alt: 'A description of the fixture image.',
      },
    ],
    ...overrides,
  };
}

/**
 * A deck whose image address the scheme policy refuses.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function refusedImageDeck(overrides = {}) {
  return imageDeck({
    cards: [
      {
        id: 'refused-image-card',
        front: 'What is shown here?',
        back: 'Nothing, because the address was refused.',
        image: REFUSED_IMAGE,
        alt: 'The description that stands in for the refused image.',
      },
    ],
    ...overrides,
  });
}

/**
 * A deck whose image address is permitted and whose load fails.
 *
 * The address is well-formed and unreachable, which is the shape a real broken asset has: a
 * host that served a 404 and a host that moved the file produce the same error event.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function failingImageDeck(overrides = {}) {
  return imageDeck({
    cards: [
      {
        id: 'failing-image-card',
        front: 'What is shown here?',
        back: 'Nothing, because the image did not load.',
        image: 'https://localhost:1/webnubs-fixture-missing.png',
        alt: 'The description of an image that will not arrive.',
      },
    ],
    ...overrides,
  });
}
