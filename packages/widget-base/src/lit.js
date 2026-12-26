// The `./lit` entry point: `WebNubsElement`, the Lit base class for a Grout widget.
//
// A widget written on it is an ordinary Lit element that declares what it is and writes what it
// does:
//
//     class Tally extends WebNubsElement {
//       static widgetName = 'acme-tally';          // its suggested tag name
//       static capabilities = capabilities;          // the services it calls (CHANNEL-007)
//       static catalog = en;                         // its runtime text
//       static state = { version: 1, encode, decode }; // or { read, write }: see ./core.js
//       static unconfigured = 'blank';               // optional: what shows before config
//       static empty = (config) => pointsOf(config).length < 2; // optional: nothing to do
//       static focusTarget = '.action';
//       saveState() { return { count: this.count }; }
//       restoreState(model) { this.count = model.count; }
//       renderActivity() { return html`…`; }
//     }
//
// Everything else is the base's: the six host-set inputs as properties never attributes, the
// host connection and the refusal notice, the empty and error notices, the root wrapper with
// `lang`, `dir` and the pushed preference classes, saving and restoring, the call lifetime
// across moves, telemetry and announcements, and the protocol `focus()`. All of it lives in the
// framework-free core (`./core.js`); this file only connects the core to Lit's lifecycle and
// draws what the core says to draw.
//
// No decorators and nothing that needs a compiler: what is written here is what runs, so
// copying it never makes our toolchain a prerequisite.
//
// This module imports `lit` and its own package's modules, nothing else.

import { LitElement, html, nothing, svg } from 'lit';

import { PROTOCOL_REVISION } from './codes.js';
import { createConfigCheck } from './check.js';
import { HOST_INPUTS, NOTICE_PARTS, createWidgetCore } from './core.js';
import { iconClass, iconShapes } from './icons.js';
import { preferenceStyleSheet } from './preferences.js';

/** The prototype in `object`'s chain that defines `name`: the class that wrote it. */
function definerOf(object, name) {
  let proto = Object.getPrototypeOf(object);
  while (proto !== null && !Object.hasOwn(proto, name)) proto = Object.getPrototypeOf(proto);
  return proto;
}

/**
 * The core's definition, read from a widget class's statics.
 *
 * @param {Record<string, any>} widget The widget's class.
 * @param {string} [fallbackName] Its tag name, when it declares no `widgetName`.
 * @returns {import('./core.js').WidgetDefinition}
 */
function definitionOf(widget, fallbackName) {
  return {
    name: widget.widgetName ?? fallbackName,
    capabilities: widget.capabilities,
    revision: widget.protocolRevision,
    catalog: widget.catalog,
    catalogPrefix: widget.catalogPrefix,
    state: widget.state,
    unconfigured: widget.unconfigured,
    empty: widget.empty,
    emptyPointer: widget.emptyPointer,
    extraChecks: widget.extraChecks,
    focusTarget: widget.focusTarget,
  };
}

/** Each widget class's config check, with the name it was built for. */
const checks = new WeakMap();

/** Classes already told that they use the retired contract, so each is told once. */
const toldRetired = new WeakSet();

export class WebNubsElement extends LitElement {
  /**
   * The host services this widget calls (CHANNEL-008). Keep it identical to the module's frozen
   * `capabilities` export, which is the normative declaration (CHANNEL-007): write the array
   * once and use it in both places. Empty by default, and never a full grant.
   */
  static capabilities = Object.freeze([]);

  /** The specification revision this widget was written against (CHANNEL-003). */
  static protocolRevision = PROTOCOL_REVISION;

  /** Open, so the accessibility tier can traverse it. A closed root fails conformance. */
  static shadowRootOptions = { ...LitElement.shadowRootOptions, mode: 'open' };

  /**
   * Everything the host supplies is a property, never an attribute (LIFECYCLE-023, A11Y-002).
   * The preferences are pushed and never queried (A11Y-011, A11Y-012).
   */
  static properties = {
    config: { attribute: false },
    contentLanguage: { attribute: false },
    reducedMotion: { attribute: false },
    contrast: { attribute: false },
    contentInstanceId: { attribute: false },
    widgetId: { attribute: false },
  };

  /**
   * The widget's own styles, then the pushed-preference rules the root's `reduced-motion` and
   * `contrast-more` classes switch on. Added here so a widget that forgets the sheet still
   * honours the learner's preferences. The list is flattened and de-duplicated by Lit, so a
   * widget that lists the sheet itself gets it once.
   */
  static finalizeStyles(styles) {
    return super.finalizeStyles([styles ?? [], preferenceStyleSheet()]);
  }

