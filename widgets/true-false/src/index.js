// webnubs-true-false: a widget generated from `@webnubs/nub-kit`, that asks a learner to judge
// one authored statement as True or False.
//
// A STATEMENT-JUDGEMENT LAYOUT, NOT A CONFIGURED MCQ (brief R4). The statement is the item and
// the response is a boolean. The answer key is one boolean an author cannot set inconsistently,
// the two option labels are localised chrome that follows `contentLanguage` rather than
// author-typed content, each choice can carry its own feedback, and Check emits one judgement
// of the statement rather than one per option. The structure follows `widgets/mcq/src`: the
// same attempt lifecycle, retain-highest score, one announcement per action, and the same
// single-answer keyboard module (`@webnubs/widget-base/keys-single`).
//
// Plain JS with `static properties`, no decorators, following `widgets/mcq/src/index.js`,
// whose header gives the reasons at length. Three rules shape this file:
//
// - Lit, `@webnubs/widget-base` and `@webnubs/markdown` are HOST-PROVIDED (MODULE-001). They
//   are externalised by the build and are peer dependencies, never bundled. Import them only
//   by specifiers a host maps by name: `lit`, `@webnubs/markdown`, and the `@webnubs/widget-base`
//   exports (`./lit`, `./state` for the state plumbing, `./attempts` for limits, scoring and
//   the checked attempt's telemetry, `./keys-single` for the keyboard, `./text` for catalog
//   text and direction). The stored record stays this nub's own, because a record in the shared
//   `./attempts` shape would discard every learner's saved state. A host's import map is not
//   obliged to map any
//   other subpath, such as `lit/directives/*`.
// - Nothing is read from the environment (A11Y-012). Language and preferences arrive as
//   pushed properties; no media feature is queried and no document attribute is read.
// - No live region, including through a role with implicit live semantics (A11Y-005). What a
//   screen-reader user must hear goes through the host's `announce` service.

import { css, html, nothing } from 'lit';
import { validate } from '@webnubs/content-validate';
import { parseInline } from '@webnubs/markdown';
import { renderMarkdown } from '@webnubs/markdown-lit';
import {
  attemptLimit,
  attemptsRemain,
  recordScoredAttempt,
  scoreAttempt,
} from '@webnubs/widget-base/attempts';
import { attachSingleAnswerKeys } from '@webnubs/widget-base/keys-single';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import {
  STATE_DEADLINE_MS,
  announceOrWarn,
  beginAttempt,
  createConfigGate,
  createRestore,
  readOwn,
  reportStateDiscard,
  writeStateBounded,
} from '@webnubs/widget-base/state';
import { createTextResolver, directionFor } from '@webnubs/widget-base/text';
import formSchema from '../form-schema.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };
import { decodeState, encodeState } from './state.js';

/**
 * The tag name this module suggests to a host (MODULE-011, MODULE-012). `webnubs-` is this
 * project's vendor prefix. The host decides the name it registers (MODULE-019), so nothing may depend
 * on this one.
 */
export const suggestedTagName = 'webnubs-true-false';

/**
 * The host services this nub calls (CHANNEL-007, CHANNEL-008). Frozen and readable without
 * instantiating the element; the class's static copy is assigned from it so the two cannot
 * drift.
 */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** Every diagnostic this nub writes starts with its own name, so an operator can grep it. */
const LOG_PREFIX = '[webnubs-true-false]';

/** The locale used when the host has pushed none. */
const DEFAULT_LOCALE = 'en';

/** Permitted link schemes, as a set (TEXT-009, TEXT-011). */
const PERMITTED_SCHEMES = Object.freeze(new Set(['https:']));

/** The fixed item identifier: the statement is the one item (TELEMETRY-008, TELEMETRY-022). */
const ITEM_ID = 'statement';

/** The id of the statement element, which labels the radiogroup inside the same root. */
const STATEMENT_ID = 'statement';

/** The two options, in the order they render. Index 0 is True. */
const CHOICES = Object.freeze([true, false]);

// ── Text ─────────────────────────────────────────────────────────────────────────────────

