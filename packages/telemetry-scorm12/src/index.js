// The SCORM 1.2 adapter: the seam the viewer is handed.
//
// EVERYTHING THIS MODULE NEEDS FROM ITS ENVIRONMENT IS A CONSTRUCTION ARGUMENT. The
// browsing context to start the search from, the search function itself, the declared
// capacity, the content instance identifier, and the logger. None of them is read from a
// global, which is the discipline `find-api.js` established for the same reason: a module
// that reaches for its environment can only be exercised against a real one, and a real LMS
// inside a unit test is not available at any price.
//
// THE CONTENT INSTANCE IDENTIFIER COMES FROM THE EMBEDDER, NOT FROM THE PLATFORM. It would
// be easy to read it out of the platform's launch parameters, and doing so would put a
// platform concept into the state key. The standalone page and the studio preview have no
// launch parameters and would then have no way to produce the same key, so identical
// content would store its state somewhere else depending on where it was opened —
// which is precisely the property `ENVELOPE-013` is written to prevent.
//
// CAPACITY IS DECLARED HERE AND OVERRIDABLE BY AN OPERATOR, AND THAT IS RESOLUTION 1'S
// OPERATIVE CONSEQUENCE. The viewer holds no budget constant of its own: it takes
// `capacityBytes` off the adapter and passes it into the measurement. `STATE-011` says a
// host must not refuse a payload over 4096 bytes where its store carries more, and a viewer
// with a constant to clamp to is a viewer that will eventually clamp to it. With the number
// coming from the adapter there is nothing to clamp to, so compliance is structural rather
// than remembered.
//
// TWO THINGS THIS ADAPTER MUST NEVER DO, WRITTEN HERE BECAUSE BOTH ARE TEMPTING.
//
//  1. IT MUST NOT READ ITS INTERACTION INDEX BACK FROM THE PLATFORM. Every
//     `cmi.interactions.n.*` element is write-only in this target, and the count element is
//     not a source of truth on a resumed attempt. A permissive platform answers that read
//     with the empty string and no error, so the adapter starts writing at index zero over
//     the learner's earlier answers and nothing anywhere reports a problem. The adapter
//     keeps its own counter; the duplication a fresh counter causes on a resumed attempt is
//     accepted, because point 2 forbids removing it anyway.
//
//  2. IT MUST NOT DE-DUPLICATE. `TELEMETRY-024` requires two identical events emitted in
//     sequence to be recorded as two, and `TELEMETRY-025` forbids de-duplication outright.
//     A learner who answers the same item the same way twice has done something a report
//     may legitimately care about, and the events are identical precisely because the
//     vocabulary carries no timestamp and no sequence number to tell them apart. Deciding
//     two events are the same event is not this adapter's call to make.
//
// This module imports `./find-api.js`, `./project.js`, `./suspend.js`, and
// `measureStateBytes` from `@webnubs/protocol-types/state` — the last of which is the
// repository's one implementation of the byte measurement, deliberately reused rather than
// re-derived so that a widget author, an adapter author and a test all get the same number.

import { measureStateBytes } from '@webnubs/protocol-types/state';

import { DEFAULT_MAX_TRIES, findApi as defaultFindApi } from './find-api.js';
import { projectScored, SCORE_MAX, SCORE_MIN } from './project.js';
import { measureStateFraming, parseState, serialiseState } from './suspend.js';

/**
 * The declared capacity this adapter defaults to, in encoded bytes.
 *
 * THE NUMBER IS PROVISIONAL AND THE MARKER STAYS ON IT. `D-05` defers verification against
 * a real platform store deliberately, and this resolution is what makes that deferral cheap
 * rather than dangerous: because the capacity is a constructor option, correcting the number
 * later is a configuration change and not a code change. Removing the provisional marker, or
 * closing this phase's research flag, would convert a decision that was deferred into one
 * that was made by forgetting.
 *
 * It is the SCORM 1.2 `cmi.suspend_data` figure, which that specification writes as a
 * *smallest permitted maximum* — the least a conformant platform must carry, not the most it
 * may. `STATE-010` uses the identical concept in the identical words, which is why the two
 * numbers agree and why neither is a cap.
 */
export const DEFAULT_SUSPEND_CAPACITY_BYTES = 4096;

/**
 * Where the declared capacity came from.
 *
 * `STATE-018` requires a failed write to reach an operator, and a byte count alone does not
 * do that job: an administrator reading "refused, 4700 bytes, capacity 4096" cannot tell a
 * conservative default from a figure somebody verified against their own store. The
 * provenance is what separates "this platform really is full" from "nobody has told the
 * adapter how much room it has".
 */
export const CAPACITY_PROVENANCE = Object.freeze({
  default: 'default-provisional',
  operator: 'operator-declared',
});

/**
 * The pass threshold used when content declares none and the platform has none either.
 *
 * `D-04` gives the authority to content first and to the platform's mastery value only as a
 * fallback, and says nothing about both being absent — because for a scored widget both
 * being absent is an authoring gap rather than a configuration. It still has to resolve to
 * something, and the direction of the error is the whole decision.
 *
 * A low default reports passes nobody earned. A high one under-reports. Between a mistake
 * that overstates a learner's achievement and one that understates it, this adapter takes
 * the understating one — the same trade Resolution 1 makes for the byte floor, for the same
 * reason: an over-refusal is visible and correctable, and an over-acceptance is neither.
 *
 * Reaching this value is always accompanied by an operator diagnostic. A silent default
 * here would be a pedagogical policy nobody declared, applied to every learner.
 */
export const DEFAULT_PASS_THRESHOLD = 1;

/** The platform's "no error" code, as the string its getter returns. */
const NO_ERROR = '0';

const SUSPEND_DATA = 'cmi.suspend_data';
const MASTERY_SCORE = 'cmi.student_data.mastery_score';
const EXIT = 'cmi.core.exit';
const INTERACTIONS = 'cmi.interactions';

