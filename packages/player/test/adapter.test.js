// packages/player/src/adapter.js under a fake fetch.
//
// Run with: pnpm vitest run --project node packages/player
//
// The adapter's promises to the viewer: readState/writeState never throw and map every
// failure to `transport`; recordEvent is fire-and-forget; attribution comes only from the
// viewer's sink; framing is the same arithmetic as App\Grout\State\AttemptRecord.

import { test } from 'vitest';
import assert from 'node:assert/strict';

import { createGroutHostAdapter, createOperatorLogger, measureRecordFraming } from '../src/adapter.js';

const SCOPE = Object.freeze({ contentInstanceId: 'estimation demo', widgetId: 'unit/é' });

/** A fetch that records its calls and answers with the given responder. */
function fakeFetch(responder) {
  const calls = [];
  const impl = (url, init) => {
    calls.push({ url, init });
    return responder(url, init);
  };
  impl.calls = calls;
  return impl;
}

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

function silentLogger() {
  const errors = [];
  return { errors, error: (...args) => errors.push(args) };
}

function adapter(fetchImpl, overrides = {}) {
  return createGroutHostAdapter({
    stateUrl: 'https://host.test/grout/state',
    eventsUrl: 'https://host.test/grout/events',
    incidentsUrl: 'https://host.test/grout/incidents',
    token: 'tok-123',
    contentInstanceId: 'estimation-demo',
    capacityBytes: 65536,
    capacityProvenance: 'grout-host-database',
    fetchImpl,
    logger: silentLogger(),
    ...overrides,
  });
}

