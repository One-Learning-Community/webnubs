// __NUB_NAME__: a widget generated from `@webnubs/nub-kit`.
//
// This file starts as the kit's skeleton. The skeleton is a nub already: the learner reads a
// prompt and presses "Mark as done". It carries no protocol plumbing of its own. The bounded
// state calls, the stored-record envelope and its discard report, the config gate, the
// `attempt.started` guard, catalog text and writing direction are imported from the
// `@webnubs/widget-base` subpaths (`./state`, `./text`), written once so a fix lands once.
// What is left here is the nub's own: its interaction, its notices, its styles and `focus()`,
// plus the link policy and the Markdown glue, which stay widget-bundled. Replace the
// interaction; keep the rest.
//
// Plain JS with `static properties`, no decorators, following `widgets/mcq/src/index.js`,
// whose header gives the reasons at length. Three rules shape this file:
//
// - Lit, `@webnubs/widget-base` and `@webnubs/markdown` are HOST-PROVIDED (MODULE-001). They
//   are externalised by the build and are peer dependencies, never bundled. Import them only
//   by specifiers a host maps by name: `lit`, `@webnubs/markdown`, and the `@webnubs/widget-base`
//   exports (`./lit`, `./state` for the state plumbing, `./keys-single` for a single-answer
//   keyboard, `./text` for catalog text and direction). A host's import map is not obliged to
//   map any other subpath, such as `lit/directives/*`.
// - Nothing is read from the environment (A11Y-012). Language and preferences arrive as
//   pushed properties; no media feature is queried and no document attribute is read.
// - No live region, including through a role with implicit live semantics (A11Y-005). What a
//   screen-reader user must hear goes through the host's `announce` service.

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
  decodeStateRecord,
  encodeStateRecord,
  hasExactKeys,
  readOwn,
  recordEventOrWarn,
  reportStateDiscard,
  writeStateBounded,
} from '@webnubs/widget-base/state';
import { createTextResolver, directionFor } from '@webnubs/widget-base/text';
import formSchema from '../form-schema.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };

/**
 * The tag name this module suggests to a host (MODULE-011, MODULE-012). The name's first word is
 * its vendor's prefix. The host decides the name it registers (MODULE-019), so nothing may depend
 * on this one.
 */
export const suggestedTagName = '__NUB_NAME__';

/**
 * The host services this nub calls (CHANNEL-007, CHANNEL-008). Frozen and readable without
 * instantiating the element; the class's static copy is assigned from it so the two cannot
 * drift.
 */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** Every diagnostic this nub writes starts with its own name, so an operator can grep it. */
const LOG_PREFIX = '[__NUB_NAME__]';

/** The locale used when the host has pushed none. */
const DEFAULT_LOCALE = 'en';

/** Permitted link schemes, as a set (TEXT-009, TEXT-011). */
const PERMITTED_SCHEMES = Object.freeze(new Set(['https:']));

/** The one stored-record version this nub reads and writes (STATE-001, STATE-020). */
const STATE_VERSION = 1;

// ── Text ─────────────────────────────────────────────────────────────────────────────────

/**
 * Resolve one display string from this nub's bundled catalogs by the host-pushed content
 * language (A11Y-010). Keys are written without the `__NUB_NAME__.` prefix. A language this
 * nub does not ship, or an unresolved or empty entry, renders the full key verbatim rather
 * than English or a blank: loud and searchable beats blank or a silent fallback (FORM-033,
 * FORM-034).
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

// ── Stored state ─────────────────────────────────────────────────────────────────────────

/**
 * This nub's payload, or `undefined` for anything it cannot interpret. The envelope, and
 * discarding a record whole, are `decodeStateRecord`'s (STATE-002..006); this is what the
 * stored work means. The skeleton's only record is `{stateVersion: 1, payload: {done: true}}`.
 *
 * @param {object} payload
 * @returns {{done: true} | undefined}
 */
