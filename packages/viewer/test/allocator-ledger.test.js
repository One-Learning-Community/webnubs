// The allocation ledger, and the assertion that keeps it honest.
//
// The centrepiece here is the anti-drift equation, which is the thing
// that has to be asserted:
//
//     sum(ledger bytes) + hostBookkeepingBytes === measureStateBytes(everything actually
//                                                 serialised).bytes
//
// WITHOUT IT THE LEDGER DRIFTS AND NOBODY FINDS OUT. Every other property of an allocator
// announces its own failure — a refused write is visible immediately, a wrong boundary
// fails a test. A ledger that has quietly stopped matching the store fails nothing at all
// until an incident, which is the one moment somebody is reading it and the one moment it
// has to be true. The three ways it drifts are all here: a rejected write recorded as
// though it had been committed, a teardown that leaves an entry behind, and a second
// write that accumulates where the store replaces.
//
// THE EQUATION IS ONLY EVIDENCE IF THE TWO SIDES ARE COMPUTED INDEPENDENTLY, so the
// fixture below is built so that they are. The left side is the running total the
// allocator maintains one `commit` at a time and never re-derives. The right side is
// measured from the store's actual contents at the moment of the assertion, by the shared
// measurement function, over a string the store assembled. Nothing on the right consults
// the ledger, and if either side were derived from the other the equation would be a
// tautology that passes through every one of the manufactured breaks below.
//
// The payloads carry non-ASCII deliberately. A ledger that had drifted into counting
// characters would satisfy the equation exactly on pure-ASCII fixtures and nowhere else,
// which is the STATE-009 failure passing a test built to catch it.
//
// -- THE EQUATION WAS ONLY EVER CHECKED AGAINST A FAKE STORE, AND THAT WAS THE HOLE --
//
// Everything above this line ran against `createStore` below: a fixture that declares its own
// framing, correctly, because the test wrote both halves. It proved the allocator's arithmetic
// is internally consistent. It could not prove the thing the equation is FOR, which is that
// the ledger matches a store this repository actually ships — and it did not, because no
// application supplied `hostBookkeepingBytes` at all. Against the real
// `@webnubs/telemetry-scorm12` pair the left side was short by exactly the adapter's framing,
// every time, and nothing was red.
//
// The last block in this file closes that. It drives the real adapter through the real
// `createHostServices` and checks the same equation against what the adapter would actually
// serialise. That is why a telemetry package appears in a viewer test: the fact under test is
// a relationship between them, and a version of this file that imported only the viewer can
// assert only that the viewer agrees with itself — which is what was true the whole time this
// defect was live. `packages/viewer/test/host-state-bytes.test.js` crosses the same edge for
// the same reason and `pnpm gate:boundary-depcruise` passes on both.

import { measureStateBytes } from '@webnubs/protocol-types/state';
import { describe, expect, it } from 'vitest';

import { createScorm12Adapter } from '../../telemetry-scorm12/src/index.js';
import { serialiseState } from '../../telemetry-scorm12/src/suspend.js';
import { createAllocator } from '../src/allocator.js';
import { createContextTable } from '../src/context.js';
import { createHostServices } from '../src/host.js';

/**
 * A store that assembles the whole attempt the way an adapter would.
 *
 * Concatenation rather than a JSON object, and the reason is the independence above: over
 * a concatenation the encoded length of the whole is exactly the sum of the encoded
 * lengths of the parts, so `hostBookkeepingBytes` is the framing string and nothing else.
 * A JSON envelope would fold the per-key quoting into the total, which is real and which
 * a real adapter must declare — but it would also mean the test computed its bookkeeping
 * figure by subtracting the parts from the whole, and a figure derived that way makes the
 * equation true by construction and therefore proves nothing.
 *
 * @param {string} framing The host's own bookkeeping, as a string it really stores.
 */
function createStore(framing) {
  /** @type {Map<string, string>} */
  const stored = new Map();

  return {
    /** What the host's own overhead measures, computed from the host's own string. */
    bookkeepingBytes: measureStateBytes(framing).bytes,

    /** @param {string} widgetId @param {string} serialised */
    write(widgetId, serialised) {
      stored.set(widgetId, serialised);
    },

    /** @param {string} widgetId */
    drop(widgetId) {
      stored.delete(widgetId);
    },

    /** Everything the store is actually holding, as one payload. */
    serialiseAll() {
      return framing + [...stored.values()].join('');
    },
  };
}

