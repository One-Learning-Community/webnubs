#!/usr/bin/env node
// The adapter-protocol entry point for the whole authoring path: JSON in on stdin, JSON out
// on stdout. One command answers three questions — open, needs-attention, publish — because
// the conformance tier's command set is deliberately small and every field in a descriptor
// is one an integrator must fill in before learning anything.
//
// ── WHY THIS FILE IS AT `bin/cli.js` AND NOT UNDER `src/` ──
//
// Three grounds, and the third is the one that makes the other two affordable.
//
//  1. `test/open-and-publish.test.js` walks `resolve(HERE, '../src')` and asserts that the
//     migration runner's package specifier appears in EXACTLY ONE file —
//     `src/open-content.js`. MIGRATE-034 is about a path reaching the runner at all, so that
//     walk is the boundary's only enforcement. A bin placed under `src/` fails it, and the
//     message it prints names the wrong problem: a correct change reported as a broken
//     boundary.
//  2. The callees already live here and their headers already cite MIGRATE-013, -014, -033,
//     -044 and -046 by name. A bin somewhere else would be a SECOND implementation of
//     protocol behaviour — a thing to argue for, not to drift into.
//  3. This package is `private: true` and already declares both the migration runner and the
//     form editor as dependencies, so the bin needs no new dependency edge at all.
//
// ── THE COST OF THAT PLACEMENT, STATED RATHER THAN DISCOVERED ──
//
// `gate:boundary-depcruise` in the root `package.json` cruises `packages spec widgets`. It
// does NOT cruise `apps`. This file therefore sits outside every dependency-cruiser rule in
// `.dependency-cruiser.cjs`, and nothing enforces what it imports except this package's own
// tests. Check the script rather than taking the sentence on trust.
//
// That gap is accepted, not overlooked: extending the cruise roots to `apps` would surface
// pre-existing findings across four applications. What covers the one edge that matters is
// the exactly-one-file walk named above, so THIS FILE MUST NOT IMPORT THE MIGRATION RUNNER.
// It reaches the runner through `openContent`, which is the only module allowed to.
//
// AND THAT IS WHY THE RUNNER'S PACKAGE SPECIFIER IS NOWHERE IN THIS FILE, NOT EVEN IN THESE
// COMMENTS. The walk matches source text; a comment naming the specifier is indistinguishable
// from an import to it, and to the grep anybody reaches for first. Keeping the string out
// entirely means the property survives the walk being widened to cover `bin/` — which is the
// cheapest repair available for the `apps`-shaped gap above, and should not be made expensive
// by a paragraph.
//
// ── WHY `needsAttention` CALLS THE DERIVATION RATHER THAN SPAWNING ITS BIN ──
//
// `@webnubs/studio-editor` ships `grout-needs-attention`, which answers the same question.
// This file calls `deriveNeedsAttention` directly and does not spawn it. The conformance
// tier is measuring ONE transport — its own, to this subprocess — and a second transport
// inside the subject makes every fault ambiguous between the two. A failure to spawn would
// surface as this host being undeterminable on requirements it implements correctly.
//
// ── THE EXIT CODE CONTRACT, AND WHY IT LOOKS BACKWARDS ──
//
// A REFUSAL TO PUBLISH EXITS 0. The exit code reports whether the ADAPTER ran, not whether
// the answer was yes. MIGRATE-044 makes a refusal the CORRECT behaviour while a field needs
// attention, so signalling it with a non-zero exit would have the tier read a conformant
// host as a broken adapter and score "not determined" on the very requirement the refusal
// satisfies — a clean escape from the publish gate, produced by an exit code.
//
// The only non-zero exits here are adapter faults: stdin that is not JSON (2), and anything
// that stopped this command reaching an answer at all (1).
//
// A HOST IMPLEMENTING THIS PROTOCOL IN ANY LANGUAGE OWES THE SAME CONTRACT.
//
// ── WHY THE REQUEST CARRIES DOCUMENTS AND NOT NUMBERS ──
//
// An `open` request carries an envelope, the form schemas, and the records module URLs. It
// does NOT carry `declaredVersion` or `targetVersion`. MIGRATE-013 makes the declared
// revision the ENTRY's `configVersion` and MIGRATE-014 makes the target the SCHEMA's, and a
// request that supplied either would be the tier handing the host the thing under test and
// grading nothing. The two revisions in the answer are what this host RESOLVED.

import { Buffer } from 'node:buffer';
import process from 'node:process';

import { deriveNeedsAttention } from '@webnubs/studio-editor';

import { openContent } from '../src/open-content.js';
import { publishContent } from '../src/publish.js';

