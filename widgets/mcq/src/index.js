// The reference MCQ widget's module: the three exports a host resolves, the element a learner
// uses, and the string resolver every display string goes through.
//
// No decorators, no TypeScript, no class field that needs a transform. `static properties`
// in plain JS, exactly as `@webnubs/widget-base`'s own base class does it and for the same
// reason: a decorator here would make this repository's `experimentalDecorators` and
// `useDefineForClassFields` settings a de facto prerequisite for copying this file, which
// would make our toolchain a dependency of conformance. A vanilla implementer is the whole
// thesis, and this file is the worked example they read.
//
// No dynamic `import()` anywhere in this package. It emits a code-split chunk referenced by
// a RELATIVE specifier, relative specifiers do not resolve from a blob URL (this was
// measured), and the widget therefore renders in development and goes blank in a
// real deployment. `test/single-chunk.test.js` asserts both halves against the built bytes.
//
// ── THE TWO RULES THAT SHAPE ALMOST EVERY CHOICE BELOW, BOTH INVERSIONS OF THE OBVIOUS ──
//
// 1. THE SUBMIT CONTROL IS NEVER MADE UNAVAILABLE AND NEVER HIDDEN, including before any
//    option is chosen. A control in that state cannot take focus and announces nothing about
//    why it cannot be used, which is the standard way a learner using a screen reader gets
//    stuck on a question. Committing an empty selection is a valid attempt and it scores
//    zero — the same score selecting everything earns on any question with at least as many
//    distractors as keys. The retry control is REMOVED on exhaustion rather than made
//    unavailable, for exactly the same reason.
//
// 2. THE WIDGET NEVER MOVES FOCUS ON ITS OWN INITIATIVE (`F-3`) — not on selection, not on
//    scoring, not on retry. Only host-initiated moves are pending operations under `A11Y-008`,
//    so a widget that grabs focus while it scores produces precisely the race the host exists
//    to sequence, while being invisible to the host that is supposed to sequence it. There is
//    exactly one focus move in this file and it is the destructive-confirmation flow, which is
//    a direct response to a learner pressing a control.
//
// ── WHAT IS ABSENT, STATED SO THE ABSENCES ARE NOT READ AS OVERSIGHTS ──
//
// No preference is read from this widget's environment: not reduced motion, not contrast, not
// the document's language. `A11Y-011` puts that obligation on the host and `A11Y-012` forbids
// the widget doing it, because in an embedded deployment the widget's environment is not the
// learner's environment. All three arrive as pushed properties.
//
// No live region is created here and none may be (`A11Y-005`), including through a role that
// carries implicit live semantics. The verdict reaches a screen-reader user through the
// host's single region, by way of the granted announcement service.
//
// No markup string is formed at any point. The stem and the option labels are parsed to a
// tree and rendered through the closed-set renderer in `@webnubs/markdown-lit`; the forms
// that would break that are enumerated once, in `packages/eslint-config`'s ban list, which
// lints this package and ships to third parties as an installable rule. Naming them again
// here would be a second list to drift.
//
// The recording service is never awaited. `CHANNEL-017` makes it return nothing precisely so
// that there is nothing to await, and `LIFECYCLE-021` forbids a widget depending on a
// response — which is why scoring is synchronous and local, and why the control that starts
// it has no loading state and no spinner.

import { html, nothing } from 'lit';
import { validate } from '@webnubs/content-validate';
import { parseBlock, parseInline } from '@webnubs/markdown';
import { renderMarkdown } from '@webnubs/markdown-lit';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import {
  STATE_DEADLINE_MS,
  beginAttempt,
  createConfigGate,
  createRestore,
  readOwn,
  reportStateDiscard,
  writeStateBounded,
} from '@webnubs/widget-base/state';
import { attemptLimit, recordScoredAttempt } from '@webnubs/widget-base/attempts';
import { attachSingleAnswerKeys } from '@webnubs/widget-base/keys-single';
import { createTextResolver, directionFor } from '@webnubs/widget-base/text';
import formSchema from '../form-schema.json' with { type: 'json' };
import { BandOverlapError, deriveBands, selectBand } from './bands.js';
import {
  MARKER_KEYS,
  feedbackAnnouncement,
  markerKindFor,
  renderFeedbackRegion,
  renderMarker,
} from './feedback.js';
import en from './i18n/en.json' with { type: 'json' };
import { attachMultipleAnswerKeys } from './keys-multiple.js';
import { applyScorePolicy, resolveThreshold, scoreSelection } from './score.js';
import { decodeState, encodeStateValue } from './state.js';
import { styles } from './styles.js';

/**
 * The tag name this module suggests to a host (MODULE-011, MODULE-012).
 *
 * THE `webnubs-` PREFIX IS RESERVED TO THIS PROJECT (MODULE-013) and this widget is
 * published by it. A third party copying this file must change the PREFIX and not merely
 * the noun — `acme-mcq`, not `webnubs-quiz`. MODULE-012 requires a vendor prefix and this
 * one is not available to borrow.
 *
 * MODULE-019 is why nothing may depend on the name a host ends up registering: the resolved
 * tag name is host-determined — `packages/conformance/src/host/register.js` appends a
 * discriminator derived from the pinned URL — and content, style selectors and conformance
 * assertions must never reference it. What is exported here is a SUGGESTION.
 */
export const suggestedTagName = 'webnubs-mcq';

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
 * install-time review rests on, and it is why the declaration is the honesty boundary a
 * grant attenuates against: a widget that never calls connect, or that lies at connect
 * time, is still refused on the strength of what this module says about itself before any
 * of its code has run.
 *
 * All four members are needed, and each serves a stated criterion:
 *
 * - `readState` and `writeState` — the learner-state round trip. A learner who answers,
 *   leaves the page and returns sees their answer and their score, which is the whole of
 *   criterion 2 and is not achievable with either half alone.
 * - `recordEvent` — the neutral 0–1 telemetry stream a real adapter derives a score from
 *   (criterion 3). The widget emits protocol events and knows nothing about SCORM.
 * - `announce` — the score verdict reaching a screen-reader user (criterion 4).
 *   A11Y-005 forbids the widget creating a live region of its own, so the host's is the
 *   only channel and declaring this is how the widget asks for it.
 *
 * Two members of the closed service surface are deliberately absent: preferences are pushed
 * to a widget and `focus()` is mandatory under FOCUS-001, so neither is declinable by a
 * widget or refusable by a host, and listing them would suggest otherwise.
 */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** The locale used when the host has pushed none. */
