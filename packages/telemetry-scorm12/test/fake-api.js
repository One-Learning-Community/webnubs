// A SCORM 1.2 test double that is also a fixture: an LMS as a plain object that lies the
// way real ones lie.
//
// WHERE IT LIVES IS PART OF THE DESIGN. Not `@webnubs/protocol-types` — it is not a type,
// and that package holds zero imports on purpose. Not `@webnubs/conformance` — CONF-01
// forbids the suite an import edge to any adapter, and the `register.js` precedent is that
// when the suite needs something the implementation also has, the suite writes its own.
// This is the adapter's instrument, so it lives in the adapter's test tree.
//
// WHAT IT MODELS, AND WHY EACH ONE IS HERE.
//
//  1. EVERY FUNCTION RETURNS A STRING. All eight of them, including the boolean-looking
//     ones: `LMSSetValue` returns `'true'` or `'false'`, never a boolean. An adapter
//     written against a double that returned booleans would pass its own tests and then
//     treat `'false'` as truthy against a real LMS, which is the failure that silently
//     discards a learner's score.
//
//  2. A CALL CAN RETURN THE SUCCESS STRING WHILE HAVING SET AN ERROR CODE. This is the
//     high-severity one. Several real LMSs return `'true'` from `LMSSetValue`
//     and set a non-zero code, so an adapter that trusts the return value believes the
//     score was recorded. The double can produce that exact shape on demand, which is what
//     makes "read `LMSGetLastError()` after every call" a contract a test can enforce
//     rather than a rule in a document.
//
//  3. INTERACTIONS AND `cmi.core.exit` ARE WRITE-ONLY. A read comes back as the empty
//     string. This is the trap: the adapter's most likely mistake is reading its
//     interaction index back on a resumed attempt, and against a permissive LMS that
//     mistake does not produce an error — it produces an index of nothing, and the adapter
//     starts writing at n=0 over the learner's earlier answers. The stricter reading of
//     the specification would set error 404 ("element is write only") on that read; the
//     double deliberately models the PERMISSIVE LMS instead, because that is the one that
//     hides the defect, and a fixture that only models the loud platform proves the
//     adapter safe on the platform that was never the problem. The value IS kept in
//     `store`, so a test can still assert what the adapter wrote — the store is the test's
//     window into a write, the API is the adapter's, and the whole point is that the two
//     differ.
//
//  4. `cmi.student_data.mastery_score` IS READ-ONLY AND DEFAULTS TO THE EMPTY STRING.
//     Many LMSs return empty for an unset mastery score, and `Number('')` is `0` — so an
//     adapter that coerces without an emptiness test makes either everybody pass or
//     nobody, depending on which way it compares. Writing it sets error 403.
//
// THE LIMIT IS IN CHARACTERS, AND THAT IS THE POINT OF THE PARAMETER RATHER THAN AN
// OVERSIGHT. `suspendDataLimitChars` counts CHARACTERS, because characters are what an LMS
// actually enforces: the Moodle client-side validator this models bounds the whole value
// with a `{0,4096}` repetition over a single-code-unit character class, so what it counts
// is UTF-16 code units — and `value.length` is exactly that count.
//
// The adapter measures in BYTES, because `STATE-008` requires encoded bytes of the
// serialised payload and `STATE-009` forbids characters with no exception clause. The gap
// between this parameter's unit and the adapter's unit is not a defect in either: it is
// the documented false positive made executable. Since
// `utf8ByteLength(s) >= s.length >= codePointCount(s)` holds for every string, the byte
// floor can OVER-REFUSE and can never UNDER-DETECT — a payload the adapter refuses may be
// one this double would have accepted, and never the reverse. Writing 3,000 CJK characters
// is what turns that paragraph into a regression test: 3,000 characters is inside a
// 4,096-character limit and 9,000 bytes is well outside a 4,096-byte one. The plan that
// writes the adapter writes that test; this file is the instrument it needs.

/**
 * The SCORM 1.2 error codes this double produces. Not the whole published set — only the
 * ones a call against this data model can actually provoke.
 */
const ERROR_NONE = '0';
const ERROR_READ_ONLY = '403'; // the caller tried to WRITE a read-only element
const ERROR_INCORRECT_DATA_TYPE = '405'; // what a standards-mode LMS reports for an overflow

/**
 * Elements that may be written and must NOT read back. `cmi.interactions.` is matched by
 * prefix because the index is unbounded; the rest are exact.
 */
const WRITE_ONLY_EXACT = new Set(['cmi.core.exit', 'cmi.core.session_time']);
const WRITE_ONLY_PREFIX = 'cmi.interactions.';