const USAGE = `grout-authoring

Reads an authoring request as JSON on stdin and writes the answer as JSON on stdout. The
\`ask\` member says which question is being asked.

  {"ask":"open","envelope":…,"formSchemas":{…},"recordsModules":{…},"widgetId":"…"}
    → {"outcome":"opened","config":…,"warnings":[…],"declaredVersion":N,
       "targetVersion":N,"needsAttention":[…]}

  {"ask":"needsAttention","envelope":…,"formSchemas":{…},"widgetId":"…","config":…}
    → {"outcome":"needsAttention","fields":[…]}

  {"ask":"publish","envelope":…,"formSchemas":{…},"widgetId":"…","config":…}
    → {"outcome":"published","envelope":…} or {"outcome":"refused","envelope":null,
       "needsAttention":[…]}

\`formSchemas\` and \`recordsModules\` are keyed by widget id; a records entry is one URL or
a list of them, each exporting \`records\`. A records module URL is resolved by this
command, never by the caller: migration records carry functions, which do not survive JSON.

Exit 0 for every answer, a refusal included. A non-zero exit means this command failed, not
that publishing was refused — see MIGRATE-044 and the conformance tier's adapter contract.
`;

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Read an own data property of a JSON-derived object.
 *
 * `widgetId` arrives inside the request, so `formSchemas[widgetId]` answers `Object`,
 * `function toString` and the root prototype for the ids `constructor`, `toString` and
 * `__proto__` — and a schema that is really `Object.prototype` would be walked as though a
 * widget had supplied it. Asking whether the document said anything under this name is the
 * only question this file has. `packages/studio-editor/src/schema/read.js` makes the same
 * argument at length for the walks; this is the thin end of it, written here rather than
 * imported because the whole boundary argument above turns on this file's import surface.
 *
 * @param {unknown} source
 * @param {string} key
 * @returns {unknown}
 */
function readOwn(source, key) {
  if (source === null || typeof source !== 'object') return undefined;
  return Object.hasOwn(source, key)
    ? /** @type {Record<string, unknown>} */ (source)[key]
    : undefined;
}

/**
 * The `widgets[]` entry the request names.
 *
 * @param {unknown} envelope
 * @param {unknown} widgetId
 * @returns {object | undefined}
 */
function entryOf(envelope, widgetId) {
  const widgets = readOwn(envelope, 'widgets');
  if (!Array.isArray(widgets)) return undefined;
  return widgets.find((entry) => readOwn(entry, 'widgetId') === widgetId);
}

/**
 * Resolve the widget's migration records by importing every module URL the request names
 * for it. A bare string is accepted as a one-element list.
 *
 * THE URLS ARE RESOLVED HERE AND THE TIER NEVER IMPORTS THEM. That is the specified
 * behaviour rather than a convenience: MIGRATE-009 and MIGRATE-011 put a widget's records on
 * an entry point a render path never resolves, so resolving them is something only the
 * authoring path does, and doing it is part of what is graded.
 *
 * @param {unknown} recordsModules
 * @param {unknown} widgetId
 * @returns {Promise<Array<object>>}
 */
async function recordsFor(recordsModules, widgetId) {
  const declared = readOwn(recordsModules, /** @type {string} */ (widgetId));
  const urls = Array.isArray(declared) ? declared : declared === undefined ? [] : [declared];

  const records = [];
  for (const url of urls) {
    const module = await import(String(url));
    // A MODULE THAT RESOLVED AND CARRIES NO `records` ARRAY IS A FAULT, NOT AN EMPTY CHAIN.
    // Treating it as empty would hand the runner nothing, produce a `gap` warning, and look
    // exactly like a widget that publishes no migrations — so a wrong entry-point binding
    // would be reported as a conformant answer about a different document. Declaring no
    // `recordsModules` at all is the way to say a widget has no records; that path never
    // reaches here. The binding is `records`, the same name `grout-migrate` reads.
    if (!Array.isArray(module.records)) {
      throw new Error(`records module exports no \`records\` array: ${String(url)}`);
    }
    // MIGRATE-016 puts the sorting obligation on the host, so records from several modules
    // are concatenated in whatever order they arrive and handed to the runner as they are.
    // Ordering them here would hide a runner that does not sort.
    records.push(...module.records);
  }
  return records;
}

/**
 * @param {object} request
 * @returns {Promise<object>} The answer, ready to stringify.
 */
