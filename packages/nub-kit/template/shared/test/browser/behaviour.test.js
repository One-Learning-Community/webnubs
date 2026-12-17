// __NUB_NAME__'s behaviour tests, run in Chromium by `vitest.config.ts` beside this package.
//
// ONE FILE FOR BOTH BUILDS. It imports the widget as `widget-under-test`, which the Lit and the
// Solid `vitest.config.ts` each alias to their own module, and it touches the widget only through
// the DOM (`element.shadowRoot`), so it does not know which framework drew it.
//
// WHEN YOU CHANGE THE INTERACTION: edit the facts block below (every line marked `TEMPLATE:`),
// then the `render` and `pick` groups. The `config`, `state`, `deadline` and `a11y` groups read
// the facts and should keep passing untouched. If `config › sample config passes checkConfig`
// fails, fix SAMPLE_CONFIG first: every other failure after a schema change follows from it.
//
// THE HOST IS BUILT HERE rather than imported from the conformance suite, which is the grader
// and must stay independent of the thing it grades. It answers the discovery handshake during
// the dispatch, and it can be told to never settle a read or a write, which is how the
// widget-owned deadline is proven rather than asserted.

import { afterEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { PROTOCOL_REVISION } from '@webnubs/widget-base';
import { WidgetClass, suggestedTagName } from 'widget-under-test';
import en from '../../src/messages/en.json' with { type: 'json' };

/** The skeleton's runtime string for a key, from the catalog it ships. */
const text = (key) => en[`${suggestedTagName}.${key}`];

// ── The template's facts ─────────────────────────────────────────────────────────────────────
// TEMPLATE: a config form-schema.json accepts, and one it refuses.
const SAMPLE_CONFIG = Object.freeze({ statement: 'Water boils at *100 degrees* at sea level.' });
const INVALID_CONFIG = Object.freeze({ statement: '' });
// TEMPLATE: the controls a learner picks from, in render order, and how to find them. Each key
// has an `option.<key>` label in src/messages/en.json.
const OPTION_KEYS = Object.freeze(['agree', 'disagree']);
const OPTION_SELECTOR = '.option';
const optionLabels = () => OPTION_KEYS.map((key) => text(`option.${key}`));
// TEMPLATE: what one pick of `key` saves, sends and announces.
const pickRecord = (key) => ({ stateVersion: 1, payload: { choice: key } });
const respondedPayload = (key) => ({
  itemId: 'statement',
  itemKind: 'choice',
  response: key,
  judgement: 'unjudged',
});
const PICK_EVENTS = Object.freeze(['attempt.started', 'item.responded']);
const chosenStatus = (key) => text('status.chosen').replace('{choice}', text(`option.${key}`));
// TEMPLATE: stored records src/state.js must discard, with the reason it reports.
const BAD_RECORDS = [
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
// ─────────────────────────────────────────────────────────────────────────────────────────────

const HOST_EVENT_TYPE = 'webnubs:host';
const DISCARD_EVENT = 'webnubs-state-discarded';
const LIVE_SELECTOR =
  '[aria-live], [role="status"], [role="alert"], [role="log"], [role="marquee"], [role="timer"]';
const DEADLINE_MS = 50;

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
const options = (element) => [...element.shadowRoot.querySelectorAll(OPTION_SELECTOR)];

/** Click the option at `index` in OPTION_KEYS and let the render land. */
async function pick(element, index) {
  options(element)[index].click();
  await settle();
}

const pressed = (element) => options(element).map((option) => option.getAttribute('aria-pressed'));
const unpressed = () => OPTION_KEYS.map(() => 'false');
const pressedAt = (index) => OPTION_KEYS.map((_, i) => (i === index ? 'true' : 'false'));

describe('config', () => {
  test('sample config passes checkConfig', () => {
    expect(
      WidgetClass.checkConfig(SAMPLE_CONFIG),
      'SAMPLE_CONFIG is refused: change it to match form-schema.json',
    ).toEqual([]);
  });

  test('invalid config is refused by checkConfig', () => {
    expect(WidgetClass.checkConfig(INVALID_CONFIG).length).toBeGreaterThan(0);
  });
});

describe('render', () => {
  test('no config shows the empty notice', async () => {
    const host = recordingHost();
    const element = await mount(null);
    expect(options(element)).toHaveLength(0);
    expect(one(element, '[tabindex]')).toBeNull();
    expect(one(element, '.notice')?.textContent).toContain(text('empty.heading'));
    expect(host.reads).toEqual([]);
    expect(host.events).toEqual([]);
    expect(host.announcements).toEqual([]);
  });

  test('invalid config shows the error notice', async () => {
    const host = recordingHost();
    const element = await mount(INVALID_CONFIG);
    expect(options(element)).toHaveLength(0);
    expect(one(element, '.notice')?.textContent).toContain(text('error.heading'));
    expect(host.reads).toEqual([]);
    expect(host.events).toEqual([]);
  });

  test('options render unpressed and connecting sends nothing', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    expect(host.events).toEqual([]);
    expect(options(element).map((option) => option.textContent.trim())).toEqual(optionLabels());
    expect(pressed(element)).toEqual(unpressed());
    expect(one(element, '.status')).toBeNull();
  });

  // TEMPLATE: the four statement tests below are about the skeleton's one Markdown field.
  test('statement renders Markdown', async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    expect(one(element, '.statement em')?.textContent).toBe('100 degrees');
  });

  test('same statement keeps its nodes', async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    const before = one(element, '.statement em');
    element.config = { ...SAMPLE_CONFIG };
    await settle();
    expect(one(element, '.statement em')).toBe(before);
    element.config = { statement: 'A *different* statement.' };
    await settle();
    expect(one(element, '.statement em')).not.toBe(before);
    expect(one(element, '.statement em')?.textContent).toBe('different');
  });

  test('https link renders', async () => {
    recordingHost();
    const element = await mount({ statement: 'See [the guide](https://example.org/).' });
    const links = [...element.shadowRoot.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['https://example.org/']);
  });

  test('other link schemes are refused', async () => {
    // Two layers: the host refuses the scheme when it accepts the content (TEXT-009, FORM-055),
    // and the renderer's own https-only policy answers here, should content ever get past it:
    // the activity shows, and the link is not one.
    recordingHost();
    const element = await mount({ statement: '[unsafe](javascript:alert(1))' });
    expect(element.shadowRoot.querySelectorAll('a')).toHaveLength(0);
    expect(element.shadowRoot.textContent).toContain('unsafe');
    expect(options(element)).toHaveLength(OPTION_KEYS.length);
  });
});

