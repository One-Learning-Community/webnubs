// An identifier that contains the character the record joins on, turned from an ambiguity
// nobody could see into a diagnostic somebody can act on.
//
// ── WHAT WAS TRUE BEFORE THIS FILE, MEASURED RATHER THAN ASSERTED ──
//
// `renderResponse` joins an array response with `,` and escapes nothing, so `['a,b', 'c']` and
// `['a', 'b', 'c']` produced the identical `student_response` of `a,b,c`. Nothing constrained an
// authored identifier to exclude the character and nothing anywhere reported the collision. On a
// choice item that loses a set membership. On a `sequencing` item — new with the Ordering widget
// — the joined list IS the learner's ordering, so the record reported a sequence the learner did
// not build, and no downstream reader could detect it.
//
// `widgets/ordering/test/adapter-projection.test.js` names the ambiguity exactly ("nothing
// downstream could tell an identifier containing a comma from two identifiers") while asserting
// only that the WIDGET does not join. The adapter still does, one layer later, and this file is
// where that layer is closed.
//
// ── THE THREE PLACES THIS COULD HAVE BEEN FIXED, AND WHY IT IS FIXED HERE ──
//
// IN THE FORM SCHEMA, as a `pattern` on the identifier. NOT AVAILABLE: `FORM-041` forbids
// `pattern` in a form schema outright — a regular expression is a program the render-time
// validator compiles from the widget's own string and runs on every keystroke, so a pattern with
// catastrophic backtracking stops the authoring tool rather than rejecting a value. The
// requirement's own remedy names the alternative: "enforce the constraint in the widget's own
// code, where it is reviewed as code."
//
// IN THE WIDGET'S CODE, as a refusal to render content whose identifiers contain a comma. WRONG
// LAYER, AND IT BREAKS A LOCKED CONSTRAINT. The neutral telemetry event carries a proper array
// and loses nothing; the comma matters only to one target's grammar. A widget that refused
// content because SCORM 1.2 cannot represent it would have encoded a specific adapter's limits
// into the protocol tier, which is the neutrality constraint this project is built on.
//
// HERE, where the loss is created and where an element name and a logger are both in scope. The
// value is written UNCHANGED and the ambiguity is reported — which is the identical decision the
// overlong-response ceiling took one field away, for the identical reason: the alternative to
// saying so is a record that is silently wrong.
//
// ── WHY NOT ESCAPE ──
//
// This target's choice and sequencing grammars have no escape. A backslash written into
// `student_response` is read by a receiving system as part of an identifier, so escaping makes
// the record wrong for EVERY reader rather than only for the affected one. That is a worse
// outcome than an ambiguity that is reported, and it is not reversible.

import { describe, expect, it } from 'vitest';

import { createFakeScorm12Api } from './fake-api.js';
import { createScorm12Adapter } from '../src/index.js';

const CONTENT_INSTANCE = 'instance-1';
const RESPONSE_ELEMENT = 'cmi.interactions.0.student_response';

/** A logger that records rather than prints, so the lines themselves can be asserted. */
function recordingLogger() {
  /** @type {string[]} */
  const errors = [];
  return { errors, error: (message) => errors.push(message), warn: () => {}, info: () => {} };
}

/**
 * A fresh double and an adapter wired straight to it.
 *
 * `passThreshold` IS SUPPLIED even though nothing here is scored, on the overlong-response
 * file's reasoning: omitting it makes the adapter emit its no-threshold diagnostic on the first
 * event, and this file counts and reads log lines.
 *
 * @returns {{api: object, adapter: object, logger: ReturnType<typeof recordingLogger>}}
 */
function build() {
  const api = createFakeScorm12Api();
  const logger = recordingLogger();
  const adapter = createScorm12Adapter({
    findApi: () => api,
    contentInstanceId: CONTENT_INSTANCE,
    passThreshold: 1,
    logger,
  });
  return { api, adapter, logger };
}

/**
 * Drive one array response of the given kind through the adapter.
 *
 * @param {string[]} response
 * @param {string} [itemKind]
 */
function respond(response, itemKind = 'ordering') {
  const built = build();
  built.adapter.recordEvent({ verb: 'attempt.started', payload: {} });
  built.adapter.recordEvent({
    verb: 'item.responded',
    payload: { itemId: 'q1', itemKind, response },
  });
  return built;
}

/** Only the lines this file is about. */
const ambiguityLines = (logger) => logger.errors.filter((line) => line.includes('ambiguous'));

