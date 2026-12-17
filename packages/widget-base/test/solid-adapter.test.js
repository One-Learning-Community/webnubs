// defineSolidWidget in a real browser. The test widget is an ordinary Solid component built
// from Solid's own primitives (no compile step here), and it gets notices, saving, restoring,
// language, preferences and focus from the adapter and the core, as a Lit widget does.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRenderEffect, createSignal, onCleanup } from 'solid-js';
import { HOST_EVENT_TYPE, HOST_EXPECTED_ATTRIBUTE, PROTOCOL_REVISION } from '../src/codes.js';
import { HOST_ABSENT_PART } from '../src/host-absent-notice.js';
import { defineSolidWidget } from '../src/solid.js';

const catalog = {
  'acme-tally.action': 'Add one',
  'acme-tally.count': 'Count {n}',
  'acme-tally.empty.heading': 'Nothing yet',
  'acme-tally.empty.body': 'No content.',
  'acme-tally.error.heading': 'Cannot load',
  'acme-tally.error.body': 'Bad content.',
};

let cleanups = 0;

const definition = {
  name: 'acme-tally',
  capabilities: Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']),
  extraChecks: (config) =>
    typeof config?.prompt === 'string' ? [] : [{ pointer: '', key: 'check.invalid' }],
  catalog,
  state: {
    version: 1,
    encode: (model) => ({ count: model.count }),
    decode: (payload) => (Number.isInteger(payload.count) ? { count: payload.count } : undefined),
  },
  focusTarget: '.action',
};

/** A Tally: a prompt, a button that counts, and a status line. */
function Tally(w) {
  const [count, setCount] = createSignal(0);
  w.state({ save: () => ({ count: count() }), restore: (model) => setCount(model.count) });
  onCleanup(() => {
    cleanups += 1;
  });
  const prompt = document.createElement('p');
  prompt.className = 'prompt';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'action';
  button.addEventListener('click', () => {
    w.beginAttempt();
    setCount(count() + 1);
    w.save();
    w.focusAfterRender('.status');
  });
  const status = document.createElement('p');
  status.className = 'status';
  status.tabIndex = -1;
  createRenderEffect(() => {
    prompt.textContent = w.config().prompt;
    button.textContent = w.text('action');
    status.textContent = w.text('count', { n: count() });
  });
  return [prompt, button, status];
}

const Base = defineSolidWidget(definition, Tally);

let defined = 0;
const mounted = [];
const detachers = [];

