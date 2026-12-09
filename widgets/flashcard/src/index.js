// The reference Flashcard widget's module: the three exports a host resolves, the element a
// learner uses, and the string resolver every display string goes through.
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
// No markup string is formed at any point. Rich text is parsed to a tree and rendered through
// the closed-set renderer in `@webnubs/markdown-lit`; the forms that would break that are
// enumerated once, in `packages/eslint-config`'s ban list, which lints this package and ships
// to third parties as an installable rule. Naming them again here would be a second list to
// drift.
//
// No display-string literal appears below. Every string a learner reads resolves through the
// catalog, and a literal is the single easiest thing to add here by accident, because it is
// what typing the words does.

import { html, nothing } from 'lit';
import { validate } from '@webnubs/content-validate';
import { parseBlock, parseInline } from '@webnubs/markdown';
import { renderMarkdown } from '@webnubs/markdown-lit';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import {
  STATE_DEADLINE_MS,
  beginAttempt,
  createRestore,
  readOwn,
  recordEventOrWarn,
  reportStateDiscard,
  writeStateBounded,
} from '@webnubs/widget-base/state';
import { createTextResolver, directionFor } from '@webnubs/widget-base/text';
import formSchema from '../form-schema.json' with { type: 'json' };
import {
  attachFlipReconcilers,
  cancelPendingSwap,
  reconcileFaceState,
  resolveFlipDurationMs,
  scheduleFaceSwap,
} from './flip.js';
import en from './i18n/en.json' with { type: 'json' };
import { decodeState, encodeStateValue } from './state.js';
import { styles } from './styles.js';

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

/** The locale used when the host has pushed none. */
/** This widget's console prefix, on every diagnostic line it or the runtime writes for it. */
const LOG_PREFIX = '[webnubs-flashcard]';

const DEFAULT_LOCALE = 'en';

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
 * The resolver over the catalogs this bundle ships (FORM-028). No prefix: this widget's keys
 * are already written in full, `flashcard.`-namespaced.
 */
const resolveCatalogText = createTextResolver({ catalogs: { en }, defaultLocale: DEFAULT_LOCALE });

/**
 * Resolve one display string: the catalog entry for the host-pushed content language, with
 * `Intl.PluralRules` categories and `{name}` substitution, or the key itself verbatim, never
 * English and never blank (FORM-033, FORM-034). `@webnubs/widget-base/text` carries the
 * reasoning; this export is kept so the module's surface is unchanged.
 *
 * NUMBERS ARE VALUES; WORDS ARE KEYS. Substitution is not a route for assembling a sentence
 * from translated parts: C-6 makes the two flip announcements two whole sentences with their
 * own plural forms, precisely so that no caller ever passes a translated face name in as a
 * value. The Rating and the Ordering relax this rule once each, for author content, and say
 * why.
 *
 * @param {unknown} language The host-pushed content language (A11Y-010).
 * @param {string} key
 * @param {{count?: number, values?: Record<string, string | number>}} [options]
 * @returns {string} Never empty, and this function does not throw.
 */
