// The `./solid` entry point: `defineSolidWidget`, which turns an ordinary Solid component into
// a Grout widget element.
//
//     export const WidgetClass = defineSolidWidget(
//       { name: 'acme-tally', capabilities, catalog, state, focusTarget },
//       (w) => {
//         const [count, setCount] = createSignal(0);
//         w.state({ save: () => ({ count: count() }), restore: (m) => setCount(m.count) });
//         return <button class="action" onClick={() => { setCount(count() + 1); w.save(); }}>…</button>;
//       },
//     );
//
// The component is a plain function that never sees `this` or the custom element. It gets `w`:
// the host inputs as accessors (`config()`, `language()`, `dir()`, `reducedMotion()`,
// `contrast()`), reactive catalog text (`text(key, values, count)`), and the core's verbs (`save`,
// `record`, `announce`, `beginAttempt`, `endAttempt`, `resumeAttempt`, `noteAction`,
// `focusAfterRender`, `services`). Everything else (the host connection, the notices, the root
// wrapper with language, direction and preference classes, saving and restoring, the call
// lifetime and the protocol `focus()`) comes from the framework-free core (`./core.js`), the
// same core the Lit base class uses.
//
// THE ELEMENT IS OURS, NOT SOLID'S. `solid-element` is not used: the protocol's rules live on
// the element (inputs are properties never attributes, `focus()` is synchronous and reports
// whether it landed, the shadow root is open), so the core owns it and Solid only draws inside
// its shadow root.
//
// A MOVE IS NOT A REMOVAL. A disconnection followed by a reconnection in the same task (a
// host moving the element) keeps the mounted component and its signals. A disconnection still
// in effect a microtask later disposes the component; a later reconnection mounts it afresh
// and restores from saved state.
//
// This module imports `solid-js`, `solid-js/web` and its own package's modules, nothing else.
// It ships unbuilt, so it uses no JSX.

import {
  catchError,
  createEffect,
  createMemo,
  createRenderEffect,
  createSignal,
  untrack,
} from 'solid-js';
import { insert, render } from 'solid-js/web';

import { createConfigCheck } from './check.js';
import { HOST_INPUTS, NOTICE_PARTS, createWidgetCore } from './core.js';
import { preferenceStyleSheet } from './preferences.js';
import { STATE_DEADLINE_MS } from './state.js';

/**
 * @param {(CSSStyleSheet | string)[]} styles
 * @returns {CSSStyleSheet[]}
 */
function toSheets(styles) {
  return styles.map((style) => {
    if (typeof style !== 'string') return style;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(style);
    return sheet;
  });
}

/** One element, with literal tag and attribute names. */
function el(tag, attributes, kids = []) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...kids);
  return element;
}

/**
 * Make a widget element class from a definition and a Solid component. Registers nothing.
 *
 * @param {import('./core.js').WidgetDefinition} definition
 * @param {(w: object) => unknown} Component
 * @param {{styles?: (CSSStyleSheet | string)[]}} [options]
 * @returns {typeof HTMLElement}
 */