function recordingHost(options = {}) {
  const host = { writes: [], events: [], stored: options.stored };
  const services = {
    readState: () =>
      Promise.resolve(
        host.stored === undefined
          ? { ok: true, found: false }
          : { ok: true, found: true, value: host.stored },
      ),
    writeState(scope, value) {
      host.writes.push(value);
      host.stored = value;
      return Promise.resolve({ ok: true });
    },
    recordEvent: (event) => host.events.push(event),
    announce() {},
  };
  const listener = (event) => {
    event.detail.version = options.revision ?? PROTOCOL_REVISION;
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

function nextTag() {
  defined += 1;
  return `solid-adapter-case-${defined}`;
}

async function mount(properties = {}) {
  const tag = nextTag();
  customElements.define(tag, class extends Base {});
  const element = document.createElement(tag);
  Object.assign(element, { contentInstanceId: 'i-1', widgetId: 'w-1' }, properties);
  document.body.append(element);
  mounted.push(element);
  await settle();
  return element;
}

const one = (element, selector) => element.shadowRoot.querySelector(selector);

afterEach(() => {
  for (const element of mounted.splice(0)) element.remove();
  for (const detach of detachers.splice(0)) detach();
  vi.restoreAllMocks();
});

describe('defineSolidWidget', () => {
  it('answers checkConfig as a static, creating no DOM', () => {
    const before = document.querySelectorAll('*').length;
    expect(Base.checkConfig({ prompt: 'Count' })).toEqual([]);
    expect(Base.checkConfig({ nope: 1 }, { locale: 'en' })).toEqual([
      { pointer: '', message: expect.stringMatching(/\S/) },
    ]);
    expect(document.querySelectorAll('*').length).toBe(before);
  });

  it('shows the host-absent banner when no host answers', async () => {
    document.documentElement.setAttribute(HOST_EXPECTED_ATTRIBUTE, '');
    try {
      const element = await mount();
      expect(element.shadowRoot.querySelector(`[part~="${HOST_ABSENT_PART}"]`)).not.toBeNull();
    } finally {
      document.documentElement.removeAttribute(HOST_EXPECTED_ATTRIBUTE);
    }
  });

  it('returns a class and registers nothing', () => {
    expect(typeof Base).toBe('function');
    expect(Base.prototype).toBeInstanceOf(HTMLElement);
    expect(Base.capabilities).toEqual(definition.capabilities);
  });

  it('shows the empty notice before config', async () => {
    recordingHost();
    const element = await mount();
    expect(one(element, '.notice')?.textContent).toContain('Nothing yet');
    expect(one(element, '.action')).toBeNull();
  });

  it('shows the error notice, logging once, when the component throws on settings it trusted', async () => {
    // Content that skipped the host's settings check (FORM-055).
    function Brittle(w) {
      const cards = document.createElement('p');
      cards.className = 'cards';
      cards.textContent = String(w.config().cards.length);
      return cards;
    }
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    recordingHost();
    const tag = nextTag();
    customElements.define(tag, class extends defineSolidWidget(definition, Brittle) {});
    const element = document.createElement(tag);
    Object.assign(element, { contentInstanceId: 'i-1', widgetId: 'w-1' });
    element.config = { prompt: 'p', cards: null };
    document.body.append(element);
    mounted.push(element);
    await settle();
    expect(one(element, '.notice')?.textContent).toContain('Cannot load');
    expect(one(element, '.cards')).toBeNull();
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0][0])).toContain('[acme-tally]');
  });

  it('shows the error notice for an invalid config', async () => {
    recordingHost();
    const element = await mount({ config: { other: 1 } });
    expect(one(element, '.notice')?.textContent).toContain('Cannot load');
  });

  it('shows the activity inside a root carrying lang and dir, in an open shadow root', async () => {
    recordingHost();
    const element = await mount({ config: { prompt: 'Count things' } });
    expect(element.shadowRoot.mode).toBe('open');
    const root = one(element, '.root');
    expect(root?.getAttribute('lang')).toBe('en');
    expect(root?.getAttribute('dir')).toBe('ltr');
    expect(one(element, '.prompt')?.textContent).toBe('Count things');
  });

  it('follows a config the host replaces at runtime', async () => {
    recordingHost();
    const element = await mount({ config: { prompt: 'a' } });
    element.config = { other: 1 };
    await settle();
    expect(one(element, '.notice')?.textContent).toContain('Cannot load');
    element.config = { prompt: 'b' };
    await settle();
    expect(one(element, '.prompt')?.textContent).toBe('b');
  });

  it('keeps the learner work across a valid, invalid, valid config swap', async () => {
    recordingHost();
    const element = await mount({ config: { prompt: 'a' } });
    one(element, '.action').click();
    one(element, '.action').click();
    await settle();
    expect(one(element, '.status')?.textContent).toBe('Count 2');
    element.config = { other: 1 };
    await settle();
    element.config = { prompt: 'b' };
    await settle();
    expect(one(element, '.prompt')?.textContent).toBe('b');
    expect(one(element, '.status')?.textContent).toBe('Count 2');
  });

  it('follows a language the host changes at runtime', async () => {
    recordingHost();
    const element = await mount({ config: { prompt: 'a' } });
    element.contentLanguage = 'ar';
    await settle();
    expect(one(element, '.root')?.getAttribute('lang')).toBe('ar');
    expect(one(element, '.root')?.getAttribute('dir')).toBe('rtl');
  });

  it('puts pushed preferences on the root class and adopts the preference sheet', async () => {
    recordingHost();
    const element = await mount({ config: { prompt: 'a' } });
    element.reducedMotion = true;
    await settle();
    expect(one(element, '.root')?.classList.contains('reduced-motion')).toBe(true);
    expect(element.shadowRoot.adoptedStyleSheets.length).toBeGreaterThan(0);
  });

  it('never reflects host inputs to attributes', async () => {
    recordingHost();
    const element = await mount({ config: { prompt: 'a' }, contentLanguage: 'fr' });
    expect(element.getAttributeNames()).toEqual([]);
  });

  it('honours a property set before the element was defined', async () => {
    recordingHost();
    const tag = nextTag();
    const element = document.createElement(tag);
    element.config = { prompt: 'early' };
    Object.assign(element, { contentInstanceId: 'i-1', widgetId: 'w-1' });
    document.body.append(element);
    mounted.push(element);
    customElements.define(tag, class extends Base {});
    await settle();
    expect(one(element, '.prompt')?.textContent).toBe('early');
  });

  it('saves after an action and restores into a fresh element', async () => {
    const host = recordingHost();
    const first = await mount({ config: { prompt: 'a' } });
    one(first, '.action').click();
    await settle();
    expect(host.writes).toEqual([{ stateVersion: 1, payload: { count: 1 } }]);
    expect(host.events.map((event) => event.verb)).toEqual(['attempt.started']);
    const second = await mount({ config: { prompt: 'a' } });
    expect(one(second, '.status')?.textContent).toBe('Count 1');
  });

  it('moves focus where the action asked, after the update', async () => {
    recordingHost();
    const element = await mount({ config: { prompt: 'a' } });
    one(element, '.action').click();
    await settle();
    expect(element.shadowRoot.activeElement).toBe(one(element, '.status'));
  });

  it('focus() lands on the declared target and says so, and is false on a notice', async () => {
    recordingHost();
    const element = await mount({ config: { prompt: 'a' } });
    expect(element.focus()).toBe(true);
    expect(element.shadowRoot.activeElement).toBe(one(element, '.action'));
    const empty = await mount();
    expect(empty.focus()).toBe(false);
  });

  it('shows the refusal notice for an incompatible host', async () => {
    recordingHost({ revision: '9.0.0' });
    const element = await mount({ config: { prompt: 'a' } });
    expect(element.shadowRoot.textContent).toContain('cannot run here');
  });

  it('a synchronous move keeps unsaved in-progress state', async () => {
    recordingHost();
    const element = await mount({ config: { prompt: 'a' } });
    const before = cleanups;
    one(element, '.action').click();
    one(element, '.action').click();
    element.remove();
    document.body.append(element);
    await settle();
    expect(cleanups).toBe(before);
    expect(one(element, '.status')?.textContent).toBe('Count 2');
  });

  it('a lasting disconnection disposes, and a later reconnection restores from saved state', async () => {
    recordingHost();
    const element = await mount({ config: { prompt: 'a' } });
    one(element, '.action').click();
    await settle();
    const before = cleanups;
    element.remove();
    await settle();
    expect(cleanups).toBe(before + 1);
    document.body.append(element);
    await settle();
    expect(one(element, '.status')?.textContent).toBe('Count 1');
  });
});

