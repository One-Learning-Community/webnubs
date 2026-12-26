// The reference MCQ widget's module: the three exports a host resolves and the element a learner
// uses.
//
// Everything that is protocol rather than this widget (the host connection, the host-set
// properties, the empty and error notices, the root wrapper with language, direction and
// preferences, saving and restoring, the call lifetime, telemetry plumbing and `focus()`) is the
// base class's: `WebNubsElement` from `@webnubs/widget-base/lit`. What is here is the question:
// the options, the two keyboards, the score, the feedback and the retry.
//
// Lit, `@webnubs/widget-base` and `@webnubs/markdown` are host-provided (MODULE-001): imported
// by the specifiers a host maps, never bundled. `@webnubs/markdown-dom` is bundled.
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
//    to sequence, while being invisible to the host that is supposed to sequence it. The only
//    focus moves in this file are the destructive-confirmation flow's two, each a direct
//    response to a learner pressing a control, and each asked of the base with
//    `focusAfterRender` so it lands on the DOM as `updated()` leaves it.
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
// No markup string is formed at any point. The stem, the option labels and the band feedback
// are authored Markdown, and each is built to DOM nodes by `@webnubs/markdown-dom`, memoised
// under its own key by the base's `this.memo`; the forms that would break that are enumerated
// once, in `packages/eslint-config`'s ban list, which lints this package and ships to third
// parties as an installable rule. Naming them again here would be a second list to drift.
//
// The recording service is never awaited. `CHANNEL-017` makes it return nothing precisely so
// that there is nothing to await, and `LIFECYCLE-021` forbids a widget depending on a
// response — which is why scoring is synchronous and local, and why the control that starts
// it has no loading state and no spinner.

import { html, nothing, unsafeCSS } from 'lit';
import { block, inline } from '@webnubs/markdown-dom';
import { preferenceStyleSheet } from '@webnubs/widget-base';
import { WebNubsElement, icon } from '@webnubs/widget-base/lit';
import { uiStyleSheet } from '@webnubs/widget-base/ui';
import { readOwn } from '@webnubs/widget-base/state';
import { attemptLimit } from '@webnubs/widget-base/attempts';
import { attachSingleAnswerKeys } from '@webnubs/widget-base/keys-single';
import { BandOverlapError, deriveBands, selectBand } from './bands.js';
import {
  MARKER_KEYS,
  feedbackAnnouncement,
  markerKindFor,
  renderFeedbackRegion,
  renderMarker,
} from './feedback.js';
import en from './messages/en.json' with { type: 'json' };
import { attachMultipleAnswerKeys } from '@webnubs/widget-base/keys-multiple';
import { applyScorePolicy, resolveThreshold, scoreSelection } from './score.js';
import { decodeState, encodeStateValue } from './state.js';
import STYLES from './styles.css?inline';

const styles = unsafeCSS(STYLES);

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

/** This widget's console prefix on the one line it writes itself (the band diagnostic). */
const LOG_PREFIX = '[webnubs-mcq]';

/**
 * The permitted URL schemes, as a SET rather than a pattern (TEXT-009, TEXT-011).
 *
 * The closed list is `packages/content-validate`'s and is restated here rather than imported
 * because that package publishes no entry point for it, and because `@webnubs/markdown-dom`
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

/** The one option set every authored-Markdown call passes: the URL policy, and nothing else. */
const LINKS = Object.freeze({ urlPolicy: isPermittedUrl });

/**
 * Whether a configuration has an options list with nothing in it.
 *
 * The widget's `empty` rule, so the base checks it BEFORE its other rules: zero options is
 * a schema violation that has its own stated message. Falling through to the generic error
 * state would replace a sentence naming the exact problem — "this question has no answer
 * options" — with one that names nothing, and whoever has to act on it would lose the only
 * detail that says what to fix.
 *
 * @param {unknown} config
 * @returns {boolean}
 */
function hasNoOptions(config) {
  const options = readOwn(config, 'options');
  return Array.isArray(options) && options.length === 0;
}

/**
 * The option list of a configuration, reduced to entries this widget can act on.
 *
 * @param {unknown} config
 * @returns {ReadonlyArray<{id: string, label: unknown, correct: boolean}>}
 */
