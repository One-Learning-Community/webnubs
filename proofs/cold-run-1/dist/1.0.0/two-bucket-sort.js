// acme-two-bucket-sort build 1.0.0
// acme-two-bucket-sort: a Grout widget.
//
// The learner places each item into one of two categories, by pointer (click a
// category, or drag the card onto a bucket) or by keyboard (each item is a
// single-answer selection: arrow keys, Home, End, Space/Enter). "Check answers"
// scores the sort.
//
// Plain HTMLElement, no imports. Written against the Grout spec 0.4.0-draft.

/** MODULE-011, MODULE-012: element class + vendor-prefixed suggested tag name. */
export const suggestedTagName = 'acme-two-bucket-sort';

/** CHANNEL-007, CHANNEL-008: frozen array of the services this widget calls. */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

const HOST_EVENT_TYPE = 'webnubs:host'; // CHANNEL-001
const PROTOCOL_REVISION = '0.4.0-draft';
const DECLARABLE = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);
const DEADLINE_MS = 5000; // CHANNEL-014 default
const STATE_VERSION = 1; // STATE-001
const CONTRAST_VALUES = ['no-preference', 'more', 'less', 'custom'];

/** Which pinned build this is; stamped by scripts/build.mjs. */
export const buildVersion = '1.0.0';

const STYLES = `
  /* acme-two-bucket-sort build ${buildVersion} */
  :host { display: block; font: 1rem/1.5 system-ui, sans-serif; color: #1a1a1a; }
  :host([hidden]) { display: none; }
  .root { border: 1px solid #6b6b6b; border-radius: 6px; padding: 1rem; background: #ffffff; }
  .prompt { margin: 0 0 0.75rem; font-weight: 600; }
  .zones { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; }
  @media (max-width: 40rem) { .zones { grid-template-columns: 1fr; } }
  .zone { border: 2px dashed #6b6b6b; border-radius: 6px; padding: 0.5rem; min-height: 6rem; background: #f7f7f7; }
  .zone.over { border-style: solid; border-color: #0b5394; background: #e8f0fa; }
  .zone-title { margin: 0 0 0.5rem; font-weight: 700; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  .card { border: 1px solid #6b6b6b; border-radius: 4px; padding: 0.5rem; background: #ffffff; cursor: grab; transition: box-shadow 150ms; }
  .card:hover { box-shadow: 0 1px 4px rgba(0,0,0,0.25); }
  .item-label { display: block; margin-bottom: 0.25rem; }
  .choices { display: flex; flex-wrap: wrap; gap: 0.25rem; }
  .choice { border: 1px solid #0b5394; border-radius: 999px; padding: 0.125rem 0.625rem; color: #0b5394; background: #ffffff; cursor: pointer; user-select: none; }
  .choice[aria-checked="true"] { background: #0b5394; color: #ffffff; }
  .choice[aria-disabled="true"] { cursor: default; }
  .choice:focus-visible, button:focus-visible { outline: 3px solid #b35900; outline-offset: 2px; }
  .verdict { display: block; margin-top: 0.25rem; font-weight: 700; }
  .verdict.correct { color: #1b5e20; }
  .verdict.incorrect { color: #a40000; }
  .actions { margin-top: 0.75rem; display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
  button { font: inherit; border: 1px solid #0b5394; border-radius: 4px; padding: 0.375rem 0.875rem; background: #0b5394; color: #ffffff; cursor: pointer; }
  button.secondary { background: #ffffff; color: #0b5394; }
  .summary, .save-error, .notice { margin: 0.5rem 0 0; }
  .save-error { color: #a40000; }
  .reduced-motion .card { transition: none; }
  .contrast-more .zone, .contrast-more .card, .contrast-more .root { border-color: #000000; border-width: 2px; }
  .contrast-more .choice { border-width: 2px; }
`;

// ---------------------------------------------------------------------------
// Host discovery and the widget's own default host (STANDALONE-003..007, CHANNEL-001..006)
// ---------------------------------------------------------------------------

function parseRevision(revision) {
  if (typeof revision !== 'string') return null;
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/.exec(revision);
  if (match === null) return null;
  return { major: Number(match[1]), minor: Number(match[2]) };
}

/** CHANNEL-004: majors equal, host minor >= widget minor. */
function isCompatible(hostRevision, widgetRevision) {
  const host = parseRevision(hostRevision);
  const widget = parseRevision(widgetRevision);
  if (host === null || widget === null) return false;
  return host.major === widget.major && host.minor >= widget.minor;
}

