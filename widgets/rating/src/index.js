// The reference Rating widget's module: the three exports a host resolves, the element a
// learner uses, and the string resolver every display string goes through.
//
// WHAT THIS WIDGET IS FOR, IN THIS PROJECT'S TERMS. It is the first widget here to report a
// response that has no correctness. Every widget before it answered "was the learner right";
// this one answers "what did the learner say", and the whole telemetry path underneath it —
// `TELEMETRY-011`'s ungraded case, and the SCORM 1.2 adapter's `rating` → `likert` branch —
// had never been executed by anything in this repository before this file existed. That is
// measured rather than assumed: `itemKind: 'choice'` was the only value ever passed to
// `recordEvent` anywhere, in any widget or any test, as of 2026-08-30.
//
// No decorators, no TypeScript, no class field that needs a transform. `static properties`
// in plain JS, exactly as `@webnubs/widget-base`'s own base class does it and for the same
// reason: a decorator here would make this repository's `experimentalDecorators` and
// `useDefineForClassFields` settings a de facto prerequisite for copying this file, which
// would make our toolchain a dependency of conformance. A vanilla implementer is the whole
// thesis, and this file is the third worked example they read.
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
// `cantTell` rather than a violation. Restating the option, even at the same value, would
// put a second place for it to be changed from.
//
// NO LIVE REGION IS CREATED HERE AND NONE MAY BE (`A11Y-005`), including through a role that
// carries implicit live semantics. The host owns the single page-wide region and the
// announcement service is how a widget reaches it.
//
// THAT PROHIBITION IS WRITTEN IN THIS FILE BECAUSE THIS IS THE FILE IT WOULD BE VIOLATED IN,
// AND THE THING THAT WOULD VIOLATE IT IS NOW HERE. The selection announcement — "Selected
// Strongly agree, 5 of 5" — is below, and a status region beside the scale to carry it is
// the single most natural way to implement one. It works perfectly on the page it is tested
// on, and it is a conformance violation: two live regions on a page is two readers racing to
// speak, and the one the host owns is the one that sequences correctly. The announcement goes
// through the granted announcement service and nowhere else.
//
// NO SCORED RESULT IS EMITTED FROM THIS WIDGET, HERE OR EVER, and the reason is arithmetic
// rather than taste — see `recordResponse` below, where the number is written out. This is
// the absence somebody will remove in order to make a survey report as completed.
//
// NO KEYBOARD MODULE, AND ITS ABSENCE IS A DECISION RATHER THAN A GAP. The MCQ owns
// `keys-single.js` because it renders `role="radio"` on elements the platform does not
// treat as radios, so every arrow key, the roving tab stop and the wrap at the ends are its
// own to implement and its own to get wrong. This widget renders NATIVE radio inputs, and a
// native radio group already IS the pattern `A11Y-013`–`A11Y-015` describe: one tab stop,
// arrow keys moving between points, selection following focus, in every engine, with no code
// here to review. Writing a third keyboard module to re-implement what the platform supplies
// would add a file whose only possible contribution is a bug.
//
// No preference is read from this widget's environment: not reduced motion, not contrast, not
// the document's language. `A11Y-011` puts that obligation on the host and `A11Y-012` forbids
// the widget doing it, because in an embedded deployment the widget's environment is not the
// learner's environment. All of them arrive as pushed properties.
//
// No markup string is formed at any point. The author's prompt is parsed to a tree and
// rendered through the closed-set renderer in `@webnubs/markdown-lit`; the forms that would
// break that are enumerated once, in `packages/eslint-config`'s ban list, which lints this
// package and ships to third parties as an installable rule.
//
// No display-string literal appears below. Every string a learner reads resolves through the
// catalog, and a literal is the single easiest thing to add here by accident, because it is
// what typing the words does. A point's LABEL is not an exception to that rule: it is the
// author's content arriving through the configuration, not this module's prose.

import { html, nothing } from 'lit';
import { validate } from '@webnubs/content-validate';
import { parseBlock } from '@webnubs/markdown';
import { renderMarkdown } from '@webnubs/markdown-lit';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import {
  STATE_DEADLINE_MS,
  beginAttempt,
  createConfigGate,
  createRestore,
  readOwn,
  recordEventOrWarn,
  reportStateDiscard,
  writeStateBounded,
} from '@webnubs/widget-base/state';
import { createTextResolver, directionFor } from '@webnubs/widget-base/text';
import formSchema from '../form-schema.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };
import { decodeState, encodeStateValue } from './state.js';
import { styles } from './styles.js';

/**
 * The tag name this module suggests to a host (MODULE-011, MODULE-012).
 *
 * THE `webnubs-` PREFIX IS RESERVED TO THIS PROJECT (MODULE-013) and this widget is
 * published by it. A third party copying this file must change the PREFIX and not merely
 * the noun — `acme-rating`, not `webnubs-scale`. MODULE-012 requires a vendor prefix and
 * this one is not available to borrow.
 *
 * MODULE-019 is why nothing may depend on the name a host ends up registering: the resolved
 * tag name is host-determined and content, style selectors and conformance assertions must
 * never reference it. What is exported here is a SUGGESTION.
 */
export const suggestedTagName = 'webnubs-rating';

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
 * The same four the MCQ and the Flashcard declare, and each earns its place for this
 * widget's own reasons:
 *
 * - `readState` and `writeState` — a learner who answers, leaves the page and returns finds
 *   their answer still selected rather than facing the question again. On a survey that is
 *   not a convenience: an unanswered-looking question is one a learner answers twice, and
 *   `TELEMETRY-025` forbids the host tidying the second one away.
 * - `recordEvent` — the neutral telemetry stream a real adapter derives the response from.
 *   The widget emits protocol events and knows nothing about SCORM.
 * - `announce` — the selection reaching a screen-reader user. A11Y-005 forbids the widget
 *   creating a live region of its own, so the host's is the only channel and declaring this
 *   is how the widget asks for it.
 *
 * Two members of the closed service surface are deliberately absent: preferences are pushed
 * to a widget and `focus()` is mandatory under FOCUS-001, so neither is declinable by a
 * widget or refusable by a host, and listing them would suggest otherwise.
 */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** The locale used when the host has pushed none. */
