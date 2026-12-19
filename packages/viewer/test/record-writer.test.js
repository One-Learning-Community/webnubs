// The record writer: one save at a time, and a report only for what was saved.
//
// The rule the page depends on is that `onSaved` never runs for a value the store does not
// hold. A page records what it is told; if it were told before the write landed and the tab
// closed in between, the next boot would replay an older record and report a lower score than
// the page already stored.

import { describe, expect, it, vi } from 'vitest';

import { createAllocator } from '../src/allocator.js';
import { createRecordWriter } from '../src/record-writer.js';

/** A store whose writes resolve only when the test says so. */
function heldStore() {
  /** @type {Array<{value: unknown, resolve: (result: object) => void}>} */
  const calls = [];
  return {
    calls,
    adapter: {
      writeHostRecord: (value) => new Promise((resolve) => calls.push({ value, resolve })),
    },
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup({ capacityBytes = 4096, adapter } = {}) {
  const allocator = createAllocator({ capacityBytes, capacityProvenance: 'test', hostBookkeepingBytes: 0 });
  const logger = { error: vi.fn() };
  const onSaved = vi.fn();
  const writer = createRecordWriter({ adapter, allocator, logger, onSaved });
  return { allocator, logger, onSaved, writer };
}

describe('record writer', () => {
  it('onSaved fires only after the write resolves ok', async () => {
    const store = heldStore();
    const { onSaved, writer } = setup({ adapter: store.adapter });
    writer.write({ record: { n: 1 }, results: ['r1'] });
    await flush();
    expect(store.calls).toHaveLength(1);
    expect(onSaved).not.toHaveBeenCalled();
    store.calls[0].resolve({ ok: true });
    await writer.settled();
    expect(onSaved).toHaveBeenCalledWith(['r1']);
  });

  it('commits the record to the allocator once the store accepts it', async () => {
    const store = heldStore();
    const { allocator, writer } = setup({ adapter: store.adapter });
    writer.write({ record: { n: 1 }, results: [] });
    await flush();
    expect(allocator.committedBytes()).toBe(0);
    store.calls[0].resolve({ ok: true });
    await writer.settled();
    expect(allocator.committedBytes()).toBe(JSON.stringify({ n: 1 }).length);
  });

  it('a refused admission never calls the adapter', async () => {
    const writeHostRecord = vi.fn(async () => ({ ok: true }));
    const { logger, onSaved, writer } = setup({ capacityBytes: 4, adapter: { writeHostRecord } });
    writer.write({ record: { much: 'too long' }, results: ['r'] });
    await writer.settled();
    expect(writeHostRecord).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('a store refusal logs and does not call onSaved', async () => {
    const { logger, onSaved, writer } = setup({
      adapter: { writeHostRecord: async () => ({ ok: false, code: 'budget' }) },
    });
    writer.write({ record: {}, results: ['r'] });
    await writer.settled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('a throwing writeHostRecord is contained', async () => {
    const { logger, onSaved, writer } = setup({
      adapter: {
        writeHostRecord: () => {
          throw new Error('boom');
        },
      },
    });
    expect(() => writer.write({ record: {}, results: ['r'] })).not.toThrow();
    await writer.settled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('a record that cannot be serialised is dropped and logged', async () => {
    const writeHostRecord = vi.fn(async () => ({ ok: true }));
    const { logger, writer } = setup({ adapter: { writeHostRecord } });
    const cyclic = {};
    cyclic.self = cyclic;
    writer.write({ record: cyclic, results: [] });
    await writer.settled();
    expect(writeHostRecord).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('coalesces while a write is in flight', async () => {
    const store = heldStore();
    const { onSaved, writer } = setup({ adapter: store.adapter });
    writer.write({ record: { n: 1 }, results: ['r1'] });
    await flush();
    writer.write({ record: { n: 2 }, results: ['r2'] });
    writer.write({ record: { n: 3 }, results: ['r3'] });
    store.calls[0].resolve({ ok: true });
    await flush();
    expect(store.calls).toHaveLength(2);
    expect(store.calls[1].value).toEqual({ n: 3 });
    store.calls[1].resolve({ ok: true });
    await writer.settled();
    expect(onSaved.mock.calls).toEqual([[['r1']], [['r3']]]);
  });

  it('a later write still runs after a failed one', async () => {
    let answer = { ok: false, code: 'transport' };
    const { onSaved, writer } = setup({ adapter: { writeHostRecord: async () => answer } });
    writer.write({ record: { n: 1 }, results: ['r1'] });
    await writer.settled();
    answer = { ok: true };
    writer.write({ record: { n: 2 }, results: ['r2'] });
    await writer.settled();
    expect(onSaved.mock.calls).toEqual([[['r2']]]);
  });

  it('stop() suppresses onSaved and drops what is pending', async () => {
    const store = heldStore();
    const { onSaved, writer } = setup({ adapter: store.adapter });
    writer.write({ record: { n: 1 }, results: ['r1'] });
    await flush();
    writer.write({ record: { n: 2 }, results: ['r2'] });
    writer.stop();
    store.calls[0].resolve({ ok: true });
    await writer.settled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(store.calls).toHaveLength(1);
  });

  it('a throwing onSaved is contained and the writer goes on', async () => {
    const allocator = createAllocator({ capacityBytes: 4096, capacityProvenance: 'test', hostBookkeepingBytes: 0 });
    const logger = { error: vi.fn() };
    const seen = [];
    const writer = createRecordWriter({
      adapter: { writeHostRecord: async () => ({ ok: true }) },
      allocator,
      logger,
      onSaved: (results) => {
        seen.push(results);
        throw new Error('page code');
      },
    });
    writer.write({ record: {}, results: ['r1'] });
    await writer.settled();
    writer.write({ record: { n: 2 }, results: ['r2'] });
    await writer.settled();
    expect(seen).toEqual([['r1'], ['r2']]);
    expect(logger.error).toHaveBeenCalledTimes(2);
  });
});