/** Let queued microtasks and a macrotask turn run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

test('readState GETs the scoped URL, same-origin, asking for JSON', async () => {
  const fetchImpl = fakeFetch(() => jsonResponse({ ok: true, found: true, value: { a: 1 } }));
  const result = await adapter(fetchImpl).readState(SCOPE);

  assert.deepEqual(result, { ok: true, found: true, value: { a: 1 } });
  assert.equal(fetchImpl.calls.length, 1);
  const { url, init } = fetchImpl.calls[0];
  assert.equal(url, 'https://host.test/grout/state/estimation%20demo/unit%2F%C3%A9');
  assert.equal(init.method, 'GET');
  assert.equal(init.credentials, 'same-origin');
  assert.equal(init.headers.Accept, 'application/json');
});

test('readState answers found:false, and a found:true with a null value keeps it', async () => {
  assert.deepEqual(await adapter(fakeFetch(() => jsonResponse({ ok: true, found: false }))).readState(SCOPE), {
    ok: true,
    found: false,
  });
  assert.deepEqual(
    await adapter(fakeFetch(() => jsonResponse({ ok: true, found: true, value: null }))).readState(SCOPE),
    { ok: true, found: true, value: null },
  );
});

test('readState maps a malformed answer to transport', async () => {
  for (const body of [{ ok: true }, { ok: true, found: 'yes' }, { ok: true, found: true }, null, 'x']) {
    assert.deepEqual(await adapter(fakeFetch(() => jsonResponse(body))).readState(SCOPE), {
      ok: false,
      code: 'transport',
    });
  }
});

test('writeState PUTs exactly {value} with JSON and CSRF headers', async () => {
  const fetchImpl = fakeFetch(() => jsonResponse({ ok: true }));
  const value = { stateVersion: 1, payload: { response: '40000', judgement: 'correct' } };
  const result = await adapter(fetchImpl).writeState(SCOPE, value);

  assert.deepEqual(result, { ok: true });
  const { url, init } = fetchImpl.calls[0];
  assert.equal(url, 'https://host.test/grout/state/estimation%20demo/unit%2F%C3%A9');
  assert.equal(init.method, 'PUT');
  assert.equal(init.credentials, 'same-origin');
  assert.equal(init.body, JSON.stringify({ value }));
  assert.equal(init.headers['Content-Type'], 'application/json');
  assert.equal(init.headers.Accept, 'application/json');
  assert.equal(init.headers.Authorization, 'Bearer tok-123');
});

test('writeState passes budget and payload through and maps any other code to transport', async () => {
  for (const code of ['budget', 'payload']) {
    assert.deepEqual(await adapter(fakeFetch(() => jsonResponse({ ok: false, code }))).writeState(SCOPE, 1), {
      ok: false,
      code,
    });
  }
  for (const code of ['transport', 'nope', undefined, 7]) {
    assert.deepEqual(await adapter(fakeFetch(() => jsonResponse({ ok: false, code }))).writeState(SCOPE, 1), {
      ok: false,
      code: 'transport',
    });
  }
});

test('every failure is transport and nothing throws', async () => {
  const failures = {
    'a non-2xx status': () => jsonResponse({ ok: true }, 500),
    'a 419': () => jsonResponse({ message: 'CSRF token mismatch.' }, 419),
    'a rejection': () => Promise.reject(new TypeError('Failed to fetch')),
    'a synchronous throw': () => {
      throw new TypeError('boom');
    },
    'a body that is not JSON': () =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('Unexpected token <');
        },
      }),
  };

  for (const [name, responder] of Object.entries(failures)) {
    const a = adapter(fakeFetch(responder));
    assert.deepEqual(await a.readState(SCOPE), { ok: false, code: 'transport' }, `readState: ${name}`);
    assert.deepEqual(await a.writeState(SCOPE, 1), { ok: false, code: 'transport' }, `writeState: ${name}`);
  }
});

test('a request that outlives the timeout is aborted and answers transport', async () => {
  let aborted = false;
  const fetchImpl = fakeFetch(
    (url, init) =>
      new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => {
          aborted = true;
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      }),
  );
  const a = adapter(fetchImpl, { timeoutMs: 20 });

  assert.deepEqual(await a.readState(SCOPE), { ok: false, code: 'transport' });
  assert.deepEqual(await a.writeState(SCOPE, 1), { ok: false, code: 'transport' });
  assert.equal(aborted, true);
});

test('a fetch that ignores the abort signal still answers transport', async () => {
  const a = adapter(fakeFetch(() => new Promise(() => {})), { timeoutMs: 20 });

  assert.deepEqual(await a.writeState(SCOPE, 1), { ok: false, code: 'transport' });
});

test('recordEvent returns undefined synchronously and POSTs with keepalive and CSRF', async () => {
  const fetchImpl = fakeFetch(() => Promise.resolve({ ok: true, status: 204 }));
  const a = adapter(fetchImpl);
  const event = { verb: 'item.responded', payload: { response: '40000' }, extensions: {} };

  a.attributeEvent(event, {
    contentInstanceId: 'estimation-demo',
    widgetId: 'estimation-earth-circumference',
    title: 'Estimate',
    parent: null,
    position: 1,
  });
  const returned = a.recordEvent(event);

  assert.equal(returned, undefined);
  assert.equal(fetchImpl.calls.length, 1);
  const { url, init } = fetchImpl.calls[0];
  assert.equal(url, 'https://host.test/grout/events');
  assert.equal(init.method, 'POST');
  assert.equal(init.keepalive, true);
  assert.equal(init.credentials, 'same-origin');
  assert.equal(init.headers.Authorization, 'Bearer tok-123');
  assert.equal(init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(init.body), {
    contentInstanceId: 'estimation-demo',
    widgetId: 'estimation-earth-circumference',
    event,
  });
});

test('an event the sink never saw is sent unattributed, never misattributed', () => {
  const fetchImpl = fakeFetch(() => Promise.resolve({ ok: true, status: 204 }));
  const a = adapter(fetchImpl);
  const seen = { verb: 'attempt.started', payload: {} };
  a.attributeEvent(seen, { contentInstanceId: 'estimation-demo', widgetId: 'w1' });

  a.recordEvent({ ...seen });

  assert.deepEqual(JSON.parse(fetchImpl.calls[0].init.body), {
    contentInstanceId: 'estimation-demo',
    widgetId: null,
    event: { verb: 'attempt.started', payload: {} },
  });
});

test('a failing event POST produces no throw and no unhandled rejection', async () => {
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);

  try {
    const logger = silentLogger();
    const rejecting = adapter(fakeFetch(() => Promise.reject(new TypeError('offline'))), { logger });
    const throwing = adapter(
      fakeFetch(() => {
        throw new TypeError('sync');
      }),
      { logger },
    );
    const refusing = adapter(fakeFetch(() => Promise.resolve({ ok: false, status: 500 })), { logger });

    assert.equal(rejecting.recordEvent({ verb: 'x', payload: {} }), undefined);
    assert.equal(throwing.recordEvent({ verb: 'x', payload: {} }), undefined);
    assert.equal(refusing.recordEvent({ verb: 'x', payload: {} }), undefined);
    const cyclic = { verb: 'x' };
    cyclic.self = cyclic;
    assert.equal(rejecting.recordEvent(cyclic), undefined);

    await settle();
    assert.deepEqual(unhandled, []);
    assert.equal(logger.errors.length, 4);
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});

test('attributeEvent tolerates anything', () => {
  const a = adapter(fakeFetch(() => jsonResponse({})));
  assert.doesNotThrow(() => a.attributeEvent(null));
  assert.doesNotThrow(() => a.attributeEvent(undefined, undefined));
  assert.doesNotThrow(() => a.attributeEvent('verb', { widgetId: 'w' }));
  assert.doesNotThrow(() => a.attributeEvent({ verb: 'x' }, null));
});

test('hostBookkeepingBytes is the record framing of the entries it is given', () => {
  const a = adapter(fakeFetch(() => jsonResponse({})));
  assert.equal(a.hostBookkeepingBytes([]), 2);
  assert.equal(a.hostBookkeepingBytes([{ widgetId: 'a', bytes: 99 }]), 6);
  assert.equal(
    a.hostBookkeepingBytes([
      { widgetId: 'a', bytes: 1 },
      { widgetId: 'b', bytes: 1 },
    ]),
    11,
  );
  assert.equal(measureRecordFraming(['é']), 2 + 4 + 1);
  assert.equal(measureRecordFraming([' ']), 2 + 5 + 1);
});

test('capacity and provenance pass straight through', () => {
  const a = adapter(fakeFetch(() => jsonResponse({})), { capacityBytes: 4096, capacityProvenance: 'somewhere' });
  assert.equal(a.capacityBytes, 4096);
  assert.equal(a.capacityProvenance, 'somewhere');
});

test('reportDiscard returns undefined synchronously and POSTs the discard with keepalive and CSRF', () => {
  const fetchImpl = fakeFetch(() => Promise.resolve({ ok: true, status: 204 }));
  const a = adapter(fetchImpl);

  assert.equal(a.reportDiscard('w', 'unknown-version'), undefined);

  assert.equal(fetchImpl.calls.length, 1);
  const { url, init } = fetchImpl.calls[0];
  assert.equal(url, 'https://host.test/grout/incidents');
  assert.equal(init.method, 'POST');
  assert.equal(init.keepalive, true);
  assert.equal(init.credentials, 'same-origin');
  assert.equal(init.headers.Authorization, 'Bearer tok-123');
  assert.deepEqual(JSON.parse(init.body), {
    contentInstanceId: 'estimation-demo',
    widgetId: 'w',
    reason: 'unknown-version',
  });
});

test('a failing discard POST produces no throw and no unhandled rejection', async () => {
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);

  try {
    const logger = silentLogger();
    const rejecting = adapter(fakeFetch(() => Promise.reject(new TypeError('offline'))), { logger });
    const throwing = adapter(
      fakeFetch(() => {
        throw new TypeError('sync');
      }),
      { logger },
    );

    assert.equal(rejecting.reportDiscard('w', 'corrupt'), undefined);
    assert.equal(throwing.reportDiscard('w', 'corrupt'), undefined);

    await settle();
    assert.deepEqual(unhandled, []);
    assert.equal(logger.errors.length, 2);
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});

// The viewer's operator channel (STATE-018) -------------------------------------------------

/** What the viewer's allocator.report(decision) returns (packages/viewer/src/allocator.js). */
function allocatorReport(widgetId, shortfallBytes = 4567) {
  return Object.freeze({
    capacityBytes: 65536,
    capacityProvenance: 'grout-host-database',
    hostBookkeepingBytes: 37,
    committedBytes: 256,
    ledger: Object.freeze([Object.freeze({ widgetId: 'other', title: 'Other', bytes: 256 })]),
    rejectedWrite: Object.freeze({ widgetId, bytes: 69810, attemptTotalBytes: 70103, shortfallBytes }),
  });
}

