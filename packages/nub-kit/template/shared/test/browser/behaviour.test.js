// __NUB_NAME__'s behaviour tests, run in Chromium by `vitest.config.ts` beside this package.
//
// ONE FILE FOR BOTH BUILDS. It imports the widget as `widget-under-test`, which the Lit and the
// Solid `vitest.config.ts` each alias to their own module, and it touches the widget only through
// the DOM (`element.shadowRoot`), so it does not know which framework drew it.
//
// Written against the kit's skeleton and inherited by every generated nub: when a nub replaces
// the "Agree or Disagree" interaction with its own, it replaces the interaction cases here too,
// and keeps the lifecycle, state, deadline, live-region, language and focus cases.
//
// THE HOST IS BUILT HERE rather than imported from the conformance suite, which is the
// grader and must stay independent of the thing it grades (`widgets/mcq/test/browser/
// fixture.js`). It answers the specified discovery handshake during the dispatch, and it can
// be told to never settle a read or a write, which is how the widget-owned deadline is
// proven rather than asserted.

import { afterEach, describe, expect, test, vi } from 'vitest';
import { PROTOCOL_REVISION } from '@webnubs/widget-base';
import { WidgetClass, suggestedTagName } from 'widget-under-test';
import en from '../../src/messages/en.json' with { type: 'json' };

const HOST_EVENT_TYPE = 'webnubs:host';
const DISCARD_EVENT = 'webnubs-state-discarded';
const LIVE_SELECTOR =
  '[aria-live], [role="status"], [role="alert"], [role="log"], [role="marquee"], [role="timer"]';
const DEADLINE_MS = 50;
const VALID = Object.freeze({ statement: 'Water boils at *100 degrees* at sea level.' });

/** The skeleton's runtime string for a key, from the catalog it ships. */
const text = (key) => en[`${suggestedTagName}.${key}`];

const STORED_AGREE = { stateVersion: 1, payload: { choice: 'agree' } };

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
 * @param {{stored?: unknown, read?: 'answer' | 'never' | 'throw' | 'held', write?: 'answer' | 'never', announceThrows?: boolean}} [options]
 */
function recordingHost(options = {}) {
  let releaseRead = () => {};
  const host = {
    /** Settle a `held` read. */
    release: () => releaseRead(),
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
      if (options.read === 'held') {
        // Answers with what was stored when the read was ISSUED, as a slow host would.
        const answer =
          host.stored === undefined
            ? { ok: true, found: false }
            : { ok: true, found: true, value: host.stored };
        return new Promise((resolve) => {
          releaseRead = () => resolve(answer);
        });
      }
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
async function settle() {
  for (let turn = 0; turn < 8; turn += 1) await new Promise((resolve) => setTimeout(resolve, 0));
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
  await settle();
  return element;
}

const one = (element, selector) => element.shadowRoot.querySelector(selector);
const options = (element) => [...element.shadowRoot.querySelectorAll('.option')];

/** Click an option (0 is Agree, 1 is Disagree) and let the render land. */
async function pick(element, index) {
  options(element)[index].click();
  await settle();
}

describe('before and without a usable config', () => {
  test('no config: a notice, no control, no tab stop, no state read, no telemetry', async () => {
    const host = recordingHost();
    const element = await mount(null);

    expect(options(element)).toHaveLength(0);
    expect(one(element, '[tabindex]')).toBeNull();
    expect(one(element, '.notice')?.textContent).toContain(text('empty.heading'));
    expect(host.reads).toEqual([]);
    expect(host.events).toEqual([]);
    expect(host.announcements).toEqual([]);
  });

  test('an invalid config shows the error notice and no control', async () => {
    const host = recordingHost();
    const element = await mount({ statement: '' });

    expect(options(element)).toHaveLength(0);
    expect(one(element, '.notice')?.textContent).toContain(text('error.heading'));
    expect(host.reads).toEqual([]);
    expect(host.events).toEqual([]);
  });
});

describe('the interaction', () => {
  test('connecting emits nothing; the statement renders through the Markdown renderer', async () => {
    const host = recordingHost();
    const element = await mount(VALID);

    expect(host.events).toEqual([]);
    expect(one(element, '.statement em')?.textContent).toBe('100 degrees');
    expect(options(element).map((option) => option.textContent.trim())).toEqual([
      text('option.agree'),
      text('option.disagree'),
    ]);
    expect(options(element).map((option) => option.getAttribute('aria-pressed'))).toEqual([
      'false',
      'false',
    ]);
    expect(one(element, '.status')).toBeNull();
  });

  test('picking emits started then responded, announces, and writes the record', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await pick(element, 1);

    expect(host.events).toEqual([
      { verb: 'attempt.started', payload: {} },
      {
        verb: 'item.responded',
        payload: {
          itemId: 'statement',
          itemKind: 'choice',
          response: 'disagree',
          judgement: 'unjudged',
        },
      },
    ]);
    const chosen = text('status.chosen').replace('{choice}', text('option.disagree'));
    expect(host.announcements).toEqual([chosen]);
    expect(host.writes).toEqual([{ stateVersion: 1, payload: { choice: 'disagree' } }]);
    expect(one(element, '.status')?.textContent).toContain(chosen);
    expect(options(element).map((option) => option.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
    ]);
    expect(host.events.some((event) => event.verb === 'result.scored')).toBe(false);
  });

  test('picking the same option again is inert; the other one changes the answer', async () => {
    const host = recordingHost();
    const element = await mount(VALID);
    await pick(element, 0);
    await pick(element, 0);
    expect(host.events).toHaveLength(2);
    expect(host.writes).toHaveLength(1);

    await pick(element, 1);
    expect(host.events.map((event) => event.verb)).toEqual([
      'attempt.started',
      'item.responded',
      'item.responded',
    ]);
    expect(host.writes).toHaveLength(2);
  });

  test('a config write that keeps the statement keeps the same Markdown nodes', async () => {
    recordingHost();
    const element = await mount(VALID);
    const before = one(element, '.statement em');

    element.config = { ...VALID };
    await settle();
    expect(one(element, '.statement em')).toBe(before);

    element.config = { statement: 'A *different* statement.' };
    await settle();
    expect(one(element, '.statement em')).not.toBe(before);
    expect(one(element, '.statement em')?.textContent).toBe('different');
  });

  test('an https link in the statement renders live', async () => {
    recordingHost();
    const element = await mount({ statement: 'See [the guide](https://example.org/).' });
    const links = [...element.shadowRoot.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['https://example.org/']);
  });

  test('a statement with any other link scheme fails validation and renders no anchor', async () => {
    // Two layers: the config validator refuses the scheme first (TEXT-009), and the
    // renderer's own https-only policy is the second answer should content ever get past it.
    recordingHost();
    const element = await mount({ statement: '[unsafe](javascript:alert(1))' });
    expect(one(element, '.notice')?.textContent).toContain(text('error.heading'));
    expect(element.shadowRoot.querySelectorAll('a')).toHaveLength(0);
    expect(options(element)).toHaveLength(0);
  });

  test("a host that throws from announce costs a warning, never the learner's work", async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = recordingHost({ announceThrows: true });
    const element = await mount(VALID);
    await pick(element, 0);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`[${suggestedTagName}]`));
    expect(host.writes).toHaveLength(1);
    expect(one(element, '.status')).not.toBeNull();
  });
});

