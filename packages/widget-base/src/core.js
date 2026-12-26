// The widget core: every piece of per-widget protocol wiring, written once, with no framework.
//
// A widget element holds one core. The core reads the element's host-set inputs, connects to
// the host, gates on config, saves and restores learner state, sends telemetry and
// announcements, resolves catalog text, and answers the protocol `focus()`. It never touches
// the DOM of the widget's own activity: an adapter (`./lit`, `./solid`) renders, and tells the
// core when it has. A widget author writes what is specific to their widget and nothing here.
//
// THE CORE KEEPS ITS STATE TO ITSELF. It defines no property on the element, so an adapter can
// hold it in a private field and a subclass written against an older base class, which assigns
// its own `calls`, `restore` and the like, never collides with it.
//
// Imports no bare specifier (`test/subpaths-import-nothing.test.js`).

import { connectHost } from './index.js';
import { renderHostAbsentNotice } from './host-absent-notice.js';
import { preferenceClasses } from './preferences.js';
import {
  STATE_DEADLINE_MS,
  announceOrWarn,
  beginAttempt,
  createRestore,
  decodeStateRecord,
  encodeStateRecord,
  recordEventOrWarn,
  reportStateDiscard,
  writeStateBounded,
} from './state.js';
import { createConfigCheck } from './check.js';
import { createTextResolver, directionFor } from './text.js';
import { PROTOCOL_REVISION } from './codes.js';

/** The inputs a host sets on every widget element, as properties, with their defaults. */
export const HOST_INPUTS = Object.freeze({
  config: null,
  contentLanguage: 'en',
  reducedMotion: false,
  contrast: 'normal',
  contentInstanceId: '',
  widgetId: '',
});

/**
 * The empty and error notices' markup, which both adapters draw from: a `div` with these class
 * and part names, holding a heading `p` then a body `p`. The names are a host styling surface
 * (each widget's `custom-elements.json` lists them as css parts), so they are written once.
 */
export const NOTICE_PARTS = Object.freeze({
  notice: 'notice',
  heading: 'notice-heading',
  body: 'notice-body',
});

const DEFAULT_LOCALE = 'en';

const FALLBACK = Object.freeze({
  discarded: (reason) =>
    `Stored learner state was discarded (${reason}). The activity has started from a clean state.`,
  notSaved: (code) => `Learner state was not saved (${code}).`,
});

/**
 * @typedef {object} WidgetDefinition
 * @property {string} name The widget's suggested tag name: the log prefix, and the catalog prefix
 *   unless `catalogPrefix` says otherwise.
 * @property {readonly string[]} capabilities The services it calls (CHANNEL-007).
 * @property {string} [revision] The protocol revision it was written against; defaults to this
 *   package's.
 * @property {Record<string, string>} [catalog] Its runtime catalog, in English.
 * @property {string} [catalogPrefix] Defaults to `${name}.`.
 * @property {EnvelopeState | OwnedState} [state] Its saved state; with none, nothing is read or
 *   written.
 * @property {'empty' | 'blank' | 'invalid' | 'ready'} [unconfigured] What it shows before a host
 *   sets a config: the empty notice (the default), its root wrapper with nothing in it, the error
 *   notice, or its activity.
 * @property {(config: unknown) => boolean} [empty] True when a config, present, gives a learner
 *   nothing to do (too few points, no cards). Shown as the empty notice, and checked before the
 *   extra checks, so the sharper sentence wins over the generic error. Never called without a
 *   config. A throw is the error notice (and `check.failed` from `checkConfig`).
 * @property {string} [emptyPointer] Where `checkConfig` puts the `empty` problem: a JSON Pointer to
 *   the field that is short (`/options`), `""` by default. Its message is the catalog's
 *   `check.empty`.
 * @property {(config: unknown) => ReadonlyArray<{pointer: string, key: string, values?: object}>} [extraChecks]
 *   The widget's own rules, the ones a form schema cannot state. Settings validity against the
 *   schema is the host's (FORM-055), so these meet a config of any shape; a throw is the error
 *   notice and `check.failed`. Each problem's `key` is resolved as `check.<…>` through the catalog with `values`. Part of validity: a problem
 *   here shows the error notice and is reported by `checkConfig` (LIFECYCLE-030).
 * @property {string | ((root: ShadowRoot) => Element | null)} [focusTarget] What `focus()` focuses.
 */

