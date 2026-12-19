// The host's own record, and the result a top-level entry reports (the container-result design).
//
// The record holds OBSERVATIONS, never results: each leaf's latest scored payload, whether it
// ever sent `result.unscored`, and the aspects the host saw it reach. Containers are not in it;
// their aggregates and aspects derive from their slots exactly as they do live. The test that
// carries the design is the last one here — replaying a record must rebuild the very ledger
// the live events built, under every policy the ledger accepts — because if it ever fails, the
// record is storing the wrong thing and no amount of replay code can put that right.

import { describe, expect, it } from 'vitest';

import { ABSENT, createAggregateLedger } from '../src/aggregate.js';
import { aspectsAfter, NO_ASPECTS_OBSERVED } from '../src/gating.js';
import {
  containerResult,
  decodeRecord,
  encodeRecord,
  HOST_RECORD_VERSION,
  leafResult,
  observationAfter,
  replayEvents,
  sameResult,
} from '../src/host-record.js';

const ALL = () => true;

const scored = (score, complete = true) => ({ verb: 'result.scored', payload: { score, complete } });
const unscored = () => ({ verb: 'result.unscored', payload: {} });

/** Feed one event into an observation the way the viewer does. */
function observe(before, event) {
  return observationAfter(before, event, aspectsAfter(before?.aspects ?? NO_ASPECTS_OBSERVED, event));
}

describe('host record format', () => {
  it('round-trips through encode and decode', () => {
    const observed = new Map([
      ['a', observe(undefined, scored(0.5))],
      ['b', observe(observe(undefined, { verb: 'attempt.started', payload: {} }), unscored())],
    ]);
    const decoded = decodeRecord(JSON.parse(JSON.stringify(encodeRecord(observed))), ALL);
    expect(decoded.ok).toBe(true);
    expect(decoded.observed).toEqual(observed);
  });

  it('writes its own version and sorts its keys', () => {
    const record = encodeRecord(new Map([['z', observe(undefined, scored(1))], ['a', observe(undefined, scored(0))]]));
    expect(record.recordVersion).toBe(HOST_RECORD_VERSION);
    expect(Object.keys(record.observed)).toEqual(['a', 'z']);
  });

  it('refuses an unknown record version whole', () => {
    expect(decodeRecord({ recordVersion: 2, observed: {} }, ALL)).toEqual({ ok: false, reason: 'version' });
  });

  it('refuses a score outside the unit interval whole', () => {
    const value = {
      recordVersion: 1,
      observed: {
        a: { scored: { score: 1.5, complete: true }, unscored: false, aspects: NO_ASPECTS_OBSERVED },
        b: { unscored: false, aspects: NO_ASPECTS_OBSERVED },
      },
    };
    expect(decodeRecord(value, ALL)).toEqual({ ok: false, reason: 'shape' });
  });

  it('refuses a non-boolean aspect whole', () => {
    const value = {
      recordVersion: 1,
      observed: { a: { unscored: false, aspects: { attempted: 'yes', responded: false, complete: false } } },
    };
    expect(decodeRecord(value, ALL)).toEqual({ ok: false, reason: 'shape' });
  });

  it('refuses an entry carrying a key it does not know', () => {
    const value = { recordVersion: 1, observed: { a: { unscored: false, aspects: NO_ASPECTS_OBSERVED, extra: 1 } } };
    expect(decodeRecord(value, ALL)).toEqual({ ok: false, reason: 'shape' });
  });

  it.each([null, 'record', [], 7, { recordVersion: 1 }, { recordVersion: 1, observed: [] }])(
    'refuses %j as a record',
    (value) => {
      expect(decodeRecord(value, ALL)).toEqual({ ok: false, reason: 'shape' });
    },
  );

  it('decodeRecord ignores unknown widget ids', () => {
    const value = {
      recordVersion: 1,
      observed: {
        kept: { scored: { score: 1, complete: true }, unscored: false, aspects: NO_ASPECTS_OBSERVED },
        gone: { scored: { score: 0, complete: true }, unscored: false, aspects: NO_ASPECTS_OBSERVED },
      },
    };
    const decoded = decodeRecord(value, (id) => id === 'kept');
    expect(decoded.ok).toBe(true);
    expect([...decoded.observed.keys()]).toEqual(['kept']);
  });

  it('never adopts a prototype key as a widget', () => {
    const value = JSON.parse('{"recordVersion":1,"observed":{"__proto__":{"unscored":false,"aspects":{"attempted":true,"responded":true,"complete":true}}}}');
    expect(decodeRecord(value, ALL)).toEqual({ ok: false, reason: 'shape' });
  });
});

describe('observationAfter', () => {
  it('answers the same object for an event that changes nothing', () => {
    const before = observe(undefined, scored(0.5));
    expect(observe(before, { verb: 'item.progress', payload: {} })).toBe(before);
  });

  it('keeps the latest scored payload', () => {
    const after = observe(observe(undefined, scored(0.2, false)), scored(0.8, true));
    expect(after.scored).toEqual({ score: 0.8, complete: true });
  });

  it('latches result.unscored', () => {
    const after = observe(observe(undefined, unscored()), scored(1));
    expect(after.unscored).toBe(true);
    expect(after.scored).toEqual({ score: 1, complete: true });
  });
});

