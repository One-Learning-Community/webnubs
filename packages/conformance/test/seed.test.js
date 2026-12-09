// The seed is the whole reason the uncooperative host is usable, so the seed is
// tested directly rather than only through the suite.
//
// CHANNEL-022's second obligation is that a run reports the seed it drew from and
// accepts that seed back. Both halves are worthless if the derivation is not
// actually reproducible, and a derivation is exactly the kind of thing that looks
// reproducible in a three-line manual check and is not — because the failure mode
// (Pitfall 11) is about three engines sharing one stream, which no single-process
// smoke test can see. So the properties are asserted here, on the pure functions,
// where a violation is a failing test rather than a bug report from a third party
// whose seed did not reproduce.
//
// THE LAST DESCRIBE BLOCK MATTERS MORE THAN IT LOOKS. Every other assertion in this
// file is about determinism, and a generator that always chose `delay` would be
// perfectly deterministic and would grade nothing at all. The anti-vacuity control
// is what falsifies that host.
//
// This spec lives in `test/` (singular). `packages/conformance/tests/` is the
// Playwright directory, and the root `vitest.config.ts` node project includes
// `packages/*/test/**/*.test.{js,ts}`. Nothing here needs a browser: the property
// under test is the generator and the derivation, not the services.

import { describe, expect, it } from 'vitest';

import {
  HOSTILE_BEHAVIOURS,
  createHostileHost,
  deriveSeed,
  mulberry32,
} from '../src/host/hostile-host.js';

/** The three engines the suite runs. The fan-out axis Pitfall 11 is about. */
const ENGINES = ['chromium', 'firefox', 'webkit'];

/**
 * A host with the shape the decorator expects and nothing more.
 *
 * Built here rather than imported from `minimal-host.js` on purpose. The property
 * under test is the generator and the derivation; binding this file to the real
 * host would make it fail for reasons that have nothing to do with either, and
 * would couple a pure-arithmetic spec to a module two other plans are editing.
 *
 * @returns {object}
 */
function stubHost() {
  const records = { stateReads: [], stateWrites: [], events: [], announcements: [] };
  return {
    records,
    services: {
      async readState(scope) {
        records.stateReads.push({ scope, found: false });
        return { ok: true, found: false, value: undefined };
      },
      async writeState(scope, value) {
        records.stateWrites.push({ scope, value });
        return { ok: true };
      },
      recordEvent(type, payload) {
        records.events.push({ type, payload });
      },
      announce(message) {
        records.announcements.push(message);
      },
    },
    reset() {
      for (const list of Object.values(records)) list.length = 0;
    },
  };
}

/**
 * Call a hostile host `count` times and return the behaviours it drew.
 *
 * Nothing is awaited. One of the three behaviours is a promise that never settles by
 * design, so awaiting would hang the run — and the draw is recorded synchronously at
 * call time, which is what makes the sequence readable without waiting for anything.
 *
 * @param {object} hostile
 * @param {number} count
 * @returns {string[]}
 */
function behaviourSequence(hostile, count) {
  for (let index = 0; index < count; index += 1) {
    void hostile.services.readState({ contentInstanceId: 'c', widgetId: 'w' });
  }
  return hostile.records.hostileDraws.map((entry) => entry.behaviour);
}

/**
 * A hostile host over a fresh stub, with everything but the varied axis held fixed.
 *
 * @param {{seed?: string|number, engine?: string, requirementId?: string}} [overrides]
 * @returns {object}
 */
function hostileHost(overrides = {}) {
  return createHostileHost({
    host: stubHost(),
    seed: 'run-1',
    engine: 'chromium',
    requirementId: 'CHANNEL-021',
    ...overrides,
  });
}