function buildGrant(services, declared, widgetName) {
  const grant = {};
  for (const name of DECLARABLE) {
    grant[name] = declared.includes(name)
      ? services[name]
      : () => {
          throw new Error(
            `${widgetName} called the host service "${name}" without declaring it. ` +
              `Add "${name}" to the capabilities export of the widget's main module.`,
          );
        };
  }
  return Object.freeze(grant);
}

/**
 * The no-op default host (STANDALONE-005/007). Every service resolves successfully
 * with no effect. It is the one place this module reads the environment's
 * preferences: STANDALONE-005 makes the default host deliver what it can observe.
 */
function createDefaultHost() {
  const services = {
    async readState() {
      return { ok: true, found: false, value: undefined };
    },
    async writeState() {
      return { ok: true };
    },
    recordEvent() {},
    announce() {},
  };
  const observe = (query) => {
    try {
      return typeof globalThis.matchMedia === 'function' && globalThis.matchMedia(query).matches === true;
    } catch {
      return false;
    }
  };
  return {
    version: PROTOCOL_REVISION,
    connect({ capabilities: declared = [], widgetName = 'This widget' } = {}) {
      return buildGrant(services, declared, widgetName);
    },
    preferences() {
      let contrast = 'no-preference';
      if (observe('(prefers-contrast: more)')) contrast = 'more';
      else if (observe('(prefers-contrast: less)')) contrast = 'less';
      else if (observe('(prefers-contrast: custom)')) contrast = 'custom';
      return {
        contentLanguage: '',
        reducedMotion: observe('(prefers-reduced-motion: reduce)'),
        contrast,
      };
    },
  };
}

/** Dispatch discovery once and decide synchronously: default, incompatible, or connect. */
function acquireHost(element) {
  const detail = { version: null, connect: null };
  element.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));
  if (typeof detail.connect !== 'function') return { kind: 'default' };
  if (!isCompatible(detail.version, PROTOCOL_REVISION)) {
    return { kind: 'incompatible', hostRevision: detail.version };
  }
  return { kind: 'connect', connect: detail.connect, hostRevision: detail.version };
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

/**
 * Validate the config shape. Returns a normalised copy, or null when the config
 * cannot be used. Config is inert data: only strings are read from it, and they
 * only ever reach the DOM as text nodes (LIFECYCLE-009, ENVELOPE-019).
 */
function readConfig(config) {
  if (config === null || typeof config !== 'object' || Array.isArray(config)) return null;
  const { prompt, categories, items } = config;
  if (!Array.isArray(categories) || categories.length !== 2) return null;
  if (!Array.isArray(items) || items.length === 0) return null;
  const cats = [];
  for (const category of categories) {
    if (category === null || typeof category !== 'object') return null;
    if (!isNonEmptyString(category.id) || !isNonEmptyString(category.label)) return null;
    if (cats.some((c) => c.id === category.id)) return null;
    cats.push({ id: category.id, label: category.label });
  }
  const list = [];
  for (const item of items) {
    if (item === null || typeof item !== 'object') return null;
    if (!isNonEmptyString(item.id) || !isNonEmptyString(item.label)) return null;
    if (!cats.some((c) => c.id === item.category)) return null;
    if (list.some((i) => i.id === item.id)) return null;
    list.push({ id: item.id, label: item.label, category: item.category });
  }
  return {
    prompt: typeof prompt === 'string' ? prompt : '',
    categories: cats,
    items: list,
  };
}

// ---------------------------------------------------------------------------
// The element
// ---------------------------------------------------------------------------

let instanceCounter = 0;

export class WidgetClass extends HTMLElement {
  constructor() {
    super();
    // LIFECYCLE-001..005: initialise own fields only.
    this.attachShadow({ mode: 'open' }); // MODULE-020
    this._uid = `tbs${(instanceCounter += 1)}`;
    this._config = undefined;
    this._model = null; // normalised config, or null
    this._placements = new Map(); // itemId -> categoryId
    this._checked = false;
    this._attemptOpen = false;
    this._interacted = false; // learner acted before restore resolved
    this._saveFailed = false;
    this._summary = '';
    this._discovered = false;
    this._connection = null; // { mode, services, hostRevision }
    this._defaultHost = null;
    this._lifetime = null; // AbortController for the current connection to the document
    this._contentLanguage = undefined;
    this._reducedMotion = undefined;
    this._contrast = undefined;
    this._dragItem = null;
  }