/**
 * Resolve one display string from this nub's bundled catalogs by the host-pushed content
 * language (A11Y-010). Keys are written without the `webnubs-true-false.` prefix. A language this
 * nub does not ship, or an unresolved or empty entry, renders the full key verbatim rather
 * than English or a blank (FORM-033, FORM-034).
 */
const resolveText = createTextResolver({
  catalogs: { en },
  prefix: `${suggestedTagName}.`,
  defaultLocale: DEFAULT_LOCALE,
});

/**
 * Whether an address in authored Markdown may be emitted: membership of the parsed scheme,
 * never a search for a forbidden one (TEXT-009). A relative reference is refused, because a
 * nub has no asset base to resolve it against.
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

// ── Styles ───────────────────────────────────────────────────────────────────────────────

// No media query anywhere: reduced motion and contrast arrive as pushed properties and are
// applied as custom properties on the root region (A11Y-011, A11Y-012).
const styles = css`
  :host {
    display: block;
  }
  .root {
    color: var(--wn-fg, inherit);
    background: var(--wn-surface, transparent);
  }
  .statement {
    margin: 0 0 0.75em;
  }
  .attempts {
    margin: 0 0 0.5em;
  }
  .options {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5em;
    margin: 0 0 0.75em;
  }
  .option {
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
    min-block-size: 44px;
    min-inline-size: 44px;
    padding: 0.5em 1em;
    border: var(--wn-border-width, 1px) solid currentColor;
    border-radius: var(--wn-radius, 4px);
    cursor: pointer;
    transition: background-color var(--wn-motion-duration, 150ms);
  }
  .option[aria-checked='true'] {
    border-width: calc(var(--wn-border-width, 1px) + 1px);
    font-weight: bold;
  }
  .option[aria-disabled='true'] {
    cursor: default;
  }
  .mark {
    display: inline-block;
    inline-size: 0.9em;
    block-size: 0.9em;
    border: 2px solid currentColor;
    border-radius: 50%;
    box-sizing: border-box;
  }
  .option[aria-checked='true'] .mark {
    background: currentColor;
    box-shadow: inset 0 0 0 2px var(--wn-surface, #ffffff);
  }
  .action {
    min-block-size: 44px;
    min-inline-size: 44px;
    padding: 0.5em 1em;
    font: inherit;
    color: inherit;
    background: var(--wn-surface, transparent);
    border: var(--wn-border-width, 1px) solid currentColor;
    border-radius: var(--wn-radius, 4px);
    cursor: pointer;
    transition: background-color var(--wn-motion-duration, 150ms);
  }
  .option:focus-visible,
  .action:focus-visible,
  .feedback:focus-visible {
    outline: 3px solid currentColor;
    outline-offset: 2px;
  }
  .needs-answer {
    margin: 0.75em 0 0;
  }
  .feedback {
    margin: 0 0 0.75em;
  }
  .verdict {
    margin: 0 0 0.25em;
    font-weight: bold;
  }
  .choice-feedback {
    margin: 0;
  }
  .notice p {
    margin: 0 0 0.5em;
  }
`;

// ── The element ──────────────────────────────────────────────────────────────────────────

/**
 * The element class (MODULE-011), exported as `WidgetClass` at the foot of this file. The
 * open shadow root is inherited from the base (MODULE-020) and never re-declared here.
 */
class WebnubsTrueFalse extends WebNubsElement {
  static capabilities = capabilities;

  static styles = styles;

  /**
   * The deadline on every state read and write, in milliseconds (CHANNEL-014). Static, so a
   * test subclass can shorten it and a page cannot set it on an element.
   */
  static stateDeadlineMs = STATE_DEADLINE_MS;

  /**
   * Everything the host supplies is a property, never an attribute (LIFECYCLE-023, A11Y-002).
   * The preferences are pushed and never queried (A11Y-011, A11Y-012). The rest is this
   * nub's own state and is not settable from outside.
   */
  static properties = {
    config: { attribute: false },
    contentLanguage: { attribute: false },
    reducedMotion: { attribute: false },
    contrast: { attribute: false },
    contentInstanceId: { attribute: false },
    widgetId: { attribute: false },

    attempt: { state: true },
    response: { state: true },
    checked: { state: true },
    best: { state: true },
    needsAnswer: { state: true },
  };