describe('a Solid widget that states its own empty rules', () => {
  it('renders the root wrapper and no notice before config', async () => {
    recordingHost();
    const Quiet = defineSolidWidget({ ...definition, unconfigured: 'blank' }, Tally);
    const tag = nextTag();
    customElements.define(tag, class extends Quiet {});
    const element = document.createElement(tag);
    document.body.append(element);
    mounted.push(element);
    await settle();
    const root = one(element, '.root');
    expect(root?.getAttribute('lang')).toBe('en');
    expect(one(element, '.notice')).toBeNull();
    expect(one(element, '.action')).toBeNull();
    expect(root?.textContent.trim()).toBe('');
  });
});

describe('the Solid notices', () => {
  it('carry the heading and body classes and parts the widgets have always rendered', async () => {
    recordingHost();
    const element = await mount({ config: { other: 1 } });
    const notice = one(element, '.notice');
    expect(notice?.getAttribute('part')).toBe('notice');
    const [heading, body, ...rest] = notice.children;
    expect(rest).toEqual([]);
    expect(heading.localName).toBe('p');
    expect(heading.getAttribute('class')).toBe('notice-heading');
    expect(heading.getAttribute('part')).toBe('notice-heading');
    expect(heading.textContent.trim()).toBe('Cannot load');
    expect(body.localName).toBe('p');
    expect(body.getAttribute('class')).toBe('notice-body');
    expect(body.getAttribute('part')).toBe('notice-body');
    expect(body.textContent.trim()).toBe('Bad content.');
  });
});
