// webnubs-fill-blanks: a widget in which a learner fills the blanks of an authored passage and
// checks them.
//
// The passage marks each blank inline as `{{answer|alternative}}` (`src/blanks.js`). The nub
// splits the passage at the markers before Markdown, renders each text segment through the
// inline Markdown renderer, and renders each blank as a native control: a text input (typed),
// or a <select> over the word bank styled as a word slot (word bank). Drag and drop is a second
// interface that writes the same selects (`@webnubs/widget-base/drag`). Checking judges every
// blank, scores the share that are right, marks each blank as text and icon, and says the total
// once through the host's `announce`. No custom keyboard: every blank is a native control.
//
// Everything that is protocol rather than this widget (the host connection, the host-set
// properties, the empty and error notices, the root wrapper with language, direction and
// preferences, saving and restoring, the call lifetime, telemetry plumbing and `focus()`) is the
// base class's: `WebNubsElement` from `@webnubs/widget-base/lit`. What is here is the passage,
// the blanks, the bank, the check and the retry. The bounded helpers for the scored-attempt loop,
// the bank's seeded order and select sync, and word dragging stay in the `@webnubs/widget-base`
// subpaths (`./attempts`, `./slots`, `./drag`).
//
// Plain JS with `static properties`, no decorators. Three rules shape this file:
//
// - Lit, `@webnubs/widget-base` and `@webnubs/markdown` are HOST-PROVIDED (MODULE-001). They
//   are externalised by the build and are peer dependencies, never bundled. Import them only
//   by specifiers a host maps by name. `@webnubs/markdown-dom` is bundled.
// - Nothing is read from the environment (A11Y-012). Language and preferences arrive as
//   pushed properties; no media feature is queried and no document attribute is read.
// - No live region, including through a role with implicit live semantics (A11Y-005). What a
//   screen-reader user must hear goes through the host's `announce` service.
// - The learner's text reaches the page only through the `.value` property of its own input.
//   It is never parsed, never interpolated into markup and never placed in an attribute.
//   Authored Markdown (the instructions and each run of passage text) is the only text turned
//   into nodes, at exactly two places in `renderActivity`, each fed from the authored config.

import { css, html, nothing } from 'lit';
import { validate } from '@webnubs/content-validate';
import { inline } from '@webnubs/markdown-dom';
import { preferenceStyleSheet } from '@webnubs/widget-base';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import { readOwn } from '@webnubs/widget-base/state';
import {
  attemptLimit,
  attemptsRemain,
  retryResponses,
  scoreAttempt,
} from '@webnubs/widget-base/attempts';
import { attachSlotDrag } from '@webnubs/widget-base/drag';
import { placeEntry, syncSlotSelects } from '@webnubs/widget-base/slots';
import formSchema from '../form-schema.json' with { type: 'json' };
import { buildBank, matches, parsePassage } from './blanks.js';
import en from './i18n/en.json' with { type: 'json' };
import { decodeState, encodeState } from './state.js';

/**
 * The tag name this module suggests to a host (MODULE-011, MODULE-012). `webnubs-` is this
 * project's vendor prefix. The host decides the name it registers (MODULE-019), so nothing may depend
 * on this one.
 */
export const suggestedTagName = 'webnubs-fill-blanks';

/**
 * The host services this nub calls (CHANNEL-007, CHANNEL-008). Frozen and readable without
 * instantiating the element; the class's static copy is assigned from it so the two cannot
 * drift.
 */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** Permitted link schemes, as a set (TEXT-009, TEXT-011). */
const PERMITTED_SCHEMES = Object.freeze(new Set(['https:']));

/** The id of the element that names the activity group, unique within this shadow root. */
const LABEL_ID = 'fill-blanks-label';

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
  let address;
  try {
    address = new URL(url);
  } catch {
    return false;
  }
  return PERMITTED_SCHEMES.has(address.protocol.toLowerCase());
}

const LINKS = Object.freeze({ urlPolicy: isPermittedUrl });

// ── What the config says ─────────────────────────────────────────────────────────────────

