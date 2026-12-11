// webnubs-true-false: asks a learner to judge one authored statement as True or False.
//
// A STATEMENT-JUDGEMENT LAYOUT, NOT A CONFIGURED MCQ. The statement is the item and the response
// is a boolean. The answer key is one boolean an author cannot set inconsistently, the two option
// labels are localised chrome that follows `contentLanguage`, each choice can carry its own
// feedback, and Check emits one judgement of the statement. It keeps the MCQ's attempt lifecycle,
// retain-highest score, one announcement per action and single-answer keyboard.
//
// Everything that is protocol rather than this widget (the host connection, the host-set
// properties, the empty and error notices, the root wrapper with language, direction and
// preferences, saving and restoring, the call lifetime, telemetry plumbing and `focus()`) is the
// base class's: `WebNubsElement` from `@webnubs/widget-base/lit`. What is here is the question.
//
// Lit, `@webnubs/widget-base` and `@webnubs/markdown` are host-provided (MODULE-001): imported
// by the specifiers a host maps, never bundled. Nothing is read from the environment
// (A11Y-012), and there is no live region (A11Y-005): announcements go through the host.

import { css, html, nothing } from 'lit';
import { validate } from '@webnubs/content-validate';
import { httpsOnly, inline } from '@webnubs/markdown-dom';
import { preferenceStyleSheet } from '@webnubs/widget-base';
import {
  attemptLimit,
  attemptsRemain,
  recordScoredAttempt,
  scoreAttempt,
} from '@webnubs/widget-base/attempts';
import { attachSingleAnswerKeys } from '@webnubs/widget-base/keys-single';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import { readOwn } from '@webnubs/widget-base/state';
import formSchema from '../form-schema.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };
import { trueFalseState } from './state.js';

/** The tag name this module suggests to a host (MODULE-011, MODULE-012). */
export const suggestedTagName = 'webnubs-true-false';

/** The host services this widget calls (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** Every diagnostic starts with the widget's name, so an operator can grep it. */
const LOG_PREFIX = `[${suggestedTagName}]`;

/** The statement is the one item (TELEMETRY-008, TELEMETRY-022), and labels the radiogroup. */
const ITEM_ID = 'statement';
const STATEMENT_ID = 'statement';

/** The two options, in the order they render. Index 0 is True. */
const CHOICES = Object.freeze([true, false]);

/** Authored inline Markdown, https-only links (TEXT-009, TEXT-011). */
const markdown = (source) =>
  inline(typeof source === 'string' ? source : '', { urlPolicy: httpsOnly });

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

class WebnubsTrueFalse extends WebNubsElement {
  static widgetName = suggestedTagName;
  static capabilities = capabilities;
  static schema = formSchema;
  static validate = validate;
  static catalog = en;
  static state = trueFalseState;
  static focusTarget = (root) =>
    root.querySelector('.option[tabindex="0"]') ?? root.querySelector('.action');
  static styles = [styles, preferenceStyleSheet()];

  static properties = {
    attempt: { state: true },
    response: { state: true },
    checked: { state: true },
    best: { state: true },
    needsAnswer: { state: true },
  };

  constructor() {
    super();
    this.attempt = 1;
    this.response = null;
    this.checked = false;
    this.best = null;
    this.needsAnswer = false;
    this.keyboardGroup = null;
    this.detachKeys = null;
  }

  get answer() {
    return readOwn(this.config, 'answer') === true;
  }

  get maxAttempts() {
    return attemptLimit(this.config);
  }

  get attemptsRemain() {
    return attemptsRemain(this.attempt, this.maxAttempts);
  }

  // ── Saved state ────────────────────────────────────────────────────────────────────────

  saveState() {
    return {
      attempt: this.attempt,
      response: this.response,
      checked: this.checked,
      best: this.best,
    };
  }

  restoreState(model) {
    this.attempt = model.attempt;
    this.response = model.response;
    this.checked = model.checked;
    this.best = model.best;
    if (model.response !== null || model.checked) this.resumeAttempt();
  }

  // ── The interaction ────────────────────────────────────────────────────────────────────

