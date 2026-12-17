// acme-word-pick's behaviour tests, run in Chromium by `vitest.config.ts` beside this package.
//
// It imports the widget as `widget-under-test` and touches it only through the DOM
// (`element.shadowRoot`), so it does not know which framework (or which compiler) drew it.
// SPIKE: the view is `src/WordPick.rozie`; these tests are what hold Rozie's output to the
// protocol's behaviour.
//
// THE HOST IS BUILT HERE rather than imported from the conformance suite, which is the grader
// and must stay independent of the thing it grades.

import { afterEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { PROTOCOL_REVISION } from '@webnubs/widget-base';
import { WidgetClass, suggestedTagName } from 'widget-under-test';
import en from '../../src/messages/en.json' with { type: 'json' };

/** The runtime string for a key, from the catalog it ships. */
// Both builds share one catalog, keyed `acme-word-pick.`, whatever tag the build suggests.
const text = (key) => en[`acme-word-pick.${key}`];

// ── The widget's facts ───────────────────────────────────────────────────────────────────────
const SAMPLE_CONFIG = Object.freeze({
  prompt: 'Pick every *verb*.',
  passage: 'The fox [jumps] over the dog and [runs].',
});
// Words in render order: The fox jumps over the dog and runs. The targets are 2 and 7.
const WORDS = ['The', 'fox', 'jumps', 'over', 'the', 'dog', 'and', 'runs'];
const INVALID_CONFIG = Object.freeze({ prompt: 'Pick.', passage: '' });
const NO_TARGETS = Object.freeze({ prompt: 'Pick.', passage: 'Nothing is bracketed here.' });
const record = (picked, checked = false) => ({ stateVersion: 1, payload: { picked, checked } });
const BAD_RECORDS = [
  ['an unknown version', { stateVersion: 2, payload: {} }, 'unknown-version'],
  ['a non-object', 'jumps', 'uninterpretable'],
  [
    'an unknown payload key',
    { stateVersion: 1, payload: { picked: [], checked: false, x: 1 } },
    'uninterpretable',
  ],
  [
    'unsorted picks',
    { stateVersion: 1, payload: { picked: [3, 1], checked: false } },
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

const all = (element, selector) => [...element.shadowRoot.querySelectorAll(selector)];
const one = (element, selector) => element.shadowRoot.querySelector(selector);
const words = (element) => all(element, '.word');
const activeIn = (element) => element.shadowRoot.activeElement;
const pressed = (element) => words(element).map((w) => w.getAttribute('aria-pressed') === 'true');
const pressedAt = (...indexes) => WORDS.map((_, i) => indexes.includes(i));
const wordText = (w) =>
  [...w.childNodes]
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent)
    .join('');

async function pick(element, index) {
  words(element)[index].click();
  await settle();
}
async function check(element) {
  one(element, '.action').click();
  await settle();
}

describe('config', () => {
  test('sample config passes checkConfig', () => {
    expect(WidgetClass.checkConfig(SAMPLE_CONFIG)).toEqual([]);
  });
  test('an empty passage is refused', () => {
    expect(WidgetClass.checkConfig(INVALID_CONFIG).length).toBeGreaterThan(0);
  });
  test('a passage with no [target] is refused at /passage', () => {
    expect(WidgetClass.checkConfig(NO_TARGETS).map((p) => p.pointer)).toEqual(['/passage']);
  });
});

describe('render', () => {
  test('no config shows the empty notice', async () => {
    const host = recordingHost();
    const element = await mount(null);
    expect(words(element)).toHaveLength(0);
    expect(one(element, '.notice')?.textContent).toContain(text('empty.heading'));
    expect(host.events).toEqual([]);
  });

  test('invalid config shows the error notice', async () => {
    recordingHost();
    const element = await mount(NO_TARGETS);
    expect(words(element)).toHaveLength(0);
    expect(one(element, '.notice')?.textContent).toContain(text('error.heading'));
  });

  test('the passage reads as written, every word a toggle', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    expect(words(element).map(wordText)).toEqual(WORDS);
    expect(one(element, '.passage').textContent).toBe('The fox jumps over the dog and runs.');
    expect(pressed(element)).toEqual(pressedAt());
    expect(one(element, '.status')).toBeNull();
    expect(host.events).toEqual([]);
  });

  test('prompt renders Markdown', async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    expect(one(element, '.prompt em')?.textContent).toBe('verb');
  });

  test('nothing is injected into the page head', async () => {
    recordingHost();
    const before = document.head.querySelectorAll('style').length;
    await mount(SAMPLE_CONFIG);
    expect(document.head.querySelectorAll('[data-rozie-style]')).toHaveLength(0);
    expect(document.head.querySelectorAll('style')).toHaveLength(before);
  });

  test("the view's own styles reach the words inside the shadow root", async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    // min-block-size is set only by WordPick.rozie's <style>, never by styles.css.
    expect(getComputedStyle(words(element)[0]).minBlockSize).toBe('44px');
  });
});