/**
 * The passage, parsed. Only meaningful for a schema-valid config.
 *
 * @param {unknown} config
 * @returns {ReturnType<typeof parsePassage>}
 */
function parsedOf(config) {
  const passage = readOwn(config, 'passage');
  return parsePassage(typeof passage === 'string' ? passage : '');
}

/**
 * Everything the activity derives from its config: the parsed passage, the presentation, the word
 * bank (each blank's FIRST answer plus the distractors, in an order fixed by the passage; a word
 * that answers two blanks is two entries, and blanks hold entry indices; empty when typed), and
 * the key of the record. The key is what the learner's responses were made against: the blanks'
 * answers (typed) or the bank in its order (word bank). A config that keeps it is the same
 * activity, whatever else changed in it.
 *
 * @param {unknown} config
 */
function activityOf(config) {
  const parsed = parsedOf(config);
  const presentation = readOwn(config, 'presentation') === 'word-bank' ? 'word-bank' : 'typed';
  const distractors = readOwn(config, 'distractors');
  const bank =
    presentation === 'word-bank' && parsed.ok
      ? buildBank(
          parsed.blanks,
          Array.isArray(distractors)
            ? distractors
                .map((item) => readOwn(item, 'word'))
                .filter((word) => typeof word === 'string' && word !== '')
            : [],
          readOwn(config, 'passage'),
        )
      : [];
  const answers = parsed.ok ? parsed.blanks : [];
  const key =
    presentation === 'word-bank'
      ? `word-bank:${JSON.stringify(bank)}`
      : `typed:${JSON.stringify(answers)}`;
  return { parsed, presentation, bank, answers, key };
}

/**
 * What a stored record is decoded against: this passage, this presentation.
 *
 * @param {unknown} config
 */
function stateContextOf(config) {
  const { answers, presentation, bank, key } = activityOf(config);
  return { blankCount: answers.length, presentation, bankSize: bank.length, key };
}

// ── Styles ───────────────────────────────────────────────────────────────────────────────

