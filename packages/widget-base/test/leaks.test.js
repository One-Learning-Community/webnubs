// The channel leaves no residue on a caller's long-lived signal.
//
// The measurement here is a count, not a sample, and that is the whole design of
// the file. An assertion that "the signal still works after two hundred calls"
// would pass with four hundred listeners attached to it — which is precisely the
// state LIFECYCLE-014 forbids and the state a widget reaches by doing exactly
// what CHANNEL-013 invites: holding one `AbortController` for its session and
// passing `controller.signal` to every call.
//
// WHERE THE COUNT IS TAKEN MATTERS, AND THE OBVIOUS PLACE IS THE WRONG ONE.
// The channel does not attach anything to the caller's signal; it composes that
// signal with a per-call `AbortSignal.timeout` and listens on the result. The
// composition is internal to the platform — `AbortSignal.any` links its inputs
// through abort algorithms rather than through `addEventListener` — so shims on
// the caller's own signal instance observe nothing at all and would balance at
// zero no matter how badly the channel behaved. Both counts are therefore taken:
// the instance-level one asserts the design (nothing is attached to the caller's
// signal, ever), and the prototype-level one is the measurement that can fail.

import { describe, expect, it } from 'vitest';
import { createChannel } from '../src/channel.js';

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

/**
 * Count every `abort` listener added to and removed from any `AbortSignal` for
 * the duration of `body`, by shadowing the two `EventTarget` methods on
 * `AbortSignal.prototype`.
 *
 * The shims are own properties of the prototype, so deleting them in the
 * `finally` restores the inherited originals exactly. A test that left them in
 * place would silently instrument every later test in the process.
 *
 * @param {() => Promise<void>|void} body
 * @returns {Promise<{added: number, removed: number}>}
 */
async function countingAbortListeners(body) {
  const proto = AbortSignal.prototype;
  const counts = { added: 0, removed: 0 };

  proto.addEventListener = function countedAdd(type, ...rest) {
    if (type === 'abort') counts.added += 1;
    return EventTarget.prototype.addEventListener.call(this, type, ...rest);
  };
  proto.removeEventListener = function countedRemove(type, ...rest) {
    if (type === 'abort') counts.removed += 1;
    return EventTarget.prototype.removeEventListener.call(this, type, ...rest);
  };

  try {
    await body();
  } finally {
    delete proto.addEventListener;
    delete proto.removeEventListener;
  }

  return counts;
}

/**
 * Wrap one signal instance with counting shims, so a channel that attached
 * directly to the caller's signal would be caught.
 *
 * @param {AbortSignal} signal
 * @returns {{added: number, removed: number}}
 */
function countOnInstance(signal) {
  const counts = { added: 0, removed: 0 };
  const realAdd = signal.addEventListener.bind(signal);
  const realRemove = signal.removeEventListener.bind(signal);

  signal.addEventListener = (type, ...rest) => {
    if (type === 'abort') counts.added += 1;
    return realAdd(type, ...rest);
  };
  signal.removeEventListener = (type, ...rest) => {
    if (type === 'abort') counts.removed += 1;
    return realRemove(type, ...rest);
  };

  return counts;
}

const SCOPE = { contentInstanceId: 'c-1', widgetId: 'w-1' };
const CALLS = 200;

describe('a long-lived caller signal accumulates nothing', () => {
  it('balances every abort listener across two hundred calls that settle by response', async () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);
    const controller = new AbortController();
    const onInstance = countOnInstance(controller.signal);

    const counts = await countingAbortListeners(async () => {
      for (let id = 1; id <= CALLS; id += 1) {
        const call = channel.request('readState', [SCOPE], { signal: controller.signal });
        record.deliver({ kind: 'response', id, response: { ok: true, found: false } });
        await call;
      }
    });

    // The measurement is live: if the channel had stopped registering listeners
    // altogether, `added` would be zero and the balance below would be vacuous.
    expect(counts.added).toBeGreaterThanOrEqual(CALLS);
    expect(counts.removed).toBe(counts.added);

    // And nothing was ever attached to the caller's own signal — the channel
    // listens on the composed signal, which is per call and therefore collectable.
    expect(onInstance.added).toBe(0);
  });
});

