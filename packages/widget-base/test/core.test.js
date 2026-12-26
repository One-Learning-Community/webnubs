// The widget core, with no framework and no DOM: the element is an EventTarget carrying the
// host-set inputs, and the adapter is a recorder. Everything the core does for a widget is
// observable from here, which is the claim this file exists to check.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HOST_EVENT_TYPE, PROTOCOL_REVISION } from '../src/codes.js';
import { HOST_INPUTS, createWidgetCore } from '../src/core.js';
import { createConfigCheck } from '../src/check.js';

const STORED = { stateVersion: 1, payload: { count: 3 } };

const turns = async (n = 6) => {
  for (let i = 0; i < n; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

class FakeElement extends EventTarget {
  static stateDeadlineMs = 40;
  constructor(inputs = {}) {
    super();
    Object.assign(this, HOST_INPUTS, { contentInstanceId: 'i-1', widgetId: 'w-1' }, inputs);
    this.isConnected = true;
  }
}

/** A host on the element's own event path, recording every call. */
function attachHost(element, options = {}) {
  const host = { reads: [], writes: [], events: [], announcements: [], signals: [] };
  const services = {
    readState(scope) {
      host.reads.push(scope);
      if (typeof options.read === 'function') return options.read();
      return Promise.resolve(
        options.stored === undefined
          ? { ok: true, found: false }
          : { ok: true, found: true, value: options.stored },
      );
    },
    writeState(scope, value, init) {
      host.writes.push({ scope, value });
      host.signals.push(init?.signal);
      if (typeof options.write === 'function') return options.write(value);
      if (options.write === 'never') return new Promise(() => {});
      if (options.write === 'fail') return Promise.resolve({ ok: false, code: 'quota' });
      return Promise.resolve({ ok: true });
    },
    recordEvent(event) {
      host.events.push(event);
      if (options.throws) throw new Error('defective host');
    },
    announce(text) {
      host.announcements.push(text);
      if (options.throws) throw new Error('defective host');
    },
  };
  element.addEventListener(HOST_EVENT_TYPE, (event) => {
    event.detail.version = options.revision ?? PROTOCOL_REVISION;
    event.detail.connect = async () => {
      await options.hold;
      return services;
    };
    event.stopPropagation();
  });
  return host;
}

function fakeRoot(selectors = {}) {
  const root = { activeElement: null };
  root.querySelector = (selector) => selectors[selector] ?? null;
  for (const target of Object.values(selectors)) {
    target.focus = () => {
      root.activeElement = target;
    };
  }
  return root;
}

function recorder(root = fakeRoot()) {
  const adapter = {
    renders: 0,
    restored: [],
    model: { count: 0 },
    requestRender() {
      adapter.renders += 1;
    },
    root: () => root,
    save: () => adapter.model,
    restore(model) {
      adapter.restored.push(model);
    },
  };
  return adapter;
}

const counterState = {
  version: 1,
  encode: (model) => ({ count: model.count }),
  decode: (payload) => (Number.isInteger(payload.count) ? { count: payload.count } : undefined),
};

const schema = { type: 'object', required: ['prompt'] };
const validate = (config, against) => ({
  valid: against === schema && typeof config?.prompt === 'string',
});

const catalog = {
  'acme-counter.greeting': 'Hello {who}',
  'acme-counter.empty.heading': 'Nothing yet',
  'acme-counter.diagnostic.discarded': 'Discarded ({reason}).',
  'acme-counter.diagnostic.notSaved': 'Not saved ({code}).',
};

const definition = (extra = {}) => ({
  name: 'acme-counter',
  capabilities: ['readState', 'writeState', 'recordEvent', 'announce'],
  schema,
  validate,
  catalog,
  state: counterState,
  ...extra,
});

async function started(inputs, def = definition(), hostOptions, root) {
  const element = new FakeElement({ config: { prompt: 'p' }, ...inputs });
  const host = attachHost(element, hostOptions);
  const adapter = recorder(root);
  const core = createWidgetCore(element, def, adapter);
  core.connected();
  await turns();
  core.rendered();
  await turns();
  return { element, host, adapter, core };
}

/** A state read that answers when the test says. */
/** A widget started against a slow read, once that read has been sent. */
async function startedReading(def, slow) {
  const run = await started({}, def, { read: slow.read });
  await vi.waitFor(() => expect(run.host.reads).toHaveLength(1));
  return run;
}

function slowRead() {
  let answer = () => {};
  const answered = new Promise((resolve) => {
    answer = resolve;
  });
  return { read: () => answered, answer };
}

afterEach(() => vi.restoreAllMocks());

describe('HOST_INPUTS', () => {
  it('names the six host-set inputs with their defaults', () => {
    expect(HOST_INPUTS).toEqual({
      config: null,
      contentLanguage: 'en',
      reducedMotion: false,
      contrast: 'normal',
      contentInstanceId: '',
      widgetId: '',
    });
    expect(Object.isFrozen(HOST_INPUTS)).toBe(true);
  });
});

describe('what to show', () => {
  it('shows the empty notice before config arrives', async () => {
    const { core } = await started({ config: null });
    expect(core.view()).toBe('empty');
  });

  it('shows the activity for a config only its schema would refuse (FORM-055)', async () => {
    // Validity against the form schema is the host's, decided when it accepted the content.
    const { core } = await started({ config: { nope: 1 } });
    expect(core.view()).toBe('ready');
  });

  it('accepts a definition that declares a schema and no validator', () => {
    const element = new FakeElement({ config: { prompt: 'p' } });
    expect(() =>
      createWidgetCore(element, definition({ validate: undefined }), recorder()),
    ).not.toThrow();
  });

  it('agrees with checkConfig when an extra check throws: both refuse', async () => {
    const throwing = () => {
      throw new Error('cards is not an array');
    };
    const { core } = await started(
      { config: { prompt: 'p' } },
      definition({ extraChecks: throwing }),
    );
    expect(core.view()).toBe('invalid');
    const problems = createConfigCheck(definition({ extraChecks: throwing }))({ prompt: 'p' });
    expect(problems).toHaveLength(1);
    expect(problems[0].pointer).toBe('');
  });

  it('shows the activity for a valid config', async () => {
    const { core } = await started();
    expect(core.view()).toBe('ready');
  });

  it('treats any config as valid when the widget declares no schema', async () => {
    const { core } = await started(
      { config: {} },
      definition({ schema: undefined, validate: undefined }),
    );
    expect(core.view()).toBe('ready');
  });

  it('shows the error notice for a config an extra check refuses', async () => {
    const { core } = await started(
      { config: { prompt: 'Count' } },
      definition({ extraChecks: () => [{ pointer: '/prompt', key: 'check.prompt' }] }),
    );
    expect(core.view()).toBe('invalid');
    expect(core.isValidConfig()).toBe(false);
  });

  it('follows a config the host replaces at runtime', async () => {
    const { element, core } = await started(
      {},
      definition({
        extraChecks: (config) =>
          typeof config.prompt === 'string' ? [] : [{ pointer: '/prompt', key: 'check.prompt' }],
      }),
    );
    element.config = { nope: 1 };
    expect(core.view()).toBe('invalid');
    element.config = { prompt: 'again' };
    expect(core.view()).toBe('ready');
  });

  it('refuses an incompatible host, naming both revisions', async () => {
    const { core } = await started({}, definition(), { revision: '9.0.0' });
    expect(core.mode).toBe('incompatible');
    expect(core.view()).toBe('refused');
    expect(core.refusalText()).toContain('9.0.0');
    expect(core.refusalText()).toContain(PROTOCOL_REVISION);
  });

  it("checks the host against the definition's revision when it states one", async () => {
    const { core } = await started({}, definition({ revision: '9.0.0' }));
    expect(core.mode).toBe('incompatible');
    expect(core.refusalText()).toContain('needs version 9.0.0');
  });

  it("exposes the connection's lifetime signal", async () => {
    const { core } = await started();
    expect(core.hostSignal).toBeInstanceOf(AbortSignal);
    core.disconnected();
    expect(core.hostSignal.aborted).toBe(true);
  });

  it('asks the adapter to render once the host has answered', async () => {
    const { adapter, core } = await started();
    expect(core.mode).toBe('host');
    expect(adapter.renders).toBeGreaterThan(0);
  });
});

describe('a connection that lands after the element was removed', () => {
  function held() {
    let release;
    const hold = new Promise((resolve) => {
      release = resolve;
    });
    return { hold, release };
  }

  it('is closed, not installed: no live call, no render', async () => {
    const { hold, release } = held();
    const element = new FakeElement({ config: { prompt: 'p' } });
    const host = attachHost(element, { stored: STORED, hold });
    const adapter = recorder();
    const core = createWidgetCore(element, definition(), adapter);
    const abort = vi.spyOn(AbortController.prototype, 'abort');
    core.connected();
    element.isConnected = false;
    core.disconnected();
    expect(abort).toHaveBeenCalledTimes(1);
    release();
    await turns();
    expect(abort).toHaveBeenCalledTimes(2);
    expect(core.services).toBeUndefined();
    expect(core.hostSignal).toBeUndefined();
    expect(host.reads).toEqual([]);
    expect(adapter.renders).toBe(0);
    expect(adapter.restored).toEqual([]);
  });

  it('a move, removed and re-added in one task, still connects and restores', async () => {
    const { hold, release } = held();
    const element = new FakeElement({ config: { prompt: 'p' } });
    const host = attachHost(element, { stored: STORED, hold });
    const adapter = recorder();
    const core = createWidgetCore(element, definition(), adapter);
    core.connected();
    element.isConnected = false;
    core.disconnected();
    element.isConnected = true;
    core.connected();
    release();
    await turns();
    core.rendered();
    await turns();
    expect(core.services).toBeDefined();
    expect(host.reads).toHaveLength(1);
    expect(adapter.restored).toEqual([{ count: 3 }]);
  });
});

describe('saved state', () => {
  it('restores a stored record into the widget', async () => {
    const { adapter, host } = await started({}, definition(), { stored: STORED });
    expect(host.reads).toEqual([{ contentInstanceId: 'i-1', widgetId: 'w-1' }]);
    expect(adapter.restored).toEqual([{ count: 3 }]);
  });

  it('a restore that lands after the learner acted changes nothing', async () => {
    const element = new FakeElement({ config: { prompt: 'p' } });
    attachHost(element, { stored: STORED });
    const adapter = recorder();
    const core = createWidgetCore(element, definition(), adapter);
    core.connected();
    core.noteAction();
    await turns();
    core.rendered();
    await turns();
    expect(adapter.restored).toEqual([]);
  });

  it('reports a discarded record with an event and the catalog diagnostic', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const element = new FakeElement({ config: { prompt: 'p' } });
    const reasons = [];
    element.addEventListener('webnubs-state-discarded', (event) =>
      reasons.push(event.detail.reason),
    );
    attachHost(element, { stored: { stateVersion: 7, payload: {} } });
    const adapter = recorder();
    const core = createWidgetCore(element, definition(), adapter);
    core.connected();
    await turns();
    core.rendered();
    await turns();
    expect(reasons).toEqual(['unknown-version']);
    expect(warn).toHaveBeenCalledWith('[acme-counter] Discarded (unknown-version).');
    expect(adapter.restored).toEqual([]);
  });

  it('falls back to a fixed English diagnostic when the catalog has no key', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await started({}, definition({ catalog: {} }), { stored: { bogus: true } });
    expect(warn).toHaveBeenCalledWith(
      '[acme-counter] Stored learner state was discarded (uninterpretable). The activity has started from a clean state.',
    );
  });

  it('writes the encoded record under the state scope', async () => {
    const { adapter, core, host } = await started();
    adapter.model = { count: 5 };
    await expect(core.save()).resolves.toEqual({ ok: true });
    expect(host.writes).toEqual([
      {
        scope: { contentInstanceId: 'i-1', widgetId: 'w-1' },
        value: { stateVersion: 1, payload: { count: 5 } },
      },
    ]);
  });

  it('warns with the catalog text when a write fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { core } = await started({}, definition(), { write: 'fail' });
    await core.save();
    expect(warn).toHaveBeenCalledWith('[acme-counter] Not saved (quota).');
  });

  it('merges the values a caller gives save() into the not-saved line, and the code wins', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const withValues = definition({
      catalog: {
        ...catalog,
        'acme-counter.diagnostic.notSaved': 'Round {round}: not saved ({code}).',
      },
    });
    const { core } = await started({}, withValues, { write: 'fail' });
    await core.save({ round: 3, code: 'forged' });
    expect(warn).toHaveBeenCalledWith('[acme-counter] Round 3: not saved (quota).');
    // With no values the line is as before.
    warn.mockClear();
    const plain = await started({}, definition(), { write: 'fail' });
    await plain.core.save();
    expect(warn).toHaveBeenCalledWith('[acme-counter] Not saved (quota).');
  });

  it('answers encode, and warns like any failed save, when the encoder throws', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const throwing = definition({
      state: {
        ...counterState,
        encode: () => {
          throw new Error('bad model');
        },
      },
    });
    const { core, host } = await started({}, throwing);
    await expect(core.save()).resolves.toEqual({ ok: false, code: 'encode' });
    expect(warn).toHaveBeenCalledWith('[acme-counter] Not saved (encode).');
    expect(host.writes).toEqual([]);
  });

  it("bounds a write by the element class's deadline", async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { core } = await started({}, definition(), { write: 'never' });
    const answer = await core.save();
    expect(answer.ok).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('reset() starts over: the next render reads again and the learner has not acted', async () => {
    const { adapter, core, host } = await started({}, definition(), { stored: STORED });
    core.noteAction();
    core.reset();
    core.rendered();
    await turns();
    expect(host.reads).toHaveLength(2);
    expect(adapter.restored).toEqual([{ count: 3 }, { count: 3 }]);
  });

  it('a definition with no state reads and writes nothing', async () => {
    const { core, host } = await started({}, definition({ state: undefined }));
    const answer = await core.save();
    expect(answer.ok).toBe(false);
    expect(host.reads).toEqual([]);
    expect(host.writes).toEqual([]);
  });

  it('a reconnect renews the lifetime before the restore reads', async () => {
    const { core, host } = await started();
    core.disconnected();
    core.connected();
    await turns();
    await core.save();
    const signal = host.signals.at(-1);
    expect(signal?.aborted).toBe(false);
  });

  it('sends a second save only after the first has answered, so the later state lands last', async () => {
    // Two writes sent together can reach a host in either order. A widget that saves twice in
    // one moment (a recording pauses and then ends) would lose the later state to the earlier.
    const answers = [];
    const write = () => new Promise((resolve) => answers.push(resolve));
    const { adapter, core, host } = await started({}, definition(), { write });

    adapter.model = { count: 1 };
    const first = core.save();
    adapter.model = { count: 2 };
    const second = core.save();
    await turns();
    expect(host.writes.map((entry) => entry.value.payload)).toEqual([{ count: 1 }]);

    answers[0]({ ok: true });
    await turns();
    expect(host.writes.map((entry) => entry.value.payload)).toEqual([{ count: 1 }, { count: 2 }]);

    answers[1]({ ok: true });
    await expect(first).resolves.toEqual({ ok: true });
    await expect(second).resolves.toEqual({ ok: true });
  });

  it('folds saves that queue behind a write into one, carrying the newest state', async () => {
    const answers = [];
    const write = () => new Promise((resolve) => answers.push(resolve));
    const { adapter, core, host } = await started({}, definition(), { write });

    adapter.model = { count: 1 };
    core.save();
    adapter.model = { count: 2 };
    const second = core.save();
    adapter.model = { count: 3 };
    const third = core.save();
    answers[0]({ ok: true });
    await turns();

    expect(host.writes.map((entry) => entry.value.payload)).toEqual([{ count: 1 }, { count: 3 }]);
    answers[1]({ ok: true });
    await expect(second).resolves.toEqual({ ok: true });
    await expect(third).resolves.toEqual({ ok: true });
  });

  it('reports a failed queued save with the values of the newest save folded into it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const answers = [];
    const write = () => new Promise((resolve) => answers.push(resolve));
    const { core } = await started(
      {},
      definition({
        catalog: {
          ...catalog,
          'acme-counter.diagnostic.notSaved': 'Round {round}: not saved ({code}).',
        },
      }),
      { write },
    );

    core.save({ round: 1 });
    core.save({ round: 2 });
    const newest = core.save({ round: 3 });
    answers[0]({ ok: false, code: 'quota' });
    await turns();
    answers[1]({ ok: false, code: 'budget' });
    await newest;

    expect(warn.mock.calls.map(([line]) => line)).toEqual([
      '[acme-counter] Round 1: not saved (quota).',
      '[acme-counter] Round 3: not saved (budget).',
    ]);
  });

  it('still sends a queued save when the write before it failed', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const answers = [];
    const write = () => new Promise((resolve) => answers.push(resolve));
    const { adapter, core, host } = await started({}, definition(), { write });

    core.save();
    adapter.model = { count: 9 };
    const second = core.save();
    answers[0]({ ok: false, code: 'quota' });
    await turns();
    answers[1]({ ok: true });

    await expect(second).resolves.toEqual({ ok: true });
    expect(host.writes.at(-1).value.payload).toEqual({ count: 9 });
  });

  it('sends a save at once when nothing is in flight, as before', async () => {
    const { adapter, core, host } = await started();
    adapter.model = { count: 4 };
    core.save();
    expect(host.writes.map((entry) => entry.value.payload)).toEqual([{ count: 4 }]);
    await turns();
    adapter.model = { count: 5 };
    core.save();
    expect(host.writes.map((entry) => entry.value.payload)).toEqual([{ count: 4 }, { count: 5 }]);
  });

  it('a save waiting its turn is sent when the widget leaves the page, and not twice', async () => {
    // A recording pauses (a write goes out) and the learner leaves before the host answers. The
    // save made on the way out was waiting for that answer, and a disconnection ends every call:
    // it was never sent, and the newest state was lost.
    const answers = [];
    const write = () => new Promise((resolve) => answers.push(resolve));
    const { adapter, core, host } = await started({}, definition(), { write });
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    adapter.model = { count: 1 };
    core.save();
    adapter.model = { count: 2 };
    const leaving = core.save();
    core.disconnected();
    expect(host.writes.map((entry) => entry.value.payload)).toEqual([{ count: 1 }, { count: 2 }]);

    for (const answer of answers) answer({ ok: true });
    await leaving;
    await turns();
    expect(host.writes).toHaveLength(2);
  });

  const adding = () => definition({ state: { ...counterState, restoreAfterAction: true } });
  const adds = (adapter) => {
    adapter.restore = (model) => {
      adapter.model = { count: adapter.model.count + model.count };
    };
  };

  it('a widget whose work replaces the record writes at once, read answered or not', async () => {
    const slow = slowRead();
    const { adapter, core, host } = await startedReading(definition(), slow);
    adapter.model = { count: 1 };
    core.save();
    expect(host.writes.map((entry) => entry.value.payload)).toEqual([{ count: 1 }]);

    slow.answer({ ok: true, found: true, value: STORED });
    await turns();
    // The learner had acted: what was stored is not put over their work.
    expect(adapter.restored).toEqual([]);
  });

  it('a widget that adds a late record holds its save until the read answers, then sends the sum once', async () => {
    // A returning learner acts before the host has said what they had. Written at once, that
    // save would replace the record the read is about to bring back.
    const slow = slowRead();
    const { adapter, core, host } = await startedReading(adding(), slow);
    adds(adapter);

    adapter.model = { count: 1 };
    core.save();
    adapter.model = { count: 2 };
    const held = core.save();
    await turns();
    expect(host.writes).toEqual([]);

    slow.answer({ ok: true, found: true, value: STORED });
    expect(await held).toEqual({ ok: true });
    expect(host.writes.map((entry) => entry.value.payload)).toEqual([{ count: 5 }]);
  });

  it('sends a held save when the first read finds nothing, or fails', async () => {
    for (const answer of [
      { ok: true, found: false },
      { ok: false, code: 'unknown' },
    ]) {
      const slow = slowRead();
      const { adapter, core, host } = await startedReading(adding(), slow);
      adapter.model = { count: 7 };
      const held = core.save();
      slow.answer(answer);
      await held;
      expect(host.writes.map((entry) => entry.value.payload)).toEqual([{ count: 7 }]);
    }
  });

  it('sends a held save, and later ones, when applying the record throws', async () => {
    const slow = slowRead();
    const { adapter, core, host } = await startedReading(adding(), slow);
    adapter.restore = () => {
      throw new Error('a widget defect');
    };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    adapter.model = { count: 7 };
    const held = core.save();
    slow.answer({ ok: true, found: true, value: STORED });
    await held;
    adapter.model = { count: 8 };
    await core.save();
    expect(host.writes.map((entry) => entry.value.payload)).toEqual([{ count: 7 }, { count: 8 }]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('a held save is not written when the widget leaves the page before the read answers', async () => {
    // It would be only what was done since the page opened, put over all it had before.
    const slow = slowRead();
    const { adapter, core, host } = await startedReading(adding(), slow);
    adapter.model = { count: 4 };
    const held = core.save();
    core.disconnected();
    expect(await held).toEqual({ ok: false, code: 'aborted' });
    expect(host.writes).toEqual([]);
  });

  it('a held save is not written when the activity starts over', async () => {
    const slow = slowRead();
    const { adapter, core, host } = await startedReading(adding(), slow);
    adapter.model = { count: 4 };
    const held = core.save();
    core.reset();
    expect(await held).toEqual({ ok: false, code: 'aborted' });
    expect(host.writes).toEqual([]);
  });

  it('a disconnection aborts a write in flight', async () => {
    const { core, host } = await started({}, definition(), { write: 'never' });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const pending = core.save();
    core.disconnected();
    expect(host.signals.at(-1)?.aborted).toBe(true);
    await pending;
  });
});

describe('text, language and preferences', () => {
  it('resolves catalog text under the widget name, with values', async () => {
    const { core } = await started();
    expect(core.text('greeting', { who: 'Ana' })).toBe('Hello Ana');
  });

  it('text passes count through to the plural form', async () => {
    const { core } = await started(
      {},
      definition({
        catalog: {
          'acme-counter.items.one': '{n} item',
          'acme-counter.items.other': '{n} items',
        },
      }),
    );
    expect(core.text('items', { n: 1 }, 1)).toBe('1 item');
    expect(core.text('items', { n: 3 }, 3)).toBe('3 items');
  });

  it('follows the pushed language and direction', async () => {
    const { element, core } = await started();
    expect(core.language).toBe('en');
    expect(core.dir).toBe('ltr');
    element.contentLanguage = 'ar';
    expect(core.language).toBe('ar');
    expect(core.dir).toBe('rtl');
  });

  it('puts the pushed preferences on the root class', async () => {
    const { element, core } = await started();
    expect(core.rootClass).toBe('root');
    element.reducedMotion = true;
    element.contrast = 'more';
    expect(core.rootClass.split(' ').sort()).toEqual(['contrast-more', 'reduced-motion', 'root']);
  });
});

describe('telemetry and announcements', () => {
  it('records attempt.started once per attempt', async () => {
    const { core, host } = await started();
    expect(core.beginAttempt()).toBe(true);
    expect(core.beginAttempt()).toBe(false);
    core.endAttempt();
    expect(core.beginAttempt()).toBe(true);
    expect(host.events.map((event) => event.verb)).toEqual(['attempt.started', 'attempt.started']);
  });

  it('resumeAttempt marks a restored attempt under way without recording it', async () => {
    const { core, host } = await started();
    core.resumeAttempt();
    expect(core.beginAttempt()).toBe(false);
    expect(host.events).toEqual([]);
  });

  it('passes events and announcements to the host', async () => {
    const { core, host } = await started();
    core.record('item.responded', { itemId: 'x' });
    core.announce('Done.');
    expect(host.events).toEqual([{ verb: 'item.responded', payload: { itemId: 'x' } }]);
    expect(host.announcements).toEqual(['Done.']);
  });

  it('sends an extensions envelope when the widget gives one, and none otherwise', async () => {
    const { core, host } = await started();
    core.record('progress.changed', { progress: 1 }, { 'acme.x': { n: 1 } });
    core.record('result.unscored', {}, undefined);
    core.record('result.unscored', {}, {});
    expect(host.events).toEqual([
      { verb: 'progress.changed', payload: { progress: 1 }, extensions: { 'acme.x': { n: 1 } } },
      { verb: 'result.unscored', payload: {} },
      { verb: 'result.unscored', payload: {} },
    ]);
  });

  it('a throwing host costs a warning, never an exception', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { core } = await started({}, definition(), { throws: true });
    expect(() => core.record('item.responded', {})).not.toThrow();
    expect(() => core.announce('x')).not.toThrow();
    expect(warn).toHaveBeenCalled();
  });
});

