// WebNubsElement as a widget author meets it, in a real browser: a subclass declares its schema,
// catalog, state and focus target, writes `renderActivity()`, and gets notices, saving,
// restoring, language, preferences and focus from the base. And a subclass written against the
// base as it was before the core (its own `renderWidget()`, its own host properties, its own
// `calls` and `restore`) still runs, which is what keeps the unmoved widgets working.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { html } from 'lit';
import { HOST_EVENT_TYPE, HOST_EXPECTED_ATTRIBUTE, PROTOCOL_REVISION } from '../src/codes.js';
import { HOST_ABSENT_PART } from '../src/host-absent-notice.js';
import { WebNubsElement } from '../src/lit.js';
import { createRestore, writeStateBounded } from '../src/state.js';

const schema = { required: ['prompt'] };
const validate = (config) => ({ valid: typeof config?.prompt === 'string' });

const catalog = {
  'acme-tally.action': 'Add one',
  'acme-tally.count': 'Count {n}',
  'acme-tally.empty.heading': 'Nothing yet',
  'acme-tally.empty.body': 'No content.',
  'acme-tally.error.heading': 'Cannot load',
  'acme-tally.error.body': 'Bad content.',
};

class Tally extends WebNubsElement {
  static widgetName = 'acme-tally';
  static capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);
  static schema = schema;
  static validate = validate;
  static catalog = catalog;
  static state = {
    version: 1,
    encode: (model) => ({ count: model.count }),
    decode: (payload) => (Number.isInteger(payload.count) ? { count: payload.count } : undefined),
  };
  static focusTarget = '.action';
  static stateDeadlineMs = 50;
  static properties = { count: { state: true } };

  constructor() {
    super();
    this.count = 0;
  }

  saveState() {
    return { count: this.count };
  }

  restoreState(model) {
    this.count = model.count;
  }

  add() {
    this.beginAttempt();
    this.count += 1;
    this.save();
    this.focusAfterRender('.status');
  }

  renderActivity() {
    return html`<p class="prompt">${this.config.prompt}</p>
      <button type="button" class="action" @click=${() => this.add()}>
        ${this.text('action')}
      </button>
      <p class="status" tabindex="-1">${this.text('count', { n: this.count })}</p>`;
  }
}

/** The shape every unmoved widget has today: the kit template before the core. */
class OldStyle extends WebNubsElement {
  static capabilities = Object.freeze(['readState', 'writeState']);
  static stateDeadlineMs = 50;
  static properties = {
    config: { attribute: false },
    contentInstanceId: { attribute: false },
    widgetId: { attribute: false },
    done: { state: true },
  };

  constructor() {
    super();
    this.config = null;
    this.contentInstanceId = '';
    this.widgetId = '';
    this.done = false;
    this.calls = new AbortController();
    this.restore = createRestore(this, {
      ready: () => this.services !== undefined && this.config !== null,
      apply: (value) => {
        this.done = value.payload.done;
      },
    });
    this.addController(this.restore);
  }

  connectedCallback() {
    if (this.calls.signal.aborted) this.calls = new AbortController();
    super.connectedCallback();
  }

  disconnectedCallback() {
    this.calls.abort();
    super.disconnectedCallback();
  }

  get stateScope() {
    return { contentInstanceId: this.contentInstanceId, widgetId: this.widgetId };
  }

  markDone() {
    this.done = true;
    writeStateBounded(
      this.services,
      this.stateScope,
      { stateVersion: 1, payload: { done: true } },
      this.calls.signal,
      50,
    );
  }

  focus() {
    const target = this.renderRoot?.querySelector('.old-action');
    target?.focus();
    return this.renderRoot?.activeElement === target;
  }

  renderWidget() {
    if (this.config === null) return html`<p class="old-empty">old empty</p>`;
    return html`<button class="old-action" @click=${() => this.markDone()}>
      ${this.done ? 'done' : 'not done'}
    </button>`;
  }
}

let defined = 0;
const mounted = [];
const detachers = [];

