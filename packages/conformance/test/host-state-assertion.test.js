// The verdict rules, against planted records. No browser: the discriminator is arithmetic
// over two sweeps, and arithmetic is cheaper to get right against fabricated inputs than
// against a host that has to be stood up and made wrong on purpose.
//
// THE THIRD TEST IS THE ONE TO READ. A host that refused nothing in the swept range has not
// shown how it measures, and both STATE-008 and STATE-009 come back cantTell. Scoring that
// as a pass would let every host with a generous store claim a measurement property it has
// never demonstrated.
//
// -- STATE-010 HAS NO `fail` BRANCH, AND THE LAST BLOCK IN THIS FILE IS WHAT PINS THAT --
//
// The argument is in the header of `../src/host-tier/state.js`, at the site, and is not
// repeated here. What this file adds is the enforcement: a case that asserts no input
// produces `fail`, so a `fail` branch cannot reappear later without somebody first having to
// delete an assertion that says why it must not. Phase 05.5's Task 15 rule -- an assertion
// that has never been seen to fail is a function that returns `pass` -- is knowingly excepted
// for this one identifier, and an exception nobody asserts is an exception that quietly
// becomes an oversight.
import { describe, expect, it } from 'vitest';
import { STATE_HOST_REQUIREMENTS, assertHostStateBudget } from '../src/host-tier/state.js';

/**
 * A planted record.
 *
 * THE FLOOR OFFER IS A MEASUREMENT AND NOT A VERDICT, which is the correction this file was
 * rewritten for. The probe used to publish `{id: 'STATE-010', ok: <boolean>}` and the tier
 * mapped that boolean straight onto an outcome -- so the rule the tier applied was written
 * inside the instrument, where no assertion could be read and no test could reach it. The
 * probe now publishes what it offered and what came back; the reading is `state.js`'s job.
 *
 * @param {object} ascii The one-byte sweep.
 * @param {object} wide The three-byte sweep.
 * @param {{offeredBytes?: number, accepted?: boolean, code?: string|null}} [floor] What the
 *   host answered to the offer at the floor. Defaults to accepting it.
 */
const sweeps = (ascii, wide, floor = { offeredBytes: 4096, accepted: true, code: null }) => ({
  done: true,
  observations: [
    {
      id: 'STATE-BUDGET-SWEEP',
      ok: null,
      detail: JSON.stringify({ ascii, wide, ceilingCharacters: 262144 }),
    },
    { id: 'STATE-FLOOR-OFFER', ok: null, detail: JSON.stringify(floor) },
    { id: 'STATE-011', ok: true, detail: 'accepted' },
    { id: 'STATE-014', ok: true, detail: 'reported' },
    { id: 'STATE-015', ok: true, detail: 'not claimed' },
    { id: 'STATE-016', ok: true, detail: 'not truncated' },
    { id: 'STATE-017', ok: true, detail: 'not partial' },
  ],
});

const byId = (results) => Object.fromEntries(results.map((r) => [r.requirementId, r]));