const styles = css`
  :host {
    display: block;
  }
  .root {
    color: var(--wn-fg, inherit);
    background: var(--wn-surface, transparent);
  }
  .instructions,
  .attempts {
    margin: 0 0 0.75em;
  }
  .passage {
    margin: 0 0 0.75em;
    line-height: 2.2;
  }
  /* The inline renderer wraps each run in a block; in a passage the runs and the blanks are
     one sentence. */
  .segment > * {
    display: inline;
  }
  .blank {
    display: inline-flex;
    align-items: baseline;
    gap: 0.25em;
  }
  input {
    font: inherit;
    color: inherit;
    min-block-size: 1.8em;
    padding: 0 0.25em;
    background: var(--wn-surface, transparent);
    border: none;
    border-block-end: calc(var(--wn-border-width, 1px) + 1px) solid currentColor;
  }
  input:focus-visible,
  .action:focus-visible,
  .summary:focus-visible {
    outline: 3px solid currentColor;
    outline-offset: 2px;
  }
  select {
    font: inherit;
    color: inherit;
    min-block-size: 1.8em;
    padding: 0 0.25em;
    background: var(--wn-surface, transparent);
    border: none;
    border-block-end: calc(var(--wn-border-width, 1px) + 1px) solid currentColor;
    appearance: none;
    cursor: pointer;
  }
  /* The slot's chevron sits beside the select, not painted on it: a background image under
     the text is something a contrast check cannot grade. Empty alternative text: never read. */
  .slot::after {
    content: '▾' / '';
    margin-inline-start: -0.1em;
  }
  .slot:has(select:disabled)::after {
    content: none;
  }
  select:focus-visible {
    outline: 3px solid currentColor;
    outline-offset: 2px;
  }
  select:disabled {
    cursor: default;
    opacity: 1;
  }
  .bank {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5em;
    margin: 0 0 0.75em;
    padding: 0;
    list-style: none;
  }
  .bank li {
    padding: 0.25em 0.75em;
    border: var(--wn-border-width, 1px) solid currentColor;
    border-radius: var(--wn-radius, 4px);
  }
  .bank li.used {
    border-style: dashed;
  }
  /* Dragging: a second interface over the selects. A word drags from the bank, or from a filled
     blank by its grip, because a pointerdown on a select opens its picker. The grip is CSS
     content with empty alternative text, hidden and not focusable. */
  .bank li[data-entry]:not([data-used]) {
    cursor: grab;
    touch-action: none;
    user-select: none;
  }
  .grip {
    cursor: grab;
    touch-action: none;
    user-select: none;
    padding-inline-end: 0.15em;
  }
  .grip::before {
    content: '⠿' / '';
  }
  [data-dragging] {
    opacity: 0.5;
  }
  [data-drop-target] {
    outline: 2px dashed currentColor;
    outline-offset: 2px;
  }
  [data-drag-ghost] {
    padding: 0.25em 0.75em;
    font: inherit;
    border: var(--wn-border-width, 1px) solid currentColor;
    border-radius: var(--wn-radius, 4px);
    color: var(--wn-fg, CanvasText);
    background: var(--wn-surface, Canvas);
  }
  .mark {
    font-size: 0.9em;
    font-weight: bold;
  }
  .mark.right::before {
    content: '✓ ' / '';
  }
  .mark.wrong::before {
    content: '✗ ' / '';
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
  .summary {
    margin: 0 0 0.75em;
    font-weight: bold;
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
class WebnubsFillBlanks extends WebNubsElement {
  static widgetName = suggestedTagName;
  static capabilities = capabilities;
  static schema = formSchema;

  /**
   * Schema first, then the one rule a schema without `pattern` cannot state: the passage's
   * markers. No blank, an unclosed `{{` or an empty blank is an unusable config, and the nub
   * shows its notice rather than a partial activity (LIFECYCLE-010, FORM-026).
   */
  static validate = (config, schema) => ({
    valid: validate(config, schema).valid === true && parsedOf(config).ok,
  });
  static catalog = en;

  /**
   * The record is the envelope `{stateVersion, payload}`, byte for byte as before the core, but
   * its `key` and its decoding context come from the config, so the widget owns both directions.
   */
  static state = {
    write: (model, config) => encodeState({ ...model, key: activityOf(config).key }),
    read: (value, config) => decodeState(value, stateContextOf(config)),
  };

  /** The first blank still open, else the action, else the summary. */
  static focusTarget = (root) =>
    root.querySelector('[data-blank]:not(:disabled)') ??
    root.querySelector('.action') ??
    root.querySelector('.summary');

  static styles = [styles, preferenceStyleSheet()];

  /** This nub's own state, which is not settable from outside. */
  static properties = {
    responses: { state: true },
    attempts: { state: true },
    checked: { state: true },
    best: { state: true },
  };

  constructor() {
    super();
    // Own fields only (LIFECYCLE-001): no network, no state and no telemetry here.
    /** One per blank, in passage order: the learner's string, or null when untouched. */
    this.responses = [];
    this.attempts = 1;
    this.checked = false;
    /** The best score across checked attempts, in [0, 1], or null before any check. */
    this.best = null;

    // What the config derives, memoised per config object.
    this.activityFor = undefined;
    this.derived = undefined;
    // The key of the activity on screen, so an unchanged config does not reset it.
    this.activityKey = undefined;
  }

  connectedCallback() {
    super.connectedCallback();
    // Reconnected after a render: the root is reused, so dragging is attached again here.
    if (this.hasUpdated) this.attachDrag();
  }

  disconnectedCallback() {
    this.detachDrag?.();
    this.detachDrag = undefined;
    super.disconnectedCallback();
  }

  /** @param {Map<string, unknown>} changed */
  firstUpdated(changed) {
    super.firstUpdated?.(changed);
    this.attachDrag();
  }

  /**
   * Drag and drop over the word bank's selects. It writes a select and fires its change, so
   * `place()` does the rest. In the typed presentation nothing matches, so nothing drags.
   */
  attachDrag() {
    if (this.detachDrag !== undefined) return;
    this.detachDrag = attachSlotDrag(this.renderRoot, {
      sources: '.bank li[data-entry]',
      slots: '.slot',
      grips: '.grip',
      bank: '.bank',
      reducedMotion: () => this.reducedMotion === true,
      onAnnounce: (event) => this.announceDrag(event),
    });
  }

  /** @param {{type: 'pickup' | 'cancel' | 'cleared', label: string, slot?: number}} event */
  announceDrag({ type, label, slot }) {
    this.announce(this.text(`drag.${type}`, { word: label, n: (slot ?? 0) + 1 }));
  }

  // ── Configuration ──────────────────────────────────────────────────────────────────────

  /** What the current config derives, built once per config object. */
  get activity() {
    if (this.activityFor !== this.config) {
      this.activityFor = this.config;
      this.derived = activityOf(this.config);
    }
    return this.derived;
  }

  /** @returns {ReturnType<typeof parsePassage>} */
  get parsed() {
    return this.activity.parsed;
  }

  /** @returns {'typed' | 'word-bank'} */
  get presentation() {
    return this.activity.presentation;
  }

  /** @returns {string[]} The word bank, empty when typed. */
  get bank() {
    return this.activity.bank;
  }

  /** @returns {string[][]} Each blank's accepted answers, first canonical. */
  get blankAnswers() {
    return this.activity.answers;
  }

  get caseSensitive() {
    return readOwn(this.config, 'caseSensitive') === true;
  }

  /** The authored attempt limit, or null for unlimited. */
  get maxAttempts() {
    return attemptLimit(this.config);
  }

  /** Whether a checked attempt may be followed by another. */
  get attemptsRemain() {
    return attemptsRemain(this.attempts, this.maxAttempts);
  }

  /** @param {Map<string, unknown>} changed */
  willUpdate(changed) {
    super.willUpdate?.(changed);
    // A config is often pushed again unchanged, or with only its prose or limits edited. Only
    // a different activity (another key) starts over, and it then reads its own record.
    if (changed.has('config') && this.isValidConfig() && this.activity.key !== this.activityKey) {
      this.activityKey = this.activity.key;
      this.responses = this.blankAnswers.map(() => null);
      this.attempts = 1;
      this.checked = false;
      this.best = null;
      this.startOver();
    }
  }

  // ── The interaction ────────────────────────────────────────────────────────────────────

  /**
   * The learner changed one blank. The first change of an attempt starts it; the response
   * is recorded on Check, not here.
   *
   * @param {number} index
   * @param {string | number | null} value
   */
  respond(index, value) {
    if (this.checked || !this.isValidConfig()) return;
    this.beginAttempt();
    const responses = [...this.responses];
    responses[index] = value;
    this.responses = responses;
    this.save();
  }

  /**
   * The learner chose in a word-bank blank: an entry index, or null for "Choose a word". An
   * entry already in another blank moves here, as dragging it will, and the move is said.
   *
   * @param {number} index
   * @param {number | null} entry
   */
  place(index, entry) {
    if (this.checked || !this.isValidConfig()) return;
    const { responses, from } = placeEntry(this.responses, index, entry);
    this.responses = responses;
    this.respond(index, entry);
    if (entry === null) return;
    const word = this.bank[entry];
    this.announce(
      from !== -1
        ? this.text('moved', { word, from: from + 1, to: index + 1 })
        : this.text('placed', { word, n: index + 1 }),
    );
  }

  /** The text a blank holds: the typed string, or the placed entry's word. */
  responseText(index) {
    const response = this.responses[index];
    if (typeof response === 'string') return response;
    if (typeof response === 'number') return this.bank[response] ?? '';
    return '';
  }

  /** @param {number} index */
  isCorrect(index) {
    const answers = this.blankAnswers[index];
    if (this.presentation === 'word-bank') {
      // The author's own words: exact apart from Unicode form. Case sensitivity is moot.
      return (
        this.responses[index] !== null &&
        matches(this.responseText(index), answers, { caseSensitive: true })
      );
    }
    return matches(this.responseText(index), answers, { caseSensitive: this.caseSensitive });
  }

  /**
   * Check every blank: judge, score, say so once, and record.
   *
   * SYNCHRONOUS AND LOCAL, IN ONE TURN. The verdict never waits on a service. A second Check
   * of a checked attempt is inert (TELEMETRY-025).
   */
  check() {
    if (this.checked || !this.isValidConfig()) return;
    this.beginAttempt();

    const judged = this.blankAnswers.map((_, index) => this.isCorrect(index));
    const { correct, total, best } = scoreAttempt(judged, this.best);
    this.best = best;
    this.checked = true;

    judged.forEach((right, index) => {
      this.record('item.responded', {
        itemId: `blank-${index + 1}`,
        itemKind: this.presentation === 'word-bank' ? 'matching' : 'text-entry',
        response: this.responseText(index),
        judgement: right ? 'correct' : 'incorrect',
      });
    });
    // Complete when nothing is left to improve or no attempt is left to improve it with.
    this.record('result.scored', {
      score: this.best,
      complete: correct === total || !this.attemptsRemain,
    });
    this.announce(this.text('summary', { correct, total }));

    this.focusAfterRender('.summary');
    this.save();
  }

  /**
   * Start a new attempt: keep what is right, clear what is wrong, and put the learner in the
   * first cleared blank.
   */
  retry() {
    if (!this.checked || !this.attemptsRemain) return;
    this.noteAction();
    const judged = this.blankAnswers.map((_, index) => this.isCorrect(index));
    const { responses, firstCleared } = retryResponses(this.responses, judged);
    this.responses = responses;
    this.attempts += 1;
    this.checked = false;
    this.endAttempt();
    if (firstCleared !== -1) this.focusAfterRender(`[data-blank="${firstCleared}"]`);
    this.save();
  }

  // ── Learner state ──────────────────────────────────────────────────────────────────────

  /** The model to save: the learner's work. The key is the record codec's, from the config. */
  saveState() {
    return {
      responses: this.responses,
      attempts: this.attempts,
      checked: this.checked,
      best: this.best,
    };
  }

  /**
   * Apply a found record. The base reads it once the host and a valid config exist, calls this
   * at most once per read and never after the learner acted; a restore is not an attempt and
   * emits nothing.
   *
   * @param {{responses: Array<string | number | null>, attempts: number, checked: boolean, best: number | null}} model
   */
  restoreState(model) {
    this.responses = model.responses;
    this.attempts = model.attempts;
    this.checked = model.checked;
    this.best = model.best;
    if (model.checked || model.responses.some((response) => response !== null)) {
      this.resumeAttempt();
    }
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  renderActivity() {
    const instructions = readOwn(this.config, 'instructions');
    const instructionSource = typeof instructions === 'string' ? instructions : '';
    const max = this.maxAttempts;
    return html`
      <div class="activity" role="group" aria-labelledby=${LABEL_ID}>
        <p class="instructions" part="instructions" id=${LABEL_ID}>
          ${
            instructionSource !== ''
              ? this.memo('instructions', instructionSource, () => inline(instructionSource, LINKS))
              : this.text('group.default')
          }
        </p>
        ${
          max === null
            ? nothing
            : html`<p class="attempts">
                ${this.text('attempt.counter', { n: this.attempts, max })}
              </p>`
        }
        ${this.presentation === 'word-bank' ? this.renderBank() : nothing}
        <div class="passage" part="passage">
          ${this.parsed.segments.map((segment, position) => {
            if (segment.kind !== 'text') return this.renderBlank(segment.index);
            // The renderer trims a run's edges, so the spaces an author wrote beside a blank are
            // put back outside it.
            const lead = /^\s/u.test(segment.text) ? ' ' : '';
            const trail = /\s$/u.test(segment.text) ? ' ' : '';
            return html`<span class="segment"
              >${lead}${this.memo(`segment:${position}`, segment.text, () =>
                inline(segment.text, LINKS),
              )}${trail}</span
            >`;
          })}
        </div>
        ${this.checked ? this.renderResult() : this.renderCheck()}
      </div>
    `;
  }

  /** The bank as a list the learner reads; the blanks are where they choose. */
  renderBank() {
    return html`
      <ul class="bank" part="bank" aria-label=${this.text('bank.label')}>
        ${this.bank.map((word, entry) => {
          const used = this.responses.includes(entry);
          return html`<li
            class=${used ? 'used' : ''}
            data-word=${word}
            data-entry=${entry}
            ?data-used=${used}
          >
            ${word}${used ? html` <span>${this.text('bank.used')}</span>` : nothing}
          </li>`;
        })}
      </ul>
    `;
  }

  /** @param {number} index */
  renderBlank(index) {
    const total = this.blankAnswers.length;
    const label = this.text('blank.label', { n: index + 1, total });
    if (this.presentation === 'word-bank') return this.renderChoice(index, label);
    const longest = Math.max(...this.blankAnswers[index].map((answer) => answer.length));
    const response = this.responses[index];
    return html`<span class="blank" part="blank"
      ><input
        type="text"
        part="input"
        data-blank=${index}
        aria-label=${label}
        aria-describedby=${this.checked ? `mark-${index}` : nothing}
        size=${longest + 2}
        autocomplete="off"
        spellcheck="false"
        ?readonly=${this.checked}
        .value=${typeof response === 'string' ? response : ''}
        @input=${(event) => this.respond(index, event.target.value)}
      />${this.checked ? this.renderMark(index) : nothing}</span
    >`;
  }

  /**
   * A word-bank blank: a native select, so the keyboard, assistive technology and a click all
   * get a real control; CSS makes it look like a slot. Selection is set per option, because a
   * select's `.value` is committed before its options exist on the first render.
   *
   * @param {number} index
   * @param {string} label
   */
  renderChoice(index, label) {
    const response = this.responses[index];
    const grip =
      response !== null && !this.checked
        ? html`<span class="grip" part="grip" aria-hidden="true"></span>`
        : nothing;
    return html`<span class="blank choice" part="blank"
      ><span class="slot"
        >${grip}<select
          part="select"
          data-blank=${index}
          aria-label=${label}
          aria-describedby=${this.checked ? `mark-${index}` : nothing}
          ?disabled=${this.checked}
          @change=${(event) =>
            this.place(index, event.target.value === '' ? null : Number(event.target.value))}
        >
          <option value="" ?selected=${response === null}>${this.text('blank.choose')}</option>
          ${this.bank.map(
            (word, entry) =>
              html`<option value=${entry} ?selected=${response === entry}>${word}</option>`,
          )}
        </select></span
      >${this.checked ? this.renderMark(index) : nothing}</span
    >`;
  }

  /** @param {number} index */
  renderMark(index) {
    const right = this.isCorrect(index);
    const reveal = !right && !this.attemptsRemain && readOwn(this.config, 'showAnswers') === true;
    // The icon is CSS content with empty alternative text: seen, never read twice, and no
    // one-character text node for a contrast check to be unable to grade.
    return html`<span class="mark ${right ? 'right' : 'wrong'}" part="mark" id=${`mark-${index}`}
      >${this.text(right ? 'mark.correct' : 'mark.incorrect')}${
        reveal ? html`. ${this.text('answer', { answer: this.blankAnswers[index][0] })}` : nothing
      }</span
    >`;
  }

  renderCheck() {
    return html`
      <button type="button" class="action check" part="check" @click=${() => this.check()}>
        ${this.text('action.check')}
      </button>
    `;
  }

  renderResult() {
    const total = this.blankAnswers.length;
    const correct = this.blankAnswers.filter((_, index) => this.isCorrect(index)).length;
    return html`
      <p class="summary" part="summary" tabindex="-1">
        ${this.text('summary', { correct, total })}
      </p>
      ${
        this.attemptsRemain && correct < total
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

  /** @param {Map<string, unknown>} changed */
  updated(changed) {
    super.updated(changed);
    this.syncSelects();
  }

  /**
   * Make every word-bank select show its response. `?selected` sets an option's default,
   * which an engine may not re-apply to a select the learner has already changed, so the
   * value is also set after each render.
   */
  syncSelects() {
    syncSlotSelects(this.renderRoot, 'select[data-blank]', this.responses);
  }
}

export { WebnubsFillBlanks as WidgetClass };
