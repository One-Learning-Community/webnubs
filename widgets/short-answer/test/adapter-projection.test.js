// The learner's own string reaching the target-specific branch.
//
// `test/browser/element.test.js` proves the widget EMITS the event. This proves the event
// ARRIVES — that `itemKind: 'text-entry'` becomes `cmi.interactions.0.type = 'fill-in'` in a
// platform's data model, carrying a string the widget did not choose. D-09 is explicit that
// the first half alone does not discharge `WIDG-05`: a widget emitting a verb nothing
// downstream could project would satisfy every assertion in that file and deliver nothing.
//
// **THIS IS THE SECOND OF THE THREE BRANCHES THIS PHASE LIGHTS UP.** Measured 2026-08-30,
// before this phase's first wave landed, `itemKind: 'choice'` was the only value ever passed
// to `recordEvent` ANYWHERE in this repository — `error-checking.test.js`, `no-lms.test.js`,
// `commit-policy.test.js`, `over-budget.test.js` and the MCQ's own emission. Six of
// `ITEM_KIND_TO_TYPE`'s seven keys had never been read by anything, and the table is declared
// `const` rather than `export const`, so no test could iterate it to find that out. The Rating's
// test lit the first of the three; this file lights the second; the third
// is the Ordering's.
//
// ── WHAT IS DIFFERENT HERE, AND IT IS THE WHOLE REASON THIS FILE IS NOT A COPY ──
//
// Every projection asserted before this one carried an AUTHOR-SUPPLIED IDENTIFIER: an option
// id, a card id, a scale point's id. Those strings are drawn from a set somebody wrote down,
// so a projection that mangled one would be caught by the author the first time they read a
// report. This widget's `response` is the first payload value in the project whose contents
// nobody chose in advance, which makes byte-exactness through the projection a property that
// has to be asserted rather than noticed. The cases below drive a comma, characters outside
// ASCII, and surrounding whitespace for that reason.
//
// ── THE TWO TRAPS, BOTH OF WHICH PRODUCE A PASSING TEST THAT PROVES NOTHING ──
//
// FIRST: NEVER ASSERT AGAINST THE ADAPTER'S RECORDING SINK. `createScorm12Adapter` holds
// `const sink = platform === null ? { events: [] } : null;` — it exists ONLY when no platform
// was found, and when it is non-null every `recordEvent` branch pushes the event and RETURNS
// BEFORE the projection runs. A test written against it therefore asserts the widget's
// emission a second time and never reaches the branch at all, which is precisely the test
// D-09 says does not discharge the requirement. Every assertion below reads `api.store`.
//
// SECOND: `cmi.interactions.*` IS WRITE-ONLY IN THE DOUBLE, BY DESIGN. `LMSGetValue` returns
// the empty string for it — the double deliberately models the PERMISSIVE platform, the one
// that hides an adapter's mistakes rather than reporting them. So the store is the test's
// window into a write and the API is the adapter's, and the whole point of the double is that
// the two differ. Read `api.store` directly; reading through the API would compare every
// expectation against `''` and fail for a reason that looks like a projection bug.
//
// WHAT THIS FILE DELIBERATELY DOES NOT COVER: what the platform does with an answer longer
// than the `fill-in` field's published ceiling. That is a question about the ADAPTER's write
// path rather than about this widget's projection, it needs the double's `failOn` injection
// hook rather than a widget payload, and it is answered in
// `packages/telemetry-scorm12/test/overlong-response.test.js`.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { createScorm12Adapter } from '../../../packages/telemetry-scorm12/src/index.js';
import { createFakeScorm12Api } from '../../../packages/telemetry-scorm12/test/fake-api.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ELEMENT_SOURCE = readFileSync(resolve(HERE, '../src/index.js'), 'utf8');

/** The source with its comments removed, so a scan matches code and never the argument for it. */
const ELEMENT_CODE = ELEMENT_SOURCE.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(
  /\/\/[^\n]*/g,
  '',
);

/**
 * The item the widget reports against.
 *
 * Taken from `test/browser/fixture.js`'s `questionConfig` rather than invented, so the payload
 * driven through the adapter here is the payload the element actually produces there.
 */
const ITEM_ID = 'water-boiling-point';
const CONTENT_INSTANCE = 'instance-1';

