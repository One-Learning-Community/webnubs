// The learner-state schema and the budget helper, pinned against the two things
// this plan exists to make impossible: measuring the budget in the wrong unit,
// and making an over-budget payload fit.
//
// Following the convention set by test/envelope.test.ts: one describe block per
// guarantee, and every negative assertion names the property the validator
// complained about rather than merely observing that validation failed.
//
// One departure from that file: the valid case is an inline literal rather than
// a fixture file. The state envelope is two properties, and a fixture file for
// `{ stateVersion, payload }` would be indirection with nothing inside it. The
// envelope's fixture earns its keep because the fixture itself demonstrates
// properties — non-positional identifiers, real digests — and there is no
// equivalent here.
//
// Ajv is a devDependency of this package and never a runtime one; see the note
// in test/envelope.test.ts for why the two imports below are written
// differently.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';
import type { FormatsPlugin } from 'ajv-formats';
import {
  STATE_BUDGET_BYTES,
  measureStateBytes,
  type LearnerState,
  type StateKey,
} from '../src/state.js';

const addFormats = addFormatsModule as unknown as FormatsPlugin;

const HERE = import.meta.dirname;
const REPO_ROOT = path.join(HERE, '..', '..', '..');

const schema: object = JSON.parse(
  readFileSync(path.join(HERE, '..', 'schemas', 'learner-state.schema.json'), 'utf8'),
);

const ajv = new Ajv2020({ strict: true, allErrors: true });
addFormats(ajv);
const validate = ajv.compile(schema);

/** A valid record, rebuilt per call so a mutation in one test cannot leak into another. */
function validState(): LearnerState {
  return {
    stateVersion: 1,
    payload: {
      selected: 'b',
      judgement: 'correct',
      attemptsUsed: 2,
    },
  };
}

function errorsFor(state: unknown): Array<Record<string, unknown>> {
  const ok = validate(state);
  expect(ok, 'expected this state record to be rejected, but it validated').toBe(false);
  return (validate.errors ?? []) as unknown as Array<Record<string, unknown>>;
}

const missingProperties = (errors: Array<Record<string, unknown>>): string[] =>
  errors
    .filter((e) => e.keyword === 'required')
    .map((e) => (e.params as { missingProperty: string }).missingProperty);

/**
 * The budget as the specification publishes it, read out of the prose rather
 * than copied into this file.
 *
 * The two numbers are allowed to disagree exactly once — in a commit that
 * changes both — and this reader is what makes the disagreement a test failure
 * instead of a silent drift between a document and a constant. Blockquote
 * markers are stripped and whitespace collapsed first, because the requirement
 * is hard-wrapped and the number can land on either side of the break.
 */
function publishedBudgetBytes(): number {
  const prose = readFileSync(path.join(REPO_ROOT, 'spec', 'protocol', '06-state.md'), 'utf8')
    .replace(/^>\s?/gm, '')
    .replace(/\s+/g, ' ');
  const match = /at least (\d+) encoded bytes/.exec(prose);
  expect(match, 'STATE-010 must publish the budget as a number of encoded bytes').not.toBeNull();
  return Number(match![1]);
}