  // ---- properties a host sets (LIFECYCLE-008, LIFECYCLE-023, A11Y-010/011) ----

  get config() {
    return this._config;
  }

  set config(value) {
    // LIFECYCLE-011: accept a replacement in place.
    this._config = value;
    const model = readConfig(value);
    this._model = model;
    if (model !== null) {
      for (const [itemId, categoryId] of [...this._placements]) {
        const item = model.items.find((i) => i.id === itemId);
        if (!item || !model.categories.some((c) => c.id === categoryId)) this._placements.delete(itemId);
      }
    } else {
      this._placements.clear();
    }
    this._checked = false;
    this._summary = '';
    this._render();
  }

  get contentLanguage() {
    return this._contentLanguage ?? '';
  }

  set contentLanguage(value) {
    this._contentLanguage = typeof value === 'string' ? value : '';
    this._render();
  }

  get reducedMotion() {
    return this._reducedMotion === true;
  }

  set reducedMotion(value) {
    this._reducedMotion = value === true;
    this._render();
  }

  get contrast() {
    return CONTRAST_VALUES.includes(this._contrast) ? this._contrast : 'no-preference';
  }

  set contrast(value) {
    this._contrast = value;
    this._render();
  }

  // ---- lifecycle ----

  connectedCallback() {
    this._lifetime = new AbortController();
    this._render();
    if (this._discovered) return; // CHANNEL-006: once, final.
    this._discovered = true;
    this._discover();
  }

  disconnectedCallback() {
    // LIFECYCLE-014: nothing is registered outside the subtree except in-flight
    // calls; abandon them.
    if (this._lifetime) this._lifetime.abort();
    this._lifetime = null;
  }

  _discover() {
    const acquired = acquireHost(this);
    if (acquired.kind === 'incompatible') {
      this._connection = { mode: 'incompatible', hostRevision: acquired.hostRevision };
      this._render();
      return;
    }
    if (acquired.kind === 'default') {
      const host = createDefaultHost();
      this._defaultHost = host;
      // STANDALONE-005: the default host delivers preferences before first render
      // where nobody else has set them.
      const prefs = host.preferences();
      if (this._contentLanguage === undefined) this._contentLanguage = prefs.contentLanguage;
      if (this._reducedMotion === undefined) this._reducedMotion = prefs.reducedMotion;
      if (this._contrast === undefined) this._contrast = prefs.contrast;
      this._connection = {
        mode: 'default',
        hostRevision: host.version,
        services: host.connect({ capabilities, widgetName: this.localName }),
      };
      this._render();
      this._restoreState();
      return;
    }
    let connecting;
    try {
      connecting = Promise.resolve(acquired.connect({ capabilities, widgetName: this.localName }));
    } catch {
      connecting = Promise.reject(new Error('connect threw'));
    }
    connecting.then(
      (services) => {
        if (services === null || typeof services !== 'object') {
          this._connection = { mode: 'unavailable', hostRevision: acquired.hostRevision };
          this._render();
          return;
        }
        this._connection = { mode: 'host', hostRevision: acquired.hostRevision, services };
        this._restoreState();
      },
      () => {
        this._connection = { mode: 'unavailable', hostRevision: acquired.hostRevision };
        this._render();
      },
    );
  }

  get _services() {
    return this._connection?.services;
  }

  /**
   * The state scope. The spec keys state by (content instance, widget) on the
   * host side and names no mechanism by which a widget learns either part, so
   * this passes what a host may have set as attributes.
   */
  get _scope() {
    return {
      contentInstanceId: this.getAttribute('content-instance-id') ?? '',
      widgetId: this.getAttribute('widget-id') ?? '',
    };
  }

  _signal() {
    const signals = [AbortSignal.timeout(DEADLINE_MS)];
    if (this._lifetime) signals.push(this._lifetime.signal);
    return AbortSignal.any(signals);
  }

  /** CHANNEL-014: the deadline lives here, independent of the host. */
  _withDeadline(call, signal) {
    return new Promise((resolve) => {
      if (signal.aborted) {
        resolve({ ok: false, code: 'aborted' });
        return;
      }
      const onAbort = () => resolve({ ok: false, code: signal.reason?.name === 'TimeoutError' ? 'timeout' : 'aborted' });
      signal.addEventListener('abort', onAbort, { once: true });
      let pending;
      try {
        pending = Promise.resolve(call());
      } catch {
        pending = Promise.resolve({ ok: false, code: 'transport' });
      }
      pending.then(
        (answer) => {
          signal.removeEventListener('abort', onAbort);
          resolve(answer);
        },
        () => {
          signal.removeEventListener('abort', onAbort);
          resolve({ ok: false, code: 'transport' });
        },
      );
    });
  }

