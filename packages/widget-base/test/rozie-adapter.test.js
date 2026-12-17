// defineRozieWidget in a real browser. The view here is a hand-written Solid component that
// reads its props the way Rozie's compiled Solid output does (lazy getters read inside render
// effects) and calls the handlers a `.rozie` view's `$emit` and `$model` writes become. No Rozie
// compile runs in this package: widget-base never imports `@rozie/*`, and the bridge's contract
// is the props object, which this file pins.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRenderEffect } from 'solid-js';
import { HOST_EVENT_TYPE, PROTOCOL_REVISION } from '../src/codes.js';
import { defineRozieWidget } from '../src/rozie.js';

const catalog = {
  'acme-tally.count': 'Count {n}',
  'acme-tally.motion': 'motion {m}',
  'acme-tally.contrast': 'contrast {c}',
  'acme-tally.empty.heading': 'Nothing yet',
  'acme-tally.empty.body': 'No content.',
  'acme-tally.error.heading': 'Cannot load',
  'acme-tally.error.body': 'Bad content.',
};

const versioned = {
  version: 1,
  encode: (model) => ({ count: model.count }),
  decode: (payload) => (Number.isInteger(payload.count) ? { count: payload.count } : undefined),
  initial: { count: 0 },
};

const base = {
  name: 'acme-tally',
  capabilities: Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']),
  extraChecks: (config) =>
    typeof config?.prompt === 'string' ? [] : [{ pointer: '', key: 'check.invalid' }],
  catalog,
  state: versioned,
};

/** The props the view saw last, so a test can call its handlers as a `.rozie` view would. */
let seen = null;

/** A view that shows its count, motion and contrast through the text it was given. */
function View(props) {
  seen = props;
  const count = document.createElement('p');
  count.className = 'count';
  const prefs = document.createElement('p');
  prefs.className = 'prefs';
  createRenderEffect(() => {
    count.textContent = 'state' in props ? props.text('count', { n: props.state.count }) : '-';
    prefs.textContent = `${props.text('motion', { m: String(props.reducedMotion) })} ${props.text('contrast', { c: props.contrast })}`;
  });
  const status = document.createElement('p');
  status.className = 'status';
  status.tabIndex = -1;
  return [count, prefs, status];
}

let defined = 0;
const mounted = [];
const detachers = [];

function recordingHost(options = {}) {
  const host = { writes: [], events: [], announced: [], stored: options.stored };
  let release = () => {};
  const gate = options.holdRead ? new Promise((resolve) => (release = resolve)) : null;
  host.releaseRead = () => release();
  const services = {
    async readState() {
      if (gate) await gate;
      return host.stored === undefined
        ? { ok: true, found: false }
        : { ok: true, found: true, value: host.stored };
    },
    writeState(scope, value) {
      host.writes.push(value);
      host.stored = value;
      return Promise.resolve({ ok: true });
    },
    recordEvent: (event) => host.events.push(event),
    announce: (text) => host.announced.push(text),
  };
  const listener = (event) => {
    event.detail.version = PROTOCOL_REVISION;
    event.detail.connect = () => services;
    event.stopPropagation();
  };
  document.addEventListener(HOST_EVENT_TYPE, listener);
  detachers.push(() => document.removeEventListener(HOST_EVENT_TYPE, listener));
  return host;
}

async function settle() {
  for (let turn = 0; turn < 8; turn += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

async function mount(definition, properties = {}, view = View) {
  defined += 1;
  const tag = `rozie-adapter-case-${defined}`;
  customElements.define(tag, class extends defineRozieWidget(definition, view) {});
  const element = document.createElement(tag);
  Object.assign(element, { contentInstanceId: 'i-1', widgetId: 'w-1' }, properties);
  document.body.append(element);
  mounted.push(element);
  await settle();
  return element;
}

const text = (element, selector) => element.shadowRoot.querySelector(selector)?.textContent;
const verbs = (host) => host.events.map((event) => event.verb);

afterEach(() => {
  for (const element of mounted.splice(0)) element.remove();
  for (const detach of detachers.splice(0)) detach();
  seen = null;
  vi.restoreAllMocks();
});

describe('defineRozieWidget: settings it trusted', () => {
  it('shows the error notice, logging once, when the view throws on settings it trusted', async () => {
    // Content that skipped the host's settings check (FORM-055).
    function Brittle(props) {
      const cards = document.createElement('p');
      cards.className = 'cards';
      cards.textContent = String(props.config.cards.length);
      return cards;
    }
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    recordingHost();
    const element = await mount(base, { config: { prompt: 'p', cards: null } }, Brittle);
    expect(text(element, '.notice')).toContain('Cannot load');
    expect(element.shadowRoot.querySelector('.cards')).toBeNull();
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0][0])).toContain('[acme-tally]');
  });
});