/** A payload of a chosen encoded size. `é` is two bytes, so odd sizes are reachable too. */
function payloadOfBytes(bytes) {
  const twos = Math.floor(bytes / 2);
  const value = 'é'.repeat(twos) + (bytes % 2 === 1 ? 'a' : '');
  // Asserted rather than assumed: a fixture that produced the wrong size would make every
  // boundary case below test a boundary that is not the one named.
  if (measureStateBytes(value).bytes !== bytes) {
    throw new Error(
      `fixture error: asked for ${bytes} bytes, produced ${measureStateBytes(value).bytes}`,
    );
  }
  return value;
}

const PROVISIONAL = 'default-provisional';
const DECLARED = 'operator-declared';

describe('allocator-ledger', () => {
  describe('the anti-drift equation', () => {
    it('holds across commits, a replacement, a refusal and a teardown', () => {
      const store = createStore('wn1|');
      const allocator = createAllocator({
        capacityBytes: 512,
        capacityProvenance: PROVISIONAL,
        hostBookkeepingBytes: store.bookkeepingBytes,
      });

      /** The one place both sides meet, and neither side is computed from the other. */
      const assertNoDrift = (what) => {
        const fromTheLedger = allocator.committedBytes() + store.bookkeepingBytes;
        const fromTheStore = measureStateBytes(store.serialiseAll()).bytes;
        expect(
          fromTheLedger,
          `THE LEDGER HAS DRIFTED after ${what}. It reports ${fromTheLedger} encoded bytes ` +
            `while the store actually holds ${fromTheStore}. The operator diagnostic ` +
            'STATE-018 requires is built from this number, and it is only ever read during ' +
            'an incident — so a ledger that is wrong is a diagnostic that is fiction at the ' +
            'one moment somebody believes it.',
        ).toBe(fromTheStore);
      };

      const commitWrite = (widgetId, serialised, title) => {
        const decision = allocator.admit(widgetId, serialised);
        expect(decision.admitted).toBe(true);
        store.write(widgetId, serialised);
        allocator.commit(widgetId, decision, title);
      };

      assertNoDrift('an empty attempt');

      commitWrite('q1', payloadOfBytes(60), 'Photosynthesis check');
      assertNoDrift('one commit');

      commitWrite('q2', payloadOfBytes(120), 'Cell division');
      assertNoDrift('two commits');

      // A REPLACEMENT, NOT AN ADDITION. The store replaces, so the ledger must too — and
      // this is the drift that grows the longer a learner works, which is precisely when
      // the refusal it causes is least explicable.
      commitWrite('q1', payloadOfBytes(200), 'Photosynthesis check');
      assertNoDrift('a widget writing a second time');
      expect(allocator.committedBytes()).toBe(320);

      // A REFUSAL CHANGES NOTHING. Nothing is written to the store and nothing enters the
      // ledger, so both sides of the equation are untouched.
      const refused = allocator.admit('q3', payloadOfBytes(400));
      expect(refused.admitted).toBe(false);
      assertNoDrift('a refused write');
      expect(allocator.committedBytes()).toBe(320);

      // TEARDOWN FREES THE SPACE ON BOTH SIDES.
      store.drop('q2');
      expect(allocator.release('q2')).toBe(true);
      assertNoDrift('a teardown');
      expect(allocator.committedBytes()).toBe(200);
    });

    it('would notice: a ledger entry with nothing behind it breaks the equation', () => {
      // The anti-vacuity for the assertion above. An equation between two numbers is only
      // evidence if unequal numbers are reachable, and the cheapest way to show that is to
      // commit a write to the ledger without writing it to the store — which is exactly
      // the shape of every drift the header lists.
      const store = createStore('wn1|');
      const allocator = createAllocator({
        capacityBytes: 512,
        capacityProvenance: PROVISIONAL,
        hostBookkeepingBytes: store.bookkeepingBytes,
      });

      const serialised = payloadOfBytes(60);
      const decision = allocator.admit('q1', serialised);
      allocator.commit('q1', decision, 'Photosynthesis check');
      // The store is deliberately NOT written.

      expect(allocator.committedBytes() + store.bookkeepingBytes).not.toBe(
        measureStateBytes(store.serialiseAll()).bytes,
      );
    });

    it('counts encoded bytes and not characters, on a payload where the two differ', () => {
      // STATE-008/009 at the ledger rather than only at the adapter. Sixty encoded bytes
      // of two-byte characters is thirty characters; a ledger counting `.length` would
      // report half and the equation would fail — which is what makes this a check rather
      // than a restatement of the fixture.
      const serialised = payloadOfBytes(60);
      expect(serialised.length).toBe(30);
      expect(measureStateBytes(serialised).bytes).toBe(60);
    });
  });

  describe('the budget boundary, on both sides and at it', () => {
    // The preconditions are stated rather than implied: an empty ledger and no host
    // bookkeeping is the only configuration in which "a payload at the capacity is
    // accepted" is a fact about the payload alone. Under STATE-012 the budget is a
    // whole-attempt total, so with anything else stored the boundary moves — which the
    // last case in this block asserts, because a boundary that did not move would mean
    // the allocator was treating the capacity as a per-widget allowance.
    const atTheEdge = () =>
      createAllocator({ capacityBytes: 128, capacityProvenance: PROVISIONAL });

    it('accepts a payload of exactly the declared capacity', () => {
      const decision = atTheEdge().admit('q1', payloadOfBytes(128));
      expect(decision.admitted).toBe(true);
      expect(decision.attemptTotalBytes).toBe(128);
      expect(decision.shortfallBytes).toBe(0);
    });

    it('refuses a payload one encoded byte over it', () => {
      const decision = atTheEdge().admit('q1', payloadOfBytes(129));
      expect(decision.admitted).toBe(false);
      expect(decision.shortfallBytes).toBe(1);
    });

    it('accepts a payload one encoded byte under it', () => {
      expect(atTheEdge().admit('q1', payloadOfBytes(127)).admitted).toBe(true);
    });

    it('moves the boundary when another widget is already storing (STATE-012)', () => {
      const allocator = atTheEdge();
      const first = allocator.admit('q1', payloadOfBytes(100));
      allocator.commit('q1', first, 'First');

      // 28 bytes is exactly what is left. One more is not.
      expect(allocator.admit('q2', payloadOfBytes(28)).admitted).toBe(true);
      expect(allocator.admit('q2', payloadOfBytes(29)).admitted).toBe(false);
      // And the same 128-byte payload that was admitted against an empty attempt is now
      // refused — the capacity is a shared total, not an allowance each widget gets.
      expect(allocator.admit('q2', payloadOfBytes(128)).admitted).toBe(false);
    });

    it('counts the host’s own bookkeeping against the same total (STATE-012)', () => {
      const allocator = createAllocator({
        capacityBytes: 128,
        capacityProvenance: PROVISIONAL,
        hostBookkeepingBytes: 8,
      });
      expect(allocator.admit('q1', payloadOfBytes(120)).admitted).toBe(true);
      expect(allocator.admit('q1', payloadOfBytes(121)).admitted).toBe(false);
    });

    it('does not count a widget’s own previous bytes against its replacement', () => {
      const allocator = atTheEdge();
      const first = allocator.admit('q1', payloadOfBytes(100));
      allocator.commit('q1', first, 'First');

      // A widget rewriting its own state replaces it. Counting the old bytes would refuse
      // writes that fit, and would refuse more of them the longer the learner worked.
      expect(allocator.admit('q1', payloadOfBytes(128)).admitted).toBe(true);
    });
  });

  describe('the ledger’s update rules', () => {
    const build = () => createAllocator({ capacityBytes: 512, capacityProvenance: PROVISIONAL });

    it('has no entry point a refused write could arrive through', () => {
      const allocator = build();
      const refused = allocator.admit('q1', payloadOfBytes(600));
      expect(refused.admitted).toBe(false);

      // STATE-017: a write that cannot be committed in full is not committed at all. The
      // ledger does not merely decline to record it — there is no call that would.
      expect(() => allocator.commit('q1', refused, 'Too big')).toThrow(/not committed at all/);
      expect(allocator.ledger()).toEqual([]);
      expect(allocator.committedBytes()).toBe(0);
    });

    it('refuses a decision committed against a different widget', () => {
      const allocator = build();
      const decision = allocator.admit('q1', payloadOfBytes(40));
      expect(() => allocator.commit('q2', decision, 'Second')).toThrow(/attribute/);
      expect(allocator.ledger()).toEqual([]);
    });

    it('replaces rather than accumulates on a second committed write', () => {
      const allocator = build();
      const first = allocator.admit('q1', payloadOfBytes(40));
      allocator.commit('q1', first, 'First');
      const second = allocator.admit('q1', payloadOfBytes(90));
      allocator.commit('q1', second, 'First');

      expect(allocator.ledger()).toHaveLength(1);
      expect(allocator.committedBytes()).toBe(90);
    });

    it('removes the entry on teardown and says whether there was one', () => {
      const allocator = build();
      const decision = allocator.admit('q1', payloadOfBytes(40));
      allocator.commit('q1', decision, 'First');

      expect(allocator.release('q1')).toBe(true);
      expect(allocator.ledger()).toEqual([]);
      expect(allocator.release('q1')).toBe(false);
    });

    it('is keyed by a Map, so an authored widgetId cannot be a property hit', () => {
      // A `widgetId` arrives in the content envelope, which is data from outside this
      // process. On an object, `__proto__` resolves to something for free.
      const allocator = build();
      const decision = allocator.admit('__proto__', payloadOfBytes(40));
      allocator.commit('__proto__', decision, 'Hostile');

      expect(allocator.ledger()).toEqual([{ widgetId: '__proto__', title: 'Hostile', bytes: 40 }]);
      expect(Object.prototype).not.toHaveProperty('bytes');
    });
  });

  describe('the operator report (STATE-018)', () => {
    const populated = (provenance) => {
      const allocator = createAllocator({
        capacityBytes: 512,
        capacityProvenance: provenance,
        hostBookkeepingBytes: 12,
      });
      for (const [widgetId, bytes, title] of [
        ['q1', 40, 'Photosynthesis check'],
        ['q2', 300, 'Cell division'],
        ['q3', 120, null],
      ]) {
        const decision = allocator.admit(widgetId, payloadOfBytes(bytes));
        allocator.commit(widgetId, decision, title);
      }
      return allocator;
    };

    it('sorts the whole ledger descending, so the first row is the actual cause', () => {
      const report = populated(PROVISIONAL).report();
      expect(report.ledger.map((row) => row.widgetId)).toEqual(['q2', 'q3', 'q1']);
      expect(report.ledger.map((row) => row.bytes)).toEqual([300, 120, 40]);
    });

    it('carries the authored titles, and null where the envelope declared none', () => {
      const report = populated(PROVISIONAL).report();
      expect(report.ledger.map((row) => row.title)).toEqual([
        'Cell division',
        null,
        'Photosynthesis check',
      ]);
    });

    it('names the rejected write’s size, the capacity and the bookkeeping figure', () => {
      const allocator = populated(PROVISIONAL);
      const rejection = allocator.admit('q4', payloadOfBytes(100));
      expect(rejection.admitted).toBe(false);

      const report = allocator.report(rejection);
      expect(report.rejectedWrite).toEqual({
        widgetId: 'q4',
        bytes: 100,
        attemptTotalBytes: 572,
        shortfallBytes: 60,
      });
      expect(report.capacityBytes).toBe(512);
      expect(report.hostBookkeepingBytes).toBe(12);
      expect(report.committedBytes).toBe(460);
    });

    it('distinguishes a defaulted capacity from an operator-declared one', () => {
      // The provenance is what tells an administrator whether they are looking at a real
      // limit or a conservative number nobody has verified against a platform. Two
      // refusals that read identically without it call for opposite responses.
      expect(populated(PROVISIONAL).report().capacityProvenance).toBe('default-provisional');
      expect(populated(DECLARED).report().capacityProvenance).toBe('operator-declared');
    });

    it('carries the provenance even when the two capacities are the same number', () => {
      const defaulted = createAllocator({ capacityBytes: 4_096, capacityProvenance: PROVISIONAL });
      const declared = createAllocator({ capacityBytes: 4_096, capacityProvenance: DECLARED });
      expect(defaulted.report().capacityBytes).toBe(declared.report().capacityBytes);
      expect(defaulted.report().capacityProvenance).not.toBe(declared.report().capacityProvenance);
    });

    it('reports no rejection when it is read for its own sake', () => {
      expect(populated(PROVISIONAL).report().rejectedWrite).toBeNull();
    });
  });

  describe('the viewer holds no budget of its own', () => {
    it('refuses to be built without a capacity', () => {
      // Resolution 1 part 1: there is no default here, because a default is a constant,
      // and a constant is what STATE-011 compliance would then depend on nobody clamping
      // to. The absence is the mechanism.
      expect(() => createAllocator({ capacityProvenance: PROVISIONAL })).toThrow(TypeError);
      expect(() => createAllocator({ capacityBytes: 0, capacityProvenance: PROVISIONAL })).toThrow(
        TypeError,
      );
    });

    it('refuses to be built without the capacity’s provenance', () => {
      expect(() => createAllocator({ capacityBytes: 512 })).toThrow(TypeError);
      expect(() => createAllocator({ capacityBytes: 512, capacityProvenance: '' })).toThrow(
        TypeError,
      );
    });

    it('carries through whatever provenance label the adapter declared', () => {
      // The viewer does not enumerate the values. Listing them would mean the viewer knew
      // which adapters exist, and a third-party adapter's label would then be refused by
      // a viewer that had no business having an opinion about it.
      const allocator = createAllocator({
        capacityBytes: 512,
        capacityProvenance: 'measured-against-platform-2026',
      });
      expect(allocator.report().capacityProvenance).toBe('measured-against-platform-2026');
    });

    it('uses the declared capacity as the measurement budget, not a number of its own', () => {
      const small = createAllocator({ capacityBytes: 64, capacityProvenance: PROVISIONAL });
      const large = createAllocator({ capacityBytes: 12_288, capacityProvenance: DECLARED });
      const payload = payloadOfBytes(9_000);

      // The same payload, refused under one declared capacity and admitted under another.
      // This is Resolution 1's operator remedy at the viewer tier: raising the number is a
      // configuration change and never a code change.
      expect(small.admit('q1', payload).admitted).toBe(false);
      expect(large.admit('q1', payload).admitted).toBe(true);
      expect(small.admit('q1', payload).capacityBytes).toBe(64);
      expect(large.admit('q1', payload).capacityBytes).toBe(12_288);
    });
  });

  describe('nothing here can shorten a payload', () => {
    it('returns no string field from an admission or a report', () => {
      // The structural half of STATE-016/017. `measureStateBytes` exposes no string field
      // precisely so the "make it fit" affordance does not exist; this module must not be
      // the place one reappears, and a behavioural test cannot show that an affordance is
      // absent — only that it was not used this time.
      const allocator = createAllocator({ capacityBytes: 64, capacityProvenance: PROVISIONAL });
      const refused = allocator.admit('q1', payloadOfBytes(200));

      for (const value of Object.values(refused)) {
        expect(typeof value === 'string' ? value : '').not.toContain('é');
      }
      expect(Object.keys(refused).filter((key) => typeof refused[key] === 'string')).toEqual([
        'widgetId',
        'capacityProvenance',
      ]);
    });
  });

  describe('the callable bookkeeping seam (D-B1)', () => {
    // WHY A CALLABLE AND NOT A NUMBER. The framing an adapter adds is a function of which
    // widgets are present and how long their identifiers are, and `ENVELOPE-007` bounds
    // neither — so no constant is correct for every conformant attempt. A static number on the
    // adapter would be the hardcoded allowance in adapter clothing.

    it('calls the adapter with the entries the record would hold if this write committed', () => {
      /** @type {Array<ReadonlyArray<{widgetId: string, bytes: number}>>} */
      const asked = [];
      const allocator = createAllocator({
        capacityBytes: 512,
        capacityProvenance: PROVISIONAL,
        hostBookkeepingBytes: (entries) => {
          asked.push(entries.map((entry) => ({ ...entry })));
          return 0;
        },
      });

      /**
       * The last set the adapter was asked about, as a SET rather than a sequence.
       *
       * ORDER IS DELIBERATELY NOT ASSERTED, AND ITS ABSENCE IS THE CONTRACT. What an adapter
       * is entitled to know is WHICH entries the record would hold and how large each is; the
       * order they arrive in is an artefact of how the allocator happens to walk its ledger.
       * Pinning it here would invite an adapter to depend on it — and this store sorts its
       * keys on the way out anyway, so an order-dependent adapter would be wrong about the
       * very record it was measuring.
       */
      const lastAsked = () =>
        [...asked.at(-1)].sort((a, b) => (a.widgetId < b.widgetId ? -1 : 1));

      const first = allocator.admit('q1', payloadOfBytes(40));
      expect(lastAsked()).toEqual([{ widgetId: 'q1', bytes: 40 }]);
      allocator.commit('q1', first, 'First');

      // THE CANDIDATE IS INCLUDED. The record being measured is the one that WOULD exist, not
      // the one that does — an adapter asked about the current set would omit the very entry
      // whose framing the write is about to add, and the allocator would admit a write that
      // does not fit by exactly one key's worth.
      const second = allocator.admit('q2', payloadOfBytes(60));
      expect(lastAsked()).toEqual([
        { widgetId: 'q1', bytes: 40 },
        { widgetId: 'q2', bytes: 60 },
      ]);
      allocator.commit('q2', second, 'Second');

      // A SECOND WRITE REPLACES. The candidate's own previous entry is not also present, for
      // the same reason `committedExcept` exists: the store replaces, so a record carrying
      // both would be a record that never exists. The candidate's bytes are the NEW ones.
      allocator.admit('q1', payloadOfBytes(200));
      expect(lastAsked()).toEqual([
        { widgetId: 'q1', bytes: 200 },
        { widgetId: 'q2', bytes: 60 },
      ]);
      expect(asked.at(-1)).toHaveLength(2);

      // A RELEASED WIDGET IS ABSENT. Its entry is gone from the store, so its key is gone
      // from the framing, and a ledger that kept it would refuse writes against free space.
      expect(allocator.release('q2')).toBe(true);
      allocator.admit('q1', payloadOfBytes(40));
      expect(lastAsked()).toEqual([{ widgetId: 'q1', bytes: 40 }]);
    });

    it('uses what the adapter returned as the bookkeeping figure for that decision', () => {
      const allocator = createAllocator({
        capacityBytes: 128,
        capacityProvenance: DECLARED,
        hostBookkeepingBytes: (entries) => 8 * entries.length,
      });

      const one = allocator.admit('q1', payloadOfBytes(120));
      expect(one.hostBookkeepingBytes).toBe(8);
      expect(one.attemptTotalBytes).toBe(128);
      expect(one.admitted).toBe(true);

      expect(allocator.admit('q1', payloadOfBytes(121)).admitted).toBe(false);
    });

    it('still accepts a number, and still defaults to zero', () => {
      // EVERY EXISTING CALL SITE KEEPS WORKING UNCHANGED. The seam is additive; an adapter
      // that declares nothing is still a host that stores nothing of its own, and the
      // admit-then-refuse window is still open for it. That is asserted in
      // `host-state-bytes.test.js` rather than here.
      const numeric = createAllocator({
        capacityBytes: 128,
        capacityProvenance: PROVISIONAL,
        hostBookkeepingBytes: 8,
      });
      expect(numeric.admit('q1', payloadOfBytes(120)).hostBookkeepingBytes).toBe(8);

      const absent = createAllocator({ capacityBytes: 128, capacityProvenance: PROVISIONAL });
      expect(absent.admit('q1', payloadOfBytes(120)).hostBookkeepingBytes).toBe(0);
      expect(absent.report().hostBookkeepingBytes).toBe(0);
    });

    it('reports the figure for the currently committed set, so the report can be checked', () => {
      // `report()` is read WITHOUT a candidate — it is the operator's view of what the store
      // holds right now. Asking the adapter about a hypothetical entry there would make the
      // report describe a record nobody wrote.
      const allocator = createAllocator({
        capacityBytes: 512,
        capacityProvenance: PROVISIONAL,
        hostBookkeepingBytes: (entries) => 10 * entries.length,
      });

      expect(allocator.report().hostBookkeepingBytes).toBe(0);

      const first = allocator.admit('q1', payloadOfBytes(40));
      allocator.commit('q1', first, 'First');
      expect(allocator.report().hostBookkeepingBytes).toBe(10);

      const second = allocator.admit('q2', payloadOfBytes(60));
      allocator.commit('q2', second, 'Second');
      expect(allocator.report().hostBookkeepingBytes).toBe(20);

      allocator.release('q1');
      expect(allocator.report().hostBookkeepingBytes).toBe(10);
    });

    it('refuses a declaration that is not a whole number of bytes, in the same voice', () => {
      const build = (answer) =>
        createAllocator({
          capacityBytes: 128,
          capacityProvenance: PROVISIONAL,
          hostBookkeepingBytes: () => answer,
        });

      // THE GUARD FIRES AT THE ANSWER AND NOT AT CONSTRUCTION, because a callable cannot be
      // checked before it is called. A fractional or negative figure would make the ledger's
      // arithmetic disagree with the store's silently, in the direction that loses work.
      for (const answer of [1.5, -1, Number.NaN, Number.POSITIVE_INFINITY, '8', null, undefined]) {
        expect(() => build(answer).admit('q1', payloadOfBytes(40)), String(answer)).toThrow(
          TypeError,
        );
      }
      expect(() => build(0).admit('q1', payloadOfBytes(40))).not.toThrow();
    });

    it('refuses a hostBookkeepingBytes that is neither a number nor a function', () => {
      for (const supplied of ['8', {}, null, []]) {
        expect(() =>
          createAllocator({
            capacityBytes: 128,
            capacityProvenance: PROVISIONAL,
            hostBookkeepingBytes: supplied,
          }),
        ).toThrow(TypeError);
      }
    });
  });

  describe('the anti-drift equation against the REAL adapter', () => {
    /**
     * The viewer's state path, wired to a real SCORM 1.2 adapter with no platform under it.
     *
     * No platform is the adapter's documented third absence state and a NORMAL mode — the
     * standalone preview, the studio preview and the harness all run this way. The in-memory
     * map IS the store, through the same code path a real one uses, which is what makes this
     * a check against the shipped encoding rather than against a double.
     */
    const CONTENT_INSTANCE = 'course-7-page-3';

    function wire() {
      const adapter = createScorm12Adapter({
        contentInstanceId: CONTENT_INSTANCE,
        findApi: () => null,
        logger: { error: () => {}, warn: () => {}, info: () => {} },
      });

      const allocator = createAllocator({
        capacityBytes: adapter.capacityBytes,
        capacityProvenance: adapter.capacityProvenance,
        // EXACTLY WHAT `createViewer` DOES. The adapter's declaration, carried through
        // uninterpreted — see `packages/viewer/src/index.js`.
        hostBookkeepingBytes: adapter.hostBookkeepingBytes,
      });

      const contextTable = createContextTable();
      const services = createHostServices({
        contextTable,
        allocator,
        announcer: { announce: () => {} },
        adapter,
        sink: () => {},
        onOverBudget: () => {},
        logger: { error: () => {} },
      });

      const mount = (widgetId, title) => {
        const element = {};
        contextTable.register(element, {
          contentInstanceId: CONTENT_INSTANCE,
          widgetId,
          title,
          parent: null,
          position: 0,
        });
        return services.bindFor(element);
      };

      return { adapter, allocator, mount };
    }

    /** The state key the adapter builds, reproduced so the case can assemble the same map. */
    const stateKey = (contentInstanceId, widgetId) =>
      `${contentInstanceId.length}:${contentInstanceId}:${widgetId}`;

    it('the operator report adds up to what the store actually holds (STATE-018)', async () => {
      // THE INVARIANT THIS FILE'S HEADER STATES, AGAINST A STORE THIS REPOSITORY SHIPS.
      // Before the seam was wired the adapter declared nothing, `hostBookkeepingBytes` was 0,
      // and the left side was short by the adapter's framing for every non-empty map — so
      // the operator diagnostic STATE-018 requires was fiction by a knowable amount at the
      // one moment somebody reads it.
      const { allocator, mount } = wire();

      const q1 = mount('q1', 'Photosynthesis check');
      const q2 = mount('q2', 'Cell division');

      // Non-ASCII in the payloads, for the reason the header gives.
      const firstValue = { v: 1, a: ['b'], note: 'a café in Zürich' };
      const secondValue = { v: 1, a: ['a', 'b', 'c'], s: true, r: 0.75 };

      expect(await q1.writeState({ widgetId: 'q1' }, firstValue)).toEqual({ ok: true });
      expect(await q2.writeState({ widgetId: 'q2' }, secondValue)).toEqual({ ok: true });

      const report = allocator.report();

      // The right side is measured from the map the adapter would serialise, by the shared
      // measurement function, over a string the ADAPTER assembled. Nothing on it consults the
      // ledger.
      const stored = serialiseState(
        new Map([
          [stateKey(CONTENT_INSTANCE, 'q1'), firstValue],
          [stateKey(CONTENT_INSTANCE, 'q2'), secondValue],
        ]),
      );

      expect(
        report.committedBytes + report.hostBookkeepingBytes,
        `THE LEDGER HAS DRIFTED FROM THE REAL ADAPTER. The report claims ` +
          `${report.committedBytes} committed plus ${report.hostBookkeepingBytes} of host ` +
          `bookkeeping, while the adapter's own store holds ` +
          `${measureStateBytes(stored).bytes} encoded bytes. This is the equation this file ` +
          `exists for, and until the adapter declared its framing nothing had ever checked ` +
          `it against a store this repository actually ships.`,
      ).toBe(measureStateBytes(stored).bytes);

      // ANTI-VACUITY: the bookkeeping figure is not zero, so the equation is not being
      // satisfied by an adapter that declared nothing.
      expect(report.hostBookkeepingBytes).toBeGreaterThan(0);
    });

    it('still holds after a widget writes a second time and after a teardown', async () => {
      const { allocator, mount } = wire();
      const q1 = mount('q1', 'First');
      const q2 = mount('q2', 'Second');

      const check = (map, what) => {
        const report = allocator.report();
        expect(
          report.committedBytes + report.hostBookkeepingBytes,
          `THE LEDGER HAS DRIFTED after ${what}.`,
        ).toBe(measureStateBytes(serialiseState(map)).bytes);
      };

      check(new Map(), 'an empty attempt');

      const a = { v: 1, a: ['b'] };
      await q1.writeState({ widgetId: 'q1' }, a);
      check(new Map([[stateKey(CONTENT_INSTANCE, 'q1'), a]]), 'one commit');

      const b = { v: 1, a: ['a', 'b', 'c', 'd', 'e'], s: true };
      await q2.writeState({ widgetId: 'q2' }, b);
      check(
        new Map([
          [stateKey(CONTENT_INSTANCE, 'q1'), a],
          [stateKey(CONTENT_INSTANCE, 'q2'), b],
        ]),
        'two commits',
      );

      const replacement = { v: 1, a: ['a', 'b'], s: true, r: 0.5, note: 'rewritten' };
      await q1.writeState({ widgetId: 'q1' }, replacement);
      check(
        new Map([
          [stateKey(CONTENT_INSTANCE, 'q1'), replacement],
          [stateKey(CONTENT_INSTANCE, 'q2'), b],
        ]),
        'a widget writing a second time',
      );

      // TEARDOWN FREES THE SPACE ON BOTH SIDES, INCLUDING THE FRAMING. A released widget's
      // entry is gone from the store, so its quoted key and its separating comma are gone
      // from the framing too — and a bookkeeping figure that kept them would refuse later
      // writes against space that is free.
      const twoEntries = allocator.report().hostBookkeepingBytes;
      expect(allocator.release('q2')).toBe(true);
      const oneEntry = allocator.report().hostBookkeepingBytes;
      expect(oneEntry).toBeLessThan(twoEntries);

      check(new Map([[stateKey(CONTENT_INSTANCE, 'q1'), replacement]]), 'a teardown');
    });
  });
});

