// The `student_response` field's character ceiling, turned from a footnote into a test.
//
// ── WHAT WAS TRUE BEFORE THIS FILE, MEASURED RATHER THAN ASSERTED ──
//
// A 400-character answer passed every test in this repository and would have failed against a
// standards-mode LMS. `renderResponse`'s string branch is verbatim `if (typeof response ===
// 'string') return response;` — no truncation, no escaping, no length check — and
// `createFakeScorm12Api`'s setter enforces exactly one length rule, on `cmi.suspend_data`
// alone. `cmi.interactions.n.student_response` is unbounded in the double. So the ceiling
// existed in a specification and in nothing that runs.
//
// ── THE NUMBER, AND EXACTLY HOW WELL IT IS KNOWN ──
//
// This target specifies a `fill-in` student response as an alphanumeric string of up to 255
// characters. THE FIGURE IS CORROBORATED BY TWO SECONDARY SOURCES — an Articulate community
// answer and Moodle's interaction reports truncating at that length — AND NOT BY THE PRIMARY
// RUN-TIME MANUAL, which was not retrievable when this was written. It is therefore
// well-attested and not verified, and this file is arranged so that being wrong about it is a
// ONE-LINE change: `CEILING` below is the only place the number appears, the injected
// predicate is derived from it, and the boundary probe is written as `CEILING - 1` rather
// than as 254.
//
// The two platforms disagree about what an overlong write means, and BOTH are modelled here
// because the adapter has to be right on both. A standards-mode platform rejects with error
// 405. A permissive one accepts the call, stores a silently truncated copy, and sets no error
// code at all — which is the platform that hides the defect, and the reason the adapter emits
// its own diagnostic before the write rather than relying on the platform's answer.
//
// ── WHY THE DOUBLE IS NOT WIDENED, WHICH IS THE POINT OF USING `failOn` ──
//
// It would be one line to give `createFakeScorm12Api` a `student_response` length rule, and it
// would be wrong. The double models the PERMISSIVE platform ON PURPOSE — its own header says
// so about the write-only interactions — because a fixture that models only the loud platform
// proves the adapter safe on the platform that was never the problem. Teaching the double to
// reject overlong responses would delete the case this file exists to cover. `failOn` is the
// supported injection point, it is per-test, and it leaves the double's own behaviour exactly
// where every other file in this package found it.

import { describe, expect, it } from 'vitest';

import { createFakeScorm12Api, FAKE_SCORM_ERRORS } from './fake-api.js';
import { createScorm12Adapter } from '../src/index.js';

/**
 * The published ceiling, in UTF-16 code units. THE ONLY PLACE THE NUMBER APPEARS.
 *
 * The unit is code units rather than bytes or code points, matching the adapter's own rule and
 * for the reason its constant states: `value.length` is what a platform validator counts, code
 * points would under-warn on surrogate pairs, and bytes would over-warn on every non-Latin
 * answer. `RESPONSE_CEILING_CODE_UNITS` in `src/index.js` carries the full argument.
 */
const CEILING = 255;

const CONTENT_INSTANCE = 'instance-1';
const RESPONSE_ELEMENT = 'cmi.interactions.0.student_response';

/** Matches the element this ceiling belongs to, at any interaction index. */
const RESPONSE_PATTERN = /^cmi\.interactions\.\d+\.student_response$/;

/**
 * The predicate injected into the double to model a standards-mode platform.
 *
 * Error 405 is what such a platform reports for a value the element cannot hold, and it is
 * already in the double's own vocabulary as `FAKE_SCORM_ERRORS.incorrectDataType`. Returning a
 * bare number takes the double's HONEST shape: the code is set and `LMSSetValue` returns
 * `'false'`. The liar shape — success returned alongside a non-zero code — is a different
 * threat with its own file, and using it here would test two things at once.
 *
 * @param {string} element
 * @param {string} value
 * @returns {number}
 */
const rejectOverlong = (element, value) =>
  RESPONSE_PATTERN.test(element) && value.length > CEILING
    ? Number(FAKE_SCORM_ERRORS.incorrectDataType)
    : 0;

/** A logger that records rather than prints, so the lines themselves can be asserted. */
function recordingLogger() {
  /** @type {string[]} */
  const errors = [];
  return { errors, error: (message) => errors.push(message), warn: () => {}, info: () => {} };
}

/**
 * A fresh double and an adapter wired straight to it.
 *
 * `passThreshold` IS SUPPLIED even though nothing here is scored. Omitting it makes the adapter
 * emit its no-threshold diagnostic on the first event, and this file counts and reads log
 * lines — an unrelated line in the array would make every assertion below depend on a
 * behaviour that has nothing to do with response length.
 *
 * @param {object} [options]
 * @returns {{api: object, adapter: object, logger: ReturnType<typeof recordingLogger>}}
 */