  constructor() {
    super();
    // Own fields only (LIFECYCLE-001): no network, no state and no telemetry here.
    this.config = null;
    this.contentLanguage = DEFAULT_LOCALE;
    this.reducedMotion = false;
    this.contrast = 'normal';
    this.contentInstanceId = '';
    this.widgetId = '';

    /** The attempt in progress, or the last one checked. */
    this.attempt = 1;
    /** The learner's choice in this attempt: true, false, or null for none yet. */
    this.response = null;
    /** Whether this attempt has been checked. */
    this.checked = false;
    /** The best score across checked attempts, 0 or 1, or null before any check. */
    this.best = null;
    /** Whether Check was pressed with nothing chosen. Not stored. */
    this.needsAnswer = false;

    // Not reactive. Whether `attempt.started` has been emitted for the attempt in progress:
    // `beginAttempt` sets it on a learner action; `retry` resets it and a restore derives it.
    this.attemptUnderway = false;
    // Not reactive. Whether the learner has acted since connecting; a stored record that
    // arrives after that is older than what is on screen and is not applied.
    this.learnerActed = false;
    // The lifetime of every call this nub issues, aborted on disconnection (LIFECYCLE-014).
    this.calls = new AbortController();
    // The schema verdict, memoised per config object so validation does not run once per
    // render (FORM-026). This element's own gate over the widget-bundled validator.
    this.configGate = createConfigGate(validate);
    // The stored record, read once the host and a valid config exist, and read again after a
    // move cut the read short (F-87). A restore is not an attempt and emits nothing.
    this.restore = createRestore(this, {
      ready: () => this.services !== undefined && this.isValidConfig(),
      apply: (value) => this.applyStoredState(value),
    });
    this.addController(this.restore);
    // The keyboard module's group and its detach, re-attached when the group is replaced.
    this.keyboardGroup = null;
    this.detachKeys = null;
    // A selector to focus after the next render, set only in response to a learner action.
    this.pendingFocus = null;
  }

  connectedCallback() {
    // Reconnected: disconnection aborted the lifetime every call runs under (LIFECYCLE-014), so
    // calls from here on get a new one, or every later state write settles aborted (F-81).
    if (this.calls.signal.aborted) this.calls = new AbortController();
    super.connectedCallback();
  }

  disconnectedCallback() {
    // Aborting settles every bounded call as `aborted` without the host's cooperation.
    this.calls.abort();
    super.disconnectedCallback();
  }

  /** The state key (CHANNEL-018): both halves, never one. */
  get stateScope() {
    return { contentInstanceId: this.contentInstanceId, widgetId: this.widgetId };
  }

  // ── Configuration ──────────────────────────────────────────────────────────────────────

  /** @returns {boolean} */
  hasConfig() {
    return this.config !== null && this.config !== undefined;
  }

  /**
   * The schema verdict, once per config object. The same validator the studio uses, because
   * content reaches a renderer by routes that never passed an install gate (FORM-026).
   *
   * @returns {boolean}
   */
  isValidConfig() {
    return this.configGate(this.config, formSchema);
  }

  /** The answer key. Only read once the config is valid, so it is a boolean. */
  get answer() {
    return readOwn(this.config, 'answer') === true;
  }

  /** The authored attempt limit, or null for unlimited. */
  get maxAttempts() {
    return attemptLimit(this.config);
  }

  /** Whether a checked attempt may be followed by another. */
  get attemptsRemain() {
    return attemptsRemain(this.attempt, this.maxAttempts);
  }

  // ── The interaction ────────────────────────────────────────────────────────────────────

  /**
   * The learner chose an option, by click or by the keyboard module's activation key.
   *
   * MOVEMENT DOES NOT CARRY SELECTION, which is why this is not reached from the arrow keys,
   * and choosing records no response: the response is recorded on Check.
   *
   * @param {number} index 0 for True, 1 for False.
   */
  choose(index) {
    if (this.checked || !this.isValidConfig()) return;
    const value = CHOICES[index];
    if (value === undefined) return;

    this.learnerActed = true;
    beginAttempt(this, this.services, LOG_PREFIX);
    this.needsAnswer = false;
    if (this.response === value) return;
    this.response = value;
    this.persist();
  }