describe('every settlement route removes its listener', () => {
  it('removes it when the call settles by response', async () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);
    const controller = new AbortController();

    const counts = await countingAbortListeners(async () => {
      const call = channel.request('readState', [SCOPE], { signal: controller.signal });
      record.deliver({ kind: 'response', id: 1, response: { ok: true, found: false } });
      await call;
    });

    expect(counts.added).toBeGreaterThanOrEqual(1);
    expect(counts.removed).toBe(counts.added);
  });

  it('removes it when the call settles by abort', async () => {
    const { transport } = fakeTransport();
    const channel = createChannel(transport);
    const controller = new AbortController();

    const counts = await countingAbortListeners(async () => {
      const call = channel.request('readState', [SCOPE], { signal: controller.signal });
      controller.abort();
      expect(await call).toEqual({ ok: false, code: 'aborted' });
    });

    expect(counts.added).toBeGreaterThanOrEqual(1);
    expect(counts.removed).toBe(counts.added);
  });

  // WAS QUARANTINED AS D4-1 THROUGH PHASE 4; UN-SKIPPED 2026-08-24 WITH ITS ASSERTIONS AND ITS
  // 15ms TIMEOUT UNCHANGED. The defect it had been catching all along was real: the channel
  // composed its deadline as `AbortSignal.any([signal, AbortSignal.timeout(t)])` with the
  // timeout signal inlined, so nothing outlived the expression holding it. A timeout signal's
  // timer refers to it weakly, and a composed signal's SOURCES are weakly held too on Node
  // 22.14.0 — so the collector took it, the timer woke to find nothing to abort, and the call
  // sat pending forever with this listener attached.
  //
  // WHAT THIS CASE IS WORTH KEEPING FOR, now that it passes: it is the only executing test of
  // the deadline route, and the route's failure mode is silence. A regression here does not
  // produce a wrong value — it produces no value, forever. That is why the case was skipped
  // rather than deleted, and why raising this 15ms would have been the one repair that
  // guaranteed nothing was learned.
  //
  // NOTE FOR ANYONE SEEING THIS TIME OUT AGAIN: check `node -v` before you check anything else.
  // Node 24 retains composed source signals strongly and cannot show the fault at all; the
  // repository pins 24 (.nvmrc, engines, scripts/check-toolchain.mjs), so a failure here means
  // either a real regression in channel.js or a shell that never ran `nvm use`.
  it('removes it when the call settles by deadline', async () => {
    const { transport } = fakeTransport();
    const channel = createChannel(transport);
    const controller = new AbortController();

    const counts = await countingAbortListeners(async () => {
      const call = channel.request('readState', [SCOPE], {
        signal: controller.signal,
        timeout: 15,
      });
      expect(await call).toEqual({ ok: false, code: 'timeout' });
    });

    expect(counts.added).toBeGreaterThanOrEqual(1);
    expect(counts.removed).toBe(counts.added);
  });

  it('removes it when the call settles through close', async () => {
    const { transport } = fakeTransport();
    const channel = createChannel(transport);
    const controller = new AbortController();

    const counts = await countingAbortListeners(async () => {
      const call = channel.request('readState', [SCOPE], { signal: controller.signal });
      channel.close();
      expect(await call).toEqual({ ok: false, code: 'transport' });
    });

    expect(counts.added).toBeGreaterThanOrEqual(1);
    expect(counts.removed).toBe(counts.added);
  });
});

describe('close leaves the pending map empty', () => {
  it('settles every in-flight call and leaves none pending', async () => {
    // The map is private, so its emptiness is asserted through the only thing an
    // entry left in it could do: fail to settle.
    const { transport } = fakeTransport();
    const channel = createChannel(transport);
    const controller = new AbortController();

    const settled = [];
    const calls = [1, 2, 3].map((n) =>
      channel
        .request('readState', [SCOPE, n], { signal: controller.signal })
        .then((response) => settled.push(response)),
    );

    channel.close();
    await Promise.all(calls);

    expect(settled).toHaveLength(3);
    for (const response of settled) {
      expect(response).toEqual({ ok: false, code: 'transport' });
    }
  });
});

describe('aborting after everything has settled is inert', () => {
  it('throws nothing and posts nothing when the shared signal fires late', async () => {
    const { transport, record } = fakeTransport();
    const channel = createChannel(transport);
    const controller = new AbortController();

    for (let id = 1; id <= 5; id += 1) {
      const call = channel.request('readState', [SCOPE], { signal: controller.signal });
      record.deliver({ kind: 'response', id, response: { ok: true, found: false } });
      await call;
    }

    const framesBefore = record.posted.length;
    expect(() => controller.abort()).not.toThrow();

    // A surviving handler would have posted a cancel frame for a call that
    // finished long ago.
    expect(record.posted).toHaveLength(framesBefore);
  });
});
