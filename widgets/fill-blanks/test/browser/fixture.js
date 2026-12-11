// The recording host and the mount helper both behaviour files share.
//
// THE HOST IS BUILT HERE rather than imported from the conformance suite, which is the
// grader and must stay independent of the thing it grades (`widgets/mcq/test/browser/
// fixture.js`). It answers the specified discovery handshake during the dispatch, and it can
// be told to never settle a read or a write, which is how the widget-owned deadline is
// proven rather than asserted. It can also hold a read until the test releases it, which is
// how "the learner acted before the stored record arrived" is staged.
//
// Not a test file: `vitest.config.ts` includes `*.test.js` only.

import { vi } from 'vitest';
import { PROTOCOL_REVISION } from '@webnubs/widget-base';
import { WidgetClass, suggestedTagName } from '../../src/index.js';
import en from '../../src/messages/en.json' with { type: 'json' };

export const HOST_EVENT_TYPE = 'webnubs:host';
export const DISCARD_EVENT = 'webnubs-state-discarded';
export const LIVE_SELECTOR =
  '[aria-live], [role="status"], [role="alert"], [role="log"], [role="marquee"], [role="timer"]';
export const DEADLINE_MS = 50;

/** A valid typed config: two blanks, the first with an alternative. */
export const VALID = Object.freeze({
  passage: 'The capital of France is {{Paris|paris}}, on the {{Seine}}.',
});

/** The same passage as a word bank with one distractor. */
export const BANK = Object.freeze({
  passage: 'The capital of France is {{Paris|paris|Lutetia}}, on the {{Seine}}.',
  presentation: 'word-bank',
  distractors: [{ word: 'Loire' }],
});

/** The nub's runtime string for a key, from the catalog it ships. */
export const text = (key) => en[`${suggestedTagName}.${key}`];

const never = () => new Promise(() => {});

/** Everything a test mounted, torn down after it. */
const mounted = [];
const hosts = [];

/** Call from `afterEach` in every file that mounts. */
export function teardown() {
  for (const element of mounted.splice(0)) element.remove();
  for (const host of hosts.splice(0)) host.detach();
  vi.restoreAllMocks();
}

/**
 * A host that records what the nub hands it.
 *
 * @param {{stored?: unknown, read?: 'answer' | 'never' | 'throw' | 'held', write?: 'answer' | 'never', recordEventThrows?: boolean, announceThrows?: boolean}} [options]
 *   `recordEventThrows` and `announceThrows` make that service record, then throw: a
 *   CHANNEL-015-defective host that has already taken the call (F-86).
 */
export function recordingHost(options = {}) {
  let releaseRead = () => {};
  const host = {
    events: [],
    announcements: [],
    reads: [],
    writes: [],
    signals: [],
    stored: options.stored,
    detach: () => {},
    /** Settle a `held` read. */
    release: () => releaseRead(),
  };

  const answerRead = () =>
    host.stored === undefined
      ? { ok: true, found: false }
      : { ok: true, found: true, value: host.stored };

  const services = {
    readState(scope, init) {
      host.reads.push(scope);
      host.signals.push(init?.signal);
      if (options.read === 'never') return never();
      if (options.read === 'throw') throw new Error('defective host');
      if (options.read === 'held') {
        // Answers with what was stored when the read was ISSUED, as a slow host would.
        const answer = answerRead();
        return new Promise((resolve) => {
          releaseRead = () => resolve(answer);
        });
      }
      return Promise.resolve(answerRead());
    },
    writeState(scope, value, init) {
      host.writes.push(value);
      host.signals.push(init?.signal);
      if (options.write === 'never') return never();
      host.stored = value;
      return Promise.resolve({ ok: true });
    },
    recordEvent(event) {
      host.events.push(event);
      if (options.recordEventThrows === true) throw new Error('defective recordEvent');
    },
    announce(message) {
      host.announcements.push(message);
      if (options.announceThrows === true) throw new Error('defective announce');
    },
  };

  const listener = (event) => {
    event.detail.version = PROTOCOL_REVISION;
    event.detail.connect = () => services;
    event.stopPropagation();
  };
  document.addEventListener(HOST_EVENT_TYPE, listener);
  host.detach = () => document.removeEventListener(HOST_EVENT_TYPE, listener);
  hosts.push(host);
  return host;
}

/** Let the connection, the restore and every render they schedule land. */
export async function settle(element) {
  for (let turn = 0; turn < 8; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await element.updateComplete;
  }
}

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let defined = 0;

/**
 * Mount one nub as a fresh registration, with the deadline shortened by a subclass.
 *
 * @param {unknown} config
 * @param {object} [properties]
 * @param {{deadlineMs?: number}} [options] `deadlineMs` replaces the short test deadline, for a
 *   case where only a move or a release may end the read.
 */
export async function mount(config, properties = {}, options = {}) {
  const deadlineMs = options.deadlineMs ?? DEADLINE_MS;
  let tag;
  do {
    defined += 1;
    tag = `${suggestedTagName}-case-${defined}`;
  } while (customElements.get(tag) !== undefined);
  customElements.define(
    tag,
    class extends WidgetClass {
      static stateDeadlineMs = deadlineMs;
    },
  );
  const element = document.createElement(tag);
  element.config = config;
  element.contentInstanceId = 'instance-1';
  element.widgetId = 'nub-1';
  Object.assign(element, properties);
  document.body.append(element);
  mounted.push(element);
  await settle(element);
  return element;
}

export const one = (element, selector) => element.renderRoot.querySelector(selector);

/** The blanks (inputs or selects), in passage order. */
export const blanks = (element) => [...element.renderRoot.querySelectorAll('input, select')];

/** Type into a blank, as a learner would, and let the render land. */
export async function type(element, index, text) {
  const input = blanks(element)[index];
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await settle(element);
}

/** Choose a bank entry (by index, or '' for none) in a word-bank blank. */
export async function pick(element, index, entry) {
  const select = blanks(element)[index];
  select.value = String(entry);
  select.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  await settle(element);
}

/** The bank's words, in bank order, as the learner sees them. */
export const bankWords = (element) =>
  [...element.renderRoot.querySelectorAll('.bank li')].map((item) => item.textContent.trim());

/** The bank-entry index of a word (the first unused match when words repeat). */
export function entryOf(element, word, skip = 0) {
  const options = [...blanks(element)[0].querySelectorAll('option')].slice(1);
  const found = options.filter((option) => option.textContent.trim() === word);
  return Number(found[skip].value);
}

/** Press Check answer and let the render land. */
export async function check(element) {
  one(element, '.check').click();
  await settle(element);
}

/** Press Try again and let the render land. */
export async function retry(element) {
  one(element, '.retry').click();
  await settle(element);
}

/** The verbs recorded so far. */
export const verbs = (host) => host.events.map((event) => event.verb);

/** The accessible name a blank carries. */
export const nameOf = (control) => control.getAttribute('aria-label');