  async _restoreState() {
    const services = this._services;
    if (!services) return;
    const signal = this._signal();
    const answer = await this._withDeadline(() => services.readState(this._scope, { signal }), signal);
    // LIFECYCLE-019: unsuccessful or absent means no prior state.
    if (answer?.ok !== true || answer.found !== true) return;
    // The learner already acted while the read was in flight; their current work wins.
    if (this._interacted) return;
    const restored = this._interpretState(answer.value);
    if (restored === null) return; // STATE-003/004/005: discard, start clean.
    this._placements = restored.placements;
    this._checked = restored.checked;
    this._attemptOpen = restored.attemptOpen;
    if (this._checked) this._summary = this._summaryText(this._score().correct);
    this._render();
  }

  /** Returns the restored model, or null to discard. Never partially adopts. */
  _interpretState(value) {
    if (value === null || typeof value !== 'object') return null;
    if (value.stateVersion !== STATE_VERSION) return null;
    const payload = value.payload;
    if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return null;
    const { placements, checked, attemptOpen } = payload;
    if (placements === null || typeof placements !== 'object' || Array.isArray(placements)) return null;
    if (typeof checked !== 'boolean' || typeof attemptOpen !== 'boolean') return null;
    const model = this._model;
    const map = new Map();
    for (const [itemId, categoryId] of Object.entries(placements)) {
      if (typeof categoryId !== 'string') return null;
      if (model !== null) {
        if (!model.items.some((i) => i.id === itemId)) return null;
        if (!model.categories.some((c) => c.id === categoryId)) return null;
      }
      map.set(itemId, categoryId);
    }
    return { placements: map, checked, attemptOpen };
  }

  async _saveState() {
    const services = this._services;
    if (!services || !this.isConnected) return;
    const value = {
      stateVersion: STATE_VERSION,
      payload: {
        placements: Object.fromEntries(this._placements),
        checked: this._checked,
        attemptOpen: this._attemptOpen,
      },
    };
    const signal = this._signal();
    const answer = await this._withDeadline(() => services.writeState(this._scope, value, { signal }), signal);
    // LIFECYCLE-020, STATE-019: only an ok response is success.
    const failed = answer?.ok !== true;
    if (failed !== this._saveFailed) {
      this._saveFailed = failed;
      this._render();
    }
  }

  _record(event) {
    // LIFECYCLE-013: never while disconnected. LIFECYCLE-021: fire and forget.
    if (!this.isConnected) return;
    try {
      this._services?.recordEvent(event);
    } catch {
      // A host defect is not the learner's problem.
    }
  }

  _announce(message) {
    if (!this.isConnected) return;
    try {
      this._services?.announce(message);
    } catch {
      // LIFECYCLE-022: never depend on delivery.
    }
  }

  // ---- learner actions ----

  _beginAttemptIfNeeded() {
    this._interacted = true;
    if (this._attemptOpen) return;
    this._attemptOpen = true;
    this._record({ verb: 'attempt.started', payload: {} }); // TELEMETRY-005/006
  }

  _place(itemId, categoryId) {
    if (this._checked || this._model === null) return;
    if (this._placements.get(itemId) === categoryId) return;
    this._beginAttemptIfNeeded();
    if (categoryId === null) this._placements.delete(itemId);
    else this._placements.set(itemId, categoryId);
    this._render();
    this._saveState();
  }

  _score() {
    const model = this._model;
    let correct = 0;
    for (const item of model.items) if (this._placements.get(item.id) === item.category) correct += 1;
    return { correct, total: model.items.length };
  }

  _summaryText(correct) {
    return `You sorted ${correct} of ${this._model.items.length} items correctly.`;
  }