describe('focus', () => {
  it('focus() reports false when the target is missing', async () => {
    const { core } = await started(
      {},
      definition({ focusTarget: '.action' }),
      undefined,
      fakeRoot(),
    );
    expect(core.focus()).toBe(false);
  });

  it('focus() moves focus to the declared target and reports it landed', async () => {
    const action = {};
    const root = fakeRoot({ '.action': action });
    const { core } = await started({}, definition({ focusTarget: '.action' }), undefined, root);
    expect(core.focus()).toBe(true);
    expect(root.activeElement).toBe(action);
  });

  it('focus() reports false when the element is not connected', async () => {
    const root = fakeRoot({ '.action': {} });
    const { core, element } = await started(
      {},
      definition({ focusTarget: '.action' }),
      undefined,
      root,
    );
    element.isConnected = false;
    expect(core.focus()).toBe(false);
  });

  it('focusAfterRender applies on the next render', async () => {
    const feedback = {};
    const root = fakeRoot({ '.feedback': feedback });
    const { core } = await started({}, definition(), undefined, root);
    core.focusAfterRender('.feedback');
    expect(root.activeElement).toBe(null);
    core.rendered();
    expect(root.activeElement).toBe(feedback);
  });
});

// A widget that owns its stored record, here `{v: 1, p: '<pointId>'}`, decoded
// against the points the current config has.
const pointsOf = (config) => (Array.isArray(config?.points) ? config.points : []);
const ownedState = {
  write: (model, config) => ({ v: 1, p: model, of: pointsOf(config).length }),
  read(value, config) {
    if (value?.v !== 1) return { discarded: true, reason: 'unrecognised-version' };
    if (!pointsOf(config).includes(value.p)) return { discarded: true, reason: 'unknown-point' };
    return { discarded: false, model: value.p };
  },
};
const scale = { prompt: 'p', points: ['low', 'high'] };