/**
 * The published ceiling on a `student_response`, in UTF-16 CODE UNITS.
 *
 * ── WHAT THE NUMBER IS AND HOW WELL IT IS KNOWN ──
 *
 * This target specifies a `fill-in` student response as an alphanumeric string of up to 255
 * characters. THE FIGURE IS CORROBORATED BY TWO SECONDARY SOURCES AND NOT BY THE PRIMARY
 * RUN-TIME MANUAL, which was not retrievable when this was written — so it is a well-attested
 * number rather than a verified one, and everything below is arranged so that being wrong
 * about it costs one line. Nothing branches on it except a diagnostic: no value is refused,
 * truncated or altered because of it, so a wrong number produces a wrong warning and never a
 * wrong record.
 *
 * ── WHY IT IS APPLIED TO EVERY INTERACTION TYPE AND NOT ONLY TO `fill-in` ──
 *
 * `cmi.interactions.n.student_response` is one element with one storage whatever type was
 * written beside it, and the failure being removed here is SILENCE. A type whose real ceiling
 * turns out to be higher costs one over-warning, which an operator can read and dismiss. A
 * type this stayed quiet about costs a learner's answer, silently, in a record nobody
 * re-reads. That is the adapter's standing trade — an over-refusal is visible and correctable
 * and an over-acceptance is neither — transposed from the score axis to this one.
 *
 * ── WHY CODE UNITS, WHICH IS THE UNIT QUESTION THIS REPOSITORY ALREADY HAS A DISCIPLINE FOR ──
 *
 * A string's UTF-8 byte length is never below its UTF-16 code-unit length, which is never
 * below the number of code points in it — so the unit decides the direction of the error. The
 * suspend-data rule measures BYTES because `STATE-008` names encoded bytes and a byte floor
 * can only over-refuse, which is the right choice for a rule that REFUSES. This is not that
 * rule. It warns, so its failure mode is the opposite one, and the unit is chosen to avoid
 * under-warning:
 *
 *   - CODE POINTS would under-warn. 250 emoji are 250 code points and 500 code units; a
 *     platform counting code units rejects that value while this stayed silent.
 *   - BYTES would over-warn systematically. A 200-character CJK answer is 600 bytes and well
 *     inside the ceiling; warning on it would fire on ordinary correct values in every
 *     non-Latin deployment, and a diagnostic that cries wolf on correct data is silence with
 *     extra steps.
 *   - CODE UNITS are what the platform validators actually count — the same quantity
 *     `value.length` returns, and the same one the Moodle-shaped validator modelled in
 *     `test/fake-api.js` bounds with a single-code-unit repetition.
 *
 * ── AND WHY THIS IS NOT THE ADMISSION PATH `byte-vs-character.test.js` FORBIDS ──
 *
 * That file asserts against this source text that no admission path anywhere tests a string's
 * length against a capacity, and that there is no character-counting mode to switch on. Both
 * still hold and this constant is not an exception to either: nothing is admitted or refused
 * on the comparison below, there is no option that switches it, and the state path — which is
 * what those prohibitions are about — does not read it. It decides what gets SAID, never what
 * gets stored.
 */
const RESPONSE_CEILING_CODE_UNITS = 255;

/**
 * What this target's choice and sequencing grammars separate members with.
 *
 * A CONSTANT SO THAT THE JOINER AND THE AMBIGUITY CHECK CANNOT DISAGREE. They are the two
 * halves of one fact — this is what a member may not contain, and this is what members are
 * joined by — and written twice they would drift, leaving a check that no longer detects the
 * thing the joiner still does. There is no option that changes it: the character is the
 * target's, not this adapter's.
 */
const RESPONSE_SEPARATOR = ',';

/**
 * The neutral item kinds mapped onto this target's interaction types.
 *
 * Six of the seven have a counterpart. `other` — which `TELEMETRY-009`'s rationale calls the
 * pressure-release valve that keeps the other six honest — maps to the target's own
 * open-ended type, which is the closest thing this data model has to the same idea.
 */
const ITEM_KIND_TO_TYPE = Object.freeze({
  choice: 'choice',
  'text-entry': 'fill-in',
  numeric: 'numeric',
  matching: 'matching',
  ordering: 'sequencing',
  rating: 'likert',
  other: 'performance',
});

/**
 * The neutral judgements mapped onto this target's interaction results.
 *
 * THREE OF THE FOUR ARE A RENAMING. THE FOURTH IS A SECOND LOSSY PROJECTION AND IT IS
 * D-03's CLASS. `TELEMETRY-010` defines `partial`; SCORM 1.2's result vocabulary has no
 * equivalent, and the only two candidates are the wrong verdict or a decimal. The decimal is
 * rejected because the neutral event carries no fraction to put in it — `weight` is an
 * item's relative contribution and explicitly not a score — so producing one would mean
 * inventing a number and recording it as if the widget had said it. The wrong verdict is
 * chosen instead: it loses information, which is what a lossy projection does, rather than
 * fabricating it.
 *
 * An absent judgement resolves to the neutral result, because `TELEMETRY-011` makes an
 * omitted judgement and an explicit `unjudged` the same fact.
 */
const JUDGEMENT_TO_RESULT = Object.freeze({
  correct: 'correct',
  incorrect: 'wrong',
  // The second lossy projection in the system. See this constant's header.
  partial: 'wrong',
  unjudged: 'neutral',
});

/**
 * Wrap the platform API so that every call into it is followed by a read of the error code.
 *
 * THE SETTER'S RETURN VALUE IS DISCARDED, AND ITS ABSENCE FROM THIS FILE IS THE POINT
 * (Pitfall 4). `LMSSetValue` returns a string rather than a boolean, and several
 * real platforms return the SUCCESS string while having set a non-zero error code — so an
 * adapter that consulted the return believes a score was recorded that was not. The
 * defence is not a rule about being careful with the return value; it is that there is no
 * expression in this module that reads one. The error code is the only evidence, it is read
 * after every call without exception, and a non-zero code is a loud failure rather than a
 * log line.
 *
 * @param {Record<string, Function>} api The platform API object.
 * @param {{error: Function}} logger
 * @returns {Record<string, Function>}
 */