describe('the learner-state schema', () => {
  it('accepts a valid record', () => {
    const ok = validate(validState());
    expect(validate.errors ?? [], 'this record must be valid learner state').toEqual([]);
    expect(ok).toBe(true);
  });

  it('accepts a null payload, because cleared state is a legitimate state', () => {
    // STATE-003 requires a widget to start clean after a discard, and the
    // record it writes next is allowed to say so rather than being forced to
    // invent an empty object.
    const ok = validate({ stateVersion: 1, payload: null });
    expect(validate.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });
});

describe('STATE-001: a missing stateVersion', () => {
  it('fails, and the error names stateVersion', () => {
    const state = validState() as Partial<LearnerState>;
    delete state.stateVersion;
    expect(
      missingProperties(errorsFor(state)),
      'the version stamp is required — state with no version is state nobody can decide about',
    ).toContain('stateVersion');
  });

  it('fails when hand-edited to zero, because the version is a counting number', () => {
    const state = validState();
    state.stateVersion = 0;
    expect(errorsFor(state).map((e) => e.instancePath)).toContain('/stateVersion');
  });
});

describe('STATE-020: a missing payload', () => {
  it('fails, and the error names payload', () => {
    const state = validState() as Partial<LearnerState>;
    delete state.payload;
    expect(missingProperties(errorsFor(state))).toContain('payload');
  });
});

describe('ENVELOPE-011: the state key is a tuple', () => {
  it('distinguishes two copies of one piece of content carrying the same widgetId', () => {
    // This is the data-isolation property the tuple exists for, written as a
    // test because the type alone only stops the reduction being made by
    // assignment. Duplicate a course and both copies carry the authored
    // `wg_7f3a9c`; only the instance component tells the two attempts apart.
    const original: StateKey = ['ci_original', 'wg_7f3a9c'];
    const duplicated: StateKey = ['ci_duplicated', 'wg_7f3a9c'];

    expect(original[1]).toBe(duplicated[1]);
    expect(original).not.toEqual(duplicated);
    expect(original).toHaveLength(2);
  });
});

describe('STATE-008 / STATE-009: the budget is measured in encoded bytes', () => {
  it('counts encoded bytes rather than characters for a multi-byte payload', () => {
    // The wrong-unit pitfall, caught here or discovered at integration. The
    // payload is chosen so the two measures cannot coincide: an accented Latin
    // letter (2 bytes), a BMP symbol (3 bytes), and an astral musical symbol
    // (4 bytes, and 2 UTF-16 code units, so even `.length` disagrees with the
    // code-point count).
    const serialised = JSON.stringify({ answer: 'café ☕ 𝄞 naïve' });

    const measured = measureStateBytes(serialised);

    // An independent oracle — Node's own encoder — rather than a hand-computed
    // constant this file could get wrong in the same direction as the helper.
    expect(measured.bytes).toBe(Buffer.byteLength(serialised, 'utf8'));
    expect(
      measured.bytes,
      'if these were equal the payload would not exercise the pitfall',
    ).not.toBe(serialised.length);
    expect(measured.bytes).toBeGreaterThan(serialised.length);
  });

  it('counts a plain ASCII payload identically either way, so the helper is not merely inflating', () => {
    const serialised = JSON.stringify({ selected: 'b' });
    expect(measureStateBytes(serialised).bytes).toBe(serialised.length);
  });
});

describe('STATE-010: the published budget', () => {
  it('is the number the specification publishes', () => {
    expect(STATE_BUDGET_BYTES).toBe(publishedBudgetBytes());
    expect(STATE_BUDGET_BYTES).toBe(4096);
  });

  it('records its unit, its provisional status, and the smallest-permitted-maximum framing', () => {
    // The three qualifiers travel with the number or the number misleads. They
    // live in the doc comment, which is what a consumer reads on hover, so this
    // asserts they are present in the source rather than in a document the
    // consumer will not open.
    const source = readFileSync(path.join(HERE, '..', 'src', 'state.ts'), 'utf8');
    expect(source).toMatch(/encoded bytes after adapter serialisation/i);
    expect(source).toMatch(/provisional/i);
    expect(source).toMatch(/smallest permitted maximum/i);
  });
});

describe('STATE-016 / STATE-017: an over-budget payload is reported, never trimmed', () => {
  it('reports the overage and leaves the input byte-identical', () => {
    // A payload built from a multi-byte character, so the overage is one the
    // author would not have seen by counting characters either.
    const serialised = JSON.stringify({ notes: '☕'.repeat(2000) });
    const before = Buffer.from(serialised, 'utf8');

    const measured = measureStateBytes(serialised);

    expect(measured.withinBudget).toBe(false);
    expect(measured.budgetBytes).toBe(STATE_BUDGET_BYTES);
    expect(measured.overageBytes).toBe(measured.bytes - STATE_BUDGET_BYTES);
    expect(measured.overageBytes).toBeGreaterThan(0);

    // The prohibition, asserted as a property of the input rather than of the
    // helper's intent: nothing was consumed, shortened, or normalised.
    expect(Buffer.from(serialised, 'utf8').equals(before)).toBe(true);
    expect(serialised).toHaveLength(2000 + '{"notes":""}'.length);
  });

  it('hands back no string at all, so there is nowhere for a trimmed payload to live', () => {
    // This is the structural half of the prohibition. An adapter author looking
    // for the "make it fit" helper must find that this package does not have
    // one — not that it has one they are asked not to call.
    const measured = measureStateBytes(JSON.stringify({ notes: 'x'.repeat(9000) }));

    const stringFields = Object.entries(measured).filter(([, v]) => typeof v === 'string');
    expect(
      stringFields,
      'a string field on the measurement is a trimming affordance waiting to be filled',
    ).toEqual([]);
    expect(Object.keys(measured).sort()).toEqual([
      'budgetBytes',
      'bytes',
      'overageBytes',
      'withinBudget',
    ]);
  });

  it('reports zero overage rather than a negative one when the payload fits', () => {
    const measured = measureStateBytes(JSON.stringify({ selected: 'b' }));
    expect(measured.withinBudget).toBe(true);
    expect(measured.overageBytes).toBe(0);
  });

  it('measures against a larger budget when the host has room, per STATE-011', () => {
    // 4096 is a floor on what a host must carry, not a ceiling on what it may.
    // A host writing to a store with more room passes its own number.
    const serialised = JSON.stringify({ notes: 'x'.repeat(5000) });

    expect(measureStateBytes(serialised).withinBudget).toBe(false);
    expect(measureStateBytes(serialised, 65536).withinBudget).toBe(true);
    expect(measureStateBytes(serialised, 65536).budgetBytes).toBe(65536);
  });
});