export function defineSolidWidget(definition, Component, options = {}) {
  const sheets = [...toSheets(options.styles ?? []), preferenceStyleSheet()];

  const check = createConfigCheck(definition);

  class SolidWidget extends HTMLElement {
    static capabilities = definition.capabilities;

    /**
     * The widget's verdict on a config, for a host to ask before publishing
     * (LIFECYCLE-027..029). Built from the definition the render gate reads, so the two agree.
     *
     * @param {unknown} config
     * @param {{locale?: string}} [options]
     * @returns {Array<{pointer: string, message: string}>}
     */
    static checkConfig(config, options) {
      return check(config, options);
    }

    /** The deadline on every state read and write, in milliseconds (CHANNEL-014). */
    static stateDeadlineMs = STATE_DEADLINE_MS;

    #inputs = {};
    #core;
    #hooks = null;
    #dispose = null;
    #version;

    constructor() {
      super();
      const shadow = this.attachShadow({ mode: 'open' });
      shadow.adoptedStyleSheets = sheets;

      for (const [name, value] of Object.entries(HOST_INPUTS)) {
        const [read, write] = createSignal(value, { equals: false });
        this.#inputs[name] = { read, write };
      }
      // A property the page set before this element was defined is an own data property that
      // hides the accessor. Take it and set it through the accessor.
      for (const name of Object.keys(HOST_INPUTS)) {
        if (Object.prototype.hasOwnProperty.call(this, name)) {
          const value = this[name];
          delete this[name];
          this[name] = value;
        }
      }

      const [version, redraw] = createSignal(0, { equals: false });
      this.#version = version;

      this.#core = createWidgetCore(this, definition, {
        requestRender: () => redraw(0),
        root: () => this.shadowRoot,
        save: () => this.#hooks?.save(),
        restore: (model) => this.#hooks?.restore(model),
      });
    }

    get config() {
      return this.#inputs.config.read();
    }
    set config(value) {
      this.#inputs.config.write(value);
    }
    get contentLanguage() {
      return this.#inputs.contentLanguage.read();
    }
    set contentLanguage(value) {
      this.#inputs.contentLanguage.write(value);
    }
    get reducedMotion() {
      return this.#inputs.reducedMotion.read();
    }
    set reducedMotion(value) {
      this.#inputs.reducedMotion.write(value);
    }
    get contrast() {
      return this.#inputs.contrast.read();
    }
    set contrast(value) {
      this.#inputs.contrast.write(value);
    }
    get contentInstanceId() {
      return this.#inputs.contentInstanceId.read();
    }
    set contentInstanceId(value) {
      this.#inputs.contentInstanceId.write(value);
    }
    get widgetId() {
      return this.#inputs.widgetId.read();
    }
    set widgetId(value) {
      this.#inputs.widgetId.write(value);
    }

    connectedCallback() {
      this.#core.connected();
      if (this.#dispose === null) this.#mount();
    }

    disconnectedCallback() {
      this.#core.disconnected();
      queueMicrotask(() => {
        if (this.isConnected || this.#dispose === null) return;
        this.#dispose();
        this.#dispose = null;
        this.#hooks = null;
        this.#core.reset();
      });
    }

    /**
     * FOCUS-001: synchronous, and reports whether focus landed in this widget.
     *
     * @returns {boolean}
     */
    focus() {
      return this.#core.focus();
    }

    #api() {
      const core = this.#core;
      const after = () => queueMicrotask(() => core.rendered());
      return Object.freeze({
        config: () => this.config,
        language: () => this.contentLanguage,
        dir: () => core.dir,
        reducedMotion: () => this.reducedMotion,
        contrast: () => this.contrast,
        text: (key, values, count) => core.text(key, values, count),
        services: () => core.services,
        state: (hooks) => {
          this.#hooks = hooks;
          after();
        },
        save: (values) => core.save(values),
        record: (verb, payload, extensions) => core.record(verb, payload, extensions),
        announce: (text) => core.announce(text),
        beginAttempt: () => core.beginAttempt(),
        endAttempt: () => core.endAttempt(),
        resumeAttempt: () => core.resumeAttempt(),
        noteAction: () => core.noteAction(),
        focusAfterRender: (selector) => {
          core.focusAfterRender(selector);
          after();
        },
      });
    }

    #mount() {
      const core = this.#core;
      const api = this.#api();
      this.#dispose = render(() => {
        let componentMounted = false;
        const view = createMemo(() => {
          this.#version();
          return core.view();
        });
        const notice = (kind) =>
          el('div', { class: NOTICE_PARTS.notice, part: NOTICE_PARTS.notice }, [
            el('p', { class: NOTICE_PARTS.heading, part: NOTICE_PARTS.heading }, [
              core.text(`${kind}.heading`),
            ]),
            el('p', { class: NOTICE_PARTS.body, part: NOTICE_PARTS.body }, [
              core.text(`${kind}.body`),
            ]),
          ]);
        const content = createMemo(() => {
          const shown = view();
          // The refused view is drawn outside the wrapper, below.
          if (shown === 'refused') return null;
          // A widget that shows nothing before its config keeps the root wrapper, empty.
          if (shown === 'blank') return null;
          // The notices read catalog text through the language signal, so a language change
          // redraws them.
          if (shown === 'empty' || shown === 'invalid') {
            return notice(shown === 'empty' ? 'empty' : 'error');
          }
          // A component that comes back after a notice is a new instance with fresh signals.
          // Read the stored record again, so the learner's saved work comes back with it (the
          // Lit base keeps its fields across the same swap).
          if (componentMounted) untrack(() => core.reset());
          componentMounted = true;
          // The settings were trusted (the host checked them, FORM-055). A component that throws
          // on them, now or in one of its own effects later, gets the error notice drawn in its
          // place: the core marks this config refused and asks for a redraw.
          return untrack(() => catchError(() => Component(api), (error) => core.renderFailed(error)));
        });
        const wrapper = document.createElement('div');
        createRenderEffect(() => {
          wrapper.setAttribute('class', core.rootClass);
          wrapper.setAttribute('lang', core.language);
          wrapper.setAttribute('dir', core.dir);
        });
        insert(wrapper, content);
        // After every change of what is shown, the core does its after-render work: a restore
        // that was waiting, a pending focus, the host-absent notice.
        createEffect(() => {
          view();
          queueMicrotask(() => core.rendered());
        });
        // A refusal is a bare notice in the shadow root, as the Lit base draws it.
        return () =>
          view() === 'refused' ? el('p', { part: 'notice' }, [core.refusalText()]) : wrapper;
      }, this.shadowRoot);
    }
  }

  return SolidWidget;
}