/** This widget's console prefix, on every diagnostic line it or the runtime writes for it. */
const LOG_PREFIX = '[webnubs-mcq]';

const DEFAULT_LOCALE = 'en';

/**
 * The permitted URL schemes, as a SET rather than a pattern (TEXT-009, TEXT-011).
 *
 * The closed list is `packages/content-validate`'s and is restated here rather than imported
 * because that package publishes no entry point for it, and because `@webnubs/markdown-lit`
 * deliberately does not know what a permitted scheme is — it takes the policy as an argument
 * so that the renderer has no second answer to diverge from. One member, and adding one is a
 * specification minor rather than an edit to this file.
 *
 * @type {ReadonlySet<string>}
 */
const PERMITTED_SCHEMES = Object.freeze(new Set(['https:']));

/**
 * Whether an address may be emitted (TEXT-009, TEXT-010, TEXT-011).
 *
 * MEMBERSHIP OF THE FULLY DECODED SCHEME, NEVER A SEARCH FOR A FORBIDDEN ONE. The platform
 * URL parser does the decoding and the case normalisation the requirement asks for, and it is
 * used rather than a hand-written scheme extractor for exactly that reason. A value it cannot
 * parse is refused: the one thing known about it is that it is not a URL with a permitted
 * scheme.
 *
 * A relative reference is refused here too, and that is a decision rather than an omission.
 * `TEXT-009` resolves one against the content's asset base; a widget rendering standalone has
 * no asset base to resolve against, so emitting the reference unresolved would produce an
 * address relative to whatever page the widget happens to be on.
 *
 * Answers with a strict boolean, because the renderer refuses anything else — a policy that
 * answered with a truthy non-boolean would be a policy nobody could tell was working.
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
 * are already written in full, `mcq.`-namespaced.
 */
const resolveCatalogText = createTextResolver({ catalogs: { en }, defaultLocale: DEFAULT_LOCALE });

/**
 * Resolve one display string: the catalog entry for the host-pushed content language, with
 * `Intl.PluralRules` categories and `{name}` substitution, or the key itself verbatim, never
 * English and never blank (FORM-033, FORM-034). `@webnubs/widget-base/text` carries the
 * reasoning; this export is kept so the module's surface is unchanged.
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
 * Whether a configuration has an options list with nothing in it.
 *
 * Separate from the schema verdict, and checked FIRST, because zero options is a schema
 * violation that has its own stated message. Falling through to the generic error state
 * would replace a sentence naming the exact problem — "this question has no answer options"
 * — with one that names nothing, and whoever has to act on it would lose the only detail
 * that says what to fix.
 *
 * @param {unknown} config
 * @returns {boolean}
 */
function hasNoOptions(config) {
  const options = readOwn(config, 'options');
  return Array.isArray(options) && options.length === 0;
}