describe('pick', () => {
  const LAST = OPTION_KEYS.length - 1;

  test('first pick sends the pick events', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, LAST);
    expect(host.events.map((event) => event.verb)).toEqual(PICK_EVENTS);
    expect(host.events.at(-1)).toEqual({
      verb: 'item.responded',
      payload: respondedPayload(OPTION_KEYS[LAST]),
    });
    expect(host.events.some((event) => event.verb === 'result.scored')).toBe(false);
  });

  test('pick announces and shows the status', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, LAST);
    expect(host.announcements).toEqual([chosenStatus(OPTION_KEYS[LAST])]);
    expect(one(element, '.status')?.textContent).toContain(chosenStatus(OPTION_KEYS[LAST]));
    expect(pressed(element)).toEqual(pressedAt(LAST));
  });

  test('pick saves the record', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, LAST);
    expect(host.writes).toEqual([pickRecord(OPTION_KEYS[LAST])]);
  });

  test('repeat pick is ignored', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, 0);
    const events = host.events.length;
    await pick(element, 0);
    expect(host.events).toHaveLength(events);
    expect(host.writes).toHaveLength(1);
  });

  test('switching changes the answer', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, 0);
    const events = host.events.length;
    await pick(element, LAST);
    expect(host.events).toHaveLength(events + 1);
    expect(host.events.at(-1)).toEqual({
      verb: 'item.responded',
      payload: respondedPayload(OPTION_KEYS[LAST]),
    });
    expect(host.writes).toEqual([pickRecord(OPTION_KEYS[0]), pickRecord(OPTION_KEYS[LAST])]);
  });

  test('announce failure keeps the pick', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = recordingHost({ announceThrows: true });
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, 0);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`[${suggestedTagName}]`));
    expect(host.writes).toHaveLength(1);
    expect(one(element, '.status')).not.toBeNull();
  });
});

describe('real mouse clicks', () => {
  // A script's .click() fires no pointer events; a real click does. Rozie's r-keynav commits on a
  // pointer press, so a skeleton that also listened for clicks would act twice on every real
  // click. These run on every framework's skeleton, so none of them can.
  test('a real click picks an option once, saved once', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await userEvent.click(options(element)[0]);
    await settle();
    expect(pressed(element)).toEqual(pressedAt(0));
    expect(host.writes).toEqual([pickRecord(OPTION_KEYS[0])]);
  });

  test('a second real click on the same option changes nothing', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await userEvent.click(options(element)[0]);
    await settle();
    await userEvent.click(options(element)[0]);
    await settle();
    expect(pressed(element)).toEqual(pressedAt(0));
    expect(host.writes).toEqual([pickRecord(OPTION_KEYS[0])]);
  });
});