describe('pick', () => {
  test('a pick presses the word, starts the attempt and saves', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, 2);
    expect(pressed(element)).toEqual(pressedAt(2));
    expect(host.events.map((e) => e.verb)).toEqual(['attempt.started']);
    expect(host.writes).toEqual([record([2])]);
  });

  test('a second click unpicks', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, 7);
    await pick(element, 2);
    await pick(element, 7);
    expect(pressed(element)).toEqual(pressedAt(2));
    expect(host.writes.at(-1)).toEqual(record([2]));
  });
});

describe('check', () => {
  test('after a check, focus moves to the result line', async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, 2);
    await check(element);
    expect(activeIn(element)?.classList.contains('status')).toBe(true);
  });

  test('a perfect answer scores 1 and reports each word', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, 2);
    await pick(element, 7);
    await check(element);
    const responded = host.events.filter((e) => e.verb === 'item.responded');
    expect(responded).toHaveLength(WORDS.length);
    expect(responded.every((e) => e.payload.judgement === 'correct')).toBe(true);
    expect(host.events.at(-1)).toEqual({
      verb: 'result.scored',
      payload: { score: 1, complete: true },
    });
    const status = text('status.result')
      .replace('{hits}', '2')
      .replace('{total}', '2')
      .replace('{wrong}', '0');
    expect(host.announcements).toEqual([status]);
    expect(one(element, '.status')?.textContent).toBe(status);
    expect(host.writes.at(-1)).toEqual(record([2, 7], true));
  });

  test('marks say hit, missed and wrong, and the words lock', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, 2);
    await pick(element, 3);
    await check(element);
    const classes = words(element).map(
      (w) => [...w.classList].find((c) => c.startsWith('mark-')) ?? null,
    );
    expect(classes).toEqual([
      null,
      null,
      'mark-hit',
      'mark-wrong',
      null,
      null,
      null,
      'mark-missed',
    ]);
    expect(words(element)[2].textContent).toBe(`jumps (${text('mark.hit')})`);
    expect(host.events.at(-1).payload.score).toBe(0);
    expect(one(element, '.action')).toBeNull();
    const writes = host.writes.length;
    await pick(element, 0);
    expect(pressed(element)).toEqual(pressedAt(2, 3));
    expect(host.writes).toHaveLength(writes);
  });
});

describe('keyboard', () => {
  test('one tab stop; arrows move between words', async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    expect(words(element).filter((w) => w.tabIndex === 0)).toHaveLength(1);
    element.focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    await settle();
    expect(activeIn(element)).toBe(words(element)[2]);
    await userEvent.keyboard('{End}');
    await settle();
    expect(activeIn(element)).toBe(words(element)[7]);
    await userEvent.keyboard('{Home}');
    await settle();
    expect(activeIn(element)).toBe(words(element)[0]);
  });

  test('Space and Enter each toggle exactly once', async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    element.focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight} ');
    await settle();
    expect(pressed(element)).toEqual(pressedAt(2));
    await userEvent.keyboard('{Enter}');
    await settle();
    expect(pressed(element)).toEqual(pressedAt());
  });

  test('a click moves the tab stop to the clicked word', async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, 5);
    expect(words(element)[5].tabIndex).toBe(0);
    expect(words(element).filter((w) => w.tabIndex === 0)).toHaveLength(1);
  });
});

