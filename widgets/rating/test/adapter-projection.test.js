// The reason this phase exists: the neutral event reaching the target-specific branch.
//
// `test/browser/element.test.js` proves the widget EMITS the event. This proves the event
// ARRIVES — that `itemKind: 'rating'` becomes `cmi.interactions.0.type = 'likert'` in a
// platform's data model. D-09 is explicit that the first half alone does not discharge
// `WIDG-04`: a widget that emitted a verb nothing downstream could project would satisfy
// every assertion in that file and deliver nothing.
//
// **THIS IS THE FIRST EXECUTION OF THAT BRANCH IN THE PROJECT'S HISTORY.** Measured
// 2026-08-30 across `packages/telemetry-scorm12/test/`, `packages/viewer/test/` and every
// widget test: `itemKind: 'choice'` was the only value ever passed to `recordEvent`
// ANYWHERE — `error-checking.test.js:69`, `no-lms.test.js:114` and `:131`,
// `commit-policy.test.js:34`, `over-budget.test.js:591`, and the MCQ's own emission. Six of
// `ITEM_KIND_TO_TYPE`'s seven keys had never been read by anything, and the table is
// declared `const` rather than `export const`, so no test could iterate it to find that out.
// That is the finding, and it belongs in this file rather than only in a planning document,
// because this file is what changes it.
//
// ── THE TWO TRAPS, BOTH OF WHICH PRODUCE A PASSING TEST THAT PROVES NOTHING ──
//
// FIRST: NEVER ASSERT AGAINST THE ADAPTER'S RECORDING SINK. `createScorm12Adapter` holds
// `const sink = platform === null ? { events: [] } : null;` (src/index.js:375) — it exists
// ONLY when no platform was found, and when it is non-null every `recordEvent` branch pushes
// the event and RETURNS BEFORE the projection runs. A test written against it therefore
// asserts the widget's emission a second time and never reaches the branch at all, which is
// precisely the test D-09 says does not discharge the requirement. Every assertion below
// reads `api.store`.
//
// SECOND: `cmi.interactions.*` IS WRITE-ONLY IN THE DOUBLE, BY DESIGN. `LMSGetValue` returns
// the empty string for it — the double deliberately models the PERMISSIVE platform, the one
// that hides an adapter's mistakes rather than reporting them. So the store is the test's
// window into a write and the API is the adapter's, and the whole point of the double is
// that the two differ. Read `api.store` directly; reading through the API would compare
// every expectation against `''` and fail for a reason that looks like a projection bug.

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
 * The item the widget reports against, and the point a learner picked.
 *
 * The item is the fixed identifier in `src/index.js`; the point is taken from
 * `test/browser/fixture.js`'s shapes rather than invented, so the payload driven through the
 * adapter here is the payload the element actually produces there.
 */
const ITEM_ID = 'question';
const CHOSEN_POINT = 'agree';
const CONTENT_INSTANCE = 'instance-1';

/**
 * The event the element emits, transcribed from `WidgetClass.recordResponse`.
 *
 * **THE TWO MUST NOT BE ALLOWED TO DRIFT, AND THE BLOCK BELOW IS WHAT STOPS THEM.** A
 * hand-written copy of another file's payload is correct on the day it is written and silent
 * afterwards: the element could gain a `judgement`, lose its `itemKind`, or start sending the
 * point's label instead of its identifier, and every assertion in this file would keep
 * passing against the frozen copy. So the element's source is read and its emission is
 * asserted to still have exactly this shape. That check is the load-bearing part of this
 * constant, not the constant itself.
 *
 * @param {object} [overrides]
 * @returns {object}
 */
function ratingResponse(overrides = {}) {
  return {
    verb: 'item.responded',
    payload: { itemId: ITEM_ID, itemKind: 'rating', response: CHOSEN_POINT, ...overrides },
  };
}

/**
 * A fresh double and an adapter wired straight to it.
 *
 * `findApi` IS INJECTED, so no window walk and no opener chain is involved. The API-discovery
 * algorithm has its own tests; putting it on this path would mean a change there could fail
 * this file for a reason that has nothing to do with projections.
 *
 * NO `passThreshold` IS DECLARED, DELIBERATELY, and it matters only for the counterfactual
 * below. The adapter then falls back to `DEFAULT_PASS_THRESHOLD = 1` — which is the real
 * configuration a survey would be published under, since nobody declares a pass mark for a
 * question that has no correct answer.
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
 * Drive one complete rating interaction, exactly as the element sequences it.
 *
 * @param {object} [overrides] Payload overrides, for the judgement-spelling cases.
 * @returns {{api: object, adapter: object}}
 */
