// The reference Short Answer widget's module: the three exports a host resolves, the element
// a learner types into, and the string resolver every display string goes through.
//
// WHAT THIS WIDGET IS FOR, IN THIS PROJECT'S TERMS. `text-entry` appears in the entire
// specification exactly once, inside `TELEMETRY-009`'s enumeration of item kinds. Nothing
// else specifies free-response behaviour anywhere, so this file is the first thing in the
// project to have an opinion about it — and the first to put a string the widget did not
// choose into a telemetry payload. Every widget before it emitted identifiers an author had
// written down: an option id, a card id, a scale point's id. This one emits whatever a person
// typed.
//
// ══ THE FINDING THIS FILE EXISTS TO STATE, WRITTEN HERE BECAUSE THIS IS THE FILE IT WOULD BE
//    VIOLATED IN ══
//
// ── (1) THE LEARNER'S OWN TEXT IS RENDERED AS TEXT AND NEVER AS MARKUP ──
//
// The Markdown tiers in this project exist for AUTHOR content. The author's prompt below goes
// through `parseBlock` and the closed-set renderer in `@webnubs/markdown-lit`, and that is
// correct. The learner's answer goes through a Lit TEXT BINDING and through nothing else — in
// the field, in the confirmation region, and in any announcement string.
//
// Routing a learner's string through a parser would be a category error even though raw markup
// cannot reach a parsed tree: `htmlFlow` and `htmlText` are disabled at the micromark
// TOKENIZER, so no markup node can be constructed rather than being constructed and stripped.
// That is a stronger guarantee than sanitising and it is not the guarantee that matters here.
// The shortest path to a defect on this widget is echoing a learner's input OUTSIDE that
// pipeline — a template that interpolates it into an attribute, a diagnostic that builds a
// string, a "preview" that reaches for a markup directive to make the answer look nicer. The
// prohibition is therefore stated next to the code rather than only in a review checklist, and
// the enforcement is three-layered and deliberately redundant: `eslint-plugin-lit` bans the
// markup directives as an installable rule that ships to third parties; a comment-stripped
// scan of this source names five markup sinks; and a browser test drives an answer containing
// angle brackets and an ampersand and asserts the characters arrive as TEXT CONTENT with no
// element created from them.
//
// ── (2) `TELEMETRY-022` IS AN INTENT TEST, AND THIS IS THE FIRST WIDGET THAT CANNOT SATISFY
//        IT STRUCTURALLY ──
//
// `TELEMETRY-022` forbids a widget-emitted payload carrying learner-identifying data,
// "including ... any free-text property INTENDED to carry one". The MCQ, the Flashcard and the
// Rating satisfy that clause by construction: every string they emit is an author-supplied
// identifier, so there is no property a name could arrive in. This widget's `response` is the
// first payload property in the project whose contents the widget does not choose, and a
// learner who answers "Who wrote this?" with their own name has put identity into the neutral
// stream through a property not intended to carry one.
//
// THAT IS A FINDING AND NOT A VIOLATION, and the distinction is the requirement's own word.
// The property is not intended to carry identity; a learner may nonetheless put it there, and
// no widget can prevent that without refusing to be a free-text field. What follows from it is
// operational rather than corrective: the host now has a SECOND, UNANNOUNCED SOURCE of learner
// identity in a stream whose whole design assumes there is none, and `TELEMETRY-023` keeps the
// joining of identity to events on the host side precisely because the host is the party with
// a relationship to the learner. A deployment that treats the neutral stream as
// identity-free — because three widgets made that true — is treating this one wrongly. Nothing
// in this module can fix that; publishing the finding here is what stops it being discovered
// by an auditor instead.
//
// The mechanical half of `TELEMETRY-023`'s rationale still holds and is worth naming so it is
// not read as covering this: the event schema sets `additionalProperties: false` in every
// branch, so a payload carrying an EXTRA name-shaped property fails validation rather than
// travelling. That stops a widget adding a `learnerName` field. It does nothing about a name
// typed into the field the payload is supposed to have.
//
// ── WHAT IS ABSENT, STATED SO THE ABSENCES ARE NOT READ AS OVERSIGHTS ──
//
// NO ANSWER KEY AND NO GRADING. This widget records what the learner wrote and judges nothing,
// so `judgement` is OMITTED from every event it emits — `TELEMETRY-011`'s ungraded path as the
// normal case rather than as an edge. The full argument, including why a regular-expression
// answer key is unavailable in the form schema at all, is in `form-schema.json`'s `$comment`
// where an author-facing decision belongs.
//
// NO SCORED RESULT IS EMITTED FROM THIS WIDGET, HERE OR EVER, AND THE ABSENCE IS THE WHOLE
// POINT OF THE WIDGET. A short answer is the item kind whose score genuinely is not
// machine-derivable. This project's telemetry vocabulary has no way to say "the learner
// answered and nobody has marked it yet": `TELEMETRY-013` binds completion to a payload that
// also carries a score, and the SCORM 1.2 projection turns a zero-with-completion into
// `lesson_status: failed`, so the only available spelling of "finished but unmarked" records
// the learner as having failed. Inventing a local representation for that here would foreclose
// the finding rather than resolve it; the specification minor on this gap is where it is
// settled, and this file is deliberately still open on it.
//
// NO PROGRESS EVENT, FOR THE SAME REASON AND WORTH SEPARATING FROM IT. The Rating reports
// `progress.changed` with a value of 1 when a point is chosen, which is honest there: a rating
// is finished when it is answered. Reporting the same thing here would assert that the item is
// COMPLETE, and whether an unmarked free-text attempt is complete is exactly the question
// above. Emitting a progress value would be answering it silently, in a field nobody reviewed
// as an answer.
//
// THIS MODULE REGISTERS NOTHING. There is no element registration in it and there must not be.
// `MODULE-019` makes the resolved tag name host-determined — a host appends a discriminator
// derived from the pinned module URL — so a module that registered itself would both take a
// name that is not its to take and make the host's discriminator unreachable. What is exported
// below is a SUGGESTION.
//
// THE SHADOW ROOT IS OPEN, AND IT IS NEVER RE-DECLARED HERE. The base states the mode
// explicitly (`MODULE-020`) because axe-core cannot traverse a closed root at all — so a
// closed one does not merely fail the automated accessibility tier, it makes the tier
// structurally impossible to run, and a requirement that cannot be evaluated reports
// `cantTell` rather than a violation. Restating the option, even at the same value, would put
// a second place for it to be changed from.
//
// NO LIVE REGION IS CREATED HERE AND NONE MAY BE (`A11Y-005`), including through a role that
// carries implicit live semantics. The host owns the single page-wide region and the
// announcement service is how a widget reaches it. THIS WIDGET HAS TWO SURFACES THAT INVITE
// THE VIOLATION AND BOTH ARE BELOW: the confirmation of a recorded answer, and the refusal of
// an empty submission. A `role="status"` on either is the single most natural way to make a
// screen reader speak them, it works perfectly on the page it is tested on, and it is a
// conformance violation — two live regions on a page is two readers racing to speak, and the
// one the host owns is the one that sequences correctly. Both go through the granted
// announcement service and nowhere else.
//
// NO KEYBOARD MODULE, AND ITS ABSENCE IS A DECISION RATHER THAN A GAP. The MCQ owns
// `keys-single.js` because it renders selection roles on elements the platform does not treat
// as such. This widget's control is a native text input inside a native form: caret movement,
// selection, composition for an input-method editor, and implicit submission on Enter are all
// the platform's, in every engine, with no code here to review or to get wrong. The Rating
// reached the same conclusion by a different route and the reasoning is not transferable
// between them — a native radio GROUP supplies a roving tab stop, which is a group behaviour;
// a single text field has no group.
//
// No preference is read from this widget's environment: not reduced motion, not contrast, not
// the document's language. `A11Y-011` puts that obligation on the host and `A11Y-012` forbids
// the widget doing it, because in an embedded deployment the widget's environment is not the
// learner's environment. All of them arrive as pushed properties.
//
// No markup string is formed at any point, by this module, from any source — author or
// learner. The forms that would break that are enumerated once, in `packages/eslint-config`'s
// ban list, which lints this package and ships to third parties as an installable rule.
//
// No display-string literal appears below. Every string a learner reads resolves through the
// catalog, and a literal is the single easiest thing to add here by accident, because it is
// what typing the words does.
//
// No decorators, no TypeScript, no class field that needs a transform. `static properties` in
// plain JS, exactly as `@webnubs/widget-base`'s own base class does it: a decorator here would
// make this repository's compiler settings a de facto prerequisite for copying this file,
// which would make our toolchain a dependency of conformance.
//
// No dynamic import anywhere in this package. It emits a code-split chunk referenced by a
// RELATIVE specifier, relative specifiers do not resolve from a blob URL (this was
// measured), and the widget therefore renders in development and goes blank in a
// real deployment.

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
 * THE `webnubs-` PREFIX IS RESERVED TO THIS PROJECT (MODULE-013) and this widget is published
 * by it. A third party copying this file must change the PREFIX and not merely the noun —
 * `acme-short-answer`, not `webnubs-text-entry`. MODULE-012 requires a vendor prefix and this
 * one is not available to borrow.
 *
 * MODULE-019 is why nothing may depend on the name a host ends up registering: the resolved
 * tag name is host-determined and content, style selectors and conformance assertions must
 * never reference it. What is exported here is a SUGGESTION.
 */