/** This widget's console prefix, on every diagnostic line it or the runtime writes for it. */
const LOG_PREFIX = '[webnubs-rating]';

const DEFAULT_LOCALE = 'en';

/**
 * The smallest number of points that is a scale.
 *
 * NAMED HERE AND ALSO DECLARED IN THE FORM SCHEMA, and the duplication is deliberate. The
 * schema's `minItems` stops an author at the point where somebody can fix it; this constant
 * is what the RENDERER does about content that reached it anyway, by a route that never
 * passed an install gate. They are two enforcement points for one rule and neither implies
 * the other — a widget that trusted the schema would render a one-button question on exactly
 * the deployment that has nobody watching.
 */
const MINIMUM_POINTS = 2;

/**
 * The schemes an address may carry before this widget will emit it (TEXT-009, TEXT-010).
 *
 * MEMBERSHIP OF THE FULLY DECODED SCHEME, NEVER A SEARCH FOR A FORBIDDEN ONE. A denylist of
 * schemes is a list somebody has to keep complete; a two-member allowlist is a list that is
 * complete by construction.
 *
 * This widget has no asset field, so the only address that can reach the policy is a link an
 * author wrote inside the prompt. That is a smaller surface than the Flashcard's and it is
 * not a reason to omit the policy: a prompt is a block Markdown field, block Markdown has
 * links, and a renderer handed no URL policy applies none.
 */
const PERMITTED_SCHEMES = new Set(['https:', 'http:']);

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
 * are already written in full, `rating.`-namespaced.
 */
const resolveCatalogText = createTextResolver({ catalogs: { en }, defaultLocale: DEFAULT_LOCALE });

/**
 * Resolve one display string: the catalog entry for the host-pushed content language, with
 * `Intl.PluralRules` categories and `{name}` substitution, or the key itself verbatim, never
 * English and never blank (FORM-033, FORM-034). `@webnubs/widget-base/text` carries the
 * reasoning; this export is kept so the module's surface is unchanged.
 *
 * THE ONE INTERPOLATION THIS WIDGET MAKES IS OF AUTHOR CONTENT, AND THAT IS ARGUED, NOT TAKEN.
 * "Numbers are values; words are keys" (the Flashcard's rule) exists because assembling a
 * sentence from separately translated parts is a word-order bug. The value interpolated here
 * is a scale point's label, the author's own text in the author's own language: there is no
 * second translated fragment for the frame to disagree with, which is the same shape as
 * interpolating a number. An unsupplied placeholder is left standing, visibly.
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
 * The scale's points, as an array, without trusting the configuration to have one.
 *
 * Called only from paths that have already taken the schema verdict, so the guard is a
 * belt rather than a check — but it is the guard that keeps a render from throwing on a
 * configuration a host reassigned between the verdict and the paint.
 *
 * @param {unknown} config
 * @returns {unknown[]}
 */
function pointsOf(config) {
  const points = readOwn(config, 'points');
  return Array.isArray(points) ? points : [];
}

/**
 * Whether the configuration offers too few points to be a scale.
 *
 * CHECKED BEFORE THE SCHEMA VERDICT, on the Flashcard's precedence reasoning: too few points
 * is a schema violation with a SPECIFIC message, and letting the generic error notice claim
 * it would throw that specificity away. An author who published a one-point scale and an
 * author who published a malformed document have made different mistakes and need different
 * sentences.
 *
 * ── AND THAT IS EXACTLY WHY THE SHAPE IS CHECKED BEFORE THE LENGTH ──
 *
 * The first revision of this function asked only for a length, over a `pointsOf` that returns
 * an empty array for anything that is not one. So `points: 'not an array'` — a genuinely
 * malformed document — measured as zero points and claimed the SPECIFIC notice, and its author
 * was told "published without any answers to pick between" about a file whose real fault is
 * that it is not a question at all. The precedence argument above was being run backwards: it
 * exists to stop the generic message swallowing a specific one, and it was letting the
 * specific message swallow a generic one. Going and adding points to that file fixes nothing.
 *
 * So the empty branch now claims only the two cases it can honestly describe: `points` ABSENT,
 * where the author wrote no answers, and `points` present AS A LIST that is too short, where
 * the author wrote too few. Every other shape is a packaging fault and belongs to the error
 * notice, which is the sentence that tells an administrator to look at the content rather than
 * telling an author to edit a field.
 *
 * @param {unknown} config
 * @returns {boolean}
 */