  /**
   * Check the answer: judge it, score it, say so, and record it.
   *
   * SYNCHRONOUS AND LOCAL, IN ONE TURN. The verdict never waits on a service. A second
   * Check of a checked attempt is inert, because the control is gone and this guard stands
   * behind it: TELEMETRY-025 forbids a host de-duplicating a second result.
   */
  check() {
    if (this.checked || !this.isValidConfig()) return;
    this.learnerActed = true;

    const services = this.services;
    if (this.response === null) {
      // Nothing to judge: the message, spoken once, and nothing recorded.
      this.needsAnswer = true;
      announceOrWarn(services, resolveText(this.contentLanguage, 'needsAnswer'), LOG_PREFIX);
      return;
    }

    beginAttempt(this, this.services, LOG_PREFIX);
    const correct = this.response === this.answer;
    // Retain the highest, as the MCQ does by default: trying again cannot lower a result.
    this.best = scoreAttempt([correct], this.best).best;
    this.checked = true;
    this.needsAnswer = false;

    // One item, a boolean and a judgement: no free text and nothing about the learner
    // (TELEMETRY-022). `complete` is independent of the score (TELEMETRY-014): checking an
    // answer is what finishing an attempt means, and the score is the retained best. The
    // announcement speaks THIS attempt's verdict, once (A11Y-007), through the host (A11Y-005).
    recordScoredAttempt(
      services,
      [
        {
          itemId: ITEM_ID,
          itemKind: 'choice',
          response: this.response,
          judgement: correct ? 'correct' : 'incorrect',
        },
      ],
      { score: this.best, complete: true, summary: this.verdictText(correct) },
      LOG_PREFIX,
    );

    // The Check control is removed by this render, so focus follows the learner's own action
    // to the feedback that replaced it.
    this.pendingFocus = '.feedback';
    this.persist();
  }

  /**
   * Start a new attempt. No event here: the next attempt starts when the learner does
   * something in it, and pressing Try again is the end of the previous one.
   */
  retry() {
    if (!this.checked || !this.attemptsRemain) return;
    this.learnerActed = true;
    this.attempt += 1;
    this.response = null;
    this.checked = false;
    this.needsAnswer = false;
    this.attemptUnderway = false;
    // The Try again control is removed by this render; focus goes to the option carrying
    // the stop, which is where the next attempt starts.
    this.pendingFocus = '.option[tabindex="0"]';
    this.persist();
  }

  /**
   * @param {boolean} correct
   * @returns {string}
   */
  verdictText(correct) {
    const key = correct
      ? 'verdict.correct'
      : this.answer
        ? 'verdict.incorrect.true'
        : 'verdict.incorrect.false';
    return resolveText(this.contentLanguage, key);
  }

  // ── Learner state ──────────────────────────────────────────────────────────────────────

  /**
   * Apply a found record. `this.restore` reads it once the host and a valid config exist; a
   * restore is not an attempt and emits nothing. An unsuccessful read and a read that found
   * nothing both mean "no prior state" (LIFECYCLE-019) and never reach here.
   *
   * @param {unknown} value
   */
  applyStoredState(value) {
    const decoded = decodeState(value);
    if (decoded.discarded) {
      this.reportDiscard(decoded.reason);
      return;
    }
    // What the learner did on this page since connecting is newer than the record.
    if (this.learnerActed) return;

    const model = decoded.model;
    this.attempt = model.attempt;
    this.response = model.response;
    this.checked = model.checked;
    this.best = model.best;
    // A restored attempt that has a choice already started, in the session that made it.
    this.attemptUnderway = model.response !== null || model.checked;
  }

  /**
   * Report a discarded record (STATE-006): a composed, bubbling event on this element for
   * the host, and a console line for an operator on a page with no listener.
   *
   * @param {string} reason
   */
  reportDiscard(reason) {
    reportStateDiscard(
      this,
      reason,
      `${LOG_PREFIX} ${resolveText(DEFAULT_LOCALE, 'diagnostic.discarded', { values: { reason } })}`,
    );
  }