async function answer(request) {
  const ask = readOwn(request, 'ask');
  const widgetId = readOwn(request, 'widgetId');
  const envelope = readOwn(request, 'envelope');
  const formSchema = readOwn(readOwn(request, 'formSchemas'), /** @type {string} */ (widgetId));

  if (ask === 'open') {
    const entry = entryOf(envelope, widgetId);
    const migrations = await recordsFor(readOwn(request, 'recordsModules'), widgetId);
    const opened = openContent(entry, { formSchema, migrations });

    // NEEDS-ATTENTION IS REPORTED ON THE OPEN PATH AND GATES NOTHING THERE. MIGRATE-045
    // forbids gating opening on a field needing attention, because opening is how the hole
    // gets filled. The config comes back whatever this list says, and a tier that hands this
    // command content with holes must see both.
    return {
      outcome: 'opened',
      config: opened.config,
      warnings: opened.warnings,
      declaredVersion: opened.declaredVersion,
      targetVersion: opened.targetVersion,
      needsAttention: deriveNeedsAttention(opened.config, formSchema),
    };
  }

  // `config` is the edited config the caller is asking about. When it is omitted the entry's
  // STORED config is the subject instead, so a request can ask about a document as it sits
  // rather than having to echo it back.
  //
  // READ THROUGH `readOwn`, WHICH IS TOTAL OVER A NON-OBJECT. This was an `Object.hasOwn` on
  // the raw request, and `JSON.parse` returns any JSON value — `null`, a number, a string —
  // so the call threw `TypeError: Cannot convert undefined or null to object` and the tier
  // read the crash as an `exit` fault and reported this host as undeterminable (review
  // finding WR-07). `main` now refuses a non-object body outright, and this read is total as
  // well: two layers, because every other read in this file already goes through this one and
  // an exception to that rule is what the finding was. `undefined` is the only value that can
  // mean "absent" here, since no JSON document produces it as a member.
  const stored = readOwn(entryOf(envelope, widgetId), 'config');
  const supplied = readOwn(request, 'config');
  const config = supplied === undefined ? stored : supplied;

  if (ask === 'needsAttention') {
    return { outcome: 'needsAttention', fields: deriveNeedsAttention(config, formSchema) };
  }

  if (ask === 'publish') {
    const result = publishContent(envelope, widgetId, config, formSchema);
    return result.published
      ? { outcome: 'published', envelope: result.envelope }
      : { outcome: 'refused', envelope: null, needsAttention: result.needsAttention };
  }

  // An `ask` this command does not implement is not an answer it can give, so it is a fault
  // rather than an outcome. It leaves through the catch below and exits non-zero, which the
  // tier reads as a broken adapter — which is what it is.
  throw new Error(`unknown ask: ${JSON.stringify(ask)}`);
}

async function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    process.stderr.write(USAGE);
    process.exit(2);
  }
  const text = await readStdin();
  let request;
  try {
    request = JSON.parse(text);
  } catch (error) {
    process.stderr.write(
      `grout-authoring: stdin was not JSON: ${String((error && error.message) || error)}\n\n${USAGE}`,
    );
    process.exit(2);
  }

  // A BODY THAT PARSED AND IS NOT AN OBJECT IS A BAD REQUEST, NOT A FAULT. `JSON.parse`
  // answers any JSON value, so `null`, `5` and `"x"` all reach here having parsed cleanly and
  // carrying no member this command can read. Answered with the same exit 2 and the same
  // usage text as stdin that was not JSON, because it is the same kind of wrongness at the
  // same boundary — and because the alternative is what review finding WR-07 measured: the
  // tier reads a crash as an `exit` fault and reports the host as undeterminable, so a caller
  // who sent a malformed body is told this host cannot be graded rather than that the body
  // was wrong. An array is deliberately NOT refused here: it is an object, every read below
  // is total over it, and it leaves through the closed `ask` vocabulary like any other
  // request naming no question this command answers.
  if (request === null || typeof request !== 'object') {
    process.stderr.write(
      `grout-authoring: stdin was not a JSON object: ${JSON.stringify(request)}\n\n${USAGE}`,
    );
    process.exit(2);
  }

  // THE EXIT WAITS FOR THE DELIVERY. A piped `process.stdout` is asynchronous and
  // `process.exit()` discards the pending write queue, so an answer over the pipe buffer
  // used to leave here truncated — `packages/conformance/bin/host-cli.js` lines 32-37 record
  // the measurement that made this a rule in this repository, 0 of 2,577 characters
  // delivered. For this file the consequence is the largest of the three: a `publish` answer
  // ECHOES THE WHOLE ENVELOPE, a truncated one is not valid JSON, and `callAdapter` reads it
  // as a `json` fault and turns every authoring verdict into cantTell — attributed to the
  // host under test rather than to the pipe that lost the bytes. The two stderr aborts above
  // keep the immediate exit deliberately: their messages are the usage text, far under any
  // pipe buffer, and widening this fix to them would make a delivery repair a refactor of
  // error handling.
  process.stdout.write(JSON.stringify(await answer(request)), () => process.exit(0));
}

main().catch((error) => {
  process.stderr.write(`grout-authoring: ${String((error && error.stack) || error)}\n`);
  process.exit(1);
});