function hasTooFewPoints(config) {
  const points = readOwn(config, 'points');
  if (points === undefined || points === null) return true;
  return Array.isArray(points) && points.length < MINIMUM_POINTS;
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
 * `scale`, `prompt`, `points`, `point`, `point-label`, `notice`, `notice-heading`,
 * `notice-body`.
 *
 * **Nothing in the viewer, the host, a conformance test, or the protocol may depend on any
 * of them existing.** A widget that exposes no part at all is fully conformant. Making a
 * part mandatory would put a styling hook into the conformance gate, and a third-party
 * implementer would then fail the suite for a reason that has nothing to do with the
 * protocol. The names are published so that two widgets which both choose to expose them
 * are themeable by one stylesheet — a convention whose value comes precisely from being
 * optional.
 *
 * THE STYLESHEET ARRIVED LATER AND ATTACHED WITH NO MARKUP CHANGE BESIDE IT, which
 * is the whole reason the parts and classes above were named a revision early. `src/styles.js`
 * carries the token-fallback discipline the other two widgets carry, and its own header states
 * what is absent from it and why. The one thing worth repeating here rather than only there:
 * the selected point's weight change is keyed off the native input's `:checked` state through
 * a sibling combinator, NOT off a class this element renders, so there is no second copy of the
 * selection for the stylesheet and `index.js` to disagree about when the platform moves the
 * checked state during arrow-key navigation without asking the widget first.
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
   * a shortcut. They are declared here, before the stylesheet that reads them exists, because
   * the contract is the base class's and not the stylesheet's — a host pushes these to every
   * widget whether or not the widget has yet found a use for them.
   */
  static properties = {
    /** The authored question, validated against this widget's own form schema. */
    config: { attribute: false },
    /** Content language (A11Y-010). Sets `lang` and `dir` inside this root and nothing outside it. */
    contentLanguage: { attribute: false },
    /** Pushed, never queried (A11Y-011, A11Y-012). */
    reducedMotion: { attribute: false },
    /** Pushed, never queried. `'normal' | 'more'` — the vocabulary the studio established. */
    contrast: { attribute: false },
    /**
     * The two halves of the state key (`06-state.md`). The tuple rather than either half: a
     * widget-only key makes one learner's answer to a copied survey appear on every other
     * copy of it, which is the cross-contamination the two-part key exists to prevent.
     */
    contentInstanceId: { attribute: false },
    widgetId: { attribute: false },

    /**
     * THIS WIDGET'S OWN STATE, MARKED SO A PAGE CANNOT ASSIGN IT. A page that could set the
     * selected point could answer a survey on the learner's behalf, and the recorded event
     * would be indistinguishable from one the learner caused.
     *
     * It holds the chosen point's IDENTIFIER rather than its index, for the reason the form
     * schema's `id` comment gives: an index changes when an author inserts a point, and a
     * stored index would then silently re-attribute an answer to a different point.
     */
    selectedId: { state: true },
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

    this.selectedId = null;

    // The memoised verdict, owned by the runtime's config gate, which this widget hands the
    // validator it bundles. An own field rather than reactive state: it is a cache of a pure
    // function of `config`, and making it reactive would schedule a render from inside one.
    this.configGate = createConfigGate(validate);

    // Every service call this element issues is made under this signal, so disconnecting
    // settles all of them without the host's cooperation (LIFECYCLE-014).
    this.calls = new AbortController();

    // Whether the learner has done anything yet.
    this.attemptUnderway = false;

    // The stored record, read once when the host and a usable configuration both exist, and
    // read again after a move cut the read short (F-87). Own field rather than reactive state:
    // it guards a side effect and is never rendered. Neither condition implies the other: an
    // identifier is interpretable only against the scale that exists now, so reading before
    // the content arrives would report every record as `unknown-point`.
    this.restore = createRestore(this, {
      ready: () =>
        this.services !== undefined &&
        this.hasConfig() &&
        !hasTooFewPoints(this.config) &&
        this.isValidConfig(),
      apply: (value) => this.applyStoredState(value),
    });
    this.addController(this.restore);
  }

  /**
   * LIFECYCLE-014.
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
   * Whether the authored question satisfies this widget's own schema.
   *
   * Memoised on identity rather than recomputed per render, because `render` runs on every
   * pushed preference change and on every selection. Identity is the right key: the
   * configuration is inert content a host assigns, and a host that mutates it in place
   * without reassigning has changed a value the widget was told was a value.
   *
   * THE VERDICT IS TAKEN WHOLE, WITH NO EXCEPTED KEYWORD. The Flashcard carves out
   * `asset-ref` failures because the protocol gives a rendering widget no route to the
   * envelope's attribution records, so a render-time validator reports every asset reference
   * as unattributed and the deck would accuse its author of a fault the widget was never
   * given the data to judge. This widget has no asset field at all, so there is nothing it
   * cannot decide and the carve-out would be a branch that can never be taken. Its absence is
   * recorded here so the difference from the analog reads as a decision.
   *
   * @returns {boolean}
   */
  isValidConfig() {
    return this.configGate(this.config, formSchema);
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
   * The four states this build renders, in precedence order.
   *
   * Called by the base's `render()`, which handles the CHANNEL-005 refusal notice first.
   *
   * The order is deliberate, and it is the Flashcard's. The unconfigured state is first
   * because it is not a fault. The too-few-points state is checked before the schema verdict,
   * because it is a schema violation with a specific message and the generic error state
   * would throw that specificity away.
   *
   * A PARTIAL SCALE IS NEVER RENDERED (UI-SPEC E5 `error`), and on this widget that decision
   * is sharper than on the Flashcard. A truncated deck is visibly truncated — the position
   * indicator says so. A five-point scale rendered as the three points that happened to
   * validate looks exactly like a three-point scale somebody meant to publish, to the learner
   * and to everyone reading the report afterwards. The failure is undetectable downstream, so
   * it is refused here.
   *
   * THERE IS NO LOADING STATE AND ITS ABSENCE IS STRUCTURAL (UI-SPEC E5 `loading`). The
   * question arrives whole in the inert content already in hand when the element upgrades.
   * There is no per-point fetch, so the widget renders complete or renders one of the two
   * notices — there is nothing a skeleton could be standing in for.
   *
   * ── THE EMPTY STATE IS KEPT, AND THE QUESTION OF WHETHER IT SHOULD BE IS SETTLED HERE ──
   *
   * The form schema's `minItems: 2` makes a one-point scale an authoring error caught at
   * install time, which is the argument for folding this branch into the invalid one and
   * shipping three states instead of four. It is rejected, and the reason is a fact about
   * distribution rather than about validation: CONTENT REACHES A RENDERER BY ROUTES THAT
   * NEVER PASSED AN INSTALL GATE — a studio preview mid-edit, a host that assigns a
   * configuration it built itself, a fixture, a migration in flight. The install gate is the
   * place the error is CAUGHT; it is not the only place content comes from.
   *
   * What decides it is what the two branches SAY. "Published without any answers to pick
   * between" names a specific mistake an author can go and fix in one action. "Published in a
   * form this activity cannot read" is the generic packaging fault, and routing a
   * too-few-points scale through it throws away the specificity for nothing. An author who
   * published a one-point scale and an author who published a malformed document have made
   * different mistakes and need different sentences. This is NOT a fourth state invented for
   * a case a learner cannot reach — it is one of the four `04-UI-SPEC.md` E5 already names,
   * with the catalog copy that argues for it written beside the strings themselves.
   *
   * @returns {unknown}
   */
  renderWidget() {
    if (!this.hasConfig()) return this.wrap(nothing);
    if (hasTooFewPoints(this.config)) {
      return this.wrap(this.renderNotice('rating.empty.heading', 'rating.empty.body'));
    }
    if (!this.isValidConfig()) {
      return this.wrap(this.renderNotice('rating.error.heading', 'rating.error.body'));
    }
    return this.wrap(this.renderScale(pointsOf(this.config)));
  }

  /**
   * The question: the author's prompt, and the points a learner picks between.
   *
   * THE GROUP IS A NATIVE `fieldset` NAMED BY ITS `legend`, AND THAT IS THE WHOLE
   * ACCESSIBILITY DESIGN. A fieldset holding radio inputs is the platform's own grouping
   * construct: the legend becomes the group's accessible name, every engine announces it when
   * focus enters the group, and the points inside are one tab stop with arrow-key movement
   * between them. Nothing here implements any of that.
   *
   * THE LEGEND CARRIES THE PROMPT RATHER THAN AN `aria-labelledby` POINTING AT IT. The two
   * would produce the same accessible name and the IDREF form would additionally need an
   * identifier unique within this root, which is a value to generate, a collision to avoid,
   * and a thing to get wrong for no gain. A11Y-002's prohibition is on IDREFs CROSSING the
   * shadow boundary and one inside a single root would be legal — this is a simplicity
   * argument rather than a conformance one, and it is written down so the next reader does
   * not "fix" it into the harder shape.
   *
   * @param {unknown[]} points
   * @returns {unknown}
   */
  renderScale(points) {
    return html`
      <fieldset class="scale" part="scale">
        <legend class="prompt" part="prompt">
          ${this.renderPrompt(readOwn(this.config, 'prompt'))}
        </legend>
        <div class="points" part="points">
          ${points.map((point, index) => this.renderPoint(point, index, points.length))}
        </div>
      </fieldset>
    `;
  }

  /**
   * One point on the scale, as a native radio and its label.
   *
   * A NATIVE `input type="radio"` RATHER THAN A `role="radio"` ON SOMETHING ELSE. The MCQ
   * takes the other route and pays for it with a keyboard module; see this file's header for
   * why that trade goes the other way here. The consequence worth naming at the point of use:
   * selection follows focus in a native radio group, so a learner arrowing through the scale
   * changes their answer at each stop and this widget emits an event for each one. That is
   * the platform's behaviour and it is correct — a keyboard learner's intermediate choices are
   * as real as a pointer learner's — and `TELEMETRY-024`/`TELEMETRY-025` make each one a
   * genuine response the host records rather than noise it de-duplicates.
   *
   * THE LABEL WRAPS THE INPUT rather than pointing at it with `for`. Same reasoning as the
   * legend above: an explicit association needs a generated identifier, and the implicit one
   * the platform provides for a wrapping label is exactly as good.
   *
   * THE `name` IS A CONSTANT AND NOT A GENERATED ONE. Radio grouping scopes to the containing
   * tree, and every element instance has its own shadow root, so two of these widgets on one
   * page do not share a group even though they share the string.
   *
   * @param {unknown} point
   * @param {number} index
   * @param {number} total
   * @returns {unknown}
   */
  renderPoint(point, index, total) {
    const id = String(readOwn(point, 'id'));
    const label = String(readOwn(point, 'label'));

    return html`
      <label class="point" part="point">
        <input
          type="radio"
          name="rating-point"
          .value=${id}
          .checked=${this.selectedId === id}
          @change=${() => this.choosePoint(id, label, index, total)}
        />
        <span class="point-label" part="point-label">${label}</span>
      </label>
    `;
  }

  /**
   * The author's prompt, at the block Markdown tier.
   *
   * THE TREE IS WHAT TRAVELS BETWEEN THE PARSER AND THE RENDERER, never a markup string. HTML
   * is disabled at the tokenizer, so no HTML node can exist in the tree to leak; that is a
   * provable property rather than a sanitiser's promise, and it is why no unsafe insertion
   * form appears anywhere here.
   *
   * @param {unknown} value
   * @returns {unknown}
   */
  renderPrompt(value) {
    const source = typeof value === 'string' ? value : '';
    return renderMarkdown(parseBlock(source), { urlPolicy: isPermittedUrl });
  }

  /**
   * One of the two notices, as a heading and a body.
   *
   * NO LIVE-REGION ATTRIBUTE AND NO ROLE WITH IMPLICIT LIVE SEMANTICS, and this is the place
   * one would be added. A notice is the thing that most looks like it wants announcing, and
   * `A11Y-005` puts the single live region in the HOST. Two regions racing is worse than one
   * announcement missed: the learner hears one of them and there is no rule for which. The
   * absence is asserted two ways that do not overlap — a DOM query over the rendered tree in
   * `test/browser/notices.test.js`, and a source scan in the unit tests. NEITHER REPLACES THE
   * OTHER AND DELETING EITHER LOSES SOMETHING: a scan is defeated by a region composed from a
   * variable or set through `setAttribute`, and a query cannot see a region that only appears
   * on a code path no test happens to drive.
   *
   * THE UNRESOLVED-KEY TREATMENT IS RENDERED RATHER THAN ONLY DESCRIBED. `resolveText` returns
   * the key itself when no catalog entry exists, which is Phase 3's I-2 — loud beats silent —
   * and `04-UI-SPEC.md`'s E4 `partial` row says that key is shown "verbatim, in
   * `--wn-fg-muted-strong`". Detecting it is an identity comparison against the key that was
   * asked for, not a guess: `resolveText`'s tier-two return IS the base key, so a resolved
   * string can only equal it if a catalog deliberately maps a key to itself, which no catalog
   * in this project does and which would render identically anyway.
   *
   * @param {string} headingKey
   * @param {string} bodyKey
   * @returns {unknown}
   */
  renderNotice(headingKey, bodyKey) {
    const language = this.contentLanguage;
    const heading = resolveText(language, headingKey);
    const body = resolveText(language, bodyKey);
    return html`
      <div class="notice" part="notice">
        <p
          class="notice-heading ${heading === headingKey ? 'unresolved' : ''}"
          part="notice-heading"
        >
          ${heading}
        </p>
        <p class="notice-body ${body === bodyKey ? 'unresolved' : ''}" part="notice-body">
          ${body}
        </p>
      </div>
    `;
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
   * THE PREFERENCES ARE APPLIED AS CUSTOM-PROPERTY VALUES SET INSIDE THIS WIDGET'S OWN ROOT,
   * which is what makes them indistinguishable from a platform token at the point of use and
   * is why no second code path grows for them. Nothing here reads a media feature.
   *
   * IT PRODUCED DECLARATIONS BEFORE THERE WAS A STYLESHEET TO CONSUME THEM, deliberately. The
   * properties are the host's contract rather than the stylesheet's, so the widget accepted
   * and applied them from its first revision; the stylesheet then read values that
   * were already arriving, instead of arriving together with the code that first sets them
   * and making a failure of either look like a failure of both.
   *
   * ── WHAT THE CONTRAST BRANCH WRITES, AND WHY IT IS NOT ONE TOKEN ──
   *
   * The first revision of this method wrote a single `--wn-contrast: more` declaration. That
   * was WRONG, and it was wrong in the way a preference is usually wrong: it looked
   * implemented. No token by that name exists in `04-UI-SPEC.md`, no stylesheet anywhere in
   * this project reads one, and the design contract's `A-19` says something entirely
   * different — on `'more'` the widget sets the foreground to `#000000` against a `#ffffff`
   * surface (21:1) and RAISES the control boundary to the strong width. So a host that
   * pushed `contrast: 'more'` got a custom property nothing consumed, and a learner who had
   * asked their platform for higher contrast received exactly the ordinary rendering while
   * every layer above reported the preference as delivered. It is fixed here, on the same
   * three declarations the other two widgets write, because this is the revision in which a
   * stylesheet exists to read them and the defect became observable rather than latent.
   *
   * @returns {string}
   */
  preferenceDeclarations() {
    const declarations = [];
    if (this.reducedMotion === true) {
      // No motion in this widget is load-bearing — a learner who sees no transition at all
      // can do everything a learner who sees all of them can do — so zeroing the duration is
      // a complete answer rather than a partial one. There is one duration here rather than
      // the Flashcard's two: this widget animates no transform, so it needs no second token.
      declarations.push('--wn-motion-duration:0ms');
    }
    if (this.contrast === 'more') {
      declarations.push('--wn-fg:#000000');
      declarations.push('--wn-surface:#ffffff');
      declarations.push('--wn-border-width:var(--wn-border-width-strong,2px)');
    }
    return declarations.join(';');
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
   * Record the learner's choice, announce it, and report it.
   *
   * @param {string} id The chosen point's identifier — what travels.
   * @param {string} label The chosen point's label — what is announced, and never what travels.
   * @param {number} index
   * @param {number} total
   * @returns {void}
   */
  choosePoint(id, label, index, total) {
    // `attempt.started` once per attempt, on a learner action only, never on connection
    // (TELEMETRY-006, TELEMETRY-007; `./state`'s beginAttempt).
    beginAttempt(this, this.services, LOG_PREFIX);
    this.selectedId = id;
    this.recordResponse(id);
    this.reportProgress();
    // AFTER THE PROGRESS AND BEFORE THE WRITE, AND THE ORDER IS THE RECORD RATHER THAN
    // TASTE. A reader of the stream sees the attempt open, the response arrive, the
    // advancement reach one, and only then the statement that the result of record is
    // final — which is the sequence that actually happened. Emitting the result before
    // the progress would report a finished attempt whose advancement had not yet been
    // stated, and a consumer replaying the stream in order would see the two disagree.
    this.reportUnscoredResult();
    this.persist();
    this.announceSelection(label, index, total);
  }

  /**
   * Report the response, ungraded.
   *
   * **THIS WIDGET EMITS A RESPONSE AND NEVER A SCORED RESULT.** A rating has no correct
   * answer, so there is no number to report; the Flashcard reaches the same conclusion from
   * the other direction (`TELEMETRY-019`) and its `reportProgress` docstring carries the
   * argument in full.
   *
   * **AND HERE IS THE ARITHMETIC THAT MAKES THE ABSENCE LOAD-BEARING, WHICH IS A FINDING
   * RATHER THAN A PREFERENCE.** `complete` travels only on `result.scored`, and
   * `TELEMETRY-013` obliges that payload to carry a score — so a widget wanting to signal
   * that a survey was finished has only one shape available to it: `{score: 0, complete:
   * true}`. Follow that through `projectScored`: it writes `cmi.core.score.raw = "0"`, and
   * under `DEFAULT_PASS_THRESHOLD = 1` it writes `cmi.core.lesson_status = "failed"`. **A
   * respondent who answered a satisfaction survey would be recorded as having failed it.**
   * That is not a hypothetical: it is `packages/telemetry-scorm12/src/project.js:123-141`
   * read literally, and `test/adapter-projection.test.js` in this package asserts the
   * counterfactual so the reason survives without anyone having to trust this comment.
   *
   * The cost is accepted rather than hidden: this widget therefore has no way to signal
   * completion at all, which is a real gap in the neutral vocabulary rather than a defect in
   * this file. It is the third independent demand for a completion signal the vocabulary
   * cannot give — the Flashcard's from the progress side, this one's from the
   * no-correctness side — and it is what the specification minor on this gap is argued from.
   * (The full argument lives at `reportProgress`
   * below.)
   *
   * ═══ THE RESOLUTION, APPENDED BENEATH THE FINDING RATHER THAN REPLACING IT ═══
   *
   * **THE VOCABULARY NOW HAS THE MISSING SHAPE.** `spec/protocol/05-telemetry.md` §3.5
   * defines `result.unscored` — a result of record that is final and carries no score —
   * with an empty payload (`TELEMETRY-036`), an obligation to prefer it over a fabricated
   * `result.scored` (`TELEMETRY-037`), and a prohibition on emitting both within one
   * attempt (`TELEMETRY-038`). That text was written after a blocking checkpoint;
   * this widget emits it from `reportUnscoredResult` below.
   *
   * The finding above is left exactly as written. It is the record of how the gap was
   * found, and the sequence of three independent arrivals is the argument the specification
   * minor was made from — a reader has to be able to see the problem and the answer in one
   * place, in that order.
   *
   * @param {string} id The chosen point's identifier.
   * @returns {void}
   */
  recordResponse(id) {
    this.emitEvent({
      verb: 'item.responded',
      payload: {
        // Identifiers rather than labels, and no field for anything about the learner:
        // TELEMETRY-022 keeps identity on the host side and the event schema refuses a
        // name-shaped property outright. The form schema's `additionalProperties: false` is
        // the other half of that — a name-shaped property fails validation before it can
        // reach this line.
        itemId: String(readOwn(this.config, 'itemId')),
        // → the adapter's `likert`. Six of `ITEM_KIND_TO_TYPE`'s seven branches had never
        // been executed by anything in this repository; this is the first line that reaches
        // one of them.
        itemKind: 'rating',
        response: id,
        // NO `judgement`. A rating has no correctness, and `TELEMETRY-011` makes an omitted
        // judgement and an explicit `unjudged` the SAME FACT — the adapter's
        // JUDGEMENT_TO_RESULT resolves both to `neutral`. Omitting it is the smaller payload
        // and says exactly as much. Both spellings are asserted to land on `neutral` in
        // `test/adapter-projection.test.js`, because a widget author may legitimately write
        // either and a projection that handled only one would be a defect nobody would find.
        //
        // NO `weight`. TELEMETRY-012 permits one, and a single-item rating has nothing to
        // weigh against — an unnecessary field is a field somebody will read meaning into.
      },
    });
  }

  /**
   * Report advancement, and nothing else.
   *
   * A rating is one question, so its advancement has two values: nothing answered, and
   * answered. This is called only from the path where a learner has just chosen, so the
   * fraction is one. It is written as a literal rather than computed from a count of answered
   * items over a count of items, because there is exactly one item and a computation over it
   * would be arithmetic dressing up a constant — and the first person to generalise this
   * widget to several questions would inherit a formula that looked already correct.
   *
   * ── THIS WIDGET EMITS A RESPONSE AND PROGRESS AND NEVER A SCORED RESULT ──
   *
   * A rating has no correct answer. There is no number to report, so a `result.scored` here
   * would be a value this widget does not have and did not measure — invented at the only
   * point in the system where nothing downstream could tell it apart from one a learner
   * earned. `TELEMETRY-019` is the specification's own recommendation for a widget reporting
   * advancement through content that has no score, and the Flashcard reached the same
   * conclusion from the other direction; its `reportProgress` docstring carries that half of
   * the argument in full.
   *
   * ── AND HERE IS WHAT THAT COSTS, WHICH IS A FINDING RATHER THAN A DEFECT ──
   *
   * **THE COMPLETION FLAG TRAVELS ONLY ON A SCORED RESULT.** `TELEMETRY-013` obliges a
   * `result.scored` payload to carry `score`, a number between 0 and 1 inclusive, AND
   * `complete`, a boolean — the two are one payload and there is no shape carrying the second
   * without the first. `TELEMETRY-018` gives a `progress.changed` payload a `progress` number
   * and nothing else. So there is no way, anywhere in the four-verb vocabulary, to say "this
   * is finished" without also asserting a score. A widget that has no score and wants to
   * report completion has exactly one shape available to it: `{score: 0, complete: true}`.
   *
   * **FOLLOW THAT SHAPE THROUGH THE ONE REAL ADAPTER AND READ THE ARITHMETIC.** In
   * `packages/telemetry-scorm12/src/project.js`, `projectScored` computes `scaled` as the
   * score and `success` as `complete ? scaled >= passThreshold : undefined`, then writes
   * `cmi.core.score.raw` from `scaled` and `cmi.core.lesson_status` as passed when `success`
   * and failed otherwise. With `DEFAULT_PASS_THRESHOLD = 1`, `{score: 0, complete: true}`
   * therefore writes `cmi.core.score.raw = "0"` and `cmi.core.lesson_status = "failed"`.
   * **A LEARNER WHO ANSWERED A SATISFACTION SURVEY WOULD BE RECORDED IN A GRADEBOOK AS
   * HAVING FAILED IT.** That is not a hypothesis about a target system: it is this
   * repository's own code read literally, and `test/adapter-projection.test.js` in this
   * package drives it against a recording platform double and asserts the `"failed"` write,
   * so the reason survives without anybody having to trust this comment.
   *
   * **WHICH MEANS `WIDG-04`'S OWN TWO FINAL CLAUSES CANNOT BOTH HOLD.** It asks this widget
   * to report a completion without a score AND never to write a correctness value into a
   * gradebook. Under the vocabulary as written, doing the first is doing the second. The
   * requirement is not wrong about what it wants; the vocabulary has no way to express it.
   *
   * ── THE REGISTER THIS FINDING JOINS, AND WHY THREE IS THE EVIDENCE ──
   *
   * Flashcard reached this hole from the PROGRESS side: it follows `TELEMETRY-019` correctly,
   * reaches full progress, and can never signal completion, so a record-keeping adapter's
   * status stays incomplete permanently. This widget reaches it from the NO-CORRECTNESS side:
   * it has a completion to report and no score to attach to it. Short Answer will reach it
   * from the UNKNOWN-SCORE side: a response awaiting a human grader has a completion and a
   * score nobody yet knows. Three widgets, three routes, one missing concept. **That is the
   * evidence, and it is the argument the specification minor on this gap is made from** —
   * not this widget's inconvenience, which on its own would be a reason to change this widget.
   *
   * ── WHAT IS DELIBERATELY NOT BEING DONE ──
   *
   * `WIDG-04`'s requirement text is NOT rewritten to describe what was built. That option was
   * considered and rejected. Making a requirement describe its implementation is precisely the
   * failure the `WIDG-05` and `WIDG-06` wording was designed to prevent: a requirement that
   * has been edited to match the code can never again fail against it, and the gap it was
   * recording disappears without anybody deciding it should. The requirement stands as the
   * target, its two satisfiable clauses are discharged, and its completion clause is
   * discharged by the specification minor rather than by this file.
   *
   * A reader who deletes this docstring because it "documents a bug" is the reader it is
   * written for. It is not describing something to fix here. It is holding a finding open.
   *
   * ═══ THE RESOLUTION, APPENDED BENEATH THE FINDING RATHER THAN REPLACING IT ═══
   *
   * **THE FINDING IS CLOSED AND EVERY WORD OF IT ABOVE IS STILL TRUE OF THE FOUR-VERB
   * VOCABULARY IT WAS WRITTEN AGAINST.** There is now a fifth verb.
   * `spec/protocol/05-telemetry.md` §3.5 defines `result.unscored`: the result of record is
   * final and no score for it is derivable, and the event says so rather than supplying a
   * number. `TELEMETRY-036` makes its payload empty, `TELEMETRY-037` obliges a widget in
   * this position to emit it rather than `result.scored`, and `TELEMETRY-038` forbids
   * emitting both within one attempt. The specification carries the text; it is wired
   * into `reportUnscoredResult` below and into the conformance suite's
   * `assertUnscoredResult`, which grades all three identifiers.
   *
   * **WHICH MEANS `WIDG-04`'S TWO FINAL CLAUSES NOW BOTH HOLD**, and they hold without this
   * widget writing a score. It reports a completion — the verb is the completion — and it
   * still writes nothing into a gradebook. The section above says the two could not both
   * hold; that was a true statement about a vocabulary with four verbs, and the answer was
   * to change the vocabulary rather than to change either the requirement or this file's
   * behaviour.
   *
   * **AND `WIDG-04`'S TEXT IS STILL NOT REWRITTEN.** The paragraph above explains why, and
   * closing the gap does not retire the reason: a requirement edited to match its
   * implementation can never again fail against it. The deferral annotation in the project's
   * requirements register is amended to say the deferral is discharged, and is not
   * deleted, for the same reason this paragraph is appended and not substituted.
   *
   * @returns {void}
   */
  reportProgress() {
    this.emitEvent({
      verb: 'progress.changed',
      // NO `complete` KEY, and its absence is STILL correct after `result.unscored` arrived.
      // The event schema has no field for one, and TELEMETRY-036 declined to add one to the
      // new verb's payload for the same reason: a completion boolean whose false value meant
      // "there is a result of record, it has no score, and the work is not finished" would be
      // a second spelling of what this very event says under TELEMETRY-019. The completion
      // this widget could not state is stated by the VERB below, not by a field here.
      payload: { progress: 1 },
    });
  }

  /**
   * Say that the result of record is final and that there is no score for it.
   *
   * ── THIS IS THE RESOLUTION OF THE FINDING THE TWO DOCSTRINGS ABOVE HOLD OPEN ──
   *
   * `TELEMETRY-036` gives this event an empty payload, and the emptiness is the whole
   * message: there is no number, no completion flag, and no field an implementer could set
   * to nothing. `TELEMETRY-037` is what makes emitting it an obligation rather than an
   * option — a widget whose result of record is final and for which no score is derivable
   * must emit this rather than `result.scored`, which is exactly this widget's position and
   * has been since it was written.
   *
   * **WHAT THIS DOES NOT CHANGE, AND THE ARITHMETIC ABOVE IS WHY IT MUST NOT.** This widget
   * still emits no `result.scored` and still writes nothing into a gradebook. The shape the
   * old vocabulary forced — `{score: 0, complete: true}` — would have written
   * `cmi.core.score.raw = "0"` and `cmi.core.lesson_status = "failed"` through the one real
   * adapter, and `test/adapter-projection.test.js` still drives that counterfactual and
   * still asserts the `"failed"` write. The counterfactual is kept precisely BECAUSE the
   * gap is closed: an absence nobody can any longer explain is an absence somebody deletes.
   *
   * `TELEMETRY-038` forbids emitting both kinds of result within one attempt, and this
   * widget cannot: there is no `result.scored` emission anywhere in this file.
   *
   * EMITTED ON EVERY CHOICE, INCLUDING A CHANGED ONE, AND THAT IS NOT A DEFECT. Two of these
   * events assert the same thing, so §6's last-one-wins rule has nothing to arbitrate
   * between them and the no-de-duplication rule stays intact — `TELEMETRY-036`'s own
   * rationale settles this before anyone has to ask.
   *
   * @returns {void}
   */
  reportUnscoredResult() {
    this.emitEvent({
      verb: 'result.unscored',
      // EMPTY, AND `TELEMETRY-036` IS WHY. A `complete: true` here is the one edit that
      // looks like an improvement and is refused: its false value would duplicate what
      // `progress.changed` already says under `TELEMETRY-019`.
      payload: {},
    });
  }

  /**
   * Say what was chosen, once, through the host's region.
   *
   * ONE ANNOUNCEMENT, ONE CALL — and the requirement it satisfies is the HOST'S, which is
   * why the widget's obligation is worth stating separately. `A11Y-007` targets the host: it
   * must not write an announcement into the live region in the same task as the one before
   * it. A widget that made two calls for one choice would hand the host two announcements a
   * task apart to sequence, and the composed alternative — saying "recorded" and then "3 of
   * 5" — would either be spoken as two fragments or, if the host coalesced them, as one it
   * assembled in an order this widget never chose. So the position travels INSIDE the same
   * sentence, and the widget hands over one string.
   *
   * NO DEBOUNCE AND NO RATE LIMITER, AND THE ABSENCE IS DELIBERATE. Selection follows focus
   * in a native radio group, so a learner arrowing across a five-point scale produces four
   * announcements in quick succession, and coalescing them here is the obvious thing to
   * write. `A11Y-009` puts that on the HOST — it MAY drop or coalesce from a widget that
   * enqueues faster than the queue drains — because the host is the only party that can see
   * the whole queue. A widget that coalesced would be compensating for a service it is
   * forbidden to assume anything about, on the wrong side of the boundary, and every
   * assertion about announcement CONTENT would still pass. The count is what catches it, and
   * `test/browser/announcement.test.js` asserts one.
   *
   * FOCUS IS NOT MOVED HERE, WHICH IS WHAT MAKES `A11Y-008` A NON-QUESTION. That requirement
   * orders a pending focus move before a pending announcement; this widget never moves focus
   * on its own initiative, so there is never a move of its making to sequence against. The
   * platform has already put focus on the radio the learner operated, before this line runs.
   *
   * NOT DEPENDED ON. `01-element-contract.md` says a widget must not depend on announcement
   * delivery, and it does not here: the selected radio's own state is what a screen reader
   * reads back on the control itself, so a dropped announcement costs the learner the summary
   * and never the fact.
   *
   * @param {string} label
   * @param {number} index
   * @param {number} total
   * @returns {void}
   */
  announceSelection(label, index, total) {
    const services = this.services;
    if (services === undefined) return;

    const message = resolveText(this.contentLanguage, 'rating.announce.selected', {
      count: total,
      values: { label, n: index + 1, total },
    });

    try {
      services.announce(message);
    } catch (error) {
      console.warn(
        '[webnubs-rating] The host announce service threw rather than resolving a verdict; ' +
          'the selection was recorded and the announcement was dropped. ' +
          `This is a host defect (CHANNEL-015): ${error}`,
      );
    }
  }

  // ── Learner state ──────────────────────────────────────────────────────────────────────

  /**
   * Apply whatever the learner left behind, read once after the host and the content exist.
   *
   * A RESTORE IS NOT AN ATTEMPT, ANNOUNCES NOTHING, AND EMITS NOTHING. The learner sees the
   * point they chose and hears nothing, and `attempt.started` waits for them to do something.
   * This is the specification's own most-likely-mistake: an element is connected when it is
   * rendered, which happens on a reload and on any DOM move, so treating a restore as an
   * interaction inflates every attempt count in every report built on the stream — invisibly,
   * because nothing failed. The same argument rules out re-emitting the RESPONSE: a restored
   * answer was already reported when the learner gave it, and reporting it again would make
   * one survey response look like two.
   *
   * An unsuccessful read and a successful read that found nothing are the same outcome — no
   * prior answer — and both leave this element exactly as its constructor left it.
   *
   * @param {unknown} value
   * @returns {void}
   */
  applyStoredState(value) {
    // THE CODEC IS HANDED THE SCALE THAT EXISTS NOW, which is the only scale the question is
    // decidable against. Reading the identifiers off the configuration here rather than
    // letting the codec reach for them keeps the codec importing nothing.
    const known = pointsOf(this.config).map((point) => String(readOwn(point, 'id')));
    const result = decodeState(value, known);

    if (result.discarded === true) {
      // RENDER UNANSWERED, NOT REPAIRED. Nothing is written into `selectedId`, so a learner who
      // has not acted sees a question with nothing chosen — which is the visible failure this
      // widget prefers to the invisible one — and a learner who has acted keeps their choice.
      this.reportDiscard(result.reason);
      return;
    }

    // IT REFUSES TO LAND ON TOP OF A LIVE ANSWER. A read has a deadline, and a
    // learner who gave up waiting and chose a point must not have it replaced by the one they
    // chose last week — that is the widget overwriting the learner's work with the learner's
    // older work, which is a data loss wearing a helpful expression. It is worse here than a
    // stale render: `choosePoint` has already emitted `item.responded` and `result.unscored`
    // for the newer answer and `persist()` has already written it, and this path emits nothing
    // and writes nothing, so the record would keep the newer value while the screen showed the
    // older one — the learner and the report disagreeing, with no announcement and no warning.
    // `selectedId` being non-null IS "the learner has chosen", so this is one fact tested in
    // one place rather than a second flag that could disagree with it.
    //
    // Both siblings built from this template carry the same guard: `widgets/ordering` tests
    // `arrangement !== null` and `widgets/short-answer` tests `fieldTouched === true`.
    if (this.selectedId !== null) return;

    this.selectedId = result.value;
  }

  /**
   * Report a discarded record (STATE-006), with the reason attached.
   *
   * "Something was discarded" is a report nobody can act on. The discard itself is the
   * conformant behaviour rather than a fault; what the report buys is an answer to "the
   * learner says their answer vanished", which otherwise has two indistinguishable ones — the
   * record was corrupt, or the author edited the scale out from under them. The reason is
   * what tells those apart.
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
      `[webnubs-rating] Stored learner state was discarded (${reason}). ` +
        'The question is showing as unanswered.',
    );
  }

  /**
   * Write the learner's answer.
   *
   * THE RECORD, NOT A STRING. The write operation takes a JSON value and the host performs the
   * only encoding on the path; a widget that stringified first would produce a record every
   * participant measured differently and none of them measured what was stored.
   *
   * NOTHING VISIBLE CHANGES WHEN A WRITE FAILS. The learner chose the point they chose, and
   * only the saving of that fact failed; a widget that cleared the selection would misreport
   * which of the two happened. The telemetry event has already gone, which is the more
   * important record of the two — a survey response that reached the stream and not the store
   * is a saved answer as far as the report is concerned.
   *
   * @returns {void}
   */
  persist() {
    const services = this.services;
    if (services === undefined) return;
    if (typeof this.selectedId !== 'string' || this.selectedId === '') return;

    let record;
    try {
      record = encodeStateValue(this.selectedId);
    } catch (error) {
      // The codec throws on an identifier this widget could not have produced, which makes it
      // this widget's own programming error rather than a learner's Tuesday.
      console.error('[webnubs-rating] Could not encode learner state.', error);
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
      `[webnubs-rating] Learner state was not saved (${code}). ` +
        'The answer is unaffected; only the saving of it failed.',
    );
  }

  // ── After every render ─────────────────────────────────────────────────────────────────

  /**
   * @param {Map<string, unknown>} changed
   * @returns {void}
   */
  updated(changed) {
    super.updated(changed);
  }
}
