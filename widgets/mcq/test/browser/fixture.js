// The recording host and the mount helper the two browser files share.
//
// THE HOST IS BUILT HERE RATHER THAN IMPORTED FROM THE CONFORMANCE SUITE, and that is a
// boundary rule rather than a preference. The conformance suite is the artifact a third
// party runs against a widget they wrote with no file of ours in their project; a widget
// test that reached into it would be asserting the widget against the grader's internals,
// and the grader would stop being independent of the thing it grades. What is needed here is
// small enough to say in one object: four services that record what they were given.
//
// THE HANDSHAKE IS THE SPECIFIED ONE AND NOT A STUB OF IT. The widget dispatches a composed,
// bubbling discovery event and a host answers it DURING THAT DISPATCH by writing a revision
// and a connect function onto the event's detail — everything after the dispatch returns is
// still synchronous, which is what lets a widget tell an absent host from a slow one with no
// timer. Halting the event is the host's own obligation, and it is done below for the reason
// the substrate's comment gives: without it an outer host would also answer and overwrite the
// nearest one's answer.

import { PROTOCOL_REVISION } from '@webnubs/widget-base';
import { WidgetClass } from '../../src/index.js';

/** The event a widget dispatches to find a host (CHANNEL-001, STANDALONE-003). */
const HOST_EVENT_TYPE = 'webnubs:host';

/** The event this widget dispatches when it discards a stored record (STATE-006). */
export const DISCARD_EVENT = 'webnubs-state-discarded';

/** Registered element names are permanent, so every mount gets its own. */
let defined = 0;

/**
 * A promise a test settles by hand.
 *
 * @returns {{promise: Promise<unknown>, settle: (value: unknown) => void}}
 */
export function deferred() {
  let settle = () => {};
  const promise = new Promise((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

/**
 * A host that records everything a widget hands it.
 *
 * @param {{stored?: string, deferWrites?: boolean, read?: 'never', write?: 'never', recordEventThrows?: boolean, announceThrows?: boolean}} [options]
 *   `recordEventThrows` and `announceThrows` make that service record, then throw: a
 *   CHANNEL-015-defective host that has already taken the call (F-86).
 *   `stored` is the record the read reports; `deferWrites` makes every write settle only when
 *   the test says so, which is how the outstanding-write case is made deterministic rather
 *   than raced. `read: 'never'` and `write: 'never'` make that call return a promise that
 *   never settles: the host CHANNEL-014's widget-owned deadline exists to survive.
 * @returns {object}
 */
export function recordingHost(options = {}) {
  const host = {
    events: [],
    announcements: [],
    reads: [],
    writes: [],
    pending: [],
    // Every `options.signal` a state call carried, in call order, so a test can see the
    // widget abort the one it handed over.
    signals: [],
    stored: options.stored,
    detach: () => {},
  };

  const never = () => new Promise(() => {});

  const services = {
    async readState(scope, callOptions) {
      host.reads.push(scope);
      host.signals.push(callOptions?.signal);
      if (options.read === 'never') return never();
      if (host.stored === undefined) return { ok: true, found: false };
      return { ok: true, found: true, value: host.stored };
    },

    async writeState(scope, value, callOptions) {
      host.writes.push(value);
      host.signals.push(callOptions?.signal);
      if (options.write === 'never') return never();
      if (options.deferWrites !== true) {
        host.stored = value;
        return { ok: true };
      }
      const gate = deferred();
      host.pending.push(gate);
      return gate.promise;
    },

    recordEvent(event) {
      host.events.push(event);
      if (options.recordEventThrows === true) {
        throw new Error('recordingHost: the recordEvent service is defective on purpose');
      }
    },

    announce(message) {
      host.announcements.push(message);
      if (options.announceThrows === true) {
        throw new Error('recordingHost: the announce service is defective on purpose');
      }
    },
  };

  const listener = (event) => {
    event.detail.version = PROTOCOL_REVISION;
    event.detail.connect = () => services;
    event.stopPropagation();
  };

  document.addEventListener(HOST_EVENT_TYPE, listener);
  host.detach = () => document.removeEventListener(HOST_EVENT_TYPE, listener);

  return host;
}

/**
 * Let the connection resolve, the restore settle, and every render land.
 *
 * A fixed number of turns rather than a wait on one promise, because three separate
 * asynchronous steps have to complete in order — the connect promise, the state read, and
 * the render each of them schedules — and a test that awaited only the last one it knows
 * about would be a test that passes for a while.
 *
 * @param {HTMLElement} element
 * @returns {Promise<void>}
 */
export async function settle(element) {
  for (let turn = 0; turn < 8; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (element?.updateComplete !== undefined) await element.updateComplete;
  }
}

/**
 * Mount one MCQ against a host, as a fresh element registration.
 *
 * @param {object} config The authored configuration.
 * @param {object} [properties] Anything else the host pushes.
 * @param {{deadlineMs?: number}} [options] `deadlineMs` shortens the case class's
 *   `stateDeadlineMs`, the seam a test uses to reach CHANNEL-014's deadline in milliseconds.
 * @returns {Promise<HTMLElement>}
 */
export async function mount(config, properties = {}, options = {}) {
  defined += 1;
  const tag = `webnubs-mcq-case-${defined}`;
  const deadlineMs = options.deadlineMs;
  customElements.define(
    tag,
    deadlineMs === undefined
      ? class extends WidgetClass {}
      : class extends WidgetClass {
          static stateDeadlineMs = deadlineMs;
        },
  );

  const element = document.createElement(tag);
  element.config = config;
  element.contentInstanceId = 'instance-1';
  element.widgetId = 'question-1';
  Object.assign(element, properties);

  document.body.append(element);
  await settle(element);
  return element;
}

/**
 * @param {HTMLElement} element
 * @param {string} selector
 * @returns {HTMLElement|null}
 */
export const one = (element, selector) => element.renderRoot.querySelector(selector);

/**
 * @param {HTMLElement} element
 * @param {string} selector
 * @returns {HTMLElement[]}
 */
export const all = (element, selector) => [...element.renderRoot.querySelectorAll(selector)];

/**
 * The options a learner has chosen, by identifier order on screen.
 *
 * Read from `aria-checked` rather than from the element's own field, because the claim under
 * test is what a learner and their assistive technology can see.
 *
 * @param {HTMLElement} element
 * @returns {number[]}
 */
export const chosenIndexes = (element) =>
  all(element, '.option')
    .map((option, index) => (option.getAttribute('aria-checked') === 'true' ? index : -1))
    .filter((index) => index !== -1);

/**
 * A question with three options, one of them the key.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function singleAnswerConfig(overrides = {}) {
  return {
    stem: 'Which one is **true**?',
    multipleAnswer: false,
    options: [
      { id: 'a', label: 'Alpha', correct: true },
      { id: 'b', label: 'Beta', correct: false },
      { id: 'c', label: 'Gamma', correct: false },
    ],
    ...overrides,
  };
}

/**
 * A question with four options, two of them keys — the fewest a multiple-answer
 * configuration may carry, because D-11 validates the key against the flag.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
export function multipleAnswerConfig(overrides = {}) {
  return {
    stem: 'Which of these are true?',
    multipleAnswer: true,
    options: [
      { id: 'a', label: 'Alpha', correct: true },
      { id: 'b', label: 'Beta', correct: true },
      { id: 'c', label: 'Gamma', correct: false },
      { id: 'd', label: 'Delta', correct: false },
    ],
    ...overrides,
  };
}