/**
 * The element class (MODULE-011).
 *
 * Extends the shared Lit base, which supplies host discovery, the revision check, the
 * capability grant, the connection teardown of LIFECYCLE-014 and the CHANNEL-005 refusal
 * notice.
 *
 * THE OPEN SHADOW ROOT IS INHERITED AND IS NEVER RE-DECLARED HERE. The base states the
 * mode explicitly (MODULE-020) because axe-core cannot traverse a closed root at all, so a
 * closed one does not merely fail the automated accessibility tier — it makes it
 * structurally impossible to run, and a requirement that cannot be evaluated reports
 * `cantTell` rather than a violation. Restating the option here, even at the same value,
 * would put a second place for it to be changed from.
 *
 * ── THE EXPOSED PART NAMES ARE PUBLISHED AND OPTIONAL ──
 *
 * `question`, `options`, `option`, `submit`, `retry`, `feedback`, `verdict`.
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
   * The three preference properties are PUSHED AND NEVER QUERIED. A11Y-012 forbids a widget
   * determining reduced motion by reading its own environment, including by querying a user
   * preference media feature, and A11Y-011 puts the obligation on the host instead. In an
   * embedded deployment the widget's environment is not the learner's environment, so a
   * preference media query inside a widget stylesheet is a conformance violation rather than
   * a shortcut — the studio's `tokens.css` carries one and is correct to, because the studio
   * is the host.
   *
   * The members marked as state are this widget's own and are deliberately not settable from
   * outside: a page that could assign a learner's score would be a page that could assign a
   * learner's score.
   */
  static properties = {
    /** The authored configuration, validated against this widget's own form schema. */
    config: { attribute: false },
    /** Content language (A11Y-010). Sets `lang` and `dir` inside this root and nothing outside it. */
    contentLanguage: { attribute: false },
    /** Pushed, never queried (A11Y-011, A11Y-012). */
    reducedMotion: { attribute: false },
    /** Pushed, never queried. `'normal' | 'more'` — the vocabulary the studio established. */
    contrast: { attribute: false },
    /**
     * The two halves of the state key (`06-state.md`). The tuple rather than either half: a
     * widget-only key makes one learner's answer on a copied page appear on every other copy
     * of it, which is the cross-contamination the two-part key exists to prevent.
     */
    contentInstanceId: { attribute: false },
    widgetId: { attribute: false },
    /**
     * The platform's own mastery score, already normalised to the unit interval by the
     * adapter that read it. Consulted only where content declines to name a threshold (D-04).
     */
    platformThreshold: { attribute: false },

    selection: { state: true },
    attempt: { state: true },
    scored: { state: true },
    attemptScore: { state: true },
    retainedScore: { state: true },
    confirming: { state: true },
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
    this.contentInstanceId = '';
    this.widgetId = '';
    this.platformThreshold = undefined;

    this.selection = [];
    this.attempt = 1;
    this.scored = false;
    this.attemptScore = undefined;
    this.retainedScore = undefined;
    this.confirming = false;

    // Not reactive, and each for a reason.
    //
    // `attemptUnderway` decides whether the start event has already been emitted for the
    // attempt in progress. Nothing renders from it, and a settable one would let a page
    // suppress a widget's telemetry from outside.
    this.attemptUnderway = false;
    // The widget's own cancellation hook (CHANNEL-013), aborted on disconnection.
    this.calls = new AbortController();
    // The keyboard module currently attached, and what it was attached to.
    this.detachKeys = null;
    this.keyboardGroup = null;
    this.keyboardMode = null;
    // One focus move, deferred to after the render that creates its target. See `updated`.
    this.pendingFocus = null;
    // Memoised so a validator does not run once per render and a band diagnostic is not
    // logged once per render. The gate owns the validator's memo; this widget passes it the
    // validator it bundles.
    this.configGate = createConfigGate(validate);
    this.bandSource = undefined;
    this.bands = [];
    // Write bookkeeping, so a settlement can be attributed to the attempt it belongs to.
    this.writeToken = 0;
    // The stored record, read once when both the host and a usable configuration exist, and
    // read again after a move cut the read short (F-87). Neither implies the other: a record's
    // selection is interpretable only against the options that exist now, so decoding before
    // the content arrives would discard every record for naming options not seen yet.
    this.restore = createRestore(this, {
      ready: () =>
        this.services !== undefined && !hasNoOptions(this.config) && this.isValidConfig(),
      apply: (value) => this.applyStoredState(value),
    });
    this.addController(this.restore);
  }

  connectedCallback() {
    // Reconnected: disconnection aborted the lifetime every call runs under (LIFECYCLE-014), so
    // calls from here on get a new one, or every later state write settles aborted (F-81).
    if (this.calls.signal.aborted) this.calls = new AbortController();
    super.connectedCallback();
    // AN ATTEMPT IS DELIBERATELY NOT STARTED HERE, and the absence is the requirement
    // rather than an omission. TELEMETRY-007 puts the start event on the first learner
    // INTERACTION of an attempt, and the specification calls emitting it on connection "the
    // most likely implementation mistake in this whole document". Two things make it wrong:
    // a restore from saved state connects without the learner having done anything, and an
    // element moved between two parents reconnects. Both would mint an attempt nobody made,
    // and the inflation is invisible because nothing failed.
  }

  disconnectedCallback() {
    // LIFECYCLE-014. Aborting settles every call issued under this signal without the host's
    // cooperation, and detaching removes the listeners this widget added to its own root.
    this.calls.abort();
    this.detachKeys?.();
    this.detachKeys = null;
    this.keyboardGroup = null;
    this.keyboardMode = null;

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

  // ── Configuration readers ──────────────────────────────────────────────────────────────

  /**
   * The schema verdict, computed once per configuration rather than once per render.
   *
   * FORM-026 and SCHEMA-03: the same validator and the same verdict at author time and at
   * render time, because the studio and this widget import the same module. The check is not
   * redundant with the install gate — content reaches a renderer by routes that never passed
   * one: imported, migrated, or written by hand.
   *
   * @returns {boolean}
   */
  isValidConfig() {
    return this.configGate(this.config, formSchema);
  }

  /**
   * The option list, reduced to entries this widget can act on.
   *
   * @returns {ReadonlyArray<{id: string, label: unknown, correct: boolean}>}
   */
  optionList() {
    const authored = readOwn(this.config, 'options');
    if (!Array.isArray(authored)) return [];
    const options = [];
    for (const option of authored) {
      if (option === null || typeof option !== 'object') continue;
      if (typeof option.id !== 'string' || option.id.length === 0) continue;
      options.push({ id: option.id, label: option.label, correct: option.correct === true });
    }
    return options;
  }

  /**
   * Which of the two interaction models this question is in.
   *
   * D-11: THE FLAG DECIDES, AND THE ANSWER KEY NEVER DOES. Deriving the mode from the key
   * would flip the interaction model, the keyboard pattern and the partial-credit arithmetic
   * invisibly, at the moment an author adds a second correct answer, and flip them all back
   * when the author removes it. The schema validates the key AGAINST this flag rather than
   * the other way round.
   *
   * @returns {boolean}
   */
  isMultipleAnswer() {
    return readOwn(this.config, 'multipleAnswer') === true;
  }

  /** @returns {string} */
  scorePolicy() {
    const policy = readOwn(this.config, 'scorePolicy');
    return typeof policy === 'string' ? policy : 'highest';
  }

  /** @returns {number|undefined} */
  maxAttempts() {
    // Absence is the only spelling of unlimited. There is no sentinel, which is why the
    // attempt counter is omitted entirely rather than rendered against an infinity.
    return attemptLimit(this.config);
  }

  /**
   * The feedback bands, derived once per authored band list.
   *
   * `deriveBands` throws on the one case the schema's shape cannot make unrepresentable —
   * two bands sharing a non-zero lower bound. UI-SPEC E5 `error` fixes the response: the
   * score line and the verdict still render, the author's copy does not, and a diagnostic is
   * logged. Nothing a learner needs disappears, which is why this is the residual worth
   * having rather than a bespoke coverage validator.
   *
   * The memo is what keeps the diagnostic to one line per authored band list instead of one
   * per render.
   *
   * @returns {ReadonlyArray<object>}
   */
  derivedBands() {
    const authored = readOwn(this.config, 'feedbackBands');
    if (this.bandSource === authored) return this.bands;
    this.bandSource = authored;
    try {
      this.bands = deriveBands(authored);
    } catch (error) {
      if (!(error instanceof BandOverlapError)) throw error;
      this.bands = [];
      // Aimed at whoever authored the question, and it names the bound and both rows in the
      // order they were written, because that is the order the author is looking at.
      console.warn(
        `[webnubs-mcq] Two feedback bands share the lower bound ${error.from}. ` +
          'The score and the verdict are shown; the range feedback is not. ' +
          'Give one of the two bands a different lower bound.',
      );
    }
    return this.bands;
  }

  // ── The attempt lifecycle ──────────────────────────────────────────────────────────────

  // THE START EVENT, once per attempt, on the first thing the learner does, is
  // `beginAttempt(this, this.services, LOG_PREFIX)` from `@webnubs/widget-base/state`. TELEMETRY-006 wants
  // exactly one per attempt and TELEMETRY-007 forbids emitting it because an element
  // connected. Both callers are learner actions: choosing an option, and committing an
  // answer. Committing an empty selection is one of them, because it is a real attempt that
  // scores zero. The two refusal shapes carry no services at all, and the helper records
  // nothing then. This widget keeps the flag's other two writers: `retry` resets it and a
  // restore derives it from the record.

  /**
   * Choose or unchoose one option.
   *
   * Reached from the pointer and from the keyboard module's activation callback, and those
   * are the same path deliberately. The keyboard modules CONSUME the activation key and hand
   * activation back through that callback, so it is the authoritative keyboard signal — a
   * widget waiting for a native change event would be waiting for a default that has already
   * been prevented.
   *
   * MOVEMENT DOES NOT CARRY SELECTION, which is why this is not called from the movement
   * keys. A learner arrowing to the fifth option would otherwise have answered the question
   * five times: five telemetry events and five state writes on the way to the option they
   * wanted.
   *
   * @param {number} index
   * @returns {void}
   */
  activateOption(index) {
    // After scoring the options are shown and are not answerable; during the destructive
    // confirmation the learner has been asked a question and has not answered it yet.
    if (this.scored || this.confirming) return;

    const options = this.optionList();
    const option = options[index];
    if (option === undefined) return;

    beginAttempt(this, this.services, LOG_PREFIX);

    if (this.isMultipleAnswer()) {
      this.selection = this.selection.includes(option.id)
        ? this.selection.filter((id) => id !== option.id)
        : [...this.selection, option.id];
    } else {
      // A single-answer choice replaces rather than toggles: choosing the chosen option
      // again leaves it chosen, which is what a single-answer control does everywhere.
      this.selection = [option.id];
    }

    this.persist();
  }

  /**
   * Commit the attempt: score it, say so, and record it.
   *
   * SYNCHRONOUS AND LOCAL, IN ONE TURN. The verdict never waits on the recording service —
   * that service returns nothing precisely so there is nothing to wait for, which is why
   * there is no loading state on the control that starts this and no spinner anywhere.
   *
   * A SECOND COMMIT OF AN ALREADY-SCORED ATTEMPT IS INERT. It re-renders the same verdict,
   * emits no second scored event and does not increment the attempt counter. The guard is
   * not theoretical: a double press, or a press and a key in the same frame, both reach here
   * twice before a render, and TELEMETRY-025 forbids a host de-duplicating what arrives — so
   * a second event would be recorded as a second real result rather than tidied away.
   *
   * @returns {void}
   */
  submitAttempt() {
    if (this.scored || !this.isValidConfig()) return;

    beginAttempt(this, this.services, LOG_PREFIX);

    const options = this.optionList();
    const score = scoreSelection(this.selection, options);
    this.attemptScore = score;
    this.retainedScore = applyScorePolicy(this.scorePolicy(), this.retainedScore, score);
    this.scored = true;

    // Per-item detail first, then the result, then one announcement, all through
    // `recordScoredAttempt` from `@webnubs/widget-base/attempts`. Identifiers rather than
    // labels, and no field for anything about the learner: TELEMETRY-022 keeps identity on the
    // host side and the event schema refuses a name-shaped property outright.
    //
    // THE JUDGEMENT IS ABOUT EACH OPTION RATHER THAN ABOUT THE QUESTION: leaving a distractor
    // unchosen is a correct decision, and a report that called it incorrect would mark most of
    // every question wrong.
    //
    // THE NEUTRAL PAIR, AND THE TWO HALVES ARE INDEPENDENT (TELEMETRY-014). `complete` says the
    // learner finished an attempt; it is not a restatement of the score and it is not
    // conditional on it. Committing an answer is what finishing an attempt means, so a learner
    // who scores zero has completed one just as much as a learner who scores one. Tying it to
    // the score, or to attempts remaining, would collapse two dimensions into one and
    // TELEMETRY-015 forbids exactly that.
    //
    // AND THE SCORE IS THE RESULT OF RECORD, NOT THIS ATTEMPT'S OWN OUTCOME. It is
    // `retainedScore`, assigned above under the configured policy (D-09), so a host's record
    // follows that policy without the host, the adapter or the target knowing a policy exists.
    // Under `highest`, the form schema's declared default, a retry cannot lower what the
    // platform holds. Under `latest` the retained value IS the attempt's value. ONE SCORE FIELD
    // AND NOT TWO: TELEMETRY-017 keeps target-specific decisions out of the neutral surface, so
    // an attempt's own outcome is deliberately not carried alongside.
    //
    // THE ANNOUNCEMENT TAKES THE OTHER NUMBER, AND THAT IS NOT A SLIP. The score reports the
    // learner's standing result to the platform; the announcement speaks the verdict for the
    // answer they just gave. Under `highest` a worse retry is announced as the worse attempt it
    // was while the record keeps the better score, which is what both audiences need. ONE
    // ANNOUNCEMENT, ONE CALL (A11Y-007).
    recordScoredAttempt(
      this.services,
      options.map((option) => {
        const chosen = this.selection.includes(option.id);
        return {
          itemId: option.id,
          itemKind: 'choice',
          response: chosen,
          judgement: chosen === option.correct ? 'correct' : 'incorrect',
        };
      }),
      { score: this.retainedScore, complete: true, summary: this.announcementText(score) },
      LOG_PREFIX,
    );

    this.persist();
  }

  /**
   * The learner asked to try again.
   *
   * Under the retain-the-best default a retry cannot lower anything, so there is nothing to
   * confirm and asking would be a dialog with one answer. Under the other policy the current
   * attempt is authoritative, so a retry can replace a score the learner already has — which
   * is the one destructive action in this widget and the one place it asks first.
   *
   * @returns {void}
   */
  requestRetry() {
    if (!this.scored) return;
    if (this.scorePolicy() === 'latest' && typeof this.retainedScore === 'number') {
      this.confirming = true;
      // THE ONE FOCUS MOVE IN THIS FILE, and it is a direct response to the learner pressing
      // a control rather than something the widget decided to do. F-3 forbids the initiative,
      // not the response.
      this.pendingFocus = '.confirm-proceed';
      return;
    }
    this.retry();
  }

  /**
   * Start a new attempt.
   *
   * The selection clears, the feedback region unmounts, the options answer again, and the
   * counter moves on. The start event is NOT emitted here: a new attempt begins when the
   * learner does something in it, and pressing retry is the end of the previous one.
   *
   * @returns {void}
   */
  retry() {
    this.confirming = false;
    this.selection = [];
    this.scored = false;
    this.attemptScore = undefined;
    this.attempt += 1;
    this.attemptUnderway = false;
    this.persist();
  }

  /**
   * The learner declined to replace their score.
   *
   * Focus returns to the control they pressed, because that is where they were. Leaving it on
   * a control that no longer exists drops it to the document, which is the standard way a
   * cancelled confirmation loses a keyboard learner's place.
   *
   * @returns {void}
   */
  cancelRetry() {
    if (!this.confirming) return;
    this.confirming = false;
    this.pendingFocus = '.retry';
  }

  /**
   * @param {KeyboardEvent} event
   * @returns {void}
   */
  onConfirmKeyDown(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    this.cancelRetry();
  }

  // ── Learner state ──────────────────────────────────────────────────────────────────────

  /**
   * Apply a found record: whatever the learner left behind. `this.restore` reads it once,
   * after the host and the content are both available, bounded by this widget's own deadline
   * and its lifetime (CHANNEL-013, CHANNEL-014), and hands over only a found value.
   *
   * A RESTORE IS NOT AN ATTEMPT AND NEVER EMITS THE START EVENT. Whether the restored attempt
   * had already started is DERIVED from the record rather than stored in it: this widget
   * writes only after a selection or a commit, so a record carrying either is a record of an
   * attempt already under way, and a record carrying neither was written by a retry that the
   * learner has not yet acted on. That keeps the record shape fixed and keeps the count
   * honest in both directions.
   *
   * LIFECYCLE-019 needs no branch of its own: an unsuccessful read and a successful read that
   * found nothing are both "no prior state", never reach here, and leave this element exactly
   * as its constructor left it.
   *
   * @param {unknown} value
   * @returns {void}
   */
  applyStoredState(value) {
    const result = decodeState(value, this.optionList());
    if (result.discarded === true) {
      this.reportDiscard(result.reason);
      return;
    }

    const model = result.model;
    this.selection = [...model.selectedIds];
    this.attempt = model.attempt;
    this.retainedScore = model.retainedScore;
    this.scored = model.scored === true;
    this.attemptUnderway = model.selectedIds.length > 0 || model.scored === true;
    if (this.scored) this.attemptScore = scoreSelection(this.selection, this.optionList());
  }

  /**
   * Report a discarded record (STATE-006).
   *
   * The reason travels with it, because the caller of a discard report maps a reason to
   * operator-facing copy and "something was discarded" is a report nobody can act on. The
   * discard itself is the conformant behaviour rather than a fault: what the report buys is
   * an answer to "the learner says their work vanished", which otherwise has two
   * indistinguishable ones.
   *
   * @param {string} reason
   * @returns {void}
   */
  reportDiscard(reason) {
    // STATE-006 requires a discard to be reported to the host, and the closed declarable
    // service surface has no member for it. So the report is a composed DOM event on the
    // element the host itself mounted, plus a console diagnostic so it survives on a page with
    // no listener: the event is what an integrating host records under STATE-007, the line is
    // what an operator finds when nobody wired one up. The runtime dispatches both.
    reportStateDiscard(
      this,
      reason,
      `${LOG_PREFIX} Stored learner state was discarded (${reason}). ` +
        'The question has started from a clean state.',
    );
  }

  /**
   * Write the learner's work.
   *
   * EVERY WRITE CARRIES THE ATTEMPT IT BELONGS TO, and its settlement is attributed to that
   * attempt rather than to whichever attempt is current when the promise resolves. A write
   * issued for attempt 1 that fails after the learner has already started attempt 2 is a
   * fact about attempt 1: reporting it against attempt 2, or letting it touch what is on
   * screen, would roll back answers the learner can see.
   *
   * NOTHING VISIBLE CHANGES WHEN A WRITE FAILS, and that is the requirement rather than an
   * omission. The answer was scored correctly and only the saving of it failed; a widget that
   * withdrew the score would misreport which of those two happened. The learner-facing notice
   * for a full state budget is the viewer's surface, rendered by the party that measured the
   * overflow.
   *
   * @returns {void}
   */
  persist() {
    const services = this.services;
    if (services === undefined) return;

    // THE RECORD, NOT A STRING. `writeState` takes a `JsonValue` and the host performs the
    // only encoding on the path (STATE-008). This local was called `serialised` while
    // holding a string the host then stringified again, and the name is the reason the
    // double encode survived review — it read as though the encoding had already happened,
    // so the second one looked like the first.
    let record;
    try {
      record = encodeStateValue(
        {
          selectedIds: this.selection,
          attempt: this.attempt,
          scored: this.scored,
          retainedScore: this.retainedScore,
        },
        this.scorePolicy(),
      );
    } catch (error) {
      // `encodeStateValue` throws on a model this widget could not have produced, which
      // makes it this widget's own programming error rather than a learner's Tuesday.
      console.error('[webnubs-mcq] Could not encode learner state.', error);
      return;
    }

    const attemptAtWrite = this.attempt;
    this.writeToken += 1;

    // Bounded by this widget's own deadline and its lifetime (CHANNEL-014, F-18). The call
    // never rejects: a host that throws, rejects or never answers settles as a failure code,
    // `transport` or `timeout`, reported against the attempt the write was issued for.
    writeStateBounded(
      services,
      this.stateScope,
      record,
      this.calls.signal,
      this.constructor.stateDeadlineMs,
    ).then((answer) => this.onWriteSettled(attemptAtWrite, answer));
  }

  /**
   * @param {number} attemptAtWrite The attempt the write was issued for.
   * @param {{ok?: boolean, code?: string}} answer
   * @returns {void}
   */
  onWriteSettled(attemptAtWrite, answer) {
    if (answer?.ok === true) return;
    const code = typeof answer?.code === 'string' ? answer.code : 'unknown';
    console.warn(
      `[webnubs-mcq] Attempt ${attemptAtWrite}: learner state was not saved (${code}). ` +
        'The score is unaffected; only the saving of it failed.',
    );
  }

  // ── Focus ──────────────────────────────────────────────────────────────────────────────

  /**
   * FOCUS-001: takes no arguments, returns synchronously, and reports whether the call moved
   * focus into this widget.
   *
   * FOCUS-002's four refusal cases each return `false` without moving anything: an element
   * not connected to the document, one that has not rendered yet, one inside a hidden region,
   * and one with no focusable content — which the two notice states are, because a question
   * that could not be shown has nothing to answer.
   *
   * F-2 fixes the target. Before scoring it is the option carrying the tab stop in
   * single-answer mode and the first option in multiple-answer mode; after scoring it is the
   * feedback region, because that is what the learner asked to see.
   *
   * FOCUS-005: the answer is CHECKED rather than asserted. A caller that believes a false
   * `true` stops searching and leaves the learner's focus wherever it happened to be.
   *
   * @returns {boolean}
   */
  focus() {
    if (!this.isConnected) return false;

    const root = this.renderRoot;
    if (root === null || root === undefined) return false;
    if (typeof this.checkVisibility === 'function' && !this.checkVisibility()) return false;

    const target = this.focusTarget();
    if (target === null) return false;

    target.focus();
    return root.activeElement === target;
  }

  /**
   * @returns {HTMLElement|null}
   */
  focusTarget() {
    const root = this.renderRoot;
    if (root === null || root === undefined) return null;

    if (this.scored) {
      const region = root.querySelector('.feedback');
      if (region !== null) return region;
    }

    const options = [...root.querySelectorAll('.option')];
    if (options.length > 0) {
      if (this.isMultipleAnswer()) return options[0];
      return options.find((option) => option.tabIndex === 0) ?? options[0];
    }

    return root.querySelector('.control');
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  /**
   * The two states that replace the question, and the question itself.
   *
   * Called by the base's `render()`, which handles the CHANNEL-005 refusal notice first. The
   * order below is precedence and it is deliberate: the empty state is checked before the
   * schema verdict, because zero options is a schema violation with a specific message and
   * the generic error state would throw that specificity away.
   *
   * A PARTIAL QUESTION IS NEVER RENDERED. A learner answering the three options that happened
   * to parse would be scored against a question nobody wrote, and the score would be recorded
   * as theirs.
   *
   * There is no loading state, and its absence is structural: the options arrive in the inert
   * content already in hand when the element upgrades. There is no per-option fetch, so the
   * widget renders complete or renders one of the two notices.
   *
   * @returns {unknown}
   */
  renderWidget() {
    if (hasNoOptions(this.config)) {
      return this.wrap(this.renderNotice('mcq.empty.heading', 'mcq.empty.body'));
    }
    if (!this.isValidConfig()) {
      return this.wrap(this.renderNotice('mcq.error.heading', 'mcq.error.body'));
    }
    return this.wrap(this.renderQuestion());
  }

  /**
   * The element's own root region: language, direction, and the two pushed preferences.
   *
   * THE PREFERENCES ARE APPLIED AS CUSTOM-PROPERTY VALUES SET INSIDE THIS WIDGET'S OWN ROOT,
   * which is what makes them indistinguishable from a platform token at the point of use and
   * is why no second code path grows for them. Nothing here reads a media feature.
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
        style=${this.preferences()}
      >
        ${content}
      </div>
    `;
  }

  /**
   * @returns {string}
   */
  preferences() {
    const declarations = [];
    if (this.reducedMotion === true) {
      // No motion in this widget is load-bearing — a learner who sees no transition at all
      // can do everything a learner who sees all of them can do — so zeroing the duration is
      // a complete answer rather than a partial one.
      declarations.push('--wn-motion-duration:0ms');
    }
    if (this.contrast === 'more') {
      declarations.push('--wn-fg:#000000');
      declarations.push('--wn-surface:#ffffff');
      declarations.push('--wn-border-width:var(--wn-border-width-strong,2px)');
    }
    return declarations.join(';');
  }

  /**
   * @returns {unknown}
   */
  renderQuestion() {
    const multiple = this.isMultipleAnswer();
    const options = this.optionList();

    return html`
      <div class="question" part="question" id="stem">
        ${this.renderRichText(readOwn(this.config, 'stem'), 'block')}
      </div>

      <div
        class="options"
        part="options"
        role=${multiple ? 'group' : 'radiogroup'}
        aria-labelledby="stem"
        aria-describedby=${this.scored ? 'feedback' : nothing}
      >
        ${options.map((option, index) => this.renderOption(option, index, multiple))}
      </div>

      ${this.renderAttemptMeta()} ${this.renderControls()}
      ${this.scored ? this.renderFeedback() : nothing}
    `;
  }

  /**
   * One option row.
   *
   * THE WHOLE ROW IS THE CONTROL. It carries the role, the checked state, the tab stop the
   * keyboard module writes, and the hit area — rather than being a box around a small native
   * input with dead space between them. That is what makes the minimum interactive target
   * mean something on a row whose label is the word "True".
   *
   * AFTER SCORING THE OPTIONS STAY VISIBLE AND STOP ANSWERING. They are not replaced and not
   * hidden: partial credit is meaningless if the learner cannot see which options produced
   * it, and the attempt that scores at the floor is the one that most needs the breakdown.
   * The unavailable state is announced through `aria-disabled` rather than by removing the
   * row from the tab order, so a learner reading the result with a keyboard can still reach
   * every row and read its marker — the same reasoning that keeps the commit control
   * available throughout.
   *
   * @param {{id: string, label: unknown, correct: boolean}} option
   * @param {number} index
   * @param {boolean} multiple
   * @returns {unknown}
   */
  renderOption(option, index, multiple) {
    const language = this.contentLanguage;
    const chosen = this.selection.includes(option.id);
    const marker = this.scored ? markerKindFor(option.correct, chosen) : null;

    const classes = ['option'];
    if (marker === 'correct' || marker === 'missed') classes.push('option--correct');
    if (marker === 'incorrect') classes.push('option--incorrect');

    /* eslint-disable lit-a11y/click-events-have-key-events --
       The keyboard for this row is owned by the module attached to the GROUP, and the rule
       cannot see that from here. Putting a handler on the row instead would be the single
       shared implementation K-6 forbids: the two modes are incompatible key surfaces — one
       group carrying one tab stop with directional movement between options, and a set of
       independently tabbable controls that must not intercept those keys at all — and a
       per-row handler is precisely where a shared branch grows. The row is reachable and
       operable either way: the module writes its tab stop, consumes the activation key, and
       hands activation back through the callback this element passes it, and the browser
       tier asserts the traversal against real focus in a real engine. */
    return html`
      <div
        class=${classes.join(' ')}
        part="option"
        role=${multiple ? 'checkbox' : 'radio'}
        aria-checked=${chosen ? 'true' : 'false'}
        aria-disabled=${this.scored ? 'true' : 'false'}
        @click=${() => this.activateOption(index)}
      >
        <span
          class="mark ${multiple ? 'mark--multiple' : 'mark--single'}"
          aria-hidden="true"
        ></span>
        <span class="option-label">${this.renderRichText(option.label, 'inline')}</span>
        ${
          marker === null
            ? nothing
            : renderMarker(marker, resolveText(language, MARKER_KEYS[marker]))
        }
      </div>
    `;
    /* eslint-enable lit-a11y/click-events-have-key-events */
  }

  /**
   * The attempt counter and the final-attempt line.
   *
   * BOTH ARE OMITTED ENTIRELY WHEN ATTEMPTS ARE UNLIMITED. There is no counter reading
   * "Attempt 2 of ∞" and no sentinel maximum to render one from.
   *
   * The final-attempt line renders BEFORE the last commit rather than after it, because after
   * it the information is useless — the learner has already spent the attempt they were being
   * warned about.
   *
   * @returns {unknown}
   */
  renderAttemptMeta() {
    const max = this.maxAttempts();
    if (max === null) return nothing;

    const language = this.contentLanguage;
    const counter = resolveText(language, 'mcq.attempt.counter', {
      values: { n: this.attempt, max },
    });
    const isFinal = !this.scored && this.attempt >= max;

    return html`
      <p class="meta">
        ${counter}${isFinal ? html` ${resolveText(language, 'mcq.attempt.final')}` : nothing}
      </p>
    `;
  }

  /**
   * The commit control, the retry control, or the destructive confirmation.
   *
   * EXACTLY ONE ACCENT-FILLED CONTROL EXISTS AT A TIME — the commit control before scoring
   * and the retry control after it, never both. It is the widget's single visual anchor, and
   * a second filled control would take that away one control at a time.
   *
   * ON EXHAUSTION THE RETRY CONTROL IS REMOVED RATHER THAN LEFT PRESENT AND UNUSABLE. A
   * control that cannot be used and cannot take focus announces nothing about why, which is
   * the same failure the commit control is never allowed to have.
   *
   * @returns {unknown}
   */
  renderControls() {
    if (this.confirming) return this.renderConfirmation();

    const language = this.contentLanguage;

    if (!this.scored) {
      return html`
        <div class="controls">
          <button
            type="button"
            class="control control--primary submit"
            part="submit"
            @click=${() => this.submitAttempt()}
          >
            ${resolveText(language, 'mcq.check.label')}
          </button>
        </div>
      `;
    }

    const max = this.maxAttempts();
    if (max !== null && this.attempt >= max) return nothing;

    return html`
      <div class="controls">
        <button
          type="button"
          class="control control--primary retry"
          part="retry"
          @click=${() => this.requestRetry()}
        >
          ${resolveText(language, 'mcq.retry.label')}
        </button>
      </div>
    `;
  }

  /**
   * The destructive confirmation, shown only where a retry can take something away.
   *
   * @returns {unknown}
   */
  renderConfirmation() {
    const language = this.contentLanguage;
    const score = this.formatScore(this.retainedScore);

    return html`
      <div class="confirm" @keydown=${(event) => this.onConfirmKeyDown(event)}>
        <p class="confirm-prompt">
          ${resolveText(language, 'mcq.confirm.prompt', { values: { score } })}
        </p>
        <div class="controls">
          <button
            type="button"
            class="control control--destructive confirm-proceed"
            @click=${() => this.retry()}
          >
            ${resolveText(language, 'mcq.confirm.proceed')}
          </button>
          <button type="button" class="control confirm-cancel" @click=${() => this.cancelRetry()}>
            ${resolveText(language, 'mcq.confirm.cancel')}
          </button>
        </div>
      </div>
    `;
  }

  /**
   * The feedback region: score line, then verdict, then the author's range feedback.
   *
   * THE COUNTS ARE THE CALLER'S TO COMPUTE. `scoreSelection` returns a number and nothing
   * else, deliberately — the sentence a learner reads is about how many keys they found, and
   * a fraction of the total is a different fact from a partial-credit score once a distractor
   * penalty is in play.
   *
   * The verdict is omitted where no threshold is in force. Content is authoritative where it
   * speaks and the platform's value fills in where it does not; where neither speaks there is
   * no pass mark, and rendering a failure against one nobody set would be the widget
   * inventing the answer.
   *
   * @returns {unknown}
   */
  renderFeedback() {
    const language = this.contentLanguage;
    const options = this.optionList();
    const keys = options.filter((option) => option.correct);
    const found = keys.filter((option) => this.selection.includes(option.id)).length;

    const scoreLine = resolveText(language, 'mcq.score.line', {
      // The category is chosen on the total, which is the noun the sentence is about.
      count: keys.length,
      values: { correct: found, total: keys.length },
    });

    const threshold = resolveThreshold(
      readOwn(this.config, 'passThreshold'),
      this.platformThreshold,
    );
    const verdict =
      threshold === undefined
        ? null
        : resolveText(
            language,
            this.attemptScore >= threshold ? 'mcq.verdict.pass' : 'mcq.verdict.fail',
          );

    const band = selectBand(this.derivedBands(), this.attemptScore);
    const bandCopy =
      band !== null && typeof band.feedback === 'string'
        ? this.renderRichText(band.feedback, 'block')
        : nothing;

    return renderFeedbackRegion({ regionId: 'feedback', scoreLine, verdict, band: bandCopy });
  }

  /**
   * The one string the host's live region receives for this attempt.
   *
   * @param {number} score
   * @returns {string}
   */
  announcementText(score) {
    const language = this.contentLanguage;
    const options = this.optionList();
    const keys = options.filter((option) => option.correct);
    const found = keys.filter((option) => this.selection.includes(option.id)).length;

    const scoreLine = resolveText(language, 'mcq.score.line', {
      count: keys.length,
      values: { correct: found, total: keys.length },
    });
    const threshold = resolveThreshold(
      readOwn(this.config, 'passThreshold'),
      this.platformThreshold,
    );
    const verdict =
      threshold === undefined
        ? null
        : resolveText(language, score >= threshold ? 'mcq.verdict.pass' : 'mcq.verdict.fail');

    return feedbackAnnouncement(scoreLine, verdict);
  }

  /**
   * A retained score, for the destructive confirmation's prompt.
   *
   * Formatted through `Intl` in the content's language rather than composed as a string,
   * because a percent sign is not a suffix in every locale and a decimal point is not a full
   * stop in most of them.
   *
   * @param {unknown} score
   * @returns {string}
   */
  formatScore(score) {
    if (typeof score !== 'number' || !Number.isFinite(score)) return '';
    try {
      return new Intl.NumberFormat(this.contentLanguage, {
        style: 'percent',
        maximumFractionDigits: 0,
      }).format(score);
    } catch {
      return new Intl.NumberFormat(DEFAULT_LOCALE, {
        style: 'percent',
        maximumFractionDigits: 0,
      }).format(score);
    }
  }

  /**
   * One rich-text field, at one of the two tiers.
   *
   * BOTH GO THROUGH THE CLOSED-SET RENDERER, and the tree is what travels between them —
   * never a markup string. An empty or whitespace-only field parses to a tree with no content
   * nodes and renders as empty content, which is TEXT-008: an optional field left blank is
   * the most common input a rich-text renderer ever receives, and treating it as a parse
   * failure turns an ordinary authoring decision into a broken page.
   *
   * The stem is the block tier and an option label is the inline tier (TEXT-005, TEXT-006).
   * A label is a phrase rather than a document, and the tier is what says so structurally
   * instead of by convention.
   *
   * The option key is `urlPolicy`. The studio's analog names the same argument
   * `isAllowedUrl`, and the renderer throws on the wrong key rather than accepting it and
   * silently refusing every address in the document.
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
   * A heading-plus-body notice, built from a tagged template.
   *
   * NEVER from a string handed to a directive that parses markup — the shared lint
   * configuration bans those forms, so this is checked rather than promised. Both strings
   * resolve through the catalog: a display literal in a component is forbidden, and a literal
   * is the single easiest thing to add here by accident, because it is what typing the words
   * does.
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

  // ── After every render ─────────────────────────────────────────────────────────────────

  /**
   * @param {Map<string, unknown>} changed
   * @returns {void}
   */
  updated(changed) {
    super.updated(changed);
    this.syncKeyboard();
    this.applyPendingFocus();
  }

  /**
   * Attach the keyboard module the mode calls for, and re-attach when the group is replaced.
   *
   * THE FLAG SELECTS ONE OF TWO MODULES AND THE TWO PATHS NEVER CONVERGE. They are not one
   * implementation with a condition in it: a single-answer group is one stop in the tab order
   * with directional movement between options, and a multiple-answer group is a set of
   * independently tabbable controls that must not intercept those keys at all. A shared
   * handler grows a branch, and the branch leaks in a way that survives review because both
   * the content and the widget look right.
   *
   * @returns {void}
   */
  syncKeyboard() {
    const root = this.renderRoot;
    const group = root === null || root === undefined ? null : root.querySelector('.options');
    const multiple = this.isMultipleAnswer();

    if (group === this.keyboardGroup && multiple === this.keyboardMode) return;

    this.detachKeys?.();
    this.detachKeys = null;
    this.keyboardGroup = group;
    this.keyboardMode = multiple;
    if (group === null) return;

    const attach = multiple ? attachMultipleAnswerKeys : attachSingleAnswerKeys;
    this.detachKeys = attach(group, () => root.querySelectorAll('.option'), {
      onActivate: (option, index) => this.activateOption(index),
    });
  }

  /**
   * Perform the one focus move this widget makes, after the render that created its target.
   *
   * @returns {void}
   */
  applyPendingFocus() {
    const selector = this.pendingFocus;
    if (selector === null) return;
    this.pendingFocus = null;
    const target = this.renderRoot?.querySelector(selector);
    target?.focus();
  }
}