function withErrorChecking(api, logger) {
  /**
   * @param {string} operation
   * @param {string} [element]
   * @returns {{ok: boolean, code?: string}}
   */
  function check(operation, element) {
    const code = String(api.LMSGetLastError());
    if (code === NO_ERROR) return { ok: true };

    // Loud. The element name is what routes the support ticket, the code is what an
    // administrator looks up, and the platform's own two strings are what distinguish
    // "you wrote a read-only element" from "the store is full".
    logger.error(
      `[scorm12] ${operation}${element === undefined ? '' : ` ${element}`} failed: ` +
        `code ${code} — ${String(api.LMSGetErrorString(code))} ` +
        `(${String(api.LMSGetDiagnostic(code))})`,
    );
    return { ok: false, code };
  }

  return {
    initialize() {
      api.LMSInitialize('');
      return check('LMSInitialize');
    },
    /** @param {string} element */
    get(element) {
      const value = String(api.LMSGetValue(element));
      return { ...check('LMSGetValue', element), value };
    },
    /**
     * @param {string} element
     * @param {string} value
     */
    set(element, value) {
      // The return value is deliberately not captured. See this function's header.
      api.LMSSetValue(element, value);
      return check('LMSSetValue', element);
    },
    commit() {
      api.LMSCommit('');
      return check('LMSCommit');
    },
    finish() {
      api.LMSFinish('');
      return check('LMSFinish');
    },
  };
}

/**
 * Build the state key for one widget within this adapter's content instance.
 *
 * LENGTH-PREFIXED RATHER THAN JOINED, because a plain join is not injective: with a `:`
 * separator the pair `('a:b', 'c')` and the pair `('a', 'b:c')` produce the same key, and
 * two widgets would then share a state slot. The prefix costs a handful of bytes and
 * removes the collision by construction rather than by a rule about which characters an
 * identifier may contain.
 *
 * @param {string} contentInstanceId
 * @param {string} widgetId
 * @returns {string}
 */
function stateKey(contentInstanceId, widgetId) {
  return `${contentInstanceId.length}:${contentInstanceId}:${widgetId}`;
}

/**
 * Where the viewer's own record of what it observed is kept in `cmi.suspend_data`.
 *
 * EVERY WIDGET KEY BEGINS WITH A DIGIT — it is {@link stateKey}'s length prefix — and this one
 * begins with `host:`, so no widgetId, whatever characters ENVELOPE-007 lets it carry, can
 * produce it. That is what lets the record sit in the same flat map as the widgets' state
 * without a second layout, a version marker, or a reader for the old one.
 *
 * @param {string} contentInstanceId
 * @returns {string}
 */
export function hostRecordKey(contentInstanceId) {
  return `host:${contentInstanceId.length}:${contentInstanceId}`;
}

/**
 * Describe the search that was performed, for the operator diagnostic.
 *
 * THIS IS A DESCRIPTION AND NOT A SECOND SEARCH, and the difference is enforced by what it
 * reads: it walks `parent` and never touches the API property at any level. A helper that
 * read the API property would be a duplicate of the discovery walk, free to disagree with it
 * after any edit, and the operator would then be handed a report of a search that did not
 * happen.
 *
 * What an operator can act on is how far up the ancestor chain was reachable — a short
 * answer usually means a cross-origin boundary — and whether there was an opener to try at
 * all. Neither is derivable from the walk's return value, which is `null` for every way of
 * not finding an API.
 *
 * @param {unknown} start
 * @param {number} cap
 * @returns {{ancestorDepthReached: number, cappedAt: number, openerPresent: boolean}}
 */
function describeSearch(start, cap) {
  let current = start;
  let depth = 0;
  /** @type {boolean} */
  let openerPresent;

  try {
    openerPresent = /** @type {{opener?: unknown}} */ (start)?.opener != null;
  } catch {
    // Reading `opener` across an origin boundary throws. "Could not look" and "was not
    // there" are the same fact for a diagnostic whose job is to say what was searched.
    openerPresent = false;
  }

  while (depth < cap) {
    /** @type {unknown} */
    let parent;
    try {
      parent = /** @type {{parent?: unknown}} */ (current)?.parent;
    } catch {
      // Cross-origin, or nothing there. Either way the chain ends here and the depth
      // reached is the fact worth reporting. No binding on the catch: there is no thrown
      // value in scope for a later edit to log.
      break;
    }
    if (parent == null || parent === current) break;
    current = parent;
    depth += 1;
  }

  return { ancestorDepthReached: depth, cappedAt: cap, openerPresent };
}

/**
 * Render a learner's response as the string this data model carries.
 *
 * An array becomes the comma-separated identifier list this target's choice type specifies.
 * A string travels as itself. Anything else is serialised, because the alternative is
 * `String(value)` producing `[object Object]` and recording nothing.
 *
 * ── THE STRING BRANCH IS A DELIBERATE PASS-THROUGH, NOT AN UNFINISHED ONE ──
 *
 * `return response` performs no truncation, no escaping, no normalisation and no length
 * check, and every one of those absences is a decision rather than a gap somebody has not
 * reached yet. Until the Short Answer widget this branch only ever carried author-supplied
 * identifiers, so the question never arose; it now carries whatever a learner typed, which is
 * the first value in this system that nobody chose in advance and the first that cannot be
 * reconstructed if this function alters it.
 *
 * WHAT THE PASS-THROUGH DEPENDS ON is that somebody is told when the record may not hold what
 * the learner wrote. `RESPONSE_CEILING_CODE_UNITS` and the diagnostic at the `item.responded`
 * write site are that dependency made executable, and the full argument — including what
 * refusing and truncating would each have cost — lives there, beside the code that acts on
 * it. `test/overlong-response.test.js` is where it is asserted against both a permissive and
 * a standards-mode platform.
 *
 * A FUTURE AUTHOR ADDING A LENGTH RULE HERE SHOULD READ THAT COMMENT FIRST. A rule in this
 * function would apply to every interaction type and to the state codec's callers alike, it
 * would have no element name and no logger in scope to report itself with, and it would make
 * a silent edit at the one point where nothing downstream could tell the edited value from
 * the original.
 *
 * THE SAME GOES FOR ESCAPING THE SEPARATOR, AND THAT ONE HAS ALREADY BEEN ASKED. A member
 * containing {@link RESPONSE_SEPARATOR} is indistinguishable in the joined string from two
 * members, so `['a,b']` and `['a', 'b']` render identically — which on a `sequencing` item
 * means the record reports an order the learner did not build. Escaping is refused because
 * this target's grammars have no escape and a receiving system would read the backslash as
 * data, making the record wrong for every reader instead of only for the affected one. The
 * ambiguity is DETECTED AND REPORTED at the `item.responded` write site, where there is an
 * element name and a logger, and the value goes through unaltered.
 *
 * @param {unknown} response
 * @returns {string}
 */