describe('a widget that owns its stored record', () => {
  it('stores exactly what write returns, handed the model and the current config', async () => {
    const { adapter, core, host } = await started(
      { config: scale },
      definition({ state: ownedState }),
    );
    adapter.model = 'high';
    await core.save();
    expect(host.writes.map((write) => write.value)).toEqual([{ v: 1, p: 'high', of: 2 }]);
  });

  it('hands read the stored value and the current config, and restores its model', async () => {
    const read = vi.fn(ownedState.read);
    const { adapter } = await started(
      { config: scale },
      definition({ state: { ...ownedState, read } }),
      { stored: { v: 1, p: 'low' } },
    );
    expect(read).toHaveBeenCalledWith({ v: 1, p: 'low' }, scale);
    expect(adapter.restored).toEqual(['low']);
  });

  it("reports a discard with the widget's own reason through the discard path", async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const element = new FakeElement({ config: scale });
    const reasons = [];
    element.addEventListener('webnubs-state-discarded', (event) =>
      reasons.push(event.detail.reason),
    );
    attachHost(element, { stored: { v: 1, p: 'gone' } });
    const adapter = recorder();
    const core = createWidgetCore(element, definition({ state: ownedState }), adapter);
    core.connected();
    await turns();
    core.rendered();
    await turns();
    expect(reasons).toEqual(['unknown-point']);
    expect(warn).toHaveBeenCalledWith('[acme-counter] Discarded (unknown-point).');
    expect(adapter.restored).toEqual([]);
  });

  it('a read that throws is a discard as uninterpretable, never an exception', async () => {
    const reasons = [];
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const element = new FakeElement({ config: scale });
    element.addEventListener('webnubs-state-discarded', (event) =>
      reasons.push(event.detail.reason),
    );
    attachHost(element, { stored: { v: 1, p: 'low' } });
    const read = () => {
      throw new Error('defective decoder');
    };
    const core = createWidgetCore(
      element,
      definition({ state: { ...ownedState, read } }),
      recorder(),
    );
    core.connected();
    await turns();
    core.rendered();
    await turns();
    expect(reasons).toEqual(['uninterpretable']);
  });

  it('refuses a state declaration of neither shape', () => {
    const element = new FakeElement();
    expect(() =>
      createWidgetCore(element, definition({ state: { read: () => ({}) } }), recorder()),
    ).toThrow(TypeError);
  });
});