function decodePayload(payload) {
  if (!hasExactKeys(payload, ['done'])) return undefined;
  return readOwn(payload, 'done') === true ? { done: true } : undefined;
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
  .prompt {
    margin: 0 0 0.75em;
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
  .action:focus-visible {
    outline: 3px solid currentColor;
    outline-offset: 2px;
  }
  .action[aria-disabled='true'] {
    cursor: default;
  }
  .status {
    margin: 0.75em 0 0;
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
class __NUB_CLASS__ extends WebNubsElement {
  static capabilities = capabilities;

  static styles = styles;

  /**
   * The deadline on every state read and write, in milliseconds (CHANNEL-014). Static, so a
   * test subclass can shorten it and a page cannot set it on an element.
   */
  static stateDeadlineMs = STATE_DEADLINE_MS;

  /**
   * Everything the host supplies is a property, never an attribute (LIFECYCLE-023, A11Y-002).
   * The preferences are pushed and never queried (A11Y-011, A11Y-012). `done` is this nub's
   * own state and is not settable from outside.
   */
  static properties = {
    config: { attribute: false },
    contentLanguage: { attribute: false },
    reducedMotion: { attribute: false },
    contrast: { attribute: false },
    contentInstanceId: { attribute: false },
    widgetId: { attribute: false },

    done: { state: true },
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

    this.done = false;

    // Not reactive. Whether `attempt.started` has been emitted for the attempt in progress.
    this.attemptUnderway = false;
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

  // ── The interaction ────────────────────────────────────────────────────────────────────

  /**
   * The learner pressed "Mark as done". The skeleton invents no score, so there is no
   * `result.scored`: one response, one announcement, one write.
   */
  markDone() {
    if (this.done || !this.isValidConfig()) return;

    // `attempt.started`, once per attempt and on a learner action only (TELEMETRY-006,
    // TELEMETRY-007).
    // Every host call here goes through the runtime's guard: a host that throws (a CHANNEL-015
    // defect) costs a console line, never the learner's saved work (F-86).
    beginAttempt(this, this.services, LOG_PREFIX);
    this.done = true;

    recordEventOrWarn(
      this.services,
      {
        verb: 'item.responded',
        payload: { itemId: 'prompt', itemKind: 'other', response: true, judgement: 'unjudged' },
      },
      LOG_PREFIX,
    );
    // One announcement per action (A11Y-007), through the host's region (A11Y-005).
    announceOrWarn(this.services, resolveText(this.contentLanguage, 'announce.done'), LOG_PREFIX);

    this.persist();
  }

  // ── Learner state ──────────────────────────────────────────────────────────────────────

  /**
   * Apply a found record. `this.restore` reads it; an unsuccessful read and a read that found
   * nothing both mean "no prior state" (LIFECYCLE-019) and never reach here.
   *
   * @param {unknown} value
   */
  applyStoredState(value) {
    const decoded = decodeStateRecord(value, STATE_VERSION, decodePayload);
    if (decoded.discarded) {
      this.reportDiscard(decoded.reason);
      return;
    }
    this.done = decoded.model.done;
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
      `${LOG_PREFIX} Stored learner state was discarded (${reason}). ` +
        'The activity has started from a clean state.',
    );
  }

  /**
   * Write the learner's work, bounded. A write that does not succeed changes nothing
   * visible: what the learner did still happened, only the saving of it failed.
   */
  persist() {
    const services = this.services;
    if (services === undefined) return;

    writeStateBounded(
      services,
      this.stateScope,
      encodeStateRecord(STATE_VERSION, { done: this.done === true }),
      this.calls.signal,
      this.constructor.stateDeadlineMs,
    ).then((answer) => {
      if (answer.ok === true) return;
      const code = typeof answer.code === 'string' ? answer.code : 'unknown';
      console.warn(`${LOG_PREFIX} Learner state was not saved (${code}).`);
    });
  }

  // ── Focus ──────────────────────────────────────────────────────────────────────────────

  /**
   * FOCUS-001: no arguments, synchronous, and reports whether focus landed in this nub.
   * Returns false when not connected, not rendered, hidden, or showing a notice with no
   * control (FOCUS-002). The answer is checked, not asserted (FOCUS-005).
   *
   * @returns {boolean}
   */
  focus() {
    if (!this.isConnected) return false;
    const root = this.renderRoot;
    if (root === null || root === undefined) return false;
    if (typeof this.checkVisibility === 'function' && !this.checkVisibility()) return false;

    const target = root.querySelector('.action');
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
    return html`
      <p class="prompt" part="prompt">${this.renderInline(readOwn(this.config, 'prompt'))}</p>
      <button
        type="button"
        class="action"
        part="action"
        aria-disabled=${this.done ? 'true' : nothing}
        @click=${() => this.markDone()}
      >
        ${resolveText(language, 'action.done')}
      </button>
      ${
        this.done
          ? html`<p class="status" part="status">${resolveText(language, 'status.done')}</p>`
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
}

export { __NUB_CLASS__ as WidgetClass };
