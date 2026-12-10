// __NUB_NAME__'s behaviour tests, run in Chromium by `vitest.config.ts` beside this package.
//
// Written against the kit's skeleton and inherited by every generated nub: when a nub
// replaces the "Mark as done" interaction with its own, it replaces the interaction cases
// here too, and keeps the lifecycle, state, deadline, live-region, language and focus cases.
//
// THE HOST IS BUILT HERE rather than imported from the conformance suite, which is the
// grader and must stay independent of the thing it grades (`widgets/mcq/test/browser/
// fixture.js`). It answers the specified discovery handshake during the dispatch, and it can
// be told to never settle a read or a write, which is how the widget-owned deadline is
// proven rather than asserted.

import { afterEach, describe, expect, test, vi } from 'vitest';
import { PROTOCOL_REVISION } from '@webnubs/widget-base';
import { WidgetClass, suggestedTagName } from '../../src/index.js';
import en from '../../src/i18n/en.json' with { type: 'json' };

const HOST_EVENT_TYPE = 'webnubs:host';
const DISCARD_EVENT = 'webnubs-state-discarded';
const LIVE_SELECTOR =
  '[aria-live], [role="status"], [role="alert"], [role="log"], [role="marquee"], [role="timer"]';
const DEADLINE_MS = 50;
const VALID = Object.freeze({ prompt: 'Read the *whole* page, then mark it done.' });

/** The skeleton's runtime string for a key, from the catalog it ships. */
const text = (key) => en[`${suggestedTagName}.${key}`];

const never = () => new Promise(() => {});

/** Everything a test mounted, torn down after it. */
const mounted = [];
const hosts = [];

afterEach(() => {
  for (const element of mounted.splice(0)) element.remove();
  for (const host of hosts.splice(0)) host.detach();
  vi.restoreAllMocks();
});

/**
 * A host that records what the nub hands it.
 *
 * @param {{stored?: unknown, read?: 'answer' | 'never' | 'throw', write?: 'answer' | 'never'}} [options]
 */
function recordingHost(options = {}) {
  const host = {
    events: [],
    announcements: [],
    reads: [],
    writes: [],
    signals: [],
    stored: options.stored,
    detach: () => {},
  };

  const services = {
    readState(scope, init) {
      host.reads.push(scope);
      host.signals.push(init?.signal);
      if (options.read === 'never') return never();
      if (options.read === 'throw') throw new Error('defective host');
      if (host.stored === undefined) return Promise.resolve({ ok: true, found: false });
      return Promise.resolve({ ok: true, found: true, value: host.stored });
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
    },
    announce(message) {
      host.announcements.push(message);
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

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let defined = 0;

/**
 * Mount one nub as a fresh registration, with the deadline shortened by a subclass.
 *
 * @param {unknown} config
 * @param {object} [properties]
 */
async function mount(config, properties = {}) {
  defined += 1;
  const tag = `${suggestedTagName}-case-${defined}`;
  customElements.define(
    tag,
    class extends WidgetClass {
      static stateDeadlineMs = DEADLINE_MS;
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

const one = (element, selector) => element.renderRoot.querySelector(selector);

/** Press the control and let the render land. */
async function press(element) {
  one(element, 'button').click();
  await settle(element);
}

describe('before and without a usable config', () => {
  test('no config: a notice, no control, no tab stop, no state read, no telemetry', async () => {
    const host = recordingHost();
    const element = await mount(null);

    expect(one(element, 'button')).toBeNull();
    expect(one(element, '[tabindex]')).toBeNull();
    expect(one(element, '.notice')?.textContent).toContain(text('empty.heading'));
    expect(host.reads).toEqual([]);
    expect(host.events).toEqual([]);
    expect(host.announcements).toEqual([]);
  });

  test('an invalid config shows the error notice and no control', async () => {
    const host = recordingHost();
    const element = await mount({ prompt: '' });

    expect(one(element, 'button')).toBeNull();
    expect(one(element, '.notice')?.textContent).toContain(text('error.heading'));
    expect(host.reads).toEqual([]);
    expect(host.events).toEqual([]);
  });
});

describe('the interaction', () => {
  test('connecting emits nothing; the prompt renders through the Markdown renderer', async () => {
    const host = recordingHost();
    const element = await mount(VALID);

    expect(host.events).toEqual([]);
    expect(one(element, '.prompt em')?.textContent).toBe('whole');
    expect(one(element, 'button')?.textContent.trim()).toBe(text('action.done'));
  });

  test('pressing emits started then responded, announces once, and writes the record', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await press(element);

    expect(host.events).toEqual([
      { verb: 'attempt.started', payload: {} },
      {
        verb: 'item.responded',
        payload: { itemId: 'prompt', itemKind: 'other', response: true, judgement: 'unjudged' },
      },
    ]);
    expect(host.announcements).toEqual([text('announce.done')]);
    expect(host.writes).toEqual([{ stateVersion: 1, payload: { done: true } }]);
    expect(one(element, '.status')?.textContent).toContain(text('status.done'));
    expect(one(element, 'button')?.getAttribute('aria-disabled')).toBe('true');
    expect(host.events.some((event) => event.verb === 'result.scored')).toBe(false);
  });

  test('a second press is inert', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await press(element);
    await press(element);

    expect(host.events).toHaveLength(2);
    expect(host.announcements).toHaveLength(1);
    expect(host.writes).toHaveLength(1);
  });

  test('an https link in the prompt renders live', async () => {
    recordingHost();
    const element = await mount({ prompt: 'See [the guide](https://example.org/).' });
    const links = [...element.renderRoot.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['https://example.org/']);
  });

  test('a prompt with any other link scheme fails validation and renders no anchor', async () => {
    // Two layers: the config validator refuses the scheme first (TEXT-009), and the
    // renderer's own https-only policy is the second answer should content ever get past it.
    recordingHost();
    const element = await mount({ prompt: '[unsafe](javascript:alert(1))' });
    expect(one(element, '.notice')?.textContent).toContain(text('error.heading'));
    expect(element.renderRoot.querySelectorAll('a')).toHaveLength(0);
    expect(one(element, 'button')).toBeNull();
  });
});

describe('learner state', () => {
  test('remounting over the stored record restores done and emits no telemetry', async () => {
    const first = recordingHost();
    const element = await mount(VALID);
    await press(element);
    const stored = first.stored;
    element.remove();
    first.detach();

    const second = recordingHost({ stored });
    const again = await mount(VALID);

    expect(second.reads).toHaveLength(1);
    expect(second.reads[0]).toEqual({ contentInstanceId: 'instance-1', widgetId: 'nub-1' });
    expect(one(again, '.status')?.textContent).toContain(text('status.done'));
    expect(second.events).toEqual([]);
    expect(second.announcements).toEqual([]);
  });

  test('a nub moved in the page keeps saving the learner\'s work (F-81)', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    element.remove();
    document.body.append(element);
    await settle(element);
    await press(element);
    expect(host.writes).toHaveLength(1);
  });

  const discards = [
    ['an unknown version', { stateVersion: 2, payload: {} }, 'unknown-version'],
    ['a non-object', 'done', 'uninterpretable'],
    [
      'an unknown payload key',
      { stateVersion: 1, payload: { done: true, extra: 1 } },
      'uninterpretable',
    ],
  ];

  for (const [label, stored, reason] of discards) {
    test(`${label} is discarded and reported`, async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const reported = [];
      const listener = (event) => reported.push(event.detail);
      document.addEventListener(DISCARD_EVENT, listener);
      try {
        const host = recordingHost({ stored });
        const element = await mount(VALID);

        expect(reported).toEqual([{ reason }]);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining(`[${suggestedTagName}]`));
        expect(one(element, '.status')).toBeNull();
        expect(host.events).toEqual([]);
      } finally {
        document.removeEventListener(DISCARD_EVENT, listener);
      }
    });
  }
});

describe('the widget-owned deadline', () => {
  test('a read that never settles leaves the nub interactive after the deadline', async () => {
    const host = recordingHost({ read: 'never' });
    const element = await mount(VALID);
    await wait(DEADLINE_MS * 3);

    expect(host.signals[0]?.aborted).toBe(true);
    await press(element);
    expect(host.events.map((event) => event.verb)).toEqual(['attempt.started', 'item.responded']);
    expect(one(element, '.status')).not.toBeNull();
  });

  test('a read that throws is treated as no prior state', async () => {
    recordingHost({ read: 'throw' });
    const element = await mount(VALID);
    expect(one(element, 'button')).not.toBeNull();
    expect(one(element, '.status')).toBeNull();
  });

  test('a write that never settles is reported as not saved (timeout)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = recordingHost({ write: 'never' });
    const element = await mount(VALID);
    await press(element);
    await wait(DEADLINE_MS * 3);

    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`^\\[${suggestedTagName}\\] .*not saved \\(timeout\\)`)),
    );
    expect(host.signals.at(-1)?.aborted).toBe(true);
    // Nothing visible changes: what the learner did still happened.
    expect(one(element, '.status')).not.toBeNull();
  });
});

