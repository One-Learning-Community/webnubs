// The telemetry event schema, pinned against one fixture per verb and against
// the specific ways an event is allowed to be wrong.
//
// Following the convention set by envelope.test.ts: the valid cases are real
// files rather than inline literals, there is one describe block per guarantee,
// and every negative assertion names the property or the bound the validator
// complained about rather than merely observing that validation failed. "It
// threw" passes for the wrong reason far too easily — an event carrying a
// learner name also has to fail *because of* that property, or the test would
// keep passing after the prohibition was relaxed.
//
// Ajv is a devDependency of this package and never a runtime one. See the
// header of envelope.test.ts for why the two imports below are written
// differently.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';
import type { FormatsPlugin } from 'ajv-formats';
import type {
  AttemptStartedEvent,
  ItemRespondedEvent,
  ProgressChangedEvent,
  ResultScoredEvent,
  ResultUnscoredEvent,
  TelemetryEvent,
} from '../src/telemetry.js';

const addFormats = addFormatsModule as unknown as FormatsPlugin;

const HERE = import.meta.dirname;

const schema: object = JSON.parse(
  readFileSync(path.join(HERE, '..', 'schemas', 'telemetry-event.schema.json'), 'utf8'),
);

const ajv = new Ajv2020({ strict: true, allErrors: true });
addFormats(ajv);
const validate = ajv.compile(schema);

type FixtureName =
  | 'attemptStarted'
  | 'itemResponded'
  | 'itemRespondedUngraded'
  | 'resultScored'
  | 'resultUnscored'
  | 'unscoredWithCompleteFlag'
  | 'progressChanged'
  | 'emptyAttemptScored'
  | 'unknownVerb'
  | 'scoreAboveOne'
  | 'learnerNameInPayload'
  | 'unenumeratedItemKind'
  | 'attemptStartedWithPayload'
  | 'scoredWithMaximum';

/** Re-read per call, so a mutation in one test cannot leak into another. */
function fixture(name: FixtureName): unknown {
  const all = JSON.parse(
    readFileSync(path.join(HERE, 'fixtures', 'telemetry-events.json'), 'utf8'),
  ) as Record<FixtureName, unknown>;
  return all[name];
}

type AjvError = Record<string, unknown>;

/** Validate and return the errors, so an assertion can name the offending property. */
function errorsFor(event: unknown): AjvError[] {
  const ok = validate(event);
  expect(ok, 'expected this event to be rejected, but it validated').toBe(false);
  return (validate.errors ?? []) as unknown as AjvError[];
}

function expectValid(event: unknown): void {
  const ok = validate(event);
  expect(validate.errors ?? [], 'this event must be valid telemetry').toEqual([]);
  expect(ok).toBe(true);
}

const additionalProperties = (errors: AjvError[]): string[] =>
  errors
    .filter((e) => e.keyword === 'additionalProperties')
    .map((e) => (e.params as { additionalProperty: string }).additionalProperty);

const errorsAt = (errors: AjvError[], instancePath: string): AjvError[] =>
  errors.filter((e) => e.instancePath === instancePath);

describe('the five verbs', () => {
  it('accepts attempt.started with an empty payload', () => {
    // TELEMETRY-005.
    expectValid(fixture('attemptStarted'));
  });

  it('accepts item.responded with per-item response detail', () => {
    // TELEMETRY-008, TELEMETRY-009, TELEMETRY-010, TELEMETRY-012.
    expectValid(fixture('itemResponded'));
  });

  it('accepts result.scored with a normalised score and a completion flag', () => {
    // TELEMETRY-013.
    expectValid(fixture('resultScored'));
  });

  it('accepts result.unscored with an empty payload', () => {
    // TELEMETRY-036. The verb is the whole message; there is no property to set
    // to nothing, which is what stops a zero standing in for an absent mark.
    expectValid(fixture('resultUnscored'));
  });

  it('accepts progress.changed with a fractional progress value', () => {
    // TELEMETRY-018.
    expectValid(fixture('progressChanged'));
  });

  it('accepts an ungraded response carrying a namespaced extension envelope', () => {
    // TELEMETRY-011, TELEMETRY-032. `unjudged` is a value, not an omission, and
    // extension data has exactly one place to live.
    expectValid(fixture('itemRespondedUngraded'));
  });

  it('accepts the empty-attempt result: score 0, complete false', () => {
    // TELEMETRY-028. The attempt that ends with no responses has a specified
    // outcome rather than an implementation-defined one, and this fixture is
    // that outcome written down.
    expectValid(fixture('emptyAttemptScored'));
  });
});

describe('TELEMETRY-001 / TELEMETRY-003: an unknown verb', () => {
  it('fails validation, because the vocabulary is a closed set', () => {
    // This is the verb-coinage case. `question.answered` is a perfectly
    // reasonable name that nobody enumerated, and the failure mode this test
    // pins is the one where it validates, reaches an adapter, and silently
    // never appears in a report.
    const errors = errorsFor(fixture('unknownVerb'));

    const verbErrors = errorsAt(errors, '/verb');
    expect(
      verbErrors.map((e) => e.keyword),
      'every branch is pinned by a const verb, so an unenumerated verb fails at /verb',
    ).toContain('const');
    expect(errors.map((e) => e.keyword)).toContain('oneOf');
  });

  it('is refused by every branch on the verb alone', () => {
    // The payload of the unknown-verb fixture is a well-formed item.responded
    // payload, so this is the case where renaming the verb might have smuggled
    // a known payload past the enumeration. It does not: all five branches
    // reject at `/verb` before the payload is any branch's problem, which is
    // what "the const is the closure mechanism" means in practice.
    const errors = errorsFor(fixture('unknownVerb'));
    const constFailures = errorsAt(errors, '/verb').filter((e) => e.keyword === 'const');

    expect(
      constFailures,
      'one const failure per branch — no branch accepted the verb',
    ).toHaveLength(5);
    expect(constFailures.map((e) => (e.params as { allowedValue: string }).allowedValue)).toEqual([
      'attempt.started',
      'item.responded',
      'result.scored',
      'result.unscored',
      'progress.changed',
    ]);
  });
});