/**
 * The event the element emits, transcribed from `WidgetClass.recordResponse`.
 *
 * **THE TWO MUST NOT BE ALLOWED TO DRIFT, AND THE BLOCK BELOW IS WHAT STOPS THEM.** A
 * hand-written copy of another file's payload is correct on the day it is written and silent
 * afterwards: the element could gain a `judgement`, lose its `itemKind`, or start trimming
 * what the learner typed, and every assertion in this file would keep passing against the
 * frozen copy. So the element's source is read and its emission is asserted to still have
 * exactly this shape. That check is the load-bearing part of this constant, not the constant.
 *
 * @param {string} response The learner's string.
 * @param {object} [overrides]
 * @returns {object}
 */
function typedAnswer(response, overrides = {}) {
  return {
    verb: 'item.responded',
    payload: { itemId: ITEM_ID, itemKind: 'text-entry', response, ...overrides },
  };
}

/**
 * A fresh double and an adapter wired straight to it.
 *
 * `findApi` IS INJECTED, so no window walk and no opener chain is involved. The API-discovery
 * algorithm has its own tests; putting it on this path would mean a change there could fail
 * this file for a reason that has nothing to do with projections.
 *
 * @param {object} [options]
 * @returns {{api: object, adapter: object}}
 */
function build(options = {}) {
  const api = createFakeScorm12Api();
  const adapter = createScorm12Adapter({
    findApi: () => api,
    contentInstanceId: CONTENT_INSTANCE,
    logger: { error: () => {}, warn: () => {}, info: () => {} },
    ...options,
  });
  return { api, adapter };
}

/**
 * Drive one complete short-answer interaction, exactly as the element sequences it.
 *
 * `attempt.started` first, on the first keystroke, then the response on submission — which is
 * the one place this widget's sequencing differs from the other three, and it is asserted in
 * `test/browser/element.test.js` rather than assumed here.
 *
 * @param {string} response
 * @param {object} [overrides]
 * @returns {{api: object, adapter: object}}
 */
function driveAnswer(response, overrides = {}) {
  const { api, adapter } = build();
  adapter.recordEvent({ verb: 'attempt.started', payload: {} });
  adapter.recordEvent(typedAnswer(response, overrides));
  return { api, adapter };
}