function optionsOf(config) {
  const authored = readOwn(config, 'options');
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
 * The configured retry policy: which attempt's score the record keeps.
 *
 * @param {unknown} config
 * @returns {string}
 */
function policyOf(config) {
  const policy = readOwn(config, 'scorePolicy');
  return typeof policy === 'string' ? policy : 'highest';
}

/**
 * The element class (MODULE-011).
 *
 * Extends the shared Lit base, which supplies host discovery, the revision check, the
 * capability grant, the connection teardown of LIFECYCLE-014, the CHANNEL-005 refusal notice
 * and the empty and error notices.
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
  static widgetName = suggestedTagName;
  static capabilities = capabilities;
  static catalog = en;
  static catalogPrefix = 'mcq.';

  // No configuration yet is shown as the error notice, as it always was: there is no question
  // to show and no blank state in this widget's contract.
  static unconfigured = 'invalid';

  // Zero options has its own stated message and is checked before its other rules.
  static empty = hasNoOptions;
  static emptyPointer = '/options';

  /**
   * The one shape this widget insists on itself: `options` must be a list, because the question
   * is drawn from it. Everything else about the settings was checked by the host when it
   * accepted the content (FORM-055). One that is not a list is the error notice, here and in
   * `checkConfig`.
   */
  static extraChecks = (config) =>
    Array.isArray(readOwn(config, 'options'))
      ? []
      : [{ pointer: '/options', key: 'check.invalid' }];

  /**
   * The widget keeps its own inline record, `{v, s?, a, d?, h?}`, around `./state.js`. Both
   * halves need the configuration: the decoder judges a stored selection against the options
   * that exist now, and the encoder omits the retained score under the keep-the-latest policy.
   */
  static state = {
    write: (model, config) => encodeStateValue(model, policyOf(config)),
    read(value, config) {
      const result = decodeState(value, optionsOf(config));
      return result.discarded === true
        ? { discarded: true, reason: result.reason }
        : { discarded: false, model: result.model };
    },
  };

  /**
   * FOCUS-001 lands where F-2 fixes it. After scoring it is the feedback region, because that
   * is what the learner asked to see; before scoring it is the option carrying the tab stop in
   * single-answer mode and the first option in multiple-answer mode. Read off the DOM: the
   * feedback region exists only while scored, and the two modes are different control kinds.
   */
  static focusTarget = (root) => {
    const region = root.querySelector('.feedback');
    if (region !== null) return region;

    const options = [...root.querySelectorAll('.option')];
    if (options.length > 0) {
      if (options[0].getAttribute('role') === 'checkbox') return options[0];
      return options.find((option) => option.tabIndex === 0) ?? options[0];
    }

    return root.querySelector('.control');
  };

  static styles = [uiStyleSheet(), styles, preferenceStyleSheet()];

  /**
   * `static properties` rather than decorators, per the header. The six host inputs are the
   * base's; this adds the platform's mastery score the adapter pushes and this widget's own
   * state.
   *
   * `platformThreshold` is the platform's own mastery score, already normalised to the unit
   * interval by the adapter that read it. Consulted only where content declines to name a
   * threshold (D-04). Pushed as a property and never an attribute (A11Y-002, LIFECYCLE-023).
   *
   * The members marked as state are this widget's own and are deliberately not settable from
   * outside: a page that could assign a learner's score would be a page that could assign a
   * learner's score.
   */
  static properties = {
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
    this.platformThreshold = undefined;

    this.selection = [];
    this.attempt = 1;
    this.scored = false;
    this.attemptScore = undefined;
    this.retainedScore = undefined;
    this.confirming = false;

    // Not reactive: the keyboard module currently attached, and what it was attached to.
    this.detachKeys = null;
    this.keyboardGroup = null;
    this.keyboardMode = null;
    // Memoised so a band diagnostic is not logged once per render.
    this.bandSource = undefined;
    this.bands = [];
  }

  // AN ATTEMPT IS DELIBERATELY NOT STARTED ON CONNECTION, and the absence is the requirement
  // rather than an omission. TELEMETRY-007 puts the start event on the first learner
  // INTERACTION of an attempt, and the specification calls emitting it on connection "the
  // most likely implementation mistake in this whole document". Two things make it wrong:
  // a restore from saved state connects without the learner having done anything, and an
  // element moved between two parents reconnects. Both would mint an attempt nobody made,
  // and the inflation is invisible because nothing failed. The base starts one only when
  // `beginAttempt()` is called, and both callers here are learner actions.

  disconnectedCallback() {
    // LIFECYCLE-014. Detaching removes the listeners this widget added to its own root; the
    // base closes the connection after, which settles every call issued under its lifetime.
    this.detachKeys?.();
    this.detachKeys = null;
    this.keyboardGroup = null;
    this.keyboardMode = null;
    super.disconnectedCallback();
  }

  // ── Configuration readers ──────────────────────────────────────────────────────────────

  /**
   * The option list, reduced to entries this widget can act on.
   *
   * @returns {ReadonlyArray<{id: string, label: unknown, correct: boolean}>}
   */
  optionList() {
    return optionsOf(this.config);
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
    return policyOf(this.config);
  }

  /** @returns {number|null} */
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
        `${LOG_PREFIX} Two feedback bands share the lower bound ${error.from}. ` +
          'The score and the verdict are shown; the range feedback is not. ' +
          'Give one of the two bands a different lower bound.',
      );
    }
    return this.bands;
  }

  // ── The attempt lifecycle ──────────────────────────────────────────────────────────────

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

    this.beginAttempt();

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

    this.beginAttempt();

    const options = this.optionList();
    const score = scoreSelection(this.selection, options);
    this.attemptScore = score;
    this.retainedScore = applyScorePolicy(this.scorePolicy(), this.retainedScore, score);
    this.scored = true;

    // Per-item detail first, then the result, then one announcement. Identifiers rather than
    // labels, and no field for anything about the learner: TELEMETRY-022 keeps identity on the
    // host side and the event schema refuses a name-shaped property outright.
    //
    // THE JUDGEMENT IS ABOUT EACH OPTION RATHER THAN ABOUT THE QUESTION: leaving a distractor
    // unchosen is a correct decision, and a report that called it incorrect would mark most of
    // every question wrong.
    for (const option of options) {
      const chosen = this.selection.includes(option.id);
      this.record('item.responded', {
        itemId: option.id,
        itemKind: 'choice',
        response: chosen,
        judgement: chosen === option.correct ? 'correct' : 'incorrect',
      });
    }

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
    this.record('result.scored', { score: this.retainedScore, complete: true });

    // THE ANNOUNCEMENT TAKES THE OTHER NUMBER, AND THAT IS NOT A SLIP. The score reports the
    // learner's standing result to the platform; the announcement speaks the verdict for the
    // answer they just gave. Under `highest` a worse retry is announced as the worse attempt it
    // was while the record keeps the better score, which is what both audiences need. ONE
    // ANNOUNCEMENT, ONE CALL (A11Y-007).
    this.announce(this.announcementText(score));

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
      // A DIRECT RESPONSE to the learner pressing a control rather than something the widget
      // decided to do. F-3 forbids the initiative, not the response. Asked of the base, which
      // lands it after the render that creates the control.
      this.focusAfterRender('.confirm-proceed');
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
    this.endAttempt();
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
    this.focusAfterRender('.retry');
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
   * Save now, naming the attempt the write is issued for, so a failure the host reports later
   * is attributed to that attempt and not to whichever is current when it settles.
   *
   * @returns {void}
   */
  persist() {
    this.save({ attempt: this.attempt });
  }

  /**
   * What `save()` stores: the learner's work, handed to this widget's `state.write`.
   *
   * EVERY SAVE CARRIES THE ATTEMPT IT BELONGS TO: the model is taken when `save()` is called,
   * so a write that fails after the learner has started the next attempt is a fact about the
   * attempt it was issued for, and nothing on screen is rolled back. NOTHING VISIBLE CHANGES
   * WHEN A WRITE FAILS, and that is the requirement rather than an omission: the answer was
   * scored correctly and only the saving of it failed.
   *
   * @returns {{selectedIds: ReadonlyArray<string>, attempt: number, scored: boolean, retainedScore: number|undefined}}
   */
  saveState() {
    return {
      selectedIds: this.selection,
      attempt: this.attempt,
      scored: this.scored,
      retainedScore: this.retainedScore,
    };
  }

  /**
   * Apply a found record: whatever the learner left behind. The base reads it once, after the
   * host and the content are both available, and hands over only a decoded model.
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
   * @param {{selectedIds: ReadonlyArray<string>, attempt: number, scored?: boolean, retainedScore?: number}} model
   * @returns {void}
   */
  restoreState(model) {
    this.selection = [...model.selectedIds];
    this.attempt = model.attempt;
    this.retainedScore = model.retainedScore;
    this.scored = model.scored === true;
    if (model.selectedIds.length > 0 || model.scored === true) this.resumeAttempt();
    if (this.scored) this.attemptScore = scoreSelection(this.selection, this.optionList());
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  /**
   * The question itself. The base draws the root wrapper and the two notices, and decides
   * which to show: no configuration and an unreadable one are the error notice, and the empty
   * rule (zero options) is checked before its other rules.
   *
   * A PARTIAL QUESTION IS NEVER RENDERED. A learner answering the three options that happened
   * to parse would be scored against a question nobody wrote, and the score would be recorded
   * as theirs.
   *
   * There is no loading state, and its absence is structural: the options arrive in the inert
   * content already in hand when the element upgrades. There is no per-option fetch, so the
   * widget renders complete or renders one of the two notices.
   *
   * THE STEM IS AUTHORED MARKDOWN AT THE BLOCK TIER (TEXT-005, TEXT-006), and the whole chain
   * from the configuration to the sink is written here, inline: the configured stem, bound to
   * a local, handed to `block` under a memo key of its own. There is no helper taking a
   * parameter, because a helper is a route another string could be sent down.
   *
   * ── THE OPTION ROWS ──
   *
   * THE WHOLE ROW IS THE CONTROL. It carries the role, the checked state, the tab stop the
   * keyboard module writes, and the hit area, which is what makes the minimum interactive
   * target mean something on a row whose label is the word "True". AFTER SCORING THE OPTIONS
   * STAY VISIBLE AND STOP ANSWERING: they are not replaced and not hidden, because partial
   * credit is meaningless if the learner cannot see which options produced it. The unavailable
   * state is `aria-disabled` rather than removal from the tab order.
   *
   * EACH LABEL IS AUTHORED MARKDOWN AT THE INLINE TIER, memoised under the OPTION'S IDENTITY:
   * its id, never its position and never its text, so two options with the same words each keep
   * a node of their own. The chain from the configuration to the sink is written inline in the
   * `options.map` callback, and the row is not a method: a method taking an option is a route
   * another value could be sent down.
   *
   * @returns {unknown}
   */
  renderActivity() {
    const multiple = this.isMultipleAnswer();
    const options = this.optionList();

    const stem = readOwn(this.config, 'stem');
    const stemSource = typeof stem === 'string' ? stem : '';

    return html`
      <div class="question" part="question" id="stem">
        ${this.memo('stem', stemSource, () => block(stemSource, LINKS))}
      </div>

      <div
        class="options"
        part="options"
        role=${multiple ? 'group' : 'radiogroup'}
        aria-labelledby="stem"
        aria-describedby=${this.scored ? 'feedback' : nothing}
      >
        ${options.map((option, index) => {
          const chosen = this.selection.includes(option.id);
          const marker = this.scored ? markerKindFor(option.correct, chosen) : null;
          const label = typeof option.label === 'string' ? option.label : '';
          const labelNode = this.memo(`option:${option.id}`, label, () => inline(label, LINKS));

          const classes = ['option', 'wn-option'];
          if (marker === 'correct' || marker === 'missed') classes.push('option--correct');
          if (marker === 'incorrect') classes.push('option--incorrect');
          if (marker !== null) classes.push(`is-${marker}`);
          else if (chosen && !this.scored) classes.push('is-selected');

          /* eslint-disable lit-a11y/click-events-have-key-events --
             The keyboard for this row is owned by the module attached to the GROUP, and the rule
             cannot see that from here. Putting a handler on the row instead would be the single
             shared implementation K-6 forbids: the two modes are incompatible key surfaces. The
             row is reachable and operable either way: the module writes its tab stop, consumes
             the activation key, and hands activation back through the callback this element
             passes it, and the browser tier asserts the traversal in a real engine. */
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
                class="mark wn-mark ${
                  multiple ? 'mark--multiple wn-mark--check' : 'mark--single wn-mark--radio'
                } ${chosen ? 'is-on' : ''}"
                aria-hidden="true"
                >${multiple && chosen ? icon('check') : nothing}</span
              >
              <span class="option-label">${labelNode}</span>
              ${marker === null ? nothing : renderMarker(marker, this.text(MARKER_KEYS[marker]))}
            </div>
          `;
          /* eslint-enable lit-a11y/click-events-have-key-events */
        })}
      </div>

      ${this.renderAttemptMeta()} ${this.renderControls()}
      ${this.scored ? this.renderFeedback() : nothing}
    `;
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

    const counter = this.text('attempt.counter', { n: this.attempt, max });
    const isFinal = !this.scored && this.attempt >= max;

    return html`
      <p class="meta">${counter}${isFinal ? html` ${this.text('attempt.final')}` : nothing}</p>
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

    if (!this.scored) {
      return html`
        <div class="controls">
          <button
            type="button"
            class="control control--primary wn-btn wn-btn--primary submit"
            part="submit"
            @click=${() => this.submitAttempt()}
          >
            ${this.text('check.label')}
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
          class="control control--primary wn-btn wn-btn--primary retry"
          part="retry"
          @click=${() => this.requestRetry()}
        >
          ${this.text('retry.label')}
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
    const score = this.formatScore(this.retainedScore);

    return html`
      <div class="confirm" @keydown=${(event) => this.onConfirmKeyDown(event)}>
        <p class="confirm-prompt">${this.text('confirm.prompt', { score })}</p>
        <div class="controls">
          <button
            type="button"
            class="control control--destructive wn-btn confirm-proceed"
            @click=${() => this.retry()}
          >
            ${this.text('confirm.proceed')}
          </button>
          <button
            type="button"
            class="control wn-btn wn-btn--secondary confirm-cancel"
            @click=${() => this.cancelRetry()}
          >
            ${this.text('confirm.cancel')}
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
   * THE BAND COPY IS AUTHORED MARKDOWN AT THE BLOCK TIER, memoised under the BAND'S IDENTITY:
   * its lower bound, which `deriveBands` guarantees is unique among the bands. Neither the
   * band's position nor its text is the key, so two bands with the same words never share a
   * node. The chain from the configuration to the sink is written inline, as at `renderActivity`.
   *
   * @returns {unknown}
   */
  renderFeedback() {
    const options = this.optionList();
    const keys = options.filter((option) => option.correct);
    const found = keys.filter((option) => this.selection.includes(option.id)).length;

    const scoreLine = this.text('score.line', { correct: found, total: keys.length }, keys.length);

    const threshold = resolveThreshold(
      readOwn(this.config, 'passThreshold'),
      this.platformThreshold,
    );
    const passed = threshold === undefined ? null : this.attemptScore >= threshold;
    const verdict = passed === null ? null : this.text(passed ? 'verdict.pass' : 'verdict.fail');

    const band = selectBand(this.derivedBands(), this.attemptScore);
    const bandText = band !== null && typeof band.feedback === 'string' ? band.feedback : null;
    const bandCopy =
      bandText === null
        ? nothing
        : this.memo(`band:${band.from}`, bandText, () => block(bandText, LINKS));

    return renderFeedbackRegion({
      regionId: 'feedback',
      scoreLine,
      verdict,
      passed,
      band: bandCopy,
    });
  }

  /**
   * The one string the host's live region receives for this attempt.
   *
   * @param {number} score
   * @returns {string}
   */
  announcementText(score) {
    const options = this.optionList();
    const keys = options.filter((option) => option.correct);
    const found = keys.filter((option) => this.selection.includes(option.id)).length;

    const scoreLine = this.text('score.line', { correct: found, total: keys.length }, keys.length);
    const threshold = resolveThreshold(
      readOwn(this.config, 'passThreshold'),
      this.platformThreshold,
    );
    const verdict =
      threshold === undefined
        ? null
        : this.text(score >= threshold ? 'verdict.pass' : 'verdict.fail');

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
      return new Intl.NumberFormat('en', {
        style: 'percent',
        maximumFractionDigits: 0,
      }).format(score);
    }
  }

  // ── After every render ─────────────────────────────────────────────────────────────────

  /**
   * @param {Map<string, unknown>} changed
   * @returns {void}
   */
  updated(changed) {
    super.updated(changed);
    this.syncKeyboard();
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
   * THE ONE FOCUS MOVE THE BASE MAKES AFTER A RENDER (the confirmation flow's) RUNS A
   * MICROTASK AFTER THIS, so it lands on the DOM as this leaves it.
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
}
