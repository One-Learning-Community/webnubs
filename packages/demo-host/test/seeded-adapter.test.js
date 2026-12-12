import { describe, expect, it } from 'vitest';

import { createSeededAdapter } from '@webnubs/demo-host/seeded-adapter';

const scope = (widgetId) => ({ contentInstanceId: 'gallery-x', widgetId });

describe('createSeededAdapter', () => {
  it('declares a capacity and where it came from', () => {
    const adapter = createSeededAdapter(new Map());
    expect(Number.isInteger(adapter.capacityBytes) && adapter.capacityBytes > 0).toBe(true);
    expect(adapter.capacityProvenance).toBe('gallery-in-memory');
  });

  it('finds nothing for a widget with no seed', async () => {
    expect(await createSeededAdapter(new Map()).readState(scope('a'))).toEqual({
      ok: true,
      found: false,
      value: undefined,
    });
  });

  it('returns the seed, then whatever the widget writes', async () => {
    const seeds = new Map([['a', { v: 1, p: 'mostly' }]]);
    const writes = [];
    const adapter = createSeededAdapter(seeds, {
      onWrite: (id, value) => writes.push([id, value]),
    });
    expect(await adapter.readState(scope('a'))).toEqual({
      ok: true,
      found: true,
      value: { v: 1, p: 'mostly' },
    });
    expect(await adapter.writeState(scope('a'), { v: 1, p: 'very' })).toEqual({ ok: true });
    expect((await adapter.readState(scope('a'))).value).toEqual({ v: 1, p: 'very' });
    expect(writes).toEqual([['a', { v: 1, p: 'very' }]]);
  });

  it('never lets a widget change the catalog’s seed', async () => {
    const seed = { v: 1, o: ['a', 'b'] };
    const adapter = createSeededAdapter(new Map([['a', seed]]));
    const { value } = await adapter.readState(scope('a'));
    value.o.push('c');
    expect(seed).toEqual({ v: 1, o: ['a', 'b'] });
    expect(createSeededAdapter(new Map([['a', seed]]))).not.toBe(adapter);
  });
});

describe('createSeededAdapter for another page', () => {
  it('names the page its capacity came from when asked', () => {
    const adapter = createSeededAdapter(new Map(), { provenance: 'workbench-in-memory' });
    expect(adapter.capacityProvenance).toBe('workbench-in-memory');
  });
});