describe('defineRozieWidget: props and state', () => {
  it('returns a class and registers nothing', () => {
    const before = customElements.get('acme-tally');
    const Class = defineRozieWidget(base, View);
    expect(Class.prototype).toBeInstanceOf(HTMLElement);
    expect(customElements.get('acme-tally')).toBe(before);
  });

  it('passes config, text, reducedMotion and contrast, and redraws when they change', async () => {
    recordingHost();
    const element = await mount(base, { config: { prompt: 'p' } });
    expect(seen.config).toEqual({ prompt: 'p' });
    expect(text(element, '.prefs')).toBe('motion false contrast normal');
    element.reducedMotion = true;
    element.contrast = 'more';
    await settle();
    expect(text(element, '.prefs')).toBe('motion true contrast more');
  });

  it('starts from initial when nothing is saved', async () => {
    recordingHost();
    const element = await mount(base, { config: { prompt: 'p' } });
    expect(seen.state).toEqual({ count: 0 });
    expect(text(element, '.count')).toBe('Count 0');
  });

  it('starts from initial(config) when initial is a function', async () => {
    recordingHost();
    const definition = {
      ...base,
      state: { ...versioned, initial: (config) => ({ count: config.start }) },
    };
    await mount(definition, { config: { prompt: 'p', start: 3 } });
    expect(seen.state).toEqual({ count: 3 });
  });

  it('a state write saves the new model and redraws', async () => {
    const host = recordingHost();
    const element = await mount(base, { config: { prompt: 'p' } });
    seen.onStateChange({ count: 1 });
    await settle();
    expect(host.writes).toEqual([{ stateVersion: 1, payload: { count: 1 } }]);
    expect(text(element, '.count')).toBe('Count 1');
  });

  it('restores the saved model', async () => {
    recordingHost({ stored: { stateVersion: 1, payload: { count: 5 } } });
    const element = await mount(base, { config: { prompt: 'p' } });
    expect(text(element, '.count')).toBe('Count 5');
  });

  it('a restored unfinished attempt resumes, so the next write starts no new attempt', async () => {
    const host = recordingHost({ stored: { stateVersion: 1, payload: { count: 2 } } });
    await mount({ ...base, finished: (m) => m.count >= 5 }, { config: { prompt: 'p' } });
    seen.onStateChange({ count: 3 });
    await settle();
    expect(verbs(host)).not.toContain('attempt.started');
  });

  it('a restored finished attempt does not resume, so the next write starts one', async () => {
    const host = recordingHost({ stored: { stateVersion: 1, payload: { count: 5 } } });
    await mount({ ...base, finished: (m) => m.count >= 5 }, { config: { prompt: 'p' } });
    seen.onStateChange({ count: 6 });
    await settle();
    expect(verbs(host)).toEqual(['attempt.started']);
  });

  it('a config change keeps a model the codec still accepts and falls back to initial otherwise', async () => {
    recordingHost();
    const owned = {
      write: (model) => ({ stateVersion: 1, payload: { count: model.count } }),
      read: (value, config) =>
        value?.payload?.count <= config.max
          ? { discarded: false, model: { count: value.payload.count } }
          : { discarded: true, reason: 'too-big' },
      initial: () => ({ count: 0 }),
    };
    const element = await mount({ ...base, state: owned }, { config: { prompt: 'p', max: 10 } });
    seen.onStateChange({ count: 4 });
    await settle();
    element.config = { prompt: 'p', max: 8 };
    await settle();
    expect(text(element, '.count')).toBe('Count 4');
    element.config = { prompt: 'p', max: 2 };
    await settle();
    expect(text(element, '.count')).toBe('Count 0');
  });

  it('no state codec means no state prop and no onStateChange', async () => {
    recordingHost();
    const stateless = { ...base, state: undefined };
    await mount(stateless, { config: { prompt: 'p' } });
    expect('state' in seen).toBe(false);
    expect(seen.onStateChange).toBeUndefined();
  });
});

describe('defineRozieWidget: events and attempts', () => {
  const responded = {
    verb: 'item.responded',
    payload: { itemId: 'a', itemKind: 'choice', response: true, judgement: 'correct' },
  };

  it('record sends telemetry, beginning the attempt first', async () => {
    const host = recordingHost();
    await mount(base, { config: { prompt: 'p' } });
    seen.onRecord(responded);
    await settle();
    expect(verbs(host)).toEqual(['attempt.started', 'item.responded']);
    expect(host.events[1].payload).toEqual(responded.payload);
  });

  it('a state write then a record gives one attempt.started', async () => {
    const host = recordingHost();
    await mount(base, { config: { prompt: 'p' } });
    seen.onStateChange({ count: 1 });
    seen.onRecord(responded);
    await settle();
    expect(verbs(host)).toEqual(['attempt.started', 'item.responded']);
  });

  it('announce reaches the live region', async () => {
    const host = recordingHost();
    await mount(base, { config: { prompt: 'p' } });
    seen.onAnnounce('Done');
    await settle();
    expect(host.announced).toEqual(['Done']);
  });

  it('finish ends the attempt, so the next write starts another', async () => {
    const host = recordingHost();
    await mount(base, { config: { prompt: 'p' } });
    seen.onStateChange({ count: 1 });
    seen.onFinish();
    seen.onStateChange({ count: 2 });
    await settle();
    expect(verbs(host)).toEqual(['attempt.started', 'attempt.started']);
  });

  it('focus focuses the selector after the next render', async () => {
    recordingHost();
    const element = await mount(base, { config: { prompt: 'p' } });
    seen.onStateChange({ count: 1 });
    seen.onFocus({ selector: '.status' });
    await settle();
    expect(element.shadowRoot.activeElement?.className).toBe('status');
  });

  it('act notes an action: a saved record arriving afterwards is not applied over it', async () => {
    const host = recordingHost({
      holdRead: true,
      stored: { stateVersion: 1, payload: { count: 5 } },
    });
    const element = await mount(base, { config: { prompt: 'p' } });
    seen.onAct();
    host.releaseRead();
    await settle();
    expect(text(element, '.count')).toBe('Count 0');
    expect(host.writes).toEqual([]);
  });
});
