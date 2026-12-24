// The reference Short Answer widget's module: the two exports a host resolves and the element
// a learner types into.
//
// Everything that is protocol rather than this widget (the host connection, the host-set
// properties, the error notice, the root wrapper with language, direction and preferences,
// saving and restoring, the call lifetime, telemetry plumbing and `focus()`) is the base
// class's: `WebNubsElement` from `@webnubs/widget-base/lit`. What is here is the field.
//
// Lit, `@webnubs/widget-base` and `@webnubs/markdown` are host-provided (MODULE-001): imported
// by the specifiers a host maps, never bundled. `@webnubs/markdown-dom` is bundled.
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
// through the closed-set Markdown renderer in `@webnubs/markdown-dom`, and that is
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
// NO SCORED RESULT (`result.scored`) IS EMITTED FROM THIS WIDGET, HERE OR EVER, AND THE ABSENCE
// IS THE WHOLE POINT OF THE WIDGET. A short answer is the item kind whose score genuinely is not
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

import { html, nothing, unsafeCSS } from 'lit';
import { block } from '@webnubs/markdown-dom';
import { preferenceStyleSheet } from '@webnubs/widget-base';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import { uiStyleSheet } from '@webnubs/widget-base/ui';
import { readOwn } from '@webnubs/widget-base/state';
import en from './messages/en.json' with { type: 'json' };
import { decodeState, encodeStateValue } from './state.js';
import STYLES from './styles.css?inline';

const styles = unsafeCSS(STYLES);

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
 * All four name a service this module uses: `restoreState` is fed by `readState`, `save` calls
 * `writeState`, `record` calls `recordEvent` and `announce` calls `announce`. Two members of the
 * closed service surface are deliberately absent: preferences are pushed to a widget and
 * `focus()` is mandatory under FOCUS-001, so neither is declinable by a widget or refusable by
 * a host, and listing them would suggest otherwise.
 */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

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
 * The `itemId` of the one item this widget reports (TELEMETRY-008).
 *
 * FIXED, NOT AUTHORED. The requirement is an identifier of the item WITHIN the widget, and a
 * short-answer question is one item. A host tells one question from another by the placement it
 * already knows, so asking the author to invent a name here bought nothing.
 */
const ITEM_ID = 'question';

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
  static widgetName = suggestedTagName;
  static capabilities = capabilities;
  static catalog = en;
  // This widget's catalog keys already carry their own namespace (`shortAnswer.error.heading`).
  static catalogPrefix = 'shortAnswer.';
  // No config: a blank root, so a host that sets the property on the next line is not accused.
  // There is no empty rule: a prompt is the only content, and the schema requires it.
  static unconfigured = 'blank';
  // The one thing this widget insists on itself: a prompt, because without one the field is a
  // box with nothing above it, and whatever a learner typed would be recorded against a question
  // nobody published. Everything else about the settings was checked by the host when it
  // accepted the content (FORM-055).
  static extraChecks = (config) => {
    const authored = readOwn(config, 'prompt');
    return typeof authored === 'string' && authored.trim() !== ''
      ? []
      : [{ pointer: '/prompt', key: 'check.invalid' }];
  };
  // The record is `{v: 1, a: <draft>}`, kept as it was saved. Its decoder needs no configuration.
  static state = {
    write: (draft) => encodeStateValue(draft),
    read(value) {
      const result = decodeState(value);
      return result.discarded ? result : { discarded: false, model: result.value };
    },
  };
  static focusTarget = (root) => root.querySelector('input.field');
  static styles = [uiStyleSheet(), styles, preferenceStyleSheet()];

  static properties = {
    recorded: { state: true },
    needsAnswer: { state: true },
  };

  constructor() {
    super();
    this.recorded = null;
    this.needsAnswer = false;
  }

  // ── Saved state ────────────────────────────────────────────────────────────────────────

  /**
   * The draft is what is in the box. The element keeps no mirrored copy: the control IS the
   * record, so a re-render has nothing to overwrite it with, and typing keeps its caret.
   */
  saveState() {
    const field = this.renderRoot.querySelector('input.field');
    return typeof field?.value === 'string' ? field.value : '';
  }

  /**
   * A restored draft goes into the box. The core drops a restore that lands after the learner
   * has typed, so live typing is never replaced with an older sentence.
   */
  restoreState(draft) {
    const field = this.renderRoot.querySelector('input.field');
    if (field !== null) field.value = draft;
  }

  // ── The interaction ────────────────────────────────────────────────────────────────────

  /** Every keystroke is an action and is saved; the field is never re-rendered by it. */
  onInput() {
    this.beginAttempt();
    if (this.needsAnswer === true) this.needsAnswer = false;
    this.save();
  }

  onSubmit(event) {
    event.preventDefault();

    const field = this.renderRoot.querySelector('input.field');
    const value = typeof field?.value === 'string' ? field.value : '';

    if (!isAnswer(value)) {
      this.needsAnswer = true;
      this.announce(this.text('needsAnswer'));
      return;
    }

    this.needsAnswer = false;
    this.beginAttempt();
    this.recorded = value;
    this.record('item.responded', {
      itemId: ITEM_ID,
      itemKind: ITEM_KIND,
      response: value,
    });
    this.record('result.unscored', {});
    this.announce(this.text('announce.recorded'));
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  renderActivity() {
    const prompt = readOwn(this.config, 'prompt');
    const source = typeof prompt === 'string' ? prompt : '';
    return html`
      <div class="prompt" part="prompt" id="question">
        ${this.memo('prompt', source, () => block(source, { urlPolicy: isPermittedUrl }))}
      </div>
      <form class="entry" part="entry" @submit=${(event) => this.onSubmit(event)}>
        <label class="field-label" part="field-label" for="answer">
          ${this.text('field.label')}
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
        <button class="submit wn-btn wn-btn--primary" part="submit" type="submit">
          ${this.text('submit.label')}
        </button>
      </form>
      ${this.renderHint()} ${this.renderRecorded()}
    `;
  }

  renderHint() {
    if (this.needsAnswer !== true) return nothing;
    const text = this.text('needsAnswer');
    return html`
      <p class="hint ${text === 'shortAnswer.needsAnswer' ? 'unresolved' : ''}" part="hint">
        ${text}
      </p>
    `;
  }

  /**
   * THE ONE PLACE THE LEARNER'S OWN TEXT IS RENDERED BACK ONTO THE PAGE: a text binding of
   * exactly what was typed, never a Markdown tier and never a markup path.
   */
  renderRecorded() {
    if (typeof this.recorded !== 'string') return nothing;
    const heading = this.text('recorded.heading');
    return html`
      <div class="recorded" part="recorded">
        <p
          class="recorded-heading ${heading === 'shortAnswer.recorded.heading' ? 'unresolved' : ''}"
          part="recorded-heading"
        >
          ${heading}
        </p>
        <p class="recorded-answer" part="recorded-answer">${this.recorded}</p>
      </div>
    `;
  }
}