export const suggestedTagName = 'webnubs-short-answer';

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
 * time, is still refused on the strength of what this module says about itself before any of
 * its code has run.
 *
 * ── ALL FOUR ARE NOW EXERCISED, AND THE OVERSTATEMENT THAT STOOD HERE IS DISCHARGED ──
 *
 * Until the state codec arrived this array declared `readState` and `writeState` ahead of any code that
 * called them, and said so: an install-time record asking an administrator to approve two
 * capabilities the module did not yet use. That was a deliberate overstatement, taken because
 * a capability array that GROWS mid-unit changes the shape of a record an administrator has
 * already approved, and the growth would have landed in a plan whose own text never mentioned
 * capabilities — after which the widget would silently fail to persist anything, which is the
 * failure mode `STATE-006` exists to make loud.
 *
 * THE OVERSTATEMENT IS NOW RESOLVED RATHER THAN STILL ACCEPTED. `restoreState` calls
 * `readState` and `persist` calls `writeState`, both below, so every member of this array names
 * a service this module actually uses. The previous wording is left described rather than
 * simply deleted, because "these four were always used" and "two of these were promised and are
 * now delivered" are different facts about what an administrator approved and when.
 *
 * Two members of the closed service surface are deliberately absent: preferences are pushed to
 * a widget and `focus()` is mandatory under FOCUS-001, so neither is declinable by a widget or
 * refusable by a host, and listing them would suggest otherwise.
 */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** The locale used when the host has pushed none. */
/** This widget's console prefix, on every diagnostic line it or the runtime writes for it. */
const LOG_PREFIX = '[webnubs-short-answer]';

const DEFAULT_LOCALE = 'en';

/**
 * The item kind this widget reports (TELEMETRY-009).
 *
 * NAMED AS A CONSTANT RATHER THAN WRITTEN INTO THE PAYLOAD LITERAL, because it is the one
 * string in this file that another package's table is keyed on: `ITEM_KIND_TO_TYPE` in
 * `packages/telemetry-scorm12` maps it to `fill-in`, which is what reaches
 * `cmi.interactions.n.type`. A typo here would not fail anything in this package — it would
 * produce a valid-looking event that the adapter maps to nothing.
 */