  _check() {
    if (this._checked || this._model === null) return;
    this._beginAttemptIfNeeded();
    const model = this._model;
    let responded = 0;
    for (const item of model.items) {
      const placed = this._placements.get(item.id);
      if (placed === undefined) continue;
      responded += 1;
      this._record({
        verb: 'item.responded',
        payload: {
          itemId: item.id,
          itemKind: 'matching',
          response: placed,
          judgement: placed === item.category ? 'correct' : 'incorrect',
        },
      });
    }
    const { correct, total } = this._score();
    // TELEMETRY-028: an attempt with no responses ends 0 / incomplete.
    this._record({
      verb: 'result.scored',
      payload: responded === 0 ? { score: 0, complete: false } : { score: correct / total, complete: true },
    });
    this._checked = true;
    this._attemptOpen = false;
    this._summary = this._summaryText(correct);
    this._render();
    this._announce(this._summary);
    this._saveState();
  }

  _reset() {
    if (this._model === null) return;
    this._placements.clear();
    this._checked = false;
    this._summary = '';
    this._render();
    this._saveState();
    // Keep focus inside the widget: the reset button is gone, so focus the first item.
    const first = this.shadowRoot.querySelector('.choice[tabindex="0"]');
    if (first) first.focus();
  }

  // ---- FOCUS-001..006 ----

  focus() {
    if (!this.isConnected) return false;
    if (this.getClientRects().length === 0) return false; // hidden or collapsed
    if (this._model === null) return false; // not hydrated / no focusable content
    const target =
      this.shadowRoot.querySelector('.choice[tabindex="0"]') ?? this.shadowRoot.querySelector('button');
    if (!target) return false;
    target.focus();
    return this.shadowRoot.activeElement === target;
  }

  // ---- rendering (DOM construction only, never markup strings) ----