/**
 * A saved state the core keeps in the `{stateVersion, payload}` envelope (STATE-001, STATE-020).
 *
 * @typedef {object} EnvelopeState
 * @property {number} version The record version this widget reads and writes.
 * @property {(model: unknown) => unknown} encode The payload for a model.
 * @property {(payload: object) => unknown} decode The model for a payload, or `undefined` when it
 *   cannot be read.
 * @property {boolean} [restoreAfterAction] True for a widget whose record is a running count: a
 *   record that arrives after the learner acted is still handed to `restore`, which adds it to
 *   what the widget has. Without it, a late record is dropped and the learner's newer work stands.
 */

/**
 * A saved state whose stored value the widget owns, for a record that predates the envelope or
 * that can only be read against the current config. The core stores what `write` returns as it
 * is, and reports a discard with the reason `read` gives, as it reports its own.
 *
 * @typedef {object} OwnedState
 * @property {(model: unknown, config: unknown) => unknown} write The value to store.
 * @property {(value: unknown, config: unknown) => ({discarded: false, model: unknown} | {discarded: true, reason: string})} read
 *   The model for a stored value, read against the current config, or the reason it was
 *   discarded. A read that throws is a discard as `uninterpretable`.
 * @property {boolean} [restoreAfterAction] As for an envelope state.
 */

/** What a widget may show before a host sets a config. */
const UNCONFIGURED_VIEWS = Object.freeze(['empty', 'blank', 'invalid', 'ready']);

/**
 * The widget's state declaration as one read and one write, whichever shape it was written in.
 *
 * @param {string} name
 * @param {EnvelopeState | OwnedState | undefined} state
 * @returns {{read: (value: unknown, config: unknown) => {discarded: boolean, model?: unknown, reason?: string}, write: (model: unknown, config: unknown) => unknown} | null}
 */
function stateCodec(name, state) {
  if (state === undefined) return null;
  if (typeof state?.read === 'function' && typeof state.write === 'function') {
    return {
      write: (model, config) => state.write(model, config),
      read(value, config) {
        let result;
        try {
          result = state.read(value, config);
        } catch {
          return { discarded: true, reason: 'uninterpretable' };
        }
        if (result?.discarded === false) return { discarded: false, model: result.model };
        const reason = result?.discarded === true ? result.reason : undefined;
        return {
          discarded: true,
          reason: typeof reason === 'string' && reason !== '' ? reason : 'uninterpretable',
        };
      },
    };
  }
  if (typeof state?.encode === 'function' && typeof state.decode === 'function') {
    return {
      write: (model) => encodeStateRecord(state.version, state.encode(model)),
      read: (value) => decodeStateRecord(value, state.version, state.decode),
    };
  }
  throw new TypeError(
    `${name} declares a state that is neither {version, encode, decode} (the core keeps the ` +
      'record) nor {read, write} (the widget keeps it).',
  );
}

/**
 * @typedef {object} WidgetAdapter
 * @property {() => void} requestRender Draw again.
 * @property {() => (ShadowRoot | null)} root The element's render root, once there is one.
 * @property {() => unknown} save The widget's current model, to be encoded.
 * @property {(model: unknown) => void} restore Apply a decoded model.
 */

/**
 * Create the core for one widget element.
 *
 * @param {EventTarget & Record<string, any>} element The widget element: carries the host-set
 *   inputs and `isConnected`; its class may carry `stateDeadlineMs`.
 * @param {WidgetDefinition} definition
 * @param {WidgetAdapter} adapter
 */