describe('state', () => {
  const LAST = OPTION_KEYS.length - 1;

  test('restores the stored pick', async () => {
    const host = recordingHost({ stored: pickRecord(OPTION_KEYS[LAST]) });
    const element = await mount(SAMPLE_CONFIG);
    expect(host.reads).toEqual([{ contentInstanceId: 'instance-1', widgetId: 'nub-1' }]);
    expect(pressed(element)).toEqual(pressedAt(LAST));
  });

  test('restore sends no telemetry', async () => {
    const host = recordingHost({ stored: pickRecord(OPTION_KEYS[LAST]) });
    await mount(SAMPLE_CONFIG);
    expect(host.events).toEqual([]);
    expect(host.announcements).toEqual([]);
  });

  test('a saved pick restores on remount', async () => {
    const first = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, LAST);
    const stored = first.stored;
    element.remove();
    first.detach();
    recordingHost({ stored });
    expect(pressed(await mount(SAMPLE_CONFIG))).toEqual(pressedAt(LAST));
  });

  test("late read keeps the learner's pick", async () => {
    const host = recordingHost({ stored: pickRecord(OPTION_KEYS[0]), read: 'held' });
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, LAST);
    host.release();
    await settle();
    expect(pressed(element)).toEqual(pressedAt(LAST));
    expect(host.writes).toEqual([pickRecord(OPTION_KEYS[LAST])]);
  });

  for (const [label, stored, reason] of BAD_RECORDS) {
    test(`discards ${label}`, async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const reported = [];
      const listener = (event) => reported.push(event.detail);
      document.addEventListener(DISCARD_EVENT, listener);
      try {
        const host = recordingHost({ stored });
        const element = await mount(SAMPLE_CONFIG);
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

describe('deadline', () => {
  test('read that never settles unblocks', async () => {
    const host = recordingHost({ read: 'never' });
    const element = await mount(SAMPLE_CONFIG);
    await wait(DEADLINE_MS * 3);
    expect(host.signals[0]?.aborted).toBe(true);
    await pick(element, 0);
    expect(host.events.map((event) => event.verb)).toEqual(PICK_EVENTS);
    expect(one(element, '.status')).not.toBeNull();
  });

  test('read that throws starts clean', async () => {
    recordingHost({ read: 'throw' });
    const element = await mount(SAMPLE_CONFIG);
    expect(options(element)).toHaveLength(OPTION_KEYS.length);
    expect(one(element, '.status')).toBeNull();
  });

  test('write that never settles warns', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = recordingHost({ write: 'never' });
    const element = await mount(SAMPLE_CONFIG);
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

describe('a11y', () => {
  test('no live region in any state', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    recordingHost();
    const states = [await mount(null), await mount(INVALID_CONFIG), await mount(SAMPLE_CONFIG)];
    const picked = await mount(SAMPLE_CONFIG);
    await pick(picked, 0);
    states.push(picked);
    for (const element of states) {
      expect(element.shadowRoot.querySelectorAll(LIVE_SELECTOR)).toHaveLength(0);
    }
    warn.mockRestore();
  });

  test('lang and dir follow contentLanguage', async () => {
    recordingHost();
    const english = await mount(SAMPLE_CONFIG, { contentLanguage: 'en-GB' });
    expect(one(english, '.root')?.getAttribute('lang')).toBe('en-GB');
    expect(one(english, '.root')?.getAttribute('dir')).toBe('ltr');
    const arabic = await mount(SAMPLE_CONFIG, { contentLanguage: 'ar' });
    expect(one(arabic, '.root')?.getAttribute('lang')).toBe('ar');
    expect(one(arabic, '.root')?.getAttribute('dir')).toBe('rtl');
  });

  test('preferences become classes', async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG, { reducedMotion: true, contrast: 'more' });
    const root = /** @type {Element} */ (one(element, '.root'));
    expect(root.hasAttribute('style')).toBe(false);
    expect(root.classList.contains('reduced-motion')).toBe(true);
    expect(root.classList.contains('contrast-more')).toBe(true);
    const computed = getComputedStyle(root);
    expect(computed.getPropertyValue('--wn-motion-duration').trim()).toBe('0ms');
    expect(computed.getPropertyValue('--wn-fg').trim().toLowerCase()).toBe('#000000');
  });

  test('focus before config is false', async () => {
    recordingHost();
    expect((await mount(null)).focus()).toBe(false);
  });

  test('focus lands on the first option', async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    expect(element.focus()).toBe(true);
    expect(element.shadowRoot.activeElement).toBe(options(element)[0]);
  });

  test('focus when disconnected is false', async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    element.remove();
    expect(element.focus()).toBe(false);
  });
});
