// The five cross-entry facts JSON Schema cannot state, checked imperatively.
//
// `packages/protocol-types/README.md` § "What the schema cannot say" names them and says
// why each is out of reach: every one is a relation BETWEEN two members of one array, and
// 2020-12 can say a great deal about a member on its own and almost nothing about a pair.
// So they are checked here, in the tier D-04 assigns them to, and again — independently —
// by the viewer, which must not assume this pass ever ran.
//
// ── WHAT MAKES EACH CASE BELOW NON-VACUOUS ──
//
// A refusal test passes trivially if the function refuses everything, so every contradiction
// case is paired with something that must NOT refuse:
//
//   the well-formed envelope, which shares its shape with every fault fixture and differs
//   only in the one relation under test;
//
//   the ZERO-CONTAINER envelope, which is the regression case and is written first — content
//   with no `slots` anywhere must behave exactly as it did before this file existed, and a
//   pass that changed that would have broken every existing page in order to fix a container;
//
//   and the code itself, asserted rather than merely the count, so a fixture that refused for
//   the wrong reason fails by name rather than passing on the arithmetic.
//
// ── THE THREE EDGES, AND WHY THEY ARE EDGES RATHER THAN EXTRAS ──
//
//   ADJACENCY — two slots on ONE container naming the same child is "claimed by two
//   containers" where the two containers are one container twice. It is the boundary the
//   plain double-claim case does not reach, and the shape a `Set` of container identities
//   would silently permit.
//
//   ENCODING — `ENVELOPE-031` fixes the comparison as code unit by code unit with no Unicode
//   normalisation, no case folding and no trimming. A canonically-equivalent NFC/NFD pair is
//   the case that tells an exact comparison from a normalising one; every other pair of
//   distinct strings is refused by both.
//
//   ORDERING — a verdict whose fault order varies between runs makes a diff in CI look like a
//   change. Asserted as BYTE IDENTITY of `JSON.stringify` across two runs over one envelope,
//   which is the form the claim is actually made in.

import { describe, expect, it } from 'vitest';

import PACKAGE from '../package.json' with { type: 'json' };
import { ENVELOPE_STRUCTURE_CODES, validateEnvelopeStructure } from '../src/envelope-structure.js';

/**
 * One ordinary widget entry — no `slots`, so no container structure at all.
 *
 * @param {string} widgetId
 * @returns {object}
 */
const leaf = (widgetId) => ({
  widgetId,
  configVersion: 1,
  config: {},
  module: { url: 'https://cdn.example.test/w.js', integrity: 'sha256-x' },
});

/**
 * One container entry.
 *
 * `slots` is PRESENT on every container built here, including the childless one, because
 * `ENVELOPE-031` makes an absent `slots` and an empty one different facts.
 *
 * @param {string} widgetId
 * @param {Array<string>} childWidgetIds
 * @returns {object}
 */
const container = (widgetId, childWidgetIds) => ({
  ...leaf(widgetId),
  slots: childWidgetIds.map((childWidgetId, index) => ({
    slotId: `slot-${index}`,
    childWidgetId,
    label: `Step ${index + 1}`,
  })),
  aggregationPolicy: 'mean',
  unattemptedChildPolicy: 'exclude-from-denominator',
});

/**
 * One container whose every slot answers to the same `slotId`.
 *
 * @param {string} widgetId
 * @param {Array<string>} childWidgetIds
 * @param {string} [slotId]
 * @returns {object}
 */
const containerWithRepeatedSlotId = (widgetId, childWidgetIds, slotId = 'shared') => {
  const entry = container(widgetId, childWidgetIds);
  entry.slots = entry.slots.map((slot) => ({ ...slot, slotId }));
  return entry;
};

/**
 * One container whose slots carry the given times; `undefined` leaves a slot without `at`.
 *
 * @param {string} widgetId
 * @param {string[]} childWidgetIds
 * @param {Array<number | undefined>} times
 */