describe('the ambiguity exists at all', () => {
  it('two different responses produce the same recorded string', () => {
    // THE MEASUREMENT THE WHOLE FILE RESTS ON, AND IT IS ASSERTED RATHER THAN DESCRIBED. If
    // this ever stops being true the diagnostic below is reporting a problem that no longer
    // exists, and a diagnostic nobody can reproduce is worse than none.
    const split = respond(['a', 'b', 'c']);
    const joined = respond(['a,b', 'c']);

    expect(split.api.store.get(RESPONSE_ELEMENT)).toBe('a,b,c');
    expect(joined.api.store.get(RESPONSE_ELEMENT)).toBe('a,b,c');
    expect(joined.api.store.get(RESPONSE_ELEMENT)).toBe(split.api.store.get(RESPONSE_ELEMENT));
  });
});

describe('the ambiguity is reported', () => {
  it('reports an identifier containing the separator', () => {
    const { logger } = respond(['a,b', 'c']);
    expect(ambiguityLines(logger)).toHaveLength(1);
  });

  it('names the offending identifier, so the fault is findable in the content', () => {
    // THE IDENTIFIERS ARE IN THE LINE, UNLIKE THE OVERLONG-RESPONSE DIAGNOSTIC, and the
    // difference is whose string it is. That one's subject is free text a LEARNER typed and an
    // operator log is not a place for it. These are AUTHOR-SUPPLIED identifiers, and naming
    // them is the whole of what makes the problem findable — an author told only that "a
    // response was ambiguous" has a list to search by hand.
    const { logger } = respond(['step-boil,step-pour', 'step-wait']);
    const [line] = ambiguityLines(logger);

    expect(line).toContain('step-boil,step-pour');
    expect(line, 'the element name is missing, so the interaction cannot be located').toContain(
      RESPONSE_ELEMENT,
    );
  });

  it('says the value was written unchanged, and it was', () => {
    // The diagnostic and the behaviour must agree. A line claiming pass-through beside a
    // silent edit would be the worst of both.
    const { api, logger } = respond(['a,b', 'c']);
    const [line] = ambiguityLines(logger);

    expect(line).toContain('UNCHANGED');
    expect(api.store.get(RESPONSE_ELEMENT)).toBe('a,b,c');
    expect(api.store.get(RESPONSE_ELEMENT)).not.toContain('\\');
  });

  it('says why escaping is not the fix, so nobody adds it later', () => {
    const [line] = ambiguityLines(respond(['a,b', 'c']).logger);
    expect(line).toContain('no escape');
  });

  it('reports every offending identifier rather than the first', () => {
    const { logger } = respond(['a,b', 'c,d', 'e']);
    const [line] = ambiguityLines(logger);

    expect(line).toContain('a,b');
    expect(line).toContain('c,d');
    expect(line).toContain('2 identifier(s)');
  });
});

describe('the report discriminates', () => {
  it('says nothing about a response whose identifiers are unambiguous', () => {
    // ANTI-VACUITY. A check that fired on every array response would satisfy every assertion
    // above and tell an operator nothing.
    const { logger } = respond(['a', 'b', 'c']);
    expect(ambiguityLines(logger)).toEqual([]);
  });

  it('says nothing about a free-text answer that happens to contain a comma', () => {
    // A STRING RESPONSE IS NOT JOINED, so there is no ambiguity to report — and reporting one
    // would fire on most sentences a learner writes. `renderResponse` returns a string branch
    // verbatim; only the array branch joins.
    const { api, logger } = respond('Boil the water, then pour it.', 'text-entry');

    expect(ambiguityLines(logger)).toEqual([]);
    expect(api.store.get(RESPONSE_ELEMENT)).toBe('Boil the water, then pour it.');
  });

  it('reports a single-member response whose one identifier carries the separator', () => {
    // THE CASE A LENGTH-BASED CHECK WOULD MISS. `['a,b']` renders as `a,b`, which reads as two
    // members. One member is enough to make the record wrong, so the check is per member and
    // not per response.
    const { api, logger } = respond(['a,b'], 'choice');

    expect(ambiguityLines(logger)).toHaveLength(1);
    expect(api.store.get(RESPONSE_ELEMENT)).toBe('a,b');
  });

  it('applies to a choice item as well as to a sequencing one', () => {
    // The loss differs in KIND between the two — a set membership against an order — but the
    // record is ambiguous either way, and the check is about the grammar rather than about the
    // item kind.
    expect(ambiguityLines(respond(['a,b', 'c'], 'choice').logger)).toHaveLength(1);
    expect(ambiguityLines(respond(['a,b', 'c'], 'ordering').logger)).toHaveLength(1);
  });
});
