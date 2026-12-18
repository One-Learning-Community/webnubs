// Gating: a condition is three facts and nothing else, and everything else is refused.
//
// ── WHY THE REFUSAL CASES CARRY THIS FILE, AND WHY THERE ARE SO MANY OF THEM ──
//
// The failure this grammar exists to remove is not an exception. It is an evaluator that
// returns `false` for anything it does not understand: a gate that silently never opens is
// indistinguishable, to a learner and to an operator, from a gate whose condition has not
// been met. Nothing throws, nothing is logged, and the only symptom is a step that stays
// locked forever. So the assertions below are mostly about what is REFUSED, because the set
// of things refused is what makes the grammar exhaustively checkable rather than merely
// described — CONTAINER-020's rationale calls a condition "a comparison over named
// observable aspects, not a predicate function", and a permissive evaluator turns the second
// half of that sentence into a comment.
//
// ── THESE RUN UNDER NODE AGAINST PLAIN OBJECTS, AND THAT IS A PROPERTY OF THE MODULE ──
//
// `packages/viewer/src/gating.js` has no imports, no DOM API and no global read, on
// `context.js`'s and `aggregate.js`'s stated discipline. `container-push.js` is driven here
// against object literals standing in for elements for the same reason: a property write is
// a property write, and asserting it against a real element would be testing the browser.

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  ATTEMPT_STARTED_VERB,
  GATE_CONDITION_KEYS,
  GatingError,
  ITEM_RESPONDED_VERB,
  NO_ASPECTS_OBSERVED,
  OBSERVABLE_ASPECTS,
  RESULT_SCORED_VERB,
  RESULT_UNSCORED_VERB,
  aspectsAfter,
  checkGates,
  containerAspects,
  evaluateGates,
} from '../src/gating.js';

import {
  AGGREGATE_PROPERTY,
  CHILD_AVAILABILITY_PROPERTY,
  SLOT_AVAILABILITY_PROPERTY,
  applyChildAvailability,
  applyContainerPush,
  availabilityRecord,
} from '../src/container-push.js';

/** The container every fixture below declares. Named once, so no case invents a second. */
const ASSEMBLY = 'assembly';

/** Two slots, neither of which is a number and neither of which is a widgetId. */
const SLOT_IDS = Object.freeze(['intro', 'finale']);

/**
 * One condition, with every one of the four keys supplied explicitly.
 *
 * NO DEFAULT PARAMETERS, AND THE REASON IS A DEFECT THIS REPOSITORY ALREADY SHIPPED ONCE.
 * Two refusal cases were found in `aggregate.test.js` with a fixture helper that defaulted
 * an explicitly-passed `undefined` into a valid value, so both cases asserted that a VALID
 * input was refused and both were green for the wrong reason. A refusal case must pass
 * exactly what it was given.
 *
 * @param {object} parts
 * @returns {object}
 */
const condition = (parts) => ({ ...parts });

/** A satisfiable, well-formed condition: `finale` unlocks once `intro` has been attempted. */
const WELL_FORMED = Object.freeze({
  slotId: 'finale',
  observedSlotId: 'intro',
  aspect: 'attempted',
  equals: true,
});

/**
 * The aspect state the host holds, as a `Map` keyed by slot.
 *
 * A `Map` rather than an object literal at every level, on `channel.js`'s rule: a slotId is
 * authored data and `__proto__` resolves to something on almost any object.
 *
 * @param {Array<[string, object]>} pairs
 * @returns {Map<string, object>}
 */
const observing = (pairs) => new Map(pairs);

/** Every slot instantiated and nothing yet done in any of them. */
const NOTHING_DONE = () => observing(SLOT_IDS.map((slotId) => [slotId, NO_ASPECTS_OBSERVED]));

/**
 * Evaluate one container's gates against one observation, with the fixture's own slots.
 *
 * @param {object} parts
 * @returns {Map<string, boolean>}
 */
const evaluate = ({ gates, observed = NOTHING_DONE(), slotIds = SLOT_IDS }) =>
  evaluateGates({ containerWidgetId: ASSEMBLY, slotIds, gates, observed });