export function resolveText(language, key, options) {
  return resolveCatalogText(language, key, options);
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
 * The one constraint keyword a deck-level verdict does NOT fail on, and why.
 *
 * `FORM-025` requires an asset reference to be named by a `metadata.assets` entry's `source`
 * in the envelope the deck ships in, and it targets THE HOST. The join is decided against the
 * envelope, at load time, by the party that holds the envelope — which this widget is not.
 * **The protocol gives a widget no route to those attribution records at all**: a
 * configuration is the authored value and nothing else, and there is no pushed property, no
 * service call and no event carrying the envelope's metadata to a rendering widget.
 *
 * So a render-time validator with no envelope reports EVERY asset reference as unattributed,
 * because the join has nothing on its right-hand side. Treating that as a deck-level failure
 * would mean a deck with one image renders the error notice on every page that is not the
 * studio — including the standalone deployment the specification guarantees — for a fact the
 * widget was never given the data to decide. **That is a false accusation of the author,
 * produced by the absence of a document rather than by anything wrong with the content.**
 *
 * The half a widget CAN decide is decided, and it is decided at the point of use: `FORM-024`
 * requires an absolute address in a permitted scheme, and the image path refuses one that is
 * not, showing the description in its place. The half a widget cannot decide is left to the
 * party that can.
 *
 * Recorded as a contract gap in the phase's deferred items rather than closed here: whether a
 * widget should receive the attribution records, and through which surface, is a specification
 * question and answering it in passing inside a widget would be the wrong place.
 */
const HOST_DECIDED_KEYWORD = 'asset-ref';

/**
 * Whether a verdict describes a deck this widget will render.
 *
 * VALID, OR INVALID ONLY IN THE ONE WAY THIS WIDGET IS NOT THE JUDGE OF. Every other error —
 * a missing card identifier, a front that is not a string, an image with no description — is
 * fatal, and a PARTIAL DECK IS NEVER RENDERED. A learner studying the three of five cards that
 * happened to parse is studying content nobody published.
 *
 * THE IMAGE-DESCRIPTION RULE STAYS FULLY FATAL, and that is the point of drawing the line
 * here rather than around constraints in general: the schema's presence-conditional makes the
 * description required once the asset is set, so content carrying an undescribed image fails
 * validation and the deck renders the error state. That is what makes the automated
 * image-description rule structurally unfailable for this widget rather than passing by
 * accident, and it is untouched by this exception.
 *
 * @param {{valid?: boolean, errors?: ReadonlyArray<{keyword?: string}>}|undefined} verdict
 * @returns {boolean}
 */
function isDeckUsable(verdict) {
  if (verdict === undefined) return false;
  if (verdict.valid === true) return true;
  const errors = Array.isArray(verdict.errors) ? verdict.errors : [];
  return errors.length > 0 && errors.every((error) => error?.keyword === HOST_DECIDED_KEYWORD);
}

/**
 * The deck's cards, as an array, without trusting the configuration to have one.
 *
 * Called only from paths that have already taken the schema verdict, so the guard is a
 * belt rather than a check — but it is the guard that keeps a render from throwing on a
 * configuration a host reassigned between the verdict and the paint.
 *
 * @param {unknown} config
 * @returns {unknown[]}
 */
function cardsOf(config) {
  const cards = readOwn(config, 'cards');
  return Array.isArray(cards) ? cards : [];
}

/**
 * The element class (MODULE-011).
 *
 * Extends the shared Lit base, which supplies host discovery, the revision check, the
 * capability grant, the connection teardown of LIFECYCLE-014 and the CHANNEL-005 refusal
 * notice.
 *
 * ── THE EXPOSED PART NAMES ARE PUBLISHED AND OPTIONAL ──
 *
 * `notice`, `notice-heading`, `notice-body`, `deck`, `position`, `card`, `face`, `face-label`,
 * `face-content`, `card-image`, `image-unavailable`, `flip`, `nav`, `previous`, `next`.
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
  static capabilities = capabilities;

  static styles = styles;

  /**
   * The deadline this widget puts on every state read and write, in milliseconds
   * (CHANNEL-014). CHANNEL-014's default, owned by the caller because a host that never
   * resolves is also a host that never fires a timeout of its own; the seam a test subclass
   * shortens.
   */
  static stateDeadlineMs = STATE_DEADLINE_MS;

  /**
   * `static properties` rather than decorators, per the header.
   *
   * `attribute: false` on everything the host supplies. LIFECYCLE-023 makes these PROPERTIES
   * a host sets before the widget first renders, and A11Y-002 is explicit that anything the
   * host supplies arrives as a property rather than as an IDREF. Exposing attributes as well
   * would be a second way to say each of these things, and two ways to say one thing are two
   * things to keep in agreement.
   *
   * The preference properties are PUSHED AND NEVER QUERIED. A11Y-012 forbids a widget
   * determining reduced motion by reading its own environment, including by querying a user
   * preference media feature, and A11Y-011 puts the obligation on the host instead. In an
   * embedded deployment the widget's environment is not the learner's environment, so a
   * preference media query inside a widget stylesheet is a conformance violation rather than
   * a shortcut.
   */
  static properties = {
    /** The authored deck, validated against this widget's own form schema. */
    config: { attribute: false },
    /** Content language (A11Y-010). Sets `lang` and `dir` inside this root and nothing outside it. */
    contentLanguage: { attribute: false },
    /** Pushed, never queried (A11Y-011, A11Y-012). */
    reducedMotion: { attribute: false },
    /** Pushed, never queried. `'normal' | 'more'` — the vocabulary the studio established. */
    contrast: { attribute: false },
    /**
     * The two halves of the state key (`06-state.md`). The tuple rather than either half: a
     * widget-only key makes one learner's position in a copied deck appear on every other
     * copy of it, which is the cross-contamination the two-part key exists to prevent.
     */
    contentInstanceId: { attribute: false },
    widgetId: { attribute: false },

    /**
     * THIS WIDGET'S OWN STATE, MARKED SO A PAGE CANNOT ASSIGN IT. A page that could set the
     * card index or the expanded state could desynchronise the accessibility tree from the
     * screen from outside the widget, which is the failure the whole flip module is built
     * around.
     *
     * `cardIndex` and `expanded` are the learner's position and the learner's request.
     * `facing` is what the accessibility tree describes, and it is a THIRD value rather than
     * a function of the second because the two change at different moments — `expanded` at
     * activation, `facing` at the animation midpoint.
     */
    cardIndex: { state: true },
    expanded: { state: true },
    facing: { state: true },
    /** Whether the flip's resolved duration is zero, measured rather than assumed. */
    staticFlip: { state: true },
    /** The card index whose image failed to load, or null. One image is on screen at a time. */
    imageFailedAt: { state: true },
  };

  constructor() {
    super();
    // Own fields only (LIFECYCLE-001). The constructor runs on upgrade, on parse and on
    // clone, at a moment nobody chose and possibly for an element never inserted into a
    // document — so no network, no learner state and no telemetry can correctly happen
    // here, and the host has not been acquired yet in any case.
    this.config = null;
    this.contentLanguage = DEFAULT_LOCALE;
    this.reducedMotion = false;
    this.contrast = 'normal';
    this.contentInstanceId = undefined;
    this.widgetId = undefined;

    this.cardIndex = 0;
    this.expanded = false;
    this.facing = FRONT;
    this.staticFlip = false;
    this.imageFailedAt = null;

    // The memoised verdict and the value it was computed for. Held as own fields rather than
    // as reactive state: they are a cache of a pure function of `config`, and making them
    // reactive would schedule a render from inside one.
    this.validatedConfig = undefined;
    this.validation = undefined;

    // Every service call this element issues is made under this signal, so disconnecting
    // settles all of them without the host's cooperation (LIFECYCLE-014).
    this.calls = new AbortController();

    // The rotation container the transition reconcilers are attached to, and the detach it
    // handed back. Own fields: a render that finds the same node must not re-attach.
    this.reconcilingCard = null;
    this.detachReconcilers = null;

    // The stored record, read once when the host and a usable configuration both exist, and
    // read again after a move cut the read short (F-87). Own field rather than reactive state:
    // it guards a side effect and is never rendered.
    this.restore = createRestore(this, {
      ready: () =>
        this.services !== undefined &&
        this.hasConfig() &&
        !hasNoCards(this.config) &&
        this.isValidConfig(),
      apply: (value) => this.applyStoredState(value),
    });
    this.addController(this.restore);
    // Whether the learner has done anything yet.
    this.attemptUnderway = false;
    // Not reactive. Whether the learner has flipped or moved since this element connected: a
    // restore that answers after that is stale, and landing it would snap the deck out from
    // under them (F-90). The siblings guard on their own state; a deck's index cannot, because
    // card one is both the default and a place the learner can navigate back to.
    this.learnerActed = false;
  }

  /**
   * LIFECYCLE-014, plus the flip module's own teardown obligation.
   *
   * A PENDING SWAP TIMER MUST BE CANCELLED HERE. A timer that outlives its element wakes up
   * and writes to a detached tree: nothing is on screen, nobody is reading it, and the write
   * cannot be observed to have gone wrong.
   *
   * @returns {void}
   */
  connectedCallback() {
    // Reconnected: disconnection aborted the lifetime every call runs under (LIFECYCLE-014), so
    // calls from here on get a new one, or every later state write settles aborted (F-81).
    if (this.calls.signal.aborted) this.calls = new AbortController();
    super.connectedCallback();
  }

  disconnectedCallback() {
    this.calls.abort();
    if (this.reconcilingCard !== null) cancelPendingSwap(this.reconcilingCard);
    this.detachReconcilers?.();
    this.detachReconcilers = null;
    this.reconcilingCard = null;

    // The base closes the connection, which aborts its lifetime signal and settles every
    // call issued under it. Called after, and not elided: `ReactiveElement` disconnects its
    // own controllers here.
    super.disconnectedCallback();
  }

  /**
   * The state key this widget reads and writes under (CHANNEL-018).
   *
   * @returns {{contentInstanceId: string, widgetId: string}}
   */
  get stateScope() {
    return { contentInstanceId: this.contentInstanceId, widgetId: this.widgetId };
  }

  /**
   * Whether the authored deck satisfies this widget's own schema.
   *
   * Memoised on identity rather than recomputed per render, because `render` runs on every
   * pushed preference change and validating a two-hundred-card deck on each of them is work
   * nobody asked for. Identity is the right key: the configuration is inert content a host
   * assigns, and a host that mutates it in place without reassigning has changed a value the
   * widget was told was a value.
   *
   * @returns {boolean}
   */
  isValidConfig() {
    if (this.validatedConfig !== this.config) {
      this.validatedConfig = this.config;
      this.validation = validate(this.config, formSchema);
    }
    return isDeckUsable(this.validation);
  }

  /**
   * Whether a host has assigned a configuration at all.
   *
   * NOT THE SAME QUESTION AS WHETHER IT IS VALID, and collapsing the two is the mistake this
   * method exists to prevent. LIFECYCLE-023 makes the configuration a property a host sets,
   * so there is a window — however short — in which the element has upgraded and the property
   * has not been written yet. Rendering the error notice in that window would accuse a host
   * of publishing broken content for the crime of setting a property on the next line, and
   * the accusation would be visible to a learner.
   *
   * @returns {boolean}
   */
  hasConfig() {
    return this.config !== null && this.config !== undefined;
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  /**
   * The three states this build renders, in precedence order.
   *
   * Called by the base's `render()`, which handles the CHANNEL-005 refusal notice first.
   *
   * The order is deliberate. The unconfigured state is first because it is not a fault. The
   * empty state is checked before the schema verdict, because zero cards is a schema
   * violation with a specific message and the generic error state would throw that
   * specificity away.
   *
   * A PARTIAL DECK IS NEVER RENDERED (UI-SPEC E5 `error`). A learner studying the three of
   * five cards that happened to parse is studying content nobody published, and this is what
   * makes R-4 structural rather than defended: an image with no description makes the deck
   * invalid, so the widget never reaches a card that would need defending.
   *
   * THERE IS NO LOADING STATE AND ITS ABSENCE IS STRUCTURAL (UI-SPEC E5 `loading`). The deck
   * arrives whole in the inert content already in hand when the element upgrades. There is no
   * per-card fetch, so the widget renders complete or renders one of the two notices — there
   * is nothing a skeleton could be standing in for. The viewer's mount-point skeleton covers
   * the module-resolution window and belongs to the viewer.
   *
   * @returns {unknown}
   */
  renderWidget() {
    if (!this.hasConfig()) return this.wrap(nothing);
    if (hasNoCards(this.config)) {
      return this.wrap(this.renderNotice('flashcard.empty.heading', 'flashcard.empty.body'));
    }
    if (!this.isValidConfig()) {
      return this.wrap(this.renderNotice('flashcard.error.heading', 'flashcard.error.body'));
    }
    return this.wrap(this.renderDeck(cardsOf(this.config)));
  }

  /**
   * The deck: the position indicator, the card, the flip control, and the navigation row.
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
   * through the live region. Wrapping the faces in a button role does not fix it;
   * name-from-contents applies to the role, not to the tag.
   *
   * A RESTORED INDEX THAT NO LONGER ADDRESSES A CARD DISCARDS TO A CLEAN START rather than
   * clamping to the last card (E5 `partial`). The clamp is the friendly wrong answer: it
   * shows the learner a position they never reached and reports it as the one they left off
   * at. The codec refuses the record on the way in; this is the same decision applied to a
   * configuration a host reassigned after the restore.
   *
   * @param {unknown[]} cards
   * @returns {unknown}
   */
  renderDeck(cards) {
    const total = cards.length;
    const index = this.cardIndex < total ? this.cardIndex : 0;

    return html`
      <div class="deck" part="deck">
        ${this.renderPosition(index, total)} ${this.renderCard(cards[index])} ${this.renderFlip()}
        ${this.renderNav(index, total)}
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
        ${resolveText(this.contentLanguage, 'flashcard.position', {
          count: total,
          values: { n: index + 1, total },
        })}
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
   * for the same tree. `styles.js`'s reduced-motion rule reads the same attribute in a
   * selector, so there are now two consumers of its presence and neither can see a property.
   *
   * THE ROTATION CLASS FOLLOWS THE LEARNER'S REQUEST AND THE INERT SWAP FOLLOWS THE PAINT.
   * `expanded` changes at activation, so the transition starts immediately; `facing` changes
   * at the animation midpoint, which is when backface-visibility changes which face is
   * painted. They are deliberately two values rather than one.
   *
   * @param {unknown} card
   * @returns {unknown}
   */
  renderCard(card) {
    const showingBack = this.facing === BACK;
    const rotation = this.expanded ? ' card--flipped' : '';
    const motionless = this.staticFlip ? ' card--static' : '';

    return html`
      <div id="card" class="card${rotation}${motionless}" part="card">
        ${this.renderFace(FRONT, card, showingBack)} ${this.renderFace(BACK, card, !showingBack)}
      </div>
    `;
  }

  /**
   * One face: its label, then its content.
   *
   * THE FACE LABEL COMES FIRST AND IT IS VISIBLE TEXT rather than a hidden label. It is the
   * signal that survives everything else — a learner in greyscale, with animation off, with
   * the host's live region unavailable, still knows which face is showing. A hidden label
   * standing in for absent visible text is invisible to sighted learners and is the standard
   * way a string ends up untranslated, because it is the one a translator's extraction tool
   * never sees.
   *
   * THE FRONT RENDERS THE OPTIONAL IMAGE ABOVE THE FRONT TEXT (R-3). An image is most often
   * the thing being asked about, so the front is the prompt position and the back stays the
   * answer alone.
   *
   * @param {string} face
   * @param {unknown} card
   * @param {boolean} hidden Whether this is the face that is NOT showing.
   * @returns {unknown}
   */
  renderFace(face, card, hidden) {
    const language = this.contentLanguage;
    const isFront = face === FRONT;

    return html`
      <div
        class="face ${isFront ? 'face--front' : 'face--back'}"
        part="face"
        ?inert=${hidden}
        aria-hidden=${hidden ? 'true' : nothing}
      >
        <p class="face-label" part="face-label">
          ${resolveText(language, isFront ? 'flashcard.face.front' : 'flashcard.face.back')}
        </p>
        <div class="face-content" part="face-content">
          ${isFront ? this.renderImage(card) : nothing}
          ${this.renderRichText(readOwn(card, isFront ? 'front' : 'back'), isFront ? 'inline' : 'block')}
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
   * carries no intrinsic dimensions to reserve space from, so any box would be a guess, and
   * the card's height changing when the image lands is accepted rather than concealed behind
   * a wrong guess (E4 `loading`).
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
      return this.renderImageStandIn(
        resolveText(this.contentLanguage, 'flashcard.image.unavailable'),
      );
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
      <button
        type="button"
        class="flip"
        part="flip"
        aria-expanded=${this.expanded ? 'true' : 'false'}
        aria-controls="card"
        @click=${() => this.flip()}
      >
        ${resolveText(this.contentLanguage, 'flashcard.flip.label')}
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
   * produces a dimmed next control and nothing else. See this class's `reportProgress` for
   * the finding that makes the absence a requirement rather than an omission.
   *
   * @param {number} index
   * @param {number} total
   * @returns {unknown}
   */
  renderNav(index, total) {
    const language = this.contentLanguage;
    const atFirst = index <= 0;
    const atLast = index >= total - 1;

    return html`
      <div class="nav" part="nav">
        <button
          type="button"
          class="previous"
          part="previous"
          aria-disabled=${atFirst ? 'true' : 'false'}
          @click=${() => this.goToCard(index - 1, total)}
        >
          ${resolveText(language, 'flashcard.previous.label')}
        </button>
        <button
          type="button"
          class="next"
          part="next"
          aria-disabled=${atLast ? 'true' : 'false'}
          @click=${() => this.goToCard(index + 1, total)}
        >
          ${resolveText(language, 'flashcard.next.label')}
        </button>
      </div>
    `;
  }

  /**
   * One rich-text field, at one of the two tiers.
   *
   * BOTH GO THROUGH THE CLOSED-SET EXHAUSTIVE RENDERER, and the TREE is what travels between
   * the parser and it — never a markup string. HTML is disabled at the tokenizer, so no HTML
   * node can exist in the tree to leak; that is a provable property rather than a sanitiser's
   * promise, and it is why no unsafe insertion form appears anywhere here.
   *
   * THE FRONT IS THE INLINE TIER AND THE BACK IS THE BLOCK TIER. A card front is a prompt
   * rather than a document, and the tier is what says so structurally instead of by
   * convention: block syntax in the front FLATTENS rather than failing, so an authored
   * heading there renders as its own text.
   *
   * An empty or whitespace-only field parses to a tree with no content nodes and renders as
   * empty content, never an error. An optional field left blank is the most common input a
   * rich-text renderer ever receives.
   *
   * @param {unknown} value
   * @param {'block'|'inline'} tier
   * @returns {unknown}
   */
  renderRichText(value, tier) {
    const source = typeof value === 'string' ? value : '';
    const tree = tier === 'inline' ? parseInline(source) : parseBlock(source);
    return renderMarkdown(tree, { urlPolicy: isPermittedUrl });
  }

  /**
   * The element's own root region: language, direction, and the pushed preferences.
   *
   * @param {unknown} content
   * @returns {unknown}
   */
  wrap(content) {
    const language = this.contentLanguage;
    return html`
      <div
        class="root"
        lang=${language}
        dir=${directionFor(language, DEFAULT_LOCALE)}
        style=${this.preferenceDeclarations()}
      >
        ${content}
      </div>
    `;
  }

  /**
   * The pushed preferences, as CSS declarations for this widget's own root.
   *
   * **NOT CALLED `preferences`, AND THE NAME IS STILL THE POINT — FOR A DIFFERENT REASON NOW.**
   * The harness's host used to assign `element.preferences = {…}` onto every element it
   * mounted, so a widget whose class declared `preferences()` as a METHOD had that method
   * replaced by a plain object and threw on its first render. That was `D5-5`, measured
   * against the MCQ, which carries the colliding name. **It no longer happens.** The suite's
   * host now delivers `contentLanguage`, `reducedMotion` and `contrast` as the three separate
   * properties LIFECYCLE-023 names, and assigns nothing at all to `preferences`.
   *
   * What remains true is the reason the rename was right independently of that defect: a
   * widget owns its own member names, and a name it does not export to a host cannot be
   * argued about with one. The host writes only names the specification told the widget to
   * expect, and everything else in this class — this method included — is the widget's.
   * Renaming back would trade a name nobody outside this file may write for a name the
   * specification says nothing about, which is a worse position however the host behaves.
   *
   * THE PREFERENCES ARE APPLIED AS CUSTOM-PROPERTY VALUES SET INSIDE THIS WIDGET'S OWN ROOT,
   * which is what makes them indistinguishable from a platform token at the point of use and is
   * why no second code path grows for them. Nothing here reads a media feature.
   *
   * @returns {string}
   */
  preferenceDeclarations() {
    const declarations = [];
    if (this.reducedMotion === true) {
      // No motion in this widget is load-bearing — a learner who sees no transition at all
      // can do everything a learner who sees all of them can do — so zeroing the durations is
      // a complete answer rather than a partial one. The flip duration is its own token and
      // is zeroed alongside the general one rather than derived from it.
      // The flip animation reads it directly.
      declarations.push('--wn-motion-duration:0ms');
      declarations.push('--wn-motion-duration-flip:0ms');
    }
    if (this.contrast === 'more') {
      declarations.push('--wn-fg:#000000');
      declarations.push('--wn-surface:#ffffff');
      declarations.push('--wn-border-width:var(--wn-border-width-strong,2px)');
    }
    return declarations.join(';');
  }

  /**
   * A heading-plus-body notice, built from a tagged template.
   *
   * NEVER from a string handed to a directive that parses markup — the shared lint
   * configuration bans those forms, so this is checked rather than promised. Both strings
   * resolve through the catalog: a display literal in a component is forbidden, and a literal
   * is the single easiest thing to add here by accident, because it is what typing the words
   * does.
   *
   * NO LIVE-REGION ATTRIBUTE AND NO ROLE WITH IMPLICIT LIVE SEMANTICS, and this is the place
   * the temptation is nearest: a notice replacing the whole deck feels like something worth
   * announcing. It is not this widget's to announce (A11Y-005) and it does not need to be —
   * the notice is the first and only thing in the root, so reading order carries it.
   *
   * @param {string} headingKey
   * @param {string} bodyKey
   * @returns {unknown}
   */
  renderNotice(headingKey, bodyKey) {
    const language = this.contentLanguage;
    return html`
      <div class="notice" part="notice">
        <p class="notice-heading" part="notice-heading">${resolveText(language, headingKey)}</p>
        <p class="notice-body" part="notice-body">${resolveText(language, bodyKey)}</p>
      </div>
    `;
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
  flip() {
    const card = this.rotationContainer();
    if (card === null) return;
    this.learnerActed = true;

    this.expanded = !this.expanded;
    const target = this.expanded ? BACK : FRONT;
    scheduleFaceSwap(card, target, (face) => this.applyFace(face));
    this.renderNow();

    beginAttempt(this, this.services, LOG_PREFIX);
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
   * @param {number} index
   * @param {number} total
   * @returns {void}
   */
  goToCard(index, total) {
    if (!Number.isInteger(index) || index < 0 || index >= total) return;
    this.learnerActed = true;

    this.cardIndex = index;
    this.presentFront();
    this.renderNow();

    beginAttempt(this, this.services, LOG_PREFIX);
    this.announceFace(FRONT, index, total);
    this.reportProgress(index, total);
    this.persist();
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
   * THE CALL IS MADE AND NOT DEPENDED ON. Every fact it carries is also on screen — the face
   * label and the position indicator — which is what makes a dropped announcement a
   * degradation rather than a loss.
   *
   * @param {string} face
   * @param {number} index
   * @param {number} total
   * @returns {void}
   */
  announceFace(face, index, total) {
    const services = this.services;
    if (services === undefined) return;

    const key = face === BACK ? 'flashcard.announce.back' : 'flashcard.announce.front';
    const message = resolveText(this.contentLanguage, key, {
      count: total,
      values: { n: index + 1, total },
    });

    // **THE CALL IS MADE AND NOT DEPENDED ON, AND UNTIL THIS GUARD EXISTED THAT SENTENCE WAS
    // FALSE.** `CHANNEL-015` makes every genuine service failure a resolved verdict, so a host
    // that THROWS from `announce` is defective — but `goToCard` calls this method BEFORE
    // `reportProgress` and `persist`, so a synchronous throw here took the progress event and
    // the learner's saved position with it. A learner navigating a deck under a defective host
    // would have stopped being recorded and stopped being remembered, and the only visible
    // symptom would have been an announcement nobody heard. That is a widget depending on
    // announcement delivery, which `01-element-contract.md` forbids outright.
    //
    // Caught rather than propagated for the same reason `restoreState` catches: the
    // alternative is an exception thrown out of a learner's click handler by a widget that did
    // nothing wrong. Every fact this call carries is also on screen — the face label and the
    // position indicator — so a dropped announcement is a degradation and not a loss. The
    // diagnostic goes to the console because the learner cannot act on it and the person who
    // can is not looking at the screen.
    try {
      services.announce(message);
    } catch (error) {
      console.warn(
        '[webnubs-flashcard] The host announce service threw rather than resolving a verdict; ' +
          'the flip completed and the announcement was dropped. ' +
          `This is a host defect (CHANNEL-015): ${error}`,
      );
    }
  }

  // ── Telemetry ──────────────────────────────────────────────────────────────────────────

  /**
   * Hand one event to the host's telemetry service, and do not depend on it being taken:
   * `./state`'s guard turns a host that throws (a CHANNEL-015 defect) into one console line,
   * so the interaction that emitted it completes (F-86).
   *
   * @param {{verb: string, payload: object}} event
   * @returns {void}
   */
  emitEvent(event) {
    recordEventOrWarn(this.services, event, LOG_PREFIX);
  }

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
   * three the verb was made from. The text was written after a blocking checkpoint;
   * it is wired into `reportUnscoredResult` below, which this method now calls when
   * progress reaches one, and into the conformance suite's `assertUnscoredResult`.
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
    this.emitEvent({
      verb: 'progress.changed',
      payload: { progress },
    });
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
   * finding is precisely that a deck "can reach full progress and never signal completion",
   * so the completion is emitted at the moment the deck reaches it and nowhere else. There is
   * no second definition of "finished" for a deck to disagree with itself about.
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
    this.emitEvent({
      verb: 'result.unscored',
      // EMPTY, per `TELEMETRY-036`. A `complete: true` here would be a second spelling of
      // what the `progress.changed` above already said under `TELEMETRY-019`.
      payload: {},
    });
  }

  // ── Learner state ──────────────────────────────────────────────────────────────────────

  /**
   * Apply whatever the learner left behind, read once after the host and the content exist.
   *
   * A RESTORE IS NOT AN ATTEMPT AND ANNOUNCES NOTHING. The learner sees the position and hears
   * nothing, and the attempt-start event waits for them to do something.
   *
   * An unsuccessful read and a successful read that found nothing are the same outcome — no
   * prior state — and both leave this element exactly as its constructor left it.
   *
   * @param {unknown} value
   * @returns {void}
   */
  applyStoredState(value) {
    const result = decodeState(value, cardsOf(this.config).length);
    if (result.discarded === true) {
      this.reportDiscard(result.reason);
      return;
    }
    // What the learner did on this page since connecting is newer than the record (F-90).
    if (this.learnerActed) return;

    this.cardIndex = result.index;
    this.presentFront();
  }

  /**
   * Report a discarded record (STATE-006), with the reason attached.
   *
   * "Something was discarded" is a report nobody can act on. The discard itself is the
   * conformant behaviour rather than a fault; what the report buys is an answer to "the
   * learner says their place vanished", which otherwise has two indistinguishable ones.
   *
   * @param {string} reason
   * @returns {void}
   */
  reportDiscard(reason) {
    // STATE-006 requires a discard to be reported to the host, and the closed declarable
    // service surface has no member for it. So the report is a composed DOM event on the
    // element the host mounted, plus a console diagnostic for a page with no listener. The
    // runtime dispatches both.
    reportStateDiscard(
      this,
      reason,
      `[webnubs-flashcard] Stored learner state was discarded (${reason}). ` +
        'The deck has started at the first card.',
    );
  }

  /**
   * Write the learner's position.
   *
   * THE RECORD, NOT A STRING. The write operation takes a JSON value and the host performs the
   * only encoding on the path; a widget that stringified first would produce a record every
   * participant measured differently and none of them measured what was stored.
   *
   * NOTHING VISIBLE CHANGES WHEN A WRITE FAILS. The learner is on the card they navigated to
   * and only the saving of that fact failed; a widget that moved them back would misreport
   * which of the two happened.
   *
   * @returns {void}
   */
  persist() {
    const services = this.services;
    if (services === undefined) return;

    let record;
    try {
      record = encodeStateValue(this.cardIndex);
    } catch (error) {
      // The codec throws on an index this widget could not have produced, which makes it this
      // widget's own programming error rather than a learner's Tuesday.
      console.error('[webnubs-flashcard] Could not encode learner state.', error);
      return;
    }

    // Bounded by this widget's own deadline and its lifetime (CHANNEL-014, F-18). The call
    // never rejects: a host that throws, rejects or never answers settles as a failure code,
    // `transport`, `timeout` or `aborted`, which `onWriteSettled` reports.
    writeStateBounded(
      services,
      this.stateScope,
      record,
      this.calls.signal,
      this.constructor.stateDeadlineMs,
    ).then((answer) => this.onWriteSettled(answer));
  }

  /**
   * @param {{ok?: boolean, code?: string}} answer
   * @returns {void}
   */
  onWriteSettled(answer) {
    if (answer?.ok === true) return;
    const code = typeof answer?.code === 'string' ? answer.code : 'unknown';
    console.warn(
      `[webnubs-flashcard] Learner state was not saved (${code}). ` +
        'The deck is unaffected; only the saving of the position failed.',
    );
  }

  // ── Focus ──────────────────────────────────────────────────────────────────────────────

  /**
   * FOCUS-001: no arguments, synchronous, and reports whether the call moved focus INTO this
   * widget.
   *
   * FOCUS-002's declining cases each return false without moving anything: an element not
   * connected to the document, one that has not rendered yet, one inside a hidden region, and
   * one with no focusable content — which both notice states are, because a deck that could
   * not be shown has nothing to turn over.
   *
   * IT TARGETS THE FLIP CONTROL. That is the widget's primary action and the only control
   * meaningful on every card, including the first and the last, where a navigation control is
   * dimmed and does nothing.
   *
   * THE ANSWER IS CHECKED RATHER THAN ASSERTED. A caller that believes a false `true` stops
   * searching and leaves the learner's focus wherever it happened to be.
   *
   * **THIS IS THE ONLY PLACE THIS WIDGET MOVES FOCUS, AND IT ONLY RUNS WHEN ASKED.** Focus is
   * never moved on the widget's own initiative — not on flip, not on navigation, not on state
   * restore. A widget that moved focus to the newly revealed face would produce exactly the
   * race the ordering requirement exists to prevent, while being invisible to the host that is
   * meant to sequence it.
   *
   * @returns {boolean}
   */
  focus() {
    if (!this.isConnected) return false;

    const root = this.renderRoot;
    if (root === null || root === undefined) return false;
    if (typeof this.checkVisibility === 'function' && !this.checkVisibility()) return false;

    const target = root.querySelector('.flip');
    if (target === null) return false;

    target.focus();
    return root.activeElement === target;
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
