#!/usr/bin/env node
// `npx @webnubs/conformance ./their-widget.js`
//
// This is the whole third-party experience. Everything else in this package is
// machinery behind it, and the measure of it is whether somebody who has never seen
// this repository can run one command and get a per-requirement verdict.
//
// Two behaviours beyond the happy path decide whether they keep going, and both are
// failure paths, which is why they are written before the success path below:
//
//   1. MISSING BROWSER BINARIES. Playwright's engines are not in the npm package —
//      they are a separate several-hundred-megabyte download. A first run that dies
//      with a launcher's internal error at that moment is where a third party gives
//      up, so the launcher error is caught and replaced with the command to run.
//
//   2. A WIDGET FILE THAT IS MISSING OR THE WRONG SHAPE. These are different
//      mistakes with different fixes and the message says which. The export contract
//      is the first thing an implementer gets wrong, so when the shape is wrong the
//      message prints the shape that was expected rather than the shape that was found.
//
// There is deliberately NO --host FLAG. The harness server can bind anywhere, and
// this command never asks it to: a conformance run drives a browser on the same
// machine, so a listener beyond loopback buys nothing and publishes the directory
// holding the widget under test to the network. The server itself refuses a
// non-loopback bind unless WEBNUBS_CONFORMANCE_ALLOW_REMOTE=1 is set in the
// environment — an environment variable rather than a flag, because a flag is
// something people copy out of a README and an environment variable is something
// they set on purpose.
//
// AND CONTAINER MODE IS AN ENVIRONMENT VARIABLE FOR THE SAME RECORDED REASON.
// WEBNUBS_CONFORMANCE_CONTAINER names a JSON file holding the properties a host sets
// on a container before it renders — the slot list among them — and the suite then
// fills the slots that container declares with its own leaf children. It is not a
// flag. Somebody grading a container has to write that file, which is a thing they do
// on purpose; a flag would be copied out of a README onto a leaf widget, where it
// means nothing, and the run would look configured while nothing had changed.
//
// WHY THE SUITE HAS TO BE TOLD AT ALL. Nothing in the specification says how a
// container learns what slots it holds: CONTAINER-004 puts the instantiation and the
// assignment on the host, CONTAINER-007 requires a stable identifier in the content
// envelope, and the mechanism by which the list reaches container code is unnamed. A
// suite that guessed a property name would have specified that mechanism by accident,
// inside a grader, for every third party who ever ran it.

import { existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';

import { STDERR_FD, STDOUT_FD, writeAll } from '../src/write-all.js';
import * as playwright from 'playwright';

import { startServer } from '../src/server.js';
import { describeExportsOnPage } from '../src/assertions/module-topology.js';
import {
  DEFAULT_EVALUATION_TIMEOUT_MS,
  EVALUATION_DEADLINE_MARKER,
  MAX_EVALUATION_TIMEOUT_MS,
  assertPortTransportRoundTrips,
  closeQuietly,
  describeThrown,
  setEvaluationTimeout,
} from '../src/assertions/support.js';
import {
  assertVerdictsSurviveAnUncooperativeHost,
  assertVerdictsSurviveTheTransport,
} from '../src/assertions/channel.js';
import { foldRawAnalyses, toEarl, writeEarlReport } from '../src/earl.js';
import { completeResults, runProtocolSuiteInBrowser } from '../src/index.js';
import {
  exitCodeFor,
  formatSummary,
  mergeAcrossEngines,
  mergeAcrossRuns,
  writeResults,
} from '../src/reporter.js';
import { commonAncestor } from '../src/widget-root.js';

/**
 * How each run of the suite is named in a merged result's detail and in the summary.
 *
 * NAMED CONSTANTS BECAUSE THEY ARE THE KEYS OF A PUBLISHED OBJECT. A merged detail is
 * keyed by these strings and a registry reads them; a label spelled one way here and
 * another way in the cross-run assertion's own prose would be two names for one run in
 * one report.
 */
const RUN_LABELS = Object.freeze({
  reference: 'a cooperative host, same realm',
  uncooperative: 'an uncooperative host',
  isolated: 'an isolated host reached across a message port',
});

/** The exclusive upper bound on a generated run seed. Unsigned 32-bit. */
const SEED_CEILING = 2 ** 32;

/** The browser-support claim is all three. A run that quietly narrows it is worse than no run. */
const ALL_ENGINES = ['chromium', 'firefox', 'webkit'];

/** Exit codes, so a CI job can tell a violation from a mistake from a missing browser. */
const EXIT = { violations: 1, usage: 2, environment: 3, internal: 4 };

/**
 * The variable that puts a run in container mode, and the file it names.
 *
 * NAMED HERE RATHER THAN SPELLED AT ITS TWO USE SITES, because the string appears in the
 * usage text a third party reads and in the code that reads the file, and two spellings of
 * one variable is a mode that documents itself into existence and never turns on.
 */
const CONTAINER_ENV = 'WEBNUBS_CONFORMANCE_CONTAINER';

const USAGE = `
webnubs-conformance <widget-module.js> [options]

Runs the WebNubs protocol conformance suite against a widget module, in Chromium,
Firefox, and WebKit, and reports per requirement identifier.

Options
  --compare <file>     A second pinned build of the same widget. Without one, the
                       coexistence requirement cannot be checked and is reported as
                       not determined rather than as a pass. It must live in the
                       widget module's own directory or in a sibling directory under
                       its immediate parent — sibling version directories are the
                       expected shape. Anything further up is refused, because the
                       harness would then serve a directory you did not name.
  --sidecar <file>     The distribution's registration sidecar, if it ships one. It
                       must live in the widget module's own directory or in a sibling
                       directory under its immediate parent, on the same terms.
  --config <file>      A JSON file holding content for the widget: the value a host
                       sets as the element's config property (LIFECYCLE-008),
                       which is the widgets[].config of a content envelope. The
                       suite sets it before the widget is connected, and the
                       telemetry and accessibility checks then grade the widget
                       with that content. Without it the widget is graded with no
                       configuration, and a widget that shows nothing interactive
                       until it has content is graded on that empty state only.
                       The suite invents no content of its own.
  --json <file>        Where to write the machine-readable results.
                       Default: webnubs-conformance-results.json
  --earl <dir>         Where to write the EARL documents — one per engine, in the
                       W3C evaluation-and-report vocabulary, emitted by the axe
                       project's own reporter. Without it, the per-rule detail of
                       the analysis-engine checks exists only in memory for the
                       length of the run: the results file lands every finding on
                       one requirement identifier, so a registry or a report
                       consumer receives that requirement's verdict and no way to
                       see which rules produced it, on which nodes, in which state.
                       The directory is created if it does not exist.
  --engine <name>      Run one engine only. Repeatable. Default: all three.
  --first-party        Do not apply the reserved webnubs- prefix rule. Only for
                       widgets published by this project.
  --timeout <seconds>  How long each page-side call may take before the harness
                       stops waiting. Default: ${DEFAULT_EVALUATION_TIMEOUT_MS / 1000}.
                       A widget that never returns from an evaluation cannot be
                       waited on forever, so the run reports what it could not
                       observe instead of never reporting anything.
                       It also bounds opening and loading each page.
  --hostile            Grade the widget a second time under a host that delays,
                       refuses, and sometimes never answers at all, and merge the
                       two outcomes for each requirement by the rule published in
                       the specification. Without it, CHANNEL-021 is reported as
                       not determined rather than as a pass — a widget whose
                       correctness was borrowed from the host's speed has not been
                       shown to be correct, it has only not been tested.
  --isolated           Grade the widget a second time with its host services
                       carried across a real message port instead of called
                       directly, and merge the same way. Without it, CHANNEL-020
                       is reported as not determined rather than as a pass. The
                       suite proves its own port round-trips in every engine
                       before it grades anything in this mode, because a port that
                       never delivers and a host that never answers are the same
                       signature.
  --seed <value>       The seed the uncooperative host draws its badness from. A
                       non-negative integer. Generated when absent, and printed by
                       every run either way — a failure nobody can reproduce is a
                       failure nobody can fix, and a seed reported but not accepted
                       is a number nobody can act on.
  --help

Container mode
  ${CONTAINER_ENV}=<file>
                       Grade a CONTAINER rather than a leaf widget. The file is JSON
                       holding the properties a host sets on your container before it
                       renders — its slot list among them. The suite applies them, reads
                       back the named slots your container declares, and fills those
                       slots with its own leaf children: one that takes focus, one that
                       declines, and one that reports a score. It then grades the eight
                       widget-target requirements of the container section.

                         { "slots": [ { "slotId": "one", "label": "First question" } ] }

                       The property names are yours. Nothing in the specification says
                       how a container learns what slots it holds, so the suite is told
                       rather than guessing — a suite that picked a name would have
                       specified that mechanism for everybody, inside a grader. A
                       container that needs nothing set on it takes {}.

                       An environment variable and not a flag, for the reason the
                       remote-bind variable is one: a flag is something people copy out
                       of a README, and grading a container is something you do on
                       purpose. Without it, and for every leaf widget, the eight
                       container requirements report that they could not be observed —
                       which is not the same claim as passing them.

                       A key beginning "//" is a comment and is dropped. Everything
                       else is set on the element exactly as written.

Exit codes
  0  no requirement failed
  1  at least one requirement failed
  2  the command was used wrongly, or the widget file is missing or malformed
  3  the environment is not ready — usually the browser engines are not installed
  ${EXIT.internal}  the run ended before it could produce a verdict. Three things reach this
     code: two assertions claimed one requirement identifier, so no merged verdict
     could be trusted; a page-side call did not return within the --timeout deadline,
     so nothing could be observed; or the suite failed in a way it does not
     anticipate. None of the three is a statement about the widget — the first and
     the third are defects in the suite or unrecoverable browser faults, and the
     second says only that the harness stopped waiting. A results file is still
     written in all three cases.
`.trim();

// `writeAll`, `STDOUT_FD` and `STDERR_FD` NOW LIVE IN `src/write-all.js`, and the move is
// not a tidy-up. Review finding WR-02 measured that a message written with
// `process.stdout.write` immediately before `process.exit()` delivers ZERO characters, and
// the fix was this writer. It stayed private here for as long as there was one binary. There
// are two now — `bin/host-cli.js` grades a host — and a hardened writer only the author of
// THIS file knows about is a convention, not a control. One implementation, imported by both,
// and `tests/protocol.spec.js` asserts the property over everything in `bin/`.

/**
 * Print a usage or environment problem the way a person can act on, and stop.
 *
 * No stack trace. A stack trace here describes this program's internals to somebody
 * debugging their widget, which is noise at best and misdirection at worst.
 *
 * THE MESSAGE IS WRITTEN BEFORE THE PROCESS ENDS, AND WRITTEN WHOLE (review finding
 * WR-07). This is the only diagnostic a refused run produces, and standard error is a
 * pipe under process spawning, under continuous-integration log capture, and behind an
 * output tee. `console.error` hands the bytes to an asynchronous writer, and ending a
 * process with a write still pending is documented to lose it.
 *
 * Everything about how that write is made, and about the bound on how long it may take,
 * is in `writeAll` — which the help and usage exits in `main()` share, so that this
 * file has one answer to the question rather than two.
 *
 * @param {number} code
 * @param {string} message
 * @returns {never}
 */
function abort(code, message) {
  writeAll(STDERR_FD, `${message}\n`);
  process.exit(code);
}

/**
 * Translate a browser launch failure into the command that fixes it.
 *
 * Playwright's own message is accurate and long, and it arrives at the exact moment
 * a third party has the least investment in continuing. The install command is the
 * only part of it they need.
 *
 * @param {string} engine
 * @param {unknown} error
 * @returns {never}
 */
function abortForMissingBrowser(engine, error) {
  const detail = String((error && error.message) || error)
    .split('\n')
    .slice(0, 2)
    .join(' ')
    .trim();

  abort(
    EXIT.environment,
    `The ${engine} browser is not installed.\n\n` +
      'Playwright ships its browser engines separately from the npm package, so they have to ' +
      'be downloaded once:\n\n' +
      `    npx -p @webnubs/conformance playwright install ${ALL_ENGINES.join(' ')}\n\n` +
      'It is a few hundred megabytes and it only happens once. To check a single engine in ' +
      `the meantime, pass --engine with one you already have.\n\nUnderlying error: ${detail}`,
  );
}

/**
 * Resolve the path to a widget module, or stop with a message naming it.
 *
 * @param {string} value
 * @param {string} label
 * @returns {string}
 */
function resolveModulePath(value, label) {
  const path = resolve(value);
  if (!existsSync(path)) {
    abort(
      EXIT.usage,
      `No such file: ${path}\n\n` +
        `The ${label} is a path to a JavaScript module on disk — the file a host would load ` +
        'from a pinned URL. It is not a package name and not a URL.',
    );
  }
  if (!statSync(path).isFile()) {
    abort(EXIT.usage, `Not a file: ${path}\n\nThe ${label} is a single JavaScript module.`);
  }
  return path;
}

/**
 * The real path behind one the operator typed, or stop with a message naming it.
 *
 * THE DIRECTORY SERVED IS THE ONE THE PATHS RESOLVE TO, so it is the one the bound has
 * to be computed from (review finding WR-01). `commonAncestor` is a pure lexical
 * computation by design — a security boundary has to be reachable by a test without a
 * filesystem — which makes resolving its inputs this file's obligation, discharged
 * here. The typed forms are kept for every message: an operator cannot act on a
 * message about a directory they never named, and a temporary directory reached
 * through a platform link has a real path that is not the one they typed.
 *
 * @param {string} path An existing absolute path.
 * @param {string} label What the path is, in the operator's terms.
 * @returns {string}
 */
function realModulePath(path, label) {
  try {
    return realpathSync(path);
  } catch (error) {
    abort(
      EXIT.usage,
      `Could not resolve ${path} to a real path.\n\n` +
        `The ${label} has to exist on disk for the harness to serve the directory holding ` +
        `it.\n\nUnderlying error: ${String((error && error.message) || error)}`,
    );
  }
}

/**
 * The export contract, stated as the thing to write rather than as a rule to obey.
 *
 * LEAVES A RESULTS FILE BEFORE IT ABORTS, LIKE EVERY OTHER REFUSAL THAT ENDS A RUN
 * BEFORE IT GRADED ANYTHING (review finding WR-08). This was the third of three
 * preflight exits and the second of the two that wrote nothing, and the argument for
 * writing here is the argument the harness-fault branch already carries: the run ended
 * for a reason that applies to every requirement at once, so every requirement is owed
 * the same recorded verdict rather than an absence a consumer has to interpret.
 *
 * The exit code is untouched. A wrong export pair is a usage error and was reported as
 * one before this; what changes is that the record exists.
 *
 * THE DETAIL NO LONGER SAYS NOTHING WAS OBSERVED, BECAUSE SOMETHING WAS (review
 * finding WR-04). This branch is reached on exactly `!exported.hasWidgetClass ||
 * !exported.hasSuggestedTagName`, read by an evaluation in a real browser — the same
 * evaluation, through the same `describeExportsOnPage`, whose answers `assertExportShape`
 * grades as `fail` for MODULE-011 and MODULE-014. The old detail opened with "Nothing
 * about the widget was observed on any requirement here", so the machine-readable file
 * and the message on standard error described the same run differently: stderr said "it
 * is not shaped like a widget module", the JSON said nothing had been seen. A file that
 * contradicts the run that produced it is worse than a file that records a weaker claim,
 * and it is the only half of this finding that can be fixed without changing what the
 * run means.
 *
 * THE VERDICT IS STILL `cantTell` AND THE EXIT CODE IS STILL 2, DELIBERATELY. The review
 * proposes emitting the two `fail`s the preflight already holds and letting the exit code
 * follow to 1. Two things stand in the way, and the second is the one that decides it.
 *
 *   1. THE PROPOSED PATCH DOES NOT MATCH THE ASSERTION IT MIRRORS. It builds an array of
 *      both failures and filters the nulls, so a module missing both exports yields two
 *      `fail` entries. `assertExportShape` returns on the FIRST failure, so a real run
 *      emits MODULE-011 alone in that case and never reaches MODULE-014. Writing both
 *      here would make the refusal file disagree with a full run in a new way while
 *      closing the old disagreement.
 *
 *   2. THE EXIT CODE IS NOT THIS FUNCTION'S TO MOVE. Exit 1 is documented as "at least
 *      one requirement failed" and exit 2 as "the command was used wrongly, OR THE
 *      WIDGET FILE IS MISSING OR MALFORMED" — and a module exporting the wrong pair is
 *      malformed, so 2 is not a misreading of the contract. Moving it would rewrite what
 *      a registry's automation concludes from this refusal, and the control in
 *      tests/cli-resilience.spec.js pins the code precisely so that cannot happen
 *      quietly. That is a decision about the tool's contract rather than a correction to
 *      a record, and it belongs to whoever owns the contract.
 *
 * So the record now says what it is: this run did not grade these requirements, and that
 * is not the same claim as having seen nothing. A later round that wants the verdict as
 * well has to move the exit code with it, and should move MODULE-011 and MODULE-014
 * together with `assertExportShape`'s own precedence rather than beside it.
 *
 * @param {string} widgetPath
 * @param {object} exported
 * @returns {never}
 */
function abortForExportShape(widgetPath, exported) {
  const found = exported.names?.length
    ? `It exports: ${exported.names.join(', ')}.`
    : 'It exports nothing.';
  const missing = [
    exported.hasWidgetClass ? null : 'WidgetClass',
    exported.hasSuggestedTagName
      ? null
      : `suggestedTagName (a non-empty string; this module's is ${exported.suggestedTagNameType})`,
  ].filter(Boolean);

  // Named specifically rather than sharing a string with the load-failure and
  // harness-fault branches: three refusals now write a file, and which one happened has
  // to be readable from the file alone.
  const resultsPath = writeCompletedResults(
    `not evaluated: the widget module loaded but is not shaped like a widget module ` +
      `(missing ${missing.join(' and ')}), so the run ended during the preflight and no ` +
      'requirement was graded. The export shape itself was observed, in a browser, and ' +
      'MODULE-011 and MODULE-014 are the requirements that own that observation — so "not ' +
      'determined" here records only that this run did not grade them. What was observed ' +
      'is reported on the command line.',
  );

  abort(
    EXIT.usage,
    `${widgetPath} loaded, but it is not shaped like a widget module.\n\n${found}\n` +
      `Missing: ${missing.join(' and ')}.\n\n` +
      'A widget module exports the element class and a suggested tag name, and registers ' +
      'nothing:\n\n' +
      "    export const suggestedTagName = 'acme-flashcard';\n" +
      '    export class WidgetClass extends HTMLElement { /* ... */ }\n\n' +
      'The suggested tag name carries a vendor prefix, and it is read from the export rather ' +
      'than from the filename so that it survives being served from an arbitrary URL. ' +
      'Registration belongs to the host; if the distribution needs to register itself for a ' +
      `page with no host, that goes in a separate registration sidecar.\n\n` +
      describeResultsFile(resultsPath),
  );
}

/**
 * The widget configuration named by `--config`, read and parsed before anything is graded.
 *
 * ANY JSON VALUE, BECAUSE LIFECYCLE-008 SAYS "A JSON VALUE". Unlike the container property
 * bag this is not spread onto the element key by key; it is assigned whole, as a host assigns
 * `config`, so there is no top-level shape to insist on and no `__proto__` hazard.
 *
 * EXCEPT `null`. The suite's own API uses `null` for "no configuration", and a host that
 * assigns `config = null` has, for every widget that guards on it, assigned nothing. A file
 * holding only `null` would grade the unconfigured widget while the operator believed they
 * had configured it, so it is refused as a usage error that says so.
 *
 * Read at process start for the reason the container file is: a missing file found minutes
 * into a run would look like a widget that rendered nothing.
 *
 * @param {string} named
 * @returns {unknown}
 */
function readWidgetConfig(named) {
  const resolved = resolve(named);
  const shape =
    '--config names a JSON file holding the content a host sets as this widget’s `config` ' +
    'property (LIFECYCLE-008): the `config` of one entry in a content envelope’s `widgets`.';
  if (!existsSync(resolved)) {
    abort(
      EXIT.usage,
      `--config names ${named}, and there is no file there.\n\nLooked for: ${resolved}\n\n${shape}`,
    );
  }
  let text;
  try {
    text = readFileSync(resolved, 'utf8');
  } catch (error) {
    abort(
      EXIT.usage,
      `--config names a file that could not be read: ${resolved}\n\n` +
        `${String((error && error.message) || error)}\n\n${shape}`,
    );
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    abort(
      EXIT.usage,
      `--config names a file that is not valid JSON: ${resolved}\n\n` +
        `${String((error && error.message) || error)}\n\n${shape}`,
    );
  }
  if (parsed === null) {
    abort(
      EXIT.usage,
      `--config names a file that holds only null: ${resolved}\n\n` +
        'The suite uses null to mean no configuration, so it cannot grade a widget configured ' +
        `with null. Leave --config off to grade the widget without content.\n\n${shape}`,
    );
  }
  return parsed;
}

/**
 * Read the property bag that puts this run in container mode, or `null` for an ordinary run.
 *
 * ── THE FAILURE PATHS ARE WRITTEN BEFORE THE HAPPY PATH, AS THIS FILE'S HEADER REQUIRES ──
 *
 * Four of them, and each is a different mistake with a different fix, so each says which: a
 * path that is not there, a file that cannot be read, a file that is not JSON, and a document
 * that is not an object of properties. All four exit with the usage code and none of them
 * opens a browser — every one is a mistake on the operator's side, found before anything is
 * graded, so no results file is written and nothing here is a statement about their container.
 *
 * ── WHY AN EMPTY OBJECT IS A LEGITIMATE FILE ──
 *
 * `{}` says "this container needs nothing set on it before it renders", which is a real answer
 * rather than a null one: a container with fixed slots is a plausible thing to write, and it
 * would otherwise have no way to ask for container mode. The mode is on because the variable
 * is set, never because the file has content in it.
 *
 * ── WHAT THE FILE IS, IN THE SENTENCE THE MESSAGES BELOW ALSO SAY ──
 *
 * The properties a HOST sets on this container before it is connected. The suite applies them
 * verbatim, reads back the named slots the container then renders, and fills those slots with
 * its own leaf children. See src/assertions/container.js for why the suite is told rather than
 * deriving this.
 *
 * @returns {Record<string, unknown>|null}
 */
function readContainerProperties() {
  const named = process.env[CONTAINER_ENV];
  if (named === undefined || named === '') return null;

  const resolved = resolve(named);
  const shape =
    `${CONTAINER_ENV} names a JSON file holding the properties a host sets on a container ` +
    'before it renders — its slot list among them. The suite applies them to the element, ' +
    'reads back the named slots the container renders, and fills those slots with its own ' +
    'leaf children.\n\n' +
    '    {\n' +
    '      "slots": [\n' +
    '        { "slotId": "one", "label": "First question" },\n' +
    '        { "slotId": "two", "label": "Second question" }\n' +
    '      ]\n' +
    '    }\n\n' +
    'The property NAMES are your container’s, not this suite’s: nothing in the specification ' +
    'says how a container learns what slots it holds, so the suite is told rather than ' +
    'guessing. A container that needs nothing set on it takes an empty object.';

  if (!existsSync(resolved)) {
    abort(
      EXIT.usage,
      `${CONTAINER_ENV} is set to ${named}, and there is no file there.\n\n` +
        `Looked for: ${resolved}\n\n${shape}\n\n` +
        `Unset ${CONTAINER_ENV} to grade this module as an ordinary widget.`,
    );
  }

  let text;
  try {
    text = readFileSync(resolved, 'utf8');
  } catch (error) {
    abort(
      EXIT.usage,
      `${CONTAINER_ENV} names a file that could not be read: ${resolved}\n\n` +
        `${String((error && error.message) || error)}\n\n${shape}`,
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    abort(
      EXIT.usage,
      `${CONTAINER_ENV} names a file that is not valid JSON: ${resolved}\n\n` +
        `${String((error && error.message) || error)}\n\n${shape}`,
    );
  }

  // AN OBJECT, AND NOT AN ARRAY. Every value in this document lands on the element as a
  // property, and an array has numeric keys — applying one would set `0`, `1`, `2` on a
  // container and then report that it declared no named slot, which sends the operator to
  // debug their container rather than their file.
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const found = Array.isArray(parsed)
      ? 'an array'
      : `a ${parsed === null ? 'null' : typeof parsed}`;
    abort(
      EXIT.usage,
      `${CONTAINER_ENV} names a file whose top level is ${found}: ${resolved}\n\n` +
        `It must be a JSON object, whose keys are property names.\n\n${shape}`,
    );
  }

  // `__proto__` IS REFUSED, AND IT IS REFUSED RATHER THAN DROPPED. The suite applies this
  // document VERBATIM — `container[key] = properties[key]` — which is the whole reason it can
  // grade a container whose property names it has never seen. `JSON.parse` gives a
  // `"__proto__"` key as an ORDINARY OWN PROPERTY and `Object.fromEntries` keeps it as one, so
  // it survives to that assignment intact; and there the assignment is not an assignment. It
  // invokes `Object.prototype.__proto__`'s setter and REPARENTS the element under test, which
  // then fails every verdict below for reasons no message would name. There is no container
  // this could ever be right for: a property named `__proto__` cannot be set by assignment on
  // any object, so nothing is lost by refusing it and an operator who wrote it learns why
  // instead of watching their container behave impossibly. This project indexes authored data
  // through `Map` everywhere else for exactly this reason (see src/assertions/channel.js); the
  // bag has to stay a plain object because it is applied key by key, so the check is here.
  if (Object.hasOwn(parsed, '__proto__')) {
    abort(
      EXIT.usage,
      `${CONTAINER_ENV} names a file with a "__proto__" key: ${resolved}\n\n` +
        'Every key in this document is set on the container as a property, and that one cannot ' +
        'be: assigning it changes what the element inherits from instead of storing a value, ' +
        'so the graded artefact would stop behaving like the module you pointed at and no ' +
        `verdict would say why.\n\nRemove it and run again.\n\n${shape}`,
    );
  }

  // KEYS BEGINNING `//` ARE DROPPED, AND THIS IS THE ONE PLACE THAT KNOWS IT. JSON has no
  // comments and a file somebody has to write by hand needs one, so a leading `//` key is the
  // convention this project already uses in every schema and catalog it ships. The suite
  // applies what it is handed VERBATIM — that is the whole reason it can grade a container
  // whose property names it has never seen — so a comment that survived to that point would
  // be set on the element as a property named `//`, which is a stray field on a graded
  // artefact for the sake of a sentence in a file.
  return Object.fromEntries(Object.entries(parsed).filter(([key]) => !key.startsWith('//')));
}

/**
 * Run the suite in one engine, and close the browser.
 *
 * Through `runProtocolSuiteInBrowser`, so a browser that stops loading pages partway
 * through (F-99) costs one deadline and one repeated run rather than a hang. The repeat is
 * said on stderr because it makes the run longer and the operator should know why; it does
 * not change the results file, and it names the browser, not the widget. The contexts are
 * opened and closed by that function, bounded for the reason the preflight's closes are.
 *
 * @param {string} engine
 * @param {string} baseURL
 * @param {object} suiteOptions
 * @returns {Promise<object[]>}
 */
async function runEngine(engine, baseURL, suiteOptions) {
  let browser;
  try {
    browser = await playwright[engine].launch();
  } catch (error) {
    abortForMissingBrowser(engine, error);
  }
  try {
    const { results, rerun } = await runProtocolSuiteInBrowser(browser, { baseURL }, suiteOptions);
    if (rerun) {
      writeAll(
        STDERR_FD,
        `${engine}: the browser stopped loading pages partway through; the run was repeated ` +
          'once in a fresh browser. If --timeout is shorter than a page takes to load, the ' +
          'deadline rather than the browser is the cause: raise it.\n',
      );
    }
    return results;
  } finally {
    await closeQuietly(browser, `${engine} browser`);
  }
}

/**
 * Where the results should go, and what has been graded so far.
 *
 * Hoisted above `main()` so the top-level backstop can reach it. A conformance tool
 * that ends without a results file has denied a verdict to every requirement,
 * including all the ones it had already decided — so the two facts needed to write
 * one anyway are kept outside the function that might not return: the path the
 * operator asked for, and the per-engine runs that finished.
 *
 * The run seed is here for the same reason and it is the same argument one step
 * further: a run that ended before it could print a summary is exactly the run
 * somebody needs to reproduce, so the number that reproduces it must be reachable from
 * the path that did not return.
 *
 * @type {{jsonPath: string|null, seed: string|null, runs: Array<{engine: string, results: object[]}>}}
 */
const runState = { jsonPath: null, seed: null, runs: [] };

/**
 * Where the raw per-engine results go when the merged ones cannot be trusted.
 *
 * Beside the requested path rather than instead of it, so an operator who asked for
 * `results.json` and got `results.per-engine.json` can see what happened without
 * being told where to look.
 *
 * @param {string} jsonPath
 * @returns {string}
 */
function perEngineResultsPath(jsonPath) {
  return jsonPath.endsWith('.json')
    ? `${jsonPath.slice(0, -'.json'.length)}.per-engine.json`
    : `${jsonPath}.per-engine.json`;
}

/**
 * Where one engine's standards-vocabulary document goes.
 *
 * ONE DOCUMENT PER ENGINE RATHER THAN ONE MERGED DOCUMENT, and the reason is the
 * vocabulary's own model rather than convenience. EARL's subject is a `WebPage` — one
 * document, one address, one assertor. A merged document would have to either drop the
 * engine, and publish three engines' findings as though one tool had made them, or invent
 * a term for the engine, which the published `@context` does not define and a consumer
 * would therefore ignore. Merging outcomes ACROSS engines is a conformance judgement —
 * worst-first, because the browser-support claim is all three — and it belongs in the
 * results file, where the vocabulary is this package's own and the rule is published.
 *
 * THE ENGINE IS IN THE FILE NAME BECAUSE IT IS THE ONLY PLACE IT HONESTLY FITS, and this
 * is the mechanism that carries what the merged document could not.
 *
 * @param {string} directory The directory the operator named.
 * @param {string} engine
 * @returns {string}
 */
function earlReportPath(directory, engine) {
  return join(directory, `${engine}.earl.json`);
}

/**
 * Turn whatever was graded into a complete results file, and say where it went.
 *
 * AN EXTRACTION, NOT A REDESIGN. These three steps were written inline in the
 * top-level backstop and are moved here verbatim, each still guarded on its own so
 * the recovery cannot itself throw. The `harness-clobbering` and `hostile-throw`
 * controls in tests/cli-resilience.spec.js exercise this path today and are the
 * evidence that nothing moved.
 *
 * It is extracted because the backstop is no longer the only caller. The preflight
 * needs the same three steps: a harness fault before the first assertion used to
 * abort with nothing on disk, which denied a verdict to every requirement for a
 * reason that had nothing to do with any of them.
 *
 * The steps are ordered by what they preserve. Keep what was graded; give every
 * unreached identifier a verdict, so the file is complete rather than truncated at
 * the moment of the failure; write it where the operator asked.
 *
 * @param {string} detail Why the appended identifiers were never evaluated.
 * @returns {string|null} The path written, or `null` if nothing could be written.
 */
function writeCompletedResults(detail) {
  // 1. Keep what was graded. A merge failure here must not lose the runs, so a
  //    collision falls back to first-seen-wins over the flattened per-engine results
  //    — a weaker guarantee than the merge, and the right one when the alternative
  //    is nothing.
  let merged = [];
  try {
    merged = mergeAcrossEngines(runState.runs);
  } catch {
    const seen = new Set();
    for (const run of runState.runs) {
      for (const entry of run?.results ?? []) {
        if (!entry || seen.has(entry.requirementId)) continue;
        seen.add(entry.requirementId);
        merged.push(entry);
      }
    }
  }

  // 2. Give every identifier a verdict.
  let completed = merged;
  try {
    completed = completeResults(merged, detail);
  } catch {
    // Completing is a nicety; writing is not. Fall through with what there is.
  }

  // 3. Write it where the operator asked for it.
  try {
    if (!runState.jsonPath) return null;
    writeResults(completed, runState.jsonPath);
    return runState.jsonPath;
  } catch {
    return null;
  }
}

/**
 * The sentence that tells an operator where the results went, or that none went.
 *
 * ONE PHRASING, FOUR CALLERS, AND THE EXTRACTION IS THE POINT RATHER THAN THE TIDYING
 * (review finding WR-08). Three preflight refusals and the top-level backstop all end a
 * run before it graded anything, and all four now leave a results file — so all four
 * owe the operator the same sentence. Written out at each site they would drift, and
 * the drift would be invisible: a message that named the path at one exit and not at
 * another reads as correct at both, and the operator who hits the silent one simply
 * never learns there is a file to read. A file written and not mentioned is a file
 * nobody looks for.
 *
 * @param {string|null} resultsPath What `writeCompletedResults` returned.
 * @returns {string}
 */
function describeResultsFile(resultsPath) {
  return resultsPath
    ? `A results file was written to ${resultsPath}, with every requirement the suite ` +
        'could have reported on marked as not determined rather than omitted.'
    : 'No results file could be written.';
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: {
        compare: { type: 'string' },
        sidecar: { type: 'string' },
        config: { type: 'string' },
        json: { type: 'string', default: 'webnubs-conformance-results.json' },
        // AN OUTPUT PATH, AND THAT IS THE WHOLE OF THE TIER'S FLAG SURFACE. Nothing here
        // skips the analysis-engine checks, suppresses them, filters their rules, or moves
        // their threshold — no spelling of any of those exists in this file, and their
        // absence is grep-asserted rather than reviewed by eye. The phase goal reads as
        // default-on: running the suite against any widget produces a verdict per numbered
        // requirement INCLUDING those checks, and the README already promises there is
        // nothing to configure about them. A suppressible tier is the negotiated gate under
        // another name, because the operator whose widget fails it is exactly the operator
        // who would reach for the flag.
        earl: { type: 'string' },
        engine: { type: 'string', multiple: true },
        'first-party': { type: 'boolean', default: false },
        timeout: { type: 'string' },
        hostile: { type: 'boolean', default: false },
        isolated: { type: 'boolean', default: false },
        seed: { type: 'string' },
        help: { type: 'boolean', default: false },
      },
    });
  } catch (error) {
    abort(EXIT.usage, `${String((error && error.message) || error)}\n\n${USAGE}`);
  }

  const { values, positionals } = parsed;

  // THE TWO EXITS ARE SEPARATED, AND BOTH GO THROUGH THE SYNCHRONOUS WRITER (review
  // finding WR-02). They shared a `console.log(USAGE)` and a conditional exit code,
  // which put the largest message this file prints — `USAGE`, 2,729 bytes — on the
  // asynchronous writer, on the path a third party meets on their very first
  // invocation: `npx @webnubs/conformance` with no arguments, or with `--help`.
  //
  // THE LOSS IS NOT HYPOTHETICAL AND IS NOT A FUNCTION OF MESSAGE SIZE, which is worth
  // stating because the round-6 review reasoned that at today's size nothing was lost
  // and that the change removed a class rather than a reproduction. Measured here, on
  // Node 24.19.0: `node bin/cli.js --help` with standard output on a FIFO that was
  // momentarily full, and a reader that began draining 300 ms later, exited 0 and
  // delivered NONE of the usage text. Not a truncated version — none of it. The
  // asynchronous writer queues in userland, and `process.exit` discards the queue.
  // 2,729 bytes fit in a pipe's buffer only when the buffer has room, and a reader
  // that is briefly behind is the ordinary case under continuous-integration log
  // capture and behind an output tee.
  //
  // TWO EXITS RATHER THAN ONE, BECAUSE THEY ARE TWO DIFFERENT EVENTS. `--help` was
  // asked for, so it is output and belongs on standard output with a success code.
  // No arguments at all is a usage error, so it is a diagnostic and belongs on
  // standard error with the usage code, exactly where every other refusal in this file
  // already goes. That second half is a change of stream — the old form printed a
  // refusal to standard output — and it is the conventional shape: `webnubs-conformance
  // > out.txt` should leave the reason for the failure on the terminal rather than in
  // the file the operator will not think to read.
  if (values.help) {
    writeAll(STDOUT_FD, `${USAGE}\n`);
    process.exit(0);
  }
  if (positionals.length === 0) {
    abort(EXIT.usage, USAGE);
  }
  if (positionals.length > 1) {
    abort(
      EXIT.usage,
      `Expected one widget module; got ${positionals.length}: ${positionals.join(', ')}.\n\n` +
        'A second pinned build goes to --compare, not as a second positional argument.',
    );
  }

  // Recorded as soon as it is known, and before anything that can fail. The backstop
  // writes to this path, so resolving it late would mean an unanticipated failure
  // early in the run produced no results file for want of knowing where to put one.
  const jsonPath = resolve(values.json);
  runState.jsonPath = jsonPath;

  // CREATED HERE, BEFORE ANY BROWSER OPENS, AND REFUSED RATHER THAN DEFERRED. A directory
  // that cannot be created is an environment problem in exactly the sense the harness
  // server failing to bind is one, and finding it now costs a process start. Found at the
  // END of the run instead, the same problem arrives after several minutes of grading and
  // has no good answer: refusing then would replace a real conformance verdict with an
  // environment exit code, so the record and the status would disagree — and that is a
  // worse defect than the one being reported.
  const earlDir = values.earl === undefined ? null : resolve(values.earl);
  if (earlDir !== null) {
    try {
      mkdirSync(earlDir, { recursive: true });
    } catch (error) {
      abort(
        EXIT.environment,
        `--earl names a directory that could not be created: ${earlDir}\n\n` +
          `${String((error && error.message) || error)}\n\n` +
          'Refused before anything was graded, so no verdict was produced and nothing here ' +
          'is a statement about the widget.',
      );
    }
  }

  // DEDUPLICATED BEFORE VALIDATION (review finding WR-01). `--engine` is repeatable,
  // so `--engine chromium --engine chromium` is a typo anybody can make. Without this
  // it produced two runs for one engine, every requirement collided in the merge, and
  // the operator was told the conformance suite was internally inconsistent and sent
  // into its internals to debug their own command line.
  const engines = [...new Set(values.engine?.length ? values.engine : ALL_ENGINES)];
  for (const engine of engines) {
    if (!ALL_ENGINES.includes(engine)) {
      abort(EXIT.usage, `Unknown engine "${engine}". Choose from: ${ALL_ENGINES.join(', ')}.`);
    }
  }

  // APPLIED HERE, BEFORE ANYTHING OPENS A BROWSER, AND REFUSED RATHER THAN COERCED.
  // A zero, a negative, or a word would expire every evaluation instantly and turn a
  // whole run into "not determined" with nothing in the output saying why — which
  // looks exactly like a browser that stopped answering, and would send an operator
  // to debug the wrong thing. Refusing costs a process start; coercing costs a run
  // and a wrong conclusion.
  //
  // THE COMMAND LINE KEEPS ITS OWN GATE EVEN THOUGH `setEvaluationTimeout` NOW HAS
  // ONE, AND THE DUPLICATION IS THE POINT (review finding WR-03). This block sits
  // AFTER the `parseArgs` try above, so a throw out of the setter is caught by
  // nothing here — it reaches the top-level backstop, which reports the internal exit
  // code and a diagnostic written for a fault in the suite. What happened is a usage
  // error, and the usage code with a message in the operator's own unit is what they
  // need. Two gates; one constant, imported rather than restated, so the two cannot
  // disagree about where the limit is.
  if (values.timeout !== undefined) {
    const seconds = Number(values.timeout);
    if (!Number.isFinite(seconds) || seconds <= 0) {
      abort(
        EXIT.usage,
        `--timeout takes a positive number of seconds; got "${values.timeout}".\n\n` +
          'It is the deadline for each page-side call — a module import, a property read, ' +
          'or a mount. All of those complete in milliseconds for any widget that completes ' +
          `at all, so the default of ${DEFAULT_EVALUATION_TIMEOUT_MS / 1000} is generous; raise it only if a run reports ` +
          'that it stopped waiting on a widget you believe is merely slow.',
      );
    }
    // The comparison is made on the millisecond value because that is the value the
    // setter receives and the value the platform timer holds. The message is written
    // in seconds because that is the unit that was typed.
    if (seconds * 1000 > MAX_EVALUATION_TIMEOUT_MS) {
      abort(
        EXIT.usage,
        `--timeout is larger than this runtime can hold: got "${values.timeout}" seconds, and ` +
          `the largest accepted is ${MAX_EVALUATION_TIMEOUT_MS / 1000} seconds.\n\n` +
          'That is a limit of the platform timer rather than a policy about how long a run ' +
          'may take. Past it the runtime does not refuse the delay — it substitutes one ' +
          'millisecond and says so only in a warning nothing reads. Every page-side call ' +
          'would then expire at once, and the run would report that nothing could be ' +
          'determined about the widget: a message about your widget, caused by this ' +
          `number.\n\nA smaller value, or no --timeout at all for the default of ` +
          `${DEFAULT_EVALUATION_TIMEOUT_MS / 1000} seconds. There is no widget for which a ` +
          'longer deadline than the maximum is the difference between a verdict and none.',
      );
    }
    setEvaluationTimeout(seconds * 1000);
  }

  // THE USAGE CODE AND NOT THE VIOLATION CODE, AND THE `EXIT` MAP IS CLOSED AT FOUR
  // VALUES FOR EXACTLY THIS REASON. A seed that is not a non-negative integer is a
  // mistake on the command line, and exit 1 means "at least one requirement failed" —
  // a continuous-integration job reading that code would record a conformance failure
  // for a typo.
  //
  // REFUSED RATHER THAN COERCED, which is the timeout gate's argument in the same
  // shape. `Number('12e3')`, `Number('0x10')` and `Number(' 7 ')` are all finite, and
  // an accepted value that is not the value that was typed produces a run the printed
  // seed does not reproduce — which is precisely the defect the seed exists to remove.
  // A whole-string digit match is the only form for which "the seed I passed" and "the
  // seed it used" are the same sentence.
  if (values.seed !== undefined && !/^\d+$/.test(values.seed)) {
    abort(
      EXIT.usage,
      `--seed takes a non-negative integer; got "${values.seed}".\n\n` +
        'It is the one number a run prints and accepts back, and it is what makes a failure ' +
        'somebody else hit reproducible on the engine they name. Digits only — no sign, no ' +
        'decimal point, no exponent, no leading 0x, and no surrounding space: a value that ' +
        'had to be coerced would run against a seed other than the one you typed, and the ' +
        'report would then print a number that does not reproduce it.\n\n' +
        '    webnubs-conformance ./widget.js --hostile --seed 12345',
    );
  }

  // GENERATED WHEN ABSENT AND PRINTED EITHER WAY. A seed printed only on the run that
  // used it is a seed missing from every report somebody later wishes they had — and
  // the run that later turns out to have mattered is never the one anybody thought to
  // pass a flag to.
  const runSeed = values.seed ?? String(Math.floor(Math.random() * SEED_CEILING));
  runState.seed = runSeed;

  // READ HERE, BEFORE ANY BROWSER OPENS, ON THE ARGUMENT THE --earl DIRECTORY ALREADY MAKES.
  // A missing or malformed file is a mistake on the command line, and finding it now costs a
  // process start. Found at the point the container tier runs instead, it would arrive after
  // several minutes of grading and would have to be reported as a container that declared no
  // slots — a message about their container, caused by their file.
  const containerProperties = readContainerProperties();
  const widgetConfig = values.config === undefined ? null : readWidgetConfig(values.config);

  const widgetPath = resolveModulePath(positionals[0], 'widget module');
  const comparePath = values.compare ? resolveModulePath(values.compare, 'comparison build') : null;
  const sidecarPath = values.sidecar
    ? resolveModulePath(values.sidecar, 'registration sidecar')
    : null;

  // What the harness serves as the distribution root.
  //
  // The widget's own directory by default. Widened by AT MOST ONE LEVEL when a
  // comparison build or a sidecar is supplied, because two *pinned* builds of one
  // widget live at two immutable URLs and in practice that means two sibling version
  // directories — requiring them in one folder would make the coexistence check
  // unreachable for the shape it exists to test.
  //
  // THE BOUND IS MEASURED FROM THE WIDGET MODULE, NOT FROM THE FILESYSTEM ROOT, and
  // the widget module is passed first for exactly that reason. An earlier version of
  // this comment certified that the computation refused "a directory nobody named" and
  // meant only the literal root: under it, a widget in one subdirectory of a home
  // directory and a comparison build in another resolved to the home directory itself,
  // and the harness published every file the operator could read to an unauthenticated
  // listener for the life of the run. That is not a wider version of the disjoint case,
  // it is the ordinary one — the disjoint case is rare and this one is a plausible
  // command line. `commonAncestor` now refuses it, and the refusal is handled here,
  // before a listener exists.
  // AND THE PATHS ARE RESOLVED BEFORE THE COMPUTATION SEES THEM (review finding
  // WR-01). The directory this names is the directory the listener publishes, and the
  // listener publishes what `safeJoin` resolves — so a bound computed on unresolved
  // paths is a bound on a different directory than the one being served. A resolution
  // difference is the ordinary case rather than a suspicious one: a temporary
  // directory on macOS is itself reached through a platform link. Nothing here refuses
  // because of a difference; the difference is only which value gets measured.
  const suppliedPaths = [widgetPath, comparePath, sidecarPath].filter(Boolean);
  const realWidgetPath = realModulePath(widgetPath, 'widget module');
  const realComparePath = comparePath ? realModulePath(comparePath, 'comparison build') : null;
  const realSidecarPath = sidecarPath ? realModulePath(sidecarPath, 'registration sidecar') : null;
  const resolvedPaths = [realWidgetPath, realComparePath, realSidecarPath].filter(Boolean);

  const widgetRoot = commonAncestor(resolvedPaths);
  if (widgetRoot === null) {
    // The typed paths first and always — those are the ones the operator can act on.
    // The resolved forms are added only when they differ, so the message names the
    // directories actually at issue without explaining a distinction that usually is
    // not there.
    const differs = resolvedPaths.some((path, index) => path !== suppliedPaths[index]);
    const resolvedBlock = differs
      ? `Those paths resolve to:\n${resolvedPaths.map((path) => `    ${path}`).join('\n')}\n\n` +
        'The harness serves the directory the paths resolve to, so that is where the ' +
        `distance is measured from:\n    ${dirname(realWidgetPath)}\n\n`
      : '';

    abort(
      EXIT.usage,
      'The widget module and the files given to --compare/--sidecar share no common ' +
        'directory close enough to the widget module to serve.\n\n' +
        `Paths supplied:\n${suppliedPaths.map((path) => `    ${path}`).join('\n')}\n\n` +
        `The widget module's own directory:\n    ${dirname(widgetPath)}\n\n` +
        resolvedBlock +
        'The harness serves one directory over a local HTTP listener for the life of the ' +
        'run, and it will not serve one more than one level above the widget module. ' +
        'Reaching every path above would mean serving a directory further up than that — ' +
        'publishing more of this machine than you named. A home directory and a ' +
        'top-level directory such as /Users both qualify, and neither looks wide from a ' +
        'command line.\n\n' +
        'The shape that works: put the pinned builds in sibling version directories under ' +
        'one parent directory, and keep a sidecar in the widget module’s own directory.',
    );
  }

  // Resolved paths on both sides, because `widgetRoot` is now a resolved directory and
  // a relative path between one resolved and one unresolved form is not a path at all.
  const asServedUrl = (path) => {
    if (path === null) return null;
    return `/widget/${relative(widgetRoot, path).split(sep).join('/')}`;
  };

  // One argument each, because the helper takes one (review finding WR-10). The second
  // was a label, silently discarded at all three sites. Dropped rather than given a
  // parameter to land in: this helper produces a served URL and has no refusal path of
  // its own to label, so the parameter would have had no use and would have gone stale.
  const widgetUrl = asServedUrl(realWidgetPath);
  const compareUrl = asServedUrl(realComparePath);
  const sidecarUrl = asServedUrl(realSidecarPath);

  let server;
  try {
    // Port 0: the operating system picks a free one. A fixed port makes two runs on
    // one machine collide, and a conformance suite people run often is a conformance
    // suite that has to tolerate being run twice at once.
    server = await startServer({ port: 0, widget: realWidgetPath, widgetRoot });
  } catch (error) {
    abort(
      EXIT.environment,
      `The harness server could not start: ${String(error.message || error)}`,
    );
  }

  try {
    // Preflight. Cheap, one engine, and it answers the two questions worth answering
    // before spending the rest of the run: does the module load, and is it shaped
    // like a widget. Done in a browser because that is the only place the answer is
    // real — the module imports bare specifiers the harness's import map resolves.
    let browser;
    try {
      browser = await playwright[engines[0]].launch();
    } catch (error) {
      abortForMissingBrowser(engines[0], error);
    }

    let exported;
    try {
      const context = await browser.newContext({ baseURL: server.url });
      const page = await context.newPage();
      await page.goto('/harness.html');
      exported = await describeExportsOnPage(page, widgetUrl);
      // BOUNDED, AND THE REASON IS THE BRANCH BELOW. When a page-side evaluation hits
      // its deadline the page's main thread is still executing — that is what a
      // deadline expiring means. An awaited close on it here is a SECOND unbounded
      // wait on the same stuck page, and a recovery path that can fail in the same
      // way as the failure it recovers from is not a recovery path: the run would
      // park in this block, before the results file below was ever written.
      await closeQuietly(context, 'preflight browser context');
    } finally {
      await closeQuietly(browser, `${engines[0]} browser`);
    }

    if (exported.harnessError) {
      // WRITTEN BEFORE THE ABORT, AND THAT ORDER IS THE FIX. This branch used to
      // abort with nothing on disk, so any harness fault before the first assertion
      // denied a verdict to every requirement in the suite for a reason that had
      // nothing to do with any of them.
      const resultsPath = writeCompletedResults(
        'not evaluated: the run ended during the preflight, before any requirement was ' +
          'evaluated. Nothing about the widget was observed, so this is "not determined" ' +
          'rather than a finding of non-conformance.',
      );
      const wroteFile = describeResultsFile(resultsPath);

      if (exported.harnessError.includes(EVALUATION_DEADLINE_MARKER)) {
        // The internal code rather than the environment code. Nothing is wrong with
        // the environment — the browser answered, the server served, the module was
        // fetched. The page simply never came back, which is the third cause the
        // usage text's exit-code-4 paragraph names.
        abort(
          EXIT.internal,
          `${widgetPath} did not finish evaluating in the ${engines[0]} browser.\n\n` +
            `${exported.harnessError}\n\n` +
            `${wroteFile}\n\n` +
            'THIS IS NOT A FINDING OF NON-CONFORMANCE. The harness stopped waiting, so it ' +
            'observed nothing at all and every requirement is recorded as not determined. ' +
            'A module body that never finishes — a loop whose condition is never false, an ' +
            'await that never resolves — produces exactly this. Raise the deadline with ' +
            '--timeout <seconds> if the module is merely slow to evaluate.',
        );
      }

      // The environment code, not the usage code, and the message names the browser
      // rather than the operator's module. The question never reached the page, so
      // nothing was learned about the file they pointed us at — telling them it is
      // malformed would send them to debug something that was never read.
      abort(
        EXIT.environment,
        `The ${engines[0]} browser could not be asked to load ${widgetPath}.\n\n` +
          `${exported.harnessError}\n\n` +
          'The preflight runs one page in one engine and evaluates a module import in it. ' +
          'A failure at that boundary is a browser or harness fault — the widget module was ' +
          'never read, so nothing here is a statement about it. Re-running usually works; a ' +
          `reproducible failure is a defect in this suite.\n\n${wroteFile}`,
      );
    }
    if (exported.error) {
      // WRITTEN BEFORE THE ABORT, FOR THE REASON THE BRANCH ABOVE ALREADY IS (review
      // finding WR-08). This branch used to abort with nothing on disk while the
      // harness-fault branch four lines up wrote a complete file, and the asymmetry is
      // not defensible from the consumer's side: a registry running the suite over
      // submitted widgets got a results file for a browser hiccup and no file at all
      // for a widget that would not load. "Not evaluated" and "not present" are
      // different claims, and a missing file makes them the same claim.
      //
      // THE DETAIL NAMES THIS CAUSE SPECIFICALLY AND IS NOT SHARED WITH THE OTHER TWO
      // BRANCHES. Three refusals now write a file; a consumer reading one of them must
      // be able to tell which happened from the file alone, without correlating it
      // against an exit code it may not have kept.
      //
      // EVERY IDENTIFIER IS `cantTell` RATHER THAN THE VERDICT EACH ASSERTION WOULD
      // HAVE REACHED, AND THAT IS A DELIBERATE NARROWING. `assertExportShape` returns
      // `cantTell` for a load failure and `assertNoSelfRegistration` likewise, so those
      // two would agree — but reaching the rest would mean running the suite, and a
      // file carrying a `fail` beside an exit code of 2 would have the record and the
      // status disagreeing, which is a worse defect than the one being closed. What
      // this task changes is that the file exists and is complete; what it does not
      // change is how the run is graded.
      const resultsPath = writeCompletedResults(
        'not evaluated: the widget module could not be loaded as an ES module, so the run ' +
          'ended during the preflight before any requirement was evaluated. Nothing about ' +
          'the widget was observed, so this is "not determined" rather than a finding of ' +
          'non-conformance — but the module not loading is a fact about the module, and the ' +
          'command line reported it as such.',
      );

      abort(
        EXIT.usage,
        `${widgetPath} exists but could not be loaded as an ES module.\n\n${exported.error}\n\n` +
          'The file is served over HTTP and imported by the browser exactly as a host would ' +
          `import it, so this is the error a real deployment would produce.\n\n` +
          describeResultsFile(resultsPath),
      );
    }
    if (!exported.hasWidgetClass || !exported.hasSuggestedTagName) {
      abortForExportShape(widgetPath, exported);
    }

    const suiteOptions = {
      widgetUrl,
      compareUrl,
      sidecarUrl,
      suggestedTagName: exported.suggestedTagName,
      thirdParty: !values['first-party'],
      seed: runSeed,
      // `null` FOR EVERY ORDINARY RUN, AND THAT IS NOT A DEGRADED MODE. A leaf widget renders
      // no named slot, so the container tier reports eight `cantTell`s naming the reason —
      // which is the honest answer for a module that is not a container, and a different claim
      // from having passed eight requirements about containment.
      containerProperties,
      // `null` unless the operator passed `--config`. See `readWidgetConfig`.
      widgetConfig,
    };

    // THE PORT PREFLIGHT, BEFORE ANY GRADING AND ONCE PER ENGINE. This is the only
    // thing in the system that can tell a suite bug from a widget bug in the one case
    // where the two are indistinguishable from the output: a port whose message queue
    // was never enabled queues every frame forever, with no error anywhere, so every
    // host-services call over the isolated transport simply never settles — which is
    // bit-for-bit the never-resolving signature the uncooperative host exists to
    // produce. The isolated run and the reference run would then AGREE, because the
    // suite is broken in the way the widget is being tested for, and nothing in the
    // report would look wrong.
    //
    // PER ENGINE, NOT ONCE, because the claim is about an engine. A port that
    // round-trips in Chromium and not in WebKit would poison one third of the isolated
    // run and leave the other two thirds looking like corroboration.
    if (values.isolated) {
      for (const engine of engines) {
        let probe;
        let context = null;
        try {
          probe = await playwright[engine].launch();
        } catch (error) {
          abortForMissingBrowser(engine, error);
        }
        let report;
        try {
          context = await probe.newContext({ baseURL: server.url });
          report = await assertPortTransportRoundTrips(context);
        } finally {
          await closeQuietly(context, `${engine} port-preflight context`);
          await closeQuietly(probe, `${engine} browser`);
        }

        if (!report.ok) {
          // The ENVIRONMENT code, and the message says plainly that no verdict about
          // the widget was produced. This is a fault in the suite's own transport;
          // reporting it as anything about the widget would be the exact confusion the
          // preflight exists to prevent.
          abort(
            EXIT.environment,
            `The conformance suite could not round-trip its own message port in ${engine}, ` +
              'so --isolated was refused before anything was graded.\n\n' +
              `${report.reason}\n\n` +
              'NO VERDICT ABOUT THE WIDGET WAS PRODUCED and nothing here is a statement about ' +
              'it. The isolated transport is the suite’s own machinery: a port that does ' +
              'not deliver makes every host-services call expire, which is indistinguishable ' +
              'from a host that never answers — so a run that continued would have reported ' +
              'the suite’s defect as the widget’s.\n\n' +
              `Run seed: ${runSeed}. Re-run without --isolated for a same-realm verdict.`,
          );
        }
      }
    }

    // Pushed to the hoisted run state rather than to a local, so the top-level
    // backstop can still write the engines that finished if a later one does not.
    const runs = runState.runs;

    /**
     * Every analysis the tier took, per engine, in the order it took them.
     *
     * COLLECTED FROM THE REFERENCE RUN ONLY, AND NOT FROM THE COMPARISON RUNS BELOW. The
     * comparison runs grade the same widget under a host that misbehaves or across a
     * message port; their analyses would be a second and a third set of observations of the
     * same page, and folding all three into one document would publish assertions a
     * consumer could not attribute to any one condition. The comparisons exist to produce
     * the two cross-run verdicts, and those live in the results file.
     *
     * @type {Map<string, {url: string, raw: any[], state: string}[]>}
     */
    const analysesByEngine = new Map();

    for (const engine of engines) {
      const collected = [];
      if (earlDir !== null) analysesByEngine.set(engine, collected);
      runs.push({
        engine,
        results: await runEngine(engine, server.url, {
          ...suiteOptions,
          engine,
          // ABSENT UNLESS THE OPERATOR ASKED FOR THE ARTIFACT. The tier runs identically
          // either way — this is where the documents go, never whether the checks happen.
          onRawAnalysis: earlDir === null ? undefined : (observed) => void collected.push(observed),
        }),
      });
    }

    /**
     * Grade the whole suite again, in every engine, with one thing changed.
     *
     * MERGED ACROSS ENGINES SEPARATELY FROM THE REFERENCE RUN, and the two folds are
     * kept in that order deliberately: engines collapse first because a widget that
     * fails on one of three has failed under that host, and only then do the runs
     * collapse by the published table. Folding the other way round would let a
     * `cantTell` from one engine's uncooperative run absorb a `fail` from another
     * engine's, and the browser-support claim would narrow silently.
     *
     * @param {object} overrides
     * @returns {Promise<object[]>}
     */
    const gradeAgain = async (overrides) => {
      const again = [];
      for (const engine of engines) {
        again.push({
          engine,
          results: await runEngine(engine, server.url, { ...suiteOptions, ...overrides, engine }),
        });
      }
      return mergeAcrossEngines(again);
    };

    // Guarded on its own rather than left to escape `main()`. A throw from the
    // merge would otherwise reject out of the top-level await and end the process
    // with a stack trace and no explanation — the same uncaught-rejection failure
    // mode the page-side guards exist to remove, reintroduced by the check that
    // exists to make a lost finding loud.
    let results;
    try {
      results = mergeAcrossEngines(runs);
    } catch (error) {
      // WR-02. This message used to tell the operator that nothing detected had been
      // discarded and that the per-engine results were named above, and both halves
      // were false: only the colliding identifier was named, and no file was written
      // at all. The findings are written beside the requested path instead, and the
      // sentence below now describes what the code actually did.
      const sidePath = perEngineResultsPath(jsonPath);
      let written = null;
      try {
        writeResults(runs, sidePath);
        written = sidePath;
      } catch {
        // Saying "a file exists" when the write failed is the same defect one level
        // down, so the message branches on what actually happened.
        written = null;
      }

      abort(
        EXIT.internal,
        `${describeThrown(error)}\n\n` +
          'The merged results were NOT written, because they could not be trusted: merging by ' +
          'requirement identifier when two assertions claim one identifier discards a ' +
          'finding.\n\n' +
          (written
            ? `The raw per-engine results this run produced were written to ${written} ` +
              'instead, so nothing detected has been lost. Re-run after the identifier ' +
              'collision is fixed to get a merged verdict.'
            : 'The raw per-engine results could not be written either, so this run produced ' +
              'no results file. Re-run after the identifier collision is fixed.'),
      );
    }

    // THE COMPARISON RUNS, AND THE ORDER MATTERS. The reference run is graded first
    // and is the run every comparison is made against, so a failure in a comparison
    // run cannot change what the reference observed.
    const comparisons = [{ label: RUN_LABELS.reference, results }];
    let uncooperative = null;
    let isolated = null;

    if (values.hostile) {
      uncooperative = await gradeAgain({ hostMode: 'uncooperative' });
      comparisons.push({ label: RUN_LABELS.uncooperative, results: uncooperative });
    }
    if (values.isolated) {
      isolated = await gradeAgain({ transport: 'isolated' });
      comparisons.push({ label: RUN_LABELS.isolated, results: isolated });
    }

    // THE CROSS-RUN VERDICTS REPLACE THE COMPLETION PASS'S PLACEHOLDERS RATHER THAN
    // JOINING THEM. `runProtocolSuite` appends an unresolved entry for CHANNEL-020 and
    // CHANNEL-021 saying the comparison was not requested; appending the real verdict
    // beside it would put two results for one identifier into one file, which is the
    // precise thing every merge in this package throws to prevent.
    const crossRun = new Map();
    if (uncooperative !== null) {
      const verdict = await assertVerdictsSurviveAnUncooperativeHost({
        cooperative: results,
        uncooperative,
      });
      crossRun.set(verdict.requirementId, verdict);
    }
    if (isolated !== null) {
      const verdict = await assertVerdictsSurviveTheTransport({
        sameRealm: results,
        isolated,
      });
      crossRun.set(verdict.requirementId, verdict);
    }

    let merged;
    try {
      merged = mergeAcrossRuns(comparisons).map(
        (entry) => crossRun.get(entry.requirementId) ?? entry,
      );
    } catch (error) {
      abort(
        EXIT.internal,
        `${describeThrown(error)}\n\n` +
          'The comparison runs could not be merged, so no merged verdict was written: a ' +
          'cross-run merge that cannot combine two results by identifier would have to ' +
          'discard one of them, and a conformance tool must not produce a clean bill of ' +
          `health it had the evidence to refuse.\n\nRun seed: ${runSeed}.`,
      );
    }

    writeResults(merged, jsonPath);

    // THE STANDARDS-VOCABULARY DOCUMENTS, WRITTEN AFTER THE RESULTS AND ONLY ON THE PATH
    // THAT PRODUCED THEM.
    //
    // AN ENGINE THAT REACHED NO ANALYSIS GETS NO DOCUMENT. A widget that would not mount,
    // an engine whose axe injection failed, a walk that ended before the first state: each
    // of those is already one `cantTell` in the results file, with the reason in its
    // detail. An EARL document for it would be a claim in a machine-readable vocabulary
    // about a run that did not happen — and a document asserting nothing reads, to a
    // consumer counting assertions, exactly like a page with nothing wrong with it.
    //
    // A FAILURE TO WRITE ONE DOES NOT CHANGE THE EXIT CODE, and the exit set stays closed
    // at four. By this line the verdict exists and has been written; replacing it with an
    // environment code would make the status disagree with the record on disk. The
    // directory was created before any browser opened, so the environment problem this
    // could still be has already been refused where refusing it was free.
    const earlWritten = [];
    if (earlDir !== null) {
      for (const engine of engines) {
        const observed = analysesByEngine.get(engine) ?? [];
        if (observed.length === 0) continue;
        try {
          const path = earlReportPath(earlDir, engine);
          // The address of the page that was actually analysed, taken from that page. Every
          // analysis in one engine's run is of one harness page, so the first is the run's
          // subject; the fold below is what makes several states one subject's assertions.
          writeEarlReport(
            toEarl(foldRawAnalyses(observed.map((entry) => entry.raw)), observed[0].url),
            path,
          );
          earlWritten.push(path);
        } catch (error) {
          writeAll(
            STDERR_FD,
            `The EARL document for ${engine} could not be written: ` +
              `${String((error && error.message) || error)}\n` +
              'The verdict below is unaffected — it was graded, merged and written before ' +
              'this, and the exit code carries it.\n',
          );
        }
      }
    }

    console.log('');
    console.log(
      formatSummary(merged, { engines, title: `WebNubs conformance — ${basename(widgetPath)}` }),
    );
    console.log('');
    // PRINTED ON EVERY RUN, WHETHER OR NOT A COMPARISON WAS ASKED FOR, AND PRINTED
    // BESIDE THE VERDICT RATHER THAN BEHIND A FLAG. CHANNEL-022 requires a run to
    // report the seed it drew from AND to accept it back; this is the reporting half,
    // and half a round trip is a reproducibility nobody can reach.
    //
    // ON THE SUCCESS PATH THIS GOES THROUGH THE SAME WRITER AS THE SUMMARY IT BELONGS
    // TO, WHICH IS DELIBERATE AND IS THE OPPOSITE OF CARELESS. The success path ends
    // with `process.exitCode` and lets Node exit naturally, which flushes the queue —
    // the structural test over bin/ says so at length and forbids widening its rule
    // into a ban. What discards a queued write is `process.exit()`, and every path in
    // this file that reaches it prints the seed through `writeAll` instead. Mixing a
    // synchronous `writeAll` into this block would also reorder it against the summary
    // on a piped descriptor, so the seed would arrive before the verdict it belongs to.
    console.log(
      `run seed: ${runSeed}${values.seed === undefined ? ' (generated)' : ' (as supplied)'}`,
    );
    console.log(`runs merged: ${comparisons.map((run) => run.label).join('; ')}`);
    console.log(`machine-readable results: ${jsonPath}`);
    // WHAT WAS CHECKED AND BY WHAT — NEVER WHAT THE RESULT MEANS. This line names an
    // engine, a rule set and a file. It does not say the widget is accessible and it does
    // not name a conformance level, because the automated tier reaches roughly a third of
    // what matters and the manual tier is not run by this command. A summary line that
    // elided either would be the overstated conformance claim this project refuses
    // everywhere else, printed by the tool whose whole purpose is to refuse it.
    if (earlWritten.length > 0) {
      console.log(`axe-core rule outcomes, per engine (EARL): ${earlWritten.join(', ')}`);
    }

    process.exitCode = exitCodeFor(merged);
  } finally {
    // BOUNDED AND NON-REJECTING, FOR THE REASON EVERY OTHER CLOSE IN THIS FILE IS
    // (review finding WR-01). This was `await server.close()`, the one unbounded wait
    // left in the run, and it sits in the `finally` every path passes through —
    // including the success path, after the summary has been printed and the exit code
    // set.
    //
    // The listener is bounded at its own source now, so the wait is short. This call
    // is here for the second consequence, which the source-level bound does not cover:
    // `close` REJECTS rather than resolving when the callback receives an error. A
    // rejection here escapes `main()`, reaches the top-level backstop, rewrites the
    // results file, and aborts with "the conformance run ended before it could produce
    // a verdict" — a completed, correctly graded run reported as an internal fault, on
    // the strength of a teardown that says nothing about the widget. `closeQuietly`
    // never rejects and never waits longer than its own bound, which is exactly the
    // disposition a teardown after the verdict is owed.
    await closeQuietly(server, 'harness server');
  }
}