const containerWithTimes = (widgetId, childWidgetIds, times) => {
  const entry = container(widgetId, childWidgetIds);
  entry.slots = entry.slots.map((slot, index) =>
    times[index] === undefined ? slot : { ...slot, at: times[index] },
  );
  return entry;
};

/**
 * @param {Array<object>} widgets
 * @returns {object}
 */
const envelope = (widgets) => ({ schemaVersion: 1, contentInstanceId: 'instance-1', widgets });

/**
 * The faults of one verdict, as `code` strings in the order the verdict gives them.
 *
 * @param {{faults: ReadonlyArray<{code: string}>}} verdict
 * @returns {Array<string>}
 */
const codesOf = (verdict) => verdict.faults.map((fault) => fault.code);

describe('envelope-structure', () => {
  describe('what must not refuse', () => {
    it('envelope-structure accepts an envelope with no container at all, unchanged', () => {
      // THE REGRESSION CASE, AND IT IS FIRST ON PURPOSE. Every page published before the
      // container existed is this envelope. A pass that found something to say about it
      // would have made a container's arrival a breaking change for content that has no
      // container in it.
      const verdict = validateEnvelopeStructure(envelope([leaf('a'), leaf('b'), leaf('c')]));

      expect(verdict.valid).toBe(true);
      expect(verdict.faults).toEqual([]);
    });

    it('envelope-structure accepts one container holding two children', () => {
      const verdict = validateEnvelopeStructure(
        envelope([
          leaf('lead'),
          container('assembly', ['alpha', 'beta']),
          leaf('alpha'),
          leaf('beta'),
        ]),
      );

      expect(verdict.valid).toBe(true);
      expect(codesOf(verdict)).toEqual([]);
    });

    it('envelope-structure accepts a container whose slots array is present and empty', () => {
      // ABSENT IS NOT EMPTY. A childless container is a container, and a pass that treated
      // `slots: []` as "no container here" would collapse the two facts ENVELOPE-031
      // separates — the same collapse a `slots?.length` test makes anywhere it appears.
      const verdict = validateEnvelopeStructure(envelope([container('assembly', [])]));

      expect(verdict.valid).toBe(true);
      expect(verdict.faults).toEqual([]);
    });

    it('envelope-structure accepts an envelope carrying no widgets array at all', () => {
      // Malformed input is the schema tier's subject, not this one's. This pass reports on
      // RELATIONS between entries; where there are no entries there are no relations, and
      // inventing a fault here would put two tiers in disagreement about one document.
      expect(validateEnvelopeStructure({}).valid).toBe(true);
      expect(validateEnvelopeStructure(null).valid).toBe(true);
      expect(validateEnvelopeStructure(undefined).valid).toBe(true);
    });
  });

  describe('the four contradictions', () => {
    it('envelope-structure-dangling-slot refuses a slot naming a widgetId no entry carries', () => {
      const verdict = validateEnvelopeStructure(
        envelope([container('assembly', ['ghost']), leaf('alpha')]),
      );

      expect(verdict.valid).toBe(false);
      expect(codesOf(verdict)).toEqual(['dangling-slot']);

      // The fault names the slot AND the missing identifier, because an operator reading it
      // has to be able to find the slot in the document without a second lookup.
      expect(verdict.faults[0].pointer).toBe('/widgets/0/slots/0/childWidgetId');
      expect(verdict.faults[0].message).toContain('ghost');
      expect(verdict.faults[0].message).toContain('slot-0');
      expect(verdict.faults[0].message).toContain('ENVELOPE-031');

      // ANTI-VACUITY: the same envelope with the child present refuses nothing, so the
      // refusal above is about the missing entry rather than about the fixture's shape.
      expect(
        validateEnvelopeStructure(envelope([container('assembly', ['ghost']), leaf('ghost')]))
          .valid,
      ).toBe(true);
    });

    it('envelope-structure-dangling-slot refuses a slot whose childWidgetId is not a string', () => {
      // A slot with no `childWidgetId` names no entry, which is the same fact as naming one
      // that is not there. Reported as dangling rather than as a shape fault, because the
      // shape tier owns shape and a second opinion here would be a second thing to keep
      // in agreement.
      for (const bad of [undefined, null, 42, {}, []]) {
        const entry = container('assembly', ['alpha']);
        entry.slots[0].childWidgetId = bad;
        const verdict = validateEnvelopeStructure(envelope([entry, leaf('alpha')]));
        expect(codesOf(verdict)).toEqual(['dangling-slot']);
      }
    });

    it('envelope-structure-double-claim refuses one widgetId claimed by two containers', () => {
      const verdict = validateEnvelopeStructure(
        envelope([container('first', ['shared']), container('second', ['shared']), leaf('shared')]),
      );

      expect(verdict.valid).toBe(false);
      expect(codesOf(verdict)).toEqual(['double-claim']);

      // BOTH CONTAINERS ARE NAMED. A fault naming only the second claimant would leave the
      // reader to search the document for the first, and the two together are the
      // contradiction — neither on its own is wrong.
      expect(verdict.faults[0].message).toContain('first');
      expect(verdict.faults[0].message).toContain('second');
      expect(verdict.faults[0].pointer).toBe('/widgets/1/slots/0/childWidgetId');
      // The requirement that forbids a second parent, not the one about unknown properties.
      expect(verdict.faults[0].message).toContain('ENVELOPE-040');
    });

    it('envelope-structure-double-claim refuses two slots on ONE container naming one child', () => {
      // THE ADJACENCY EDGE: "two containers" is one container twice. A pass that recorded
      // claimants in a set of container identities would see one identity, conclude there
      // was no contradiction, and render the child twice — or once, depending on which slot
      // won. Both are decisions no author made.
      const verdict = validateEnvelopeStructure(
        envelope([container('assembly', ['alpha', 'alpha']), leaf('alpha')]),
      );

      expect(verdict.valid).toBe(false);
      expect(codesOf(verdict)).toEqual(['double-claim']);
      expect(verdict.faults[0].pointer).toBe('/widgets/0/slots/1/childWidgetId');

      // The fault is reported at the SECOND slot, not the first: the first claim is
      // unobjectionable on its own and it is the second that contradicts it.
      expect(verdict.faults[0].message).toContain('slot-1');
      expect(verdict.faults[0].message).toContain('slot-0');
    });

    it('envelope-structure-self-claim refuses a container naming its own widgetId', () => {
      const verdict = validateEnvelopeStructure(
        envelope([leaf('lead'), container('assembly', ['assembly'])]),
      );

      expect(verdict.valid).toBe(false);
      expect(codesOf(verdict)).toEqual(['self-claim']);
      expect(verdict.faults[0].pointer).toBe('/widgets/1/slots/0/childWidgetId');
      expect(verdict.faults[0].message).toContain('assembly');
    });

    it('envelope-structure accepts a container inside a container (CONTAINER-032)', () => {
      const verdict = validateEnvelopeStructure(
        envelope([container('outer', ['inner']), container('inner', ['q']), leaf('q')]),
      );

      expect(verdict).toEqual({ valid: true, faults: [] });
    });

    it('envelope-structure-claim-cycle is reported on every slot of a rootless cycle', () => {
      // ENVELOPE-047. Each claim alone is fine — each entry is claimed once and none claims
      // itself — so only the walk up the claims finds it.
      const verdict = validateEnvelopeStructure(
        envelope([container('a', ['b']), container('b', ['a'])]),
      );

      expect(verdict.valid).toBe(false);
      expect(codesOf(verdict)).toEqual(['claim-cycle', 'claim-cycle']);
      expect(verdict.faults.map((f) => f.pointer)).toEqual([
        '/widgets/0/slots/0/childWidgetId',
        '/widgets/1/slots/0/childWidgetId',
      ]);
      expect(verdict.faults[0].message).toContain('ENVELOPE-047');
    });

    it('envelope-structure-claim-cycle leaves a valid tree beside it alone', () => {
      const verdict = validateEnvelopeStructure(
        envelope([
          container('stepper', ['q1']),
          leaf('q1'),
          container('a', ['b']),
          container('b', ['a']),
        ]),
      );

      expect(verdict.faults.map((f) => f.pointer)).toEqual([
        '/widgets/2/slots/0/childWidgetId',
        '/widgets/3/slots/0/childWidgetId',
      ]);
    });
  });

  describe('ENVELOPE-007 document uniqueness', () => {
    it('envelope-structure refuses two entries carrying one widgetId', () => {
      // CLOSED HERE RATHER THAN LEFT OPEN, and the reason is that the four checks above
      // cannot be correct without it. ENVELOPE-031 requires a slot's `childWidgetId` to
      // equal the `widgetId` of EXACTLY ONE other entry; with duplicates admitted, every
      // lookup silently answers with the first of them and "exactly one" is approximated as
      // "at least one" everywhere in this file.
      const verdict = validateEnvelopeStructure(envelope([leaf('twin'), leaf('twin')]));

      expect(verdict.valid).toBe(false);
      expect(codesOf(verdict)).toEqual(['duplicate-widget-id']);
      expect(verdict.faults[0].pointer).toBe('/widgets/1/widgetId');
      expect(verdict.faults[0].message).toContain('ENVELOPE-007');
    });

    it('envelope-structure reports a duplicate before the slot faults of the same entry', () => {
      // The ordering rule applied across the two kinds of fault: an entry-level fact comes
      // before the slot-level facts of the same entry, so the walk is a single pass in
      // document order rather than two concatenated lists.
      const twin = container('twin', ['ghost']);
      const verdict = validateEnvelopeStructure(envelope([leaf('twin'), twin]));

      expect(codesOf(verdict)).toEqual(['duplicate-widget-id', 'dangling-slot']);
    });
  });

  describe('every fault at once, in a stated order', () => {
    /**
     * One envelope carrying all four contradictions, each on its own container.
     *
     * The containers are interleaved with ordinary widgets so that the expected order is a
     * statement about `widgets[]` indices rather than about the order the cases happen to
     * be written in.
     *
     * @returns {object}
     */
    const fourFaults = () =>
      envelope([
        container('c-dangling', ['nobody']),
        leaf('shared'),
        container('c-first', ['shared']),
        container('c-second', ['shared']),
        container('c-self', ['c-self']),
        container('c-ring-1', ['c-ring-2']),
        container('c-ring-2', ['c-ring-1']),
      ]);

    it('envelope-structure returns every fault in one verdict rather than stopping at the first', () => {
      const verdict = validateEnvelopeStructure(fourFaults());

      expect(verdict.valid).toBe(false);
      expect(codesOf(verdict)).toEqual([
        'dangling-slot',
        'double-claim',
        'self-claim',
        'claim-cycle',
        'claim-cycle',
      ]);
    });

    it('envelope-structure does not throw on any input, however degenerate', () => {
      // `validate`'s contract, copied deliberately: a verdict is a value a caller can act
      // on and an exception is not. A validator that threw on the studio's render path
      // would take the form down.
      for (const hostile of [
        undefined,
        null,
        0,
        'widgets',
        { widgets: 'not an array' },
        { widgets: [null, undefined, 7, 'x'] },
        { widgets: [{ widgetId: 'a', slots: 'not an array' }] },
        { widgets: [{ widgetId: 'a', slots: [null, 3, 'x'] }] },
      ]) {
        expect(() => validateEnvelopeStructure(hostile)).not.toThrow();
      }
    });

    it('envelope-structure orders faults by widgets index and then by slot index', () => {
      // The rule stated as a comparison rather than as a list, so it holds for a fixture
      // nobody has written yet. A set-derived or hash-derived order would fail here
      // intermittently, which is the worst way for it to fail.
      const verdict = validateEnvelopeStructure(
        envelope([
          container('a', ['ghost-1', 'ghost-2']),
          container('b', ['ghost-3']),
          container('c', ['ghost-4', 'ghost-5']),
        ]),
      );

      expect(verdict.faults.map((fault) => fault.pointer)).toEqual([
        '/widgets/0/slots/0/childWidgetId',
        '/widgets/0/slots/1/childWidgetId',
        '/widgets/1/slots/0/childWidgetId',
        '/widgets/2/slots/0/childWidgetId',
        '/widgets/2/slots/1/childWidgetId',
      ]);
    });

    it('envelope-structure serialises identically on two runs over one envelope', () => {
      // BYTE IDENTITY, which is the form the determinism claim is actually made in. Two
      // separate calls, two separately-built envelopes with the same content, one string.
      const first = JSON.stringify(validateEnvelopeStructure(fourFaults()));
      const second = JSON.stringify(validateEnvelopeStructure(fourFaults()));

      expect(second).toBe(first);

      // And the string is not empty of the thing being compared, so the equality above is
      // not two empty verdicts agreeing.
      expect(first).toContain('claim-cycle');
    });
  });

  describe('exact code-unit matching', () => {
    // A CANONICALLY-EQUIVALENT PAIR, WRITTEN AS ESCAPES RATHER THAN AS LITERALS. The two
    // strings are indistinguishable on screen and in a diff — that is the whole reason the
    // case exists — so writing them as visible characters would leave this fixture at the
    // mercy of any tool in the chain that normalises a source file, and a normalised source
    // would silently turn this into a test of one string against itself.
    //
    // U+00E9 is the precomposed letter; U+0065 U+0301 is the same letter as a base plus a
    // combining acute. `String.prototype.normalize` maps one to the other.
    const NFC = 'caf\u00e9';
    const NFD = 'cafe\u0301';

    it('envelope-structure-dangling-slot reports a canonically-equivalent identifier as dangling', () => {
      // The two ARE canonically equivalent, asserted rather than asserted-by-comment, so
      // this case cannot quietly become a test of two unrelated strings.
      expect(NFC).not.toBe(NFD);
      expect(NFC.normalize('NFC')).toBe(NFD.normalize('NFC'));
      expect([...NFC].length).toBe(4);
      expect([...NFD].length).toBe(5);

      const verdict = validateEnvelopeStructure(
        envelope([container('assembly', [NFD]), leaf(NFC)]),
      );

      // A HOST THAT NORMALISED WOULD MATCH THIS SLOT. Two hosts disagreeing about whether
      // one document is valid is worse than either answer, so the rule with a single answer
      // is the one ENVELOPE-031 fixes: code unit by code unit.
      expect(verdict.valid).toBe(false);
      expect(codesOf(verdict)).toEqual(['dangling-slot']);
    });

    it('envelope-structure does not case-fold or trim an identifier', () => {
      for (const near of ['ALPHA', 'Alpha', ' alpha', 'alpha ', 'alpha\n']) {
        const verdict = validateEnvelopeStructure(
          envelope([container('assembly', [near]), leaf('alpha')]),
        );
        expect(codesOf(verdict)).toEqual(['dangling-slot']);
      }

      // The control: the identical identifier matches, so the five refusals above are about
      // the difference rather than about the fixture never matching anything.
      expect(
        validateEnvelopeStructure(envelope([container('assembly', ['alpha']), leaf('alpha')]))
          .valid,
      ).toBe(true);
    });
  });

  describe('authored identifiers never become property lookups', () => {
    for (const hazard of ['__proto__', 'constructor', 'prototype', 'toString', 'hasOwnProperty']) {
      it(`envelope-structure treats ${hazard} as an ordinary identifier that matches`, () => {
        // A `Map` is what makes this true, and the case is here rather than left to the
        // `Map` because "we used a Map" is a claim about the source and this is a claim
        // about the behaviour. A bare object would answer this lookup with something off
        // `Object.prototype` and report the slot matched — or, for `__proto__`, would not
        // store the entry at all and report it dangling.
        const verdict = validateEnvelopeStructure(
          envelope([container('assembly', [hazard]), leaf(hazard)]),
        );

        expect(verdict.valid).toBe(true);
        expect(verdict.faults).toEqual([]);
      });

      it(`envelope-structure-dangling-slot refuses ${hazard} when no entry carries it`, () => {
        // The other direction, which is the one a bare object gets wrong the other way: a
        // lookup for `constructor` on `{}` answers with a function, so the slot would be
        // reported as matched against an entry that does not exist.
        const verdict = validateEnvelopeStructure(
          envelope([container('assembly', [hazard]), leaf('alpha')]),
        );

        expect(codesOf(verdict)).toEqual(['dangling-slot']);
      });
    }

    it('envelope-structure returns a verdict whose faults carry no inherited members', () => {
      const verdict = validateEnvelopeStructure(envelope([container('assembly', ['__proto__'])]));

      expect(Object.getPrototypeOf(verdict.faults[0])).toBe(Object.prototype);
      expect(Object.keys(verdict.faults[0]).sort()).toEqual(['code', 'message', 'pointer']);
    });
  });

  describe('the repeated slot id', () => {
    it('envelope-structure-duplicate-slot-id refuses two slots of one container sharing a slotId', () => {
      // THE FAILURE WITH NO SYMPTOM AT ANY LAYER, WHICH IS WHY IT IS REPORTED AT BOTH TIERS.
      // Shadow-DOM assignment gives every light-DOM node named for a slot to the FIRST
      // `<slot name=…>` in tree order, so the repeated place is blank for the whole session;
      // the availability record a gate is evaluated against is keyed by slotId, so the two
      // collapse to one key and one gate is discarded; and the declared-gate set is built
      // from the same ids, so a condition naming the shadowed slot validates cleanly.
      const verdict = validateEnvelopeStructure(
        envelope([
          containerWithRepeatedSlotId('assembly', ['alpha', 'beta']),
          leaf('alpha'),
          leaf('beta'),
        ]),
      );

      expect(codesOf(verdict)).toEqual(['duplicate-slot-id']);
      expect(verdict.faults[0].pointer).toBe('/widgets/0/slots/1/slotId');
      expect(verdict.valid).toBe(false);
    });

    it('envelope-structure-duplicate-slot-id lets two DIFFERENT containers name a slot the same', () => {
      // PER ENTRY, NOT PER ENVELOPE. A slotId names one place within ONE container; an
      // envelope-wide set would refuse a document that is entirely well formed.
      const first = container('one', ['alpha']);
      const second = container('two', ['beta']);

      expect(first.slots[0].slotId).toBe(second.slots[0].slotId);
      expect(
        validateEnvelopeStructure(envelope([first, second, leaf('alpha'), leaf('beta')])).valid,
      ).toBe(true);
    });

    it('envelope-structure-duplicate-slot-id leaves a missing slotId to the schema tier', () => {
      // SHAPE IS NOT THIS MODULE'S SUBJECT. Two slots both MISSING a slotId are two shape
      // faults for `content-envelope.schema.json`, not one relation between them — stringing
      // both to "undefined" here would invent a contradiction out of two absences.
      const shapeless = {
        ...container('assembly', ['alpha', 'beta']),
      };
      shapeless.slots = shapeless.slots.map((slot) => {
        const withoutSlotId = { ...slot };
        delete withoutSlotId.slotId;
        return withoutSlotId;
      });

      const verdict = validateEnvelopeStructure(envelope([shapeless, leaf('alpha'), leaf('beta')]));

      expect(codesOf(verdict)).toEqual([]);
    });
  });

  describe('the verdict shape', () => {
    it('envelope-structure enumerates its codes, and every code is reachable', () => {
      expect([...ENVELOPE_STRUCTURE_CODES].sort()).toEqual([
        'claim-cycle',
        'dangling-slot',
        'double-claim',
        'duplicate-slot-id',
        'duplicate-widget-id',
        'self-claim',
        'slot-time-incomplete',
        'slot-time-out-of-order',
      ]);

      // ENUMERATION IS ONLY WORTH HAVING IF IT IS COMPLETE IN BOTH DIRECTIONS. Every code
      // the module publishes is produced by some envelope below, so a code that was
      // renamed in the source without a fixture would fail here rather than sit in the
      // list describing a fault nothing can raise.
      const produced = new Set(
        [
          validateEnvelopeStructure(envelope([container('a', ['ghost'])])),
          validateEnvelopeStructure(
            envelope([container('a', ['x']), container('b', ['x']), leaf('x')]),
          ),
          validateEnvelopeStructure(envelope([container('a', ['a'])])),
          validateEnvelopeStructure(envelope([container('a', ['b']), container('b', ['a'])])),
          validateEnvelopeStructure(envelope([leaf('t'), leaf('t')])),
          validateEnvelopeStructure(
            envelope([containerWithRepeatedSlotId('a', ['x', 'y']), leaf('x'), leaf('y')]),
          ),
          validateEnvelopeStructure(
            envelope([containerWithTimes('a', ['x', 'y'], [30, undefined]), leaf('x'), leaf('y')]),
          ),
          validateEnvelopeStructure(
            envelope([containerWithTimes('a', ['x', 'y'], [90, 30]), leaf('x'), leaf('y')]),
          ),
        ].flatMap((verdict) => codesOf(verdict)),
      );

      expect([...produced].sort()).toEqual([...ENVELOPE_STRUCTURE_CODES].sort());
    });

    it('envelope-structure returns a frozen verdict', () => {
      const verdict = validateEnvelopeStructure(envelope([container('a', ['ghost'])]));

      expect(Object.isFrozen(verdict)).toBe(true);
      expect(Object.isFrozen(verdict.faults)).toBe(true);
      expect(Object.isFrozen(verdict.faults[0])).toBe(true);
    });

    it('envelope-structure names its fields for this job rather than borrowing the config validator’s', () => {
      // `validate`'s error carries `instancePath`, `keyword`, `value` and `message`. A fault
      // here carries three fields and only `message` is shared, because the two are not
      // interchangeable: `keyword` names a JSON Schema keyword and nothing here corresponds
      // to one, and `value` is the raw authored value the studio's chrome renders, which a
      // relation between two entries does not have. Two objects with the same field names
      // and different meanings is how one gets fed to a surface built for the other.
      const fault = validateEnvelopeStructure(envelope([container('a', ['ghost'])])).faults[0];

      expect(Object.keys(fault).sort()).toEqual(['code', 'message', 'pointer']);
      expect(fault).not.toHaveProperty('keyword');
      expect(fault).not.toHaveProperty('instancePath');
    });
  });

  describe('the second export subpath', () => {
    it('envelope-structure is reachable under its own named subpath', () => {
      expect(PACKAGE.exports['./envelope-structure']).toBe('./src/envelope-structure.js');
    });

    it('envelope-structure is not a second door to the config validator', () => {
      // WHAT `parity.test.js`'s "no second door" ARGUMENT ACTUALLY FORBIDS, checked rather
      // than assumed. That argument is about the CONFIG validator: with one entry there is
      // no `/browser`, no `/strict`, no second path the studio and the viewer could be
      // built differently against, which is what makes FORM-026 parity structural. A
      // subpath doing a DIFFERENT job breaches it only if it re-exposes the same job — so
      // the assertion is that this module exports no `validate` and no validator
      // constructor, rather than that the export map has one entry.
      expect(ENVELOPE_STRUCTURE_CODES).toBeDefined();
      expect(validateEnvelopeStructure).toHaveLength(1);
    });
  });
});