describe('accessibility', () => {
  test('no state contains a live region of its own', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    recordingHost();
    const states = [await mount(null), await mount({ prompt: '' }), await mount(VALID)];
    const done = await mount(VALID);
    await press(done);
    states.push(done);

    for (const element of states) {
      expect(element.renderRoot.querySelectorAll(LIVE_SELECTOR)).toHaveLength(0);
    }
    warn.mockRestore();
  });

  test('contentLanguage sets lang and dir on the root region', async () => {
    recordingHost();
    const english = await mount(VALID, { contentLanguage: 'en-GB' });
    expect(one(english, '.root')?.getAttribute('lang')).toBe('en-GB');
    expect(one(english, '.root')?.getAttribute('dir')).toBe('ltr');

    const arabic = await mount(VALID, { contentLanguage: 'ar' });
    expect(one(arabic, '.root')?.getAttribute('lang')).toBe('ar');
    expect(one(arabic, '.root')?.getAttribute('dir')).toBe('rtl');
  });

  test('pushed preferences become classes on the root region', async () => {
    recordingHost();
    const element = await mount(VALID, { reducedMotion: true, contrast: 'more' });
    const root = /** @type {Element} */ (one(element, '.root'));
    expect(root.hasAttribute('style')).toBe(false);
    expect(root.classList.contains('reduced-motion')).toBe(true);
    expect(root.classList.contains('contrast-more')).toBe(true);
    const computed = getComputedStyle(root);
    expect(computed.getPropertyValue('--wn-motion-duration').trim()).toBe('0ms');
    expect(computed.getPropertyValue('--wn-fg').trim().toLowerCase()).toBe('#000000');
  });

  test('focus() is false before config, and true with the control focused after', async () => {
    recordingHost();
    const empty = await mount(null);
    expect(empty.focus()).toBe(false);

    const element = await mount(VALID);
    expect(element.focus()).toBe(true);
    expect(element.renderRoot.activeElement).toBe(one(element, 'button'));
  });

  test('focus() is false when the nub is not connected', async () => {
    recordingHost();
    const element = await mount(VALID);
    element.remove();
    expect(element.focus()).toBe(false);
  });
});