describe('state', () => {
  const SHORT = Object.freeze({ ...SAMPLE_CONFIG, passage: 'The fox [jumps].' });

  test('a saved pick past the end of an edited passage is discarded, not shown as a result', async () => {
    recordingHost({ stored: record([5, 7], true) });
    const element = await mount(SHORT);
    expect(pressed(element)).toEqual([false, false, false]);
    expect(one(element, '.status')).toBeNull();
    expect(one(element, '.action')).not.toBeNull();
  });

  test('a config edit that removes a picked word drops the pick, so it never comes back', async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, 7);
    element.config = SHORT;
    await settle();
    expect(pressed(element)).toEqual([false, false, false]);
    element.config = SAMPLE_CONFIG;
    await settle();
    expect(pressed(element)).toEqual(pressedAt());
  });

  test('restores the stored picks without telemetry', async () => {
    const host = recordingHost({ stored: record([2, 3]) });
    const element = await mount(SAMPLE_CONFIG);
    expect(pressed(element)).toEqual(pressedAt(2, 3));
    expect(host.events).toEqual([]);
    expect(host.announcements).toEqual([]);
  });

  test('a checked record restores marked and locked', async () => {
    recordingHost({ stored: record([2], true) });
    const element = await mount(SAMPLE_CONFIG);
    expect(words(element)[7].classList.contains('mark-missed')).toBe(true);
    expect(one(element, '.action')).toBeNull();
    expect(one(element, '.status')).not.toBeNull();
  });

  test("late read keeps the learner's pick", async () => {
    const host = recordingHost({ stored: record([0]), read: 'held' });
    const element = await mount(SAMPLE_CONFIG);
    await pick(element, 7);
    host.release();
    await settle();
    expect(pressed(element)).toEqual(pressedAt(7));
  });

  for (const [label, stored, reason] of BAD_RECORDS) {
    test(`discards ${label}`, async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const reported = [];
      const listener = (event) => reported.push(event.detail);
      document.addEventListener(DISCARD_EVENT, listener);
      try {
        recordingHost({ stored });
        const element = await mount(SAMPLE_CONFIG);
        expect(reported).toEqual([{ reason }]);
        expect(pressed(element)).toEqual(pressedAt());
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
    await pick(element, 2);
    expect(pressed(element)).toEqual(pressedAt(2));
  });
});

describe('a11y', () => {
  test('no live region in any state', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    recordingHost();
    const checked = await mount(SAMPLE_CONFIG);
    await pick(checked, 2);
    await check(checked);
    for (const element of [await mount(null), await mount(NO_TARGETS), checked]) {
      expect(all(element, LIVE_SELECTOR)).toHaveLength(0);
    }
  });

  test('lang and dir follow contentLanguage', async () => {
    recordingHost();
    const arabic = await mount(SAMPLE_CONFIG, { contentLanguage: 'ar' });
    expect(one(arabic, '.root')?.getAttribute('dir')).toBe('rtl');
  });

  test('focus lands on the tab-stop word', async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    expect(element.focus()).toBe(true);
    expect(activeIn(element)).toBe(words(element)[0]);
  });

  test('focus before config is false', async () => {
    recordingHost();
    expect((await mount(null)).focus()).toBe(false);
  });
});

describe('real mouse clicks', () => {
  // A script's .click() fires no pointer events; a real click does, and r-keynav treats a
  // pointer press as a commit when @keynav-commit is bound. That once toggled every word twice.
  test('two real clicks pick two words, each saved once', async () => {
    const host = recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await userEvent.click(words(element)[2]);
    await settle();
    await userEvent.click(words(element)[7]);
    await settle();
    expect(pressed(element)).toEqual(pressedAt(2, 7));
    expect(host.writes).toEqual([record([2]), record([2, 7])]);
  });

  test('a real click on a picked word unpicks it', async () => {
    recordingHost();
    const element = await mount(SAMPLE_CONFIG);
    await userEvent.click(words(element)[2]);
    await settle();
    await userEvent.click(words(element)[2]);
    await settle();
    expect(pressed(element)).toEqual(pressedAt());
  });
});
