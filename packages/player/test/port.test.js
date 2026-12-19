// The player's port adapter, run in a real browser: pnpm exec vitest run --project=player
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createPortTransport } from '@webnubs/widget-base';
import { createPortAdapter } from '../src/port-adapter.js';
import { servePort } from '../src/embed/port-host.js';
import { createGroutHostAdapter } from '../src/adapter.js';

const SCOPE = Object.freeze({ contentInstanceId: 'c', widgetId: 'w' });
const tick = () => new Promise((r) => setTimeout(r, 0));

function pair({ host, timeoutMs, onAnnounce = () => {}, onHeight = () => {} }) {
  const channel = new MessageChannel();
  const served = servePort({ transport: createPortTransport(channel.port1), adapter: host, onAnnounce, onHeight, logger: { warn() {} } });
  const link = createPortAdapter({
    transport: createPortTransport(channel.port2),
    contentInstanceId: 'c',
    capacityBytes: 4096,
    capacityProvenance: 't',
    hostBookkeepingBytes: () => 2,
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
  });
  return { served, link, close: () => (link.close(), served.close()) };
}

test('readState and writeState round-trip the host answer', async () => {
  const { link, close } = pair({
    host: { readState: async () => ({ ok: true, found: true, value: { a: 1 } }), writeState: async () => ({ ok: false, code: 'budget' }) },
  });
  assert.deepEqual(await link.adapter.readState(SCOPE), { ok: true, found: true, value: { a: 1 } });
  assert.deepEqual(await link.adapter.writeState(SCOPE, 1), { ok: false, code: 'budget' });
  close();
});

test('parity: the port adapter answers what the fetch adapter answers, timeout included', async () => {
  const answers = [
    [200, { ok: true, found: false }],
    [200, { ok: false, code: 'payload' }],
    [500, {}],
    [200, 'not an object'],
    'never',
  ];
  for (const answer of answers) {
    const fetchImpl = () =>
      answer === 'never'
        ? new Promise(() => {})
        : Promise.resolve({ ok: answer[0] === 200, status: answer[0], json: async () => answer[1] });
    const direct = createGroutHostAdapter({ stateUrl: 's', eventsUrl: 'e', incidentsUrl: 'i', token: 't', contentInstanceId: 'c', capacityBytes: 1, capacityProvenance: 'p', fetchImpl, timeoutMs: 30 });
    const { link, close } = pair({ host: direct, timeoutMs: 60 });
    assert.deepEqual(await link.adapter.readState(SCOPE), await direct.readState(SCOPE), JSON.stringify(answer));
    assert.deepEqual(await link.adapter.writeState(SCOPE, 1), await direct.writeState(SCOPE, 1), JSON.stringify(answer));
    close();
  }
});

test('a host that never answers settles at the frame deadline as transport', async () => {
  const { link, close } = pair({ host: { readState: () => new Promise(() => {}) }, timeoutMs: 20 });
  assert.deepEqual(await link.adapter.readState(SCOPE), { ok: false, code: 'transport' });
  close();
});

test('an uncloneable value settles as payload at once, not at the deadline', async () => {
  const { link, close } = pair({ host: { writeState: async () => ({ ok: true }) }, timeoutMs: 5000 });
  const started = Date.now();
  assert.deepEqual(await link.adapter.writeState(SCOPE, { f() {} }), { ok: false, code: 'payload' });
  assert.ok(Date.now() - started < 1000);
  close();
});

test('events keep the attribution made in the frame', async () => {
  const posted = [];
  const { link, close } = pair({ host: { postEvent: (e) => posted.push(e) } });
  const event = { verb: 'answered' };
  link.adapter.attributeEvent(event, { contentInstanceId: 'c', widgetId: 'w1' });
  link.adapter.recordEvent(event);
  link.adapter.recordEvent({ verb: 'loose' });
  await tick();
  assert.deepEqual(posted, [
    { contentInstanceId: 'c', widgetId: 'w1', event: { verb: 'answered' } },
    { contentInstanceId: 'c', widgetId: null, event: { verb: 'loose' } },
  ]);
  close();
});

