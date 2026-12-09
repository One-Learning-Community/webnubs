// webnubs-fill-blanks: a widget generated from `@webnubs/nub-kit`, in which a learner fills the
// blanks of an authored passage and checks them.
//
// The passage marks each blank inline as `{{answer|alternative}}` (`src/blanks.js`). The nub
// splits the passage at the markers before Markdown, renders each text segment through the
// host-provided inline renderer, and renders each blank as a native control: a text input
// (typed), or a <select> over the word bank styled as a word slot (word bank). Drag and drop is
// a second interface that writes the same selects (`@webnubs/widget-base/drag`). Checking judges every blank, scores the share that are right, marks each blank as
// text and icon, and says the total once through the host's `announce`.
//
// The protocol plumbing is imported from the `@webnubs/widget-base` subpaths (`./state`,
// `./text`, `./slots`, `./attempts`, `./drag`): the bounded state calls, the record envelope and its discard report,
// the config gate, the `attempt.started` guard, catalog text and direction, and the bank's
// seeded order, move-on-choose and select sync, the scored-attempt loop, and word dragging. What is here is this nub's
// own. No custom keyboard: every blank is a native control.
//
// Plain JS with `static properties`, no decorators, following `widgets/mcq/src/index.js`,
// whose header gives the reasons at length. Three rules shape this file:
//
// - Lit, `@webnubs/widget-base` and `@webnubs/markdown` are HOST-PROVIDED (MODULE-001). They
//   are externalised by the build and are peer dependencies, never bundled. Import them only
//   by specifiers a host maps by name: `lit`, `@webnubs/markdown`, and the `@webnubs/widget-base`
//   exports. A host's import map is not obliged to map any other subpath.
// - Nothing is read from the environment (A11Y-012). Language and preferences arrive as
//   pushed properties; no media feature is queried and no document attribute is read.
// - No live region, including through a role with implicit live semantics (A11Y-005). What a
//   screen-reader user must hear goes through the host's `announce` service.
// - The learner's text reaches the page only through the `.value` property of its own input.
//   It is never parsed, never interpolated into markup and never placed in an attribute.

import { css, html, nothing } from 'lit';
import { validate } from '@webnubs/content-validate';
import { parseInline } from '@webnubs/markdown';
import { renderMarkdown } from '@webnubs/markdown-lit';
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
import {
  attemptLimit,
  attemptsRemain,
  recordScoredAttempt,
  retryResponses,
  scoreAttempt,
} from '@webnubs/widget-base/attempts';
import { attachSlotDrag } from '@webnubs/widget-base/drag';
import { placeEntry, syncSlotSelects } from '@webnubs/widget-base/slots';
import { createTextResolver, directionFor } from '@webnubs/widget-base/text';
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

/** Every diagnostic this nub writes starts with its own name, so an operator can grep it. */
const LOG_PREFIX = '[webnubs-fill-blanks]';

/** The locale used when the host has pushed none. */
const DEFAULT_LOCALE = 'en';

/** Permitted link schemes, as a set (TEXT-009, TEXT-011). */
const PERMITTED_SCHEMES = Object.freeze(new Set(['https:']));

/** The id of the element that names the activity group, unique within this shadow root. */
const LABEL_ID = 'fill-blanks-label';

// ── Text ─────────────────────────────────────────────────────────────────────────────────

