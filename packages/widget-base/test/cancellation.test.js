// Cancellation and the deadline, which are one composed signal and not two
// mechanisms.
//
// Real timers throughout, with values at or under 40ms. The thing under test is
// a platform primitive — `AbortSignal.any` over `AbortSignal.timeout` — and a
// fake clock would replace exactly the component whose behaviour is the claim,
// leaving a test that proves the fake works. The whole file costs well under a
// second of wall time.
//
// NOT ONE ASSERTION IN THIS FILE IS WRAPPED IN A `try`/`catch`, AND THAT IS THE
// POINT. D-16 says no service call ever rejects; a test that guarded against a
// rejection would pass whether or not that held.

import { describe, expect, it } from 'vitest';
import { DEFAULT_TIMEOUT_MS, FAILURE_CODES } from '../src/codes.js';
import { createChannel } from '../src/channel.js';

/** Every failure code this file has actually observed. Checked by the last test. */
const seenCodes = new Set();

/**
 * Record a settled result's code, then hand it straight back.
 *
 * @template T
 * @param {T} result
 * @returns {T}
 */
function seen(result) {
  if (result && typeof result === 'object' && typeof result.code === 'string') {
    seenCodes.add(result.code);
  }
  return result;
}

function fakeTransport() {
  const record = { posted: [], closeCalls: 0, handler: null };
  const transport = {
    postFrame(frame) {
      record.posted.push(frame);
    },
    setFrameHandler(handler) {
      record.handler = handler;
    },
    close() {
      record.closeCalls += 1;
    },
  };
  record.deliver = (frame) => record.handler(frame);
  return { transport, record };
}

/** Distinguishable from any value the channel can resolve with. */
const STILL_PENDING = Symbol('still pending');

/**
 * Resolve with the call's value if it settles inside `ms`, and with
 * `STILL_PENDING` if it does not.
 *
 * @param {Promise<unknown>} call
 * @param {number} ms
 * @returns {Promise<unknown>}
 */
function within(call, ms) {
  return Promise.race([call, new Promise((settle) => setTimeout(() => settle(STILL_PENDING), ms))]);
}

const SCOPE = { contentInstanceId: 'c-1', widgetId: 'w-1' };

describe('the deadline is client-owned and overridable', () => {
  it('uses DEFAULT_TIMEOUT_MS when neither a signal nor a timeout is given', async () => {
    // Asserted from the other side: the default is far longer than any wait this
    // file is willing to sit through, so a call that is still pending at 40ms is
    // a call that did not silently inherit one of the small overrides below.
    expect(DEFAULT_TIMEOUT_MS).toBeGreaterThan(40);

    const { transport } = fakeTransport();
    const channel = createChannel(transport);

    const call = channel.request('readState', [SCOPE]);
    expect(await within(call, 40)).toBe(STILL_PENDING);

    channel.close();
    expect(seen(await call)).toEqual({ ok: false, code: 'transport' });
  });

  it('takes a per-channel default', async () => {
    const { transport } = fakeTransport();
    const channel = createChannel(transport, { timeoutMs: 15 });

    expect(seen(await channel.request('readState', [SCOPE]))).toEqual({
      ok: false,
      code: 'timeout',
    });
  });

  it('overrides the deadline for one call only', async () => {
    const { transport } = fakeTransport();
    const channel = createChannel(transport);

    const overridden = channel.request('readState', [SCOPE], { timeout: 15 });
    expect(seen(await overridden)).toEqual({ ok: false, code: 'timeout' });

    // The next call with no override is back on the channel's default, which is
    // five seconds — so it is still pending long after the 15ms one expired.
    const plain = channel.request('readState', [SCOPE]);
    expect(await within(plain, 40)).toBe(STILL_PENDING);
    channel.close();
    await plain;
  });
});

describe('a deadline that elapses resolves, it does not reject', () => {
  it('resolves {ok:false, code:"timeout"} with no response', async () => {
    const { transport } = fakeTransport();
    const channel = createChannel(transport);

    const settled = seen(await channel.request('readState', [SCOPE], { timeout: 15 }));
    expect(settled).toEqual({ ok: false, code: 'timeout' });
  });

  it('reports timeout rather than aborted when a signal was supplied but never fired', async () => {
    // The two codes are distinguished by which input fired, so a call carrying a
    // signal that stayed quiet must still read as a deadline expiry.
    const { transport } = fakeTransport();
    const channel = createChannel(transport);
    const controller = new AbortController();

    const settled = seen(
      await channel.request('readState', [SCOPE], { signal: controller.signal, timeout: 15 }),
    );
    expect(settled).toEqual({ ok: false, code: 'timeout' });
    expect(controller.signal.aborted).toBe(false);
  });
});