function driveRating(overrides = {}) {
  const { api, adapter } = build();
  adapter.recordEvent({ verb: 'attempt.started', payload: {} });
  adapter.recordEvent(ratingResponse(overrides));
  return { api, adapter };
}

describe('the emission this file asserts against has not drifted from the element', () => {
  // Anti-drift, first, because everything below is written against a transcribed payload and
  // a transcription is only evidence while it still matches its source.

  it('still emits itemKind rating from the element', () => {
    expect(ELEMENT_CODE).toContain("itemKind: 'rating'");
  });

  it('still carries exactly itemId, itemKind and response — no judgement and no weight', () => {
    // The prohibition made mechanical. `TELEMETRY-011` makes an omitted judgement and an
    // explicit `unjudged` the same fact, so adding one would not be a defect — but it would
    // make the "no judgement key" assertion in the browser test false, and this is where
    // that contradiction surfaces.
    expect(ELEMENT_CODE).not.toMatch(/judgement:/);
    expect(ELEMENT_CODE).not.toMatch(/weight:/);
  });

  it('still takes the response from the point identifier rather than its label', () => {
    // `choosePoint(id, label, …)` hands both to the element; only one may travel.
    expect(ELEMENT_CODE).toMatch(/response: id/);
    expect(ELEMENT_CODE).not.toMatch(/response: label/);
  });
});

describe('the rating projection reaches the likert branch', () => {
  it('writes likert into cmi.interactions.0.type — the first execution of that branch', () => {
    // THE ASSERTION THE PHASE EXISTS FOR. `ITEM_KIND_TO_TYPE.rating` is `'likert'`, and
    // until this line ran nothing in this repository had ever read that key. See the file
    // header for the measurement.
    const { api } = driveRating();

    expect(api.store.get('cmi.interactions.0.type')).toBe('likert');
  });

  it('carries the item and the chosen point alongside the likert type', () => {
    // The type is the branch; these are what make the record mean anything. The response is
    // the point's IDENTIFIER — `renderResponse` passes a string through unchanged — so a
    // report groups answers by a value that survives the author rewording the point.
    const { api } = driveRating();

    expect(api.store.get('cmi.interactions.0.id')).toBe(ITEM_ID);
    expect(api.store.get('cmi.interactions.0.student_response')).toBe(CHOSEN_POINT);
  });

  it('writes no weighting, because the payload carries none', () => {
    // `TELEMETRY-012` permits a weight and the adapter writes one only when the payload has a
    // numeric one. Asserted rather than assumed: an adapter that defaulted the field would
    // put a number in a report that no widget ever said.
    const { api } = driveRating();

    expect(api.store.has('cmi.interactions.0.weighting')).toBe(false);
  });
});

describe('an unjudged rating lands as neutral, on both spellings', () => {
  it('maps an OMITTED judgement to neutral', () => {
    // This is the widget's actual payload: no judgement key at all. The adapter's lookup
    // misses and falls back to `JUDGEMENT_TO_RESULT.unjudged`.
    const { api } = driveRating();

    expect(api.store.get('cmi.interactions.0.result')).toBe('neutral');
  });

  it('maps an EXPLICIT unjudged to neutral, the same fact spelled the other way', () => {
    // `TELEMETRY-011` makes omission and an explicit `unjudged` the same fact, so a widget
    // author may legitimately write either. BOTH are asserted because a projection that
    // handled only one would be a real defect that no test in this repository would find —
    // this widget only ever writes the first spelling, so the second has no other subject.
    const { api } = driveRating({ judgement: 'unjudged' });

    expect(api.store.get('cmi.interactions.0.result')).toBe('neutral');
  });
});