describe('what to show with no config, and with nothing to do', () => {
  it('shows the empty notice with no config by default', async () => {
    const { core } = await started({ config: null });
    expect(core.view()).toBe('empty');
  });

  it("shows the view the widget names for no config: 'blank', 'invalid' or 'ready'", async () => {
    for (const unconfigured of ['blank', 'invalid', 'ready']) {
      const { core } = await started({ config: null }, definition({ unconfigured }));
      expect(core.view()).toBe(unconfigured);
    }
  });

  it('refuses a no-config view it does not know', () => {
    expect(() =>
      createWidgetCore(new FakeElement(), definition({ unconfigured: 'hidden' }), recorder()),
    ).toThrow(TypeError);
  });

  it('shows the empty notice for a config with nothing to do, checked before its other rules', async () => {
    const empty = vi.fn((config) => pointsOf(config).length < 2);
    const extraChecks = (config) =>
      typeof config.prompt === 'string' ? [] : [{ pointer: '/prompt', key: 'check.prompt' }];
    const { element, core } = await started({ config: scale }, definition({ empty, extraChecks }));
    expect(core.view()).toBe('ready');
    element.config = { prompt: 'p', points: ['only'] };
    expect(core.view()).toBe('empty');
    // Its other rule refuses this one too (no prompt); having nothing to do is the sharper sentence.
    element.config = { points: [] };
    expect(core.view()).toBe('empty');
    element.config = { points: ['a', 'b'] };
    expect(core.view()).toBe('invalid');
  });

  it('never asks the empty rule about a missing config', async () => {
    const empty = vi.fn(() => true);
    const { core } = await started({ config: null }, definition({ empty, unconfigured: 'blank' }));
    expect(core.view()).toBe('blank');
    expect(empty).not.toHaveBeenCalled();
  });

  it('reads no state while the config has nothing to do, and reads once it has', async () => {
    const empty = (config) => pointsOf(config).length < 2;
    const { element, core, host, adapter } = await started(
      { config: { prompt: 'p', points: ['only'] } },
      definition({ empty, state: ownedState }),
      { stored: { v: 1, p: 'low' } },
    );
    expect(host.reads).toEqual([]);
    element.config = scale;
    core.rendered();
    await turns();
    expect(host.reads).toHaveLength(1);
    expect(adapter.restored).toEqual(['low']);
  });

  it('reads no state with no config, even when the widget shows its activity then', async () => {
    const { host } = await started({ config: null }, definition({ unconfigured: 'ready' }), {
      stored: STORED,
    });
    expect(host.reads).toEqual([]);
  });
});
