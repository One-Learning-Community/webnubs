// The reference Flashcard widget's module: the three exports a host resolves and the element a
// learner uses.
//
// Everything that is protocol rather than this widget (the host connection, the host-set
// properties, the empty and error notices, the root wrapper with language, direction and
// preferences, saving and restoring, the call lifetime, telemetry plumbing and `focus()`) is the
// base class's: `WebNubsElement` from `@webnubs/widget-base/lit`. What is here is the deck: the
// card, the flip and the navigation.
//
// Lit, `@webnubs/widget-base` and `@webnubs/markdown` are host-provided (MODULE-001): imported
// by the specifiers a host maps, never bundled. `@webnubs/markdown-dom` is bundled.
//
// No decorators, no TypeScript, no class field that needs a transform. `static properties`
// in plain JS, exactly as `@webnubs/widget-base`'s own base class does it and for the same
// reason: a decorator here would make this repository's `experimentalDecorators` and
// `useDefineForClassFields` settings a de facto prerequisite for copying this file, which
// would make our toolchain a dependency of conformance. A vanilla implementer is the whole
// thesis, and this file is the second worked example they read.
//
// No dynamic `import()` anywhere in this package. It emits a code-split chunk referenced by
// a RELATIVE specifier, relative specifiers do not resolve from a blob URL (this was
// measured), and the widget therefore renders in development and goes blank in a
// real deployment.
//
// ── WHAT IS ABSENT, STATED SO THE ABSENCES ARE NOT READ AS OVERSIGHTS ──
//
// THIS MODULE REGISTERS NOTHING. There is no `customElements.define` in it and there must
// not be. `MODULE-019` makes the resolved tag name host-determined — a host appends a
// discriminator derived from the pinned module URL — so a module that registered itself
// would both take a name that is not its to take and make the host's discriminator
// unreachable. What is exported below is a SUGGESTION.
//
// THE SHADOW ROOT IS OPEN, AND IT IS NEVER RE-DECLARED HERE. The base states the mode
// explicitly (MODULE-020) because axe-core cannot traverse a closed root at all — so a
// closed one does not merely fail the automated accessibility tier, it makes the tier
// structurally impossible to run, and a requirement that cannot be evaluated reports
// `cantTell` rather than a violation. This phase is the one that builds that tier, so the
// property matters here more than anywhere. Restating the option, even at the same value,
// would put a second place for it to be changed from.
//
// NO LIVE REGION IS CREATED HERE AND NONE MAY BE (`A11Y-005`), including through a role that
// carries implicit live semantics. The host owns the single page-wide region and the
// announcement service is how a widget reaches it.
//
// THAT PROHIBITION IS WRITTEN IN THIS FILE BECAUSE THIS IS THE FILE IT WOULD BE VIOLATED IN,
// AND THE THING THAT WOULD VIOLATE IT IS NOW HERE. The flip announcement — "Front, card 2 of
// 12" — is below, and creating a live region on the card or on a face to carry it is the
// single most natural way to implement one. It is what somebody reaching for the obvious
// solution writes, it works perfectly on the page they test it on, and it is a conformance
// violation. Two live regions on a page is two readers racing to speak, and the one the host
// owns is the one that sequences correctly. The announcement goes through the granted
// announcement service and nowhere else. `test/no-live-region.test.js` is the fast source
// scan and `test/browser/notices.test.js` asserts the absence by DOM query, so a region
// composed from a variable or set through an attribute call is caught too.
//
// No preference is read from this widget's environment: not reduced motion, not contrast, not
// the document's language. `A11Y-011` puts that obligation on the host and `A11Y-012` forbids
// the widget doing it, because in an embedded deployment the widget's environment is not the
// learner's environment. All of them arrive as pushed properties.
//
// No markup string is formed at any point. Rich text is parsed to a tree and rendered to DOM nodes
// through the closed-set renderer in `@webnubs/markdown-dom`, each face's text built once and
// held by `this.memo`; the forms that would break that are enumerated once, in
// `packages/eslint-config`'s ban list, which lints this package and ships to third parties as
// an installable rule. Naming them again here would be a second list to drift.
//
// No display-string literal appears below. Every string a learner reads resolves through the
// catalog, and a literal is the single easiest thing to add here by accident, because it is
// what typing the words does.

import { html, nothing, unsafeCSS } from 'lit';
import { block, inline } from '@webnubs/markdown-dom';
import { preferenceStyleSheet } from '@webnubs/widget-base';
import { WebNubsElement, icon } from '@webnubs/widget-base/lit';
import { clipButton, createElementPlayer, mediaStyleSheet } from '@webnubs/widget-base/media';
import { dismissTips, uiStyleSheet } from '@webnubs/widget-base/ui';
import { readOwn } from '@webnubs/widget-base/state';
import {
  attachFlipReconcilers,
  cancelPendingSwap,
  reconcileFaceState,
  resolveFlipDurationMs,
  scheduleFaceSwap,
} from './flip.js';
import en from './messages/en.json' with { type: 'json' };
import { decodeState, encodeStateValue } from './state.js';
import STYLES from './styles.css?inline';

const styles = unsafeCSS(STYLES);

/**
 * The tag name this module suggests to a host (MODULE-011, MODULE-012).
 *
 * THE `webnubs-` PREFIX IS RESERVED TO THIS PROJECT (MODULE-013) and this widget is
 * published by it. A third party copying this file must change the PREFIX and not merely
 * the noun — `acme-flashcard`, not `webnubs-cards`. MODULE-012 requires a vendor prefix and
 * this one is not available to borrow.
 *
 * MODULE-019 is why nothing may depend on the name a host ends up registering: the resolved
 * tag name is host-determined and content, style selectors and conformance assertions must
 * never reference it. What is exported here is a SUGGESTION.
 */
export const suggestedTagName = 'webnubs-flashcard';

/**
 * The host services this widget calls (CHANNEL-007, CHANNEL-008).
 *
 * WRITTEN ONCE AND USED IN BOTH PLACES, which is the idiom `WebNubsElement`'s own docstring
 * instructs. There are two declarations and they are not interchangeable: CHANNEL-007 makes
 * THIS frozen module export the normative one — the array an administrator reads when
 * approving an install, a registry publishes, and the conformance suite grades — while
 * `WidgetClass.capabilities` is the base class's copy, used to build the connect request.
 * Assigning one to the other is what keeps them from drifting, because there is only one
 * array.
 *
 * Frozen, and readable WITHOUT INSTANTIATING THE ELEMENT. That is the property the
 * install-time review rests on: a widget that never calls connect, or that lies at connect
 * time, is still refused on the strength of what this module says about itself before any
 * of its code has run.
 *
 * The same four the MCQ declares, and each earns its place for this widget's own reasons:
 *
 * - `readState` and `writeState` — a learner who works through eight cards, leaves the page
 *   and returns comes back to card nine rather than to card one. Not achievable with either
 *   half alone.
 * - `recordEvent` — the neutral telemetry stream a real adapter derives progress from. The
 *   widget emits protocol events and knows nothing about SCORM.
 * - `announce` — the flip reaching a screen-reader user. A11Y-005 forbids the widget creating
 *   a live region of its own, so the host's is the only channel and declaring this is how the
 *   widget asks for it.
 *
 * Two members of the closed service surface are deliberately absent: preferences are pushed
 * to a widget and `focus()` is mandatory under FOCUS-001, so neither is declinable by a
 * widget or refusable by a host, and listing them would suggest otherwise.
 */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/**
 * The schemes an address may carry before this widget will emit it (TEXT-009, TEXT-010).
 *
 * MEMBERSHIP OF THE FULLY DECODED SCHEME, NEVER A SEARCH FOR A FORBIDDEN ONE. A denylist of
 * schemes is a list somebody has to keep complete; a two-member allowlist is a list that is
 * complete by construction.
 */