  /**
   * The widget's verdict on a config, for a host to ask before publishing (LIFECYCLE-027..029):
   * `[]`, or one `{pointer, message}` per problem. Built from the same statics as the render
   * gate, so the two agree (LIFECYCLE-030). Static, synchronous, and needs no element or
   * document. Call it on the class: `WidgetClass.checkConfig(config, {locale})`.
   *
   * @param {unknown} config
   * @param {{locale?: string}} [options]
   * @returns {Array<{pointer: string, message: string}>}
   */
  static checkConfig(config, options) {
    // With no `widgetName`, render names the widget by its tag, and so the catalog prefix; the
    // check names it the same way once the class is registered. Before that there is no tag yet,
    // and `widget` stands in. Rebuilt when the name changes, which is once at most.
    const name =
      (typeof customElements === 'undefined' ? undefined : customElements.getName?.(this)) ??
      'widget';
    let cached = checks.get(this);
    if (cached === undefined || cached.name !== name) {
      cached = { name, check: createConfigCheck(definitionOf(this, name)) };
      checks.set(this, cached);
    }
    return cached.check(config, options);
  }

  #core;

  #memos = new Map();

  constructor() {
    super();
    for (const [name, value] of Object.entries(HOST_INPUTS)) this[name] = value;
    const widget = /** @type {typeof WebNubsElement & Record<string, any>} */ (this.constructor);
    const retired =
      typeof this.renderWidget === 'function' ? definerOf(this, 'renderWidget') : null;
    if (retired !== null && !toldRetired.has(retired)) {
      toldRetired.add(retired);
      // Loud, and no more: the page keeps going. Without this the root renders empty and
      // nothing says why.
      console.error(
        `${widget.widgetName ?? this.localName}: this widget defines renderWidget(), the ` +
          'retired contract, and the base never calls it, so it renders nothing. Write ' +
          'renderActivity() instead.',
      );
    }
    this.#core = createWidgetCore(this, definitionOf(widget, this.localName), {
      requestRender: () => this.requestUpdate(),
      root: () => this.renderRoot ?? null,
      save: () => this.saveState(),
      restore: (model) => this.restoreState(model),
    });
    const core = this.#core;
    this.addController({
      hostConnected: () => core.connected(),
      hostDisconnected: () => core.disconnected(),
      // A microtask later, not now: Lit calls `hostUpdated` BEFORE the element's own
      // `updated()`, and a widget syncs DOM there (true-false resets its tab stop). The focus
      // move a learner action asked for must land on the DOM as that sync leaves it. The
      // Solid adapter defers the same step the same way.
      hostUpdated: () => queueMicrotask(() => core.rendered()),
    });
  }

  // ── What a subclass writes ─────────────────────────────────────────────────────────────

  /** The activity, drawn once config is present and valid. */
  renderActivity() {
    return html``;
  }

  /** The model to save. Called by `save()`. */
  saveState() {
    return undefined;
  }

  /**
   * Apply a restored model. Called at most once per read, and never after the learner acted,
   * unless the state declares `restoreAfterAction`.
   *
   * @param {unknown} model
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the hook's signature
  restoreState(model) {}

  // ── What the base offers ───────────────────────────────────────────────────────────────

  /** The granted host services, once connected. */
  get services() {
    return this.#core.services;
  }

  /** The connection's lifetime signal. */
  get hostSignal() {
    return this.#core.hostSignal;
  }

  /** Catalog text in the pushed language, with `{placeholder}` values and an optional plural `count`. */
  text(key, values, count) {
    return this.#core.text(key, values, count);
  }

  /**
   * Save the learner's work now, bounded by `stateDeadlineMs`. `values` are extra placeholders
   * for the `diagnostic.notSaved` line (the failure `code` always wins).
   *
   * @param {Record<string, string | number>} [values]
   */
  save(values) {
    return this.#core.save(values);
  }

  /** Send a telemetry event; a throwing host costs a console line, never an exception. */
  record(verb, payload, extensions) {
    this.#core.record(verb, payload, extensions);
  }

  /** Announce through the host's live region (A11Y-005). */
  announce(text) {
    this.#core.announce(text);
  }

  /** Emit `attempt.started` once per attempt; true when this call started it. */
  beginAttempt() {
    return this.#core.beginAttempt();
  }

  /** End the attempt, so the next action starts a new one. */
  endAttempt() {
    this.#core.endAttempt();
  }

  /** Mark that the learner acted, so a late restore does not overwrite their work. */
  noteAction() {
    this.#core.noteAction();
  }

  /** Focus the element matching `selector` after the next render. */
  focusAfterRender(selector) {
    this.#core.focusAfterRender(selector);
  }

  /**
   * Keep what `make()` built until `input` changes, separately per `key`.
   *
   * For authored Markdown rendered to DOM nodes: handing Lit the same node on an unrelated
   * re-render leaves it in place, so focus on a link inside it survives. Give each place in the
   * template its own key; one node cannot sit in two places at once.
   *
   *     ${this.memo('statement', source, () => inline(source, { urlPolicy: httpsOnly }))}
   *
   * @template T
   * @param {string} key
   * @param {unknown} input
   * @param {() => T} make
   * @returns {T}
   */
  memo(key, input, make) {
    const held = this.#memos.get(key);
    if (held !== undefined && Object.is(held.input, input)) return held.value;
    const value = make();
    this.#memos.set(key, { input, value });
    return value;
  }

  /**
   * Begin a new activity in this element: the saved record is read again on the next render,
   * the learner has not yet acted in it, and no attempt is under way. For a config the host
   * replaced with different content (other answers, another bank); the widget clears its own
   * fields before calling it. A read issued before lands nowhere.
   */
  startOver() {
    this.#core.reset();
  }

  /** Mark an attempt restored from saved state as under way, without recording it again. */
  resumeAttempt() {
    this.#core.resumeAttempt();
  }

  hasConfig() {
    return this.#core.hasConfig();
  }

  isValidConfig() {
    return this.#core.isValidConfig();
  }

  /**
   * FOCUS-001: synchronous, and reports whether focus landed in this widget.
   *
   * @returns {boolean}
   */
  focus() {
    return this.#core.focus();
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  render() {
    if (this.#core.view() === 'refused') {
      return html`<p part="notice">${this.#core.refusalText()}</p>`;
    }
    return this.#renderWidget();
  }

  /** The root wrapper around a notice or the activity. Private: a subclass cannot replace it. */
  #renderWidget() {
    const core = this.#core;
    const view = core.view();
    const content =
      view === 'ready'
        ? this.#renderActivityOrNotice()
        : view === 'blank'
          ? nothing
          : this.#renderNotice(view === 'empty' ? 'empty' : 'error');
    return html`<div class=${core.rootClass} lang=${core.language} dir=${core.dir}>
      ${content}
    </div>`;
  }

  /**
   * The activity, or the error notice when drawing it throws. The settings were trusted (the
   * host checked them, FORM-055), so a throw means content reached this page that skipped that
   * check; the learner gets the notice, never an exception or a blank widget.
   */
  #renderActivityOrNotice() {
    try {
      return this.renderActivity();
    } catch (error) {
      this.#core.renderFailed(error);
      return this.#renderNotice('error');
    }
  }

  /**
   * Private, so a subclass's own `text()` or `renderNotice()` cannot change what the base draws.
   *
   * @param {'empty' | 'error'} kind
   */
  #renderNotice(kind) {
    const core = this.#core;
    const { notice, heading, body } = NOTICE_PARTS;
    return html`<div class=${notice} part=${notice}>
      <p class=${heading} part=${heading}>${core.text(`${kind}.heading`)}</p>
      <p class=${body} part=${body}>${core.text(`${kind}.body`)}</p>
    </div>`;
  }
}

/**
 * One shared icon (see `./icons`) as a Lit template, for a Lit widget's `render()`. The same
 * element `iconElement` builds: hidden, unfocusable, drawn in `currentColor`. Throws a
 * `RangeError` for a name the set does not have.
 *
 * @param {string} name One of `ICON_NAMES`.
 * @param {{dir?: boolean}} [options] `dir: true` for an icon that points along the reading direction.
 */
export function icon(name, options = {}) {
  const shapes = iconShapes(name).map(([shape, a]) =>
    shape === 'path'
      ? svg`<path d=${a.d}></path>`
      : svg`<circle cx=${a.cx} cy=${a.cy} r=${a.r}></circle>`,
  );
  // No whitespace text inside the icon: it has no text, and a test reads a grip's textContent.
  // prettier-ignore
  return html`<svg
    class=${iconClass(options)}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >${shapes}</svg>`;
}