  /**
   * Write the learner's work, bounded. Never awaited by anything the learner sees: a write
   * that does not succeed changes nothing visible, only the saving of it failed.
   */
  persist() {
    const services = this.services;
    if (services === undefined) return;

    writeStateBounded(
      services,
      this.stateScope,
      encodeState({
        attempt: this.attempt,
        response: this.response,
        checked: this.checked,
        best: this.best,
      }),
      this.calls.signal,
      this.constructor.stateDeadlineMs,
    ).then((answer) => {
      if (answer.ok === true) return;
      const code = typeof answer.code === 'string' ? answer.code : 'unknown';
      console.warn(
        `${LOG_PREFIX} ${resolveText(DEFAULT_LOCALE, 'diagnostic.notSaved', { values: { code } })}`,
      );
    });
  }

  // ── Focus ──────────────────────────────────────────────────────────────────────────────

  /**
   * FOCUS-001: no arguments, synchronous, and reports whether focus landed in this nub.
   * Returns false when not connected, not rendered, hidden, or showing a notice with no
   * control (FOCUS-002). The answer is checked, not asserted (FOCUS-005). The target is the
   * option carrying the tab stop: where a learner tabbing in would land.
   *
   * @returns {boolean}
   */
  focus() {
    if (!this.isConnected) return false;
    const root = this.renderRoot;
    if (root === null || root === undefined) return false;
    if (typeof this.checkVisibility === 'function' && !this.checkVisibility()) return false;

    const target = root.querySelector('.option[tabindex="0"]') ?? root.querySelector('.action');
    if (target === null) return false;

    target.focus();
    return root.activeElement === target;
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  /**
   * Nothing interactive before config (LIFECYCLE-010), an error notice for a config that
   * fails its schema, and never a partial activity.
   */
  renderWidget() {
    if (!this.hasConfig()) return this.wrap(this.renderNotice('empty'));
    if (!this.isValidConfig()) return this.wrap(this.renderNotice('error'));
    return this.wrap(this.renderActivity());
  }

  /**
   * The root region: language and direction from the pushed tag, and the pushed preferences
   * as custom properties (A11Y-010, A11Y-011). Nothing here reads a media feature.
   *
   * @param {unknown} content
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

  /** @returns {string} */
  preferences() {
    const declarations = [];
    if (this.reducedMotion === true) declarations.push('--wn-motion-duration:0ms');
    if (this.contrast === 'more') {
      declarations.push('--wn-fg:#000000');
      declarations.push('--wn-surface:#ffffff');
      declarations.push('--wn-border-width:2px');
    }
    return declarations.join(';');
  }

  renderActivity() {
    const language = this.contentLanguage;
    const max = this.maxAttempts;
    return html`
      <p class="statement" part="statement" id=${STATEMENT_ID}>
        ${this.renderInline(readOwn(this.config, 'statement'))}
      </p>
      ${
        max === null
          ? nothing
          : html`<p class="attempts">
              ${resolveText(language, 'attempt.counter', { values: { n: this.attempt, max } })}
            </p>`
      }
      <div class="options" part="options" role="radiogroup" aria-labelledby=${STATEMENT_ID}>
        ${CHOICES.map((value, index) => this.renderOption(value, index))}
      </div>
      ${this.checked ? this.renderFeedback() : this.renderCheck()}
    `;
  }

  /**
   * @param {boolean} value
   * @param {number} index
   */
  renderOption(value, index) {
    const label = resolveText(this.contentLanguage, value ? 'option.true' : 'option.false');
    /* eslint-disable lit-a11y/click-events-have-key-events --
       The keyboard for this row is owned by the single-answer module attached to the GROUP
       in `updated()`, and the rule cannot see that from here. The module writes the one tab
       stop, moves between options on the directional keys, consumes the activation key and
       hands activation back through the callback this element passes it, so the row is
       reachable and operable. A per-row key handler would duplicate that and drift from it;
       `test/browser/keyboard.test.js` asserts the traversal against real focus. */
    return html`
      <div
        class="option"
        part="option"
        role="radio"
        aria-checked=${this.response === value ? 'true' : 'false'}
        aria-disabled=${this.checked ? 'true' : 'false'}
        @click=${() => this.choose(index)}
      >
        <span class="mark" aria-hidden="true"></span>
        <span class="option-label">${label}</span>
      </div>
    `;
    /* eslint-enable lit-a11y/click-events-have-key-events */
  }

  renderCheck() {
    const language = this.contentLanguage;
    return html`
      <button type="button" class="action check" part="check" @click=${() => this.check()}>
        ${resolveText(language, 'action.check')}
      </button>
      ${
        this.needsAnswer
          ? html`<p class="needs-answer">${resolveText(language, 'needsAnswer')}</p>`
          : nothing
      }
    `;
  }

  renderFeedback() {
    const language = this.contentLanguage;
    const correct = this.response === this.answer;
    const authored = readOwn(this.config, this.response ? 'trueFeedback' : 'falseFeedback');
    const hasFeedback = typeof authored === 'string' && authored !== '';
    return html`
      <div class="feedback" part="feedback" tabindex="-1">
        <p class="verdict" part="verdict">${this.verdictText(correct)}</p>
        ${
          hasFeedback
            ? html`<p class="choice-feedback">${this.renderInline(authored)}</p>`
            : nothing
        }
      </div>
      ${
        this.attemptsRemain
          ? html`<button
              type="button"
              class="action retry"
              part="retry"
              @click=${() => this.retry()}
            >
              ${resolveText(language, 'action.retry')}
            </button>`
          : nothing
      }
    `;
  }

  /**
   * Authored inline Markdown through the closed-set renderer, with the https-only policy.
   * HTML is disabled at the tokenizer, and no markup string is ever formed (TEXT-009).
   *
   * @param {unknown} value
   */
  renderInline(value) {
    const source = typeof value === 'string' ? value : '';
    return renderMarkdown(parseInline(source), { urlPolicy: isPermittedUrl });
  }

  /** @param {'empty' | 'error'} kind */
  renderNotice(kind) {
    const language = this.contentLanguage;
    return html`
      <div class="notice" part="notice">
        <p>${resolveText(language, `${kind}.heading`)}</p>
        <p>${resolveText(language, `${kind}.body`)}</p>
      </div>
    `;
  }

  /** @param {Map<string, unknown>} changed */
  updated(changed) {
    super.updated(changed);
    this.syncKeyboard();
    this.syncTabStop();
    this.applyPendingFocus();
  }

  /** Attach the single-answer keyboard module, and re-attach when the group is replaced. */
  syncKeyboard() {
    const root = this.renderRoot;
    const group = root === null || root === undefined ? null : root.querySelector('.options');
    if (group === this.keyboardGroup) return;

    this.detachKeys?.();
    this.detachKeys = null;
    this.keyboardGroup = group;
    if (group === null) return;

    this.detachKeys = attachSingleAnswerKeys(group, () => root.querySelectorAll('.option'), {
      onActivate: (option, index) => this.choose(index),
    });
  }

  /**
   * Put the one tab stop on the chosen option, or on True when nothing is chosen
   * (A11Y-013). Only while focus is outside the group: inside it, the stop follows focus
   * and the keyboard module owns it. Writing a tab index moves no focus.
   */
  syncTabStop() {
    const root = this.renderRoot;
    if (this.keyboardGroup === null || root === null || root === undefined) return;
    if (this.keyboardGroup.contains(root.activeElement)) return;
    const stop = this.response === false ? 1 : 0;
    const list = root.querySelectorAll('.option');
    for (let index = 0; index < list.length; index += 1) {
      list[index].tabIndex = index === stop ? 0 : -1;
    }
  }

  /** Perform a focus move a learner action asked for, after the render that made its target. */
  applyPendingFocus() {
    const selector = this.pendingFocus;
    if (selector === null) return;
    this.pendingFocus = null;
    this.renderRoot?.querySelector(selector)?.focus();
  }
}

export { WebnubsTrueFalse as WidgetClass };