/**
 * Resolve one display string from this nub's bundled catalogs by the host-pushed content
 * language (A11Y-010). Keys are written without the `webnubs-fill-blanks.` prefix. An unresolved
 * entry renders the full key verbatim: loud and searchable beats blank (FORM-033, FORM-034).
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
  static capabilities = capabilities;

  static styles = styles;

  /**
   * The deadline on every state read and write, in milliseconds (CHANNEL-014). Static, so a
   * test subclass can shorten it and a page cannot set it on an element.
   */
  static stateDeadlineMs = STATE_DEADLINE_MS;

  /**
   * Everything the host supplies is a property, never an attribute (LIFECYCLE-023, A11Y-002).
   * The rest is this nub's own state and is not settable from outside.
   */
  static properties = {
    config: { attribute: false },
    contentLanguage: { attribute: false },
    reducedMotion: { attribute: false },
    contrast: { attribute: false },
    contentInstanceId: { attribute: false },
    widgetId: { attribute: false },

    responses: { state: true },
    attempts: { state: true },
    checked: { state: true },
    best: { state: true },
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

    /** One per blank, in passage order: the learner's string, or null when untouched. */
    this.responses = [];
    this.attempts = 1;
    this.checked = false;
    /** The best score across checked attempts, in [0, 1], or null before any check. */
    this.best = null;

    // Not reactive. Whether `attempt.started` has been emitted for the attempt in progress.
    this.attemptUnderway = false;
    // Whether the learner has done anything on this page, which a late record must not undo.
    this.learnerActed = false;
    // The lifetime of every call this nub issues, aborted on disconnection (LIFECYCLE-014).
    this.calls = new AbortController();
    // The schema verdict, memoised per config object (FORM-026).
    this.configGate = createConfigGate(validate);
    // The parsed passage, memoised per config object.
    this.parsedFor = undefined;
    this.parsedPassage = undefined;
    this.bankFor = undefined;
    this.bankWords = [];
    // The stored record, read once the host and a valid config exist, and read again after a
    // move cut the read short (F-87). A restore is not an attempt and emits nothing.
    this.restore = createRestore(this, {
      ready: () => this.services !== undefined && this.isValidConfig(),
      apply: (value) => this.applyStoredState(value),
    });
    this.addController(this.restore);
    this.pendingFocus = null;
    // The key of the activity on screen, so an unchanged config does not reset it.
    this.activityKey = undefined;
  }

  connectedCallback() {
    // Reconnected: disconnection aborted the lifetime every call runs under (LIFECYCLE-014), so
    // calls from here on get a new one, or every later state write settles aborted (F-81).
    if (this.calls.signal.aborted) this.calls = new AbortController();
    super.connectedCallback();
    // Reconnected after a render: the root is reused, so dragging is attached again here.
    if (this.hasUpdated) this.attachDrag();
  }

  disconnectedCallback() {
    // Aborting settles every bounded call as `aborted` without the host's cooperation.
    this.calls.abort();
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
    announceOrWarn(
      this.services,
      resolveText(this.contentLanguage, `drag.${type}`, {
        values: { word: label, n: (slot ?? 0) + 1 },
      }),
      LOG_PREFIX,
    );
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
   * The passage, parsed once per config object. Only meaningful for a schema-valid config.
   *
   * @returns {ReturnType<typeof parsePassage>}
   */
  get parsed() {
    if (this.parsedFor !== this.config) {
      this.parsedFor = this.config;
      const passage = readOwn(this.config, 'passage');
      this.parsedPassage = parsePassage(typeof passage === 'string' ? passage : '');
    }
    return this.parsedPassage;
  }

  /**
   * The schema verdict and the passage's markers, which a schema without `pattern` cannot
   * check: no blank, an unclosed `{{` or an empty blank is an unusable config, and the nub
   * shows its notice rather than a partial activity (LIFECYCLE-010, FORM-026).
   *
   * @returns {boolean}
   */
  isValidConfig() {
    return this.configGate(this.config, formSchema) && this.parsed.ok;
  }

  /** @returns {'typed' | 'word-bank'} */
  get presentation() {
    return readOwn(this.config, 'presentation') === 'word-bank' ? 'word-bank' : 'typed';
  }

  /**
   * The word bank, built once per config: each blank's FIRST answer plus the distractors, in
   * an order fixed by the passage. A word that answers two blanks is two entries; blanks hold
   * entry indices, so two identical words are told apart. Empty in the typed presentation.
   *
   * @returns {string[]}
   */
  get bank() {
    if (this.bankFor !== this.config) {
      this.bankFor = this.config;
      const distractors = readOwn(this.config, 'distractors');
      this.bankWords =
        this.presentation === 'word-bank' && this.parsed.ok
          ? buildBank(
              this.parsed.blanks,
              Array.isArray(distractors)
                ? distractors
                    .map((item) => readOwn(item, 'word'))
                    .filter((word) => typeof word === 'string' && word !== '')
                : [],
              readOwn(this.config, 'passage'),
            )
          : [];
    }
    return this.bankWords;
  }

  /** @returns {string[][]} Each blank's accepted answers, first canonical. */
  get blankAnswers() {
    return this.parsed.ok ? this.parsed.blanks : [];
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

  /**
   * What the learner's responses are made against: the blanks' answers (typed) or the bank in
   * its order (word bank). It keys the stored record, and a config that keeps it is the same
   * activity, whatever else changed in it.
   */
  get stateKey() {
    return this.presentation === 'word-bank'
      ? `word-bank:${JSON.stringify(this.bank)}`
      : `typed:${JSON.stringify(this.blankAnswers)}`;
  }

  /** @param {Map<string, unknown>} changed */
  willUpdate(changed) {
    super.willUpdate?.(changed);
    // A config is often pushed again unchanged, or with only its prose or limits edited. Only
    // a different activity (another key) starts over, and it then reads its own record.
    if (changed.has('config') && this.isValidConfig() && this.stateKey !== this.activityKey) {
      this.activityKey = this.stateKey;
      this.responses = this.blankAnswers.map(() => null);
      this.attempts = 1;
      this.checked = false;
      this.best = null;
      this.attemptUnderway = false;
      this.learnerActed = false;
      this.restore.reset();
    }
  }

  // ── The interaction ────────────────────────────────────────────────────────────────────

  /**
   * The learner changed one blank. The first change of an attempt starts it; the response
   * is recorded on Check, not here.
   *
   * @param {number} index
   * @param {string | null} value
   */
  respond(index, value) {
    if (this.checked || !this.isValidConfig()) return;
    this.learnerActed = true;
    beginAttempt(this, this.services, LOG_PREFIX);
    const responses = [...this.responses];
    responses[index] = value;
    this.responses = responses;
    this.persist();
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
    const message =
      from !== -1
        ? resolveText(this.contentLanguage, 'moved', {
            values: { word, from: from + 1, to: index + 1 },
          })
        : resolveText(this.contentLanguage, 'placed', { values: { word, n: index + 1 } });
    announceOrWarn(this.services, message, LOG_PREFIX);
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
    this.learnerActed = true;
    beginAttempt(this, this.services, LOG_PREFIX);

    const judged = this.blankAnswers.map((_, index) => this.isCorrect(index));
    const { correct, total, best } = scoreAttempt(judged, this.best);
    this.best = best;
    this.checked = true;

    // Complete when nothing is left to improve or no attempt is left to improve it with.
    recordScoredAttempt(
      this.services,
      judged.map((right, index) => ({
        itemId: `blank-${index + 1}`,
        itemKind: this.presentation === 'word-bank' ? 'matching' : 'text-entry',
        response: this.responseText(index),
        judgement: right ? 'correct' : 'incorrect',
      })),
      {
        score: this.best,
        complete: correct === total || !this.attemptsRemain,
        summary: this.summaryText(correct, total),
      },
      LOG_PREFIX,
    );

    this.pendingFocus = '.summary';
    this.persist();
  }

  /**
   * Start a new attempt: keep what is right, clear what is wrong, and put the learner in the
   * first cleared blank.
   */
  retry() {
    if (!this.checked || !this.attemptsRemain) return;
    this.learnerActed = true;
    const judged = this.blankAnswers.map((_, index) => this.isCorrect(index));
    const { responses, firstCleared } = retryResponses(this.responses, judged);
    this.responses = responses;
    this.attempts += 1;
    this.checked = false;
    this.attemptUnderway = false;
    this.pendingFocus = firstCleared === -1 ? null : `[data-blank="${firstCleared}"]`;
    this.persist();
  }

  /**
   * @param {number} correct
   * @param {number} total
   */
  summaryText(correct, total) {
    return resolveText(this.contentLanguage, 'summary', { values: { correct, total } });
  }

  // ── Learner state ──────────────────────────────────────────────────────────────────────

  /** The context a stored record is decoded against: this passage, this presentation. */
  get stateContext() {
    return {
      blankCount: this.blankAnswers.length,
      presentation: this.presentation,
      bankSize: this.bank.length,
      key: this.stateKey,
    };
  }

  /**
   * Apply a found record. `this.restore` reads it once the host and a valid config exist; a
   * restore is not an attempt and emits nothing. An unsuccessful read and a read that found
   * nothing both mean "no prior state" (LIFECYCLE-019) and never reach here.
   *
   * @param {unknown} value
   */
  applyStoredState(value) {
    const decoded = decodeState(value, this.stateContext);
    if (decoded.discarded) {
      this.reportDiscard(decoded.reason);
      return;
    }
    // What the learner did on this page since connecting is newer than the record.
    if (this.learnerActed) return;

    const model = decoded.model;
    this.responses = model.responses;
    this.attempts = model.attempts;
    this.checked = model.checked;
    this.best = model.best;
    this.attemptUnderway = model.checked || model.responses.some((response) => response !== null);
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
        responses: this.responses,
        attempts: this.attempts,
        checked: this.checked,
        best: this.best,
        key: this.stateKey,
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
   * FOCUS-001: no arguments, synchronous, and reports whether focus landed in this nub. The
   * target is the first blank: where a learner tabbing in would land (FOCUS-002, FOCUS-005).
   *
   * @returns {boolean}
   */
  focus() {
    if (!this.isConnected) return false;
    const root = this.renderRoot;
    if (root === null || root === undefined) return false;
    if (typeof this.checkVisibility === 'function' && !this.checkVisibility()) return false;

    // A checked word bank's selects are disabled, and cannot take focus.
    const target =
      root.querySelector('[data-blank]:not(:disabled)') ??
      root.querySelector('.action') ??
      root.querySelector('.summary');
    if (target === null) return false;

    target.focus();
    return root.activeElement === target;
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  /**
   * Nothing interactive before config (LIFECYCLE-010), an error notice for a config that
   * fails its schema or its markers, and never a partial activity.
   */
  renderWidget() {
    if (!this.hasConfig()) return this.wrap(this.renderNotice('empty'));
    if (!this.isValidConfig()) return this.wrap(this.renderNotice('error'));
    return this.wrap(this.renderActivity());
  }

  /**
   * The root region: language and direction from the pushed tag, and the pushed preferences
   * as custom properties (A11Y-010, A11Y-011).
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
    const instructions = readOwn(this.config, 'instructions');
    const max = this.maxAttempts;
    return html`
      <div class="activity" role="group" aria-labelledby=${LABEL_ID}>
        <p class="instructions" part="instructions" id=${LABEL_ID}>
          ${
            typeof instructions === 'string' && instructions !== ''
              ? this.renderInline(instructions)
              : resolveText(language, 'group.default')
          }
        </p>
        ${
          max === null
            ? nothing
            : html`<p class="attempts">
                ${resolveText(language, 'attempt.counter', { values: { n: this.attempts, max } })}
              </p>`
        }
        ${this.presentation === 'word-bank' ? this.renderBank() : nothing}
        <div class="passage" part="passage">
          ${this.parsed.segments.map((segment) =>
            segment.kind === 'text'
              ? this.renderSegment(segment.text)
              : this.renderBlank(segment.index),
          )}
        </div>
        ${this.checked ? this.renderResult() : this.renderCheck()}
      </div>
    `;
  }

  /** The bank as a list the learner reads; the blanks are where they choose. */
  renderBank() {
    const language = this.contentLanguage;
    return html`
      <ul class="bank" part="bank" aria-label=${resolveText(language, 'bank.label')}>
        ${this.bank.map((word, entry) => {
          const used = this.responses.includes(entry);
          return html`<li
            class=${used ? 'used' : ''}
            data-word=${word}
            data-entry=${entry}
            ?data-used=${used}
          >
            ${word}${used ? html` <span>${resolveText(language, 'bank.used')}</span>` : nothing}
          </li>`;
        })}
      </ul>
    `;
  }

  /**
   * One run of passage text between blanks. The renderer trims a run's edges, so the spaces
   * an author wrote beside a blank are put back outside it.
   *
   * @param {string} text
   */
  renderSegment(text) {
    const lead = /^\s/u.test(text) ? ' ' : '';
    const trail = /\s$/u.test(text) ? ' ' : '';
    return html`<span class="segment">${lead}${this.renderInline(text)}${trail}</span>`;
  }

  /** @param {number} index */
  renderBlank(index) {
    const total = this.blankAnswers.length;
    const label = resolveText(this.contentLanguage, 'blank.label', {
      values: { n: index + 1, total },
    });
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
          <option value="" ?selected=${response === null}>
            ${resolveText(this.contentLanguage, 'blank.choose')}
          </option>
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
    const language = this.contentLanguage;
    const right = this.isCorrect(index);
    const reveal = !right && !this.attemptsRemain && readOwn(this.config, 'showAnswers') === true;
    // The icon is CSS content with empty alternative text: seen, never read twice, and no
    // one-character text node for a contrast check to be unable to grade.
    return html`<span class="mark ${right ? 'right' : 'wrong'}" part="mark" id=${`mark-${index}`}
      >${resolveText(language, right ? 'mark.correct' : 'mark.incorrect')}${
        reveal
          ? html`.
            ${resolveText(language, 'answer', { values: { answer: this.blankAnswers[index][0] } })}`
          : nothing
      }</span
    >`;
  }

  renderCheck() {
    return html`
      <button type="button" class="action check" part="check" @click=${() => this.check()}>
        ${resolveText(this.contentLanguage, 'action.check')}
      </button>
    `;
  }

  renderResult() {
    const language = this.contentLanguage;
    const total = this.blankAnswers.length;
    const correct = this.blankAnswers.filter((_, index) => this.isCorrect(index)).length;
    return html`
      <p class="summary" part="summary" tabindex="-1">${this.summaryText(correct, total)}</p>
      ${
        this.attemptsRemain && correct < total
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
    this.syncSelects();
    this.applyPendingFocus();
  }

  /**
   * Make every word-bank select show its response. `?selected` sets an option's default,
   * which an engine may not re-apply to a select the learner has already changed, so the
   * value is also set after each render.
   */
  syncSelects() {
    syncSlotSelects(this.renderRoot, 'select[data-blank]', this.responses);
  }

  /** Perform a focus move a learner action asked for, after the render that made its target. */
  applyPendingFocus() {
    const selector = this.pendingFocus;
    if (selector === null) return;
    this.pendingFocus = null;
    this.renderRoot?.querySelector(selector)?.focus();
  }
}

export { WebnubsFillBlanks as WidgetClass };