function renderResponse(response) {
  if (typeof response === 'string') return response;
  if (Array.isArray(response)) {
    return response.map((member) => String(member)).join(RESPONSE_SEPARATOR);
  }
  return JSON.stringify(response) ?? '';
}

/**
 * Create the SCORM 1.2 adapter.
 *
 * @param {object} [options]
 * @param {object} [options.startWindow] The content's TOP-LEVEL browsing context, injected.
 * @param {Function} [options.findApi] The discovery walk. Injected so a test hands in a
 *   chain or a double directly; defaults to this package's own.
 * @param {number} [options.maxTries] Passed through to the discovery walk.
 * @param {number} [options.suspendDataCapacityBytes] The platform store's capacity in
 *   ENCODED BYTES. Supplying it is the `STATE-011` escape valve, exercised deliberately by
 *   an operator who has verified their platform rather than guessed by code. Omitting it
 *   takes {@link DEFAULT_SUSPEND_CAPACITY_BYTES} and records the provenance as defaulted.
 * @param {string} options.contentInstanceId From the embedder — see this module's header.
 * @param {number} [options.passThreshold] The content's pass threshold, on the neutral 0-to-1
 *   scale. `D-04` gives content the authority; omit it and the platform's mastery value is
 *   consulted, and only then the documented default.
 * @param {{error: Function, warn?: Function, info?: Function}} [options.logger]
 * @returns {object} The adapter.
 */