// THE BACKSTOP, AND IT IS THE POINT OF THE HOISTED RUN STATE ABOVE.
//
// Until this existed, `main()` was invoked by a bare top-level `await` with no catch.
// Anything that reached it — a rejection from a page-side evaluation, a browser that
// went away, a defect in this suite — ended the process by uncaught rejection: a
// stack trace on standard error, no results file, no summary, and no verdict for a
// single requirement. One widget could deny every unrelated requirement's verdict,
// which the phase-01 verification reproduced three times in three different shapes
// before the property was fixed structurally rather than case by case.
//
// The three recovery steps are ordered by what they preserve, and each is guarded on
// its own so the recovery cannot itself throw. They live in `writeCompletedResults`
// above because the preflight needs the same three; the behaviour here is unchanged.
// `abort` writes to standard error and exits, so nothing below it runs.
try {
  await main();
} catch (error) {
  const resultsPath = writeCompletedResults(
    'not evaluated: the run ended before this requirement was reached. This is a defect ' +
      'in the conformance suite or an unrecoverable browser fault, and it is not a ' +
      'statement about the widget under test.',
  );

  abort(
    EXIT.internal,
    'The conformance run ended before it could produce a verdict.\n\n' +
      `Underlying cause: ${describeThrown(error)}\n\n` +
      (resultsPath
        ? `A results file was written to ${resultsPath}. Every requirement the suite could ` +
          'have reported on carries a verdict in it; the ones that were never reached are ' +
          'marked as not determined rather than omitted.\n\n'
        : 'No results file could be written.\n\n') +
      (runState.seed === null
        ? ''
        : `Run seed: ${runState.seed}. Pass it back with --seed to reproduce this run ` +
          'exactly.\n\n') +
      'This is a defect in the conformance suite or an unrecoverable browser fault. It is ' +
      'NOT a verdict about the widget under test: nothing here says the widget is ' +
      'non-conformant, only that this run could not finish grading it.',
  );
}