describe('the generator replays from its seed', () => {
  it('produces the identical ten values from two generators built on one seed', () => {
    const first = mulberry32(12345);
    const second = mulberry32(12345);

    const firstTen = Array.from({ length: 10 }, () => first());
    const secondTen = Array.from({ length: 10 }, () => second());

    expect(firstTen).toEqual(secondTen);
  });

  it('diverges within the first ten draws for two different seeds', () => {
    const first = mulberry32(12345);
    const second = mulberry32(12346);

    const firstTen = Array.from({ length: 10 }, () => first());
    const secondTen = Array.from({ length: 10 }, () => second());

    expect(firstTen).not.toEqual(secondTen);
  });

  it('draws in the half-open interval from zero to one', () => {
    // The half-open part is load-bearing rather than pedantic: a draw of exactly 1
    // scaled across a three-member set would index past the end of the array and
    // select `undefined` as a behaviour — a case that appears roughly never and
    // would be reported as a host that did nothing at all.
    const next = mulberry32(0xdecafbad);

    for (let index = 0; index < 1000; index += 1) {
      const value = next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('the stream derivation is a pure function of its three inputs', () => {
  it('is stable across calls', () => {
    expect(deriveSeed('run-1', 'chromium', 'CHANNEL-021')).toBe(
      deriveSeed('run-1', 'chromium', 'CHANNEL-021'),
    );
  });

  it('gives each of the three engines its own stream', () => {
    // Pitfall 11 stated as an assertion. Three engines consuming one stream is how
    // a reported seed reproduces nothing, and the defect is invisible in a
    // single-engine run.
    const seeds = new Set(ENGINES.map((engine) => deriveSeed('run-1', engine, 'CHANNEL-021')));

    expect(seeds.size).toBe(3);
  });

  it('gives each requirement its own stream', () => {
    expect(deriveSeed('run-1', 'chromium', 'CHANNEL-021')).not.toBe(
      deriveSeed('run-1', 'chromium', 'CHANNEL-022'),
    );
  });

  it('gives each run seed its own stream', () => {
    expect(deriveSeed('run-1', 'chromium', 'CHANNEL-021')).not.toBe(
      deriveSeed('run-2', 'chromium', 'CHANNEL-021'),
    );
  });

  it('returns an unsigned 32-bit integer', () => {
    // `mulberry32` coerces with `>>>`, so a negative or fractional value here would
    // not throw — it would silently alias two derivations onto one stream.
    for (const engine of ENGINES) {
      const derived = deriveSeed('run-1', engine, 'CHANNEL-021');
      expect(Number.isInteger(derived)).toBe(true);
      expect(derived).toBeGreaterThanOrEqual(0);
      expect(derived).toBeLessThanOrEqual(0xffffffff);
    }
  });

  it('does not let a separator inside one input impersonate the next', () => {
    // A colon would have made these two the same stream. They are two different
    // consumers and must never share one.
    expect(deriveSeed('run-1', 'chromium:CHANNEL', '021')).not.toBe(
      deriveSeed('run-1', 'chromium', 'CHANNEL:021'),
    );
  });
});

describe('the uncooperative host replays from the run seed', () => {
  it('produces the identical behaviour sequence twice over twenty calls', () => {
    const first = behaviourSequence(hostileHost(), 20);
    const second = behaviourSequence(hostileHost(), 20);

    expect(first).toHaveLength(20);
    expect(first).toEqual(second);
  });

  it('produces a different behaviour sequence on a different engine', () => {
    const chromium = behaviourSequence(hostileHost({ engine: 'chromium' }), 20);
    const firefox = behaviourSequence(hostileHost({ engine: 'firefox' }), 20);

    expect(chromium).not.toEqual(firefox);
  });

  it('produces a different behaviour sequence for a different run seed', () => {
    const one = behaviourSequence(hostileHost({ seed: 'run-1' }), 20);
    const two = behaviourSequence(hostileHost({ seed: 'run-2' }), 20);

    expect(one).not.toEqual(two);
  });

  it('names the service and the draw order on every recorded behaviour', () => {
    // A seed reproduces the run; the record is what makes a single failure readable
    // without reproducing it. A report that cannot say which call got which
    // behaviour sends the reader back to the seed for something the report had.
    const hostile = hostileHost();
    behaviourSequence(hostile, 5);

    expect(hostile.records.hostileDraws).toHaveLength(5);
    hostile.records.hostileDraws.forEach((entry, index) => {
      expect(entry.sequence).toBe(index);
      expect(entry.service).toBe('readState');
      expect(HOSTILE_BEHAVIOURS).toContain(entry.behaviour);
    });
  });

  it('leaves the fire-and-forget services unable to be awaited', () => {
    // CHANNEL-017. Under this host in particular: a widget that awaited a promise
    // from `announce` would hang, and LIFECYCLE-021/022 exist to make that
    // impossible rather than merely inadvisable.
    const hostile = hostileHost();

    expect(hostile.services.recordEvent('answered', { correct: true })).toBeUndefined();
    expect(hostile.services.announce('Correct')).toBeUndefined();
  });

  it('does not let telemetry volume shift the state-call stream', () => {
    // The reason the two fire-and-forget services draw nothing. A widget's event
    // count is not stable between runs and is not required to be; if it moved the
    // stream, the printed seed would replay a different run for anyone whose widget
    // emitted one more event than it did last time.
    const quiet = hostileHost();
    const chatty = hostileHost();

    for (let index = 0; index < 10; index += 1) {
      void quiet.services.readState({ contentInstanceId: 'c', widgetId: 'w' });
      chatty.services.recordEvent('interacted', { index });
      chatty.services.announce(`step ${index}`);
      void chatty.services.readState({ contentInstanceId: 'c', widgetId: 'w' });
    }

    expect(chatty.records.hostileDraws.map((entry) => entry.behaviour)).toEqual(
      quiet.records.hostileDraws.map((entry) => entry.behaviour),
    );
  });

  it('bounds a drawn delay by the ceiling it was given', () => {
    const hostile = hostileHost({ maxDelayMs: 40 });
    behaviourSequence(hostile, 300);

    const delays = hostile.records.hostileDraws.filter((entry) => entry.behaviour === 'delay');

    expect(delays.length).toBeGreaterThan(0);
    for (const entry of delays) {
      expect(entry.delayMs).toBeGreaterThanOrEqual(0);
      expect(entry.delayMs).toBeLessThanOrEqual(40);
    }
  });

  it('discards the draw log on reset', () => {
    const hostile = hostileHost();
    behaviourSequence(hostile, 5);

    hostile.reset();

    expect(hostile.records.hostileDraws).toHaveLength(0);
  });
});

describe('the uncooperative host is uncooperative in all three ways', () => {
  it('produces every member of the closed set over a few hundred draws', () => {
    // THE ANTI-VACUITY CONTROL. Every assertion above is about determinism, and a
    // host that always chose `delay` would satisfy all of them while grading
    // nothing: a widget that depends on a call resolving at all would pass, because
    // it would always resolve. The threat model names exactly
    // that host, and this is the only thing in the file that can see it.
    //
    // The floor bounds the GENERATOR, not the widget. It is not a sample-size claim
    // about how many draws constitute evidence that a widget survives an
    // uncooperative host — no such claim is made anywhere in this plan, and the
    // residual risk is written down in the plan's flagged assumption rather than
    // dissolved by a larger number here.
    const observed = new Set(behaviourSequence(hostileHost(), 300));

    expect([...observed].sort()).toEqual([...HOSTILE_BEHAVIOURS].sort());
  });

  it('produces every member on each of the three engines', () => {
    // A generator that collapsed to one behaviour on one engine's derived stream
    // would leave that engine grading nothing while the other two looked healthy —
    // and the run would still be perfectly reproducible.
    for (const engine of ENGINES) {
      const observed = new Set(behaviourSequence(hostileHost({ engine }), 300));

      expect([...observed].sort()).toEqual([...HOSTILE_BEHAVIOURS].sort());
    }
  });
});
