// webnubs-matching: a widget in which a learner matches each item in one list (the prompts) to
// one in another (the answers) and checks the matches.
//
// Each prompt's slot is a native <select> over a bank of every pair's answer plus distractors,
// shuffled by the answers (`src/pairs.js`), and styled as a slot. Choosing an answer already
// used in another row moves it. Drag and drop is a second interface that writes the same selects
// (`@webnubs/widget-base/drag`). Checking judges every pair, scores the share that are right,
// marks each row as text and icon, and says the total once through the host's `announce`. No
// custom keyboard: every slot is a native control.
//
// Everything that is protocol rather than this widget (the host connection, the host-set
// properties, the empty and error notices, the root wrapper with language, direction and
// preferences, saving and restoring, the call lifetime, telemetry plumbing and `focus()`) is the
// base class's: `WebNubsElement` from `@webnubs/widget-base/lit`. What is here is the pairs, the
// bank, the check and the retry. The bounded helpers for the scored-attempt loop, the bank's
// seeded order and select sync, and dragging stay in the `@webnubs/widget-base` subpaths
// (`./attempts`, `./slots`, `./drag`).
//
// Plain JS with `static properties`, no decorators. Four rules shape this file:
//
// - Lit, `@webnubs/widget-base` and `@webnubs/markdown` are HOST-PROVIDED (MODULE-001). They
//   are externalised by the build and are peer dependencies, never bundled. Import them only
//   by specifiers a host maps by name. `@webnubs/markdown-dom` is bundled.
// - Nothing is read from the environment (A11Y-012). Language and preferences arrive as
//   pushed properties; no media feature is queried and no document attribute is read.
// - No live region, including through a role with implicit live semantics (A11Y-005). What a
//   screen-reader user must hear goes through the host's `announce` service.
// - Answers are plain text. Authored Markdown (the instructions and each prompt) is the only
//   text turned into nodes, at exactly two places in `renderActivity`, each fed from the
//   authored config. What a learner chooses never reaches either.

import { html, nothing, unsafeCSS } from 'lit';
import { inline } from '@webnubs/markdown-dom';
import { preferenceStyleSheet } from '@webnubs/widget-base';
import { WebNubsElement, icon } from '@webnubs/widget-base/lit';
import { uiStyleSheet } from '@webnubs/widget-base/ui';
import { readOwn } from '@webnubs/widget-base/state';
import {
  attemptLimit,
  attemptsRemain,
  retryResponses,
  scoreAttempt,
} from '@webnubs/widget-base/attempts';
import { attachSlotDrag } from '@webnubs/widget-base/drag';
import { placeEntry, syncSlotSelects } from '@webnubs/widget-base/slots';
import en from './messages/en.json' with { type: 'json' };
import { buildAnswerBank, isMatch, readDistractors, readPairs, stateKeyFor } from './pairs.js';
import { decodeState, encodeState } from './state.js';
import STYLES from './styles.css?inline';

const styles = unsafeCSS(STYLES);

/**
 * The tag name this module suggests to a host (MODULE-011, MODULE-012). `webnubs-` is this
 * project's vendor prefix. The host decides the name it registers (MODULE-019), so nothing may depend
 * on this one.
 */
export const suggestedTagName = 'webnubs-matching';

/**
 * The host services this nub calls (CHANNEL-007, CHANNEL-008). Frozen and readable without
 * instantiating the element; the class's static copy is assigned from it so the two cannot
 * drift.
 */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** Permitted link schemes, as a set (TEXT-009, TEXT-011). */
const PERMITTED_SCHEMES = Object.freeze(new Set(['https:']));

/** The id of the element that names the activity group, unique within this shadow root. */
const LABEL_ID = 'matching-label';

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
 * Everything the activity derives from its config: the pairs, each pair's answer, the answer bank
 * (every answer plus the distractors, in an order fixed by them) and the key of the record. The
 * key is what the learner's choices were made against: which answer each pair wants and which
 * answer each entry index names. A config that keeps it is the same activity, whatever prose
 * changed in it.
 *
 * @param {unknown} config
 */