describe('the caller signal cancels, and the cancel is a frame', () => {
  it('resolves {ok:false, code:"aborted"} when the signal fires before any response', async () => {
    const { transport } = fakeTransport();
    const channel = createChannel(transport);
    const controller = new AbortController();

    const call = channel.request('readState', [SCOPE], { signal: controller.signal });
    controller.abort();

    expect(seen(await call)).toEqual({ ok: false, code: 'aborted' });
  });

  it('posts a cancel frame naming the settled call’s correlation id', async () => {
    // The signal itself cannot cross the transport — `AbortSignal` is neither
    // structured-cloneable nor transferable — so the correlation id is the whole
    // of what a cancellation can carry.
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);
    const controller = new AbortController();

    const call = channel.request('readState', [SCOPE], { signal: controller.signal });
    const issued = record.posted[0].id;
    controller.abort();
    seen(await call);

    expect(record.posted).toHaveLength(2);
    expect(record.posted[1]).toEqual({ kind: 'cancel', id: issued });
  });

  it('carries no signal on any frame it posts', () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);
    const controller = new AbortController();

    channel.request('readState', [SCOPE], { signal: controller.signal });
    controller.abort();

    for (const frame of record.posted) {
      expect(frame).not.toHaveProperty('signal');
    }
  });

  it('settles immediately when the signal is already aborted at issue time', async () => {
    const { transport } = fakeTransport();
    const channel = createChannel(transport);

    const call = channel.request('readState', [SCOPE], { signal: AbortSignal.abort() });

    // Immediately means immediately: inside a single 5ms tick, not on the way to
    // the five-second default. An abort listener added to an already-aborted
    // signal never fires, so this is the case an implementation gets wrong by
    // waiting for an event that has already been and gone.
    expect(seen(await within(call, 5))).toEqual({ ok: false, code: 'aborted' });
  });

  it('issues no correlation id and posts nothing for a call cancelled before it left', () => {
    // Nothing on the wire needs cancelling, so there is nothing to say about it.
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    channel.request('readState', [SCOPE], { signal: AbortSignal.abort() });
    expect(record.posted).toHaveLength(0);

    channel.request('readState', [SCOPE]);
    expect(record.posted[0].id).toBe(1);
    channel.close();
  });
});

describe('cancellation is best-effort, and a late answer changes nothing', () => {
  it('leaves an aborted call at its aborted value when a response arrives afterwards', async () => {
    // A host that ignores cancel frames entirely is conformant, merely wasteful.
    // The guarantee is local by construction: the call had already settled here
    // before the cancel frame was even posted.
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);
    const controller = new AbortController();

    const call = channel.request('readState', [SCOPE], { signal: controller.signal });
    const id = record.posted[0].id;
    controller.abort();
    const settled = seen(await call);

    expect(() =>
      record.deliver({ kind: 'response', id, response: { ok: true, found: true, value: 7 } }),
    ).not.toThrow();

    expect(settled).toEqual({ ok: false, code: 'aborted' });
    expect(seen(await call)).toEqual({ ok: false, code: 'aborted' });
  });

  it('leaves a timed-out call at its timeout value when a response arrives afterwards', async () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    const call = channel.request('readState', [SCOPE], { timeout: 15 });
    const id = record.posted[0].id;
    seen(await call);

    record.deliver({ kind: 'response', id, response: 'far too late' });
    expect(seen(await call)).toEqual({ ok: false, code: 'timeout' });
  });
});

describe('no path through request rejects', () => {
  it('awaits every failure mode without a try/catch and settles all of them', async () => {
    const { transport } = fakeTransport();
    const channel = createChannel(transport);
    const controller = new AbortController();

    const timedOut = channel.request('readState', [SCOPE], { timeout: 15 });
    const aborted = channel.request('readState', [SCOPE], { signal: controller.signal });
    const already = channel.request('readState', [SCOPE], { signal: AbortSignal.abort() });
    controller.abort();

    // Drained in two groups because `close()` would otherwise settle the 15ms
    // call as a transport failure before its own deadline elapsed — which is
    // correct behaviour and would make this test assert the wrong thing.
    const settledOnTheirOwn = [seen(await timedOut), seen(await aborted), seen(await already)];

    const dead = channel.request('writeState', [SCOPE, 1]);
    channel.close();
    const afterClose = channel.request('readState', [SCOPE]);

    const results = [...settledOnTheirOwn, seen(await dead), seen(await afterClose)];

    expect(results.map((result) => result.code)).toEqual([
      'timeout',
      'aborted',
      'aborted',
      'transport',
      'transport',
    ]);
    for (const result of results) {
      expect(result.ok).toBe(false);
    }
  });
});

describe('the codes are drawn from the closed set', () => {
  it('has produced nothing across this file that FAILURE_CODES does not name', () => {
    // Runs last on purpose: it is an assertion about the whole file, not about
    // one call.
    expect(seenCodes.size).toBeGreaterThan(0);
    for (const code of seenCodes) {
      expect(FAILURE_CODES).toContain(code);
    }
  });
});
