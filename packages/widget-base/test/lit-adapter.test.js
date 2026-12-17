// WebNubsElement as a widget author meets it, in a real browser: a subclass declares its schema,
// catalog, state and focus target, writes `renderActivity()`, and gets notices, saving,
// restoring, language, preferences and focus from the base. The contract before the core (a
// subclass's own `renderWidget()`, host properties, `calls` and `restore`) is retired.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { html } from 'lit';
import { HOST_EVENT_TYPE, HOST_EXPECTED_ATTRIBUTE, PROTOCOL_REVISION } from '../src/codes.js';
import { HOST_ABSENT_PART } from '../src/host-absent-notice.js';
import { WebNubsElement } from '../src/lit.js';
import { preferenceStyleSheet } from '../src/preferences.js';

// The widget's own rule. Settings validity against a form schema is the host's (FORM-055), so
// a rule a widget enforces itself is an extra check.
const needsPrompt = (config) =>
  typeof config?.prompt === 'string' ? [] : [{ pointer: '', key: 'check.invalid' }];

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
  static extraChecks = needsPrompt;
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
  it('answers checkConfig as a static, creating no DOM', () => {
    const before = document.querySelectorAll('*').length;
    expect(Tally.checkConfig({ prompt: 'Count' })).toEqual([]);
    expect(Tally.checkConfig({ nope: 1 }, { locale: 'en' })).toEqual([
      { pointer: '', message: expect.stringMatching(/\S/) },
    ]);
    expect(document.querySelectorAll('*').length).toBe(before);
  });

  it('with no widgetName, checkConfig words its problems from the catalog render reads', () => {
    // No widgetName and no catalogPrefix: render names the widget by its tag, so the check must
    // too, or the author reads the base's fallback where the learner reads the widget's words.
    class Unnamed extends WebNubsElement {
      static extraChecks = needsPrompt;
      static empty = (config) => config.prompt === '';
      static catalog = { 'lit-adapter-unnamed.check.empty': 'Write a prompt first.' };
    }
    customElements.define('lit-adapter-unnamed', Unnamed);
    expect(Unnamed.checkConfig({ prompt: '' })).toEqual([
      { pointer: '', message: 'Write a prompt first.' },
    ]);
  });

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

  it('shows the error notice, logging once, when renderActivity throws on settings it trusted', async () => {
    // Content that skipped the host's settings check (FORM-055): the widget reads a shape its
    // schema promised and gets something else. The learner sees the notice, not a blank.
    class Brittle extends Tally {
      renderActivity() {
        return html`<p class="cards">${this.config.cards.length}</p>`;
      }
    }
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    recordingHost();
    const element = await mount(Brittle, { config: { prompt: 'p', cards: null } });
    expect(one(element, '.notice')?.textContent).toContain('Cannot load');
    expect(one(element, '.cards')).toBeNull();
    element.contrast = 'more';
    await settle(element);
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0][0])).toContain('[acme-tally]');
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

  it('adopts the preference rules for a widget that declares no preference sheet', async () => {
    recordingHost();
    const element = await mount(Tally, { config: { prompt: 'a' } });
    const sheets = element.shadowRoot.adoptedStyleSheets;
    expect(sheets).toContain(preferenceStyleSheet());
    const css = [...sheets]
      .map((sheet) => [...sheet.cssRules].map((r) => r.cssText).join(''))
      .join('');
    expect(css).toContain('reduced-motion');
    expect(css).toContain('contrast-more');
  });

  it('adopts the preference sheet once for a widget that also lists it itself', async () => {
    recordingHost();
    class Explicit extends Tally {
      static styles = [preferenceStyleSheet()];
    }
    const element = await mount(Explicit, { config: { prompt: 'a' } });
    expect(
      element.shadowRoot.adoptedStyleSheets.filter((s) => s === preferenceStyleSheet()),
    ).toHaveLength(1);
  });

  it('says once per class, in the console, that renderWidget() is the retired contract', async () => {
    recordingHost();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    class Old extends Tally {
      static widgetName = 'acme-old';
      renderWidget() {
        return html`<p>never drawn</p>`;
      }
    }
    await mount(Old, { config: { prompt: 'a' } });
    await mount(Old, { config: { prompt: 'a' } });
    const told = error.mock.calls
      .map((call) => String(call[0]))
      .filter((m) => m.includes('renderWidget'));
    expect(told).toHaveLength(1);
    expect(told[0]).toContain('acme-old');
    expect(told[0]).toContain('renderActivity()');
    // A conforming widget says nothing of the kind.
    error.mockClear();
    await mount(Tally, { config: { prompt: 'a' } });
    expect(error.mock.calls.filter((c) => String(c[0]).includes('renderWidget'))).toEqual([]);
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

describe('the old contract is retired', () => {
  it('a subclass that overrides renderWidget() is not called', async () => {
    recordingHost();
    class Old extends Tally {
      renderWidget() {
        return html`<p class="old">old</p>`;
      }
    }
    const element = await mount(Old, { config: { prompt: 'a' } });
    expect(one(element, '.old')).toBeNull();
    expect(one(element, '.prompt')?.textContent).toBe('a');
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