describe('the emission this file asserts against has not drifted from the element', () => {
  // Anti-drift, first, because everything below is written against a transcribed payload and
  // a transcription is only evidence while it still matches its source.

  it('still emits the text-entry item kind from the element', () => {
    expect(ELEMENT_CODE).toContain("const ITEM_KIND = 'text-entry'");
    expect(ELEMENT_CODE).toContain('itemKind: ITEM_KIND');
  });

  it('still carries exactly itemId, itemKind and response — no judgement and no weight', () => {
    // The widget grades nothing, so `TELEMETRY-011`'s omission spelling is the one it uses.
    // Asserted here because the projection cases below are written against an absent key: if
    // the element ever set one, the `neutral` expectations would be asserting a default the
    // element had stopped relying on.
    expect(ELEMENT_CODE).not.toMatch(/judgement:/);
    expect(ELEMENT_CODE).not.toMatch(/weight:/);
  });

  it('still sends the learner’s string untouched — not trimmed, not normalised', () => {
    // `onSubmit` reads the live control and hands the value straight to `recordResponse`.
    // A `.trim()`, a `.toLowerCase()` or a `.normalize()` on that path would be a change to
    // the datum this widget exists to collect, and the whitespace case below would then be
    // asserting the element's normalisation rather than the adapter's fidelity.
    expect(ELEMENT_CODE).toContain('response: value');
    expect(ELEMENT_CODE).not.toMatch(/response: value\.\w/);
    expect(ELEMENT_CODE).not.toMatch(/this\.recordResponse\(value\.\w/);
  });
});

describe('the text-entry projection reaches the fill-in branch', () => {
  it('writes fill-in into cmi.interactions.0.type — the first execution of that branch', () => {
    // THE ASSERTION THIS PLAN EXISTS FOR. `ITEM_KIND_TO_TYPE['text-entry']` is `'fill-in'`,
    // and until this line ran nothing in this repository had ever read that key. See the file
    // header for the measurement.
    const { api } = driveAnswer('Because the air pressure is lower up there.');

    expect(api.store.get('cmi.interactions.0.type')).toBe('fill-in');
  });

  it('carries the item and the learner’s string alongside the fill-in type', () => {
    // The type is the branch; these are what make the record mean anything.
    const typed = 'Because the air pressure is lower up there.';
    const { api } = driveAnswer(typed);

    expect(api.store.get('cmi.interactions.0.id')).toBe(ITEM_ID);
    expect(api.store.get('cmi.interactions.0.student_response')).toBe(typed);
  });

  it('writes no weighting, because the payload carries none', () => {
    // `TELEMETRY-012` permits a weight and the adapter writes one only when the payload has a
    // numeric one. Asserted rather than assumed: an adapter that defaulted the field would put
    // a number in a report that no widget ever said.
    const { api } = driveAnswer('anything');

    expect(api.store.has('cmi.interactions.0.weighting')).toBe(false);
  });
});

describe('a learner’s string survives the fill-in projection byte for byte', () => {
  // The property that makes this widget different from the three before it. `renderResponse`
  // is verbatim `if (typeof response === 'string') return response;` — no truncation, no
  // escaping, no length check — and each case below is a character class that a projection
  // written the obvious wrong way would have altered.

  it('carries a plain answer through unchanged', () => {
    const typed = 'Water boils at a lower temperature at altitude.';
    const { api } = driveAnswer(typed);

    expect(api.store.get('cmi.interactions.0.student_response')).toBe(typed);
  });

  it('carries a COMMA through, which is what proves the string branch is not the array branch', () => {
    // THE CASE THAT DISCRIMINATES THE TWO BRANCHES OF `renderResponse`. The array branch joins
    // its members with a comma, because that is the identifier-list grammar this target's
    // choice type specifies. A string containing a comma is therefore indistinguishable from a
    // two-member array AFTER the projection — so if the two branches were ever collapsed, or
    // if a future author "normalised" a free-text response into a list, this is the assertion
    // that would notice. The control probe at the foot of this file drives the array branch
    // through the same harness so the contrast is measured rather than argued.
    const typed = 'It boils lower, because the pressure is lower, and that is all.';
    const { api } = driveAnswer(typed);

    expect(api.store.get('cmi.interactions.0.student_response')).toBe(typed);
    expect(api.store.get('cmi.interactions.0.student_response').split(',')).toHaveLength(3);
  });

  it('carries characters outside ASCII through unchanged, including an astral one', () => {
    // Accented Latin, CJK, an em dash and an emoji — the last of which is a surrogate PAIR in
    // UTF-16, so a projection that measured or sliced by code unit would be capable of
    // splitting it. Nothing on this path measures anything today; the assertion is what makes
    // that still true after somebody adds a length rule.
    const typed = 'À 100 °C — 水は沸騰する 🌡';
    const { api } = driveAnswer(typed);

    expect(api.store.get('cmi.interactions.0.student_response')).toBe(typed);
  });

  it('PRESERVES leading and trailing whitespace rather than trimming it', () => {
    // THE DECISION, STATED SO IT IS NOT READ AS AN ACCIDENT OF WHERE THE CODE HAPPENED TO
    // STOP. Preservation is intended, at both ends of the path, and the two halves are decided
    // separately for the same reason.
    //
    // The WIDGET judges emptiness on the trimmed string and records the untrimmed one, so a
    // submission of nothing but spaces is refused while an answer that happens to end in one
    // is kept exactly as typed. The ADAPTER adds no rule of its own: trimming here would be
    // this project silently editing a learner's answer in the one place nothing downstream
    // could tell an edit from the original, and it would do it for a cosmetic gain in a field
    // no human reads unaligned. A grader who wants the trimmed form can trim it; a grader
    // handed a trimmed form cannot recover what was there.
    //
    // The case is driven with INTERIOR whitespace as well, because a rule written as a
    // collapse rather than as a trim would pass a leading-space assertion and still alter the
    // answer.
    const typed = '  boiling point   drops  ';
    const { api } = driveAnswer(typed);

    expect(api.store.get('cmi.interactions.0.student_response')).toBe(typed);
    expect(api.store.get('cmi.interactions.0.student_response')).not.toBe(typed.trim());
  });

  it('carries an empty string through as an empty string, without inventing a value', () => {
    // The widget refuses an empty submission, so it never emits this — but `renderResponse`'s
    // string branch is reachable with one from any other widget, and the two available wrong
    // answers are both worse than the empty string: `JSON.stringify` would write `""` with the
    // quote marks in it, and a falsy-guard would write the literal `undefined`.
    const { api } = driveAnswer('');

    expect(api.store.get('cmi.interactions.0.student_response')).toBe('');
  });
});

describe('an ungraded text answer lands as neutral, on both spellings', () => {
  it('maps an OMITTED judgement to neutral', () => {
    // This is the widget's actual payload: no judgement key at all. The adapter's lookup
    // misses and falls back to `JUDGEMENT_TO_RESULT.unjudged`.
    //
    // AND THIS IS ALSO WHERE THE PHASE'S OPEN QUESTION IS VISIBLE IN A DATA MODEL. `neutral`
    // is the correct projection of "nobody has graded this", and it is also the only thing
    // this record will ever say: there is no verb in the vocabulary that could later turn it
    // into a verdict, because a score cannot travel without a completion and a completion
    // cannot travel without a score. The finding is argued in full in `src/index.js`.
    const { api } = driveAnswer('Because the pressure is lower.');

    expect(api.store.get('cmi.interactions.0.result')).toBe('neutral');
  });

  it('maps an EXPLICIT unjudged to neutral, the same fact spelled the other way', () => {
    // `TELEMETRY-011` makes omission and an explicit `unjudged` the same fact, so a widget
    // author may legitimately write either. BOTH are asserted because a projection that
    // handled only one would be a real defect that no test in this repository would find —
    // this widget only ever writes the first spelling, so the second has no other subject.
    const { api } = driveAnswer('Because the pressure is lower.', { judgement: 'unjudged' });

    expect(api.store.get('cmi.interactions.0.result')).toBe('neutral');
  });

  it('writes nothing into the gradebook for a response nobody has marked', () => {
    // The absence that the finding in `src/index.js` is about. The learner answered; the
    // gradebook is empty; and it will stay empty, because the only shape available for saying
    // "finished" also asserts a score this widget does not have.
    const { api } = driveAnswer('Because the pressure is lower.');

    expect(api.store.has('cmi.core.score.raw')).toBe(false);
    expect(api.store.has('cmi.core.lesson_status')).toBe(false);
  });
});

describe('the unscored result reaches SCORM 1.2, which has no word for “awaiting a grader”', () => {
  // ── THE OTHER HALF OF `WIDG-05`, AND THE HALF D-09 SAYS THE WIDGET TEST DOES NOT DISCHARGE ──
  //
  // `test/browser/element.test.js` proves this widget EMITS `result.unscored`. This proves
  // what happens to the event afterwards — because a widget emitting a verb nothing downstream
  // can carry would satisfy every assertion over there and deliver nothing.
  //
  // ── THE LOSS IS SHARPER HERE THAN ANYWHERE ELSE IN THE WIDGET LINE ──
  //
  // A rating has no score and never will; an essay HAS one, and it is simply not known yet.
  // `spec/protocol/05-telemetry.md` §3.5 represents that faithfully: the result of record is
  // final and carries no number. SCORM 1.2's `cmi.core.lesson_status` cannot say it. Its
  // vocabulary is passed, completed, failed, incomplete, browsed and not attempted, and NONE
  // of those means "the learner is finished and a person owes a verdict". `completed` is the
  // nearest and reads as "finished the material", which drops the pending judgement
  // altogether; `incomplete` is worse, because it attributes the outstanding work to the
  // learner rather than to the grader.
  //
  // So the projection is lossy in both available directions. `TELEMETRY-016` puts that
  // decision at the adapter and at the last possible moment, and `TELEMETRY-039` makes it a
  // PERMISSION rather than an obligation — an adapter that declines to project has violated
  // nothing. `packages/telemetry-scorm12` has not been taught the verb, so it declines,
  // loudly. What it must NOT do, and what the cases below pin, is write a number: the whole
  // of §3.3 is arranged to prevent an adapter reading a zero where the vocabulary said there
  // was no score, and `TELEMETRY-029` forbids synthesising the missing scored result outright.

  /** A logger that keeps what it was told, so a drop is asserted rather than assumed. */
  function recordingLogger() {
    const errors = [];
    return {
      errors,
      logger: {
        error: (line) => errors.push(String(line)),
        warn: () => {},
        info: () => {},
      },
    };
  }

  it('writes no score and no status for an answer nobody has marked', () => {
    // THE FAILURE THE WHOLE FINDING WAS ABOUT, ASSERTED AS AN ABSENCE AFTER THE CHANGE RATHER
    // THAN BEFORE IT. A learner whose essay is sitting in a queue must not appear in a
    // gradebook at all, and least of all as a zero. `has` rather than a value comparison: the
    // claim is ABSENCE, and an equality against `undefined` would also pass for a key written
    // as the empty string.
    const { api, adapter } = build();

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent(typedAnswer('Water boils when its vapour pressure equals the air.'));
    adapter.recordEvent({ verb: 'result.unscored', payload: {} });

    expect(api.store.has('cmi.core.score.raw')).toBe(false);
    expect(api.store.has('cmi.core.score.max')).toBe(false);
    expect(api.store.has('cmi.core.score.min')).toBe(false);
    expect(api.store.has('cmi.core.lesson_status')).toBe(false);
  });

  it('keeps the learner’s answer, which is the one thing the record must not lose', () => {
    // ANTI-VACUITY FOR THE CASE ABOVE, AND MORE THAN THAT. "Nothing in the gradebook" is also
    // true of an adapter that threw on the unknown verb and abandoned the session — and here
    // that would destroy the answer itself, which is the only artefact a human grader has to
    // work from. Refusing to write a score nobody earned costs nothing; losing the answer
    // somebody wrote is unrecoverable.
    const typed = 'Lower air pressure means the vapour pressure matches it sooner.';
    const { api, adapter } = build();

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent(typedAnswer(typed));
    adapter.recordEvent({ verb: 'result.unscored', payload: {} });

    expect(api.store.get('cmi.interactions.0.type')).toBe('fill-in');
    expect(api.store.get('cmi.interactions.0.id')).toBe(ITEM_ID);
    expect(api.store.get('cmi.interactions.0.student_response')).toBe(typed);
    // Still neutral, not `wrong`. The item was never judged and the attempt-level event says
    // nothing about it either, so nothing anywhere in this record calls the answer incorrect.
    expect(api.store.get('cmi.interactions.0.result')).toBe('neutral');
  });

  it('reports the drop through the logger rather than discarding the event in silence', () => {
    // AN OPERATOR HAS TO BE ABLE TO FIND OUT. This is the fact that would otherwise vanish
    // between a conformant widget and a conformant adapter with nobody at fault — the verb was
    // emitted, the permission to project it was declined, and the only trace is this line.
    const { errors, logger } = recordingLogger();
    const { adapter } = build({ logger });

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent({ verb: 'result.unscored', payload: {} });

    expect(errors.some((line) => line.includes('result.unscored'))).toBe(true);
  });

  it('routes the ticket to the adapter, never to the widget author', () => {
    // WHAT THE LINE SAYS DECIDES WHO SPENDS THE AFTERNOON ON IT, and the line used to send
    // them to the wrong person. `result.unscored` fell through to the adapter's `default`
    // clause, which called it "unrecognised" and "outside the four this revision defines".
    // An operator reading that concludes the widget emitted a non-protocol verb and opens a
    // ticket against its author — who has done nothing wrong and has nothing to change. The
    // verb is in §3.5 of the specification and this adapter's decision not to project it is
    // the fact being reported.
    //
    // The module's own doctrine — "an operator has to be able to find out" — is satisfied by
    // the line existing and defeated by what it says, so the wording is asserted rather than
    // merely its presence.
    const { errors, logger } = recordingLogger();
    const { adapter } = build({ logger });

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent({ verb: 'result.unscored', payload: {} });

    const line = errors.find((entry) => entry.includes('result.unscored'));
    expect(line, 'the drop was not reported at all').toBeDefined();
    expect(
      line,
      'the diagnostic calls a specified verb unrecognised, which sends the operator to the ' +
        'widget author',
    ).not.toContain('unrecognised');
    expect(
      line,
      'the diagnostic still claims the vocabulary has four verbs; it has five, and the fifth ' +
        'is this one',
    ).not.toContain('four this revision defines');
    expect(line, 'the diagnostic does not say the verb is conformant').toContain('conformant');
    expect(
      line,
      'the diagnostic does not name the permission it is exercising, so an operator cannot ' +
        'check that declining is allowed',
    ).toContain('TELEMETRY-039');
    expect(
      line,
      'the diagnostic does not exonerate the widget, which is the whole of the misrouting',
    ).toContain('not at fault');
  });

  it('reports the declined projection once, however many unscored results arrive', () => {
    // The same reasoning the progress drop already carries: a widget emitting repeatedly must
    // not fill an operator's console with one fact. Once per session, and the events after the
    // first are still not projected.
    const { errors, logger } = recordingLogger();
    const { api, adapter } = build({ logger });

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent({ verb: 'result.unscored', payload: {} });
    adapter.recordEvent({ verb: 'result.unscored', payload: {} });
    adapter.recordEvent({ verb: 'result.unscored', payload: {} });

    expect(errors.filter((line) => line.includes('result.unscored'))).toHaveLength(1);
    expect(api.store.has('cmi.core.lesson_status')).toBe(false);
    expect(api.store.has('cmi.core.score.raw')).toBe(false);
  });

  it('the counterfactual still stands: the shape this widget refused would have recorded a failure', () => {
    // KEPT BECAUSE THE GAP IS CLOSED, NOT DESPITE IT. The finding in the element's docstring
    // enumerated two moves and called the first a lie: `{score: 0, complete: true}` was the
    // only shape that said "finished", and this is what it does to a learner whose essay
    // nobody has read yet. An absence nobody can any longer explain is an absence somebody
    // deletes, so the explanation is executable and lives here.
    const { api, adapter } = build();

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent({ verb: 'result.scored', payload: { score: 0, complete: true } });

    expect(api.store.get('cmi.core.score.raw')).toBe('0');
    expect(api.store.get('cmi.core.lesson_status')).toBe('failed');
  });

  it('still emits result.unscored from the element and still emits no scored result', () => {
    // ANTI-DRIFT, matching the block at the top of this file. Every case above drives a
    // hand-written event through the adapter, and a hand-written copy is evidence only while
    // it still matches the element that produces it.
    expect(ELEMENT_CODE).toContain("verb: 'result.unscored'");
    expect(ELEMENT_CODE).not.toContain("verb: 'result.scored'");
  });
});

describe('the harness reports the projection rather than agreeing with everything', () => {
  it('projects choice to choice through the same harness — the control probe', () => {
    // ANTI-VACUITY. Every assertion above has the form "the store holds this value", which a
    // store that held everything would also satisfy. Driving a DIFFERENT itemKind through the
    // identical harness and getting a DIFFERENT type is what makes a passing `fill-in` a fact
    // about the projection rather than a fact about the double.
    //
    // `choice` is the right control precisely because it is the one branch that was already
    // exercised before this phase: if this probe ever disagrees with the rest of the
    // repository, the harness is wrong rather than the projection. It also drives the ARRAY
    // branch of `renderResponse`, which is the counterpart to the comma case above — two
    // members joined by a comma, from a payload that really was a list.
    const { api, adapter } = build();

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent({
      verb: 'item.responded',
      payload: { itemId: 'q1', itemKind: 'choice', response: ['a', 'b'], judgement: 'correct' },
    });

    expect(api.store.get('cmi.interactions.0.type')).toBe('choice');
    expect(api.store.get('cmi.interactions.0.result')).toBe('correct');
    expect(api.store.get('cmi.interactions.0.student_response')).toBe('a,b');
  });

  it('does not read interactions back through the API, which is write-only by design', () => {
    // Records the trap as a behaviour rather than as a comment. `LMSGetValue` returns `''` for
    // every interaction element, so a future author who "simplifies" the assertions above to
    // read through the API gets a green run of nothing — this is what tells them why.
    const { api } = driveAnswer('Because the pressure is lower.');

    expect(api.LMSGetValue('cmi.interactions.0.type')).toBe('');
    expect(api.store.get('cmi.interactions.0.type')).toBe('fill-in');
  });
});