describe('gating-aspect-equality-only', () => {
  it('gating-aspect-equality-only names exactly the aspects the specification’s own records name', () => {
    // ── THE DIVERGENCE CHECK. IT READS THE SPECIFICATION, NOT A PLANNING DOCUMENT ──
    //
    // `spec/requirements.json` is GENERATED from `spec/protocol/09-container.md` by the
    // extractor, so this comparison is against the specification's own record of
    // CONTAINER-028 rather than against a second transcription of it. The module keeps one
    // exported constant because it may not import anything; this case is what stops that
    // constant being a copy free to drift from the thing it copies.
    const records = JSON.parse(readFileSync('spec/requirements.json', 'utf8'));
    const all = Array.isArray(records) ? records : records.requirements;
    const closed = all.find((record) => record.id === 'CONTAINER-028');

    expect(closed, 'CONTAINER-028 is the record that closes the observable set').toBeDefined();

    // "...exactly the aspects named in this subsection — attempted, responded, and complete
    // — and no others." One clause, between the dashes, ending at the closure.
    const clause = /—\s*([^—]+?)\s*—\s*and no others/u.exec(closed.text);
    expect(
      clause,
      'CONTAINER-028 no longer names its aspects in the shape this check reads. That is ' +
        'either a specification change this host has not answered or an extractor change; ' +
        'either way the module’s copy of the set is now unverified and must not be trusted.',
    ).not.toBeNull();

    const named = clause[1]
      .split(',')
      .map((part) => part.trim().replace(/^and\s+/u, ''))
      .filter((part) => part.length > 0);

    expect(named.length).toBe(3);
    expect([...OBSERVABLE_ASPECTS].sort()).toEqual([...named].sort());
  });

  it('gating-aspect-equality-only evaluates a satisfied condition available and an unsatisfied one unavailable', () => {
    const gates = [WELL_FORMED];

    const shut = evaluate({ gates });
    expect(shut.get('finale')).toBe(false);

    const open = evaluate({
      gates,
      observed: observing([
        ['intro', { attempted: true, responded: false, complete: false }],
        ['finale', NO_ASPECTS_OBSERVED],
      ]),
    });
    expect(open.get('finale')).toBe(true);
  });

  it('gating-aspect-equality-only leaves a slot with no condition available', () => {
    // The absence of a gate is not a closed gate. A container with no `gates` key at all is
    // the ordinary case, and every one of its slots is available.
    expect([...evaluate({ gates: undefined })]).toEqual([
      ['intro', true],
      ['finale', true],
    ]);

    // And the gated page leaves the UNGATED slot alone.
    expect(evaluate({ gates: [WELL_FORMED] }).get('intro')).toBe(true);
  });

  it('gating-aspect-equality-only answers with an entry for every declared slot, gated or not', () => {
    const answer = evaluate({ gates: [WELL_FORMED] });

    // A consumer never has to distinguish "no entry" from "available", because there is no
    // such thing as no entry.
    expect([...answer.keys()]).toEqual([...SLOT_IDS]);
    expect(answer.size).toBe(SLOT_IDS.length);
  });

  it('gating-aspect-equality-only refuses an aspect outside the published set rather than evaluating it false', () => {
    const gates = [condition({ ...WELL_FORMED, aspect: 'score' })];

    let raised;
    try {
      evaluate({ gates });
    } catch (error) {
      raised = error;
    }

    expect(raised, 'an unpublished aspect must not be answered at all').toBeInstanceOf(GatingError);
    expect(raised.code).toBe('gate-aspect-not-observable');
    expect(raised.message).toContain('score');
    expect(raised.message).toContain('CONTAINER-019');
    // "say what was not done" — `integrity.js`'s message shape.
    expect(raised.message).toMatch(/no availability was decided/u);
  });

  it('gating-aspect-equality-only refuses every aspect §5.2 deliberately excluded', () => {
    // The three the specification considered and refused, plus the shape a reader reaches
    // for next. None of these may be answered, and none may be answered `false`.
    for (const aspect of ['score', 'progress', 'judgement', 'response']) {
      expect(() => evaluate({ gates: [condition({ ...WELL_FORMED, aspect })] })).toThrow(
        GatingError,
      );
    }
  });

  it('gating-aspect-equality-only refuses a condition naming a slot this container did not declare', () => {
    // A gate must not reach across containers or to a top-level widget. Both ends are
    // checked, because a gate reaching outwards can do it from either.
    const outward = condition({ ...WELL_FORMED, observedSlotId: 'someone-elses-slot' });
    expect(() => evaluate({ gates: [outward] })).toThrow(
      expect.objectContaining({ code: 'gate-observed-slot-not-declared' }),
    );

    const governed = condition({ ...WELL_FORMED, slotId: 'someone-elses-slot' });
    expect(() => evaluate({ gates: [governed] })).toThrow(
      expect.objectContaining({ code: 'gate-slot-not-declared' }),
    );
  });

  it('gating-aspect-equality-only refuses a slot that gates itself', () => {
    const selfGate = condition({ ...WELL_FORMED, slotId: 'intro', observedSlotId: 'intro' });

    expect(() => evaluate({ gates: [selfGate] })).toThrow(
      expect.objectContaining({ code: 'gate-slot-observes-itself' }),
    );
  });

  it('gating-aspect-equality-only refuses a value outside the aspect’s own domain, composite or scalar', () => {
    // Every observable aspect is a boolean, so every other scalar the ENVELOPE-035 schema
    // admits is refused HERE — the schema cannot close the domain, because the aspect set is
    // host surface rather than envelope surface, so this is the only place it is closed.
    const refused = [{}, [], () => true, 'true', 1, 0, null, new Date(0), Object.create(null)];

    for (const equals of refused) {
      expect(() => evaluate({ gates: [condition({ ...WELL_FORMED, equals })] })).toThrow(
        expect.objectContaining({ code: 'gate-value-not-in-the-aspect-domain' }),
      );
    }

    // Both members of the domain are accepted, so the case above is a statement about the
    // domain rather than about a checker that refuses everything.
    for (const equals of [true, false]) {
      expect(() => evaluate({ gates: [condition({ ...WELL_FORMED, equals })] })).not.toThrow();
    }
  });

  it('gating-aspect-equality-only refuses a condition carrying a key the grammar does not name', () => {
    // The grammar is closed over exactly four keys. Each extra below is a real feature
    // somebody would add — an operator, a negation, a nesting, a combinator, and a reason
    // string — and each is a specification minor rather than an evaluator branch.
    for (const extra of ['operator', 'not', 'all', 'any', 'then', 'reason', 'value']) {
      const carried = condition({ ...WELL_FORMED, [extra]: 'anything at all' });

      expect(() => evaluate({ gates: [carried] })).toThrow(
        expect.objectContaining({ code: 'gate-condition-key-not-in-the-grammar' }),
      );
    }

    // The four the grammar DOES name, enumerated rather than described.
    expect([...GATE_CONDITION_KEYS]).toEqual(['slotId', 'observedSlotId', 'aspect', 'equals']);
  });

  it('gating-aspect-equality-only refuses a condition missing one of the four keys', () => {
    for (const key of GATE_CONDITION_KEYS) {
      const short = condition(WELL_FORMED);
      delete short[key];

      expect(() => evaluate({ gates: [short] })).toThrow(
        expect.objectContaining({ code: 'gate-condition-key-missing' }),
      );
    }
  });

  it('gating-aspect-equality-only refuses two conditions over one slot rather than inventing a combinator', () => {
    const first = WELL_FORMED;
    const second = condition({ ...WELL_FORMED, aspect: 'complete' });

    expect(() => evaluate({ gates: [first, second] })).toThrow(
      expect.objectContaining({ code: 'gate-slot-conditioned-twice' }),
    );
  });

  it('gating-aspect-equality-only refuses a gates value that is not an array of objects', () => {
    for (const gates of [{}, 'intro', 7, true]) {
      expect(() => evaluate({ gates })).toThrow(
        expect.objectContaining({ code: 'gates-not-an-array' }),
      );
    }

    for (const member of [null, 'intro', 7, []]) {
      expect(() => evaluate({ gates: [member] })).toThrow(
        expect.objectContaining({ code: 'gate-condition-not-an-object' }),
      );
    }
  });

  it('gating-aspect-equality-only flips when the observed state changes and is identical when it has not', () => {
    const gates = [WELL_FORMED];

    const before = evaluate({ gates });
    const again = evaluate({ gates });
    expect([...again]).toEqual([...before]);

    const after = evaluate({
      gates,
      observed: observing([
        ['intro', aspectsAfter(NO_ASPECTS_OBSERVED, { verb: ATTEMPT_STARTED_VERB })],
        ['finale', NO_ASPECTS_OBSERVED],
      ]),
    });

    expect(before.get('finale')).toBe(false);
    expect(after.get('finale')).toBe(true);
  });

  it('gating-aspect-equality-only treats an absent observed child as unsatisfied and never as a false value', () => {
    // CONTAINER-030. This is the case where "absent" and "false" have to be different
    // things, and the only condition that can tell them apart is one testing for `false`:
    // an instantiated child that has done nothing SATISFIES `attempted equals false`, and a
    // child the host holds nothing for must not — a gate must not open because nothing
    // happened.
    const gates = [condition({ ...WELL_FORMED, equals: false })];

    expect(evaluate({ gates }).get('finale')).toBe(true);

    const absent = evaluate({ gates, observed: observing([['finale', NO_ASPECTS_OBSERVED]]) });
    expect(absent.get('finale')).toBe(false);
  });

  it('gating-aspect-equality-only carries __proto__, constructor and prototype through as ordinary slot identifiers', () => {
    const hostile = Object.freeze(['__proto__', 'constructor', 'prototype']);
    const gates = [
      condition({
        slotId: 'prototype',
        observedSlotId: '__proto__',
        aspect: 'attempted',
        equals: true,
      }),
    ];

    const answer = evaluate({
      gates,
      slotIds: hostile,
      observed: observing([
        ['__proto__', { attempted: true, responded: false, complete: false }],
        ['constructor', NO_ASPECTS_OBSERVED],
        ['prototype', NO_ASPECTS_OBSERVED],
      ]),
    });

    expect([...answer.keys()]).toEqual([...hostile]);
    expect(answer.get('prototype')).toBe(true);
    expect(answer.get('constructor')).toBe(true);
    expect({}.polluted).toBeUndefined();
  });

  it('gating-aspect-equality-only derives every aspect from the event stream and resets none of them', () => {
    let observed = NO_ASPECTS_OBSERVED;
    expect(observed).toEqual({ attempted: false, responded: false, complete: false });

    observed = aspectsAfter(observed, { verb: ATTEMPT_STARTED_VERB });
    expect(observed.attempted).toBe(true);

    observed = aspectsAfter(observed, { verb: ITEM_RESPONDED_VERB });
    expect(observed.responded).toBe(true);

    // A scored event that is not complete does not make `complete` true.
    observed = aspectsAfter(observed, { verb: RESULT_SCORED_VERB, payload: { complete: false } });
    expect(observed.complete).toBe(false);

    observed = aspectsAfter(observed, { verb: RESULT_SCORED_VERB, payload: { complete: true } });
    expect(observed.complete).toBe(true);

    // And nothing afterwards takes any of the three back. Each is a fact about what the host
    // HAS OBSERVED, and an observation is not undone by a later event.
    observed = aspectsAfter(observed, { verb: RESULT_SCORED_VERB, payload: { complete: false } });
    expect(observed).toEqual({ attempted: true, responded: true, complete: true });

    // `result.unscored` is a finished attempt with no derivable score, and §5.1 reads it as
    // complete for the purpose of observation. That reading is confined to observation and
    // settles nothing about aggregation.
    expect(aspectsAfter(NO_ASPECTS_OBSERVED, { verb: RESULT_UNSCORED_VERB }).complete).toBe(true);

    // An event that is none of the four leaves the record identical, by identity.
    const held = aspectsAfter(NO_ASPECTS_OBSERVED, { verb: 'progress.changed' });
    expect(held).toBe(NO_ASPECTS_OBSERVED);
  });

  it('gating-aspect-equality-only refuses a malformed gate at declaration, before any child has reported', () => {
    // The same refusal is reachable without an observation at all, which is what lets the
    // viewer turn a malformed gate into a boot-time refusal on the container's own mount
    // point rather than into a surprise at the first event.
    expect(() =>
      checkGates({
        containerWidgetId: ASSEMBLY,
        slotIds: SLOT_IDS,
        gates: [condition({ ...WELL_FORMED, aspect: 'score' })],
      }),
    ).toThrow(expect.objectContaining({ code: 'gate-aspect-not-observable' }));

    expect(() =>
      checkGates({ containerWidgetId: ASSEMBLY, slotIds: SLOT_IDS, gates: [WELL_FORMED] }),
    ).not.toThrow();
  });

  it('a timed container refuses a gate that waits on a later slot (ENVELOPE-046)', () => {
    const backwards = condition({ ...WELL_FORMED, slotId: 'intro', observedSlotId: 'finale' });

    expect(() =>
      checkGates({
        containerWidgetId: ASSEMBLY,
        slotIds: SLOT_IDS,
        gates: [backwards],
        timed: true,
      }),
    ).toThrow(expect.objectContaining({ code: 'gate-observes-later-slot' }));

    // A stepper lets a learner step over a locked step, so the same gate stands there.
    expect(() =>
      checkGates({ containerWidgetId: ASSEMBLY, slotIds: SLOT_IDS, gates: [backwards] }),
    ).not.toThrow();

    expect(() =>
      checkGates({
        containerWidgetId: ASSEMBLY,
        slotIds: SLOT_IDS,
        gates: [WELL_FORMED],
        timed: true,
      }),
    ).not.toThrow();
  });
});