const PERMITTED_SCHEMES = new Set(['https:', 'http:']);

/**
 * The two face states, named rather than written as booleans at the call sites.
 *
 * The swap module takes an OPAQUE target and hands it back to the applier, so the meaning is
 * this file's alone. Two named constants rather than `true`/`false` because "the target is
 * `false`" reads as an absence at the place it is scheduled, and the thing being scheduled is
 * a presence.
 */
const FRONT = 'front';
const BACK = 'back';

/**
 * Whether an address may be emitted (TEXT-009, TEXT-010, TEXT-011).
 *
 * The platform URL parser does the decoding and the case normalisation the requirement asks
 * for, and it is used rather than a hand-written scheme extractor for exactly that reason. A
 * value it cannot parse is refused: the one thing known about it is that it is not a URL with
 * a permitted scheme.
 *
 * A relative reference is refused here too, and that is a decision rather than an omission.
 * `TEXT-009` resolves one against the content's asset base; a widget rendering standalone has
 * no asset base to resolve against, so emitting the reference unresolved would produce an
 * address relative to whatever page the widget happens to be on.
 *
 * Answers with a strict boolean, because the renderer refuses anything else.
 *
 * @param {string} url
 * @returns {boolean}
 */
function isPermittedUrl(url) {
  if (typeof url !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return PERMITTED_SCHEMES.has(parsed.protocol.toLowerCase());
}

/**
 * Whether a configuration has a cards list with nothing in it.
 *
 * Separate from the schema verdict, and checked FIRST, because zero cards is a schema
 * violation that has its own stated message. Falling through to the generic error state
 * would replace a sentence naming the exact problem — "this deck has no cards" — with one
 * that names nothing, and whoever has to act on it would lose the only detail that says what
 * to fix.
 *
 * @param {unknown} config
 * @returns {boolean}
 */
function hasNoCards(config) {
  const cards = readOwn(config, 'cards');
  return Array.isArray(cards) && cards.length === 0;
}

/**
 * The deck's cards, as an array, without trusting the configuration to have one.
 *
 * The settings were checked by the host when it accepted the content (FORM-055), so this is a
 * belt rather than the check, and the guard that keeps a render from throwing on a deck that
 * reached the page some other way.
 *
 * @param {unknown} config
 * @returns {unknown[]}
 */
/**
 * The recording for one side of a card, or null: none set, or an address this widget will not
 * load. The host has already held it to an attributed https address (FORM-024, FORM-025).
 *
 * @param {unknown} card
 * @param {string} face
 * @returns {string | null}
 */
function clipOf(card, face) {
  const source = readOwn(card, face === BACK ? 'backAudio' : 'frontAudio');
  return typeof source === 'string' && source !== '' && isPermittedUrl(source) ? source : null;
}

function cardsOf(config) {
  const cards = readOwn(config, 'cards');
  return Array.isArray(cards) ? cards : [];
}

/**
 * The element class (MODULE-011).
 *
 * Extends the shared Lit base, which supplies host discovery, the revision check, the
 * capability grant, the connection teardown of LIFECYCLE-014, the CHANNEL-005 refusal notice,
 * the notices, the saved-state plumbing and `focus()`.
 *
 * ── THE EXPOSED PART NAMES ARE PUBLISHED AND OPTIONAL ──
 *
 * `notice`, `notice-heading`, `notice-body`, `deck`, `position`, `card`, `face`, `face-label`,
 * `face-content`, `card-image`, `image-unavailable`, `clip`, `clip-unavailable`, `clip-audio`,
 * `flip`, `nav`, `previous`, `next`.
 *
 * **Nothing in the viewer, the host, a conformance test, or the protocol may depend on any
 * of them existing.** A widget that exposes no part at all is fully conformant. Making a
 * part mandatory would put a styling hook into the conformance gate, and a third-party
 * implementer would then fail the suite for a reason that has nothing to do with the
 * protocol. The names are published so that two widgets which both choose to expose them
 * are themeable by one stylesheet — a convention whose value comes precisely from being
 * optional.
 */
export class WidgetClass extends WebNubsElement {
  static widgetName = suggestedTagName;
  static capabilities = capabilities;
  static catalog = en;
  // This widget's catalog keys already carry their own namespace (`flashcard.empty.heading`).
  static catalogPrefix = 'flashcard.';
  // No config: a blank root. A deck with no cards: the empty notice, before the schema is
  // consulted, so the sentence naming the exact problem is not replaced by the generic one.
  static unconfigured = 'blank';
  static empty = hasNoCards;
  static emptyPointer = '/cards';
  /**
   * The one shape this widget insists on itself: `cards` must be a list, because the deck
   * is drawn from it. Everything else about the settings was checked by the host when it
   * accepted the content (FORM-055). A `cards` that is absent is the empty notice, and one that
   * is not a list is the error notice, here and in `checkConfig`.
   */
  static extraChecks = (config) =>
    Array.isArray(readOwn(config, 'cards')) ? [] : [{ pointer: '/cards', key: 'check.invalid' }];
  // The record is `{v: 1, i: <index>}`, kept as it was saved. A restored index that no longer
  // addresses a card is a discard to a clean start, never a clamp to the last card (E5
  // `partial`); `state.js` carries the argument.
  static state = {
    write: (index) => encodeStateValue(index),
    read(value, config) {
      const result = decodeState(value, cardsOf(config).length);
      return result.discarded
        ? { discarded: true, reason: result.reason }
        : { discarded: false, model: result.index };
    },
  };
  // The flip control is the widget's primary action and the only control meaningful on every
  // card, including the first and the last, where a navigation control is dimmed and does
  // nothing. Focus moves there only when the caller asks (F-11): never on flip, navigation or
  // restore. Both notice states have no flip control, so `focus()` declines there.
  static focusTarget = '.flip';
  static styles = [uiStyleSheet(), mediaStyleSheet(), styles, preferenceStyleSheet()];

  /** What makes a player for the deck's audio element. A test hands in one it can drive. */
  static createPlayer = createElementPlayer;

  /**
   * `static properties` rather than decorators, per the header. The host inputs are declared
   * once, by the base.
   *
   * THIS WIDGET'S OWN STATE, MARKED SO A PAGE CANNOT ASSIGN IT. A page that could set the card
   * index or the expanded state could desynchronise the accessibility tree from the screen
   * from outside the widget, which is the failure the whole flip module is built around.
   *
   * `cardIndex` and `expanded` are the learner's position and the learner's request.
   * `facing` is what the accessibility tree describes, and it is a THIRD value rather than
   * a function of the second because the two change at different moments — `expanded` at
   * activation, `facing` at the animation midpoint.
   */
  static properties = {
    cardIndex: { state: true },
    expanded: { state: true },
    facing: { state: true },
    /** Whether the flip's resolved duration is zero, measured rather than assumed. */
    staticFlip: { state: true },
    /** The card index whose image failed to load, or null. One image is on screen at a time. */
    imageFailedAt: { state: true },
    /** Whether the recording of the side that is up is playing. */
    clipPlaying: { state: true },
    /** The recording that could not be played, or null. */
    clipFailed: { state: true },
  };

  constructor() {
    super();
    // Own fields only (LIFECYCLE-001). The constructor runs on upgrade, on parse and on
    // clone, at a moment nobody chose, so no network, no learner state and no telemetry can
    // correctly happen here.
    this.cardIndex = 0;
    this.expanded = false;
    this.facing = FRONT;
    this.staticFlip = false;
    this.imageFailedAt = null;
    this.clipPlaying = false;
    this.clipFailed = null;

    // The player over the deck's one audio element, and the recording it was made for. A
    // deck has one recording at a time: that of the side that is up.
    this.clipPlayer = null;
    this.clipPlayerFor = '';

    // The rotation container the transition reconcilers are attached to, and the detach it
    // handed back. Own fields: a render that finds the same node must not re-attach.
    this.reconcilingCard = null;
    this.detachReconcilers = null;

    // Escape hides a shown arrow tooltip (WCAG 1.4.13); its teardown.
    this.detachTips = null;
  }

  connectedCallback() {
    super.connectedCallback();
    if (this.detachTips === null) this.detachTips = dismissTips(this.renderRoot);
  }

  /**
   * A PENDING SWAP TIMER MUST BE CANCELLED HERE. A timer that outlives its element wakes up
   * and writes to a detached tree: nothing is on screen, nobody is reading it, and the write
   * cannot be observed to have gone wrong.
   *
   * @returns {void}
   */
  disconnectedCallback() {
    this.detachTips?.();
    this.detachTips = null;
    // A deck taken off the page makes no more sound.
    this.dropClipPlayer();
    if (this.reconcilingCard !== null) cancelPendingSwap(this.reconcilingCard);
    this.detachReconcilers?.();
    this.detachReconcilers = null;
    this.reconcilingCard = null;

    // The base closes the connection, which aborts its lifetime signal and settles every
    // call issued under it. Called after, and not elided.
    super.disconnectedCallback();
  }

  // ── Saved state ────────────────────────────────────────────────────────────────────────

  /** The learner's position. Which face is up is never stored (N-2). */
  saveState() {
    return this.cardIndex;
  }

  /**
   * Apply the position the learner left. A RESTORE IS NOT AN ATTEMPT AND ANNOUNCES NOTHING: the
   * learner sees the position and hears nothing, and the attempt-start event waits for them to
   * do something. The base drops a restore that answers after the learner acted (F-90).
   *
   * @param {number} index
   * @returns {void}
   */
  restoreState(index) {
    this.stopClip();
    this.clipFailed = null;
    this.cardIndex = index;
    this.presentFront();
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  /**
   * The deck: the position indicator, the card, the flip control, and the navigation row.
   *
   * The unconfigured, empty and error states are the base's, in precedence order. A PARTIAL
   * DECK IS NEVER RENDERED (UI-SPEC E5 `error`): a learner studying the three of five cards
   * that happened to parse is studying content nobody published, and this is what makes R-4
   * structural rather than defended: an image with no description makes the deck invalid, so
   * the widget never reaches a card that would need defending.
   *
   * THERE IS NO LOADING STATE AND ITS ABSENCE IS STRUCTURAL (UI-SPEC E5 `loading`). The deck
   * arrives whole in the inert content already in hand when the element upgrades.
   *
   * THE ELEMENT TREE IS FIXED BY THE DESIGN CONTRACT (G-1) AND EVERY LEVEL OF IT IS
   * LOAD-BEARING:
   *
   *   .deck
   *     .position            outside the rotation container, so it does not turn (N-5)
   *     .card                the `preserve-3d` container the rotation is applied to
   *       .face--front       the two faces are SIBLINGS
   *       .face--back
   *     button.flip          carries the expanded state, points at `.card`
   *     .nav
   *       button.previous
   *       button.next
   *
   * **THE FACES ARE NOT INSIDE THE FLIP CONTROL, AND THE REASON IS TWO-FOLD AND
   * LOAD-BEARING.** The back field is the BLOCK Markdown tier, and a button's content model
   * is phrasing content, so a paragraph, list, blockquote or fenced code block inside it is
   * invalid. **Worse and less visibly: a button's accessible name is computed from its
   * contents, so a card whose faces lived inside the control would have an accessible name
   * that is the entire answer text** — which is precisely the unbounded announcement the
   * announcement design exists to prevent, arriving through the name computation instead of
   * through the live region.
   *
   * A RESTORED INDEX THAT NO LONGER ADDRESSES A CARD DISCARDS TO A CLEAN START rather than
   * clamping to the last card (E5 `partial`). The codec refuses the record on the way in; the
   * `index` below is the same decision applied to a configuration a host reassigned after the
   * restore.
   *
   * @returns {unknown}
   */
  renderActivity() {
    const cards = cardsOf(this.config);
    const total = cards.length;
    const index = this.cardIndex < total ? this.cardIndex : 0;

    return html`
      <div class="deck" part="deck">
        <div class="deck-stack">
          <span class="deck-edge deck-edge--far" aria-hidden="true"></span>
          <span class="deck-edge deck-edge--near" aria-hidden="true"></span>
          <div class="card-wrap">${this.renderCard(cards[index], index)} ${this.renderFlip()}</div>
        </div>
        ${this.renderClipAudio(cards[index])} ${this.renderNav(index, total)}
      </div>
    `;
  }

  /**
   * The position indicator, which reads at all times on both faces.
   *
   * OUTSIDE THE ROTATION CONTAINER (N-5), so it does not turn with the card and is legible
   * during the animation. It is the second of the two on-screen facts that make a dropped
   * announcement a degradation rather than a loss — the face label is the first.
   *
   * THE PLURAL CATEGORY IS SELECTED ON THE TOTAL, THROUGH `Intl.PluralRules`, NEVER BY
   * COMPARING THE INDEX TO ONE. The comparison is correct in English and silently wrong in
   * several of the languages this exists to serve, and the total is the noun the sentence is
   * about.
   *
   * @param {number} index
   * @param {number} total
   * @returns {unknown}
   */
  renderPosition(index, total) {
    return html`
      <p class="position" part="position">
        ${this.text('position', { n: index + 1, total }, total)}
      </p>
    `;
  }

  /**
   * The rotation container and its two faces.
   *
   * BOTH FACES ARE ALWAYS IN THE DOM, in both states. The face that is not showing carries
   * the inert attribute AND the hidden-from-accessibility attribute, and the pairing is what
   * makes the second one safe: the analysis engine's focus-disabled check returns true for
   * any node carrying the inert attribute or having an inert ancestor, so an inert subtree
   * contributes zero tabbable elements and the focus-inside-hidden rule passes.
   *
   * `?inert=` IS A BOOLEAN ATTRIBUTE BINDING AND THAT IS THE POINT. The engine reads the
   * ATTRIBUTE, not a computed inertness, and a non-reflecting property assignment leaves the
   * attribute absent while the element behaves inertly — a passing widget and a failing gate
   * for the same tree. `styles.css`'s reduced-motion rule reads the same attribute in a
   * selector, so there are now two consumers of its presence and neither can see a property.
   *
   * THE ROTATION CLASS FOLLOWS THE LEARNER'S REQUEST AND THE INERT SWAP FOLLOWS THE PAINT.
   * `expanded` changes at activation, so the transition starts immediately; `facing` changes
   * at the animation midpoint, which is when backface-visibility changes which face is
   * painted. They are deliberately two values rather than one.
   *
   * @param {unknown} card
   * @param {number} index
   * @returns {unknown}
   */
  renderCard(card, index) {
    const showingBack = this.facing === BACK;
    const rotation = this.expanded ? ' card--flipped' : '';
    const motionless = this.staticFlip ? ' card--static' : '';

    /* eslint-disable lit-a11y/click-events-have-key-events --
       A click on the card is a pointer shortcut to the flip strip below it, which is the one
       keyboard and assistive-technology control (`onCardClick`). A key handler here would be a
       second, competing route; the strip already takes Enter and Space as a native button. */
    return html`
      <div
        id="card"
        class="card${rotation}${motionless}"
        part="card"
        @click=${(event) => this.onCardClick(event)}
      >
        ${this.renderFace(FRONT, card, index, showingBack)}
        ${this.renderFace(BACK, card, index, !showingBack)}
      </div>
    `;
    /* eslint-enable lit-a11y/click-events-have-key-events */
  }

  /**
   * One face: its label, then its content.
   *
   * THE FACE LABEL COMES FIRST AND IT IS VISIBLE TEXT rather than a hidden label. It is the
   * signal that survives everything else — a learner in greyscale, with animation off, with
   * the host's live region unavailable, still knows which face is showing.
   *
   * THE FRONT RENDERS THE OPTIONAL IMAGE ABOVE THE FRONT TEXT (R-3). An image is most often
   * the thing being asked about, so the front is the prompt position and the back stays the
   * answer alone.
   *
   * @param {string} face
   * @param {unknown} card
   * @param {number} index
   * @param {boolean} hidden Whether this is the face that is NOT showing.
   * @returns {unknown}
   */
  renderFace(face, card, index, hidden) {
    const isFront = face === FRONT;

    return html`
      <div
        class="face ${isFront ? 'face--front' : 'face--back'}"
        part="face"
        ?inert=${hidden}
        aria-hidden=${hidden ? 'true' : nothing}
      >
        <p class="face-label" part="face-label">
          ${isFront ? this.sideNames().front : this.sideNames().back}
        </p>
        <div class="face-content" part="face-content">
          ${isFront ? this.renderImage(card) : nothing}
          ${this.renderRichText(readOwn(card, isFront ? 'front' : 'back'), face, index)}
          ${this.renderClip(card, face, hidden)}
        </div>
      </div>
    `;
  }

  /**
   * The card's optional image, or what stands in its place.
   *
   * A CARD WITH NO ASSET RENDERS NO IMAGE ELEMENT AT ALL (E4 `empty`) — not a placeholder,
   * not a reserved box, not a broken-image glyph. There is nothing to stand in for.
   *
   * `decoding="async"` AND DELIBERATELY NO LAZY LOADING (R-5). The current card's image is
   * the visible one, and lazy-loading the only image on screen delays exactly the thing the
   * learner is waiting for. No reserved aspect box and no fixed height either: the envelope
   * carries no intrinsic dimensions to reserve space from, so any box would be a guess.
   *
   * NO COVERING FIT. Cropping a learner's prompt image silently removes the question.
   *
   * TWO DIFFERENT THINGS CAN GO WRONG AND THEY GET DIFFERENT ANSWERS:
   *
   *   - THE ADDRESS IS REFUSED BY THE SCHEME POLICY — the description is rendered AS TEXT
   *     (E4 `long-text`). The description is required once the asset is set, so it is
   *     present and it says more than a generic line does.
   *   - THE IMAGE FAILED TO LOAD — the image-unavailable line from the catalog (R-5).
   *
   * NEITHER TAKES THE DANGER TREATMENT. One missing image is not a failed card, and the text
   * faces continue to work. Both carry a console diagnostic, because a learner cannot act on
   * either and the person who can is not looking at the screen.
   *
   * @param {unknown} card
   * @returns {unknown}
   */
  renderImage(card) {
    const source = readOwn(card, 'image');
    if (typeof source !== 'string' || source === '') return nothing;

    const description = readOwn(card, 'alt');
    const text = typeof description === 'string' ? description : '';

    if (!isPermittedUrl(source)) return this.renderImageStandIn(text);
    if (this.imageFailedAt === this.cardIndex) {
      return this.renderImageStandIn(this.text('image.unavailable'));
    }

    return html`
      <img
        class="card-image"
        part="card-image"
        src=${source}
        alt=${text}
        decoding="async"
        @error=${() => this.onImageError(source)}
      />
    `;
  }

  /**
   * The line that stands where an image would have been.
   *
   * The Label role in the muted-strong colour, wrapping rather than truncating, and NOT the
   * danger treatment — the deck-level notices own that, and borrowing it here would tell a
   * learner the card failed when one picture did.
   *
   * @param {string} text Already resolved, because the two callers resolve different things.
   * @returns {unknown}
   */
  // ── A recording on a side ──────────────────────────────────────────────────────────────

  /**
   * The deck's one audio element: the recording of the side that is up, when that side has one
   * that can be played. It has no controls of the browser's own, so it draws nothing; the
   * button on the side is the control. Nothing is fetched until the learner presses it, and
   * nothing ever plays by itself.
   *
   * @param {unknown} card
   */
  renderClipAudio(card) {
    const source = clipOf(card, this.facing);
    if (source === null || source === this.clipFailed) return nothing;
    return html`<audio class="clip-audio" part="clip-audio" preload="none" src=${source}></audio>`;
  }

  /**
   * One side's button, under its words, and under that a line when the recording could not be
   * played. THE BUTTON STAYS: this deck moves focus nowhere by itself (F-11), and a button
   * that went away would take the learner's focus with it. Pressing it again tries again.
   * Both sides are drawn and one is inert, so only the side that is up can say it is playing.
   *
   * @param {unknown} card
   * @param {string} face
   * @param {boolean} hidden
   */
  renderClip(card, face, hidden) {
    const source = clipOf(card, face);
    if (source === null) return nothing;
    return html`${clipButton(html, {
      text: (key) => this.text(key),
      playing: !hidden && this.clipPlaying,
      onPlay: () => this.playClip(),
      onStop: () => this.stopClip(),
    })}
    ${
      source === this.clipFailed
        ? html`<p class="clip-unavailable" part="clip-unavailable">
            ${this.text('clip.unavailable')}
          </p>`
        : nothing
    }`;
  }

  /** Keep the player on the audio element that exists now, for the recording it has now. */
  syncClipPlayer() {
    const audio = this.renderRoot?.querySelector('audio.clip-audio') ?? null;
    const source = audio?.getAttribute('src') ?? '';
    if (audio !== null && this.clipPlayer !== null && this.clipPlayerFor === source) return;

    this.dropClipPlayer();
    if (audio === null) return;
    const player = /** @type {any} */ (this.constructor).createPlayer(audio);
    this.clipPlayer = player;
    this.clipPlayerFor = source;
    player.addEventListener('state', (/** @type {CustomEvent} */ event) => {
      if (event.detail === 'buffering') return;
      this.clipPlaying = event.detail === 'playing';
    });
    player.addEventListener('error', () => this.onClipError(source));
  }

  dropClipPlayer() {
    this.clipPlayer?.pause();
    this.clipPlayer?.destroy();
    this.clipPlayer = null;
    this.clipPlayerFor = '';
    this.clipPlaying = false;
  }

  /** Pressing play is the learner acting: a late restore must not move them (F-90). */
  playClip() {
    // As the card turns, the side going away still has its button for a moment. A press then
    // would start a recording the turn is about to cut off.
    if (this.facing !== (this.expanded ? BACK : FRONT)) return;
    this.noteAction();
    this.beginAttempt();
    // A recording that failed is tried again from a new audio element: one that has failed
    // does not load again by being asked to play.
    this.clipFailed = null;
    this.renderNow();
    this.syncClipPlayer();
    if (this.clipPlayer === null) return;
    // Said to be playing from the press, not from the first sound, so a recording that is slow
    // to load can be stopped. The player corrects it if nothing plays.
    this.clipPlaying = true;
    this.clipPlayer.play();
  }

  /** Stop, and go back to the start: a clip is heard whole each time. */
  stopClip() {
    if (this.clipPlayer === null) return;
    this.clipPlayer.pause();
    this.clipPlayer.seek(0);
    this.clipPlaying = false;
  }

  /**
   * A recording that cannot be played gets one line, said once through the host. Not the danger
   * treatment, as with an image: the card's words are all still there.
   *
   * @param {string} source
   */
  onClipError(source) {
    if (this.clipFailed === source) return;
    this.clipFailed = source;
    this.clipPlaying = false;
    this.announce(this.text('clip.unavailable'));
    console.warn(`[webnubs-flashcard] A card recording could not be played: ${source}`);
  }

  renderImageStandIn(text) {
    return html`<p class="image-unavailable" part="image-unavailable">${text}</p>`;
  }

  /**
   * @param {string} source
   * @returns {void}
   */
  onImageError(source) {
    this.imageFailedAt = this.cardIndex;
    console.warn(`[webnubs-flashcard] A card image could not be loaded: ${source}`);
  }

  /**
   * The flip control.
   *
   * IT CARRIES THE EXPANDED STATE AND POINTS AT THE ROTATION CONTAINER, and both identifiers
   * live inside this widget's own shadow root — there is no cross-root reference here, which
   * is the one shape of it that works.
   *
   * **ITS LABEL IS ONE CONSTANT CATALOG ENTRY AND DOES NOT TOGGLE WITH STATE.** The label and
   * the expanded state are two channels for one fact, and two channels can contradict: a
   * control labelled "show front" while reporting itself expanded is read aloud as a sentence
   * with two subjects. The disclosure pattern keeps the label constant and lets the state
   * carry the state. The sighted learner's state signal is the face label and the card
   * content, neither of which is the button.
   *
   * @returns {unknown}
   */
  renderFlip() {
    return html`
      <button type="button" class="flip flip-strip" part="flip" @click=${() => this.flip()}>
        ${icon('flip')} ${this.flipLabel()}
      </button>
    `;
  }

  /**
   * The navigation row: two ordinary buttons, in DOM order, which is visual order.
   *
   * **AT THE DECK BOUNDARY A CONTROL TAKES THE DISABLED-STATE ATTRIBUTE AND STAYS FOCUSABLE,
   * AND ACTIVATION IS A NO-OP. IT IS NEVER GIVEN THE DISABLING ATTRIBUTE.** A control that
   * acquires the disabling attribute WHILE IT HOLDS FOCUS destroys that focus: a learner tabs
   * to next, activates until the last card, and lands on the document body with no
   * announcement and no idea where they are. The state attribute conveys the same fact to
   * assistive technology, keeps the control in the tab order, and keeps focus alive.
   *
   * The no-op is not silent: the position indicator reads the last position and the control
   * announces itself as dimmed. This diverges from the studio's repeat chrome deliberately,
   * and that surface is not edited here.
   *
   * NO ROVING TABINDEX, NO COMPOSITE WIDGET, NO MANAGED FOCUS, AND NO KEY HANDLING AT ALL.
   * The deck is not a selection, so the specification's keyboard-model requirements do not
   * bind it, and that freedom is spent on the least inventive option available. It also
   * discharges the constraint that the card-navigation model must not collide with the flip
   * control's own key handling — there is no collision because there is no key handling.
   *
   * **THERE IS NO COMPLETION SURFACE AND THE ABSENCE IS THE POINT.** Reaching the last card
   * produces a dimmed next control and nothing else. See `reportProgress` for the finding
   * that makes the absence a requirement rather than an omission.
   *
   * @param {number} index
   * @param {number} total
   * @returns {unknown}
   */
  renderNav(index, total) {
    const atFirst = index <= 0;
    const atLast = index >= total - 1;

    return html`
      <div class="nav" part="nav">
        <button
          type="button"
          class="previous wn-btn wn-btn--round wn-tip wn-tip--end"
          part="previous"
          aria-label=${this.text('previous.label')}
          data-tip=${this.text('previous.label')}
          aria-disabled=${atFirst ? 'true' : 'false'}
          @click=${() => this.goToCard(index - 1, total)}
        >
          ${icon('chevron-left', { dir: true })}
        </button>
        ${this.renderPosition(index, total)}
        <button
          type="button"
          class="next wn-btn wn-btn--round wn-tip"
          part="next"
          aria-label=${this.text('next.label')}
          data-tip=${this.text('next.label')}
          aria-disabled=${atLast ? 'true' : 'false'}
          @click=${() => this.goToCard(index + 1, total)}
        >
          ${icon('chevron-right', { dir: true })}
        </button>
      </div>
    `;
  }

  /**
   * One rich-text field of one face, at one of the two tiers.
   *
   * BOTH GO THROUGH THE CLOSED-SET RENDERER, which parses with HTML disabled at the tokenizer
   * and builds DOM nodes directly: no markup string is formed and no HTML node can exist to
   * leak. That is a provable property rather than a sanitiser's promise, and it is why no
   * unsafe insertion form appears anywhere here.
   *
   * THE FRONT IS THE INLINE TIER AND THE BACK IS THE BLOCK TIER. A card front is a prompt
   * rather than a document, and the tier is what says so structurally instead of by
   * convention: block syntax in the front FLATTENS rather than failing, so an authored
   * heading there renders as its own text.
   *
   * BUILT ONCE PER CARD AND FACE, AND HELD BY SOURCE TEXT. Flipping, moving between cards and a
   * pushed preference change re-render this element, and a re-created node would drop the
   * focus of a learner who has tabbed to a link in the back face. The key names the card and
   * the face, so a face is rebuilt only when its own text changed.
   *
   * An empty or whitespace-only field renders as empty content, never an error. An optional
   * field left blank is the most common input a rich-text renderer ever receives.
   *
   * @param {unknown} value
   * @param {string} face
   * @param {number} index
   * @returns {unknown}
   */
  renderRichText(value, face, index) {
    const source = typeof value === 'string' ? value : '';
    return this.memo(`${face}:${index}`, source, () =>
      face === FRONT
        ? inline(source, { urlPolicy: isPermittedUrl })
        : block(source, { urlPolicy: isPermittedUrl }),
    );
  }

  // ── The flip ───────────────────────────────────────────────────────────────────────────

  /**
   * Turn the card.
   *
   * **THE EXPANDED STATE CHANGES AT ACTIVATION, NOT AT ANIMATION END (F-1).** The control's
   * state is the state of the learner's REQUEST; making it wait for a transition ties an
   * accessibility fact to a visual effect, and a screen reader reading the button twenty
   * milliseconds later would hear the old one.
   *
   * The inert swap is handed to the timing module, which cancels any pending one, resolves
   * the duration from the page rather than from a constant, applies synchronously when that
   * duration is zero, and otherwise applies at the midpoint — where backface-visibility
   * changes which face is painted.
   *
   * **ONE ANNOUNCEMENT PER ACTIVATION, AND NO DEBOUNCE (F-7).** A learner who flips four
   * times fast produces four announcements, and the HOST's bounded queue with per-widget
   * fairness is what handles the burst. A widget-side debounce would be a widget compensating
   * for a host service it is forbidden to assume anything about, on the wrong side of the
   * boundary.
   *
   * FOCUS IS NOT MOVED. It stays on this control, whose own state just changed.
   *
   * @returns {void}
   */
  /**
   * The two sides' names: the author's (`frontLabel`, `backLabel`, plain text) or the learner
   * catalog's "Front" and "Back". They name the header and the flip strip only; announcements
   * stay whole translated sentences (C-6).
   *
   * @returns {{front: string, back: string, authored: boolean}}
   */
  sideNames() {
    const front = readOwn(this.config, 'frontLabel');
    const back = readOwn(this.config, 'backLabel');
    // Blank counts as unnamed: the schema cannot refuse spaces (no `pattern` in a form schema),
    // and a blank name would show an empty header and "Show   ".
    const named = (value) => typeof value === 'string' && value.trim() !== '';
    return {
      front: named(front) ? front : this.text('face.front'),
      back: named(back) ? back : this.text('face.back'),
      authored: named(front) || named(back),
    };
  }

  /** The flip strip's words: "Show back" and "Show front", or "Show {name}" for author names. */
  flipLabel() {
    const names = this.sideNames();
    if (!names.authored) return this.text(this.expanded ? 'flip.show.front' : 'flip.show.back');
    return this.text('flip.show', { side: this.expanded ? names.front : names.back });
  }

  /**
   * A click on the card itself flips it: a pointer shortcut to the flip strip, which stays the
   * one control for keyboards and assistive technology (a card holding lists and images cannot
   * itself be a button without being flattened). A click on anything interactive on the card,
   * a link above all, is that thing's own and never flips.
   *
   * @param {MouseEvent} event
   */
  onCardClick(event) {
    const target = /** @type {Element | null} */ (event.target);
    if (target?.closest?.('a, button, input, select, textarea, summary')) return;
    this.flip();
  }

  flip() {
    const card = this.rotationContainer();
    if (card === null) return;
    this.noteAction();
    this.stopClip();

    this.expanded = !this.expanded;
    const target = this.expanded ? BACK : FRONT;
    scheduleFaceSwap(card, target, (face) => this.applyFace(face));
    this.renderNow();

    this.beginAttempt();
    this.announceFace(target, this.cardIndex, cardsOf(this.config).length);
  }

  /**
   * Apply a face state. Idempotent, because the reconciler runs it again unconditionally.
   *
   * @param {unknown} face
   * @returns {void}
   */
  applyFace(face) {
    this.facing = face === BACK ? BACK : FRONT;
  }

  /**
   * Put the pending state change into the DOM now, in this task, rather than at the next
   * microtask checkpoint.
   *
   * **THIS IS WHAT MAKES "THE EXPANDED STATE CHANGES AT ACTIVATION" A FACT ABOUT THE DOM
   * RATHER THAN ABOUT A FIELD.** The reactive default batches an update into a microtask, so
   * the attribute an assistive technology reads lands one turn after the learner's key came
   * up. That is invisible in every manual test and it is the exact gap `F-1` describes: the
   * state of the request must be readable the moment the request is made, and an assertion
   * written in the activation's own task must be able to see it.
   *
   * It is also what collapses the reduced-motion path into ONE synchronous transition (`F-6`):
   * on that path the face swap has already been applied by the time this runs, so the rotation
   * class, the expanded state and the inert swap all reach the DOM in the same turn — which is
   * the sentence criterion 2 of this phase is.
   *
   * NOT A GENERAL POLICY. It is called from the two learner-driven paths and from nowhere
   * else; rendering synchronously on every property change would flush a render per pushed
   * preference on a page that is still assembling itself.
   *
   * @returns {void}
   */
  renderNow() {
    if (typeof this.performUpdate === 'function') this.performUpdate();
  }

  /**
   * @returns {HTMLElement|null}
   */
  rotationContainer() {
    return this.renderRoot?.querySelector('.card') ?? null;
  }

  // ── Deck navigation ────────────────────────────────────────────────────────────────────

  /**
   * Move to another card, or do nothing at the boundary.
   *
   * **AT THE BOUNDARY THIS IS A NO-OP RATHER THAN AN ERROR.** The control that asked stays in
   * the tab order carrying the disabled-state attribute, so the learner's focus survives —
   * which is the whole reason the disabling attribute is never used here.
   *
   * **NAVIGATING ALWAYS PRESENTS THE FRONT FACE (N-2).** Per-card flip state is not stored,
   * because learner state is a version stamp and an index; presenting the back of a card the
   * learner has not read yet would be incoherent, and remembering it across a reload would
   * need state the contract does not carry.
   *
   * The front is restored SYNCHRONOUSLY, with no midpoint timer: navigation is instantaneous,
   * and an accessibility state that arrived a hundred milliseconds after the card did would
   * describe the card the learner just left.
   *
   * NOTHING VISIBLE CHANGES WHEN THE WRITE FAILS. The learner is on the card they navigated to
   * and only the saving of that fact failed; the base reports it on the console.
   *
   * @param {number} index
   * @param {number} total
   * @returns {void}
   */
  goToCard(index, total) {
    if (!Number.isInteger(index) || index < 0 || index >= total) return;
    this.noteAction();
    this.stopClip();
    // A recording that failed on one card is tried afresh on the next visit, as an image is.
    this.clipFailed = null;

    this.cardIndex = index;
    this.presentFront();
    this.renderNow();

    this.beginAttempt();
    this.announceFace(FRONT, index, total);
    this.reportProgress(index, total);
    this.save();
  }

  /**
   * Put the card front-side up, with no animation and no timer.
   *
   * **THE PENDING SWAP IS RE-AIMED RATHER THAN MERELY CANCELLED, AND THE DIFFERENCE IS A BUG
   * THAT WOULD NOT SHOW UP FOR MONTHS.** Cancelling alone clears the timer and leaves the
   * record aiming at the face the learner was flipping towards. The rotation then unwinds,
   * fires its own transition event, and the unconditional reconciler applies that stale
   * target — so the accessibility tree reports the back of a card whose front is on screen,
   * on a path with no timer left to blame. Scheduling the front and immediately reconciling
   * re-points the record AND applies it in the same task, so every later reconcile is
   * idempotent and correct.
   *
   * @returns {void}
   */
  presentFront() {
    this.expanded = false;
    this.imageFailedAt = null;

    const card = this.rotationContainer();
    if (card === null) {
      this.facing = FRONT;
      return;
    }
    scheduleFaceSwap(card, FRONT, (face) => this.applyFace(face));
    reconcileFaceState(card);
  }

  // ── The announcement ───────────────────────────────────────────────────────────────────

  /**
   * Announce a face and a position, through the HOST's single live region.
   *
   * **EXACTLY TWO WHOLE SENTENCES AND NEVER A THIRD SHAPE.** Two catalog keys, each carrying
   * its own plural forms, and never a template with a translated face name substituted into
   * it — interpolating a translated word into a translated sentence is a word-order and
   * agreement bug in most of the languages this exists to serve, and it is a SILENT one.
   *
   * **THE ANNOUNCEMENT NEVER CONTAINS THE REVEALED TEXT.** It stays bounded no matter how much
   * Markdown an author wrote, which matters because a host may drop queued announcements and
   * the long one is the one that gets dropped. The card text is already reachable: focus is on
   * the flip control and the face is adjacent in the reading order.
   *
   * NOTHING IS ANNOUNCED ON FIRST RENDER OR ON STATE RESTORE. A returning learner resuming at
   * card seven sees the position and hears nothing; a six-widget page would otherwise open
   * with six position announcements. That is why this is called from the two learner-driven
   * paths and from nowhere else.
   *
   * THE CALL IS MADE AND NOT DEPENDED ON. `this.announce` is guarded by the base: a host that
   * THROWS from `announce` is defective (`CHANNEL-015`), and `goToCard` calls this BEFORE
   * `reportProgress` and `save`, so an unguarded throw would take the progress event and the
   * learner's saved position with it. Every fact the announcement carries is also on screen —
   * the face label and the position indicator — so a dropped announcement is a degradation and
   * not a loss.
   *
   * @param {string} face
   * @param {number} index
   * @param {number} total
   * @returns {void}
   */
  announceFace(face, index, total) {
    this.announce(
      this.text(face === BACK ? 'announce.back' : 'announce.front', { n: index + 1, total }, total),
    );
  }

  // ── Telemetry ──────────────────────────────────────────────────────────────────────────

  /**
   * Report advancement, and nothing else.
   *
   * **THIS DECK EMITS PROGRESS AND NEVER A SCORED RESULT**, which is the specification's own
   * recommendation for a widget reporting advancement through content that has no score. A
   * terminal scored result would write a meaningless number into a gradebook — a perfect score
   * for turning cards over — and a self-assessed recall rating is a self-report rather than an
   * assessment, landing in the same field looking like one.
   *
   * **AND HERE IS WHAT THAT COSTS, WHICH IS A FINDING RATHER THAN A DEFECT.** The completion
   * flag travels only on a scored result, so a deck following the recommendation can reach
   * full progress and never signal completion — a record-keeping adapter's status stays
   * incomplete permanently. That is a real gap in the neutral vocabulary, found by the widget
   * built to find things, and it is recorded in the phase's deferred items with a trigger
   * rather than papered over here. **It is also why there is no completion surface in this
   * element**: a widget that drew one anyway would be asserting in pixels a fact its telemetry
   * cannot carry, and the learner would see one thing while the record said another.
   *
   * NO PARENT, NO CONTAINER, NO POSITION IN A PAGE travels in the payload. The host derives
   * the context from the origin of the event, with certainty, because it instantiated the
   * widget.
   *
   * ═══ THE RESOLUTION, APPENDED BENEATH THE FINDING RATHER THAN REPLACING IT ═══
   *
   * **THE COMPLETION FLAG STILL TRAVELS ONLY ON A SCORED RESULT, AND THAT NO LONGER MATTERS,
   * BECAUSE THERE IS NOW A VERB FOR THE FACT.** `spec/protocol/05-telemetry.md` §3.5 defines
   * `result.unscored` — a result of record that is final and carries no score — with an
   * empty payload (`TELEMETRY-036`), an obligation to prefer it over a fabricated
   * `result.scored` (`TELEMETRY-037`), and a prohibition on emitting both within one attempt
   * (`TELEMETRY-038`). §3.5's opening paragraph names this deck's route as the first of the
   * three the verb was made from. It is wired into `reportUnscoredResult` below, which this
   * method calls when progress reaches one, and into the conformance suite's
   * `assertUnscoredResult`.
   *
   * So the record-keeping adapter's status no longer has to stay incomplete forever on
   * account of the vocabulary. Whether the one adapter in this repository projects the new
   * verb onto a status value is a separate question `TELEMETRY-039` leaves to the adapter as
   * a permission rather than an obligation, and `test/adapter-projection.test.js` in the
   * rating and short-answer packages records what it does today.
   *
   * The finding above is left exactly as written. It is the record of how the gap was found,
   * and it is the first of the three independent arrivals the specification minor was argued
   * from — a reader has to be able to see the problem and the answer in one place, in that
   * order.
   *
   * @param {number} index
   * @param {number} total
   * @returns {void}
   */
  reportProgress(index, total) {
    if (total <= 0) return;
    const progress = (index + 1) / total;
    this.record('progress.changed', { progress });
    if (progress >= 1) this.reportUnscoredResult();
  }

  /**
   * Say that the deck is finished and that there is no score for it.
   *
   * ── THIS IS THE RESOLUTION OF THE FINDING `reportProgress` HOLDS OPEN ──
   *
   * `spec/protocol/05-telemetry.md` §3.5 defines `result.unscored`, and its opening paragraph
   * names this deck's route as the first of the three that produced it — "one reporting
   * advancement through content that has no score, which could therefore never say it had
   * finished". So this is not a verb this widget is borrowing; it is a verb this widget's own
   * silence is part of the argument for, and leaving the deck silent after writing that
   * argument would be the oddest possible outcome.
   *
   * **TIED TO FULL PROGRESS, BECAUSE FULL PROGRESS IS THE FACT THE FINDING NAMES.** The
   * finding is precisely that a deck "can reach full progress and never signal completion", so
   * the completion is emitted at the moment the deck reaches it and nowhere else. There is no
   * second definition of "finished" for a deck to disagree with itself about.
   *
   * **AND IT CHANGES NOTHING THE FINDING SAID MUST NOT CHANGE.** No `result.scored` is
   * emitted here or anywhere in this file, so no perfect mark is written into a gradebook for
   * turning cards over (`TELEMETRY-037` is what makes that the required move rather than a
   * preference, and `TELEMETRY-038` forbids emitting both kinds of result in one attempt).
   * The payload is empty, per `TELEMETRY-036`. **AND THERE IS STILL NO COMPLETION SURFACE IN
   * THIS ELEMENT.** Drawing one is a separate decision about the interface — a deck the
   * learner can navigate back through is not obviously finished to the person looking at it —
   * and the finding's argument for the absence was that the telemetry could not carry the
   * fact. It can now, so the reason is gone, but the decision has not been made and this plan
   * does not make it in passing.
   *
   * EMITTED AGAIN IF THE LEARNER LEAVES THE LAST CARD AND RETURNS TO IT. `TELEMETRY-036`'s
   * rationale settles that: two of these events assert the same thing, so §6's last-one-wins
   * rule has nothing to arbitrate and the no-de-duplication rule stays intact.
   *
   * ── WHAT THIS DECK STILL OWES, RECORDED SO THE THIRD FINDING DOES NOT LOOK HALF-CLOSED ──
   *
   * A ONE-CARD DECK IS AT FULL PROGRESS ON SIGHT AND REPORTS NEITHER PROGRESS NOR THIS
   * EVENT, because `goToCard` is the only caller of `reportProgress` and a one-card deck is
   * never navigated. That predates this change and is untouched by it — the deck reported no
   * progress for a one-card deck before §3.5 existed — and fixing it means deciding whether
   * mounting a deck is advancement, which is a different question from how an unscorable
   * result is represented. Left open deliberately, and named here rather than in a planning
   * document, because this is the file a reader of the one-card case will be looking at.
   *
   * @returns {void}
   */
  reportUnscoredResult() {
    // EMPTY, per `TELEMETRY-036`. A `complete: true` here would be a second spelling of what
    // the `progress.changed` above already said under `TELEMETRY-019`.
    this.record('result.unscored', {});
  }

  // ── After every render ─────────────────────────────────────────────────────────────────

  /**
   * @param {Map<string, unknown>} changed
   * @returns {void}
   */
  updated(changed) {
    super.updated(changed);
    this.syncReconcilers();
    this.syncFlipMode();
    this.syncClipPlayer();
  }

  /**
   * Keep the transition reconcilers attached to the rotation container that exists now.
   *
   * BOTH TRANSITION OUTCOMES ARE LISTENED FOR, inside the module: an interrupted transition
   * fires the cancel event and never the end one, and listening only to the end leaves the
   * widget permanently describing the face it was heading towards when it was interrupted.
   *
   * @returns {void}
   */
  syncReconcilers() {
    const card = this.rotationContainer();
    if (card === this.reconcilingCard) return;

    if (this.reconcilingCard !== null) cancelPendingSwap(this.reconcilingCard);
    this.detachReconcilers?.();
    this.detachReconcilers = null;
    this.reconcilingCard = card;
    if (card !== null) this.detachReconcilers = attachFlipReconcilers(card);
  }

  /**
   * Decide whether the rotation is applied at all, from the ONE number that already decides
   * the timer.
   *
   * **THE BRANCH IS TAKEN HERE, IN JAVASCRIPT, AND IT COULD NOT BE TAKEN IN CSS.** Under
   * reduced motion the rotation must not be applied AT ALL rather than applied over zero
   * duration, because a zero-duration rotation still produces a repaint at a transformed
   * position on some engines. A stylesheet cannot decide that from the duration token: two
   * times cannot be divided into a multiplier, a preference media query is itself the
   * conformance violation this widget exists to avoid, a second token breaks the one-token
   * rule and reports as unknown to the stylesheet scan, and a style container query decides it
   * by string-matching one spelling of zero against another.
   *
   * So the resolver that already owns the number owns the branch too, and the timing and the
   * geometry cannot disagree because neither of them holds a second copy.
   *
   * MEASURED RATHER THAN DERIVED FROM THE PUSHED PREFERENCE. Reading the preference property
   * here would be a second source of truth for a fact the stylesheet has already resolved,
   * fallback and all, and the two would drift the first time a platform token layer set the
   * duration itself.
   *
   * MEASURING AFTER A RENDER MEANS ONE EXTRA RENDER WHEN THE ANSWER CHANGES, and the reactive
   * base logs a development-mode advisory about it. That is the whole cost and it is bounded:
   * the assignment is guarded on inequality, so it happens once when a page's duration
   * actually changes and never again. It cannot be moved earlier — the value is a property of
   * an element that does not exist until it has been rendered once.
   *
   * @returns {void}
   */
  syncFlipMode() {
    const card = this.reconcilingCard;
    if (card === null) return;
    const motionless = resolveFlipDurationMs(card) === 0;
    if (motionless !== this.staticFlip) this.staticFlip = motionless;
  }
}