function recordingLogger() {
  const forwarded = [];
  const reported = [];
  const logger = createOperatorLogger({
    forward: { error: (...args) => forwarded.push(args) },
    reportRefusal: (widgetId, detail) => reported.push([widgetId, detail]),
  });
  return { logger, forwarded, reported };
}

test('the operator logger forwards every error call unchanged', () => {
  const { logger, forwarded } = recordingLogger();
  const report = allocatorReport('w');

  assert.equal(logger.error('[viewer] anything', report), undefined);
  logger.error('plain');

  assert.equal(forwarded.length, 2);
  assert.equal(forwarded[0][0], '[viewer] anything');
  assert.equal(forwarded[0][1], report, 'the same object, not a copy');
  assert.deepEqual(forwarded[1], ['plain']);
});

test('an allocator refusal is recognised by the report\'s shape and reported with its numbers only', () => {
  const { logger, reported } = recordingLogger();

  logger.error('any message at all', allocatorReport('unit/é'));

  assert.deepEqual(reported, [[
    'unit/é',
    { bytes: 69810, attemptTotalBytes: 70103, shortfallBytes: 4567, capacityBytes: 65536, committedBytes: 256, hostBookkeepingBytes: 37 },
  ]]);
});

test('other logger.error calls are never reported, whatever the message says', () => {
  const { logger, reported, forwarded } = recordingLogger();
  const noRejection = { ...allocatorReport('w'), rejectedWrite: null };
  const noLedger = { ...allocatorReport('w') };
  delete noLedger.ledger;

  logger.error('[viewer] learner state for "w" was refused: the attempt would exceed the store’s declared capacity.');
  logger.error('[viewer] a module failed', new Error('boom'));
  logger.error('[viewer] x', { rejectedWrite: { widgetId: 'w', bytes: 1, attemptTotalBytes: 2, shortfallBytes: 3 } });
  logger.error('[viewer] x', noRejection);
  logger.error('[viewer] x', noLedger);
  logger.error('[viewer] x', { ...allocatorReport('w'), capacityBytes: '65536' });
  logger.error('[viewer] x', allocatorReport(''));
  logger.error('[viewer] x', null, allocatorReport('w'));
  // The store's own refusal after the allocator admitted: shortfall 0, and the server has
  // already recorded it as a server-observed incident, so the browser must not file a second.
  logger.error('[viewer] the store refused learner state for "w" after this host admitted it.', allocatorReport('w', 0));

  assert.deepEqual(reported, []);
  assert.equal(forwarded.length, 9);
});