function activityOf(config) {
  const pairs = readPairs(config);
  const answers = pairs.map((pair) => pair.answer);
  const bank = buildAnswerBank(answers, readDistractors(config));
  return { pairs, answers, bank, key: stateKeyFor(answers, bank) };
}

/**
 * What a stored record is decoded against: these pairs, this bank.
 *
 * @param {unknown} config
 */
function stateContextOf(config) {
  const { pairs, bank, key } = activityOf(config);
  return { pairCount: pairs.length, bankSize: bank.length, key };
}

// ── The element ──────────────────────────────────────────────────────────────────────────

/**
 * The element class (MODULE-011), exported as `WidgetClass` at the foot of this file. The
 * open shadow root is inherited from the base (MODULE-020) and never re-declared here.
 */
class WebnubsMatching extends WebNubsElement {
  static widgetName = suggestedTagName;
  static capabilities = capabilities;
  static catalog = en;

  /**
   * The one shape this widget insists on itself: `pairs` must be a list, because the activity is
   * drawn from it. Everything else about the settings was checked by the host when it accepted
   * the content (FORM-055). One that is not a list is the error notice, here and in
   * `checkConfig`.
   */
  static extraChecks = (config) =>
    Array.isArray(readOwn(config, 'pairs')) ? [] : [{ pointer: '/pairs', key: 'check.invalid' }];

  /**
   * The record is the envelope `{stateVersion, payload}`, byte for byte as before the core. The
   * model carries its own key (`saveState`), and decoding needs the config's pairs and bank, so
   * the widget owns both directions.
   */
  static state = {
    write: (model) => encodeState(model),
    read: (value, config) => decodeState(value, stateContextOf(config)),
  };

  /** The first slot still open, else the action, else the summary. */
  static focusTarget = (root) =>
    root.querySelector('[data-slot]:not(:disabled)') ??
    root.querySelector('.action') ??
    root.querySelector('.summary');

  static styles = [uiStyleSheet(), styles, preferenceStyleSheet()];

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
    /** One per pair, in authored order: a bank-entry index, or null for an empty slot. */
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

  // ── Configuration ──────────────────────────────────────────────────────────────────────

  /** What the current config derives, built once per config object. */
  get activity() {
    if (this.activityFor !== this.config) {
      this.activityFor = this.config;
      this.derived = activityOf(this.config);
    }
    return this.derived;
  }

  /** @returns {{prompt: string, answer: string}[]} */
  get pairs() {
    return this.activity.pairs;
  }

  /** @returns {string[]} Each pair's answer, in authored order. */
  get answers() {
    return this.activity.answers;
  }