// ── THE HOST'S OWN RECORD (the container-result design) ──
//
// The viewer keeps what it observed in one record per content instance, written through the
// adapter's optional record members. STATE-012 already counts "the host's own bookkeeping" in
// the whole-attempt total, so the record is admitted against the same capacity as every
// widget's state — and it is never handed to the adapter's framing callable as an entry,
// because it has no widgetId and must not be confused with one.
describe('allocator host record', () => {
  it('counts a committed host record in every later admission', () => {
    const a = createAllocator({ capacityBytes: 100, capacityProvenance: 'test', hostBookkeepingBytes: 0 });
    a.commitHostRecord(a.admitHostRecord('x'.repeat(60)));
    expect(a.admit('w', 'y'.repeat(41)).admitted).toBe(false);
    expect(a.admit('w', 'y'.repeat(40)).admitted).toBe(true);
  });

  it('tells the bookkeeping callable whether a record is present, never as an entry', () => {
    /** @type {Array<[string[], object]>} */
    const seen = [];
    const a = createAllocator({
      capacityBytes: 4096,
      capacityProvenance: 'test',
      hostBookkeepingBytes: (entries, opts) => {
        seen.push([entries.map((e) => e.widgetId), opts]);
        return 0;
      },
    });
    a.admit('w', '1');
    a.commitHostRecord(a.admitHostRecord('{}'));
    a.admit('w', '1');
    expect(seen[0]).toEqual([['w'], { hostRecord: false }]);
    expect(seen.at(-1)).toEqual([['w'], { hostRecord: true }]);
  });

  it('measures a candidate record with the record flag set', () => {
    /** @type {object[]} */
    const seen = [];
    const a = createAllocator({
      capacityBytes: 4096,
      capacityProvenance: 'test',
      hostBookkeepingBytes: (_entries, opts) => {
        seen.push(opts);
        return 0;
      },
    });
    a.admitHostRecord('{}');
    expect(seen.at(-1)).toEqual({ hostRecord: true });
  });

  it('refuses a host record that does not fit, and keeps the previous one counted', () => {
    const a = createAllocator({ capacityBytes: 50, capacityProvenance: 'test', hostBookkeepingBytes: 0 });
    a.commitHostRecord(a.admitHostRecord('x'.repeat(20)));
    expect(a.admitHostRecord('x'.repeat(51)).admitted).toBe(false);
    expect(a.committedBytes()).toBe(20);
  });

  it('replaces the record rather than accumulating it', () => {
    const a = createAllocator({ capacityBytes: 100, capacityProvenance: 'test', hostBookkeepingBytes: 0 });
    a.commitHostRecord(a.admitHostRecord('x'.repeat(60)));
    expect(a.admitHostRecord('x'.repeat(90)).admitted).toBe(true);
    a.commitHostRecord(a.admitHostRecord('x'.repeat(30)));
    expect(a.committedBytes()).toBe(30);
  });

  it('keeps the record out of the per-widget ledger', () => {
    const a = createAllocator({ capacityBytes: 100, capacityProvenance: 'test', hostBookkeepingBytes: 0 });
    a.commitHostRecord(a.admitHostRecord('x'.repeat(10)));
    expect(a.ledger()).toEqual([]);
  });
});