const ITEM_KIND = 'text-entry';

/**
 * The schemes an address may carry before this widget will emit it (TEXT-009, TEXT-010).
 *
 * MEMBERSHIP OF THE FULLY DECODED SCHEME, NEVER A SEARCH FOR A FORBIDDEN ONE. A denylist of
 * schemes is a list somebody has to keep complete; a two-member allowlist is a list that is
 * complete by construction.
 *
 * This widget has no asset field, so the only address that can reach the policy is a link an
 * author wrote inside the prompt. That is a small surface and it is not a reason to omit the
 * policy: a prompt is a block Markdown field, block Markdown has links, and a renderer handed
 * no URL policy applies none.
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
 * are already written in full, `shortAnswer.`-namespaced.
 */
const resolveCatalogText = createTextResolver({ catalogs: { en }, defaultLocale: DEFAULT_LOCALE });

/**
 * Resolve one display string: the catalog entry for the host-pushed content language, with
 * `Intl.PluralRules` categories and `{name}` substitution, or the key itself verbatim, never
 * English and never blank (FORM-033, FORM-034). `@webnubs/widget-base/text` carries the
 * reasoning; this export is kept so the module's surface is unchanged.
 *
 * NO CALL IN THIS MODULE PASSES A VALUE TO INTERPOLATE, AND THAT IS A DECISION. The Rating
 * puts an author's scale-point label inside a translated announcement, on the ground that the
 * label has no second translated fragment to disagree with. That argument would carry here —
 * a learner's answer is even less translatable — and it is declined anyway: the only string
 * available to interpolate is the one on the page whose contents this widget did not choose,
 * and a module that never composes a sentence around it has one fewer place for it to be
 * treated as anything other than text.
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
 * Whether a submitted value is an answer at all.
 *
 * TRIMMED FOR THE TEST AND NEVER FOR THE VALUE. Whitespace alone is not an answer, so the
 * emptiness question is asked of the trimmed string — but what is recorded and emitted is the
 * ORIGINAL, spaces included, because the payload's job is to say what the learner typed and
 * not what a tidier version of it would have been. The two are separated here so that a future
 * change to one cannot silently become a change to the other.
 *
 * @param {string} value
 * @returns {boolean}
 */