  /** @returns {string[]} The answer bank, in its seeded order. */
  get bank() {
    return this.activity.bank;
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
      this.responses = this.pairs.map(() => null);
      this.attempts = 1;
      this.checked = false;
      this.best = null;
      this.startOver();
    }
  }

  // ── The interaction ────────────────────────────────────────────────────────────────────

  /**
   * The learner chose in a slot: an entry index, or null for "Choose an answer". An entry
   * already in another slot moves here, and the move is said. The first choice of an attempt
   * starts it; the response is recorded on Check, not here.
   *
   * @param {number} index
   * @param {number | null} entry
   */
  choose(index, entry) {
    if (this.checked || !this.isValidConfig()) return;
    const { responses, from } = placeEntry(this.responses, index, entry);
    this.responses = responses;
    this.beginAttempt();
    this.save();
    if (entry === null) return;
    const answer = this.bank[entry];
    this.announce(
      from !== -1
        ? this.text('moved', { answer, from: from + 1, to: index + 1 })
        : this.text('placed', { answer, n: index + 1 }),
    );
  }

  /** The answer text a slot holds, or '' when it is empty. */
  responseText(index) {
    const response = this.responses[index];
    return typeof response === 'number' ? (this.bank[response] ?? '') : '';
  }

  /** @param {number} index */
  isCorrect(index) {
    return this.responses[index] !== null && isMatch(this.responseText(index), this.answers[index]);
  }

  /**
   * Check every pair: judge, score, say so once, and record.
   *
   * SYNCHRONOUS AND LOCAL, IN ONE TURN. The verdict never waits on a service. A second Check
   * of a checked attempt is inert (TELEMETRY-025).
   */
  check() {
    if (this.checked || !this.isValidConfig()) return;
    this.beginAttempt();

    const judged = this.pairs.map((_, index) => this.isCorrect(index));
    const { correct, total, best } = scoreAttempt(judged, this.best);
    this.best = best;
    this.checked = true;

    judged.forEach((right, index) => {
      this.record('item.responded', {
        itemId: `pair-${index + 1}`,
        itemKind: 'matching',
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
   * first cleared slot.
   */
  retry() {
    if (!this.checked || !this.attemptsRemain) return;
    this.noteAction();
    const judged = this.pairs.map((_, index) => this.isCorrect(index));
    const { responses, firstCleared } = retryResponses(this.responses, judged);
    this.responses = responses;
    this.attempts += 1;
    this.checked = false;
    this.endAttempt();
    if (firstCleared !== -1) this.focusAfterRender(`[data-slot="${firstCleared}"]`);
    this.save();
  }

  // ── Drag and drop ──────────────────────────────────────────────────────────────────────

  /** @param {Map<string, unknown>} changed */
  firstUpdated(changed) {
    super.firstUpdated?.(changed);
    this.attachDrag();
  }

  /**
   * Drag and drop over the slots' selects. It writes a select and fires its change, so
   * `choose()` does the rest, exactly as for the keyboard. A drop anywhere on a row counts.
   */
  attachDrag() {
    if (this.detachDrag !== undefined) return;
    this.detachDrag = attachSlotDrag(this.renderRoot, {
      sources: '.bank li[data-entry]',
      // A whole row is a drop target: it holds exactly one select, and its prompt is a far
      // bigger target on touch than the select alone.
      slots: '.pair',
      grips: '.grip',
      bank: '.bank',
      reducedMotion: () => this.reducedMotion === true,
      onAnnounce: (event) => this.announceDrag(event),
    });
  }

  /** @param {{type: 'pickup' | 'cancel' | 'cleared', label: string, slot?: number}} event */
  announceDrag({ type, label, slot }) {
    this.announce(this.text(`drag.${type}`, { answer: label, n: (slot ?? 0) + 1 }));
  }

  // ── Learner state ──────────────────────────────────────────────────────────────────────

  /** The model to save: the learner's work and the key of the activity it was made against. */
  saveState() {
    return {
      responses: this.responses,
      attempts: this.attempts,
      checked: this.checked,
      best: this.best,
      key: this.activity.key,
    };
  }

  /**
   * Apply a found record. The base reads it once the host and a valid config exist, calls this
   * at most once per read and never after the learner acted; a restore is not an attempt and
   * emits nothing.
   *
   * @param {{responses: Array<number | null>, attempts: number, checked: boolean, best: number | null}} model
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
        ${this.renderBank()}
        <ol class="pairs" part="pairs">
          ${this.pairs.map((pair, index) =>
            this.renderPair(
              index,
              this.memo(`prompt:${index}`, pair.prompt, () => inline(pair.prompt, LINKS)),
            ),
          )}
        </ol>
        ${this.checked ? this.renderResult() : this.renderCheck()}
      </div>
    `;
  }

  /** The bank as a list the learner reads; the slots are where they choose. */
  renderBank() {
    return html`
      <p class="bank-hint">${this.text('bank.hint')}</p>
      <ul class="bank wn-bank" part="bank" aria-label=${this.text('bank.label')}>
        ${this.bank.map((answer, entry) => {
          const used = this.responses.includes(entry);
          return html`<li
            class=${used ? 'wn-chip used is-used' : 'wn-chip'}
            data-word=${answer}
            data-entry=${entry}
            ?data-used=${used}
          >
            <span class="wn-chip__grip" aria-hidden="true">${icon('grip-vertical')}</span
            >${answer}${used ? html` <span>${this.text('bank.used')}</span>` : nothing}
          </li>`;
        })}
      </ul>
    `;
  }

  /**
   * One pair: its prompt (already rendered), then its slot. The slot is a native select, so the
   * keyboard, assistive technology and a click all get a real control; CSS makes it look like a
   * slot. It is named by its position and described by its prompt (and its mark, once checked),
   * because a Markdown prompt would have to be flattened to become a name.
   *
   * @param {number} index
   * @param {unknown} prompt
   */
  renderPair(index, prompt) {
    const response = this.responses[index];
    const grip =
      response !== null && !this.checked
        ? html`<span class="grip wn-chip__grip" part="grip" aria-hidden="true"
            >${icon('grip-vertical')}</span
          >`
        : nothing;
    return html`<li class="pair" part="pair">
      <span class="row"
        ><span class="prompt" id=${`prompt-${index}`}>${prompt}</span>
        <span class="choice"
          ><span class=${`slot wn-slot ${this.slotClass(index, response === null)}`}
            >${grip}<select
              part="select"
              data-slot=${index}
              aria-label=${this.text('slot.label', { n: index + 1, total: this.pairs.length })}
              aria-describedby=${this.checked ? `prompt-${index} mark-${index}` : `prompt-${index}`}
              ?disabled=${this.checked}
              @change=${(event) =>
                this.choose(index, event.target.value === '' ? null : Number(event.target.value))}
            >
              <option value="" ?selected=${response === null}>${this.text('slot.choose')}</option>
              ${this.bank.map(
                (answer, entry) =>
                  html`<option value=${entry} ?selected=${response === entry}>${answer}</option>`,
              )}</select
            >${this.checked ? nothing : icon('chevron-down')}</span
          >${this.checked ? this.renderMark(index) : nothing}</span
        ></span
      >
    </li>`;
  }

  /**
   * A slot's shared state class: after checking, right or wrong; before it, dashed while empty
   * and tinted once filled.
   *
   * @param {number} index
   * @param {boolean} empty
   */
  slotClass(index, empty) {
    if (this.checked) return this.isCorrect(index) ? 'is-correct' : 'is-incorrect';
    return empty ? 'is-empty' : 'is-filled';
  }

  /** @param {number} index */
  renderMark(index) {
    const right = this.isCorrect(index);
    const reveal = !right && !this.attemptsRemain && readOwn(this.config, 'showAnswers') === true;
    return html`<span
      class="mark wn-status ${right ? 'right wn-status--success' : 'wrong wn-status--danger'}"
      part="mark"
      id=${`mark-${index}`}
      >${icon(right ? 'circle-check' : 'circle-x')}${this.text(right ? 'mark.correct' : 'mark.incorrect')}${
        reveal ? html`. ${this.text('answer', { answer: this.answers[index] })}` : nothing
      }</span
    >`;
  }

  renderCheck() {
    return html`
      <button
        type="button"
        class="action wn-btn wn-btn--primary check"
        part="check"
        @click=${() => this.check()}
      >
        ${this.text('action.check')}
      </button>
    `;
  }

  renderResult() {
    const total = this.pairs.length;
    const correct = this.pairs.filter((_, index) => this.isCorrect(index)).length;
    return html`
      <p class="summary" part="summary" tabindex="-1">
        ${this.text('summary', { correct, total })}
      </p>
      ${
        this.attemptsRemain && correct < total
          ? html`<button
              type="button"
              class="action wn-btn wn-btn--secondary retry"
              part="retry"
              @click=${() => this.retry()}
            >
              ${icon('retry')} ${this.text('action.retry')}
            </button>`
          : nothing
      }
    `;
  }

  /** @param {Map<string, unknown>} changed */
  updated(changed) {
    super.updated(changed);
    syncSlotSelects(this.renderRoot, 'select[data-slot]', this.responses);
  }
}

export { WebnubsMatching as WidgetClass };