describe('learner state', () => {
  test('remounting over the stored record restores the choice and emits no telemetry', async () => {
    const first = recordingHost();
    const element = await mount(VALID);
    await pick(element, 1);
    const stored = first.stored;
    element.remove();
    first.detach();

    const second = recordingHost({ stored });
    const again = await mount(VALID);

    expect(second.reads).toHaveLength(1);
    expect(second.reads[0]).toEqual({ contentInstanceId: 'instance-1', widgetId: 'nub-1' });
    expect(options(again).map((option) => option.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
    ]);
    expect(second.events).toEqual([]);
    expect(second.announcements).toEqual([]);
  });

  test('a record that arrives after the learner acted does not overwrite their work', async () => {
    const host = recordingHost({ stored: STORED_AGREE, read: 'held' });
    const element = await mount(VALID);
    await pick(element, 1);
    host.release();
    await settle();

    expect(options(element).map((option) => option.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
    ]);
    expect(host.writes).toEqual([{ stateVersion: 1, payload: { choice: 'disagree' } }]);
  });

  const discards = [
    ['an unknown version', { stateVersion: 2, payload: {} }, 'unknown-version'],
    ['a non-object', 'agree', 'uninterpretable'],
    [
      'an unknown payload key',
      { stateVersion: 1, payload: { choice: 'agree', x: 1 } },
      'uninterpretable',
    ],
    [
      'a choice that is not an option',
      { stateVersion: 1, payload: { choice: 'maybe' } },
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
    await pick(element, 0);
    expect(host.events.map((event) => event.verb)).toEqual(['attempt.started', 'item.responded']);
    expect(one(element, '.status')).not.toBeNull();
  });

  test('a read that throws is treated as no prior state', async () => {
    recordingHost({ read: 'throw' });
    const element = await mount(VALID);
    expect(options(element)).toHaveLength(2);
    expect(one(element, '.status')).toBeNull();
  });

  test('a write that never settles is reported as not saved (timeout)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = recordingHost({ write: 'never' });
    const element = await mount(VALID);
    await pick(element, 0);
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
    const states = [await mount(null), await mount({ statement: '' }), await mount(VALID)];
    const picked = await mount(VALID);
    await pick(picked, 0);
    states.push(picked);

    for (const element of states) {
      expect(element.shadowRoot.querySelectorAll(LIVE_SELECTOR)).toHaveLength(0);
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

  test('focus() is false before config, and true with an option focused after', async () => {
    recordingHost();
    const empty = await mount(null);
    expect(empty.focus()).toBe(false);

    const element = await mount(VALID);
    expect(element.focus()).toBe(true);
    expect(element.shadowRoot.activeElement).toBe(options(element)[0]);
  });

  test('focus() is false when the nub is not connected', async () => {
    recordingHost();
    const element = await mount(VALID);
    element.remove();
    expect(element.focus()).toBe(false);
  });
});