  _el(tag, attrs = {}, text) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      node.setAttribute(name, value === true ? '' : String(value));
    }
    if (text !== undefined) node.textContent = text;
    return node;
  }

  _render() {
    const root = this.shadowRoot;
    if (!root) return;
    // Remember focus so a re-render does not drop it (FOCUS-006: never *take* it).
    const active = root.activeElement;
    const focusKey = active?.dataset?.focusKey ?? null;

    const style = this._el('style');
    style.textContent = STYLES;
    const wrapper = this._el('div', { class: 'root' });
    if (this.reducedMotion) wrapper.classList.add('reduced-motion');
    if (this.contrast === 'more') wrapper.classList.add('contrast-more');
    if (this._contentLanguage) wrapper.setAttribute('lang', this._contentLanguage);

    const mode = this._connection?.mode;
    if (mode === 'incompatible' || mode === 'unavailable') {
      // CHANNEL-005: visible refusal naming both revisions, no internals.
      const text =
        mode === 'incompatible'
          ? `This activity cannot run here. This page provides version ${this._connection.hostRevision} ` +
            `of the interactive content protocol, and this activity needs version ${PROTOCOL_REVISION}. ` +
            'Update the page or the activity so that the two agree.'
          : `This activity cannot run here. This page provides version ${this._connection.hostRevision} ` +
            'of the interactive content protocol but did not finish connecting to this activity.';
      wrapper.append(this._el('p', { class: 'notice' }, text));
      root.replaceChildren(style, wrapper);
      return;
    }

    const model = this._model;
    if (model === null) {
      // LIFECYCLE-010: nothing interactive before a usable configuration arrives.
      const text =
        this._config === undefined
          ? 'This sorting activity is waiting for its content.'
          : 'This sorting activity’s content is incomplete, so it cannot be shown.';
      wrapper.append(this._el('p', { class: 'notice' }, text));
      root.replaceChildren(style, wrapper);
      return;
    }

    if (model.prompt) wrapper.append(this._el('p', { class: 'prompt', id: `${this._uid}-prompt` }, model.prompt));

    const zones = this._el('div', { class: 'zones' });
    const zoneDefs = [
      { id: null, label: 'Not yet sorted' },
      ...model.categories.map((c) => ({ id: c.id, label: c.label })),
    ];
    zoneDefs.forEach((zone, zoneIndex) => {
      const titleId = `${this._uid}-zone-${zoneIndex}`;
      const box = this._el('div', { class: 'zone', 'data-zone': zone.id ?? '' });
      box.append(this._el('p', { class: 'zone-title', id: titleId }, zone.label));
      const list = this._el('ul', { 'aria-labelledby': titleId });
      const members = model.items.filter((item) => (this._placements.get(item.id) ?? null) === zone.id);
      for (const item of members) list.append(this._renderCard(item, model));
      box.append(list);
      this._wireDropZone(box, zone.id);
      zones.append(box);
    });
    wrapper.append(zones);

    const actions = this._el('div', { class: 'actions' });
    if (!this._checked) {
      const check = this._el('button', { type: 'button', 'data-focus-key': 'check' }, 'Check answers');
      check.addEventListener('click', () => this._check());
      actions.append(check);
    } else {
      const again = this._el('button', { type: 'button', class: 'secondary', 'data-focus-key': 'reset' }, 'Try again');
      again.addEventListener('click', () => this._reset());
      actions.append(again);
    }
    wrapper.append(actions);
    if (this._summary) wrapper.append(this._el('p', { class: 'summary' }, this._summary));
    if (this._saveFailed) {
      wrapper.append(this._el('p', { class: 'save-error' }, 'Your latest answers could not be saved.'));
    }

    root.replaceChildren(style, wrapper);

    if (focusKey !== null) {
      const again = [...root.querySelectorAll('[data-focus-key]')].find((n) => n.dataset.focusKey === focusKey);
      if (again) again.focus();
    }
  }

  _renderCard(item, model) {
    const labelId = `${this._uid}-item-${model.items.indexOf(item)}`;
    const placed = this._placements.get(item.id) ?? null;
    const card = this._el('li', { class: 'card', draggable: this._checked ? null : 'true' });
    card.addEventListener('dragstart', (event) => {
      this._dragItem = item.id;
      try {
        event.dataTransfer.setData('text/plain', item.label);
        event.dataTransfer.effectAllowed = 'move';
      } catch {
        // Some engines restrict dataTransfer; the drag still works via _dragItem.
      }
    });
    card.addEventListener('dragend', () => {
      this._dragItem = null;
    });
    card.append(this._el('span', { class: 'item-label', id: labelId }, item.label));

    const group = this._el('div', { class: 'choices', role: 'radiogroup', 'aria-labelledby': labelId });
    const radios = model.categories.map((category, index) => {
      const checked = placed === category.id;
      const tabbable = placed === null ? index === 0 : checked;
      const radio = this._el(
        'div',
        {
          class: 'choice',
          role: 'radio',
          'aria-checked': checked ? 'true' : 'false',
          'aria-disabled': this._checked ? 'true' : null,
          tabindex: tabbable ? '0' : '-1',
          'data-focus-key': `${item.id}\u0000${category.id}`,
        },
        category.label,
      );
      radio.addEventListener('click', () => this._place(item.id, category.id));
      return radio;
    });
    // A11Y-013/015/016/017: one tab stop, arrows wrap, Home/End.
    radios.forEach((radio, index) => {
      radio.addEventListener('keydown', (event) => {
        const count = radios.length;
        let next = null;
        switch (event.key) {
          case 'ArrowRight':
          case 'ArrowDown':
            next = (index + 1) % count;
            break;
          case 'ArrowLeft':
          case 'ArrowUp':
            next = (index - 1 + count) % count;
            break;
          case 'Home':
            next = 0;
            break;
          case 'End':
            next = count - 1;
            break;
          case ' ':
          case 'Enter':
            event.preventDefault();
            this._place(item.id, model.categories[index].id);
            return;
          default:
            return;
        }
        event.preventDefault();
        if (this._checked) {
          radios[next].focus();
          return;
        }
        this._place(item.id, model.categories[next].id);
        // _place re-rendered: focus the equivalent radio in the moved card.
        const key = `${item.id}\u0000${model.categories[next].id}`;
        const target = [...this.shadowRoot.querySelectorAll('[data-focus-key]')].find(
          (n) => n.dataset.focusKey === key,
        );
        if (target) target.focus();
      });
      group.append(radio);
    });
    card.append(group);

    if (this._checked) {
      const right = placed === item.category;
      const text = placed === null ? 'Not sorted' : right ? 'Correct' : 'Incorrect';
      card.append(this._el('span', { class: `verdict ${right ? 'correct' : 'incorrect'}` }, text));
    }
    return card;
  }

  _wireDropZone(box, categoryId) {
    box.addEventListener('dragover', (event) => {
      if (this._dragItem === null || this._checked) return;
      event.preventDefault();
      box.classList.add('over');
    });
    box.addEventListener('dragleave', () => box.classList.remove('over'));
    box.addEventListener('drop', (event) => {
      event.preventDefault();
      box.classList.remove('over');
      const itemId = this._dragItem;
      this._dragItem = null;
      if (itemId !== null) this._place(itemId, categoryId);
    });
  }
}