test('a widget is reported once per page load, however many writes the allocator refuses', () => {
  const { logger, reported } = recordingLogger();

  logger.error('m', allocatorReport('a'));
  logger.error('m', allocatorReport('a'));
  logger.error('m', allocatorReport('b'));
  logger.error('m', allocatorReport('a'));

  assert.deepEqual(reported.map(([widgetId]) => widgetId), ['a', 'b']);
});

test('the operator logger never throws, even when reporting or forwarding does', () => {
  const logger = createOperatorLogger({
    forward: { error: () => { throw new Error('console gone'); } },
    reportRefusal: () => { throw new Error('report gone'); },
  });
  const hostile = new Proxy({}, { get() { throw new Error('getter'); } });

  assert.equal(logger.error('m', allocatorReport('w')), undefined);
  assert.equal(logger.error('m', hostile), undefined);
});

test('reportRefusal POSTs a budget write_refused with keepalive and CSRF, and never throws', async () => {
  const fetchImpl = fakeFetch(() => Promise.resolve({ ok: true, status: 204 }));
  const a = adapter(fetchImpl);
  const detail = { bytes: 69810, attemptTotalBytes: 70103, shortfallBytes: 4567, capacityBytes: 65536, committedBytes: 256, hostBookkeepingBytes: 37 };

  assert.equal(a.reportRefusal('w', detail), undefined);

  assert.equal(fetchImpl.calls.length, 1);
  const { url, init } = fetchImpl.calls[0];
  assert.equal(url, 'https://host.test/grout/incidents');
  assert.equal(init.method, 'POST');
  assert.equal(init.keepalive, true);
  assert.equal(init.credentials, 'same-origin');
  assert.equal(init.headers.Authorization, 'Bearer tok-123');
  assert.deepEqual(JSON.parse(init.body), {
    contentInstanceId: 'estimation-demo',
    widgetId: 'w',
    kind: 'write_refused',
    code: 'budget',
    detail,
  });

  const logger = silentLogger();
  const rejecting = adapter(fakeFetch(() => Promise.reject(new TypeError('offline'))), { logger });
  assert.equal(rejecting.reportRefusal('w', detail), undefined);
  await settle();
  assert.equal(logger.errors.length, 1);
});