describe('what an entry reports', () => {
  it('a scored leaf reports its score', () => {
    expect(leafResult(observe(undefined, scored(0.5)))).toEqual({
      score: { state: 'scored', value: 0.5 },
      ungradable: false,
    });
  });

  it('an unscored leaf is absent and ungradable', () => {
    expect(leafResult(observe(undefined, unscored()))).toEqual({ score: ABSENT, ungradable: true });
  });

  it('a leaf that sent both is absent and ungradable, as the ledger treats it', () => {
    expect(leafResult(observe(observe(undefined, scored(1)), unscored()))).toEqual({ score: ABSENT, ungradable: true });
  });

  it('a leaf that has said nothing is absent and not ungradable, never zero', () => {
    expect(leafResult(undefined)).toEqual({ score: ABSENT, ungradable: false });
  });

  it('a scored container is never ungradable, whatever its register holds', () => {
    expect(containerResult({ state: 'scored', value: 0.5 }, 1)).toEqual({
      score: { state: 'scored', value: 0.5 },
      ungradable: false,
    });
  });

  it('an absent container is ungradable only when something below sent result.unscored', () => {
    expect(containerResult(ABSENT, 1)).toEqual({ score: ABSENT, ungradable: true });
    expect(containerResult(ABSENT, 0)).toEqual({ score: ABSENT, ungradable: false });
  });

  it('sameResult compares every field', () => {
    const base = { widgetId: 'w', score: ABSENT, ungradable: false, aspects: NO_ASPECTS_OBSERVED };
    expect(sameResult(base, { ...base, aspects: { ...NO_ASPECTS_OBSERVED } })).toBe(true);
    expect(sameResult(base, { ...base, ungradable: true })).toBe(false);
    expect(sameResult(base, { ...base, score: { state: 'scored', value: 0 } })).toBe(false);
    expect(sameResult(base, { ...base, aspects: { ...NO_ASPECTS_OBSERVED, attempted: true } })).toBe(false);
    expect(sameResult(undefined, base)).toBe(false);
  });
});

describe('replaying a record rebuilds the live ledger', () => {
  const POLICIES = ['mean', 'all-or-nothing', 'best-of'];
  const UNATTEMPTED = ['exclude-from-denominator', 'count-as-zero'];

  // A re-score, a child that finished with no score, a defective child that sent both kinds,
  // and a child that never spoke — every way an observation can differ from "the last event".
  const SEQUENCE = [
    ['a', scored(0.3, false)],
    ['a', scored(0.9, true)],
    ['b', unscored()],
    ['c', scored(1)],
    ['c', unscored()],
  ];

  function declare(ledger, container, children, aggregationPolicy, unattemptedChildPolicy) {
    ledger.declare({ containerWidgetId: container, childWidgetIds: children, aggregationPolicy, unattemptedChildPolicy });
  }

  function replay(ledger, observed, parentOf) {
    for (const [widgetId, observation] of observed) {
      for (const event of replayEvents(observation)) {
        ledger.record({ containerWidgetId: parentOf(widgetId), childWidgetId: widgetId, event });
      }
    }
  }

  for (const aggregationPolicy of POLICIES) {
    for (const unattemptedChildPolicy of UNATTEMPTED) {
      it(`${aggregationPolicy} with ${unattemptedChildPolicy}`, () => {
        const live = createAggregateLedger();
        declare(live, 'box', ['a', 'b', 'c', 'd'], aggregationPolicy, unattemptedChildPolicy);
        /** @type {Map<string, object>} */
        const observed = new Map();
        for (const [childWidgetId, event] of SEQUENCE) {
          live.record({ containerWidgetId: 'box', childWidgetId, event });
          observed.set(childWidgetId, observe(observed.get(childWidgetId), event));
        }

        const replayed = createAggregateLedger();
        declare(replayed, 'box', ['a', 'b', 'c', 'd'], aggregationPolicy, unattemptedChildPolicy);
        const decoded = decodeRecord(JSON.parse(JSON.stringify(encodeRecord(observed))), ALL);
        replay(replayed, decoded.observed, () => 'box');

        expect(replayed.aggregate('box')).toEqual(live.aggregate('box'));
        expect(replayed.ungradableCount('box')).toBe(live.ungradableCount('box'));
      });

      it(`${aggregationPolicy} with ${unattemptedChildPolicy}, nested`, () => {
        const build = () => {
          const ledger = createAggregateLedger();
          declare(ledger, 'outer', ['inner', 'x'], aggregationPolicy, unattemptedChildPolicy);
          declare(ledger, 'inner', ['a', 'b'], 'mean', unattemptedChildPolicy);
          return ledger;
        };
        const parentOf = (id) => (id === 'x' ? 'outer' : 'inner');
        const lift = (ledger) =>
          ledger.recordAggregate({ containerWidgetId: 'outer', childWidgetId: 'inner', aggregate: ledger.aggregate('inner') });

        const live = build();
        /** @type {Map<string, object>} */
        const observed = new Map();
        for (const [id, event] of [['a', scored(0.4)], ['x', scored(1)], ['b', unscored()], ['a', scored(0.6)]]) {
          live.record({ containerWidgetId: parentOf(id), childWidgetId: id, event });
          lift(live);
          observed.set(id, observe(observed.get(id), event));
        }

        const replayed = build();
        replay(replayed, decodeRecord(encodeRecord(observed), ALL).observed, parentOf);
        lift(replayed);

        expect(replayed.aggregate('outer')).toEqual(live.aggregate('outer'));
        expect(replayed.aggregate('inner')).toEqual(live.aggregate('inner'));
      });
    }
  }
});
