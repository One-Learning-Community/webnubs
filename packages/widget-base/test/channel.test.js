// The correlator, asserted through the transport seam and never through its
// internals.
//
// Everything this file knows about `createChannel` it learns from three methods
// — `postFrame`, `setFrameHandler`, `close` — because that seam is the whole of
// what the two transports have to implement. A test that reached into
// the pending map would be asserting a data structure; these assert the
// guarantee, which is that every request/response call settles exactly once
// whatever the peer does or fails to do.
//
// The fake transport is hand-written and lives in this file on purpose. A
// mocking library would let a later edit widen the seam without any test
// noticing, and the narrowness of the seam is the interesting property.

import { describe, expect, it } from 'vitest';
import { FAILURE_CODES } from '../src/codes.js';
import { createChannel } from '../src/channel.js';

/**
 * A transport that records what was posted and lets a test hand exactly one
 * inbound frame back, the way a real one would deliver a message.
 *
 * @returns {{transport: object, record: {posted: object[], closeCalls: number, deliver: (frame: unknown) => void}}}
 */
function fakeTransport() {
  const record = {
    posted: [],
    closeCalls: 0,
    /** @type {((frame: unknown) => void)|null} */
    handler: null,
    deliver(frame) {
      record.handler(frame);
    },
  };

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

  return { transport, record };
}

const SCOPE = { contentInstanceId: 'c-1', widgetId: 'w-1' };

describe('createChannel — shape', () => {
  it('exposes exactly request, notify, onPush, and close', () => {
    const { transport } = fakeTransport();
    const channel = createChannel(transport);
    expect(Object.keys(channel).sort()).toEqual(['close', 'notify', 'onPush', 'request']);
  });

  it('registers its frame handler once, at construction', () => {
    const { transport, record } = fakeTransport();
    expect(record.handler).toBeNull();
    createChannel(transport);
    expect(typeof record.handler).toBe('function');
  });
});

describe('createChannel — correlation', () => {
  it('posts one call frame carrying the correlation id, the service, and the args', () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    channel.request('readState', [SCOPE]);

    expect(record.posted).toHaveLength(1);
    expect(record.posted[0]).toEqual({ kind: 'call', id: 1, service: 'readState', args: [SCOPE] });
  });

  it('numbers correlation ids from 1, in issue order, without repeating one', () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    channel.request('readState', [SCOPE]);
    channel.request('writeState', [SCOPE, 1]);
    channel.request('readState', [SCOPE]);

    const ids = record.posted.map((frame) => frame.id);
    expect(ids).toEqual([1, 2, 3]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('resolves a call with the response payload, unchanged', async () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    const call = channel.request('readState', [SCOPE]);
    const response = { ok: true, found: true, value: { attempts: 3 } };
    record.deliver({ kind: 'response', id: 1, response });

    expect(await call).toBe(response);
  });

  it('settles three concurrent calls with their own responses, whatever order the answers arrive in', async () => {
    // The order below — third, first, second — is the point. A correlator that
    // was really a queue would pass a first-in-first-out test and fail this one.
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    const first = channel.request('readState', ['a']);
    const second = channel.request('readState', ['b']);
    const third = channel.request('readState', ['c']);

    record.deliver({ kind: 'response', id: 3, response: 'c-answer' });
    record.deliver({ kind: 'response', id: 1, response: 'a-answer' });
    record.deliver({ kind: 'response', id: 2, response: 'b-answer' });

    expect(await first).toBe('a-answer');
    expect(await second).toBe('b-answer');
    expect(await third).toBe('c-answer');
  });
});

describe('createChannel — a frame it does not recognise changes nothing', () => {
  it('discards a second response for an already-settled id', async () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    const call = channel.request('readState', [SCOPE]);
    record.deliver({ kind: 'response', id: 1, response: 'first' });
    expect(() => record.deliver({ kind: 'response', id: 1, response: 'second' })).not.toThrow();

    expect(await call).toBe('first');
  });

  it('discards a response for an id it never issued', () => {
    const { transport, record } = fakeTransport();
    createChannel(transport);
    expect(() => record.deliver({ kind: 'response', id: 99, response: 'nobody' })).not.toThrow();
  });

  it('drops a frame whose kind is not in FRAME_KINDS, without throwing', () => {
    // Dropping rather than throwing is required, not merely tidy: a throw out of
    // a message handler is not catchable by the widget and would end the channel
    // in silence.
    const { transport, record } = fakeTransport();
    createChannel(transport);
    expect(() => record.deliver({ kind: 'evict', id: 1 })).not.toThrow();
    expect(() => record.deliver({ kind: 'toString' })).not.toThrow();
    expect(() => record.deliver(null)).not.toThrow();
    expect(() => record.deliver('response')).not.toThrow();
  });

  it('treats a prototype-chain name as a correlation-id miss rather than a hit', () => {
    // The pending entries live in a `Map`, so `__proto__` and
    // `constructor` are ordinary misses instead of property lookups that succeed.
    const { transport, record } = fakeTransport();
    createChannel(transport);
    expect(() => record.deliver({ kind: 'response', id: '__proto__', response: 1 })).not.toThrow();
    expect(() =>
      record.deliver({ kind: 'response', id: 'constructor', response: 1 }),
    ).not.toThrow();
  });
});

