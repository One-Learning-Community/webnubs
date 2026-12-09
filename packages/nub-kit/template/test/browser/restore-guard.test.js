// __NUB_NAME__: a move during the first read still restores (F-87), and a host that throws from
// recordEvent or announce costs a warning, never the learner's work (F-86).
//
// Inherited by every generated nub, and standalone for that reason: the host is built here, as
// `element.test.js` builds its own, and the deadline is long so only a move can end the read.

import { afterEach, describe, expect, test, vi } from 'vitest';
import { PROTOCOL_REVISION } from '@webnubs/widget-base';
import { WidgetClass, suggestedTagName } from '../../src/index.js';

const HOST_EVENT_TYPE = 'webnubs:host';
const VALID = Object.freeze({ prompt: 'Read the *whole* page, then mark it done.' });

const never = () => new Promise(() => {});

const mounted = [];
const hosts = [];

afterEach(() => {
  for (const element of mounted.splice(0)) element.remove();
  for (const host of hosts.splice(0)) host.detach();
  vi.restoreAllMocks();
});

/**
 * A host that records what the nub hands it. `recordEventThrows` and `announceThrows` make that
 * service record, then throw: a CHANNEL-015-defective host that has already taken the call.
 *
 * @param {{stored?: unknown, read?: 'answer' | 'never', recordEventThrows?: boolean, announceThrows?: boolean}} [options]
 */
function recordingHost(options = {}) {
  const host = {
    events: [],
    announcements: [],
    reads: [],
    writes: [],
    stored: options.stored,
    detach: () => {},
  };

  const services = {
    readState(scope) {
      host.reads.push(scope);
      if (options.read === 'never') return never();
      if (host.stored === undefined) return Promise.resolve({ ok: true, found: false });
      return Promise.resolve({ ok: true, found: true, value: host.stored });
    },
    writeState(scope, value) {
      host.writes.push(value);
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
async function settle(element) {
  for (let turn = 0; turn < 8; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await element.updateComplete;
  }
}

let defined = 0;

/** Mount one nub as a fresh registration, with a deadline only a move can beat. */
async function mount(config) {
  let tag;
  do {
    defined += 1;
    tag = `${suggestedTagName}-guard-${defined}`;
  } while (customElements.get(tag) !== undefined);
  customElements.define(
    tag,
    class extends WidgetClass {
      static stateDeadlineMs = 60_000;
    },
  );
  const element = document.createElement(tag);
  element.config = config;
  element.contentInstanceId = 'instance-1';
  element.widgetId = 'nub-1';
  document.body.append(element);
  mounted.push(element);
  await settle(element);
  return element;
}

describe('F-87', () => {
  test('a nub moved while its first read was pending restores', async () => {
    const options = { read: 'never', stored: { stateVersion: 1, payload: { done: true } } };
    const host = recordingHost(options);
    const element = await mount(VALID);
    expect(host.reads).toHaveLength(1);

    options.read = undefined;
    document.body.append(element);
    await settle(element);

    expect(host.reads).toHaveLength(2);
    expect(element.done).toBe(true);
  });
});

describe('F-86', () => {
  test('marking done survives a host whose recordEvent and announce throw, and still saves', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = recordingHost({ recordEventThrows: true, announceThrows: true });
    const element = await mount(VALID);

    element.renderRoot.querySelector('button').click();
    await settle(element);

    expect(element.done).toBe(true);
    expect(host.writes).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`[${suggestedTagName}] The host`));
  });
});