const MASTERY_SCORE = 'cmi.student_data.mastery_score';
const SUSPEND_DATA = 'cmi.suspend_data';

function isWriteOnly(element) {
  return WRITE_ONLY_EXACT.has(element) || element.startsWith(WRITE_ONLY_PREFIX);
}

/**
 * Build a recording, replayable SCORM 1.2 API object.
 *
 * @param {object} [options]
 * @param {number} [options.suspendDataLimitChars] The LMS's `cmi.suspend_data` limit, in
 *   CHARACTERS — see the header. 4096 is the published smallest permitted maximum, which
 *   is a floor on what a conformant LMS carries rather than a cap on what it may.
 * @param {(element: string, value: string) => number | {code: number, returns: string}}
 *   [options.failOn] Injected failure. Return `0` for no failure. Return a NUMBER to model
 *   the honest LMS: the code is set and `LMSSetValue` returns `'false'`. Return
 *   `{code, returns: 'true'}` to model the LIAR: the code is set and the call still reports
 *   success. The second form is the one this threat exists for, and it is spelled out rather
 *   than encoded in a flag so that nobody reaches it by accident.
 * @param {string} [options.masteryScore] What `cmi.student_data.mastery_score` reads back
 *   as. Empty by default, which is what many LMSs return for an unset one.
 * @returns {object} The API object, plus `calls`, `commits()`, `store` and the limit.
 */
export function createFakeScorm12Api({
  suspendDataLimitChars = 4096,
  failOn = () => 0,
  masteryScore = '',
} = {}) {
  const store = new Map([[MASTERY_SCORE, masteryScore]]);
  const calls = [];
  let lastError = ERROR_NONE;
  let commits = 0;

  return {
    // The recording surface. `calls` replays in order, which is what lets a test assert
    // the score was written BEFORE the commit rather than merely that both happened.
    calls,
    commits: () => commits,
    store,
    suspendDataLimitChars,

    LMSInitialize() {
      calls.push(['init']);
      lastError = ERROR_NONE;
      return 'true';
    },

    LMSFinish() {
      calls.push(['finish']);
      lastError = ERROR_NONE;
      return 'true';
    },

    LMSGetValue(element) {
      calls.push(['get', element]);
      lastError = ERROR_NONE;
      // Point 3 in the header. The value may well be in `store`; it does not come back.
      if (isWriteOnly(element)) return '';
      return store.get(element) ?? '';
    },

    LMSSetValue(element, value) {
      calls.push(['set', element, value]);

      const injected = failOn(element, value);
      if (injected) {
        const { code, returns } =
          typeof injected === 'number' ? { code: injected, returns: 'false' } : injected;
        lastError = String(code);
        // The write does not land, whichever string comes back. An LMS that reports
        // success and stores the value is not lying about anything.
        return returns;
      }

      if (element === MASTERY_SCORE) {
        lastError = ERROR_READ_ONLY;
        return 'false';
      }

      if (element === SUSPEND_DATA && value.length > suspendDataLimitChars) {
        // Characters, per the header. `value.length` is UTF-16 code units, which is what
        // the platform validator this models counts.
        lastError = ERROR_INCORRECT_DATA_TYPE;
        return 'false';
      }

      store.set(element, value);
      lastError = ERROR_NONE;
      return 'true';
    },

    LMSCommit() {
      calls.push(['commit']);
      commits += 1;
      lastError = ERROR_NONE;
      return 'true';
    },

    // The error code is per-call and is cleared by the next successful one, which is how a
    // real LMS behaves and is load-bearing for an adapter that reads it after EVERY call.
    // A sticky code would poison every reading after the first failure, and the adapter's
    // own tests would then report failures that never happened.
    LMSGetLastError() {
      return lastError;
    },

    LMSGetErrorString(code) {
      return `error ${code}`;
    },

    LMSGetDiagnostic(code) {
      return `diagnostic ${code}`;
    },
  };
}

/**
 * The eight functions SCORM 1.2 defines, as a roster.
 *
 * Exported so a test can iterate the whole set rather than the subset somebody remembered,
 * and so renaming one fails loudly instead of silently shrinking the check.
 */
export const SCORM_12_FUNCTIONS = Object.freeze([
  'LMSInitialize',
  'LMSFinish',
  'LMSGetValue',
  'LMSSetValue',
  'LMSCommit',
  'LMSGetLastError',
  'LMSGetErrorString',
  'LMSGetDiagnostic',
]);

/**
 * The codes this double can set, exported so a test names a code rather than a digit.
 */
export const FAKE_SCORM_ERRORS = Object.freeze({
  none: ERROR_NONE,
  readOnly: ERROR_READ_ONLY,
  incorrectDataType: ERROR_INCORRECT_DATA_TYPE,
});