// ── THE VIEWER'S OWN RECORD, AND THE RESULT IT REPORTS (the container-result design) ──

test('without a hostRecordUrl the adapter offers no record members', () => {
  const plain = adapter(fakeFetch(() => jsonResponse({})));
  assert.equal(plain.readHostRecord, undefined);
  assert.equal(plain.writeHostRecord, undefined);
});

test('the record round-trips against {hostRecordUrl}/{content}', async () => {
  const fetchImpl = fakeFetch((url, init) =>
    init.method === 'GET' ? jsonResponse({ ok: true, found: true, value: { recordVersion: 1 } }) : jsonResponse({ ok: true }),
  );
  const withRecord = adapter(fetchImpl, { hostRecordUrl: 'https://host.test/grout/host-record' });

  assert.deepEqual(await withRecord.writeHostRecord({ recordVersion: 1 }), { ok: true });
  assert.deepEqual(await withRecord.readHostRecord(), { ok: true, found: true, value: { recordVersion: 1 } });
  assert.equal(fetchImpl.calls[0].url, 'https://host.test/grout/host-record/estimation-demo');
  assert.equal(fetchImpl.calls[0].init.method, 'PUT');
  assert.deepEqual(JSON.parse(fetchImpl.calls[0].init.body), { value: { recordVersion: 1 } });
  // A learner who reloads right after answering must not lose the record's last write.
  assert.equal(fetchImpl.calls[0].init.keepalive, true);
  assert.equal(fetchImpl.calls[1].init.method, 'GET');
});

test('a record refusal passes through, and anything else is transport', async () => {
  for (const [body, expected] of [
    [{ ok: false, code: 'budget' }, { ok: false, code: 'budget' }],
    [{ ok: false, code: 'weird' }, { ok: false, code: 'transport' }],
  ]) {
    const withRecord = adapter(fakeFetch(() => jsonResponse(body)), { hostRecordUrl: 'https://host.test/r' });
    assert.deepEqual(await withRecord.writeHostRecord({}), expected);
  }
  const broken = adapter(fakeFetch(() => jsonResponse({}, 500)), { hostRecordUrl: 'https://host.test/r' });
  assert.deepEqual(await broken.readHostRecord(), { ok: false, code: 'transport' });
});

test('recordResult PUTs the exact result to {resultUrl}/{content}, fire and forget', async () => {
  const fetchImpl = fakeFetch(() => jsonResponse({ ok: true }));
  const withResult = adapter(fetchImpl, { resultUrl: 'https://host.test/grout/result' });
  const result = {
    widgetId: 'steps-1',
    score: { state: 'scored', value: 0.75 },
    ungradable: false,
    aspects: { attempted: true, responded: true, complete: false },
  };
  assert.equal(withResult.recordResult(result), undefined);
  await settle();
  assert.equal(fetchImpl.calls[0].url, 'https://host.test/grout/result/estimation-demo');
  assert.equal(fetchImpl.calls[0].init.method, 'PUT');
  assert.equal(fetchImpl.calls[0].init.keepalive, true);
  assert.deepEqual(JSON.parse(fetchImpl.calls[0].init.body), result);
});

test('measureRecordFraming counts the record as one more entry keyed host', () => {
  assert.equal(measureRecordFraming(['a'], { hostRecord: true }), measureRecordFraming(['a', 'host']));
  assert.equal(measureRecordFraming(['a'], { hostRecord: false }), measureRecordFraming(['a']));
  const withRecord = adapter(fakeFetch(() => jsonResponse({})), { hostRecordUrl: 'https://host.test/r' });
  assert.equal(
    withRecord.hostBookkeepingBytes([{ widgetId: 'a', bytes: 1 }], { hostRecord: true }),
    measureRecordFraming(['a', 'host']),
  );
});
