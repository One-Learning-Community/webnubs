// CHAN-01's claim, in executed form: the two transports are equally narrow.
//
// This file is deliberately one shared table driven through both transports
// rather than two suites that happen to agree today. The property under test is
// the SAMENESS, and a table makes a divergence a single failing row — where two
// suites would drift apart quietly, each one green against its own expectations,
// which is the exact shape of the bug this whole design exists to prevent.
//
// If a row here exposes a divergence, the transport is wrong and the table is
// right. Relaxing a row to match an implementation converts an enforced
// guarantee back into an asserted one.
//
// DOM NODES ARE DELIBERATELY ABSENT. A DOM node is the single most likely value
// a widget author passes by accident and the one structured clone rejects most
// surprisingly — so its omission here is a decision and not a gap. There is no
// DOM in the `node` vitest project, and adding this file to the `browser`
// project would make the whole suite depend on a downloaded browser binary for
// one row. Approximating a DOM with JSDOM would test the approximation. The
// DOM-node case is therefore graded against a real browser in the conformance
// suite, by `assertPayloadsSurviveTransport`, which is where the
// rest of this repo's real-DOM claims already live.

import { afterEach, describe, expect, it } from 'vitest';
import { FAILURE_CODES } from '../src/codes.js';
import { createDirectTransport } from '../src/transport/direct.js';
import { createPortTransport } from '../src/transport/port.js';

/**
 * A tiny awaitable queue. Frames arrive on a later task on both transports, so
 * every delivery assertion has to wait for one; a queue rather than a sleep
 * means the test waits exactly as long as the transport takes and no longer.
 */
function queue() {
  const buffered = [];
  const waiting = [];
  return {
    push(value) {
      const resolve = waiting.shift();
      if (resolve) resolve(value);
      else buffered.push(value);
    },
    take() {
      if (buffered.length > 0) return Promise.resolve(buffered.shift());
      return new Promise((resolve) => waiting.push(resolve));
    },
    get size() {
      return buffered.length;
    },
  };
}

/**
 * The fake host the direct transport talks to: the three methods that transport
 * actually uses, and nothing else.
 */
function makeDirectHarness() {
  const outbound = queue();
  const inbound = queue();
  let hostHandler = null;

  const host = {
    receive(frame) {
      outbound.push(frame);
    },
    onFrame(fn) {
      hostHandler = fn;
    },
    detach() {
      hostHandler = null;
    },
  };

  const transport = createDirectTransport(host);
  transport.setFrameHandler((frame) => inbound.push(frame));

  return {
    transport,
    outbound,
    inbound,
    emitFromPeer(frame) {
      hostHandler(frame);
    },
    close() {
      transport.close();
    },
  };
}

/** The port transport against a real `MessageChannel`. No `start()` anywhere. */
function makePortHarness() {
  const outbound = queue();
  const inbound = queue();
  const { port1, port2 } = new MessageChannel();

  port2.onmessage = (event) => outbound.push(event.data);

  const transport = createPortTransport(port1);
  transport.setFrameHandler((frame) => inbound.push(frame));

  return {
    transport,
    outbound,
    inbound,
    emitFromPeer(frame) {
      port2.postMessage(frame);
    },
    close() {
      transport.close();
      port2.close();
    },
  };
}

const HARNESSES = { direct: makeDirectHarness, port: makePortHarness };
const TRANSPORT_NAMES = Object.keys(HARNESSES);

/** Every harness opened by a test, closed after it, so no port outlives its run. */
const live = [];

function open(name) {
  const harness = HARNESSES[name]();
  live.push(harness);
  return harness;
}

afterEach(() => {
  for (const harness of live.splice(0)) harness.close();
});

/** One call frame carrying one argument. The service name lands in the detail. */
function callFrame(value) {
  return { kind: 'call', id: 1, service: 'writeState', args: [value] };
}

/**
 * Values structured clone rejects outright. Each is built by a factory rather
 * than held as a constant, because a `Proxy` that several tests share is a
 * `Proxy` one test can revoke for the others.
 */
const NON_TRANSFERABLE = [
  { name: 'a function', make: () => () => 'nope' },
  { name: 'a symbol', make: () => Symbol('nope') },
  { name: 'a proxy over a plain object', make: () => new Proxy({ a: 1 }, {}) },
  { name: 'an object carrying a function-valued property', make: () => ({ onDone: () => 'nope' }) },
];

/**
 * Values structured clone carries intact. They are here so the narrowing stays
 * the platform's own: a hand-rolled cloneability check would almost certainly
 * reject `Map` and `Set`, and would then be stricter than the port it claims to
 * imitate — the same class of divergence as being more permissive, wearing the
 * other coat.
 */