  /** The learner chose an option. The first choice of an attempt starts it. */
  choose(index) {
    if (this.checked || !this.isValidConfig()) return;
    const value = CHOICES[index];
    if (value === undefined) return;
    this.beginAttempt();
    this.needsAnswer = false;
    if (this.response === value) return;
    this.response = value;
    this.save();
  }

  /** Check: judge, score, record, announce through feedback focus, save. */
  check() {
    if (this.checked || !this.isValidConfig()) return;
    this.noteAction();
    if (this.response === null) {
      this.needsAnswer = true;
      this.announce(this.text('needsAnswer'));
      return;
    }
    this.beginAttempt();
    const correct = this.response === this.answer;
    this.best = scoreAttempt([correct], this.best).best;
    this.checked = true;
    this.needsAnswer = false;
    recordScoredAttempt(
      this.services,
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
    this.focusAfterRender('.feedback');
    this.save();
  }

  /** Try again: a new attempt, with focus back on the options. */
  retry() {
    if (!this.checked || !this.attemptsRemain) return;
    this.noteAction();
    this.attempt += 1;
    this.response = null;
    this.checked = false;
    this.needsAnswer = false;
    this.endAttempt();
    this.focusAfterRender('.option[tabindex="0"]');
    this.save();
  }

  verdictText(correct) {
    const key = correct
      ? 'verdict.correct'
      : this.answer
        ? 'verdict.incorrect.true'
        : 'verdict.incorrect.false';
    return this.text(key);
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  renderActivity() {
    const max = this.maxAttempts;
    const statement = readOwn(this.config, 'statement');
    return html`
      <p class="statement" part="statement" id=${STATEMENT_ID}>
        ${this.memo('statement', statement, () => markdown(statement))}
      </p>
      ${
        max === null
          ? nothing
          : html`<p class="attempts">${this.text('attempt.counter', { n: this.attempt, max })}</p>`
      }
      <div class="options" part="options" role="radiogroup" aria-labelledby=${STATEMENT_ID}>
        ${CHOICES.map((value, index) => this.renderOption(value, index))}
      </div>
      ${this.checked ? this.renderFeedback() : this.renderCheck()}
    `;
  }

  renderOption(value, index) {
    const label = this.text(value ? 'option.true' : 'option.false');
    /* eslint-disable lit-a11y/click-events-have-key-events --
       The keyboard for this row is owned by the single-answer module attached to the GROUP in
       `updated()`: one tab stop, arrows between options, activation handed back through
       `choose`. `test/browser/keyboard.test.js` asserts the traversal against real focus. */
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
    return html`
      <button type="button" class="action check" part="check" @click=${() => this.check()}>
        ${this.text('action.check')}
      </button>
      ${this.needsAnswer ? html`<p class="needs-answer">${this.text('needsAnswer')}</p>` : nothing}
    `;
  }

  renderFeedback() {
    const correct = this.response === this.answer;
    const authored = readOwn(this.config, this.response ? 'trueFeedback' : 'falseFeedback');
    const hasFeedback = typeof authored === 'string' && authored !== '';
    return html`
      <div class="feedback" part="feedback" tabindex="-1">
        <p class="verdict" part="verdict">${this.verdictText(correct)}</p>
        ${
          hasFeedback
            ? html`<p class="choice-feedback">
                ${this.memo('feedback', authored, () => markdown(authored))}
              </p>`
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
              ${this.text('action.retry')}
            </button>`
          : nothing
      }
    `;
  }

  // ── Keyboard ───────────────────────────────────────────────────────────────────────────

  updated(changed) {
    super.updated(changed);
    this.syncKeyboard();
    this.syncTabStop();
  }

  /** Attach the single-answer keyboard to the options group whenever the group is new. */
  syncKeyboard() {
    const root = this.renderRoot;
    const group = root?.querySelector('.options') ?? null;
    if (group === this.keyboardGroup) return;
    this.detachKeys?.();
    this.detachKeys = null;
    this.keyboardGroup = group;
    if (group === null) return;
    this.detachKeys = attachSingleAnswerKeys(group, () => root.querySelectorAll('.option'), {
      onActivate: (option, index) => this.choose(index),
    });
  }

  /** The one tab stop sits on the chosen option, or on True, unless focus is in the group. */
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
}

export { WebnubsTrueFalse as WidgetClass };
