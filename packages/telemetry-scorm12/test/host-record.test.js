// The viewer's host record, kept in `cmi.suspend_data` beside the widgets' state.
//
// Every widget key in suspend_data is `<len>:<contentInstanceId>:<widgetId>` and so begins with
// a digit. The record's key begins with `host:`, so no widgetId — which may be any string
// (ENVELOPE-007) — can produce it, and the stored layout does not change.

import { describe, expect, it } from 'vitest';

import { createScorm12Adapter, hostRecordKey } from '../src/index.js';
import { measureStateFraming, serialiseState } from '../src/suspend.js';
import { createFakeScorm12Api } from './fake-api.js';

const CONTENT_INSTANCE = 'course-7-page-3';
const SUSPEND_DATA = 'cmi.suspend_data';
const quiet = { error: () => {}, warn: () => {}, info: () => {} };

function build(api = createFakeScorm12Api(), extra = {}) {
  const adapter = createScorm12Adapter({
    startWindow: { API: api },
    contentInstanceId: CONTENT_INSTANCE,
    passThreshold: 0.6,
    logger: quiet,
    ...extra,
  });
  return { api, adapter };
}

const RECORD = {
  recordVersion: 1,
  observed: {
    q1: { unscored: false, aspects: { attempted: true, responded: false, complete: false } },
  },
};

describe('scorm12 host record', () => {
  it('round-trips through suspend_data into a fresh adapter', () => {
    const { api, adapter } = build();
    expect(adapter.readHostRecord()).toEqual({ ok: true, found: false });
    expect(adapter.writeHostRecord(RECORD)).toEqual({ ok: true });

    const second = build(api).adapter;
    expect(second.readHostRecord()).toEqual({ ok: true, found: true, value: RECORD });
  });

  it('leaves widget state stored beside it untouched', () => {
    const { api, adapter } = build();
    adapter.writeState({ widgetId: 'q1' }, { stateVersion: 1, payload: { a: 1 } });
    adapter.writeHostRecord(RECORD);
    const second = build(api).adapter;
    expect(second.readState({ widgetId: 'q1' })).toEqual({
      ok: true,
      found: true,
      value: { stateVersion: 1, payload: { a: 1 } },
    });
  });

  it('a widget called "host" does not collide with the record', () => {
    const { adapter } = build();
    adapter.writeHostRecord(RECORD);
    adapter.writeState({ widgetId: 'host' }, { stateVersion: 1, payload: 'w' });
    adapter.writeState(
      { widgetId: `host:${CONTENT_INSTANCE.length}:${CONTENT_INSTANCE}` },
      { stateVersion: 1, payload: 'x' },
    );
    expect(adapter.readHostRecord().value).toEqual(RECORD);
  });

  it.each(['host', `host:15:${CONTENT_INSTANCE}`, '', '15:x', 'a:b'])(
    'no widgetId %j yields the record key',
    (widgetId) => {
      const widgetKey = `${CONTENT_INSTANCE.length}:${CONTENT_INSTANCE}:${widgetId}`;
      expect(widgetKey).not.toBe(hostRecordKey(CONTENT_INSTANCE));
    },
  );

  it('declares framing that matches what suspend_data actually holds', () => {
    const { api, adapter } = build();
    const widgetValue = { stateVersion: 1, payload: { a: '€' } };
    adapter.writeState({ widgetId: 'q1' }, widgetValue);
    adapter.writeHostRecord(RECORD);

    const stored = api.store.get(SUSPEND_DATA);
    const payloadBytes =
      new TextEncoder().encode(JSON.stringify(widgetValue)).length +
      new TextEncoder().encode(JSON.stringify(RECORD)).length;
    const declared = adapter.hostBookkeepingBytes([{ widgetId: 'q1', bytes: 0 }], {
      hostRecord: true,
    });
    expect(new TextEncoder().encode(stored).length).toBe(payloadBytes + declared);
  });

  it('declares no host framing when the attempt holds no record', () => {
    const { adapter } = build();
    const entries = [{ widgetId: 'q1', bytes: 0 }];
    expect(adapter.hostBookkeepingBytes(entries)).toBe(
      adapter.hostBookkeepingBytes(entries, { hostRecord: false }),
    );
    expect(adapter.hostBookkeepingBytes(entries, { hostRecord: true })).toBe(
      measureStateFraming([
        `${CONTENT_INSTANCE.length}:${CONTENT_INSTANCE}:q1`,
        hostRecordKey(CONTENT_INSTANCE),
      ]),
    );
  });

  it('refuses a record over capacity and writes nothing', () => {
    const { api, adapter } = build(createFakeScorm12Api(), { capacityBytes: 4096 });
    adapter.writeState({ widgetId: 'q1' }, { stateVersion: 1, payload: 'x' });
    const before = api.store.get(SUSPEND_DATA);
    expect(adapter.writeHostRecord({ big: 'y'.repeat(5000) })).toEqual({
      ok: false,
      code: 'budget',
    });
    expect(api.store.get(SUSPEND_DATA)).toBe(before);
    expect(adapter.readHostRecord()).toEqual({ ok: true, found: false });
  });

  it('reads suspend_data written before the record existed', () => {
    const api = createFakeScorm12Api();
    api.store.set(
      SUSPEND_DATA,
      serialiseState({
        [`${CONTENT_INSTANCE.length}:${CONTENT_INSTANCE}:q1`]: { stateVersion: 1, payload: 1 },
      }),
    );
    const { adapter } = build(api);
    expect(adapter.readHostRecord()).toEqual({ ok: true, found: false });
    expect(adapter.readState({ widgetId: 'q1' }).found).toBe(true);
  });
});