export function createWidgetCore(element, definition, adapter) {
  const {
    name,
    capabilities = [],
    catalog,
    state,
    focusTarget,
    unconfigured = 'empty',
    empty,
  } = definition;
  if (typeof name !== 'string' || name === '') {
    throw new TypeError('createWidgetCore needs the widget name (its suggested tag name).');
  }
  if (!UNCONFIGURED_VIEWS.includes(unconfigured)) {
    throw new TypeError(
      `${name} declares unconfigured: ${String(unconfigured)}; it is one of ` +
        `${UNCONFIGURED_VIEWS.join(', ')}.`,
    );
  }
  const codec = stateCodec(name, state);
  const logPrefix = `[${name}]`;
  const resolveText = createTextResolver({
    catalogs: { en: catalog ?? {} },
    prefix: definition.catalogPrefix ?? `${name}.`,
    defaultLocale: DEFAULT_LOCALE,
  });
  // The render gate is the config check without its `empty` step, which `configView` asks
  // first and shows as its own notice: one function, so render and a host's `checkConfig`
  // cannot disagree (LIFECYCLE-030).
  const validityCheck = createConfigCheck({ ...definition, empty: undefined });
  let checked;
  let checkedValid = false;

  let connection = null;
  let lifetime = new AbortController();
  let learnerActed = false;
  let pendingFocus = null;
  const attempt = { attemptUnderway: false };

  const deadline = () => element.constructor?.stateDeadlineMs ?? STATE_DEADLINE_MS;
  const scope = () => ({
    contentInstanceId: element.contentInstanceId,
    widgetId: element.widgetId,
  });
  const services = () => connection?.services;
  const hasConfig = () => element.config !== null && element.config !== undefined;
  const isValidConfig = () => {
    if (!hasConfig()) return false;
    if (checked !== element.config) {
      checkedValid = validityCheck(element.config).length === 0;
      checked = element.config;
    }
    return checkedValid;
  };

  /**
   * What the config calls for, in the order the widgets have always checked it: no config,
   * nothing to do, a config the widget's own rules refuse, the activity.
   *
   * @returns {'empty' | 'blank' | 'invalid' | 'ready'}
   */
  const configView = () => {
    if (!hasConfig()) return unconfigured;
    // A throw here is the widget's rule meeting a shape it did not expect, which `checkConfig`
    // reports as `check.failed`; the render gate refuses it the same way (LIFECYCLE-030).
    try {
      if (typeof empty === 'function' && empty(element.config)) return 'empty';
    } catch {
      return 'invalid';
    }
    if (!isValidConfig()) return 'invalid';
    if (failedFor === element.config) return 'invalid';
    return 'ready';
  };

  /** The config the activity last failed to draw from; it stays refused until a new one comes. */
  let failedFor;

  /**
   * The adapter's report that drawing the activity threw (FORM-055: the settings were trusted,
   * and these were not what the widget's schema promised). The widget shows its error notice
   * for this config, and the reason goes to the console once, not on every redraw.
   *
   * @param {unknown} error
   */
  const renderFailed = (error) => {
    if (failedFor === element.config) return;
    failedFor = element.config;
    console.error(
      `${logPrefix} could not draw its activity from these settings, so it shows its error ` +
        'notice. Settings are checked by the host when it accepts content (FORM-055).',
      error,
    );
    adapter.requestRender();
  };

  /** Catalog text, or the fixed English fallback when the catalog lacks the key. */
  function diagnostic(key, values, fallback) {
    const prefixKey = (definition.catalogPrefix ?? `${name}.`) + key;
    const resolved = resolveText(DEFAULT_LOCALE, key, { values });
    return `${logPrefix} ${resolved === prefixKey ? fallback : resolved}`;
  }

  // The restore reads through an object shaped the way `createRestore` expects, so the core
  // never has to put `calls`, `services` or `stateScope` on the element itself.
  const carrier = {
    get services() {
      return services();
    },
    get stateScope() {
      return scope();
    },
    get calls() {
      return lifetime;
    },
    get isConnected() {
      return element.isConnected;
    },
    constructor: {
      get stateDeadlineMs() {
        return deadline();
      },
    },
  };

  // A record is read only against a config the activity is drawn from: present, with something
  // to do, and valid. Reading earlier would judge it against content that is not there.
  // A widget whose record is a running count takes a record that arrives after the learner acted
  // and adds it to its own, where any other widget's newer work stands instead.
  const addsLate = /** @type {any} */ (definition.state)?.restoreAfterAction === true;

  const restore =
    codec === null
      ? null
      : createRestore(carrier, {
          ready: () => services() !== undefined && hasConfig() && configView() === 'ready',
          apply(value) {
            const decoded = codec.read(value, element.config);
            if (decoded.discarded) {
              reportStateDiscard(
                element,
                decoded.reason,
                diagnostic(
                  'diagnostic.discarded',
                  { reason: decoded.reason },
                  FALLBACK.discarded(decoded.reason),
                ),
              );
              return;
            }
            if (learnerActed && !addsLate) return;
            try {
              adapter.restore(decoded.model);
            } catch (error) {
              // A widget defect. It costs a console line, and the learner starts as if new.
              console.warn(`${logPrefix} The saved record could not be applied.`, error);
            }
            adapter.requestRender();
          },
          settled: () => release(),
        });

  /** The write in flight, and the one save waiting behind it. See `save`. */
  let writing = /** @type {Promise<any> | null} */ (null);
  let queued = /** @type {Promise<any> | null} */ (null);
  /** A queued save sent early, as the widget left the page; the queue hands back its answer. */
  let flushed = /** @type {Promise<any> | null} */ (null);
  let queuedValues = /** @type {Record<string, string | number> | undefined} */ (undefined);

  /**
   * Encode the widget's state as it is now and send it.
   *
   * @param {Record<string, string | number>} [values]
   */
  function write(values) {
    const granted = services();
    if (codec === null || granted === undefined) {
      return Promise.resolve({ ok: false, code: 'unavailable' });
    }
    let record;
    try {
      record = codec.write(adapter.save(), element.config);
    } catch {
      // A throwing encoder (or saveState) must not land in the learner's click handler: it
      // costs the same console line as any other failed save, and the page keeps going.
      console.warn(
        diagnostic(
          'diagnostic.notSaved',
          { ...values, code: 'encode' },
          FALLBACK.notSaved('encode'),
        ),
      );
      return Promise.resolve({ ok: false, code: 'encode' });
    }
    const sent = writeStateBounded(granted, scope(), record, lifetime.signal, deadline()).then(
      (answer) => {
        if (writing === sent) writing = null;
        if (answer.ok !== true) {
          const code = typeof answer.code === 'string' ? answer.code : 'unknown';
          console.warn(
            diagnostic('diagnostic.notSaved', { ...values, code }, FALLBACK.notSaved(code)),
          );
        }
        return answer;
      },
    );
    writing = sent;
    return sent;
  }

  function noteAction() {
    learnerActed = true;
  }

  /**
   * Send a save: now, or behind the write in flight.
   *
   * ONE WRITE AT A TIME. Two writes sent together can reach a host in either order, and the
   * earlier state would then overwrite the later one. So a save made while a write is in flight
   * waits for it, and every save made during that wait is the same one write: it encodes the
   * state as it is when it is sent, which is the newest.
   *
   * @param {Record<string, string | number>} [values]
   */
  function send(values) {
    if (writing === null) return write(values);
    // The queued write carries the newest state, so it carries the newest caller's values too:
    // a failure is then reported against what was actually being saved.
    queuedValues = values;
    queued ??= writing.then(() => {
      queued = null;
      // Sent already, if the widget left the page while this waited.
      const sent = flushed;
      flushed = null;
      return sent ?? write(queuedValues);
    });
    return queued;
  }

  /** A save held until the first read answers, the promise its callers hold, and its values. */
  let held = /** @type {Promise<any> | null} */ (null);
  let answerHeld = /** @type {((answer: any) => void) | null} */ (null);
  let heldValues = /** @type {Record<string, string | number> | undefined} */ (undefined);

  /** Send the held save, or with `drop` answer it `aborted` and send nothing. */
  function release(drop = false) {
    if (answerHeld === null) return;
    const answer = answerHeld;
    held = null;
    answerHeld = null;
    answer(drop ? { ok: false, code: 'aborted' } : send(heldValues));
  }

  const core = {
    connected() {
      // A reconnect: disconnection aborted the lifetime every call runs under (LIFECYCLE-014),
      // so it is renewed before anything reads (F-81).
      if (lifetime.signal.aborted) lifetime = new AbortController();
      const requested = lifetime;
      connectHost(element, {
        revision: definition.revision ?? PROTOCOL_REVISION,
        capabilities,
        name,
      }).then((answered) => {
        // The element left before the host answered, and has not come back: nobody is left to
        // use the connection, so close it rather than install it. A move (removed and re-added
        // in one task) renews the lifetime and leaves the element connected, so it proceeds.
        if (requested.signal.aborted && !element.isConnected) {
          answered.close?.();
          return;
        }
        connection = answered;
        adapter.requestRender();
        restore?.request();
      });
      restore?.hostConnected();
    },

    disconnected() {
      // A save waiting its turn would wait past the end of this connection and never be sent.
      // It goes now, behind the write still in flight: a small chance the two land out of order
      // is better than the certainty of losing the newest state.
      if (queued !== null && flushed === null) flushed = write(queuedValues);
      // A save still held for the first read cannot wait for it: the read ends with the
      // connection. What it holds is only what was done since the page opened, and writing that
      // would put it over everything the widget had before, so nothing is written.
      release(true);
      lifetime.abort();
      connection?.close?.();
    },

    rendered() {
      restore?.hostUpdated();
      const root = adapter.root();
      if (pendingFocus !== null && root !== null && root !== undefined) {
        const selector = pendingFocus;
        pendingFocus = null;
        root.querySelector(selector)?.focus();
      }
      if (connection?.mode === 'host-absent' && root !== null && root !== undefined) {
        renderHostAbsentNotice(root);
      }
    },

    get mode() {
      return connection?.mode ?? null;
    },

    get services() {
      return services();
    },

    /** The connection's lifetime signal, aborted when the connection closes. */
    get hostSignal() {
      return connection?.signal;
    },

    view() {
      const mode = connection?.mode;
      if (mode === 'incompatible' || mode === 'unavailable') return 'refused';
      return configView();
    },

    refusalText() {
      const hostRevision = connection?.hostRevision;
      const widgetRevision = connection?.widgetRevision;
      const explanation =
        connection?.mode === 'incompatible'
          ? `This page provides version ${hostRevision} of the interactive content protocol, ` +
            `and this widget needs version ${widgetRevision}.`
          : `This page provides version ${hostRevision} of the interactive content protocol ` +
            'but did not finish connecting to this widget.';
      return (
        `This interactive content cannot run here. ${explanation} Update the page or the widget ` +
        'so that the two agree.'
      );
    },

    hasConfig,
    isValidConfig,
    renderFailed,

    text(key, values, count) {
      const options = {};
      if (values !== undefined) options.values = values;
      if (count !== undefined) options.count = count;
      return resolveText(
        element.contentLanguage,
        key,
        values === undefined && count === undefined ? undefined : options,
      );
    },

    get language() {
      return element.contentLanguage;
    },

    get dir() {
      return directionFor(element.contentLanguage, DEFAULT_LOCALE);
    },

    get rootClass() {
      const extra = preferenceClasses(element);
      return extra === '' ? 'root' : `root ${extra}`;
    },

    noteAction,

    save(values) {
      noteAction();
      if (codec === null || services() === undefined) {
        return Promise.resolve({ ok: false, code: 'unavailable' });
      }
      // A WIDGET THAT ADDS A LATE RECORD TO ITS OWN DOES NOT WRITE BEFORE THE FIRST READ HAS
      // ANSWERED. Its save would be only what was done since the page opened, and would replace
      // the record before the widget ever saw it. The save is held, every save made meanwhile is
      // the same one write, and it goes when the read answers, carrying the sum. Any other
      // widget's newer work replaces the record whenever it is written, so it is not held.
      if (addsLate && restore?.reading === true) {
        heldValues = values;
        held ??= new Promise((resolve) => {
          answerHeld = resolve;
        });
        return held;
      }
      return send(values);
    },

    beginAttempt() {
      noteAction();
      return beginAttempt(attempt, services(), logPrefix);
    },

    endAttempt() {
      attempt.attemptUnderway = false;
    },

    /**
     * Start over for a fresh mount of the activity: the next render reads the saved record
     * again, and the learner has not yet acted in it. A read issued before the reset lands
     * nowhere.
     */
    reset() {
      restore?.reset();
      // A save held under the activity that is ending says nothing of the new one.
      release(true);
      learnerActed = false;
      attempt.attemptUnderway = false;
      pendingFocus = null;
    },

    /** An attempt restored from saved state is already under way; record nothing for it. */
    resumeAttempt() {
      attempt.attemptUnderway = true;
    },

    /**
     * `extensions` is the envelope for what the specification does not define, keyed by a
     * namespace its owner chose (TELEMETRY-032). An empty one is not sent.
     */
    record(verb, payload, extensions) {
      const event =
        extensions !== undefined && Object.keys(extensions).length > 0
          ? { verb, payload, extensions }
          : { verb, payload };
      recordEventOrWarn(services(), event, logPrefix);
    },

    announce(text) {
      announceOrWarn(services(), text, logPrefix);
    },

    focusAfterRender(selector) {
      pendingFocus = selector;
    },

    /**
     * FOCUS-001: synchronous, and reports whether focus landed in this widget. False when not
     * connected, not rendered, hidden, or showing nothing focusable (FOCUS-002, FOCUS-005).
     */
    focus() {
      if (!element.isConnected) return false;
      const root = adapter.root();
      if (root === null || root === undefined) return false;
      if (typeof element.checkVisibility === 'function' && !element.checkVisibility()) return false;
      const target =
        typeof focusTarget === 'function'
          ? focusTarget(root)
          : typeof focusTarget === 'string'
            ? root.querySelector(focusTarget)
            : null;
      if (target === null || target === undefined) return false;
      target.focus();
      return root.activeElement === target;
    },
  };

  return core;
}