describe('a rating writes nothing into the gradebook', () => {
  it('leaves the score and the status absent — no gradebook write', () => {
    // `WIDG-04`'s "never writes a correctness value into a gradebook" clause, made
    // mechanical. `has` rather than a value comparison: the claim is ABSENCE, and an
    // assertion that the value equals `undefined` would also pass for a key written as the
    // empty string.
    const { api } = driveRating();

    expect(api.store.has('cmi.core.score.raw')).toBe(false);
    expect(api.store.has('cmi.core.score.max')).toBe(false);
    expect(api.store.has('cmi.core.score.min')).toBe(false);
    expect(api.store.has('cmi.core.lesson_status')).toBe(false);
  });

  it('would have recorded the respondent as having failed, had it emitted a scored result', () => {
    // THE COUNTERFACTUAL, AND IT IS WHY THE ABSENCE ABOVE IS LOAD-BEARING RATHER THAN
    // INCIDENTAL. A reader who sees only "the gradebook is empty" has to take on trust that
    // filling it would have been wrong. This drives the alternative through a SEPARATE
    // adapter and a SEPARATE double, so the contrast is measured rather than asserted.
    //
    // The arithmetic: `complete` travels only on `result.scored`, and `TELEMETRY-013`
    // obliges that payload to carry a score — so the only shape available to a widget
    // wanting to signal "the survey was finished" is `{score: 0, complete: true}`.
    // `projectScored` turns that into `cmi.core.score.raw = "0"`, and under
    // `DEFAULT_PASS_THRESHOLD = 1` the success test `scaled >= passThreshold` is false, so
    // the status becomes `failed`. A learner who answered a satisfaction survey would be
    // recorded as having failed it.
    const { api, adapter } = build();

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent({ verb: 'result.scored', payload: { score: 0, complete: true } });

    expect(api.store.get('cmi.core.score.raw')).toBe('0');
    expect(api.store.get('cmi.core.lesson_status')).toBe('failed');
  });
});

describe('the unscored result reaches SCORM 1.2 and SCORM 1.2 has nowhere to put it', () => {
  // ── WHAT THIS SECTION IS FOR ──
  //
  // `spec/protocol/05-telemetry.md` §3.5 gave this widget the verb its finding asked for, and
  // `WIDG-04`'s completion clause is discharged by the widget emitting it. D-09 is explicit
  // that emitting is not arriving: a widget that emitted a verb nothing downstream could
  // project would satisfy every assertion in `test/browser/telemetry.test.js` and deliver
  // nothing. So this is the other half — what the one real adapter in this repository DOES
  // with the event, measured against a recording platform double rather than asserted.
  //
  // ── THE ANSWER TODAY IS THAT IT DROPS IT, AND THAT IS CONFORMANT ──
  //
  // `TELEMETRY-039` is a PERMISSION and not an obligation: "An adapter MAY project a
  // `result.unscored` event onto a status value defined by the system it targets." An adapter
  // that does not project it has violated nothing. `packages/telemetry-scorm12` has not been
  // taught the verb, so the event falls to the `default` branch, is reported through the
  // logger, and writes nothing.
  //
  // ── AND HERE IS THE FINDING THAT IS WORTH ITS OWN COMMENT ──
  //
  // SCORM 1.2's `cmi.core.lesson_status` is a single collapsed vocabulary — passed, completed,
  // failed, incomplete, browsed, not attempted — with no member meaning "finished, and no
  // verdict is owed". `completed` is the nearest and it is not the same claim: it is read on
  // many platforms alongside a mastery score as "finished the material", which for a
  // satisfaction survey is true and for an essay awaiting a grader is misleading in the
  // direction that matters. So whatever this adapter eventually does here is a LOSSY
  // projection against a known target, which is exactly the decision `TELEMETRY-016` puts at
  // the adapter and at the last possible moment.
  //
  // TWO THINGS ARE STILL OWED AND NEITHER IS THIS CHANGE'S. Recorded here because this is the
  // file somebody will be reading when they ask:
  //
  //   1. The adapter's own diagnostic says the verb is outside "the four this revision
  //      defines". There are five. The sentence was true when written and is now a stale count
  //      in an operator-facing message. Left untouched deliberately — the change that added the fifth verb is scoped
  //      to the specification, the suite and the widgets, and editing an adapter's prose in
  //      passing is how a package acquires changes nobody reviewed as adapter work.
  //   2. Whether to project onto `completed` at all. That is a judgement about a target system
  //      and deserves its own decision rather than being made in passing by a widget's tests.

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

  it('writes nothing into the gradebook for an unscored result', () => {
    // THE ASSERTION `WIDG-04` TURNS ON, NOW MEASURED AFTER THE CHANGE RATHER THAN BEFORE IT.
    // The widget can finally say "this is finished", and what must NOT have happened as a
    // result is a score or a status appearing in a learner's record. `has` rather than a value
    // comparison: the claim is ABSENCE, and an equality against `undefined` would also pass
    // for a key written as the empty string.
    const { api, adapter } = build();

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent(ratingResponse());
    adapter.recordEvent({ verb: 'result.unscored', payload: {} });

    expect(api.store.has('cmi.core.score.raw')).toBe(false);
    expect(api.store.has('cmi.core.score.max')).toBe(false);
    expect(api.store.has('cmi.core.score.min')).toBe(false);
    expect(api.store.has('cmi.core.lesson_status')).toBe(false);
  });

  it('leaves the response it DID understand in place, so the drop is narrow rather than fatal', () => {
    // ANTI-VACUITY FOR THE CASE ABOVE. "Nothing in the gradebook" is also true of an adapter
    // that threw on the unknown verb and abandoned the session, which would be a real defect
    // wearing the same assertions. The interaction written before the unscored result has to
    // still be there afterwards.
    const { api, adapter } = build();

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent(ratingResponse());
    adapter.recordEvent({ verb: 'result.unscored', payload: {} });

    expect(api.store.get('cmi.interactions.0.type')).toBe('likert');
    expect(api.store.get('cmi.interactions.0.id')).toBe(ITEM_ID);
    expect(api.store.get('cmi.interactions.0.student_response')).toBe(CHOSEN_POINT);
  });

  it('reports the drop through the logger rather than discarding the event in silence', () => {
    // THE LOSS IS LOUD, WHICH IS THE DIFFERENCE BETWEEN A DECISION AND AN OVERSIGHT. An
    // operator whose survey completions never reach the platform can find out why from a
    // console line; an adapter that dropped the verb quietly would leave them with a record
    // missing a fact and no way to learn it had ever existed.
    const { errors, logger } = recordingLogger();
    const { adapter } = build({ logger });

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent({ verb: 'result.unscored', payload: {} });

    expect(errors.some((line) => line.includes('result.unscored'))).toBe(true);
  });

  it('the counterfactual still stands: the shape the old vocabulary forced still records a failure', () => {
    // KEPT, AND KEPT PRECISELY BECAUSE THE GAP IS CLOSED. The absence asserted above is
    // load-bearing only while somebody can still see what filling it would have cost, and an
    // absence nobody can explain is an absence somebody deletes. `{score: 0, complete: true}`
    // was the ONLY shape the four-verb vocabulary offered a widget wanting to say "finished".
    const { api, adapter } = build();

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent({ verb: 'result.scored', payload: { score: 0, complete: true } });

    expect(api.store.get('cmi.core.score.raw')).toBe('0');
    expect(api.store.get('cmi.core.lesson_status')).toBe('failed');
  });

  it('still emits result.unscored from the element, so this file is not asserting against a dead shape', () => {
    // ANTI-DRIFT, matching the block at the top of this file. Every case above drives a
    // hand-written event through the adapter, and a hand-written copy is evidence only while
    // it still matches the element that produces it.
    expect(ELEMENT_CODE).toContain("this.record('result.unscored'");
    expect(ELEMENT_CODE).not.toContain("'result.scored'");
  });
});

