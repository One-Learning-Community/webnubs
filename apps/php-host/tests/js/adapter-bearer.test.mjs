// tests/js/adapter-bearer.test.mjs — run from apps/php-host: node --test tests/js/adapter-bearer.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGroutHostAdapter } from '../../public/grout/adapter.js';

const SCOPE = Object.freeze({ contentInstanceId: 'c', widgetId: 'w' });
const response = (status, body) =>
  Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => body });

function adapter(fetchImpl, extra = {}) {
  return createGroutHostAdapter({
    stateUrl: 'https://host.test/grout/state',
    eventsUrl: 'https://host.test/grout/events',
    incidentsUrl: 'https://host.test/grout/incidents',
    token: 'grt_one',
    contentInstanceId: 'c',
    capacityBytes: 4096,
    capacityProvenance: 't',
    fetchImpl,
    logger: { error: () => {}, warn: () => {} },
    ...extra,
  });
}

test('every request carries the bearer token and no CSRF header', async () => {
  const seen = [];
  const a = adapter((url, init) => {
    seen.push(init);
    return response(200, { ok: true, found: false });
  });
  await a.readState(SCOPE);
  await a.writeState(SCOPE, 1);
  a.recordEvent({ verb: 'x' });
  await new Promise((r) => setTimeout(r, 0));
  for (const init of seen) {
    assert.equal(init.headers.Authorization, 'Bearer grt_one');
    assert.equal(init.headers['X-CSRF-TOKEN'], undefined);
    assert.equal(init.credentials, 'same-origin');
  }
  assert.equal(seen.length, 3);
});

test('a 401 asks for a new token once and retries once with it', async () => {
  const auth = [];
  let expired = 0;
  const a = adapter(
    (url, init) => {
      auth.push(init.headers.Authorization);
      return auth.length === 1 ? response(401, { ok: false, code: 'unauthenticated' }) : response(200, { ok: true });
    },
    { onAuthExpired: async () => ((expired += 1), 'grt_two') },
  );
  assert.deepEqual(await a.writeState(SCOPE, 1), { ok: true });
  assert.deepEqual(auth, ['Bearer grt_one', 'Bearer grt_two']);
  assert.equal(expired, 1);
});

test('a second 401 settles as transport and never loops', async () => {
  let calls = 0;
  let expired = 0;
  const a = adapter(
    () => ((calls += 1), response(401, { ok: false, code: 'unauthenticated' })),
    { onAuthExpired: async () => ((expired += 1), `grt_${expired}`) },
  );
  assert.deepEqual(await a.readState(SCOPE), { ok: false, code: 'transport' });
  assert.equal(calls, 2);
  assert.equal(expired, 1);
});

test('two requests failing together share one refresh', async () => {
  let expired = 0;
  const a = adapter(
    (url, init) =>
      init.headers.Authorization === 'Bearer grt_one' ? response(401, {}) : response(200, { ok: true }),
    { onAuthExpired: () => new Promise((r) => setTimeout(() => r(`grt_${(expired += 1) + 1}`), 5)) },
  );
  const [x, y] = await Promise.all([a.writeState(SCOPE, 1), a.writeState(SCOPE, 2)]);
  assert.deepEqual([x, y], [{ ok: true }, { ok: true }]);
  assert.equal(expired, 1);
});

test('without onAuthExpired a 401 is transport', async () => {
  const a = adapter(() => response(401, {}));
  assert.deepEqual(await a.readState(SCOPE), { ok: false, code: 'transport' });
});

test('postEvent sends a ready envelope unchanged', async () => {
  const bodies = [];
  const a = adapter((url, init) => (bodies.push([url, JSON.parse(init.body)]), response(204, null)));
  a.postEvent({ contentInstanceId: 'c', widgetId: 'w', event: { verb: 'v' } });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(bodies, [['https://host.test/grout/events', { contentInstanceId: 'c', widgetId: 'w', event: { verb: 'v' } }]]);
});

test('onAuthExpired is told which token was refused', async () => {
  const told = [];
  const a = adapter(
    (url, init) => (init.headers.Authorization === 'Bearer grt_one' ? response(401, {}) : response(200, { ok: true })),
    { onAuthExpired: async (rejected) => (told.push(rejected), 'grt_two') },
  );
  await a.writeState(SCOPE, 1);
  assert.deepEqual(told, ['grt_one']);
});

test('a refresh that never settles is abandoned at the deadline, and a later 401 may try again', async () => {
  let calls = 0;
  const a = adapter(() => response(401, {}), {
    timeoutMs: 40,
    onAuthExpired: () => ((calls += 1), new Promise(() => {})),
  });
  assert.deepEqual(await a.readState(SCOPE), { ok: false, code: 'transport' });
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(await a.readState(SCOPE), { ok: false, code: 'transport' });
  assert.equal(calls, 2);
});