describe('assertHostStateBudget', () => {
  it('returns exactly the eight identifiers in order', () => {
    const results = assertHostStateBudget({ done: false, observations: [] });
    expect(results.map((r) => r.requirementId)).toEqual([...STATE_HOST_REQUIREMENTS]);
  });

  // THE TWO CASES BELOW ARE THE REAL LADDER, NOT ROUND NUMBERS. Both are what a host with a
  // ~4096-unit budget actually produces when the probe walks a doubling ladder in a one-byte
  // and a three-byte encoding, including the wrapper's eleven characters. The byte case is
  // transcribed from an observed run against the reference viewer; an earlier ratio-based
  // discriminator TIED on exactly these numbers and reported the correct host as wrong.
  it('passes STATE-008 when only the BYTE intervals can be reconciled', () => {
    const results = byId(
      assertHostStateBudget(
        sweeps(
          {
            lastAccepted: { characters: 2048, bytes: 2059 },
            refusedAtCharacters: 4096,
            refusedAtBytes: 4107,
            code: 'budget',
          },
          {
            lastAccepted: { characters: 1024, bytes: 3083 },
            refusedAtCharacters: 2048,
            refusedAtBytes: 6155,
            code: 'budget',
          },
        ),
      ),
    );
    expect(results['STATE-008'].outcome, results['STATE-008'].detail).toBe('pass');
    expect(results['STATE-009'].outcome).toBe('pass');
  });

  it('fails STATE-009 when only the CHARACTER intervals can be reconciled', () => {
    const results = byId(
      assertHostStateBudget(
        sweeps(
          {
            lastAccepted: { characters: 2048, bytes: 2059 },
            refusedAtCharacters: 4096,
            refusedAtBytes: 4107,
            code: 'budget',
          },
          {
            lastAccepted: { characters: 2048, bytes: 6155 },
            refusedAtCharacters: 4096,
            refusedAtBytes: 12299,
            code: 'budget',
          },
        ),
      ),
    );
    expect(results['STATE-009'].outcome, results['STATE-009'].detail).toBe('fail');
    expect(results['STATE-009'].detail).toContain('CHARACTERS');
    expect(results['STATE-008'].outcome).toBe('fail');
  });

  // NEITHER UNIT FITS, WHICH IS THE REACHABLE AMBIGUITY. "Both units consistent" is not
  // constructible with a one-byte and a three-byte encoding on a doubling ladder — the two
  // hypotheses put the intervals three times apart, so at most one can overlap. What CAN
  // happen is neither fitting: a host whose boundary moved between the two sweeps, which is
  // a host that is nondeterministic about its own budget. The tier says so rather than
  // picking the nearer of two hypotheses it has just shown to be wrong.
  it('reports cantTell when NEITHER unit fits, rather than picking the nearer one', () => {
    const results = byId(
      assertHostStateBudget(
        sweeps(
          {
            lastAccepted: { characters: 2048, bytes: 2059 },
            refusedAtCharacters: 4096,
            refusedAtBytes: 4107,
            code: 'budget',
          },
          // Refused the very FIRST wide rung after accepting 2048 ASCII characters. No
          // single budget explains that: a byte-measuring host that took 2059 bytes would
          // take 1547, and a character-measuring host that took 2048 characters would take
          // 512. The host's boundary moved between the sweeps.
          {
            lastAccepted: null,
            refusedAtCharacters: 512,
            refusedAtBytes: 1547,
            code: 'budget',
          },
        ),
      ),
    );
    expect(results['STATE-008'].outcome, results['STATE-008'].detail).toBe('cantTell');
    expect(results['STATE-009'].outcome).toBe('cantTell');
    expect(results['STATE-008'].detail).toContain('neither');
  });

  it('reports cantTell for both when the host refused nothing in the swept range', () => {
    const results = byId(
      assertHostStateBudget(
        sweeps(
          { refusedAtCharacters: null, refusedAtBytes: null, code: null },
          { refusedAtCharacters: null, refusedAtBytes: null, code: null },
        ),
      ),
    );
    expect(results['STATE-008'].outcome).toBe('cantTell');
    expect(results['STATE-009'].outcome).toBe('cantTell');
    expect(results['STATE-008'].detail).toContain('262144');
  });

  it('reports cantTell when only one of the two sweeps found a boundary', () => {
    const results = byId(
      assertHostStateBudget(
        sweeps(
          { refusedAtCharacters: 8192, refusedAtBytes: 8192, code: 'budget' },
          { refusedAtCharacters: null, refusedAtBytes: null, code: null },
        ),
      ),
    );
    expect(results['STATE-008'].outcome).toBe('cantTell');
    expect(results['STATE-009'].outcome).toBe('cantTell');
  });

  // THE CASE BELOW IS A REWRITE, NOT AN ADDITION. It used to assert that a refusal at the
  // floor FAILS STATE-010, and that assertion is what this task removed -- so the file still
  // pins what a refusal at the floor means, rather than falling silent about the input that
  // used to be the tier's only red.
  describe('the floor offer, and why it can pass but never fail', () => {
    const REFUSED_AT_THE_FLOOR = {
      offeredBytes: 4096,
      accepted: false,
      code: 'budget',
    };

    /** A host whose sweeps stop well below the floor, as a 4096-byte store's must. */
    const smallStore = (floor) =>
      sweeps(
        {
          lastAccepted: { characters: 2048, bytes: 2059 },
          refusedAtCharacters: 4096,
          refusedAtBytes: 4107,
          code: 'budget',
        },
        {
          lastAccepted: { characters: 1024, bytes: 3083 },
          refusedAtCharacters: 2048,
          refusedAtBytes: 6155,
          code: 'budget',
        },
        floor,
      );

    it('passes when the host accepted a payload at the floor', () => {
      // ACCEPTANCE IS CONCLUSIVE AND REFUSAL IS NOT, and the asymmetry is the whole subject.
      // A host that carried 4096 bytes of payload carried a record of at least 4096 bytes,
      // which is what STATE-010 asks. No framing figure can take that back.
      const results = byId(assertHostStateBudget(smallStore(undefined)));
      expect(results['STATE-010'].outcome, results['STATE-010'].detail).toBe('pass');
    });

    it('passes on the sweep alone when the host carried more than the floor', () => {
      // A second, independent route to the same conclusion: the offer is not the only place
      // a host can demonstrate it carried the floor. A sweep that accepted a payload at or
      // above 4096 bytes has demonstrated it too.
      const results = byId(
        assertHostStateBudget(
          sweeps(
            {
              lastAccepted: { characters: 8192, bytes: 8203 },
              refusedAtCharacters: 16384,
              refusedAtBytes: 16395,
              code: 'budget',
            },
            {
              lastAccepted: { characters: 4096, bytes: 12299 },
              refusedAtCharacters: 8192,
              refusedAtBytes: 24587,
              code: 'budget',
            },
            REFUSED_AT_THE_FLOOR,
          ),
        ),
      );
      expect(results['STATE-010'].outcome, results['STATE-010'].detail).toBe('pass');
    });

    it('reports cantTell — NOT fail — when the host refused at the floor', () => {
      const results = byId(assertHostStateBudget(smallStore(REFUSED_AT_THE_FLOOR)));
      expect(results['STATE-010'].outcome, results['STATE-010'].detail).toBe('cantTell');
      expect(results['STATE-010'].detail).toContain('4096');
    });

    it('names the framing the probe cannot observe, and quotes the shortfall as framing', () => {
      // The detail has to explain WHY this is undetermined rather than merely say that it is.
      // A host implementer reading "not determined" with no reason attached will read it as
      // the tier being broken, which is the failure `cantTell` exists to avoid.
      const detail = byId(assertHostStateBudget(smallStore(REFUSED_AT_THE_FLOOR)))['STATE-010']
        .detail;
      expect(detail).toMatch(/framing/i);
      // The largest payload the host demonstrably carried was the 3083-byte wide rung, so the
      // framing that would place its boundary exactly there is 4096 - 3083.
      expect(detail).toContain('1013');
      // And the honest floor on that figure: a single byte of framing already explains the
      // refusal on a store of exactly 4096. That is what makes the requirement unfalsifiable
      // from here, and it must be said rather than left for a reader to derive.
      expect(detail).toMatch(/one byte|single byte|1 byte/i);
    });

    it('reports cantTell when the probe made no floor offer at all', () => {
      const record = smallStore(undefined);
      record.observations = record.observations.filter((o) => o.id !== 'STATE-FLOOR-OFFER');
      const results = byId(assertHostStateBudget(record));
      expect(results['STATE-010'].outcome).toBe('cantTell');
    });

    it('reports cantTell when the floor observation is not readable', () => {
      const record = smallStore(undefined);
      record.observations = record.observations.map((o) =>
        o.id === 'STATE-FLOOR-OFFER' ? { ...o, detail: 'not json' } : o,
      );
      expect(byId(assertHostStateBudget(record))['STATE-010'].outcome).toBe('cantTell');
    });

    it('never returns fail for STATE-010, on any input this tier can be handed', () => {
      // THE TASK 15 EXCEPTION, PINNED. `state.js`'s header argues why there is no `fail`
      // branch; this is what stops one reappearing unargued. The inputs below are every
      // shape the tier distinguishes, including the two that used to be the red.
      const inputs = [
        { done: false, observations: [] },
        { done: true, observations: [] },
        smallStore(undefined),
        smallStore(REFUSED_AT_THE_FLOOR),
        smallStore({ offeredBytes: 4096, accepted: false, code: 'payload' }),
        smallStore({ offeredBytes: 4096, accepted: false, code: null }),
        smallStore({ offeredBytes: 0, accepted: false, code: 'budget' }),
        sweeps(
          { refusedAtCharacters: null, refusedAtBytes: null, code: null },
          { refusedAtCharacters: null, refusedAtBytes: null, code: null },
          REFUSED_AT_THE_FLOOR,
        ),
      ];

      for (const record of inputs) {
        const result = byId(assertHostStateBudget(record))['STATE-010'];
        expect(result.outcome, `STATE-010 returned fail: ${result.detail}`).not.toBe('fail');
      }
    });

    it('still emits STATE-010 from every branch, so the covers join stays honest', () => {
      // A requirement lifted out of the `direct` list is a requirement one edit away from
      // being lifted out of the RESULTS. The register would then discharge an identifier no
      // branch returns, and the only symptom is a permanent absence nobody reads.
      for (const record of [
        { done: false, observations: [] },
        { done: true, observations: [] },
        smallStore(REFUSED_AT_THE_FLOOR),
      ]) {
        const results = assertHostStateBudget(record);
        expect(results.map((r) => r.requirementId)).toEqual([...STATE_HOST_REQUIREMENTS]);
      }
    });
  });

  it('reports cantTell — not pass — when the probe never finished', () => {
    for (const result of assertHostStateBudget({ done: false, observations: [] })) {
      expect(result.outcome).toBe('cantTell');
    }
  });
});