describe('TELEMETRY-013: a score outside the closed interval', () => {
  it('fails, and the error names the bound it crossed', () => {
    const errors = errorsFor(fixture('scoreAboveOne'));
    const scoreErrors = errorsAt(errors, '/payload/score');

    expect(scoreErrors.map((e) => e.keyword)).toContain('maximum');
    const maximum = scoreErrors.find((e) => e.keyword === 'maximum');
    expect(
      (maximum?.params as { limit: number }).limit,
      'the upper bound is 1 — an unbounded score corrupts every aggregate downstream',
    ).toBe(1);
  });
});

describe('TELEMETRY-022: a payload carrying learner-identifying data', () => {
  it('is rejected because the payload admits no property the specification did not define', () => {
    // The rule you crossed is TELEMETRY-022: a widget-emitted event and its
    // payload carry no learner name, account identifier, or email address.
    // Identity is joined host-side, from the attempt the host already knows.
    // The mechanism enforcing it is `additionalProperties: false` in every
    // branch — which is why relaxing that keyword "to be permissive" deletes a
    // data-protection guarantee rather than loosening a validation nicety.
    const errors = errorsFor(fixture('learnerNameInPayload'));

    expect(
      additionalProperties(errors),
      'TELEMETRY-022: a learner name must not reach an adapter — the payload is rejected, not stripped',
    ).toContain('learnerName');
    expect(errorsAt(errors, '/payload').map((e) => e.keyword)).toContain('additionalProperties');
  });
});

describe('TELEMETRY-009: an itemKind outside the closed set', () => {
  it('fails, and the error names the property rather than the branch', () => {
    const errors = errorsFor(fixture('unenumeratedItemKind'));
    const kindErrors = errorsAt(errors, '/payload/itemKind');

    expect(kindErrors.map((e) => e.keyword)).toContain('enum');
    expect(
      (kindErrors.find((e) => e.keyword === 'enum')?.params as { allowedValues: string[] })
        .allowedValues,
      'the escape hatch is `other`, not a new value invented at the call site',
    ).toContain('other');
  });
});

describe('TELEMETRY-005: attempt.started with a populated payload', () => {
  it('is rejected rather than having the extra property ignored', () => {
    expect(additionalProperties(errorsFor(fixture('attemptStartedWithPayload')))).toContain(
      'resumed',
    );
  });
});

describe('TELEMETRY-036: a completion flag on an unscored result', () => {
  it('is rejected, because the emptiness of the payload IS the representation', () => {
    // The one way a well-meaning implementer would get this wrong, pinned. A
    // `complete: true` here looks like an improvement — it says the thing the
    // three findings wanted said — and it is refused, because its FALSE value
    // would duplicate what `progress.changed` already says under TELEMETRY-019,
    // and two spellings of one fact hand every reader a choice for no gain.
    expect(additionalProperties(errorsFor(fixture('unscoredWithCompleteFlag')))).toContain(
      'complete',
    );
  });
});

describe('TELEMETRY-017: a derived value in a scored payload', () => {
  it('is rejected, because raw, maximum, scaled, and success are the adapter’s to derive', () => {
    expect(additionalProperties(errorsFor(fixture('scoredWithMaximum')))).toContain('max');
  });
});

describe('the discriminated union', () => {
  it('types each verb as a literal, so an unenumerated verb cannot be constructed', () => {
    // The type-level half of TELEMETRY-001 and TELEMETRY-002. These five
    // annotations are the assertion: each literal is fixed by the interface, so
    // `verb: 'question.answered'` below would not compile. A `verb: string`
    // discriminant would compile, ship, and be found by whoever owns the
    // dashboard.
    const started: AttemptStartedEvent = { verb: 'attempt.started', payload: {} };
    const responded: ItemRespondedEvent = {
      verb: 'item.responded',
      payload: { itemId: 'q_4b18ca', itemKind: 'other', response: null, judgement: 'unjudged' },
    };
    const scored: ResultScoredEvent = {
      verb: 'result.scored',
      payload: { score: 0, complete: false },
    };
    const unscored: ResultUnscoredEvent = {
      verb: 'result.unscored',
      payload: {},
    };
    const progressed: ProgressChangedEvent = {
      verb: 'progress.changed',
      payload: { progress: 1 },
    };

    const events: TelemetryEvent[] = [started, responded, scored, unscored, progressed];
    expect(events.map((e) => e.verb)).toEqual([
      'attempt.started',
      'item.responded',
      'result.scored',
      'result.unscored',
      'progress.changed',
    ]);
    for (const event of events) expectValid(event);
  });
});