export function createScorm12Adapter(options = {}) {
  const {
    startWindow,
    findApi = defaultFindApi,
    maxTries,
    suspendDataCapacityBytes,
    contentInstanceId,
    passThreshold,
    logger = console,
  } = options;

  if (typeof contentInstanceId !== 'string' || contentInstanceId === '') {
    throw new TypeError('createScorm12Adapter requires a non-empty contentInstanceId');
  }

  // An explicit `undefined` check rather than a default parameter, because a default
  // parameter cannot tell "omitted" from "supplied, and it happens to equal the default".
  // The provenance is the whole difference between those two for an operator reading a
  // refusal (STATE-018), so it has to be decided where the difference still exists.
  const declared = suspendDataCapacityBytes !== undefined;
  if (declared && (!Number.isInteger(suspendDataCapacityBytes) || suspendDataCapacityBytes <= 0)) {
    throw new TypeError(
      `suspendDataCapacityBytes must be a positive integer number of bytes; received ${String(
        suspendDataCapacityBytes,
      )}`,
    );
  }

  const capacityBytes = declared ? suspendDataCapacityBytes : DEFAULT_SUSPEND_CAPACITY_BYTES;
  const capacityProvenance = declared ? CAPACITY_PROVENANCE.operator : CAPACITY_PROVENANCE.default;

  const found = findApi(startWindow, maxTries === undefined ? undefined : { maxTries });
  const platform = found == null ? null : withErrorChecking(found, logger);

  /**
   * The whole-attempt state map.
   *
   * When a platform was found this mirrors what is in its suspend field; when none was, it
   * IS the store. One map and one code path either way — the third absence state is a
   * different backing store, not a different adapter.
   *
   * @type {Map<string, unknown>}
   */
  const state = new Map();
  let loaded = false;

  /**
   * The recording sink, present only when no platform was found.
   *
   * `null` when connected, rather than an empty array, so that "which mode is this adapter
   * in" is one observable fact with one answer. An always-present sink would let a test
   * assert against a sink nothing is writing to and pass.
   *
   * @type {{events: unknown[]} | null}
   */
  const sink = platform === null ? { events: [] } : null;

  let initialised = false;
  let interactionCount = 0;
  let stateStored = false;
  let droppedProgressReported = false;
  let droppedUnscoredReported = false;
  let finished = false;

  /**
   * Initialise the platform session, exactly once.
   *
   * ONCE, AND ON FIRST CONTACT RATHER THAN ON THE ATTEMPT-START VERB. The obvious binding is
   * to `attempt.started`, and it is wrong for a reason `TELEMETRY-007` states directly: a
   * widget restoring saved state has connected and has NOT started a new attempt, so its
   * state read legitimately precedes the first attempt-start event — and this target forbids
   * any data-model call before initialisation. Binding initialisation to the verb would
   * therefore read the suspend field from an uninitialised session on every resumed attempt.
   * Binding it to first contact satisfies both: the attempt-start path calls this too, and
   * the call is idempotent, so "attempt start initialises, once" remains true.
   */
  function ensureInitialised() {
    if (initialised || platform === null) return;
    initialised = true;
    platform.initialize();
  }

  function ensureLoaded() {
    if (loaded) return;
    loaded = true;
    if (platform === null) return;

    ensureInitialised();
    const read = platform.get(SUSPEND_DATA);
    if (!read.ok) return;

    const parsed = parseState(read.value);
    if (parsed === null) return;
    for (const key of Object.keys(parsed)) state.set(key, parsed[key]);
    stateStored = state.size > 0;
  }

  /**
   * Resolve the pass threshold, once, per `D-04`.
   *
   * Content governs. The platform's mastery value is consulted ONLY when content omitted
   * one, because content has to mean the same thing standalone, in studio preview and under
   * every adapter — a threshold owned by the platform makes identical content score
   * differently depending on where it was opened, and leaves the standalone path with no
   * threshold at all.
   *
   * AN EMPTY MASTERY VALUE MEANS ABSENT, NOT ZERO, AND THE TEST FOR IT COMES BEFORE THE
   * COERCION (Pitfall 9). Many platforms return the empty string for an unset mastery score
   * and `Number('')` is `0`, so an adapter that coerces first makes either everybody pass or
   * nobody depending on the direction of its comparison — and produces plausible reports
   * forever while doing it.
   *
   * @returns {number}
   */
  function resolvePassThreshold() {
    if (typeof passThreshold === 'number' && Number.isFinite(passThreshold)) {
      return passThreshold;
    }

    if (platform !== null) {
      ensureInitialised();
      const read = platform.get(MASTERY_SCORE);
      const raw = read.ok ? read.value.trim() : '';

      // The emptiness test, before any coercion. See this function's header.
      if (raw !== '') {
        const mastery = Number(raw);
        // The mastery value is on the platform's own score scale, not the neutral 0-to-1
        // one, so it is converted rather than compared directly. A value that does not land
        // inside the neutral range after conversion is not a threshold this adapter can act
        // on, and using it anyway would silently pass or fail everybody.
        const converted = (mastery - SCORE_MIN) / (SCORE_MAX - SCORE_MIN);
        if (Number.isFinite(converted) && converted >= 0 && converted <= 1) return converted;

        logger.error(
          `[scorm12] the platform's mastery score ${JSON.stringify(raw)} does not convert to ` +
            `a threshold inside the neutral 0-to-1 range; falling back to ` +
            `${DEFAULT_PASS_THRESHOLD}.`,
        );
        return DEFAULT_PASS_THRESHOLD;
      }
    }

    logger.error(
      `[scorm12] no pass threshold: the content declared none and the platform has none ` +
        `either. Falling back to ${DEFAULT_PASS_THRESHOLD}, which passes only a fully ` +
        `correct attempt. Declare one in the content — a scored widget without a threshold ` +
        `is an authoring gap, not a configuration.`,
    );
    return DEFAULT_PASS_THRESHOLD;
  }

  // Resolved at construction, per D-04, so the number is settled before the first score
  // arrives and a resumed attempt cannot silently acquire a different one mid-session.
  const resolvedPassThreshold = resolvePassThreshold();

  if (platform === null) {
    // THE THIRD ABSENCE STATE. Not an error, and NOT A WIDGET-VISIBLE STATE. State goes to
    // the in-memory map above and telemetry to the sink; nothing is rendered to the learner,
    // who cannot act on it, and the widget must not branch on it. Exactly one diagnostic,
    // naming the search that was performed — the person who can act on this is whoever
    // assembled the page, and they read consoles. This is also how the standalone preview
    // and the harness application run, which is why it is a normal mode rather than a
    // degraded one.
    const search = describeSearch(
      startWindow,
      maxTries === undefined ? DEFAULT_MAX_TRIES : maxTries,
    );
    logger.error(
      `[scorm12] no platform API found; learner state and telemetry are being kept in ` +
        `memory for this session only. Search performed: ${search.ancestorDepthReached} ` +
        `ancestor level(s) reachable of a maximum ${search.cappedAt}; opener ` +
        `${search.openerPresent ? 'present and searched' : 'absent, not searched'}.`,
    );
  }

  return {
    /**
     * The declared capacity, in encoded bytes. The viewer passes THIS into the measurement
     * rather than holding a constant of its own.
     */
    capacityBytes,

    /** `'default-provisional'` or `'operator-declared'`. See {@link CAPACITY_PROVENANCE}. */
    capacityProvenance,

    /**
     * What this adapter's own framing costs, for the record the given entries would produce.
     *
     * A CALLABLE AND NOT A NUMBER, BECAUSE NO NUMBER IS CORRECT. `STATE-012` puts the host's
     * own bookkeeping inside the same whole-attempt total as the widgets' payloads, and this
     * adapter's bookkeeping is a quoted state key and a separator per entry — so it is a
     * function of which widgets are present and how long their identifiers are. Since
     * `ENVELOPE-007` bounds no `widgetId` length, a constant declared here would be wrong for
     * some conformant attempt, and wrong in the direction that admits a write this store will
     * then refuse.
     *
     * THIS IS THE REASON THE VIEWER CANNOT COMPUTE IT. Each entry's `widgetId` is mapped
     * through THIS adapter's `stateKey` within THIS adapter's `contentInstanceId` — a length
     * prefix, a separator, and a content instance the viewer was never told about, since
     * `ENVELOPE-013` puts that component with the host's own enclosing context, which here is
     * a construction argument. A viewer that reproduced it would be modelling the adapter's
     * encoding, which `packages/viewer/src/allocator.js`'s header refuses.
     *
     * The measurement itself lives beside {@link serialiseState}, in `suspend.js`, and this
     * function only supplies the keys. Two implementations of one encoding, free to disagree,
     * is the defect the arrangement exists to remove.
     *
     * @param {ReadonlyArray<{widgetId: string, bytes: number}>} entries The entries the record
     *   would hold if the write under consideration were committed. Only the identifiers are
     *   read; `bytes` is the allocator's own business and is deliberately not consulted here.
     * @returns {number} Encoded UTF-8 bytes (`STATE-008`), never characters (`STATE-009`).
     */
    hostBookkeepingBytes(entries, { hostRecord = false } = {}) {
      const keys = entries.map((entry) => stateKey(contentInstanceId, entry.widgetId));
      // The viewer's record is never one of `entries`; it arrives as this flag, and its key is
      // one more entry in the same map.
      if (hostRecord) keys.push(hostRecordKey(contentInstanceId));
      return measureStateFraming(keys);
    },

    /** Whether a platform API was found. `false` is the third absence state, not an error. */
    connected: platform !== null,

    /**
     * The recording sink, or `null` when a platform was found. See the declaration above.
     */
    sink,

    /** The threshold `D-04` resolved at construction. Exposed so an operator can read it. */
    passThreshold: resolvedPassThreshold,

    /**
     * Record one neutral telemetry event against the platform.
     *
     * Returns nothing and never throws at its caller. `CHANNEL-017` makes the recording
     * service fire-and-forget precisely so that telemetry is not a blocking step of a
     * widget's own rendering, and a throw here would make it one in the worst way — on the
     * error path, at submit time.
     *
     * THE SWITCH NAMES EVERY VERB THE VOCABULARY DEFINES, AND THAT IS AN OBLIGATION ON
     * WHOEVER ADDS ONE RATHER THAN A PROPERTY OF THE LANGUAGE. This file used to claim that
     * "a fifth verb added by a specification minor fails to typecheck at every caller before
     * it ever reaches this file". It does not: this is plain JavaScript, nothing typechecks
     * anything here, and the fifth verb — `result.unscored` — duly arrived and fell to the
     * `default` clause, where it was reported to operators as "unrecognised". The claim was
     * false when it was written and its falseness is what let the drop go unnoticed.
     *
     * What actually holds the line is the case list below plus the tests that drive every
     * verb in `packages/protocol-types/src/telemetry.ts` through this function. A verb added
     * to the vocabulary without a case here fails those, which is a check that runs rather
     * than a check that was assumed.
     *
     * DECLINING TO PROJECT IS NOT THE SAME AS NOT RECOGNISING. Two of the cases below record
     * their event and write nothing to the data model, because this target has no field that
     * could carry the fact without misstating it. Each says so, once, in a line addressed to
     * the operator who can act on it. The `default` clause is for a verb this adapter has
     * genuinely never been taught, and it is loud for the same reason: a dropped verb is
     * indistinguishable in a report from a verb nobody has built a report for yet.
     *
     * NOTHING HERE DE-DUPLICATES. Two identical events in sequence are written twice
     * (`TELEMETRY-024`, `TELEMETRY-025`).
     *
     * @param {{verb: string, payload: Record<string, unknown>, extensions?: object}} event
     * @returns {void}
     */
    recordEvent(event) {
      // Extensions are dropped, all of them, because no namespace is registered with this
      // adapter and TELEMETRY-034 makes dropping the default. There is nowhere in this data
      // model to forward them to in any case; `event.extensions` is read nowhere below, and
      // that absence is the mechanism rather than a rule about remembering.
      switch (event.verb) {
        case 'attempt.started': {
          // Initialisation, once. See ensureInitialised for why it is not exclusive to this
          // branch. Nothing else is written: TELEMETRY-005 makes this payload empty, and
          // this target has no element that means "an attempt began".
          ensureInitialised();
          if (sink !== null) sink.events.push(event);
          return;
        }

        case 'item.responded': {
          ensureInitialised();
          if (sink !== null) {
            sink.events.push(event);
            return;
          }

          const payload = /** @type {Record<string, any>} */ (event.payload);
          // THE ADAPTER'S OWN COUNTER, READ FROM NOWHERE. See this module's header, point 1.
          // It is incremented per event and never reconciled against the platform, so a
          // resumed attempt restarts the index and duplicates — which is the accepted cost,
          // because de-duplicating is forbidden anyway.
          const n = interactionCount;
          interactionCount += 1;

          const at = `${INTERACTIONS}.${n}`;
          platform.set(`${at}.id`, String(payload.itemId));
          platform.set(
            `${at}.type`,
            ITEM_KIND_TO_TYPE[/** @type {keyof typeof ITEM_KIND_TO_TYPE} */ (payload.itemKind)] ??
              ITEM_KIND_TO_TYPE.other,
          );
          // ── THE OVERLONG RESPONSE, AND THE DECISION IS PASS THROUGH AND SAY SO ──
          //
          // Three behaviours were available and each of them is a different answer to "who
          // owns this field's limit". THE PLATFORM DOES, so the value is written unaltered
          // and the platform's own verdict is what lands in the record.
          //
          // REFUSING LOUDLY at this ceiling was the option the house position first seems to
          // argue for, and it was rejected on what it costs. The number below is corroborated
          // by two secondary sources and not by the primary manual, and it is a FLOOR on what
          // a conformant platform must accept rather than a cap on what it may — so an adapter
          // refusing at it would throw away answers that many real platforms would have kept,
          // on a figure this project is not certain of, and the learner's work would reach the
          // record as nothing at all. Refusing to write a score somebody has not earned costs
          // nobody anything; refusing to write an answer somebody did write destroys it.
          //
          // TRUNCATING was rejected outright. A truncation is a changed answer, and the field
          // is read by a human grader who has no way to tell an answer that stopped from an
          // answer that was cut. Loud truncation is still a wrong string in the record with a
          // correct log line somewhere else.
          //
          // WHAT PASS-THROUGH DEPENDS ON, AND THE `logger.error` BELOW IS THAT DEPENDENCY MADE
          // EXECUTABLE. On a standards-mode platform the argument is complete already: the
          // write is rejected with error 405 and `withErrorChecking` reports it by element
          // name, loudly, with no help from here. The permissive platform is the hole — it
          // accepts the write, stores a silently truncated copy, sets no error code, and
          // NOTHING anywhere reports that a learner's answer was shortened. Measured against
          // this package's own double, which models exactly that platform: zero diagnostics.
          // So the fact is reported here, BEFORE the write and independently of the platform's
          // answer, which is the only point at which both a permissive and a strict platform
          // produce a notice.
          //
          // THE VALUE IS NOT IN THE LINE, AND THAT IS A REQUIREMENT RATHER THAN RESTRAINT. A
          // free-text answer is the learner's, an operator log is not a place for it, and this
          // is the one diagnostic in the module whose subject is a string a learner typed. The
          // length and the element name are what route the problem; the answer itself adds
          // nothing an operator can act on.
          const rendered = renderResponse(payload.response);
          // ── THE IDENTIFIER THAT CONTAINS THE SEPARATOR, AND THE DECISION IS THE SAME ONE ──
          //
          // `renderResponse` joins an array with `,` and escapes nothing, so `['a,b']` and
          // `['a', 'b']` produce the identical `student_response` of `a,b`. Nothing constrains
          // an authored identifier to exclude the character, and nothing downstream can tell
          // the two apart. For a choice item that loses a set membership; for `sequencing` —
          // where the joined list IS the learner's ordering — the record reports a sequence
          // the learner did not build.
          //
          // ESCAPING WAS REJECTED, AND NOT ON TASTE. This target's choice and sequencing
          // grammars have no escape, so a receiving system reads a backslash as part of an
          // identifier: the record would be wrong in a new way rather than right, and it would
          // be wrong for every reader instead of only for the affected one.
          //
          // REFUSING IN THE FORM SCHEMA WAS THE FIRST CANDIDATE AND IS NOT AVAILABLE.
          // `FORM-041` forbids `pattern` in a form schema — a regular expression is a program
          // the render-time validator compiles from the widget's own string and runs on every
          // keystroke — and its own remedy names this place: "enforce the constraint in the
          // widget's own code, where it is reviewed as code". It does not belong in a WIDGET's
          // code either, because a widget must not encode one adapter's grammar; the neutral
          // event carries a proper array and is not lossy. The loss is created by this
          // projection, so it is reported by this projection.
          //
          // SO THE VALUE IS WRITTEN UNCHANGED AND THE AMBIGUITY IS REPORTED, which is exactly
          // the overlong-response decision above and for the same reason: the alternative to
          // saying so is a record that is silently wrong. The identifiers ARE in the line —
          // unlike the overlong case, where the subject is a string a learner typed — because
          // these are author-supplied content and naming them is the whole of what makes the
          // problem findable.
          //
          // `some` AND `filter` RATHER THAN A LENGTH COMPARISON, AND THE FORM IS LOAD-BEARING.
          // `test/byte-vs-character.test.js` scans this file for any `.length` tested against a
          // number, because a string length compared against a capacity is how the state
          // budget silently stops being counted in bytes. That prohibition is right and this
          // check has no business weakening it, so the emptiness question is asked the way it
          // reads best anyway. Simplifying this to a length comparison breaks that scan, which
          // is the intended outcome and not an obstacle to route around.
          if (Array.isArray(payload.response)) {
            const carriesSeparator = (member) => member.includes(RESPONSE_SEPARATOR);
            const members = payload.response.map((member) => String(member));
            if (members.some(carriesSeparator)) {
              const ambiguous = members.filter(carriesSeparator);
              logger.error(
                `[scorm12] ${at}.student_response is ambiguous: ` +
                  `${ambiguous.length} identifier(s) in this response contain the ` +
                  `${JSON.stringify(RESPONSE_SEPARATOR)} this target's grammar separates ` +
                  `members with — ${ambiguous.map((member) => JSON.stringify(member)).join(', ')}. ` +
                  `The value is written UNCHANGED as ${JSON.stringify(rendered)}, and nothing ` +
                  'downstream can tell it from a response with a different number of members. ' +
                  'This target has no escape for the character, so escaping would put a ' +
                  'backslash into the record as data. Change the identifier in the content: ' +
                  'it is the only fix that leaves the record readable.',
              );
            }
          }
          if (rendered.length > RESPONSE_CEILING_CODE_UNITS) {
            logger.error(
              `[scorm12] ${at}.student_response is ${rendered.length} characters, over the ` +
                `${RESPONSE_CEILING_CODE_UNITS}-character ceiling this target publishes for a ` +
                'response. It is written UNCHANGED and the platform decides: a standards-mode ' +
                'one rejects it with error 405, reported separately; a permissive one accepts ' +
                'it and may store a shortened copy without setting any error code. This line ' +
                "is the only notice that a learner's answer may be truncated in the record. " +
                'The answer itself is deliberately not logged.',
            );
          }
          platform.set(`${at}.student_response`, rendered);
          platform.set(
            `${at}.result`,
            JUDGEMENT_TO_RESULT[
              /** @type {keyof typeof JUDGEMENT_TO_RESULT} */ (payload.judgement)
            ] ?? JUDGEMENT_TO_RESULT.unjudged,
          );
          if (typeof payload.weight === 'number') {
            platform.set(`${at}.weighting`, String(payload.weight));
          }

          // NO COMMIT HERE, AND THE ABSENCE IS THE DECISION. Committing per item response is
          // a synchronous round trip per click on some platforms, and on a long question it
          // is visible to the learner as input lag. The score write and the state write both
          // commit; an individual answer is recoverable from the next one of those.
          return;
        }

        case 'result.scored': {
          ensureInitialised();
          if (sink !== null) {
            sink.events.push(event);
            return;
          }

          const payload = /** @type {{score: number, complete: boolean}} */ (event.payload);
          const projected = projectScored(payload, resolvedPassThreshold);
          for (const [element, value] of Object.entries(projected)) {
            platform.set(element, value);
          }

          // Commit policy, part two: after the score write. The score is the thing that must
          // not be lost, and this target's commit is documented as optional precisely
          // because some platforms persist on every write — which means the ones that do not
          // lose it on an unexpected unload.
          platform.commit();
          return;
        }

        case 'progress.changed': {
          ensureInitialised();
          if (sink !== null) {
            sink.events.push(event);
            return;
          }

          // This target has no element for a progress fraction on unscored content. The
          // event is dropped rather than projected onto the status enumeration, because the
          // status is owned by the scored projection and a second writer would make the two
          // race for the same field. Reported ONCE so the drop is a known fact rather than a
          // discovery, and once rather than per event so a widget emitting continuously does
          // not fill an operator's console with the same line.
          if (!droppedProgressReported) {
            droppedProgressReported = true;
            logger.error(
              `[scorm12] progress events are not recorded: this target has no field for a ` +
                `progress fraction on unscored content. Reported once per session.`,
            );
          }
          return;
        }

        case 'result.unscored': {
          ensureInitialised();
          if (sink !== null) {
            // THE SINK KEEPS IT, AND THE DECISION NOT TO PROJECT DOES NOT REACH HERE. The
            // recorded decision is about projecting onto the SCORM data model; in the
            // no-platform mode there is no data model, the sink IS the store, and there is no
            // projection question to decline. Dropping the event here would lose a conformant
            // verb from the only record that exists — in the mode the standalone page and the
            // studio preview both run in — and it would make the sink hold four of the five
            // verbs a widget can emit, silently, which is a report that is wrong rather than
            // absent.
            sink.events.push(event);
            return;
          }

          // DECLINED DELIBERATELY, AND THE VERB IS CONFORMANT. `TELEMETRY-039` makes
          // projection a PERMISSION rather than an obligation, and this target's status
          // vocabulary — passed, completed, failed, incomplete, browsed, not attempted — has
          // no member meaning "the learner is finished and a person owes a verdict".
          // `completed` reads as "finished the material" and drops the pending judgement;
          // `incomplete` is worse, because it attributes the outstanding work to the learner
          // rather than to the grader. So the projection is lossy in both available
          // directions and this adapter declines both, writing no score and no status
          // (`TELEMETRY-029` forbids synthesising the missing scored result outright).
          //
          // THE LINE IS ADDRESSED TO WHOEVER CAN ACT ON IT, WHICH IS NOT THE WIDGET AUTHOR.
          // This branch used to fall through to the `default` clause, which told an operator
          // the verb was "unrecognised" and "outside the four this revision defines" — and an
          // operator reading that opens a ticket against the widget for emitting a
          // non-protocol verb. The verb is in the specification, the widget is right to emit
          // it, and the decision being reported is this adapter's.
          if (!droppedUnscoredReported) {
            droppedUnscoredReported = true;
            logger.error(
              `[scorm12] result.unscored is a conformant verb and is deliberately not ` +
                `projected: this target's lesson_status vocabulary has no member meaning ` +
                `"finished, and a verdict is owed". No score and no status were written, ` +
                `which is permitted by TELEMETRY-039 — the widget is not at fault and needs ` +
                `no change. The learner's answer is still recorded as an interaction. ` +
                `Reported once per session.`,
            );
          }
          return;
        }

        default: {
          logger.error(
            `[scorm12] unrecognised telemetry verb ${JSON.stringify(event.verb)}; the event ` +
              `was not recorded. A verb outside the vocabulary this adapter has been taught ` +
              `cannot be projected onto this target, and guessing would put a value in a ` +
              `report that nobody can trace back. If the verb is one the specification ` +
              `defines, this adapter is behind it and the widget is not at fault.`,
          );
        }
      }
    },

    /**
     * End the session.
     *
     * Three steps, in this order, and the order is the decision.
     *
     *  1. The exit value, when state was stored. Several platforms treat the next launch as
     *     a NEW attempt and discard the stored suspend data unless this is written, so
     *     skipping it silently throws away the learner's resumable work at the moment they
     *     come back. It is a write-only element; there is no read-back to confirm it.
     *  2. A commit. This target documents its terminating call as implying one, and the belt
     *     is cheap next to what it protects.
     *  3. The terminating call itself.
     *
     * Idempotent, because an unload path can fire more than once and a second terminating
     * call is an error on every platform.
     *
     * @returns {void}
     */
    finish() {
      if (finished || platform === null) {
        finished = true;
        return;
      }
      finished = true;
      ensureInitialised();

      if (stateStored) platform.set(EXIT, 'suspend');

      // Commit policy, part three: before the terminating call.
      platform.commit();
      platform.finish();
    },

    /**
     * Read one widget's stored state.
     *
     * @param {{widgetId: string}} scope The widget's scope. Its `contentInstanceId`, if it
     *   carries one, is deliberately ignored: `ENVELOPE-013` puts that component with the
     *   host's own enclosing context, which here is the construction argument.
     * @returns {{ok: true, found: boolean, value?: unknown}}
     */
    readState(scope) {
      ensureLoaded();
      const key = stateKey(contentInstanceId, scope.widgetId);
      if (!state.has(key)) return { ok: true, found: false };
      return { ok: true, found: true, value: state.get(key) };
    },

    /**
     * Write one widget's state, or refuse.
     *
     * THERE IS NO PATH THROUGH THIS FUNCTION THAT SHORTENS A PAYLOAD. Over budget is a
     * refusal, reported to the widget as a typed failure (`STATE-014`) and to the operator
     * with the numbers and the capacity's provenance (`STATE-018`). The in-memory map is
     * updated only after the platform has accepted the write, so a refused write leaves no
     * trace anywhere — `STATE-017` says a write that cannot be committed in full is not
     * committed at all, and a mirror updated ahead of the store would be exactly the
     * partial commit that forbids.
     *
     * @param {{widgetId: string}} scope
     * @param {unknown} value
     * @returns {{ok: true} | {ok: false, code: string}}
     */
    writeState(scope, value) {
      return commitKey(stateKey(contentInstanceId, scope.widgetId), value, scope.widgetId);
    },

    /**
     * Read the viewer's own record of what it observed.
     *
     * @returns {{ok: true, found: boolean, value?: unknown}}
     */
    readHostRecord() {
      ensureLoaded();
      const key = hostRecordKey(contentInstanceId);
      if (!state.has(key)) return { ok: true, found: false };
      return { ok: true, found: true, value: state.get(key) };
    },

    /**
     * Write the viewer's record, or refuse it whole, on exactly `writeState`'s terms.
     *
     * @param {unknown} value
     * @returns {{ok: true} | {ok: false, code: string}}
     */
    writeHostRecord(value) {
      return commitKey(hostRecordKey(contentInstanceId), value, "the viewer's record");
    },
  };

  /**
   * Commit one key of the suspend_data map, or refuse.
   *
   * @param {string} key
   * @param {unknown} value
   * @param {string} label Who the write is for, in an operator diagnostic.
   * @returns {{ok: true} | {ok: false, code: string}}
   */
  function commitKey(key, value, label) {
    // THE ONE COMMIT PATH, shared by a widget's state and the viewer's record, so the two
    // can never be measured, refused or committed by different rules.
    ensureLoaded();

    const next = new Map(state);
    next.set(key, value);

    /** @type {string} */
    let serialised;
    try {
      serialised = serialiseState(next);
    } catch (error) {
      logger.error(
        `[scorm12] learner state for ${label} could not be serialised: ` +
          `${error instanceof Error ? error.message : 'unknown'}`,
      );
      return { ok: false, code: 'payload' };
    }

    const measurement = measureStateBytes(serialised, capacityBytes);
    if (!measurement.withinBudget) {
      // STATE-018: the operator gets the numbers AND the provenance. Without the
      // provenance an administrator cannot tell a conservative default from a verified
      // capacity, which is the difference between "raise the setting" and "the store is
      // genuinely full".
      logger.error(
        `[scorm12] learner state write refused for ${label}: ` +
          `${measurement.bytes} encoded bytes against a declared capacity of ` +
          `${measurement.budgetBytes} (${capacityProvenance}), over by ` +
          `${measurement.overageBytes}. Nothing was written and nothing was shortened.`,
      );
      return { ok: false, code: 'budget' };
    }

    if (platform !== null) {
      ensureInitialised();
      const written = platform.set(SUSPEND_DATA, serialised);
      if (!written.ok) return { ok: false, code: 'transport' };

      // Commit policy, part one: after every state write. See `finish` for the rest.
      const committed = platform.commit();
      if (!committed.ok) return { ok: false, code: 'transport' };
    }

    state.set(key, value);
    stateStored = true;
    return { ok: true };
  }
}
