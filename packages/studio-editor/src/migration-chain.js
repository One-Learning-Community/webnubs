// The runner's chain, read once, into rows a notice can render.
//
// WHY THIS IS A PLAIN MODULE AND NOT LOGIC INSIDE THE COMPONENT. MIGRATE-046 puts
// the whole chain in front of the person editing the content, and everything that
// decides WHAT that person is shown — how many changes were applied, which
// revisions the document moved between, whether a step declared itself lossy, and
// whether the endpoints were revisions at all — is a question about data. Answering
// it here means it is answerable under Node against a fixture rather than against a
// rendered page, and it means `MigrationNotice.vue` holds arrangement and nothing
// else. The same split `custom-field/slot.js` was made on, for the same reason.
//
// THIS MODULE DOES NOT IMPORT `@webnubs/migrate`, AND THE ABSENCE IS DELIBERATE.
// The runner's `WARNING_KINDS` is the specification's closed five (MIGRATE-019) and
// this file names the same five — but importing them would put the runner on the
// studio's dependency graph to obtain an array of five strings, and MIGRATE-011's
// whole point is that a widget's accumulated history costs a reader nothing. What
// protects against drift is not a shared constant: it is that a kind this file does
// not recognise STILL RENDERS A ROW. `record.js`'s own header names the failure a
// sixth kind would otherwise cause — "a value every conformant consumer falls
// through, so the entry renders as nothing at all and an author is left believing
// their document upgraded cleanly" — and a closed map with no fallthrough is exactly
// that failure written into the consumer. So every entry produces a row, a
// recognised kind gets its own sentence, and an unrecognised one gets the sentence
// that says the studio has no name for it.
//
// TOTAL, LIKE THE RUNNER IT CONSUMES. `run()` returns a result for every input; a
// reader of that result that threw on a shape it did not expect would put the
// exception back on the open path one component further along. Every read below is
// guarded and every branch has an answer.
//
// This module imports `./schema/read.js` and nothing else.

import { hasOwnData, readOwn } from './schema/read.js';

/**
 * The five values a chain entry's `kind` may take (MIGRATE-019), in that
 * requirement's reading order.
 *
 * Named rather than inlined so that a branch below and a catalog key cannot drift
 * apart by a typo — a mistyped kind would simply never match, and the row would
 * silently take the unrecognised branch, which is the quiet direction.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const CHAIN_KINDS = Object.freeze({
  applied: 'applied',
  failed: 'failed',
  gap: 'gap',
  duplicate: 'duplicate-version',
  ahead: 'ahead-of-schema',
});

/** The five, as a set, for the membership test the row builder runs. */
const KNOWN_KINDS = Object.freeze(new Set(Object.values(CHAIN_KINDS)));

/**
 * How the notice's heading names what happened.
 *
 * FOUR, BECAUSE ONE SENTENCE CANNOT HONESTLY COVER THEM. "Content updated from
 * version 1 to 4" is right for a chain that ran to the end and a lie about a chain
 * whose third step raised. And two of the four exist because the runner reports
 * conditions in which there is no span to name at all: content declaring a revision
 * later than the installed schema, and an endpoint that was not a revision.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const HEADING_MODES = Object.freeze({
  /** Every step applied. The ordinary case, and UI-SPEC's own copy row. */
  span: 'span',
  /** Steps ran, and the chain did not reach the end. */
  incomplete: 'incomplete',
  /** The content declares a revision later than the installed schema. */
  ahead: 'ahead',
  /** An endpoint was not a revision, so the reported integers are sentinels. */
  unreadable: 'unreadable',
});

/**
 * One row of the chain, as a notice renders it.
 *
 * @typedef {Readonly<{
 *   kind: string,
 *   known: boolean,
 *   fromVersion: number | null,
 *   toVersion: number | null,
 *   changelog: string | null,
 *   lossy: boolean,
 *   reason: string | null,
 *   arrived: Readonly<{declared: string, target: string}> | null,
 * }>} ChainRow
 *
 * `changelog` and `reason` are `null` rather than `''` when absent, so that "the
 * record carried nothing here" and "the record carried an empty string" are the same
 * answer for a renderer with a `v-if` on it and neither renders an empty paragraph.
 *
 * `arrived` is present ONLY for the entry the earlier change's runner produces when an endpoint
 * was not an integer. That entry carries `fromVersion` and `toVersion` of `0` —
 * sentinels, because MIGRATE-020 requires two integers and there were none to
 * report — with the values that actually arrived beside them under `declaredValue`
 * and `targetValue`. A notice that rendered the sentinels would tell an author their
 * content was migrated FROM VERSION 0, which is a revision ENVELOPE-029 makes
 * impossible and a sentence nobody can act on. So a row carrying `arrived` reports
 * the arrived values as text and never the integers.
 */

/**
 * @typedef {Readonly<{
 *   present: boolean,
 *   rows: ReadonlyArray<ChainRow>,
 *   appliedCount: number,
 *   lossyCount: number,
 *   headingMode: string,
 *   fromVersion: number | null,
 *   toVersion: number | null,
 * }>} ChainSummary
 */

/** The summary of a chain that reported nothing. */
const NOTHING_HAPPENED = Object.freeze({
  present: false,
  rows: Object.freeze([]),
  appliedCount: 0,
  lossyCount: 0,
  headingMode: HEADING_MODES.span,
  fromVersion: null,
  toVersion: null,
});