function build(options = {}) {
  const api = createFakeScorm12Api(options.apiOptions ?? {});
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
 * Drive one typed answer of the given length through the adapter.
 *
 * @param {string} response
 * @param {object} [apiOptions]
 */
function answer(response, apiOptions = {}) {
  const built = build({ apiOptions });
  built.adapter.recordEvent({ verb: 'attempt.started', payload: {} });
  built.adapter.recordEvent({
    verb: 'item.responded',
    payload: { itemId: 'q1', itemKind: 'text-entry', response },
  });
  return built;
}

/** A learner's answer of exactly `n` characters, recognisable in a failure message. */
const essay = (n) => 'a'.repeat(n);

describe('the injected ceiling discriminates, so an overlong response test is not vacuous', () => {
  // ANTI-VACUITY, FIRST AND IN BOTH DIRECTIONS. Every assertion below has the form "the write
  // was rejected", which a predicate that fired on everything would also satisfy — and a
  // predicate that fired on everything would make the whole file a statement about `failOn`
  // rather than about a boundary. So the predicate is probed at both sides of the limit before
  // anything is concluded from it.

  it('fires for a value one character OVER the ceiling', () => {
    expect(rejectOverlong(RESPONSE_ELEMENT, essay(CEILING + 1))).toBe(405);
  });

  it('does NOT fire for a value one character UNDER the ceiling', () => {
    expect(rejectOverlong(RESPONSE_ELEMENT, essay(CEILING - 1))).toBe(0);
  });

  it('does NOT fire AT the ceiling, because the limit is inclusive', () => {
    // "Up to 255 characters" includes 255. An off-by-one here would refuse a legal value, and
    // the assertions below could not tell that apart from a correct refusal of an illegal one.
    expect(rejectOverlong(RESPONSE_ELEMENT, essay(CEILING))).toBe(0);
  });

  it('does not fire on a DIFFERENT element carrying an overlong value', () => {
    // The predicate is about one element. Without this, a predicate matching every element
    // would pass the two probes above and make the state-codec assertions elsewhere in this
    // package fail for a reason that looks like a suspend-data bug.
    expect(rejectOverlong('cmi.suspend_data', essay(CEILING + 1))).toBe(0);
  });
});

describe('an overlong response against a standards-mode platform', () => {
  it('is rejected by the platform, and the rejection is reported by element name', () => {
    // The complete argument on this platform, and it needed no adapter change: the write is
    // refused, `withErrorChecking` reads the code after the call, and the line names the
    // element an administrator has to look up.
    const { api, logger } = answer(essay(400), { failOn: rejectOverlong });

    expect(api.store.has(RESPONSE_ELEMENT)).toBe(false);
    expect(logger.errors.some((line) => line.includes('code 405'))).toBe(true);
    expect(logger.errors.some((line) => line.includes(RESPONSE_ELEMENT))).toBe(true);
  });

  it('leaves the rest of the interaction recorded, which is the cost being reported', () => {
    // MEASURED BEFORE THE ADAPTER WAS TOUCHED, and it is why a rejected write is worse than it
    // first looks. The id, the type and the result all land; only the answer does not. The
    // record therefore says "this learner responded to this item and nobody graded it" with no
    // response in it — a shape that reads like a system fault rather than like a length
    // problem, unless somebody has the log line that says which.
    const { api } = answer(essay(400), { failOn: rejectOverlong });

    expect(api.store.get('cmi.interactions.0.id')).toBe('q1');
    expect(api.store.get('cmi.interactions.0.type')).toBe('fill-in');
    expect(api.store.get('cmi.interactions.0.result')).toBe('neutral');
    expect(api.store.has(RESPONSE_ELEMENT)).toBe(false);
  });

  it('still attempts the write rather than pre-emptively refusing it', () => {
    // THE DECISION, ASSERTED AS A BEHAVIOUR. The adapter passes the value through and lets the
    // platform be the authority on its own field. An adapter that refused at the ceiling would
    // never make this call, and this is the assertion that would notice — including if a later
    // author "helpfully" adds the refusal that this plan considered and rejected.
    const { api } = answer(essay(400), { failOn: rejectOverlong });

    const written = api.calls.filter(
      ([kind, element]) => kind === 'set' && element === RESPONSE_ELEMENT,
    );
    expect(written).toHaveLength(1);
    expect(written[0][2]).toHaveLength(400);
  });
});

describe('an overlong response against a permissive platform', () => {
  it('is stored whole by the platform, which sets no error code at all', () => {
    // THE PLATFORM THAT HIDES THE DEFECT, and the reason the adapter cannot rely on the
    // platform's answer. The double accepts the call and reports success. A real permissive
    // LMS does the same thing and stores a truncated copy — the same silence, with a learner's
    // answer shortened at the far end of it.
    const { api, logger } = answer(essay(400));

    expect(api.store.get(RESPONSE_ELEMENT)).toHaveLength(400);
    expect(api.LMSGetLastError()).toBe(FAKE_SCORM_ERRORS.none);
    expect(logger.errors.some((line) => line.includes('code 405'))).toBe(false);
  });

  it('is nevertheless reported by the adapter, which is the change this plan made', () => {
    // THE HOLE PASS-THROUGH DEPENDS ON CLOSING. Before this, the permissive path produced zero
    // diagnostics about length — measured. The adapter now emits its own line before the
    // write, independently of what the platform will say, so a notice exists on both kinds of
    // platform rather than only on the loud one.
    const { logger } = answer(essay(400));

    const reported = logger.errors.filter((line) => line.includes('over the'));
    expect(reported).toHaveLength(1);
    expect(reported[0]).toContain(RESPONSE_ELEMENT);
    expect(reported[0]).toContain('400 characters');
    expect(reported[0]).toContain(`${CEILING}-character ceiling`);
  });

  it('writes the answer UNCHANGED — the diagnostic reports, it does not truncate', () => {
    // The prohibition made mechanical. A silent truncation is a changed answer nobody can see;
    // a LOUD truncation is still a wrong string in the record. Neither is what happens: the
    // adapter reports and writes what it was given.
    const typed = `${essay(399)}Z`;
    const { api } = answer(typed);

    expect(api.store.get(RESPONSE_ELEMENT)).toBe(typed);
    expect(api.store.get(RESPONSE_ELEMENT).endsWith('Z')).toBe(true);
  });

  it('says nothing at all about an answer inside the ceiling', () => {
    // Anti-vacuity for the diagnostic itself. A warning that fired on every response would
    // satisfy the assertions above and be worthless — an operator who sees the line on every
    // interaction stops reading it, which is the silence this was written to remove.
    const { logger, api } = answer(essay(CEILING));

    expect(api.store.get(RESPONSE_ELEMENT)).toHaveLength(CEILING);
    expect(logger.errors).toEqual([]);
  });
});

describe('an overlong response is measured in the unit the platform counts', () => {
  it('counts UTF-16 code units, so a surrogate pair counts as two', () => {
    // THE UNIT DECISION, MADE OBSERVABLE. 200 astral characters are 200 CODE POINTS and 400
    // CODE UNITS. An adapter counting code points would stay silent on this value while a
    // platform counting code units rejected it — under-warning, which for a diagnostic is the
    // failure mode. The value below is inside the ceiling by one measure and outside it by the
    // one that matters.
    const astral = '🌡'.repeat(200);

    expect([...astral]).toHaveLength(200);
    expect(astral.length).toBe(400);

    const { logger } = answer(astral);
    expect(logger.errors.some((line) => line.includes('400 characters'))).toBe(true);
  });

  it('does not over-warn on a long non-Latin answer that fits', () => {
    // The other half of the same decision. 200 CJK characters are 200 code units and 600 UTF-8
    // BYTES. An adapter measuring bytes would warn here — on an ordinary, entirely legal
    // answer — and would go on doing so for every answer in that language, which trains an
    // operator to ignore the line.
    const cjk = '水'.repeat(200);

    expect(cjk.length).toBe(200);
    expect(new TextEncoder().encode(cjk)).toHaveLength(600);

    const { logger } = answer(cjk);
    expect(logger.errors).toEqual([]);
  });
});

describe('an overlong response never puts learner text in an operator log', () => {
  it('reports the length and the element, and never the answer', () => {
    // A learner's free text is not operator diagnostics. This is the one diagnostic in the
    // module whose subject is a string a learner typed, so the rule is asserted here rather
    // than trusted: a recognisable phrase is driven through and every line is checked for it,
    // on BOTH platforms, so a future edit that adds the value "for context" fails loudly.
    const secret = `Priya Raghunathan, priya@example.invalid — ${essay(400)}`;

    for (const apiOptions of [{}, { failOn: rejectOverlong }]) {
      const { logger } = answer(secret, apiOptions);

      expect(logger.errors.length).toBeGreaterThan(0);
      for (const line of logger.errors) {
        expect(line).not.toContain('Priya');
        expect(line).not.toContain('example.invalid');
        expect(line).not.toContain(essay(40));
      }
    }
  });
});