function recordingHost(options = {}) {
  const host = { reads: [], writes: [], events: [], stored: options.stored };
  const services = {
    readState(scope) {
      host.reads.push(scope);
      return Promise.resolve(
        host.stored === undefined
          ? { ok: true, found: false }
          : { ok: true, found: true, value: host.stored },
      );
    },
    writeState(scope, value) {
      host.writes.push(value);
      host.stored = value;
      return Promise.resolve({ ok: true });
    },
    recordEvent(event) {
      host.events.push(event);
    },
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

async function settle(element) {
  for (let turn = 0; turn < 8; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await element.updateComplete;
  }
}

async function mount(Base, properties = {}) {
  defined += 1;
  const tag = `lit-adapter-case-${defined}`;
  customElements.define(tag, class extends Base {});
  const element = document.createElement(tag);
  Object.assign(element, { contentInstanceId: 'i-1', widgetId: 'w-1' }, properties);
  document.body.append(element);
  mounted.push(element);
  await settle(element);
  return element;
}

const one = (element, selector) => element.shadowRoot.querySelector(selector);

afterEach(() => {
  for (const element of mounted.splice(0)) element.remove();
  for (const detach of detachers.splice(0)) detach();
  vi.restoreAllMocks();
});

describe('a widget on the new contract', () => {
  it("a subclass's own text() and renderNotice() do not change the notices", async () => {
    recordingHost();
    class Own extends Tally {
      text() {
        return 'X';
      }

      renderNotice() {
        return html``;
      }
    }
    const element = await mount(Own);
    expect(one(element, '.notice')?.textContent).toContain('Nothing yet');
  });

  it('shows the host-absent banner when no host answers', async () => {
    document.documentElement.setAttribute(HOST_EXPECTED_ATTRIBUTE, '');
    try {
      const element = await mount(Tally);
      expect(element.shadowRoot.querySelector(`[part~="${HOST_ABSENT_PART}"]`)).not.toBeNull();
    } finally {
      document.documentElement.removeAttribute(HOST_EXPECTED_ATTRIBUTE);
    }
  });

  it('shows the empty notice before config', async () => {
    recordingHost();
    const element = await mount(Tally);
    expect(one(element, '.notice')?.textContent).toContain('Nothing yet');
    expect(one(element, '.action')).toBeNull();
  });

  it('shows the error notice for an invalid config', async () => {
    recordingHost();
    const element = await mount(Tally, { config: { other: 1 } });
    expect(one(element, '.notice')?.textContent).toContain('Cannot load');
  });

  it('shows the activity inside a root carrying lang and dir', async () => {
    recordingHost();
    const element = await mount(Tally, { config: { prompt: 'Count things' } });
    const root = one(element, '.root');
    expect(root?.getAttribute('lang')).toBe('en');
    expect(root?.getAttribute('dir')).toBe('ltr');
    expect(one(element, '.prompt')?.textContent).toBe('Count things');
  });

  it('follows a config the host replaces at runtime', async () => {
    recordingHost();
    const element = await mount(Tally, { config: { prompt: 'a' } });
    element.config = { other: 1 };
    await settle(element);
    expect(one(element, '.notice')?.textContent).toContain('Cannot load');
    element.config = { prompt: 'b' };
    await settle(element);
    expect(one(element, '.prompt')?.textContent).toBe('b');
  });

  it('keeps the learner work across a valid, invalid, valid config swap', async () => {
    recordingHost();
    const element = await mount(Tally, { config: { prompt: 'a' } });
    one(element, '.action').click();
    one(element, '.action').click();
    await settle(element);
    expect(one(element, '.status')?.textContent).toBe('Count 2');
    element.config = { other: 1 };
    await settle(element);
    element.config = { prompt: 'b' };
    await settle(element);
    expect(one(element, '.prompt')?.textContent).toBe('b');
    expect(one(element, '.status')?.textContent).toBe('Count 2');
  });

  it('follows a language the host changes at runtime', async () => {
    recordingHost();
    const element = await mount(Tally, { config: { prompt: 'a' } });
    element.contentLanguage = 'ar';
    await settle(element);
    expect(one(element, '.root')?.getAttribute('lang')).toBe('ar');
    expect(one(element, '.root')?.getAttribute('dir')).toBe('rtl');
  });

  it('puts pushed preferences on the root class', async () => {
    recordingHost();
    const element = await mount(Tally, { config: { prompt: 'a' }, reducedMotion: true });
    expect(one(element, '.root')?.classList.contains('reduced-motion')).toBe(true);
  });

  it('never reflects host inputs to attributes', async () => {
    recordingHost();
    const element = await mount(Tally, { config: { prompt: 'a' }, contentLanguage: 'fr' });
    expect(element.getAttributeNames()).toEqual([]);
  });

  it('saves after an action and restores into a fresh element', async () => {
    const host = recordingHost();
    const first = await mount(Tally, { config: { prompt: 'a' } });
    one(first, '.action').click();
    await settle(first);
    expect(host.writes).toEqual([{ stateVersion: 1, payload: { count: 1 } }]);
    expect(host.events.map((event) => event.verb)).toEqual(['attempt.started']);
    const second = await mount(Tally, { config: { prompt: 'a' } });
    expect(one(second, '.status')?.textContent).toBe('Count 1');
  });

  it('moves focus where the action asked, after the render', async () => {
    recordingHost();
    const element = await mount(Tally, { config: { prompt: 'a' } });
    one(element, '.action').click();
    await settle(element);
    expect(element.shadowRoot.activeElement).toBe(one(element, '.status'));
  });

  it('focus() lands on the declared target and says so', async () => {
    recordingHost();
    const element = await mount(Tally, { config: { prompt: 'a' } });
    expect(element.focus()).toBe(true);
    expect(element.shadowRoot.activeElement).toBe(one(element, '.action'));
  });

  it('focus() reports false when only a notice is showing', async () => {
    recordingHost();
    const element = await mount(Tally);
    expect(element.focus()).toBe(false);
  });

  it('shows the refusal notice for an incompatible host', async () => {
    recordingHost({ revision: '9.0.0' });
    const element = await mount(Tally, { config: { prompt: 'a' } });
    expect(element.shadowRoot.textContent).toContain('cannot run here');
    expect(element.shadowRoot.textContent).toContain('9.0.0');
  });

  it('opens its shadow root', async () => {
    recordingHost();
    const element = await mount(Tally, { config: { prompt: 'a' } });
    expect(element.shadowRoot?.mode).toBe('open');
  });
});

describe('memo', () => {
  it('keeps a value until its input changes, separately per key', async () => {
    recordingHost();
    const element = await mount(Tally, { config: { prompt: 'a' } });
    let made = 0;
    const make = () => ({ made: (made += 1) });
    const first = element.memo('statement', 'one', make);
    expect(element.memo('statement', 'one', make)).toBe(first);
    expect(element.memo('feedback', 'one', make)).not.toBe(first);
    const changed = element.memo('statement', 'two', make);
    expect(changed).not.toBe(first);
    expect(made).toBe(3);
  });
});

describe('a widget on the old contract', () => {
  it('renders through its own renderWidget', async () => {
    recordingHost();
    const element = await mount(OldStyle);
    expect(one(element, '.old-empty')?.textContent).toBe('old empty');
  });

  it('saves and restores with its own plumbing', async () => {
    const host = recordingHost();
    const first = await mount(OldStyle, { config: {} });
    one(first, '.old-action').click();
    await settle(first);
    expect(host.writes).toEqual([{ stateVersion: 1, payload: { done: true } }]);
    const second = await mount(OldStyle, { config: {} });
    expect(one(second, '.old-action')?.textContent.trim()).toBe('done');
  });

  it('keeps its own focus()', async () => {
    recordingHost();
    const element = await mount(OldStyle, { config: {} });
    expect(element.focus()).toBe(true);
    expect(element.shadowRoot.activeElement).toBe(one(element, '.old-action'));
  });

  it('keeps working after a move in the page', async () => {
    const host = recordingHost();
    const element = await mount(OldStyle, { config: {} });
    element.remove();
    document.body.append(element);
    await settle(element);
    one(element, '.old-action').click();
    await settle(element);
    expect(host.writes).toHaveLength(1);
  });
});

describe('a widget that states its own empty rules', () => {
  /** A Tally that renders a bare root before config and counts a missing prompt as empty. */
  class Quiet extends Tally {
    static unconfigured = 'blank';
    static empty = (config) => config.prompt === '';
  }

  it('renders the root wrapper and no notice before config', async () => {
    recordingHost();
    const element = await mount(Quiet);
    const root = one(element, '.root');
    expect(root?.getAttribute('lang')).toBe('en');
    expect(one(element, '.notice')).toBeNull();
    expect(one(element, '.action')).toBeNull();
    expect(root?.textContent.trim()).toBe('');
  });

  it('shows the empty notice for a config with nothing to do', async () => {
    recordingHost();
    const element = await mount(Quiet, { config: { prompt: '' } });
    expect(one(element, '.notice')?.textContent).toContain('Nothing yet');
  });

  it('startOver() begins a new activity: the saved record is read again', async () => {
    const host = recordingHost({ stored: { stateVersion: 1, payload: { count: 3 } } });
    const element = await mount(Tally, { config: { prompt: 'a' } });
    expect(one(element, '.status')?.textContent).toBe('Count 3');
    one(element, '.action').click();
    await settle(element);
    element.count = 0;
    element.startOver();
    await settle(element);
    expect(host.reads).toHaveLength(2);
    expect(one(element, '.status')?.textContent).toBe('Count 4');
  });
});

describe('the notices', () => {
  it('carry the heading and body classes and parts the widgets have always rendered', async () => {
    recordingHost();
    const element = await mount(Tally);
    const notice = one(element, '.notice');
    expect(notice?.getAttribute('part')).toBe('notice');
    const [heading, body, ...rest] = notice.children;
    expect(rest).toEqual([]);
    expect(heading.localName).toBe('p');
    expect(heading.getAttribute('class')).toBe('notice-heading');
    expect(heading.getAttribute('part')).toBe('notice-heading');
    expect(heading.textContent.trim()).toBe('Nothing yet');
    expect(body.localName).toBe('p');
    expect(body.getAttribute('class')).toBe('notice-body');
    expect(body.getAttribute('part')).toBe('notice-body');
    expect(body.textContent.trim()).toBe('No content.');
  });
});