/**
 * Read the chain the runner returned.
 *
 * AN EMPTY CHAIN IS `present: false` AND NOT AN EMPTY NOTICE. MIGRATE-028 makes an
 * empty `warnings` array the report for a document whose declared revision already
 * equalled the target, and `run.js`'s own comment gives the reason a notice must not
 * render for it: "a migration notice on a document that did not migrate is what
 * teaches an author to dismiss migration notices, and the next one will matter."
 *
 * @param {unknown} warnings The `warnings` array from `run()`.
 * @returns {ChainSummary} Frozen. Total: every input returns a summary and none
 *   throws.
 */
export function summariseChain(warnings) {
  if (!Array.isArray(warnings) || warnings.length === 0) return NOTHING_HAPPENED;

  const rows = warnings.map((entry) => rowFor(entry));
  const appliedCount = rows.filter((row) => row.kind === CHAIN_KINDS.applied).length;
  const lossyCount = rows.filter((row) => row.lossy).length;

  const first = rows[0];
  const last = rows[rows.length - 1];

  // The span the chain moved between. Taken from the FIRST row's source revision and
  // the LAST row's target revision rather than from the two arguments the caller
  // passed the runner, because the caller is not in the room: the notice is handed a
  // chain and nothing else, which is what lets it be rendered from a stored chain as
  // well as from a live one.
  const fromVersion = first.arrived === null ? first.fromVersion : null;
  const toVersion = last.arrived === null ? last.toVersion : null;

  return Object.freeze({
    present: true,
    rows: Object.freeze(rows),
    appliedCount,
    lossyCount,
    headingMode: headingModeFor(rows),
    fromVersion,
    toVersion,
  });
}

/**
 * Which of the four sentences the heading takes.
 *
 * The order of the tests is the order of how little there is to say. An unreadable
 * endpoint removes the span entirely, so it wins over everything; content ahead of
 * its schema has a span that runs backwards, so it wins over the two that render one
 * forwards; and only then does "did every step apply" decide between the last two.
 *
 * @param {ReadonlyArray<ChainRow>} rows
 * @returns {string}
 */
function headingModeFor(rows) {
  if (rows.some((row) => row.arrived !== null)) return HEADING_MODES.unreadable;
  if (rows.some((row) => row.kind === CHAIN_KINDS.ahead)) return HEADING_MODES.ahead;
  if (rows.every((row) => row.kind === CHAIN_KINDS.applied)) return HEADING_MODES.span;
  return HEADING_MODES.incomplete;
}

/**
 * Turn one chain entry into a row.
 *
 * @param {unknown} entry
 * @returns {ChainRow}
 */
function rowFor(entry) {
  const kind = stringOr(readOwn(entry, 'kind'), '');

  return Object.freeze({
    kind,
    known: KNOWN_KINDS.has(kind),
    fromVersion: integerOr(readOwn(entry, 'fromVersion')),
    toVersion: integerOr(readOwn(entry, 'toVersion')),
    // Carried VERBATIM. MIGRATE-021 puts the changelog in the entry so that the
    // person reading it reads what the record's author wrote, and a host that
    // trimmed, truncated or reworded it would be paraphrasing a vendor's account of
    // what happened to somebody else's document.
    changelog: nonEmptyOr(readOwn(entry, 'changelog')),
    // A DECLARATION ABOUT THE RECORD (MIGRATE-005), never an observation about this
    // run. `=== true` rather than a truthiness test, so a record declaring the string
    // "false" — which is truthy — does not report a loss that its author did not
    // declare, and so nothing but the boolean counts.
    lossy: readOwn(entry, 'lossy') === true,
    reason: nonEmptyOr(readOwn(entry, 'reason')),
    arrived: arrivedValues(entry),
  });
}

/**
 * The two endpoint values as they arrived, when they were not revisions.
 *
 * Presence is tested on the MEMBERS rather than on the kind, because the runner
 * reports this condition under `ahead-of-schema` — MIGRATE-023 forbids a sixth kind
 * — and an ordinary `ahead-of-schema` entry carries neither member. Asking whether
 * the members are there asks the question the renderer actually has, which is
 * whether the two integers mean anything.
 *
 * @param {unknown} entry
 * @returns {Readonly<{declared: string, target: string}> | null}
 */
function arrivedValues(entry) {
  const hasDeclared = hasOwnData(entry, 'declaredValue');
  const hasTarget = hasOwnData(entry, 'targetValue');
  if (!hasDeclared && !hasTarget) return null;

  return Object.freeze({
    declared: describeValue(readOwn(entry, 'declaredValue')),
    target: describeValue(readOwn(entry, 'targetValue')),
  });
}

/**
 * A value nobody should have written, as short text.
 *
 * MIGRATE-027 requires the offending value to travel unrepaired, so this renders
 * what arrived rather than a description of what should have. It is derived from the
 * value and is therefore not a display string in the UI-SPEC I-3 sense: there is no
 * authored English here for a translator to be denied.
 *
 * `String()` rather than a template literal, and guarded twice, for `run.js`'s
 * reason: a template literal raises on a symbol, and an object whose `toString`
 * raises would turn the description of a bad value into a second failure. The
 * fallback is the value's own type, which is the last thing about it that cannot
 * itself raise.
 *
 * @param {unknown} value
 * @returns {string}
 */
function describeValue(value) {
  try {
    return String(value);
  } catch {
    return typeof value;
  }
}

/**
 * @param {unknown} value
 * @param {string} fallback
 * @returns {string}
 */
function stringOr(value, fallback) {
  return typeof value === 'string' ? value : fallback;
}

/**
 * @param {unknown} value
 * @returns {string | null}
 */
function nonEmptyOr(value) {
  return typeof value === 'string' && value !== '' ? value : null;
}

/**
 * @param {unknown} value
 * @returns {number | null}
 */
function integerOr(value) {
  return Number.isInteger(value) ? /** @type {number} */ (value) : null;
}