const CLONEABLE = [
  { name: 'a plain JSON-shaped object', make: () => ({ a: 1, b: ['two', null, true] }) },
  { name: 'a Date', make: () => new Date('2026-08-14T00:00:00.000Z'), type: Date },
  { name: 'a Map', make: () => new Map([['k', 1]]), type: Map },
  { name: 'a Set', make: () => new Set([1, 2, 3]), type: Set },
];

/** One method on the prototype, one enumerable own data property. */
class Answer {
  constructor() {
    this.selected = 'b';
  }

  grade() {
    return this.selected === 'b';
  }
}

describe('the transport seam is the same three methods on both sides', () => {
  it('exposes the identical method names, in the identical order', () => {
    const direct = open('direct');
    const port = open('port');

    expect(Object.keys(direct.transport)).toEqual(['postFrame', 'setFrameHandler', 'close']);
    expect(Object.keys(port.transport)).toEqual(Object.keys(direct.transport));
  });
});

describe.each(TRANSPORT_NAMES)('the %s transport', (name) => {
  describe.each(NON_TRANSFERABLE)('refuses $name', ({ make }) => {
    it('as a payload failure rather than as a thrown DataCloneError', async () => {
      const harness = open(name);

      const result = harness.transport.postFrame(callFrame(make()));

      expect(result.ok).toBe(false);
      expect(result.code).toBe('payload');
      expect(result.detail).toContain('writeState');
      expect(harness.outbound.size).toBe(0);

      const settled = await harness.inbound.take();
      expect(settled).toMatchObject({ kind: 'response', id: 1, ok: false, code: 'payload' });
    });
  });

  describe.each(CLONEABLE)('carries $name intact', ({ make, type }) => {
    it('because the narrowing is the platform’s and not a stricter hand-rolled one', async () => {
      const harness = open(name);
      const value = make();

      harness.transport.postFrame(callFrame(value));

      const delivered = await harness.outbound.take();
      expect(delivered.args[0]).toEqual(value);
      if (type) expect(delivered.args[0]).toBeInstanceOf(type);
    });
  });

  it('strips a class instance to its enumerable own data properties', async () => {
    const harness = open(name);

    harness.transport.postFrame(callFrame(new Answer()));

    const delivered = await harness.outbound.take();
    const arrived = delivered.args[0];

    expect(arrived.selected).toBe('b');
    expect(arrived.grade).toBeUndefined();
    expect(Object.getPrototypeOf(arrived)).toBe(Object.prototype);
    expect(arrived).not.toBeInstanceOf(Answer);
  });
});

describe('the direct transport is not a fast path', () => {
  it('has not delivered within the same synchronous block', () => {
    const harness = open('direct');

    harness.transport.postFrame(callFrame({ a: 1 }));

    // A widget that could observe a same-realm host resolving before first
    // paint would learn to depend on it, and that dependence is what breaks
    // against a real transport.
    expect(harness.outbound.size).toBe(0);
  });

  it('narrows inbound frames too, so the host cannot hand back what a port could not carry', async () => {
    const harness = open('direct');

    harness.emitFromPeer({ kind: 'response', id: 4, ok: true, value: { deep: { ok: true } } });

    const arrived = await harness.inbound.take();
    expect(arrived).toEqual({ kind: 'response', id: 4, ok: true, value: { deep: { ok: true } } });
  });
});

describe('the port transport enables its queue where it cannot drift', () => {
  it('round-trips a real MessageChannel with no explicit queue-enabling call', async () => {
    const harness = open('port');

    harness.emitFromPeer({ kind: 'response', id: 7, ok: true, value: 'arrived' });

    // Nothing in this test called `start()`. If the transport had registered its
    // handler as an event listener instead of assigning `onmessage`, this frame
    // would queue forever and the assertion below would time out — which reads
    // as a host that never answers, and is why this row exists.
    const arrived = await harness.inbound.take();
    expect(arrived).toEqual({ kind: 'response', id: 7, ok: true, value: 'arrived' });
  });
});

describe('the two transports fail identically, not merely similarly', () => {
  it.each(NON_TRANSFERABLE)('produces the same code and the same detail for $name', ({ make }) => {
    const direct = open('direct');
    const port = open('port');
    const value = make();

    expect(port.transport.postFrame(callFrame(value))).toEqual(
      direct.transport.postFrame(callFrame(value)),
    );
  });

  it('produces only codes that are members of FAILURE_CODES', async () => {
    const produced = new Set();

    for (const transportName of TRANSPORT_NAMES) {
      for (const { make } of NON_TRANSFERABLE) {
        const harness = open(transportName);
        produced.add(harness.transport.postFrame(callFrame(make())).code);
        produced.add((await harness.inbound.take()).code);
      }
    }

    expect(produced.size).toBeGreaterThan(0);
    for (const code of produced) expect(FAILURE_CODES).toContain(code);
  });
});