describe('createChannel — notify is fire-and-forget and stays that way', () => {
  it('returns undefined, strictly, and not a resolved promise', () => {
    // LIFECYCLE-021/022. A resolved promise is an invitation to await, and a
    // widget that awaits a fire-and-forget send hangs forever under a host that
    // never answers.
    const { transport } = fakeTransport();
    const channel = createChannel(transport);

    const returned = channel.notify('recordEvent', ['answered', {}]);
    expect(typeof returned).toBe('undefined');
    expect(returned).toBeUndefined();
    expect(returned instanceof Promise).toBe(false);
  });

  it('posts a call frame with no correlation id at all', () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    channel.notify('announce', ['two of three']);

    expect(record.posted).toHaveLength(1);
    expect(record.posted[0]).not.toHaveProperty('id');
    expect(record.posted[0]).toEqual({ kind: 'call', service: 'announce', args: ['two of three'] });
  });

  it('allocates no pending entry, so the next request is still id 1', () => {
    // The pending map is private, so its emptiness is asserted through the one
    // thing an allocation would disturb: the correlation counter.
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    channel.notify('recordEvent', ['viewed']);
    channel.notify('recordEvent', ['viewed']);
    channel.request('readState', [SCOPE]);

    expect(record.posted[2].id).toBe(1);
  });
});

describe('createChannel — push', () => {
  it('forwards the name and value of every push frame to the registered handler', () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    const seen = [];
    channel.onPush((payload) => seen.push(payload));

    record.deliver({ kind: 'push', name: 'preferences', value: { reducedMotion: true } });
    record.deliver({ kind: 'push', name: 'preferences', value: { reducedMotion: false } });

    expect(seen).toEqual([
      { name: 'preferences', value: { reducedMotion: true } },
      { name: 'preferences', value: { reducedMotion: false } },
    ]);
  });

  it('drops a push that arrives before any handler is registered, without throwing', () => {
    const { transport, record } = fakeTransport();
    createChannel(transport);
    expect(() => record.deliver({ kind: 'push', name: 'preferences', value: {} })).not.toThrow();
  });
});

describe('createChannel — close drains everything', () => {
  it('settles every in-flight call with a transport failure and closes the transport once', async () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    const first = channel.request('readState', [SCOPE]);
    const second = channel.request('writeState', [SCOPE, 1]);

    channel.close();

    expect(await first).toEqual({ ok: false, code: 'transport' });
    expect(await second).toEqual({ ok: false, code: 'transport' });
    expect(record.closeCalls).toBe(1);
  });

  it('resolves a request issued after close, and posts nothing for it', async () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    channel.close();
    const postedAfterClose = record.posted.length;

    expect(await channel.request('readState', [SCOPE])).toEqual({ ok: false, code: 'transport' });
    expect(record.posted).toHaveLength(postedAfterClose);
  });

  it('posts nothing for a notify issued after close', () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    channel.close();
    channel.notify('recordEvent', ['answered']);

    expect(record.posted).toHaveLength(0);
  });

  it('leaves nothing behind that a late response could disturb', async () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);

    const call = channel.request('readState', [SCOPE]);
    channel.close();
    expect(() => record.deliver({ kind: 'response', id: 1, response: 'too late' })).not.toThrow();

    expect(await call).toEqual({ ok: false, code: 'transport' });
  });
});

describe('createChannel — every code it produces is in the closed set', () => {
  it('produces only codes FAILURE_CODES names', async () => {
    const { transport } = fakeTransport();
    const channel = createChannel(transport);

    const call = channel.request('readState', [SCOPE]);
    channel.close();
    const settled = await call;

    expect(FAILURE_CODES).toContain(settled.code);
  });
});