function isAnswer(value) {
  return typeof value === 'string' && value.trim() !== '';
}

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

  static properties = {
    config: { attribute: false },
    contentLanguage: { attribute: false },
    reducedMotion: { attribute: false },
    contrast: { attribute: false },
    contentInstanceId: { attribute: false },
    widgetId: { attribute: false },
    recorded: { state: true },
    needsAnswer: { state: true },
  };

  constructor() {
    super();
    this.config = null;
    this.contentLanguage = DEFAULT_LOCALE;
    this.reducedMotion = false;
    this.contrast = 'normal';
    this.contentInstanceId = undefined;
    this.widgetId = undefined;
    this.recorded = null;
    this.needsAnswer = false;
    this.configGate = createConfigGate(validate);
    this.attemptUnderway = false;

    // Every service call this element issues is made under this signal, so disconnecting
    // settles all of them without the host's cooperation (LIFECYCLE-014).
    this.calls = new AbortController();

    // The stored record, read once when the host and a usable configuration both exist, and
    // read again after a move cut the read short (F-87). Own field rather than reactive state:
    // it guards a side effect and is never rendered.
    this.restore = createRestore(this, {
      ready: () => this.services !== undefined && this.hasConfig() && this.isValidConfig(),
      apply: (value) => this.applyStoredState(value),
    });
    this.addController(this.restore);

    // Whether the learner has touched the field. Read by the restore path, which must not
    // overwrite live typing with a record that arrived late. See `applyRestoredDraft`.
    this.fieldTouched = false;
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

    // The base closes the connection, which aborts its lifetime signal and settles every call
    // issued under it. Called after, and not elided: `ReactiveElement` disconnects its own
    // controllers here.
    super.disconnectedCallback();
  }

  /**
   * The state key this widget reads and writes under (CHANNEL-018).
   *
   * THE TUPLE RATHER THAN EITHER HALF. A widget-only key would make one learner's draft answer
   * to a copied question appear under every other copy of it on the page.
   *
   * @returns {{contentInstanceId: string, widgetId: string}}
   */
  get stateScope() {
    return { contentInstanceId: this.contentInstanceId, widgetId: this.widgetId };
  }

  /**
   * The schema verdict for the current configuration, computed once per configuration.
   *
   * THE VERDICT IS TAKEN WHOLE, WITH NO EXCEPTED KEYWORD. The Flashcard carves out `asset-ref`
   * because it has an asset field whose resolution is the host's; this widget has two string
   * fields and no such carve-out is possible, so its absence is not a difference in policy.
   *
   * @returns {boolean}
   */
  isValidConfig() {
    return this.configGate(this.config, formSchema);
  }

  /** @returns {boolean} */
  hasConfig() {
    return this.config !== null && this.config !== undefined;
  }

  /**
   * The three states this widget renders.
   *
   * NO CONFIGURATION IS NOT AN ERROR, AND THE DISTINCTION IS LOAD-BEARING. `LIFECYCLE-023`
   * makes the configuration a property a host SETS after upgrade, so there is a window in
   * which the element has upgraded and the property has not been written. Rendering the error
   * notice there would accuse a host of publishing broken content for the crime of setting a
   * property on the next line, and the accusation would be visible to a learner.
   *
   * AN INVALID CONFIGURATION RENDERS THE NOTICE AND NOTHING OPERABLE. That is sharper here
   * than on any earlier widget: a field rendered beside a notice is a field a learner will
   * type into, and what they typed would be recorded against a question nobody published.
   *
   * @returns {unknown}
   */
  renderWidget() {
    if (!this.hasConfig()) return this.wrap(nothing);
    if (!this.isValidConfig()) {
      return this.wrap(this.renderNotice('shortAnswer.error.heading', 'shortAnswer.error.body'));
    }
    return this.wrap(this.renderQuestion());
  }

  /**
   * The question, the field, and whatever the last submission produced.
   *
   * A `form` RATHER THAN A BUTTON WITH A CLICK HANDLER, AND THE PLATFORM BEHAVIOUR IT BUYS IS
   * THE REASON. Implicit submission — pressing Enter in a single-line field — is what a person
   * does with a text box, it is supplied by every engine, and re-implementing it with a key
   * handler would be a third keyboard module written to reproduce something already present.
   * The submit event is not composed, so it does not escape the shadow root; the default is
   * prevented all the same, because a form with no action in a document that does have one is
   * a navigation waiting for a deployment to supply it.
   *
   * The identifiers below are FIXED rather than generated, and they are same-root rather than
   * cross-root. `A11Y-001` bans an IDREF crossing a shadow boundary and does not ban
   * association inside one; a shadow root is its own identifier scope, so two instances of this
   * element on a page do not collide and no uniquifier is needed. `A11Y-003` is satisfied
   * because both referenced elements are rendered by this module into its own root.
   *
   * @returns {unknown}
   */
  renderQuestion() {
    return html`
      <div class="prompt" part="prompt" id="question">
        ${this.renderPrompt(readOwn(this.config, 'prompt'))}
      </div>
      <form class="entry" part="entry" @submit=${(event) => this.onSubmit(event)}>
        <label class="field-label" part="field-label" for="answer">
          ${resolveText(this.contentLanguage, 'shortAnswer.field.label')}
        </label>
        <input
          class="field"
          part="field"
          id="answer"
          type="text"
          autocomplete="off"
          aria-describedby="question"
          @input=${() => this.onInput()}
        />
        <button class="submit" part="submit" type="submit">
          ${resolveText(this.contentLanguage, 'shortAnswer.submit.label')}
        </button>
      </form>
      ${this.renderHint()} ${this.renderRecorded()}
    `;
  }

  /**
   * The author's question, through the Markdown tier.
   *
   * THIS IS THE ONLY MARKDOWN PATH IN THIS MODULE AND THE ONLY STRING ALLOWED ON IT. The value
   * is the author's, it arrived through a validated configuration, and raw markup cannot reach
   * the tree because it is disabled at the tokenizer. The learner's answer never comes here.
   *
   * @param {unknown} value
   * @returns {unknown}
   */
  renderPrompt(value) {
    const source = typeof value === 'string' ? value : '';
    return renderMarkdown(parseBlock(source), { urlPolicy: isPermittedUrl });
  }

  /**
   * The refusal of an empty submission.
   *
   * RENDERED ONLY AFTER ONE HAS HAPPENED, never as a hint sitting under an untouched field. A
   * message telling a learner what they have done wrong before they have done anything is a
   * page that opens by complaining.
   *
   * NOT A LIVE REGION AND NOT A ROLE THAT IMPLIES ONE (`A11Y-005`). The same sentence goes to
   * the host's announcement service at the moment the refusal happens, which is what makes it
   * reach a screen-reader user without this widget owning a region.
   *
   * @returns {unknown}
   */
  renderHint() {
    if (this.needsAnswer !== true) return nothing;
    const key = 'shortAnswer.needsAnswer';
    const text = resolveText(this.contentLanguage, key);
    return html`
      <p class="hint ${text === key ? 'unresolved' : ''}" part="hint">${text}</p>
    `;
  }

  /**
   * The confirmation of what was recorded — the one surface where the learner's own string is
   * rendered back onto the page.
   *
   * `${this.recorded}` IS A LIT TEXT BINDING AND THAT IS THE WHOLE SECURITY PROPERTY OF THIS
   * METHOD. Lit inserts a child text node; it does not parse, and the characters `<`, `>` and
   * `&` arrive as characters rather than as the start of anything. There is no Markdown call
   * on this path, no markup directive, and no assignment of a markup property — see this
   * module's header for why the prohibition is written down rather than assumed, and
   * `test/browser/element.test.js` for the case that drives it with angle brackets and asserts
   * the rendered tree.
   *
   * THE REGION EXISTS RATHER THAN THE WIDGET SILENTLY ACCEPTING THE ANSWER. A learner who
   * cannot see that their answer was taken types it again, and `TELEMETRY-025` forbids a host
   * de-duplicating the second one away — so the cost of an invisible confirmation is paid in
   * the report rather than absorbed.
   *
   * @returns {unknown}
   */
  renderRecorded() {
    if (typeof this.recorded !== 'string') return nothing;
    const key = 'shortAnswer.recorded.heading';
    const heading = resolveText(this.contentLanguage, key);
    return html`
      <div class="recorded" part="recorded">
        <p class="recorded-heading ${heading === key ? 'unresolved' : ''}" part="recorded-heading">
          ${heading}
        </p>
        <p class="recorded-answer" part="recorded-answer">${this.recorded}</p>
      </div>
    `;
  }

  /**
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
   * The widget's own root region, present in every state including the unconfigured one.
   *
   * A widget that rendered literally nothing before its configuration arrived would apply the
   * content language only on the render AFTER it landed, and the first paint of the author's
   * prompt would be read with the surrounding interface's phonetics.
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
   * The host's pushed preferences, as custom-property values inside this widget's own root
   * (A-18, A-19).
   *
   * SET AS TOKENS RATHER THAN SWITCHED ON IN THE STYLESHEET, so a pushed preference and a
   * platform-supplied token are indistinguishable at the point of use and no second code path
   * grows for one of them. The three declarations for `more` contrast are the contract's own:
   * `--wn-fg` to black and `--wn-surface` to white is 21:1, and the control boundary rises to
   * the strong width. There is no `--wn-contrast` token in this design system and setting one
   * would be inventing a name no stylesheet reads.
   *
   * @returns {string}
   */
  preferenceDeclarations() {
    const declarations = [];
    if (this.reducedMotion === true) {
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
   * Say one thing through the host's single live region (A11Y-005, A11Y-007).
   *
   * ONE CALL, ONE STRING, and never two in one task. A widget that announced a confirmation
   * and then a detail would produce a single mutation of the accessibility tree, and the first
   * of the two would never be spoken.
   *
   * @param {string} key
   */
  announceMessage(key) {
    const services = this.services;
    if (services === undefined) return;
    try {
      services.announce(resolveText(this.contentLanguage, key));
    } catch (error) {
      console.warn(
        '[webnubs-short-answer] The host announce service threw rather than resolving a ' +
          'verdict; the interaction completed and the announcement was dropped. ' +
          `This is a host defect (CHANNEL-015): ${error}`,
      );
    }
  }

  /**
   * The learner is typing.
   *
   * The refusal clears here rather than on the next submission, because a message saying an
   * answer is needed, sitting under a field that now has one, is a message that is no longer
   * true.
   *
   * THE DRAFT IS PERSISTED ON EVERY KEYSTROKE, AND THE ALTERNATIVE WAS REFUSED RATHER THAN
   * NOT CONSIDERED. Every earlier widget in this line writes on a discrete choice, so "write
   * when it changes" and "write once" are the same instruction there. Typing is continuous, so
   * this is the first widget where a write policy is a decision.
   *
   * A DEBOUNCE IS THE OBVIOUS THING TO WRITE AND IT IS NOT WRITTEN. What it would buy is fewer
   * calls, which is the HOST'S cost. What it would spend is a window — of whatever length
   * somebody picked — in which the learner's most recent words are not saved, which is the
   * LEARNER'S work. A tab closed inside that window loses the sentence they were in the middle
   * of, which is exactly the loss the record exists to prevent, and it would be invisible:
   * every assertion about the draft surviving a remount still passes, because a test remounts
   * after the timer has fired. `A11Y-009` already establishes the shape of this argument on the
   * announcement queue — a service's own load is the service's to manage, and a widget
   * compensating for it on the wrong side of the boundary is a widget guessing at a cost it
   * cannot see. The host may coalesce writes; it is the only party that can see how many
   * widgets are writing.
   *
   * ORDERING IS THE HOST'S TOO, AND IS NOT PAPERED OVER HERE. Writes are ISSUED in keystroke
   * order, each carrying the whole current draft rather than a delta, so there is no
   * accumulated state to corrupt — the worst an out-of-order commit can do is store a slightly
   * older complete draft, which the next keystroke replaces. A widget cannot serialise a store
   * it does not own, and inventing a sequence number here would be a second ordering scheme
   * disagreeing with the host's.
   */
  onInput() {
    beginAttempt(this, this.services, LOG_PREFIX);
    this.fieldTouched = true;
    if (this.needsAnswer === true) this.needsAnswer = false;
    this.persist();
  }

  /**
   * The learner submitted.
   *
   * THE VALUE IS READ FROM THE LIVE CONTROL RATHER THAN FROM A PROPERTY MIRRORED ON EVERY
   * KEYSTROKE. A controlled field is a second copy of what the learner typed, kept in step by
   * this module, and every re-render is an opportunity for it to disagree with the box — which
   * on this widget would mean recording something other than what is on screen. The control is
   * the record until the moment of submission, and then the submitted string is copied once.
   *
   * @param {SubmitEvent} event
   */
  onSubmit(event) {
    // A form with no action in a document that has one would navigate. Prevented before
    // anything else, so an early return below cannot leave the default standing.
    event.preventDefault();

    const field = this.renderRoot.querySelector('input.field');
    const value = typeof field?.value === 'string' ? field.value : '';

    if (!isAnswer(value)) {
      // NOTHING IS RECORDED AND THE BUTTON IS NOT DISABLED. UI-SPEC E4: a disabled control
      // cannot take focus and announces nothing about why it is unavailable, which is the
      // standard way a learner using a screen reader gets stuck. The refusal is a sentence
      // instead, shown and spoken.
      this.needsAnswer = true;
      this.announceMessage('shortAnswer.needsAnswer');
      return;
    }

    this.needsAnswer = false;
    beginAttempt(this, this.services, LOG_PREFIX);
    this.recorded = value;
    this.recordResponse(value);
    // AFTER THE RESPONSE, BECAUSE THE ATTEMPT IS OVER ONLY ONCE THE ANSWER IS IN IT. A
    // reader replaying this stream in order sees the attempt open, the answer arrive, and
    // then the statement that the result of record is final and has no score — which is
    // the sequence that happened. See `reportUnscoredResult`.
    this.reportUnscoredResult();
    this.announceMessage('shortAnswer.announce.recorded');
  }

  /**
   * Report the learner's answer to the neutral stream (TELEMETRY-008, TELEMETRY-009).
   *
   * `judgement` IS ABSENT RATHER THAN SET TO `unjudged`, AND THE CHOICE BETWEEN THOSE TWO
   * SPELLINGS IS `TELEMETRY-011`'S OWN — it permits either for a response the widget has not
   * graded. Omission is taken because this widget does not grade ANY response, ever, so a key
   * present on every event to say the same thing on every event carries no information and
   * invites a reader to look for the case where it says something else.
   *
   * NO `weight`. `TELEMETRY-012` permits one; a single-item widget has nothing to weigh
   * against, and an unnecessary field is a field somebody will read meaning into.
   *
   * NO SCORED RESULT AND NO PROGRESS VALUE, for the reason set out in this module's header:
   * whether an unmarked free-text attempt can be represented as finished at all is the question
   * the specification minor on this gap settles, and answering it here in a payload field would
   * be answering it where nobody reviewed it as an answer.
   *
   * `response` IS THE LEARNER'S STRING EXACTLY AS TYPED. Not trimmed, not normalised, not
   * case-folded, not shortened. Every one of those is a change to the datum this widget exists
   * to collect, and none of them is reversible downstream.
   *
   * ═══ THE FINDING THIS WIDGET WAS BUILT TO PRODUCE ═══
   *
   * ── WHAT THIS WIDGET KNOWS, AND THE ONE THING IT CANNOT ──
   *
   * A short answer's correctness is frequently not machine-derivable. That is not a shortfall
   * in this implementation and it is not a feature somebody has yet to add: it is what the
   * item kind is. A learner writes a sentence, and whether the sentence is right is a judgement
   * a person makes, sometimes days later, sometimes never. Every other widget in this
   * repository can compute its own verdict at the instant of the interaction. This one cannot,
   * ever, and a version of it that could would be a different widget.
   *
   * ── THE ITEM HAS SOMEWHERE TO GO. THE ATTEMPT DOES NOT ──
   *
   * `TELEMETRY-011` covers the item, and it covers it well: a widget emitting `item.responded`
   * for a response it has not graded may omit `judgement` or set it to `unjudged`, and its
   * rationale says exactly why that spelling exists — so that "the learner answered and nothing
   * graded it" is representable without a null convention invented locally by each widget. The
   * event emitted below is fully conformant and says a true thing.
   *
   * The ATTEMPT has nowhere to go, and the seam is precisely there. `TELEMETRY-013` obliges
   * every `result.scored` payload to carry `score`, a number between 0 and 1 inclusive, AND
   * `complete`, a boolean — one payload, and no shape in the vocabulary carries the second
   * without the first. `TELEMETRY-029` forbids a host synthesising a `result.scored` for an
   * attempt in which the widget emitted none, and it is right to: a host that manufactures the
   * missing event to be helpful has invented learner activity. So a widget holding a response
   * that needs a human grader has exactly two moves available, and there is no third:
   *
   *   1. EMIT A NUMBER IT DOES NOT KNOW. The only shape available for "this is finished" is
   *      `{score: 0, complete: true}`. Follow it through the one real adapter in this
   *      repository — `packages/telemetry-scorm12/src/project.js` — and under
   *      `DEFAULT_PASS_THRESHOLD = 1` it writes `cmi.core.score.raw = "0"` and
   *      `cmi.core.lesson_status = "failed"`. A learner whose essay nobody has read yet would
   *      be recorded as having failed it. `widgets/rating/test/adapter-projection.test.js`
   *      drives that counterfactual against a platform double and asserts the `"failed"`
   *      write, so this is measured rather than argued.
   *
   *   2. EMIT NOTHING, which is what this widget does, and leave the attempt unscored
   *      PERMANENTLY. There is no later verb that could resolve it. A grader who marks the
   *      answer next week has no way to put their verdict into this stream at all, because the
   *      stream has no way to say that a result was pending and has now been determined.
   *
   * The second is chosen because the first is a lie and the second is a gap, and a gap can be
   * closed later by a specification while a lie cannot be recalled from a gradebook. But the
   * cost is real and is not being hidden: this widget's records are complete about what the
   * learner did and permanently silent about whether it was any good.
   *
   * ── THREE WIDGETS, THREE ROUTES, ONE MISSING CONCEPT ──
   *
   * This is the THIRD independent arrival at the same hole, and the three routes are what make
   * it an argument about the vocabulary rather than a complaint about a widget.
   *
   *   - `widgets/flashcard/src/index.js` reached it from the PROGRESS side. It follows
   *     `TELEMETRY-019` correctly, reports advancement through content that has no score,
   *     reaches full progress — and can never signal completion, so a record-keeping adapter's
   *     status stays incomplete forever.
   *
   *   - `widgets/rating/src/index.js` reached it from the NO-CORRECTNESS side. A survey has a
   *     completion to report and no score to attach to it, and the only shape that carries the
   *     completion also asserts a mark the respondent never earned.
   *
   *   - This file reaches it from the UNKNOWN-SCORE side. There IS a score here, eventually;
   *     it is simply not known yet, and nothing in the vocabulary distinguishes "not yet
   *     determined" from "determined to be nothing".
   *
   * Two widgets reaching a missing concept is evidence. Three, built in sequence by different
   * plans against different item kinds, each of which would have preferred not to find it, is
   * the argument — and it is the argument the specification minor is made from, not this
   * widget's inconvenience, which on its own would be a reason to change this widget.
   *
   * ── WHAT THE SPECIFICATION ALREADY OFFERS, AND WHY IT SETTLES NOTHING ──
   *
   * §9's namespaced extension envelope is the supported way to carry this in the meantime.
   * `TELEMETRY-032` puts anything this specification does not define into `extensions` under a
   * namespace owned by whoever defined it, and `TELEMETRY-033` forbids putting it anywhere
   * else. That is deliberately LESS CONVENIENT than a verb of one's own, which is the point of
   * an envelope: the inconvenience is what stops a private field becoming a de facto standard
   * by accident.
   *
   * It is a stopgap and not a representation, and `TELEMETRY-034` is why. An adapter MUST drop
   * an `extensions` entry whose namespace has not been registered with it. So on any deployment
   * where somebody has not gone and configured the record-keeping adapter to expect this exact
   * namespace — which is every deployment, on the day the content is published — the fact would
   * be dropped before it reached the adapter at all. A representation everybody has to opt into
   * separately, per adapter, is not a representation the content can rely on.
   *
   * ── THE SYMMETRY WORTH STATING, BECAUSE THE MODEL ALREADY MADE HALF THIS MOVE ──
   *
   * `TELEMETRY-014` obliges a host to treat `score` and `complete` as independent dimensions
   * and `TELEMETRY-015` forbids collapsing them into a single status value anywhere in the
   * neutral stream — with a rationale enumerating all four combinations and insisting each is
   * a different fact. That reasoning is exactly the reasoning this finding needs, applied once
   * already and to the right kind of thing. The gap is that the model stopped at two
   * dimensions: whether a result has been DETERMINED is independent of what the result is and
   * of whether the work is finished, in precisely the same way and for precisely the same
   * reason, and there is no axis for it.
   *
   * ── WHAT IS DELIBERATELY NOT BEING DONE HERE ──
   *
   * NO REPRESENTATION IS INVENTED IN THIS FILE. Not a payload field, not a local convention,
   * not a namespaced extension quietly relied upon. The whole discipline of this phase (D-06)
   * is that the widget is built far enough for the defect to OCCUR, the defect is allowed to
   * occur, and only then is the text written — deliberately, once, where it is reviewed as
   * specification rather than shipped as a widget's private habit. That text is the specification's,
   * and it is written after a checkpoint. A widget that filled the hole here would have closed
   * it in the one way this project has decided contract changes must never be made.
   *
   * A reader who deletes this docstring because it "documents a bug" is the reader it is
   * written for. It is not describing something to fix here. It is holding a finding open.
   *
   * ═══ THE RESOLUTION, APPENDED BENEATH THE FINDING RATHER THAN REPLACING IT ═══
   *
   * **THERE IS A THIRD MOVE NOW, AND THE FINDING ABOVE IS THE REASON IT EXISTS.** The
   * enumeration above is exact about the vocabulary it was written against: emit a number
   * this widget does not know, or emit nothing. `spec/protocol/05-telemetry.md` §3.5 added
   * the third — `result.unscored`, a result of record that is final and carries no score,
   * with an empty payload (`TELEMETRY-036`), an obligation to prefer it over a fabricated
   * scored result (`TELEMETRY-037`), and a prohibition on emitting both within one attempt
   * (`TELEMETRY-038`). That text was written after a blocking checkpoint; this widget
   * emits it from `reportUnscoredResult` below, and the conformance
   * suite's `assertUnscoredResult` grades all three identifiers against it.
   *
   * §3.5's own opening paragraph names this widget's route as the third of the three — "one
   * holding a written response whose correctness a person decides, sometimes days later and
   * sometimes never" — so the argument this file was built to produce is now in the
   * specification in its own words.
   *
   * **WHAT IS STILL OWED, STATED SO IT IS NOT MISTAKEN FOR CLOSED.** A grader who marks this
   * answer next week still cannot put their verdict into this stream. §3.5 settled how to
   * represent an attempt whose score is not derivable; it did not create a pending state
   * that a later event resolves, and that was deliberate. The finding above is discharged on
   * its own terms — a final result with no score is representable — and the resolution of a
   * later human judgement is a separate question nobody has asked for yet.
   *
   * The finding is left exactly as written. It is the record of how the gap was found, and
   * the sequence of three independent arrivals is what the specification minor was argued
   * from.
   *
   * @param {string} value
   */
  recordResponse(value) {
    this.emitEvent({
      verb: 'item.responded',
      payload: {
        itemId: String(readOwn(this.config, 'itemId')),
        itemKind: ITEM_KIND,
        response: value,
      },
    });
  }

  /**
   * Say that the result of record is final and that nobody has yet determined a score.
   *
   * ── THIS IS THE ANSWER TO THE FINDING THE DOCSTRING ABOVE HOLDS OPEN, AND IT IS THE MOVE
   *    THAT DOCSTRING SAID DID NOT EXIST ──
   *
   * The finding enumerated two options and said there was no third: emit a number the widget
   * does not know, or emit nothing and leave the attempt unscored permanently. This widget
   * took the second, because a gap can be closed later by a specification while a lie cannot
   * be recalled from a gradebook. `spec/protocol/05-telemetry.md` §3.5 is that later
   * specification, and `result.unscored` is the third option it created.
   *
   * `TELEMETRY-037` is the obligation: a widget whose result of record is final and for
   * which no score is derivable MUST emit this rather than `result.scored`. A short answer
   * awaiting a human grader is that case exactly, and it is the case §3.5's opening
   * paragraph names as the third of the three routes that produced it.
   *
   * `TELEMETRY-036` makes the payload empty, and the emptiness is what keeps this honest.
   * There is no number here to be mistaken for a mark, and no completion flag whose false
   * value would duplicate `progress.changed`. `TELEMETRY-038` forbids emitting both kinds of
   * result within one attempt, and this widget cannot: it emits no `result.scored` anywhere.
   *
   * **WHAT IT STILL DOES NOT SAY, WHICH IS WORTH STATING BECAUSE THE FINDING ABOVE ASKED FOR
   * IT.** A grader who marks this answer next week still has no way to put their verdict
   * into this stream. `result.unscored` says the result is final and unscored; it is not a
   * pending state that a later event resolves, and §3.5 is deliberate about that — an
   * event asserting "there is a result and it has no score" is a fact, not a promise. What
   * the finding above called "permanently silent about whether it was any good" is now
   * "explicitly final and explicitly unscored", which is a smaller silence and not none.
   *
   * @returns {void}
   */
  reportUnscoredResult() {
    this.emitEvent({
      verb: 'result.unscored',
      // EMPTY. `TELEMETRY-036`, and there is nothing this widget could honestly put here.
      payload: {},
    });
  }

  // ── Learner state ──────────────────────────────────────────────────────────────────────

  /**
   * Read whatever draft the learner left behind, once, after the host and the content both
   * exist.
   *
   * A RESTORE IS NOT AN ATTEMPT, ANNOUNCES NOTHING, AND EMITS NOTHING. This widget reports
   * `attempt.started` on the FIRST KEYSTROKE, which makes the distinction sharper here than
   * anywhere else in the line: filling the field from storage is not a keystroke, and a restore
   * that counted as one would report an attempt for a learner who reopened a page and did
   * nothing. An element is connected whenever it is rendered, so that error compounds on every
   * reload and every DOM move, invisibly, because nothing failed. The same argument rules out
   * re-emitting the response — a submitted answer was already reported when the learner
   * submitted it, and reporting it again would make one answer look like two.
   *
   * A RESTORE ALSO DOES NOT REPOPULATE THE CONFIRMATION. `recorded` stays null, so a learner
   * returning to a draft sees the draft and not a claim that it was submitted. The record
   * carries what is in the field; it does not carry the fact of a submission, because this
   * element never observed that submission and re-asserting it would be a claim about a
   * telemetry event that this mount did not emit.
   *
   * An unsuccessful read and a successful read that found nothing are the same outcome — no
   * prior draft — and both leave this element exactly as its constructor left it.
   *
   * @param {unknown} value
   * @returns {void}
   */
  applyStoredState(value) {
    const result = decodeState(value);

    if (result.discarded === true) {
      // AN EMPTY FIELD, NOT A REPAIRED ONE. Nothing is written into the control, so the learner
      // sees the field exactly as an untouched one — which is the visible failure this widget
      // prefers to the invisible one.
      this.reportDiscard(result.reason);
      return;
    }

    this.applyRestoredDraft(result.value);
  }

  /**
   * Put a restored draft into the live control.
   *
   * WRITTEN TO THE CONTROL AND NOT MIRRORED INTO A PROPERTY, which keeps the field
   * UNCONTROLLED — the arrangement `onSubmit` depends on and argues for. A restored draft held
   * in a reactive property would be a second copy of what the learner typed, kept in step on
   * every keystroke by this module, and every re-render an opportunity for it to disagree with
   * the box the learner is looking at. The control is the record.
   *
   * IT REFUSES TO LAND ON TOP OF LIVE TYPING. A read has a deadline, and a learner
   * who gave up waiting and started writing must not have their sentence replaced by the one
   * they wrote last week — that is the widget overwriting the learner's work with the learner's
   * older work, which is a data loss wearing a helpful expression. `fieldTouched` is set by the
   * first `input` event, so the test is "has the learner done anything", not "is the box empty":
   * a learner who typed and then deleted everything has still chosen an empty field.
   *
   * @param {string} value
   * @returns {void}
   */
  applyRestoredDraft(value) {
    if (this.fieldTouched === true) return;
    const field = this.renderRoot.querySelector('input.field');
    if (field === null) return;
    field.value = value;
  }

  /**
   * Report a discarded record (STATE-006), with the reason attached.
   *
   * "Something was discarded" is a report nobody can act on. The discard itself is the
   * conformant behaviour rather than a fault; what the report buys is an answer to "the learner
   * says their answer vanished", which otherwise has two indistinguishable ones — the record
   * was unreadable, or the learner never wrote one. The reason is what tells those apart, and
   * on this widget the question is asked more often than on any other, because what went
   * missing is prose somebody spent time on.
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
      `[webnubs-short-answer] Stored learner state was discarded (${reason}). ` +
        'The field is showing as empty.',
    );
  }

  /**
   * Write the learner's draft.
   *
   * THE RECORD, NOT A STRING. The write operation takes a JSON value and the host performs the
   * only encoding on the path; a widget that stringified first would produce a record every
   * participant measured differently and none of them measured what was stored. That matters
   * more here than anywhere else in this line, because this is the only record whose size is
   * worth measuring at all.
   *
   * THE VALUE IS READ FROM THE LIVE CONTROL, on `onSubmit`'s reasoning: the control is the
   * record until the moment it is copied.
   *
   * NOTHING VISIBLE CHANGES WHEN A WRITE FAILS, AND `STATE-019` IS WHY THAT IS NOT MERELY
   * TIDINESS. A widget must not present a learner's work as saved after a write it was told
   * failed. This widget presents nothing as saved at any point — there is no "saved" indicator,
   * no tick and no autosave label — so there is nothing to withdraw, and the requirement is
   * satisfied by never having made the claim. The failure is reported to the console where a
   * developer sees it, and `STATE-018` puts the operator-visible surface on the host.
   *
   * @returns {void}
   */
  persist() {
    const services = this.services;
    if (services === undefined) return;

    const field = this.renderRoot.querySelector('input.field');
    const value = typeof field?.value === 'string' ? field.value : '';

    let record;
    try {
      record = encodeStateValue(value);
    } catch (error) {
      // The codec throws on a value this widget could not have read off its own field, which
      // makes it this widget's own programming error rather than a learner's Tuesday.
      console.error('[webnubs-short-answer] Could not encode learner state.', error);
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
   * What a refused write does, which is to say what it does NOT do.
   *
   * THE DRAFT IS NOT TRIMMED AND THE FIELD IS NOT SHORTENED, whatever the reason. An
   * over-budget refusal is the case this is written for: `STATE-014` reports it here,
   * `STATE-016` forbids the host shortening the payload to make it fit, and a widget that
   * responded by shortening it ITSELF would have performed the exact operation the requirement
   * exists to prevent, one layer up, with the learner watching their own words disappear from
   * the box. There is no branch below that inspects the code and reacts to it, and there must
   * not be.
   *
   * @param {{ok?: boolean, code?: string}} answer
   * @returns {void}
   */
  onWriteSettled(answer) {
    if (answer?.ok === true) return;
    const code = typeof answer?.code === 'string' ? answer.code : 'unknown';
    console.warn(
      `[webnubs-short-answer] Learner state was not saved (${code}). ` +
        'What the learner typed is unaffected; only the saving of it failed.',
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
