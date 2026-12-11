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
  createConfigGate,
  createRestore,
  decodeStateRecord,
  encodeStateRecord,
  recordEventOrWarn,
  reportStateDiscard,
  writeStateBounded,
} from './state.js';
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
 * @property {object} [schema] Its form schema; with none, any non-null config is valid.
 * @property {(config: unknown, schema: object) => {valid: boolean}} [validate] Required with a schema.
 * @property {Record<string, string>} [catalog] Its runtime catalog, in English.
 * @property {string} [catalogPrefix] Defaults to `${name}.`.
 * @property {{version: number, encode: (model: unknown) => unknown, decode: (payload: object) => unknown}} [state]
 *   Its saved state; with none, nothing is read or written.
 * @property {string | ((root: ShadowRoot) => Element | null)} [focusTarget] What `focus()` focuses.
 */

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
  const { name, capabilities = [], schema, validate, catalog, state, focusTarget } = definition;
  if (typeof name !== 'string' || name === '') {
    throw new TypeError('createWidgetCore needs the widget name (its suggested tag name).');
  }
  if (schema !== undefined && typeof validate !== 'function') {
    throw new TypeError(
      `${name} declares a form schema but no validator. Pass the content validator (the ` +
        '`validate` export of the content-validate package) beside the schema.',
    );
  }
  const logPrefix = `[${name}]`;
  const resolveText = createTextResolver({
    catalogs: { en: catalog ?? {} },
    prefix: definition.catalogPrefix ?? `${name}.`,
    defaultLocale: DEFAULT_LOCALE,
  });
  const configGate = schema === undefined ? null : createConfigGate(validate);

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
    return configGate === null ? true : configGate(element.config, schema);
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

  const restore =
    state === undefined
      ? null
      : createRestore(carrier, {
          ready: () => services() !== undefined && isValidConfig(),
          apply(value) {
            const decoded = decodeStateRecord(value, state.version, state.decode);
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
            if (learnerActed) return;
            adapter.restore(decoded.model);
            adapter.requestRender();
          },
        });

  function noteAction() {
    learnerActed = true;
  }

  const core = {
    connected() {
      // A reconnect: disconnection aborted the lifetime every call runs under (LIFECYCLE-014),
      // so it is renewed before anything reads (F-81).
      if (lifetime.signal.aborted) lifetime = new AbortController();
      connectHost(element, {
        revision: definition.revision ?? PROTOCOL_REVISION,
        capabilities,
        name,
      }).then((answered) => {
        connection = answered;
        adapter.requestRender();
        restore?.request();
      });
      restore?.hostConnected();
    },

    disconnected() {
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
      if (!hasConfig()) return 'empty';
      if (!isValidConfig()) return 'invalid';
      return 'ready';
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

    save() {
      noteAction();
      const granted = services();
      if (state === undefined || granted === undefined) {
        return Promise.resolve({ ok: false, code: 'unavailable' });
      }
      const record = encodeStateRecord(state.version, state.encode(adapter.save()));
      return writeStateBounded(granted, scope(), record, lifetime.signal, deadline()).then(
        (answer) => {
          if (answer.ok !== true) {
            const code = typeof answer.code === 'string' ? answer.code : 'unknown';
            console.warn(diagnostic('diagnostic.notSaved', { code }, FALLBACK.notSaved(code)));
          }
          return answer;
        },
      );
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
      learnerActed = false;
      attempt.attemptUnderway = false;
      pendingFocus = null;
    },

    /** An attempt restored from saved state is already under way; record nothing for it. */
    resumeAttempt() {
      attempt.attemptUnderway = true;
    },

    record(verb, payload) {
      recordEventOrWarn(services(), { verb, payload }, logPrefix);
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