// ────────────────────────────────────────────────────────────────────────────────────────
// The three property pushes. Same file as the evaluator, because the map asserted below is
// the map the evaluator above produces, and a separate file would have to rebuild it by
// hand — which is how a test ends up asserting the fixture rather than the code.
// ────────────────────────────────────────────────────────────────────────────────────────

/** An element stand-in: a plain object, because a property write needs nothing more. */
const elementLike = () => ({});

describe('the host-to-widget push carries availability and nothing else', () => {
  it('names the three properties, which are the widget-facing contract a third party matches', () => {
    expect(CHILD_AVAILABILITY_PROPERTY).toBe('available');
    expect(SLOT_AVAILABILITY_PROPERTY).toBe('slotAvailability');
    expect(AGGREGATE_PROPERTY).toBe('aggregate');
  });

  it('assigns a child its own availability unconditionally, so the property is PRESENT at false', () => {
    const locked = elementLike();
    applyChildAvailability(locked, false);

    // Presence as well as value, for `applyPreferences`'s stated reason: `false` and absent
    // look alike to a widget that initialises its own field to `false`, and they are not the
    // same fact — one is the host's answer and the other is nobody's.
    expect(Object.hasOwn(locked, CHILD_AVAILABILITY_PROPERTY)).toBe(true);
    expect(locked[CHILD_AVAILABILITY_PROPERTY]).toBe(false);

    const open = elementLike();
    applyChildAvailability(open, true);
    expect(open[CHILD_AVAILABILITY_PROPERTY]).toBe(true);
  });

  it('assigns the container its map and its aggregate unconditionally, in the absent arm as much as the scored one', () => {
    const absent = elementLike();
    applyContainerPush(absent, {
      availability: new Map([['intro', true]]),
      aggregate: { state: 'absent' },
    });

    expect(Object.hasOwn(absent, SLOT_AVAILABILITY_PROPERTY)).toBe(true);
    expect(Object.hasOwn(absent, AGGREGATE_PROPERTY)).toBe(true);
    expect(absent[AGGREGATE_PROPERTY]).toEqual({ state: 'absent' });

    const scored = elementLike();
    applyContainerPush(scored, {
      availability: new Map([['intro', true]]),
      aggregate: { state: 'scored', value: 0.625 },
    });
    expect(scored[AGGREGATE_PROPERTY]).toEqual({ state: 'scored', value: 0.625 });
  });

  it('carries one boolean per slot id and nothing else, asserted on the serialised form', () => {
    const record = availabilityRecord(
      new Map([
        ['intro', true],
        ['finale', false],
      ]),
    );

    // ── ON THE SERIALISED STRING, NOT ON THE PARSED OBJECT ──
    //
    // A getter can answer one thing to a property read and put another on the wire, and a
    // key spelled `reason` is exactly the field GT-3 forbids. The bytes are what a container
    // and anything it is composed with can actually see.
    expect(JSON.stringify(record)).toBe('{"intro":true,"finale":false}');

    for (const forbidden of ['reason', 'aspect', 'equals', 'observedSlotId', 'condition']) {
      expect(JSON.stringify(record)).not.toContain(forbidden);
    }
  });

  it('rejects a manufactured entry carrying a reason rather than serialising it', () => {
    // The counterexample: an availability value that is a small object explaining itself.
    // It is the single most natural thing for a later hand to add, and it would put a
    // sibling's state onto the container's surface.
    const smuggled = new Map([
      ['intro', true],
      ['finale', { available: false, reason: 'intro has not been attempted' }],
    ]);

    expect(() => availabilityRecord(smuggled)).toThrow(/finale/u);
    expect(() => availabilityRecord(smuggled)).toThrow(TypeError);

    // And a getter cannot smuggle one past either, because the record is built from values
    // read once and type-checked, never spread from a caller's object.
    const viaGetter = new Map([['intro', true]]);
    const built = availabilityRecord(viaGetter);
    expect(Object.getOwnPropertyDescriptor(built, 'intro').get).toBeUndefined();
    expect(Object.getOwnPropertyDescriptor(built, 'intro').value).toBe(true);
  });

  it('treats __proto__ as an ordinary slot identifier on the pushed record', () => {
    const record = availabilityRecord(
      new Map([
        ['__proto__', false],
        ['constructor', true],
      ]),
    );

    expect(Object.hasOwn(record, '__proto__')).toBe(true);
    expect(record.constructor).toBe(true);
    expect(JSON.stringify(record)).toBe('{"__proto__":false,"constructor":true}');
    expect({}.__proto__).toBe(Object.prototype);
  });

  it('is a no-op on a non-object or null target rather than a throw', () => {
    // Exactly as `applyPreferences` handles it: a host that failed to mount a widget because
    // it could not push a property would be a worse outcome than the one this returns.
    for (const target of [null, undefined, 'element', 7, true]) {
      expect(() => applyChildAvailability(target, true)).not.toThrow();
      expect(() =>
        applyContainerPush(target, { availability: new Map(), aggregate: { state: 'absent' } }),
      ).not.toThrow();
    }
  });

  it('freezes the pushed record, so a container cannot edit the map it was handed', () => {
    const record = availabilityRecord(new Map([['intro', false]]));

    expect(Object.isFrozen(record)).toBe(true);
    expect(() => {
      'use strict';
      record.intro = true;
    }).toThrow();
  });
});

describe('containerAspects (CONTAINER-033)', () => {
  const seen = (attempted, responded, complete) =>
    Object.freeze({ attempted, responded, complete });

  it('is absent when nothing under the container has been observed', () => {
    expect(containerAspects([])).toBeUndefined();
    expect(containerAspects([undefined, undefined])).toBeUndefined();
  });

  it('is attempted and responded once any slot is', () => {
    expect(containerAspects([seen(true, false, false), undefined])).toEqual(
      seen(true, false, false),
    );
    expect(containerAspects([seen(true, true, false), seen(false, false, false)])).toEqual(
      seen(true, true, false),
    );
  });

  it('is complete only when every slot is complete', () => {
    expect(containerAspects([seen(true, true, true), seen(true, true, true)])).toEqual(
      seen(true, true, true),
    );
    expect(containerAspects([seen(true, true, true), undefined])).toEqual(seen(true, true, false));
  });
});
