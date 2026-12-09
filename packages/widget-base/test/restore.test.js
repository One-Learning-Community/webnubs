// createRestore (F-87): read once when ready, read again after a read the lifetime ended, and
// let a read from before a reset land nowhere.

import { describe, expect, it, vi } from 'vitest';

import { createRestore } from '../src/state.js';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** An element-shaped object whose reads the test settles by hand. */
function fakeElement() {
  const reads = [];
  const element = {
    constructor: { stateDeadlineMs: 60_000 },
    stateScope: { contentInstanceId: 'c', widgetId: 'w' },
    calls: new AbortController(),
    isConnected: true,
    services: {
      readState(scope, { signal }) {
        return new Promise((resolve) => {
          reads.push({ resolve, signal });
        });
      },
    },
  };
  /** A move: abort the lifetime, give the element a new one, report where it is. */
  element.move = (connected) => {
    element.calls.abort();
    element.calls = new AbortController();
    element.isConnected = connected;
  };
  return { element, reads };
}

describe('createRestore', () => {
  it('reads nothing until ready, then once, and applies only a found value', async () => {
    const { element, reads } = fakeElement();
    let ready = false;
    const apply = vi.fn();
    const restore = createRestore(element, { ready: () => ready, apply });
    restore.hostUpdated();
    expect(reads).toHaveLength(0);
    ready = true;
    restore.hostUpdated();
    restore.hostUpdated();
    restore.request();
    expect(reads).toHaveLength(1);
    reads[0].resolve({ ok: true, found: true, value: { v: 1 } });
    await tick();
    expect(apply).toHaveBeenCalledWith({ v: 1 });
    restore.hostUpdated();
    expect(reads).toHaveLength(1);
  });

  it('applies nothing for not-found, timeout or transport answers', async () => {
    for (const answer of [
      { ok: true, found: false },
      { ok: false, code: 'timeout' },
      { ok: false, code: 'transport' },
    ]) {
      const { element, reads } = fakeElement();
      const apply = vi.fn();
      createRestore(element, { ready: () => true, apply }).request();
      reads[0].resolve(answer);
      await tick();
      expect(apply).not.toHaveBeenCalled();
    }
  });

  it('reads again at once after an aborted read, when the element is back (exactly one re-read)', async () => {
    const { element, reads } = fakeElement();
    const apply = vi.fn();
    const restore = createRestore(element, { ready: () => true, apply });
    restore.request();
    element.move(true);
    restore.hostConnected(); // fires while the aborted answer has not landed
    await tick();
    expect(reads).toHaveLength(2);
    expect(reads[0].signal.aborted).toBe(true);
    expect(reads[1].signal.aborted).toBe(false);
    reads[1].resolve({ ok: true, found: true, value: 'x' });
    await tick();
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith('x');
  });

  it('a disconnected element waits for hostConnected', async () => {
    const { element, reads } = fakeElement();
    const restore = createRestore(element, { ready: () => true, apply: () => {} });
    restore.request();
    element.move(false);
    await tick();
    expect(reads).toHaveLength(1);
    element.isConnected = true;
    restore.hostConnected();
    expect(reads).toHaveLength(2);
  });

  it('a read from before reset() lands nowhere, and reset() lets the next request read', async () => {
    const { element, reads } = fakeElement();
    const apply = vi.fn();
    const restore = createRestore(element, { ready: () => true, apply });
    restore.request();
    restore.reset();
    restore.request();
    expect(reads).toHaveLength(2);
    reads[0].resolve({ ok: true, found: true, value: 'old' });
    reads[1].resolve({ ok: true, found: true, value: 'new' });
    await tick();
    expect(apply.mock.calls).toEqual([['new']]);
  });

  it('a connected element whose lifetime is still aborted does not re-read in a loop', async () => {
    // An adopter that never renews `calls` on reconnect, or aborts it while connected: every
    // read settles `aborted` at once. Re-reading on that would never yield (final review).
    const { element, reads } = fakeElement();
    const readState = vi.spyOn(element.services, 'readState');
    element.calls.abort();
    const restore = createRestore(element, { ready: () => true, apply: () => {} });
    restore.request();
    await tick();
    await tick();
    expect(readState).not.toHaveBeenCalled();
    expect(reads).toHaveLength(0);
    // Once the lifetime is renewed, the next connection reads once.
    element.calls = new AbortController();
    restore.hostConnected();
    expect(reads).toHaveLength(1);
  });

  it('a stale aborted answer does not start a second read', async () => {
    const { element, reads } = fakeElement();
    const restore = createRestore(element, { ready: () => true, apply: () => {} });
    restore.request();
    restore.reset();
    restore.request(); // generation 1's read
    element.move(true); // aborts both reads
    await tick();
    // Generation 0's aborted answer is ignored; generation 1's re-reads once.
    expect(reads).toHaveLength(3);
  });
});