describe('the harness reports the projection rather than agreeing with everything', () => {
  it('projects choice to choice through the same harness — the control probe', () => {
    // ANTI-VACUITY. Every assertion above has the form "the store holds this value", which a
    // store that held everything would also satisfy. Driving a DIFFERENT itemKind through the
    // identical harness and getting a DIFFERENT type is what makes a passing `likert` a fact
    // about the projection rather than a fact about the double.
    //
    // `choice` is the right control precisely because it is the one branch that was already
    // exercised: if this probe ever disagrees with the rest of the repository, the harness is
    // wrong rather than the projection.
    const { api, adapter } = build();

    adapter.recordEvent({ verb: 'attempt.started', payload: {} });
    adapter.recordEvent({
      verb: 'item.responded',
      payload: { itemId: 'q1', itemKind: 'choice', response: ['a'], judgement: 'correct' },
    });

    expect(api.store.get('cmi.interactions.0.type')).toBe('choice');
    expect(api.store.get('cmi.interactions.0.result')).toBe('correct');
  });

  it('does not read interactions back through the API, which is write-only by design', () => {
    // Records the trap as a behaviour rather than as a comment. `LMSGetValue` returns `''`
    // for every interaction element, so a future author who "simplifies" the assertions above
    // to read through the API gets a green run of nothing — this is what tells them why.
    const { api } = driveRating();

    expect(api.LMSGetValue('cmi.interactions.0.type')).toBe('');
    expect(api.store.get('cmi.interactions.0.type')).toBe('likert');
  });
});