test('discard and refusal reports, announcements and heights reach the embedder; junk is dropped', async () => {
  const log = [];
  const { link, close } = pair({
    host: { reportDiscard: (...a) => log.push(['discard', ...a]), reportRefusal: (...a) => log.push(['refusal', ...a]) },
    onAnnounce: (t) => log.push(['announce', t]),
    onHeight: (h) => log.push(['height', h]),
  });
  link.adapter.reportDiscard('w', 'corrupt');
  link.adapter.reportRefusal('w', { bytes: 1 });
  link.notify('announce', ['saved']);
  link.notify('height', [240]);
  link.notify('announce', [{ not: 'text' }]);
  link.notify('height', [-1]);
  link.notify('constructor', []);
  await tick();
  assert.deepEqual(log, [['discard', 'w', 'corrupt'], ['refusal', 'w', { bytes: 1 }], ['announce', 'saved'], ['height', 240]]);
  close();
});

test('a push reaches the frame handler', async () => {
  const { served, link, close } = pair({ host: {} });
  const got = [];
  link.onPush((name, value) => got.push([name, value]));
  served.push('focusEnter', 'start');
  await tick();
  assert.deepEqual(got, [['focusEnter', 'start']]);
  close();
});

test('close settles every pending call as transport', async () => {
  const { link, close } = pair({ host: { readState: () => new Promise(() => {}) }, timeoutMs: 5000 });
  const pending = link.adapter.readState(SCOPE);
  close();
  assert.deepEqual(await pending, { ok: false, code: 'transport' });
});

test('the frame waits longer than the embedder by default', () => {
  const channel = new MessageChannel();
  const link = createPortAdapter({
    transport: createPortTransport(channel.port2),
    contentInstanceId: 'c',
    capacityBytes: 1,
    capacityProvenance: 'p',
    hostBookkeepingBytes: () => 2,
  });
  assert.equal(link.timeoutMs, 12000);
  link.close();
  channel.port1.close();
});

test('an event narrows the way inline mode records it, and one JSON cannot hold is dropped without throwing', async () => {
  const posted = [];
  const { link, close } = pair({ host: { postEvent: (e) => posted.push(e) } });
  link.adapter.recordEvent({ verb: 'v', f() {}, payload: { n: 1 } });
  assert.doesNotThrow(() => link.adapter.recordEvent({ verb: 'big', n: 10n }));
  await tick();
  assert.deepEqual(posted, [{ contentInstanceId: 'c', widgetId: null, event: { verb: 'v', payload: { n: 1 } } }]);
  close();
});

test('an event JSON cannot hold is dropped with one warning that names its verb', async () => {
  const warnings = [];
  const original = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    const { link, close } = pair({ host: { postEvent: () => {} } });
    link.adapter.recordEvent({ verb: 'answered', n: 1n });
    link.adapter.recordEvent({ n: 1n });
    await tick();
    close();
  } finally {
    console.warn = original;
  }
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /verb "answered"/);
  assert.doesNotMatch(warnings[1], /verb/);
});

test('the record and the result cross the port when the frame is told the host keeps a record', async () => {
  const results = [];
  const channel = new MessageChannel();
  const served = servePort({
    transport: createPortTransport(channel.port1),
    adapter: {
      readHostRecord: async () => ({ ok: true, found: true, value: { n: 1 } }),
      writeHostRecord: async (value) => ({ ok: value.n === 2 }),
      recordResult: (result) => results.push(result),
    },
    onAnnounce() {},
    onHeight() {},
    logger: { warn() {} },
  });
  const link = createPortAdapter({
    transport: createPortTransport(channel.port2),
    contentInstanceId: 'c',
    capacityBytes: 4096,
    capacityProvenance: 't',
    hostBookkeepingBytes: () => 2,
    hostRecord: true,
  });
  assert.deepEqual(await link.adapter.readHostRecord(), { ok: true, found: true, value: { n: 1 } });
  assert.deepEqual(await link.adapter.writeHostRecord({ n: 2 }), { ok: true });
  link.adapter.recordResult({ widgetId: 'w', score: { state: 'absent' } });
  await tick();
  assert.deepEqual(results, [{ widgetId: 'w', score: { state: 'absent' } }]);
  link.close();
  served.close();
});

test('without hostRecord the frame offers the viewer no record members', () => {
  const { link, close } = pair({ host: {} });
  assert.equal(link.adapter.readHostRecord, undefined);
  assert.equal(link.adapter.writeHostRecord, undefined);
  close();
});
