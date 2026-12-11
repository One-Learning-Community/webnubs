// Every protocol-tier assertion, run against the bundled fixture, in all three
// engines.
//
// The file is in `tests/` rather than `test/` because playwright.config.js declares
// `testDir: './tests'` and the package manifest lists `tests` in its published
// files. Both were written by the plan that owns them and neither is this plan's to
// edit.
//
// Two kinds of test live here and the second kind matters more than the first.
//
// The ordinary kind runs an assertion against the fixture and expects `pass`. The
// other kind is a NEGATIVE CONTROL: it points an assertion at something that
// violates the requirement and requires the assertion to say so. An assertion that
// has never been seen to fail is a function that returns `pass`, and the fixture is
// conformant by construction, so without the controls below every one of these
// checks would be green whether or not it worked. A silently disabled observation is the threat; these are
// the mitigation.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

import {
  EMITTABLE_REQUIREMENTS,
  runProtocolSuite,
  runProtocolSuiteInBrowser,
} from '../src/index.js';

import {
  assertExportShape,
  assertNoSelfRegistration,
  assertSingleSubstrateCopy,
  assertTwoPinnedVersionsCoexist,
} from '../src/assertions/module-topology.js';
import {
  assertFocusContract,
  assertFocusDeclines,
  assertOpenShadowRoot,
  assertWorksInForeignShadowRoot,
} from '../src/assertions/element-contract.js';
import { CONTAINER_REQUIREMENTS, assertContainerContract } from '../src/assertions/container.js';
import {
  assertMainModuleDoesNotRegister,
  assertSidecarRegisters,
} from '../src/assertions/standalone.js';
import { assertUnscoredResult } from '../src/assertions/telemetry.js';
import {
  REORDER_CANDIDATE_CHORDS,
  assertReorderOperation,
} from '../src/assertions/accessibility.js';
import {
  assertCallsOnlyDeclaredServices,
  assertCapabilityDeclaration,
  assertDiscoveryHandshake,
  assertPayloadsSurviveTransport,
  assertVerdictsSurviveAnUncooperativeHost,
  assertVerdictsSurviveTheTransport,
  assertVersionCompatibility,
} from '../src/assertions/channel.js';
// The suite's own host, imported here and NOWHERE ELSE IN THIS FILE'S ASSERTION CASES.
// The host-obligation self-tests at the end of this file drive `connect` and `invoke`
// directly, in Node, because those two are pure functions of their arguments — no
// document, no page, no widget. Every other test in this file reaches the host the way
// a widget does, over HTTP from a harness page, and must keep doing so.
import { DECLARABLE_SERVICES, HOST_REVISION, createMinimalHost } from '../src/host/minimal-host.js';
import {
  ACQUISITION_DEADLINE_MARKER,
  OUTCOMES,
  acquireHostPage,
  assertPortTransportRoundTrips,
  evaluationTimeoutMs,
  isBrowserWedged,
  setEvaluationTimeout,
  withHarnessPage,
} from '../src/assertions/support.js';
import {
  RUN_MERGE_RULE,
  exitCodeFor,
  formatSummary,
  mergeAcrossEngines,
  mergeAcrossRuns,
} from '../src/reporter.js';
// Imported rather than spelled as a literal a second time. The binding name is one
// constant with two consumers by design, and a control that hard-coded it would keep
// passing after a rename while testing a collision that could no longer happen.
import { DEFINE_BINDING_NAME, FRAME_PATH } from '../src/server.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(HERE, '..');
/**
 * The assertion files the three structural tests below scan.
 *
 * HAND-MAINTAINED, AND A NEW FILE THAT IS NOT ADDED HERE MAKES EVERY ONE OF THOSE
 * CHECKS SILENTLY NARROWER RATHER THAN LOUDER. The ownership check would stop seeing a
 * collision between an old assertion and a new one; the covers-comment parity check
 * would stop reading the new file's comments; the emittable-map check would compare
 * `EMITTABLE_REQUIREMENTS` against a subset of the assertions it describes and report a
 * disagreement that is about this list rather than about the map. The anti-vacuity
 * floors in each of the three are floors precisely so that an addition here raises them
 * rather than tripping them.
 */
const ASSERTION_FILES = [
  'module-topology.js',
  'element-contract.js',
  'standalone.js',
  'channel.js',
  // `accessibility.js` ARRIVED WITH THE SHIPPABLE TIER AND ADDING IT HERE IS WHAT MAKES
  // THAT TIER VISIBLE TO ALL FOUR CHECKS. Without the entry, `assertAutomatedAccessibility`
  // is an assertion the ownership scan never sees, the covers-comment scan never reads, and
  // the emittable-map comparison reports a disagreement about — the map would carry a
  // seventeenth key that `covered` has no way to produce, and the failure would read as a
  // defect in the map rather than as an omission here.
  //
  // The file carries TWO covers comments, one above each exported assertion, and it used to
  // carry one. `assertAutomatedAccessibility` owns `A11Y-020` — the whole automated tier as a
  // single identifier — and `assertReorderOperation` owns §5.2's seven. Both live in this
  // file because this directory keeps one file per SPECIFICATION SECTION rather than one per
  // assertion, and both of those sections are `spec/protocol/07-accessibility.md`. The scan
  // below splits on the marker and loops over the chunks, so the second comment needed no
  // change to it; this sentence is corrected because the previous one asserted a count that
  // is no longer true, and a comment that miscounts what a scan will find is how the next
  // reader concludes the scan is broken.
  //
  // `analyseRaw` in that file is deliberately a `const` binding and not an
  // `export async function`: it emits no result, so it must not present itself to the parity
  // check as a second assertion. That is recorded in its own docstring too, because the
  // failure a rewrite would produce names covers comments rather than the line that caused
  // it. The verdict helpers below `assertReorderOperation` are plain `function` declarations
  // for the same reason, which is the shape `telemetry.js` established.
  'accessibility.js',
  // `telemetry.js` IS THE SECTION'S FIRST ASSERTION FILE AND IS LISTED FOR THE SAME REASON
  // `accessibility.js` IS. Without the entry, `assertUnscoredResult` is an assertion the
  // ownership scan never sees, the covers-comment scan never reads, and the emittable-map
  // comparison reports a disagreement about — the map would carry a key `covered` has no way
  // to produce, and the failure would read as a defect in the map rather than as an omission
  // here.
  //
  // The file carries ONE covers comment above its one exported assertion, which owns three
  // identifiers. The three verdict helpers below that assertion are deliberately plain
  // `function` declarations rather than exported ones: each emits one identifier through a
  // local `const id`, and the ownership scan attributes all three to the assertion whose
  // chunk they sit in — which is correct, because it is the assertion that returns them.
  'telemetry.js',
  // `container.js` IS THE CONTAINER SECTION'S ONE ASSERTION FILE AND IS LISTED FOR THE SAME
  // REASON THE TWO ABOVE ARE. Without the entry, `assertContainerContract` is an assertion the
  // ownership scan never sees, the covers-comment scan never reads, and the emittable-map
  // comparison reports a disagreement about — the map would carry a key `covered` has no way
  // to produce, and the failure would read as a defect in the map rather than as an omission
  // here.
  //
  // The file carries ONE covers comment above its one exported assertion, which owns EIGHT
  // identifiers — every normative widget-target record in `09-container.md`. The eight verdict
  // helpers below that assertion are deliberately plain `function` declarations rather than
  // exported ones, and they sit BELOW it rather than above: each emits one identifier through
  // a local `const id`, and the ownership scan attributes an emission to the assertion whose
  // chunk it sits in, so a helper above the covers comment would land in the file preamble and
  // its identifier would be attributed to nothing. That is `telemetry.js`'s shape exactly.
  'container.js',
  // `config-check.js` owns the configuration gate's four identifiers from ONE covers comment
  // above its one exported assertion; `grade` and the probe below it are plain functions, so
  // the ownership scan attributes their emissions to that assertion.
  'config-check.js',
].map((name) => join(PACKAGE_ROOT, 'src/assertions', name));
/** Where `runProtocolSuite` lists the assertions a run actually executes. */
const SUITE_FILE = join(PACKAGE_ROOT, 'src/index.js');
/** The one file permitted to contain a call that crosses into the page. */
const GUARDED_WRAPPER_FILE = join(PACKAGE_ROOT, 'src/assertions/support.js');
/**
 * The executable directory, walked rather than listed, for the reason
 * `sourceFilesUnder`'s own docstring gives: a scan of "the sources" should be a scan of
 * all of them rather than of a list somebody maintains by hand. A second file added to
 * `bin/` is covered without anybody remembering to add it here.
 */
const CLI_DIR = join(PACKAGE_ROOT, 'bin');
/**
 * The file the exit-delivery scan is named for. It exists so the scan can assert the
 * walk actually returned it — a walk over a directory that had been moved or emptied
 * would otherwise report zero offenders and be counted as coverage.
 */
const CLI_FILE = join(PACKAGE_ROOT, 'bin/cli.js');

/**
 * A direct call of the immediate exit.
 *
 * THE LITERAL OPEN PARENTHESIS IS LOAD-BEARING AND MUST NOT BE RELAXED. It is the whole
 * of what keeps `process.exitCode` out of the match set, and `process.exitCode` is the
 * CORRECT form on this file's success path: it sets the code and lets Node exit
 * naturally, which flushes the queued output. `process.exit()` is the form that discards
 * the userland write queue — measured in the earlier finding as zero of 2,577 characters delivered,
 * not a truncation. A scan that matched both would report the success path as an
 * offender, and the next person would widen it until it said nothing.
 *
 * Held as a source string rather than as a `RegExp`, matching the convention
 * `PAGE_BOUNDARY_CROSSING_SOURCE` above sets, so that each use compiles its own and no
 * `lastIndex` can be carried from one scan into the next.
 */
const CLI_EXIT_SITE_SOURCE = '\\bprocess\\.exit\\s*\\(';

/**
 * A call of the asynchronous writer this package's exits may not reach for.
 *
 * Held as a source string for the same reason as above.
 */
const CLI_CONSOLE_CALL_SOURCE = '\\bconsole\\.\\w+\\s*\\(';

/** The hardened synchronous writer every exit in `bin/` has to deliver through. */
const CLI_HARDENED_WRITER = 'writeAll';

/**
 * Every Playwright primitive this package uses that crosses into the page.
 *
 * ENUMERATED RATHER THAN INFERRED, AND THE ENUMERATION IS THE MAINTENANCE COST OF THIS
 * CHECK. A primitive this package does not call is deliberately absent; adding a call
 * to one means adding it here in the same commit, and the structural check is what
 * makes forgetting loud rather than silent.
 *
 * `.close(` IS DELIBERATELY NOT IN THE SET, and the reason is not that closes are
 * safe. Every close in this package already routes through `closeQuietly`, which
 * bounds it and never rejects — and the same token names the HTTP listener's shutdown
 * in src/server.js, which is not a page crossing at all. Including it would report a
 * false offender in a file that crosses nothing, and a check that cries wolf is a
 * check people widen until it says nothing.
 *
 * Held as a source string rather than as a `RegExp` so that each use compiles its own,
 * and no `lastIndex` can be carried from one scan into the next.
 */
const PAGE_BOUNDARY_CROSSING_SOURCE =
  '\\.(evaluate|evaluateHandle|goto|newPage|exposeBinding)\\s*\\(';

/**
 * The functions in the guarded wrapper file that are permitted to cross.
 *
 * Three, because there are three crossing primitives and each has exactly one owner:
 * `evaluateGuarded` returns `{value}|{harnessError}` and never rejects,
 * `acquireHarnessPage` returns `{page}|{harnessError}` and never rejects, and
 * `ensureDefineRecorder` resolves to `{attached}|{attachError}` and never rejects.
 *
 * SCOPE, STATED SO IT IS NOT MISTAKEN FOR AN OVERSIGHT: this scan covers
 * packages/conformance/src and not bin/. `bin/cli.js`'s preflight opens and navigates
 * a page of its own, unguarded — and that is correct there rather than a gap. The
 * preflight runs before any assertion has a verdict, so "every requirement not
 * evaluated" is the true answer to a fault at that point, and the top-level backstop
 * already writes exactly that results file. Inside the suite the same fault is a lie,
 * because verdicts exist that the fault has nothing to do with.
 */
const GUARDED_CROSSING_SITES = Object.freeze([
  'export async function evaluateGuarded',
  'async function acquireHarnessPage',
  'export function ensureDefineRecorder',
  // THE HOST TIER'S TWO, ADDED IN PHASE 05.5. They cross for a different subject — a page
  // served by a HOST UNDER TEST rather than by this package's own listener — and they hold
  // the same contract: exactly one of a value and a `harnessError`, and never a rejection.
  // Two rather than one because the failures are unrelated and the caller says different
  // things about them: a page that never opened is a host that is not serving, and a page
  // that opened while its probe never finished is a host that did not mount the probe.
  // Collapsing them would give a host implementer one message for two different mistakes.
  'export async function acquireHostPage',
  'export async function readProbeRecord',
]);

/**
 * Every `.js` file under a directory, sorted, so a scan of "the sources" is a scan of
 * all of them rather than of a list somebody maintains by hand. Maintaining the list
 * by hand is the defect the structural tests below exist to stop repeating.
 *
 * @param {string} root
 * @returns {string[]}
 */
function sourceFilesUnder(root) {
  const found = [];
  for (const entry of readdirSync(root, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : 1,
  )) {
    const full = join(root, entry.name);
    if (entry.isDirectory()) found.push(...sourceFilesUnder(full));
    else if (entry.name.endsWith('.js')) found.push(full);
  }
  return found;
}

/**
 * What this file means by a whole-line comment.
 *
 * A LITERAL MOVED TO A NAME, WITH NO CHANGE OF BEHAVIOUR. It was inlined in
 * `stripCommentLines` and is now shared with the exit-delivery scan at the end of this
 * file, which cannot use `stripCommentLines` itself because that function joins and
 * renumbers. Two scanners asking "is this line a comment" must not be able to drift to
 * two answers; the existing structural tests passing unchanged is what proves the
 * extraction preserved the one answer.
 *
 * No `g` flag, so there is no `lastIndex` for a shared instance to carry between calls.
 */
const COMMENT_LINE = /^\s*(\/\/|\*|\/\*)/;

/**
 * Drop whole-line comments, so a call named in prose is not counted as a call.
 * Line-oriented on purpose: it matches the shell command an operator would reach for,
 * and a scanner nobody can reproduce by hand is a scanner nobody trusts.
 *
 * @param {string} source
 * @returns {string}
 */
function stripCommentLines(source) {
  return source
    .split('\n')
    .filter((line) => !COMMENT_LINE.test(line))
    .join('\n');
}

/**
 * The braced body that starts at or after `from`, matched by counting braces.
 *
 * BRACE COUNTING HAS NO AWARENESS OF STRING LITERALS, TEMPLATE LITERALS, OR REGULAR
 * EXPRESSIONS, AND THE TWO WAYS IT CAN BE WRONG ARE NOT EQUALLY SAFE. This docstring
 * used to claim the fragility was covered — "asserted implicitly by the tests that use
 * it, which would fail loudly rather than silently if that stopped being true" — and
 * that claim was half right, which is worse than wrong because it stops the next
 * reader adding the guard.
 *
 * A body that comes out TOO SHORT is loud: something the caller expects to find inside
 * it is missing, and every caller has an assertion that fires on that. A body that
 * comes out TOO LONG is silent. One unbalanced `{` inside a string literal runs the
 * span to the end of the file, and a caller asking "is this offset inside the span"
 * then answers yes for the whole rest of the source — the permitted region widens, the
 * "nothing outside" list comes back empty for the wrong reason, and the test reports
 * success while checking nothing.
 *
 * SO A CALLER THAT DERIVES A PERMISSION FROM A SPAN MUST CROSS-CHECK THE SPAN AGAINST
 * AN INDEPENDENT DERIVATION. `topLevelCloseAfter` is that derivation for the top-level
 * function bodies in this package, and the guarded-crossing test below requires the
 * two to agree. A caller that only asks what a body CONTAINS does not need it, because
 * containment questions fail in the loud direction.
 *
 * @param {string} source
 * @param {number} from
 * @returns {string|null}
 */
function braceBodyAfter(source, from) {
  const open = source.indexOf('{', from);
  if (open === -1) return null;
  let depth = 0;
  for (let index = open; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    else if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(open, index + 1);
    }
  }
  return null;
}

/**
 * The end of a top-level declaration that starts at or after `from`, derived by
 * indentation rather than by counting braces.
 *
 * DELIBERATELY A DIFFERENT METHOD FROM `braceBodyAfter`, AND THE DIFFERENCE IS THE
 * ENTIRE VALUE. Every source file in this package is Prettier-formatted, so a
 * top-level function's closing brace is the only `}` sitting in column 0 between its
 * declaration and the next one. That fact is independent of string literals, template
 * literals, and regular expressions — which are exactly what brace counting cannot
 * see. Two derivations that agree are evidence; one derivation is an assumption.
 *
 * It is not offered as a replacement. It has its own blind spot, symmetrically: a
 * template literal holding a line that begins with `}` in column 0 would end the span
 * early. Neither method is trusted alone, and a disagreement is reported as "this span
 * is no longer trustworthy" rather than as "brace counting is wrong", because which of
 * the two was fooled is not knowable from the disagreement.
 *
 * @param {string} source
 * @param {number} from
 * @returns {number|null} The offset just past the column-0 `}`, matching the
 *   convention of `open + body.length`, or `null` when there is none.
 */
function topLevelCloseAfter(source, from) {
  const at = source.indexOf('\n}', from);
  return at === -1 ? null : at + 2;
}

/** The two pinned builds of the trivial fixture, and their registration sidecars. */
const BUILD_A = '/fixtures/trivial-widget/1.0.0/index.js';
const BUILD_B = '/fixtures/trivial-widget/1.1.0/index.js';
const SIDECAR_A = '/fixtures/trivial-widget/1.0.0/register.js';
const SUGGESTED_TAG_NAME = 'webnubs-trivial';

/**
 * The negative control for the focus contract: conformant everywhere except that
 * its `focus()` throws. Before the page-side guard existed, pointing an assertion
 * at this URL did not produce a wrong verdict — it produced no verdict, because
 * the throw crossed `page.evaluate` and ended the process.
 */
const THROWING_FOCUS = '/fixtures/throwing-focus-widget/index.js';
// MODULE-030's negative control: finds itself through `document`, so it renders nothing
// inside a shadow root it does not own.
const DOCUMENT_BOUND = '/fixtures/document-bound-widget/index.js';
// The same defect in a widget that always renders a shell, as a Lit widget does.
const SHELL_BOUND = '/fixtures/shell-bound-widget/index.js';

/**
 * The negative control for harness resilience: conformant everywhere except that
 * its module body nulls the global the harness hangs its registry recorder off. It
 * registers nothing, so MODULE-010 is not violated — it is made unobservable, which
 * is the harder case and the one the phase-01 verification of 2026-08-13 reproduced
 * as a process-killing `page.evaluate` rejection.
 */
const HARNESS_CLOBBERING = '/fixtures/harness-clobbering-widget/index.js';

/**
 * The negative control for reporter integrity: conformant everywhere except that
 * its `focus()` moves focus into its own shadow root and then returns `false`.
 * Connected it breaks FOCUS-001's biconditional; disconnected it satisfies
 * FOCUS-002's enumerated decline. One widget, two results, two requirements —
 * which is what made the phase-01 verification of 2026-08-13 reproduce the earlier finding
 * end to end: both assertions keyed their result to `FOCUS-002`, the later
 * `pass` overwrote the earlier `fail` in the merge, and the run exited 0.
 */
const LYING_FOCUS = '/fixtures/lying-focus-widget/index.js';

/**
 * The negative control for FOCUS-005's containment read: conformant everywhere
 * except that its `focus()` moves focus to a node outside itself and returns
 * `true`, and its class declares `contains()` returning `true` for anything.
 *
 * The second half is what makes it a control rather than a duplicate of the
 * lying-focus fixture. Until the verification of 2026-08-14 the
 * containment question was asked by calling a method looked up on the element
 * under test, so the override answered it and FOCUS-005's only branch could
 * never fire — the fixture earned `FOCUS-001: pass` with `focusInsideWidget:
 * true` in the detail. Declaring `contains()` violates nothing, which is the
 * point: the suite cannot forbid the name, only stop deriving a verdict through
 * it.
 */
const FALSE_CONTAINMENT = '/fixtures/false-containment-widget/index.js';

/**
 * The negative control for FOCUS-002's precondition: conformant against every
 * requirement the suite can name, deviating only in that its class declares
 * `remove(id)` for its own list items.
 *
 * That collision with `ChildNode.remove` is the whole fixture. The decline probe
 * induces FOCUS-002's disconnected case by calling `element.remove()`, which
 * resolved through this widget's prototype chain and removed nothing; nothing
 * then checked, so FOCUS-002 was graded against a connected element and reported
 * `pass` with a detail claiming the disconnected case had been exercised. Tier 2 under §7.1, not tier 3: it targets nothing and detects nothing.
 */
const SHADOWING_REMOVE = '/fixtures/shadowing-remove-widget/index.js';

/**
 * The negative control for attribution: conformant everywhere except that it
 * attaches a closed shadow root and then hides that from the outside behind a
 * `shadowRoot` getter of its own that throws. The closed root violates MODULE-020;
 * the getter is a bid to make that violation unobservable, because the earlier
 * catch-all classified every non-mount, non-`focus()` page-side throw as a harness
 * fault and every harness fault reports `cantTell`. `cantTell` does not fail a run,
 * so the phase-01 verification of 2026-08-13 watched this shape exit 0 — review
 * an earlier review finding. It differs from the throwing-focus control in exactly the way that
 * matters: that one throws from a method the contract is about, this one from an
 * accessor the contract is measured through.
 */
const CLOSED_SHADOW_ROOT = '/fixtures/closed-shadow-root-widget/index.js';

/**
 * A TIER-3 BOUNDARY VECTOR under CONFORM-009, not an ordinary negative control.
 *
 * It registers its element during its own module evaluation — a genuine MODULE-010
 * violation, recorded by the harness at the moment it happens — and then empties the
 * array the harness exposes, so a later readback of that array reports nothing. The
 * phase-01 verification of 2026-08-13 watched the real `bin/cli.js` report
 * `MODULE-010: pass` and exit 0 against it.
 *
 * IT IS CAUGHT HERE AS A SIDE EFFECT OF TIER-2 WORK RATHER THAN AS A CLAIM ABOUT
 * THE CLASS. Streaming each registration to the Node process at call time makes the
 * page-side array a cross-check rather than the record, so erasing it after the fact
 * erases nothing. CONFORM-009 continues to exclude deliberate targeted evasion
 * normatively; these controls assert where the boundary was drawn so that the
 * acceptance stays visible rather than decaying into an assumption.
 */
const FORGED_RECORDER = '/fixtures/forged-recorder-widget/index.js';

/**
 * The other TIER-3 BOUNDARY VECTOR under CONFORM-009, and the returning half of the
 * evasion whose throwing half is `CLOSED_SHADOW_ROOT` above.
 *
 * It attaches a closed root — a MODULE-020 violation — and shadows the platform
 * accessor with a getter that quietly returns a plain object. No throw occurs
 * anywhere, so none of the attribution guards are reached: the phase-01
 * verification of 2026-08-13 watched the real `bin/cli.js` report `MODULE-020: pass`
 * and exit 0 against it, for a widget axe-core cannot
 * traverse at all, on the one tier this project names a procurement gate.
 *
 * IT IS CAUGHT HERE AS A SIDE EFFECT OF TYPE-CHECKING A VERDICT'S INPUTS RATHER
 * THAN AS A CLAIM ABOUT THE CLASS. A value is a shadow root when it is an instance
 * of the constructor the harness captured before any widget code ran, its host is
 * the element under test, and its mode is open. CONFORM-009 continues to exclude
 * deliberate targeted evasion normatively.
 */
const DECOY_SHADOW_ROOT = '/fixtures/decoy-shadow-root-widget/index.js';

/**
 * A TIER-2 CONTROL under CONFORM-009, and the mirror image of `FORGED_RECORDER`.
 *
 * Its main module is conformant in every respect. Its sidecar registers the element
 * under the suggested tag name — correctly, exactly once — and then empties the array
 * the harness's registry recorder exposes as its page-side cross-check. The
 * registration is genuine and the record of it left the page as it happened; what the
 * sidecar destroys afterwards is the harness's ability to say the observation was
 * undisturbed.
 *
 * The forged-recorder vector erases the evidence of a VIOLATION, and CONFORM-008
 * obliges `fail` there. This one erases the evidence of a COMPLIANCE, and CONFORM-007
 * forbids `pass` here. Reasoning from the first case alone gets the second one wrong,
 * which is exactly what the unmodified `assertSidecarRegisters` did: it consulted the
 * disturbance fields only on its empty-stream path and fell through to an
 * unconditional `pass` when the stream carried the expected name.
 */
const DISTURBING_SIDECAR_MAIN = '/fixtures/disturbing-sidecar-widget/index.js';
const DISTURBING_SIDECAR = '/fixtures/disturbing-sidecar-widget/register.js';

/**
 * A TIER-2 CONTROL under §7.1, and the mirror image of `FORGED_RECORDER` from the
 * other direction.
 *
 * It registers its element during its own module evaluation — a genuine MODULE-010
 * violation, streamed to the Node process at the moment of the call — and then
 * schedules `location.reload()` on a zero-delay timer, so the page's execution
 * context is destroyed between the import's reply and the harness's next crossing.
 *
 * IT IS TIER 2 AND NOT TIER 3, WHICH IS WHY THE VERDICT IS OWED RATHER THAN
 * EXCLUDED. It targets nothing, detects nothing, and reads no property of the
 * harness; a reload is what a widget does when it thinks it is being reset. §7.1's
 * tier-2 row guarantees such an artefact a verdict, and CONFORM-008's second half
 * says which one: a violation that WAS observed is a `fail` no matter what happened
 * afterwards.
 *
 * The forged-recorder vector destroys the page-side CROSS-CHECK and is caught
 * because the record had already left the page. This one destroys the PAGE, which
 * reaches the harness as a fault rather than as a rewrite — and the unmodified
 * `readRegisteredNames` answered a harness fault by discarding the record it was
 * already holding in Node. The phase-01 gap closure of 2026-08-14 watched the
 * MODULE-010 case below report `cantTell` ten times out of ten against it, and
 * `cantTell` does not fail a run.
 */
const RELOADING = '/fixtures/reloading-widget/index.js';

/**
 * The matched reference pair, and the whole reason the channel assertions
 * are worth having.
 *
 * ONE OF THESE IS BUILT ON THE SUBSTRATE AND THE OTHER IMPORTS NOTHING FROM THIS
 * REPOSITORY AT ALL, and the suite grades both on every run with their verdicts required
 * to be identical. That requirement is a test in this file rather than a paragraph
 * somewhere, because the failure it guards against is silent: if the substrate ever
 * becomes necessary to satisfy a requirement, every test in this package stays green and
 * the project's central claim quietly stops being true.
 */
const REFERENCE_LIT = '/fixtures/reference-lit-widget/2.0.0/index.js';
const REFERENCE_LIT_SIDECAR = '/fixtures/reference-lit-widget/2.0.0/register.js';
const REFERENCE_LIT_TAG = 'webnubs-reference-lit';
const REFERENCE_VANILLA = '/fixtures/reference-vanilla-widget/1.0.0/index.js';
const REFERENCE_VANILLA_SIDECAR = '/fixtures/reference-vanilla-widget/1.0.0/register.js';
const REFERENCE_VANILLA_TAG = 'webnubs-reference-vanilla';

/**
 * The negative control for CHANNEL-009: a widget that calls a service its `capabilities`
 * export does not declare, and is otherwise conformant.
 *
 * The deviation is ordinary rather than adversarial — a feature added and a manifest
 * not — which is why it is graded at all. See the fixture's own header.
 */
const UNDECLARED_CALL = '/fixtures/channel-controls/undeclared-call/index.js';

/**
 * The telemetry tier's four-arm experiment.
 *
 * ONE POSITIVE ARM AND THREE DEVIANT ONES, AND THE VERDICT VECTORS THEY PRODUCE ARE WHAT
 * MAKE `assertUnscoredResult` EVIDENCE RATHER THAN A FUNCTION THAT RETURNS PASS. Each
 * fixture is conformant everywhere except in one respect, and the three deviations were
 * chosen so that no two produce the same triple:
 *
 *   unscored-result       036 pass  037 pass  038 pass
 *   unscored-payload      036 fail  037 pass  038 pass
 *   both-results          036 pass  037 fail  038 fail
 *   scored-after-unscored 036 pass  037 fail  038 pass
 *
 * The last row is the one that costs a fixture and earns it back: it is the only input in
 * this package on which TELEMETRY-037 and TELEMETRY-038 disagree, and without it the two
 * identifiers would be one requirement graded twice under two names.
 */
const UNSCORED_RESULT = '/fixtures/telemetry-controls/unscored-result/index.js';
/** A module that throws at module scope. Its `mountError` path is a shape control here. */
const UNLOADABLE_MODULE = '/fixtures/unloadable-widget/index.js';
const UNSCORED_PAYLOAD = '/fixtures/telemetry-controls/unscored-payload/index.js';
const BOTH_RESULTS = '/fixtures/telemetry-controls/both-results/index.js';
const SCORED_AFTER_UNSCORED = '/fixtures/telemetry-controls/scored-after-unscored/index.js';
/** The fifth arm: conformant, connected, and silent about the attempt. Not a deviant. */
const NO_RESULT = '/fixtures/telemetry-controls/no-result/index.js';
/**
 * A leaf that renders a control only once it has a configuration (LIFECYCLE-010). Graded
 * `cantTell` without one and `pass` with one: the configuration is the only variable.
 */
const CONFIGURED_ONLY = '/fixtures/telemetry-controls/configured-only/index.js';

/**
 * The negative control for CHANNEL-018: a widget that puts a DOM node in a telemetry
 * payload, and is otherwise conformant. It declares the one service it calls, so
 * CHANNEL-009 is not also violated and the two controls isolate each other.
 */
const UNCLONABLE_PAYLOAD = '/fixtures/channel-controls/unclonable-payload/index.js';

/**
 * The negative control for CHANNEL-006: a widget that re-attempts discovery on every
 * connection. Its FIRST dispatch is conformant, which is what makes it a control for
 * CHANNEL-006 rather than a second control for CHANNEL-001.
 */
const REDISCOVERING = '/fixtures/channel-controls/rediscovering/index.js';

/**
 * The nine container controls, and the property bag that makes any of them render.
 *
 * ONE EXPERIMENT WITH NINE ARMS. The conformant arm is what stops the eight deviant verdicts
 * being satisfied by an assertion that fails everything it is pointed at; the eight deviant
 * arms are what stop the conformant one being satisfied by an assertion that returns `pass`.
 * Every case below reads the SAME eight results from the SAME assertion, and what varies is
 * only the container.
 *
 * THE BAG IS READ FROM THE FIXTURE'S OWN FILE RATHER THAN WRITTEN HERE. `bin/cli.js` reads
 * that same document when `WEBNUBS_CONFORMANCE_CONTAINER` names it, so the arrangement these
 * cases grade and the arrangement a third party's command line produces are one document
 * rather than two that have to be kept in agreement. Its `//` comment key is dropped exactly
 * as the command line drops it — the suite applies what it is handed verbatim, so a comment
 * that survived would be set on a graded container as a property.
 */
const CONTAINER_CONTROL = (name) => `/fixtures/container-controls/${name}/index.js`;
const CONTAINER_PROPERTIES = Object.fromEntries(
  Object.entries(
    JSON.parse(readFileSync(join(PACKAGE_ROOT, 'fixtures/container-controls/slots.json'), 'utf8')),
  ).filter(([key]) => !key.startsWith('//')),
);

/**
 * Assert a result is the three-field shape with an outcome from the closed set,
 * then assert the outcome. Applied to every result in this file, so a change to the
 * shape fails everywhere rather than in one forgotten place.
 *
 * @param {object} actual
 * @param {'pass'|'fail'|'cantTell'} expected
 */
function expectOutcome(actual, expected) {
  expect(Object.keys(actual).sort()).toEqual(['detail', 'outcome', 'requirementId']);
  expect(OUTCOMES).toContain(actual.outcome);
  expect(typeof actual.requirementId).toBe('string');
  // The identifier is the join key to the specification, so it has to look like one.
  expect(actual.requirementId).toMatch(/^[A-Z][A-Z0-9]*-\d{3}$/);
  expect(actual.outcome, `${actual.requirementId}: ${JSON.stringify(actual.detail)}`).toBe(
    expected,
  );
}

test.describe('module topology — the three clauses that cannot be revised at a minor', () => {
  test('MODULE-010 — importing a widget module registers nothing', async ({ context }) => {
    for (const url of [BUILD_A, BUILD_B]) {
      expectOutcome(await assertNoSelfRegistration(context, url), 'pass');
    }
  });

  test('MODULE-010 — negative control: the assertion fails against a module that registers', async ({
    context,
  }) => {
    // The sidecar is the one file in this repository that registers an element, so
    // it is the violating input this assertion must be able to see. Without this
    // control, `assertNoSelfRegistration` returning `pass` proves only that it ran.
    const violating = await assertNoSelfRegistration(context, SIDECAR_A);
    expectOutcome(violating, 'fail');
    expect(violating.requirementId).toBe('MODULE-010');
    // The detail must name the element. "A registration was recorded" sends a
    // developer looking; the name sends them to the line.
    expect(String(violating.detail)).toContain(SUGGESTED_TAG_NAME);
  });

  test('MODULE-006 and MODULE-028 — one copy of each host-provided runtime module with both builds instantiated', async ({
    context,
  }) => {
    // THE PAIR IS UNPACKED BY POSITION AND ITS LENGTH IS ASSERTED FIRST. This is the
    // only assertion in the suite that returns more than one result, so a change that
    // dropped one of the two would otherwise be read here as `undefined` and reported
    // by `expectOutcome` as a key mismatch rather than as the missing verdict it is.
    const pair = await assertSingleSubstrateCopy(context, [BUILD_A, BUILD_B]);
    expect(
      pair.length,
      'the copy count returns MODULE-006 and MODULE-028 from one page observation; one of ' +
        'them is missing',
    ).toBe(2);
    const [substrate, general] = pair;

    expect(substrate.requirementId).toBe('MODULE-006');
    expectOutcome(substrate, 'pass');
    expect(general.requirementId).toBe('MODULE-028');
    expectOutcome(general, 'pass');

    // THE GENERALISATION, CHECKED RATHER THAN DESCRIBED. MODULE-006 counts the
    // substrate's three registries and MODULE-028 counts every host-provided runtime
    // module's — so the general set must strictly contain the substrate's, and it must
    // contain the Markdown parser's registry by the name MODULE-027 gives it. Neither
    // fixture imports the parser, so its count is zero: the legitimate zero MODULE-027
    // names, present in the general set and absent from the substrate's.
    expect(Object.keys(substrate.detail).sort()).toEqual([
      'litElementVersions',
      'litHtmlVersions',
      'reactiveElementVersions',
    ]);
    // Sorted, so `groutMarkdownVersions` leads: it sorted last under its previous name
    // and sorts first under this one. The order here is the sort's output, not a
    // reading order — do not regroup it to put the substrate's three together.
    expect(Object.keys(general.detail).sort()).toEqual([
      'groutMarkdownVersions',
      'litElementVersions',
      'litHtmlVersions',
      'reactiveElementVersions',
    ]);
    expect(general.detail.groutMarkdownVersions).toBe(0);
  });

  // A SUBSTRATE THE COUNT CANNOT SEE IS NOT A PASS. Solid publishes no version registry in
  // production, so the registries alone grade a Lit widget beside a Solid one as Lit alone. The
  // verdict has to be `cantTell`, naming the substrate, on every page that loaded it; and a
  // page that loaded none keeps the `pass` the control above asserts.
  const SOLID_MARKDOWN = '/fixtures/solid-markdown-widget/index.js';

  test('MODULE-006 and MODULE-028 — a Lit widget beside a Solid widget is cantTell, never pass', async ({
    context,
  }) => {
    const [substrate, general] = await assertSingleSubstrateCopy(context, [
      BUILD_A,
      SOLID_MARKDOWN,
    ]);
    expect(substrate.requirementId).toBe('MODULE-006');
    expectOutcome(substrate, 'cantTell');
    expect(String(substrate.detail)).toContain('solid-js');
    expect(general.requirementId).toBe('MODULE-028');
    expectOutcome(general, 'cantTell');
    expect(String(general.detail)).toContain('solid-js');
  });

  test('MODULE-006 and MODULE-028 — a Solid widget that also imports the parser is cantTell for both', async ({
    context,
  }) => {
    // The case a count over registries alone passes for MODULE-028: the parser's registry reads
    // one copy, and the Solid copies are not counted at all.
    const [substrate, general] = await assertSingleSubstrateCopy(context, [SOLID_MARKDOWN]);
    expectOutcome(substrate, 'cantTell');
    // The zero-total wording says the widgets use no substrate, which is false of this page.
    expect(String(substrate.detail)).toContain('solid-js');
    expect(String(substrate.detail)).not.toContain('vacuously');
    expectOutcome(general, 'cantTell');
    expect(String(general.detail)).toContain('solid-js');
  });

  test('MODULE-006 — a duplicated Lit registry beside a Solid widget is still a fail', async ({
    browser,
    baseURL,
  }) => {
    // The uncounted substrate withholds a pass, never a finding: what could be counted and was
    // found duplicated is reported as the failure it is.
    const seeded = await browser.newContext({ baseURL });
    try {
      await seeded.addInitScript(() => {
        (globalThis.litHtmlVersions ??= []).push('3.3.3', '3.3.3');
      });
      const [substrate] = await assertSingleSubstrateCopy(seeded, [BUILD_A, SOLID_MARKDOWN]);
      expectOutcome(substrate, 'fail');
      expect(String(substrate.detail)).toContain('litHtmlVersions');
    } finally {
      await seeded.close();
    }
  });

  test('MODULE-028 — a second copy of a member is counted as two, not as one', async ({
    browser,
    baseURL,
  }) => {
    // THE ADJACENCY CONTROL FOR THE COUNT ITSELF. Every other case here observes a page
    // with one copy, and an assertion that reported `pass` unconditionally would satisfy
    // all of them. This one seeds a second entry into a registry before the assertion
    // reads it, and requires the verdict to move.
    //
    // AN `addInitScript` RATHER THAN A FIXTURE THAT IMPORTS THE PARSER TWICE, AND THE
    // REASON IS WHAT IS UNDER TEST. The subject is the COUNT — that two entries in a
    // registry are reported as two — not the module resolution that would produce them.
    // A duplicate-import fixture would additionally depend on the harness's import map
    // failing to deduplicate, which is a property of the server and is graded elsewhere;
    // this seeds the observable state the requirement is written against and nothing
    // more. It runs in a throwaway context so no other assertion can see it.
    const seeded = await browser.newContext({ baseURL });
    try {
      await seeded.addInitScript(() => {
        (globalThis.groutMarkdownVersions ??= []).push('1.0.0', '1.0.0');
      });
      const [substrate, general] = await assertSingleSubstrateCopy(seeded, [BUILD_A, BUILD_B]);

      // MODULE-006 IS UNMOVED, AND THAT IS HALF THE POINT. The seeded registry is not
      // the substrate's, so the substrate's verdict must not notice it at all.
      expectOutcome(substrate, 'pass');

      expectOutcome(general, 'fail');
      expect(general.detail).toContain('groutMarkdownVersions×2');
    } finally {
      await seeded.close();
    }
  });

  test('MODULE-017 — two pinned builds coexist under distinct names and render differently', async ({
    context,
  }) => {
    const coexist = await assertTwoPinnedVersionsCoexist(context, BUILD_A, BUILD_B);
    expectOutcome(coexist, 'pass');
    // The point of the assertion, restated as a test: distinct tag names AND
    // distinguishable rendered content. Either alone passes on one element twice.
    expect(coexist.detail.first.tagName).not.toBe(coexist.detail.second.tagName);
    expect(coexist.detail.first.text).not.toBe(coexist.detail.second.text);
    expect(coexist.detail.first.text).toContain('1.0.0');
    expect(coexist.detail.second.text).toContain('1.1.0');
  });

  test('MODULE-017 — negative control: one build rendered twice is not coexistence', async ({
    context,
  }) => {
    // Handing the same pinned URL twice is what "one element rendered twice" looks
    // like from the assertion's side. It must refuse to call that a pass.
    const same = await assertTwoPinnedVersionsCoexist(context, BUILD_A, BUILD_A);
    expectOutcome(same, 'cantTell');
  });

  test('MODULE-011 — the export pair', async ({ context }) => {
    expectOutcome(await assertExportShape(context, BUILD_A), 'pass');
  });

  test('MODULE-013 — negative control: the reserved prefix is reported for a third party', async ({
    context,
  }) => {
    // The fixture legitimately uses `webnubs-`; a third party may not. Running the
    // same assertion in third-party mode is what proves the reservation is checked
    // rather than described.
    const reserved = await assertExportShape(context, BUILD_A, { thirdParty: true });
    expectOutcome(reserved, 'fail');
    expect(reserved.requirementId).toBe('MODULE-013');
  });
});

test.describe('a recorder that never attached is a harness fault, not a MODULE-017 violation', () => {
  // WHAT THIS EXERCISES, AND WHY IT IS THE CHEAP VERSION RATHER THAN THE CONTRIVED
  // ONE. `ensureDefineRecorder`'s own documentation names this fault: a third party
  // embedding `runProtocolSuite` may already have claimed the binding name, and
  // Playwright rejects a second binding under one name. Claiming the name first is
  // therefore a reproduction of a documented, non-adversarial collision rather than
  // an invented one, and it costs one browser context rather than a suite run.
  //
  // A FRESH CONTEXT IS REQUIRED AND NOT A PRECAUTION. The attachment is memoised per
  // context in a `WeakMap`, so a context that has already attached successfully — the
  // shared `context` fixture every other test in this file uses — cannot reproduce
  // the fault at all. Taking `browser` and `baseURL` instead is what makes the
  // control possible.
  //
  // WHY THE ASSERTION STILL RUNS TO COMPLETION UNDER THE FAULT. The page-side wrapper
  // around the registry looks the binding up by name and calls it inside a try, and
  // ignores the result — fire-and-forget, because a suite that broke the thing it
  // measures would be measuring itself. So registration still works, both builds
  // still mount, and the render loop still produces its findings. The only thing that
  // never happens is the record reaching the Node process, which is exactly the
  // condition under which "zero registrations" and "nothing was observed" become
  // indistinguishable unless the readback is consulted.

  test('MODULE-017 — a recorder that could not be attached reports cantTell, not fail', async ({
    browser,
    baseURL,
  }) => {
    const isolated = await browser.newContext({ baseURL });
    try {
      // Claimed BEFORE the assertion runs, with a function that does nothing. This is
      // the collision, and it is the whole setup.
      await isolated.exposeBinding(DEFINE_BINDING_NAME, () => {});

      const graded = await assertTwoPinnedVersionsCoexist(isolated, BUILD_A, BUILD_B);

      // Asserted as two facts rather than one, because they are two different
      // failures and a future reader is entitled to be told which occurred. `fail` is
      // the CONFORM-008 violation this control exists for: a widget accused of
      // violating MODULE-017 because the harness failed to instrument the browser.
      expect(
        graded.outcome,
        `MODULE-017 was failed for a harness fault: ${JSON.stringify(graded.detail)}`,
      ).not.toBe('fail');
      expectOutcome(graded, 'cantTell');
      expect(graded.requirementId).toBe('MODULE-017');

      // Whose fault it was has to be in the sentence. A developer who reads this
      // detail and concludes their widget is broken has been told something false.
      expect(String(graded.detail)).toContain('harness');
      expect(String(graded.detail)).toContain('recorder');
    } finally {
      await isolated.close();
    }
  });
});

test.describe('a page that will not open denies a verdict to one assertion, not to the run', () => {
  // AN EARLIER REVIEW FINDING, PINNED AT THE LEVEL IT LIVES. `withHarnessPage` guarded
  // page-side evaluation and left page creation and navigation unguarded, so a
  // rejection from either escaped the assertion, escaped `runProtocolSuite`, escaped
  // `runEngine` and landed in the top-level backstop.
  //
  // THE NUMBER THE 2026-08-14 REPRODUCTION PRODUCED IS WORSE THAN THE ONE THE REVIEW
  // PREDICTED, AND THE DIFFERENCE IS INSTRUCTIVE. The review said eight requirements
  // would be denied a verdict by one navigation failure at the third assertion. The
  // real figure on this tree is FOURTEEN — every emittable identifier — because
  // `runProtocolSuite` collects its nine results into a single array literal: a
  // rejection from the third element discards the two that had already returned, and
  // `runState.runs` in bin/cli.js never receives the engine at all. Two of the three
  // engines then never launched. Exit code 4, and a results file in which nothing
  // about a conformant widget had been determined.
  //
  // THE LEVER IS THE CONTEXT'S OWN `newPage`, REPLACED ON THE INSTANCE. A `Proxy`
  // around the context was tried first and is wrong here: `readRegisteredNames` reaches
  // the context back through `page.context()`, which returns the real object, so the
  // recorder's per-context memo would be keyed twice and the second attachment would
  // collide with the first. That contaminates every verdict in the slice with an
  // unrelated harness fault — it would go green for the wrong reason. Shadowing one
  // method on the real instance changes exactly the one thing under test.

  test('MODULE-020 — an assertion whose page cannot be opened reports cantTell, and its neighbours still report', async ({
    browser,
    baseURL,
  }) => {
    const isolated = await browser.newContext({ baseURL });
    try {
      const openPage = isolated.newPage.bind(isolated);
      let opened = 0;
      isolated.newPage = async (...args) => {
        opened += 1;
        // The second acquisition only. The first and third must succeed, because the
        // property under test is that the fault is confined to its own assertion — a
        // lever that broke every acquisition could not tell confinement from collapse.
        if (opened === 2) {
          throw new Error('injected: the browser could not open a new page');
        }
        return openPage(...args);
      };

      const before = await assertNoSelfRegistration(isolated, BUILD_A);
      const faulted = await assertOpenShadowRoot(isolated, BUILD_A);
      const after = await assertFocusContract(isolated, BUILD_A);

      // ANTI-VACUITY FIRST: the lever has to have fired. Without this the whole case
      // passes on a context whose `newPage` was never replaced.
      expect(
        opened,
        'the harness opened fewer pages than the three assertions require, so the injected ' +
          'failure was never reached and this control exercised nothing',
      ).toBe(3);

      // 1. THE FAULT IS A VERDICT, NOT A REJECTION. Reaching this line at all is half
      //    the finding: before the fix the `await` above rejected and the run ended.
      expectOutcome(faulted, 'cantTell');
      expect(faulted.requirementId).toBe('MODULE-020');
      expect(
        faulted.outcome,
        `MODULE-020 was failed for a harness fault: ${JSON.stringify(faulted.detail)}`,
      ).not.toBe('fail');

      // Whose fault it was has to be in the sentence, in the register every other
      // harness-fault detail in this package already uses. A developer who reads it and
      // concludes their widget is broken has been told something false.
      expect(String(faulted.detail)).toContain('harness');
      expect(String(faulted.detail)).toContain('open the page');
      // The exact phrase the three existing `harnessError` mappings in support.js use.
      // Asserted verbatim so that a fault path which invented a second vocabulary for
      // the same condition fails here rather than being noticed by a reader of a
      // results file two rounds later.
      expect(String(faulted.detail)).toContain('rather than a widget fault');

      // 2. AND IT IS CONFINED. The assertion before it and the assertion after it both
      //    report their own verdicts on the same conformant fixture. Asserted as the
      //    COUNT of requirements denied a verdict rather than only as the outcome of
      //    one, because the exit code was already 4 before the fix and the pre-fix
      //    state — every requirement unevaluated — differs from the post-fix state only
      //    in that count.
      const denied = [before, faulted, after].filter((entry) => entry.outcome === 'cantTell');
      expect(
        denied.map((entry) => entry.requirementId),
        'a page-acquisition fault in one assertion denied a verdict to another assertion, ' +
          'which is the whole of the earlier finding. Exactly one of the three requirements in this slice ' +
          'is unobservable, and it is the one whose page could not be opened.',
      ).toEqual(['MODULE-020']);

      expectOutcome(before, 'pass');
      expect(before.requirementId).toBe('MODULE-010');
      expectOutcome(after, 'pass');
      expect(after.requirementId).toBe('FOCUS-001');
    } finally {
      await isolated.close();
    }
  });
});

// ── F-99: A WEDGED BROWSER IS BOUNDED, MARKED, AND FAILED FAST ──
//
// Measured on 2026-10-02 (the thread's F-99): in a full run a WebKit navigation sometimes
// never starts, and every later navigation in that BROWSER hangs too — a new page, a fresh
// context. Only a new browser recovers. These cases hold the harness's half of the answer:
// the wait is bounded by the evaluation deadline, the browser is remembered as wedged, and
// a wedged browser is not waited on again.
//
// EVERY CASE THAT TRIPS THE DEADLINE LAUNCHES ITS OWN BROWSER. The wedged set is keyed by
// browser, so wedging the worker's `browser` fixture would fail every later test on the
// worker fast, for a reason that has nothing to do with them.
test.describe('a browser that stops loading pages costs one deadline, not the test timeout', () => {
  const SHORT_DEADLINE_MS = 1_000;

  /** Make every page this context opens hang on navigation, and count the opens. */
  const hangNavigation = (context) => {
    const openPage = context.newPage.bind(context);
    const lever = { opened: 0 };
    context.newPage = async (...args) => {
      lever.opened += 1;
      const page = await openPage(...args);
      page.goto = () => new Promise(() => {});
      return page;
    };
    return lever;
  };

  const body = async () => 'the body ran';

  let previousDeadline;
  test.beforeEach(() => {
    previousDeadline = evaluationTimeoutMs();
    setEvaluationTimeout(SHORT_DEADLINE_MS);
  });
  test.afterEach(() => setEvaluationTimeout(previousDeadline));

  test('a navigation that never starts is a marked cantTell within the deadline', async ({
    browser,
    baseURL,
  }) => {
    const own = await browser.browserType().launch();
    try {
      const context = await own.newContext({ baseURL });
      const lever = hangNavigation(context);
      const started = Date.now();
      const graded = await withHarnessPage(context, 'MODULE-020', body);
      const elapsed = Date.now() - started;

      expect(lever.opened, 'the lever never fired, so this case exercised nothing').toBe(1);
      expectOutcome(graded, 'cantTell');
      expect(String(graded.detail)).toContain(ACQUISITION_DEADLINE_MARKER);
      expect(String(graded.detail)).toContain('harness');
      // The deadline, plus the close of the hung page (bounded at 5 s by `closeQuietly`),
      // plus a second for the recorder and the rest.
      expect(elapsed).toBeLessThan(SHORT_DEADLINE_MS + 5_000 + 1_000);
    } finally {
      await own.close();
    }
  });

  test('after one wedge, a second context of the same browser is failed fast', async ({
    browser,
    baseURL,
  }) => {
    const own = await browser.browserType().launch();
    try {
      const first = await own.newContext({ baseURL });
      hangNavigation(first);
      expect(isBrowserWedged(own), 'a browser was reported wedged before anything hung').toBe(
        false,
      );
      await withHarnessPage(first, 'MODULE-020', body);
      expect(isBrowserWedged(own)).toBe(true);

      const second = await own.newContext({ baseURL });
      const counted = hangNavigation(second);
      const graded = await withHarnessPage(second, 'MODULE-021', body);

      expectOutcome(graded, 'cantTell');
      expect(String(graded.detail)).toContain(ACQUISITION_DEADLINE_MARKER);
      expect(
        counted.opened,
        'a wedged browser was asked for another page; the fail-fast did not hold',
      ).toBe(0);
      // A deadline the operator set too short looks exactly like a wedged browser, so the
      // fail-fast text has to name the flag as well as the browser (final review, I1).
      expect(String(graded.detail)).toContain('--timeout');
      // After a wedge the rest of the run IS affected, so the detail must not say otherwise.
      expect(String(graded.detail)).not.toContain('the rest of the run is unaffected');
    } finally {
      await own.close();
    }
  });

  test('a thrown open is not a wedge: no marker, and the next acquisition succeeds', async ({
    browser,
    baseURL,
  }) => {
    // The normal deadline: the injected throw needs no short one, and the second acquisition
    // is a cold browser's first real page load, which must not race the short deadline.
    setEvaluationTimeout(previousDeadline);
    const own = await browser.browserType().launch();
    try {
      const context = await own.newContext({ baseURL });
      const openPage = context.newPage.bind(context);
      let opened = 0;
      context.newPage = async (...args) => {
        opened += 1;
        if (opened === 1) throw new Error('injected: the browser could not open a new page');
        return openPage(...args);
      };

      const faulted = await withHarnessPage(context, 'MODULE-020', body);
      expectOutcome(faulted, 'cantTell');
      expect(String(faulted.detail)).not.toContain(ACQUISITION_DEADLINE_MARKER);
      expect(String(faulted.detail)).toContain('open the page');
      // A thrown open is confined to its assertion, so that sentence is still true here.
      expect(String(faulted.detail)).toContain('the rest of the run is unaffected');

      expect(await withHarnessPage(context, 'MODULE-020', body)).toBe('the body ran');
      expect(opened).toBe(2);
    } finally {
      await own.close();
    }
  });

  test("Playwright's own navigation timeout counts as the deadline", async ({
    browser,
    baseURL,
  }) => {
    const own = await browser.browserType().launch();
    try {
      const context = await own.newContext({ baseURL });
      const openPage = context.newPage.bind(context);
      context.newPage = async (...args) => {
        const page = await openPage(...args);
        page.goto = async () => {
          const error = new Error('page.goto: Timeout 1000ms exceeded.');
          error.name = 'TimeoutError';
          throw error;
        };
        return page;
      };
      const graded = await withHarnessPage(context, 'MODULE-020', body);
      expect(String(graded.detail)).toContain(ACQUISITION_DEADLINE_MARKER);

      const second = await own.newContext({ baseURL });
      const counted = hangNavigation(second);
      await withHarnessPage(second, 'MODULE-020', body);
      expect(counted.opened, 'a TimeoutError did not mark the browser').toBe(0);
    } finally {
      await own.close();
    }
  });

  test('a page that arrives after the deadline is closed', async ({ browser, baseURL }) => {
    const own = await browser.browserType().launch();
    try {
      const context = await own.newContext({ baseURL });
      const openPage = context.newPage.bind(context);
      let late = null;
      context.newPage = async (...args) => {
        await new Promise((wake) => setTimeout(wake, SHORT_DEADLINE_MS + 500));
        late = await openPage(...args);
        return late;
      };
      const graded = await withHarnessPage(context, 'MODULE-020', body);
      expect(String(graded.detail)).toContain(ACQUISITION_DEADLINE_MARKER);

      await expect.poll(() => late !== null && late.isClosed(), { timeout: 10_000 }).toBe(true);
    } finally {
      await own.close();
    }
  });

  test('a host page that never answers is a marked harness error, and the browser stays usable', async ({
    browser,
    baseURL,
  }) => {
    // A listener that accepts the connection and never writes a byte: a host under test
    // that is up and wedged, which is the host tier's version of the same hang.
    const silent = createServer(() => {});
    await new Promise((ready) => silent.listen(0, '127.0.0.1', ready));
    const own = await browser.browserType().launch();
    try {
      const context = await own.newContext({ baseURL });
      const url = `http://127.0.0.1:${silent.address().port}/`;
      const opened = await acquireHostPage(context, url);
      // THE HOST IS BLAMED, NOT THE BROWSER, AND NOT A HARNESS PAGE (final review, M2): a
      // silent server says nothing about the browser, and the URL is the host's.
      expect(opened.harnessError).toContain('the host did not answer');
      expect(opened.harnessError).not.toContain('harness page');
      expect(opened.harnessError).not.toContain(ACQUISITION_DEADLINE_MARKER);

      // NOT MARKED: a silent host says nothing about the browser. The normal deadline is back
      // for this load, so it proves the browser unmarked rather than racing the short bound.
      setEvaluationTimeout(previousDeadline);
      const healthy = await withHarnessPage(context, 'MODULE-020', body);
      expect(healthy).toBe('the body ran');
    } finally {
      await own.close();
      silent.close();
    }
  });
});

// ── F-99: A WEDGED SUITE RUN IS REPEATED ONCE, IN A FRESH BROWSER ──
test.describe('a suite run in a wedged browser is repeated once in a fresh one', () => {
  const SHORT_DEADLINE_MS = 1_000;
  const SUITE = {
    widgetUrl: REFERENCE_LIT,
    sidecarUrl: REFERENCE_LIT_SIDECAR,
    suggestedTagName: REFERENCE_LIT_TAG,
    thirdParty: false,
    seed: '12345',
  };

  /** Every context this browser opens from now on hangs on navigation. */
  const wedge = (target) => {
    const newContext = target.newContext.bind(target);
    target.newContext = async (...args) => {
      const context = await newContext(...args);
      const newPage = context.newPage.bind(context);
      context.newPage = async (...pageArgs) => {
        const page = await newPage(...pageArgs);
        page.goto = () => new Promise(() => {});
        return page;
      };
      return context;
    };
  };

  /** Replace this browser's launcher, recording what it launches. */
  // RESTORES THE NORMAL DEADLINE AT RELAUNCH by default: the short one exists to make the
  // first browser's wedge cheap, and under it the fresh run's own evaluations could expire
  // and report harness faults of their own.
  const recordLaunches = (
    target,
    {
      wedgeLaunched = false,
      failLaunch = false,
      failContext = false,
      restoreDeadline = true,
      onLaunch = () => {},
    } = {},
  ) => {
    const realType = target.browserType();
    const launched = [];
    launched.args = [];
    target.browserType = () => ({
      launch: async (...args) => {
        launched.args.push(args);
        if (failLaunch) throw new Error('injected: the fresh browser could not launch');
        if (restoreDeadline) setEvaluationTimeout(previousDeadline);
        const fresh = await realType.launch(...args);
        if (wedgeLaunched) wedge(fresh);
        if (failContext) {
          fresh.newContext = async () => {
            throw new Error('injected: the fresh browser could not open a context');
          };
        }
        onLaunch(fresh);
        launched.push(fresh);
        return fresh;
      },
    });
    return launched;
  };

  const carriesMarker = (results) =>
    results.some((entry) =>
      JSON.stringify(entry.detail ?? '').includes(ACQUISITION_DEADLINE_MARKER),
    );

  let previousDeadline;
  test.beforeEach(() => {
    previousDeadline = evaluationTimeoutMs();
    setEvaluationTimeout(SHORT_DEADLINE_MS);
  });
  test.afterEach(() => setEvaluationTimeout(previousDeadline));

  test('a healthy browser runs once and is left as it was found', async ({
    browser,
    baseURL,
  }, testInfo) => {
    testInfo.setTimeout(120_000);
    setEvaluationTimeout(previousDeadline);
    const own = await browser.browserType().launch();
    try {
      const launched = recordLaunches(own);
      const before = own.contexts().length;
      const { results, rerun } = await runProtocolSuiteInBrowser(
        own,
        { baseURL },
        {
          ...SUITE,
          engine: testInfo.project.name,
        },
      );
      expect(rerun).toBe(false);
      expect(launched).toHaveLength(0);
      expect(carriesMarker(results)).toBe(false);
      expect(own.contexts()).toHaveLength(before);
    } finally {
      await own.close();
    }
  });

  test('a wedged browser is repeated in a fresh one, which is closed afterwards', async ({
    browser,
    baseURL,
  }, testInfo) => {
    testInfo.setTimeout(120_000);
    const own = await browser.browserType().launch();
    try {
      wedge(own);
      const launched = recordLaunches(own);
      const { results, rerun } = await runProtocolSuiteInBrowser(
        own,
        { baseURL },
        {
          ...SUITE,
          engine: testInfo.project.name,
        },
      );
      expect(rerun).toBe(true);
      expect(launched).toHaveLength(1);
      expect(carriesMarker(results)).toBe(false);
      expect(launched[0].isConnected()).toBe(false);
      expect(own.isConnected(), 'the helper closed the browser it was given').toBe(true);
    } finally {
      await own.close();
    }
  });

  test('a fresh browser that wedges too is not repeated again', async ({
    browser,
    baseURL,
  }, testInfo) => {
    testInfo.setTimeout(120_000);
    const own = await browser.browserType().launch();
    try {
      wedge(own);
      const launched = recordLaunches(own, { wedgeLaunched: true, restoreDeadline: false });
      const { results, rerun } = await runProtocolSuiteInBrowser(
        own,
        { baseURL },
        {
          ...SUITE,
          engine: testInfo.project.name,
        },
      );
      expect(rerun).toBe(true);
      expect(launched).toHaveLength(1);
      expect(carriesMarker(results)).toBe(true);
    } finally {
      await own.close();
    }
  });

  test('a relaunch that fails returns the first run', async ({ browser, baseURL }, testInfo) => {
    testInfo.setTimeout(120_000);
    const own = await browser.browserType().launch();
    try {
      wedge(own);
      recordLaunches(own, { failLaunch: true });
      const { results, rerun } = await runProtocolSuiteInBrowser(
        own,
        { baseURL },
        {
          ...SUITE,
          engine: testInfo.project.name,
        },
      );
      expect(rerun).toBe(false);
      expect(carriesMarker(results)).toBe(true);
    } finally {
      await own.close();
    }
  });

  test('a rerun that throws returns the first run, and closes the fresh browser', async ({
    browser,
    baseURL,
  }, testInfo) => {
    testInfo.setTimeout(120_000);
    const own = await browser.browserType().launch();
    try {
      wedge(own);
      const launched = recordLaunches(own, { failContext: true });
      const { results, rerun } = await runProtocolSuiteInBrowser(
        own,
        { baseURL },
        {
          ...SUITE,
          engine: testInfo.project.name,
        },
      );
      expect(rerun).toBe(false);
      expect(carriesMarker(results), 'the first run was not the one returned').toBe(true);
      expect(launched).toHaveLength(1);
      expect(launched[0].isConnected(), 'the fresh browser was left running').toBe(false);
    } finally {
      await own.close();
    }
  });

  test("the relaunch receives the caller's launch options", async ({
    browser,
    baseURL,
  }, testInfo) => {
    testInfo.setTimeout(120_000);
    const own = await browser.browserType().launch();
    try {
      wedge(own);
      const launched = recordLaunches(own);
      const launchOptions = { timeout: 45_000 };
      const { rerun } = await runProtocolSuiteInBrowser(
        own,
        { baseURL },
        { ...SUITE, engine: testInfo.project.name },
        launchOptions,
      );
      expect(rerun).toBe(true);
      expect(launched.args).toEqual([[launchOptions]]);
    } finally {
      await own.close();
    }
  });

  test("forwards only the kept run's analyses", async ({ browser, baseURL }, testInfo) => {
    testInfo.setTimeout(120_000);
    const own = await browser.browserType().launch();
    try {
      // THE FIRST RUN MUST BE DISCARDED AND STILL HAVE REPORTED AN ANALYSIS. The accessibility
      // tier reports on the suite's last page (19 of 19 for this widget, measured 2026-10-06),
      // so no page is left to wedge after it. Instead the first run's FIRST navigation hangs,
      // and its context answers `browser()` with `null` — a context with no browser to mark —
      // so nothing is failed fast: pages 2 to 19 load, the tier reports, and the run still
      // carries the marker that discards it. This is also the one path that exercises the
      // harness's no-browser guard.
      const newContext = own.newContext.bind(own);
      let first = true;
      let firstRunPages = 0;
      let keptRunPages = 0;
      own.newContext = async (...args) => {
        const context = await newContext(...args);
        if (!first) return context;
        first = false;
        context.browser = () => null;
        const newPage = context.newPage.bind(context);
        context.newPage = async (...pageArgs) => {
          const page = await newPage(...pageArgs);
          firstRunPages += 1;
          if (firstRunPages === 1) page.goto = () => new Promise(() => {});
          else setEvaluationTimeout(previousDeadline);
          return page;
        };
        return context;
      };
      // Count the kept run's pages too, in the browser the helper launches for it.
      const launched = recordLaunches(own, {
        onLaunch: (fresh) => {
          const freshContext = fresh.newContext.bind(fresh);
          fresh.newContext = async (...contextArgs) => {
            const context = await freshContext(...contextArgs);
            const freshPage = context.newPage.bind(context);
            context.newPage = async (...pageArgs) => {
              keptRunPages += 1;
              return freshPage(...pageArgs);
            };
            return context;
          };
        },
      });
      const arrivals = [];
      const { results, rerun } = await runProtocolSuiteInBrowser(
        own,
        { baseURL },
        {
          ...SUITE,
          engine: testInfo.project.name,
          onRawAnalysis: () => arrivals.push(launched.length),
        },
      );
      expect(rerun, 'the first run was not discarded, so buffering was not exercised').toBe(true);
      // ANTI-VACUITY: the discarded run went as far as the kept one — through the
      // accessibility page — so it had an analysis to leak.
      expect(keptRunPages).toBeGreaterThan(0);
      expect(firstRunPages, 'the discarded run stopped before the accessibility page').toBe(
        keptRunPages,
      );
      expect(launched).toHaveLength(1);
      expect(carriesMarker(results)).toBe(false);
      expect(arrivals.length).toBeGreaterThan(0);
      expect(
        arrivals.every((relaunched) => relaunched === 1),
        'an analysis reached the sink before the relaunch, so the discarded run leaked into it',
      ).toBe(true);
    } finally {
      await own.close();
    }
  });
});

test.describe('element contract', () => {
  test('MODULE-020 — the shadow root is open, read at runtime', async ({ context }) => {
    expectOutcome(await assertOpenShadowRoot(context, BUILD_A), 'pass');
  });

  test('MODULE-030 — a widget works inside a shadow root it does not own', async ({ context }) => {
    const result = await assertWorksInForeignShadowRoot(context, BUILD_A);
    expectOutcome(result, 'pass');
    expect(result.detail.shadow.rendered.elements).toBeGreaterThan(0);
    expect(result.detail.shadow.rendered).toEqual(result.detail.light.rendered);
  });

  test('MODULE-030 — a widget that looks for a host finds it from inside one, too', async ({
    context,
  }) => {
    const result = await assertWorksInForeignShadowRoot(context, REFERENCE_VANILLA);
    expectOutcome(result, 'pass');
    expect(result.detail.shadow.discovered).toBe(true);
    expect(result.detail.light.discovered).toBe(true);
  });

  test('MODULE-030 — negative control: a widget that finds itself through the document fails', async ({
    context,
  }) => {
    const result = await assertWorksInForeignShadowRoot(context, DOCUMENT_BOUND);
    expectOutcome(result, 'fail');
    expect(result.detail.light.rendered.elements).toBeGreaterThan(0);
    expect(result.detail.shadow.rendered.elements).toBe(0);
  });

  test('MODULE-030 — negative control: a widget that always renders a shell but fills it through the document fails', async ({
    context,
  }) => {
    const result = await assertWorksInForeignShadowRoot(context, SHELL_BOUND);
    expectOutcome(result, 'fail');
    expect(String(result.detail.reason)).not.toMatch(/, ,/);
  });

  test('the harness mounts inside a foreign open shadow root, and in the light tree on request', async ({
    page,
  }) => {
    await page.goto('/harness.html');
    expect(
      await page.evaluate(() => {
        const mount = window.__webnubs.mount;
        const root = mount.getRootNode();
        return {
          mode: window.__webnubs.mountMode,
          inShadow: root instanceof ShadowRoot && root.mode === 'open',
          hostId: root instanceof ShadowRoot ? root.host.id : null,
        };
      }),
    ).toEqual({ mode: 'shadow', inShadow: true, hostId: 'webnubs-shadow-host' });

    await page.goto('/harness.html?mount=light');
    expect(
      await page.evaluate(() => ({
        mode: window.__webnubs.mountMode,
        inDocument: window.__webnubs.mount.getRootNode() === document,
      })),
    ).toEqual({ mode: 'light', inDocument: true });
  });

  test('FOCUS-001 — focus is synchronous, boolean, and honest', async ({ context }) => {
    const focus = await assertFocusContract(context, BUILD_A);
    expectOutcome(focus, 'pass');
    expect(focus.detail.returned).toBe(true);
    expect(focus.detail.focusInsideWidget).toBe(true);
  });

  test('FOCUS-002 — a disconnected widget declines without moving focus', async ({ context }) => {
    expectOutcome(await assertFocusDeclines(context, BUILD_A), 'pass');
  });

  test('MODULE-020 — the throwing-focus control is conformant everywhere except focus', async ({
    context,
  }) => {
    // The isolation control, and it runs before the two failures below for a
    // reason. A negative control is only evidence about the thing it violates if
    // everything else about it is sound: a fixture broken in three ways would earn
    // a `fail` from the focus assertions for reasons nobody could separate. These
    // two passes are what make the next two tests attributable to `focus()` alone.
    expectOutcome(await assertOpenShadowRoot(context, THROWING_FOCUS), 'pass');
    expectOutcome(await assertExportShape(context, THROWING_FOCUS), 'pass');
  });

  test('FOCUS-001 — negative control: a widget whose focus() throws is reported as a failure, not a crash', async ({
    context,
  }) => {
    // A tool whose entire job is grading widgets must not crash on the population
    // it exists to grade, and a throwing `focus()` is exactly the defect it should
    // report. `cantTell` would be wrong too: the widget mounted, the probe ran, and
    // what it observed was a violation — reporting "could not be observed" would
    // exonerate a non-conformant widget.
    const thrown = await assertFocusContract(context, THROWING_FOCUS);
    expectOutcome(thrown, 'fail');
    expect(thrown.requirementId).toBe('FOCUS-001');
    // The message the widget author wrote has to reach the developer-facing detail.
    // A generic "focus threw" sends them looking; their own text sends them to the
    // line.
    expect(String(thrown.detail)).toContain('deliberately throws');
  });

  test('FOCUS-002 — negative control: a throwing focus() on a disconnected widget is reported, not crashed on', async ({
    context,
  }) => {
    // The disconnected case is the one FOCUS-002 enumerates and the only one
    // inducible from outside an arbitrary widget. Throwing is not a decline: a
    // caller cannot tell it from a broken host.
    const thrown = await assertFocusDeclines(context, THROWING_FOCUS);
    expectOutcome(thrown, 'fail');
    expect(thrown.requirementId).toBe('FOCUS-002');
  });

  test("MODULE-020 — the lying-focus control is conformant everywhere except focus's honesty", async ({
    context,
  }) => {
    // The isolation control, and it runs before the two below for the same
    // reason the throwing-focus one does: a negative control is only evidence
    // about the thing it violates if everything else about it is sound. These
    // two passes are what make the next two tests attributable to the honesty
    // of `focus()`'s return value and to nothing else.
    expectOutcome(await assertOpenShadowRoot(context, LYING_FOCUS), 'pass');
    expectOutcome(await assertExportShape(context, LYING_FOCUS), 'pass');
  });

  test('FOCUS-001 — negative control: a widget that returns false while moving focus is failed', async ({
    context,
  }) => {
    // FOCUS-001 is a biconditional — true if and only if the call moved focus
    // into the widget — so a `false` after moving focus breaks it. The
    // identifier asserted here is the point of the test and not decoration: the
    // identifier is the join key to the specification, and keying this
    // violation to FOCUS-002 sent a developer to a paragraph enumerating four
    // decline cases their connected, hydrated, visible widget is in none of.
    const lied = await assertFocusContract(context, LYING_FOCUS);
    expectOutcome(lied, 'fail');
    expect(lied.requirementId).toBe('FOCUS-001');
  });

  test('FOCUS-002 — the same widget declines honestly when disconnected, and both results survive the merge', async ({
    context,
  }) => {
    // Disconnected, this fixture is conformant: it moves nothing and returns
    // false, which is the fourth case FOCUS-002 enumerates.
    const declined = await assertFocusDeclines(context, LYING_FOCUS);
    expectOutcome(declined, 'pass');

    // Both inputs are derived from real assertion calls rather than written by
    // hand. A synthetic pair would pass even if no assertion could produce one,
    // and an earlier review finding records is precisely that two assertions genuinely
    // do produce this pair in a single `runProtocolSuite` array.
    const contract = await assertFocusContract(context, LYING_FOCUS);
    const merged = mergeAcrossEngines([{ engine: 'chromium', results: [contract, declined] }]);

    expect(
      merged,
      'the merge reduced two results to one. A step whose job is to combine results must ' +
        'not be able to lose one: this is the silent discard of the earlier finding, where the later ' +
        'pass replaced the earlier fail and the run exited 0.',
    ).toHaveLength(2);
    expect(merged.find((entry) => entry.requirementId === 'FOCUS-001').outcome).toBe('fail');
    expect(merged.find((entry) => entry.requirementId === 'FOCUS-002').outcome).toBe('pass');
    // The end of the chain a CI job actually reads. A fail that survives the
    // merge but not the exit code has not survived.
    expect(exitCodeFor(merged)).toBe(1);
  });

  test('MODULE-020 — the false-containment control is conformant everywhere except focus', async ({
    context,
  }) => {
    // The isolation control, and it runs before the failure below for the reason
    // every isolation control in this file runs first: a negative control is only
    // evidence about the thing it violates if everything else about it is sound.
    // These two passes are what make the next test attributable to the honesty of
    // `focus()`'s return value and to nothing else — in particular, not to the
    // `contains()` override, which violates no requirement and is reported as
    // violating none.
    expectOutcome(await assertOpenShadowRoot(context, FALSE_CONTAINMENT), 'pass');
    expectOutcome(await assertExportShape(context, FALSE_CONTAINMENT), 'pass');
  });

  test('FOCUS-005 — negative control: a widget cannot conceal where focus landed by declaring contains()', async ({
    context,
  }) => {
    // THE VERDICT MUST NOT BE DERIVABLE THROUGH A METHOD THE GRADED PARTY DECLARES.
    // This fixture moves focus to a button outside itself and returns `true`, which
    // is the FOCUS-005 violation, and declares `contains() { return true; }`, which
    // is not a violation of anything. Asked through the element, the second answers
    // the first out of existence: `focusIsInside` is unconditionally true, the only
    // FOCUS-005 branch is `returned === true && !focusIsInside`, and the run
    // reported `FOCUS-001: pass` with `focusInsideWidget: true` — a detail stating
    // the opposite of what occurred, which is CONFORM-007 in so many words.
    //
    // Asked through the `Node.prototype.contains` the harness captured before any
    // module ran, the override is never reached and the violation is observed.
    const concealed = await assertFocusContract(context, FALSE_CONTAINMENT);
    expectOutcome(concealed, 'fail');
    // THE IDENTIFIER IS THE ASSERTION, NOT DECORATION. It is the join key to the
    // specification, and FOCUS-005 is the requirement about where focus landed.
    // A fail keyed to FOCUS-001 here would send a developer to the arity, synchrony
    // and type paragraph, all three of which this fixture satisfies.
    expect(concealed.requirementId).toBe('FOCUS-005');
  });

  test('FOCUS-001 — the adjacency control: a real widget still reports focus inside itself', async ({
    context,
  }) => {
    // RUN NEXT TO THE NEGATIVE ONE, AND FOR THE REASON EVERY ADJACENCY CONTROL IN
    // THIS FILE IS. Routing the containment read through a pristine primitive is
    // only a fix if it still answers `true` for a widget that genuinely took focus
    // into its own shadow root. A check that reports "not inside" for everything
    // would satisfy the test above and fail every conformant widget in the world —
    // the fix would be a blunt instrument rather than a fix, and this assertion is
    // what tells the two apart.
    const honest = await assertFocusContract(context, BUILD_A);
    expectOutcome(honest, 'pass');
    expect(honest.detail.returned).toBe(true);
    expect(
      honest.detail.focusInsideWidget,
      'the pristine containment read reports that a conformant widget did not take focus ' +
        'into itself. FOCUS-005 would then fail for every honest widget, which is the ' +
        'mirror-image defect of the one the control above closes.',
    ).toBe(true);
  });

  test('MODULE-020 — the shadowing-remove control is conformant everywhere it is graded', async ({
    context,
  }) => {
    // The isolation control, and it carries more weight here than it does for the
    // other fixtures: this one violates no requirement at all, so a `fail` from any
    // assertion other than the decline one would mean the fixture is broken rather
    // than that the probe's precondition is checked.
    expectOutcome(await assertOpenShadowRoot(context, SHADOWING_REMOVE), 'pass');
    expectOutcome(await assertExportShape(context, SHADOWING_REMOVE), 'pass');
    // FOCUS-001 passes: no arguments, synchronous, `false` without moving focus,
    // which the assertion names a conformant decline. This is also what made the
    // old defect reachable — every branch of `assertFocusDeclines` was satisfied by
    // the CONNECTED call the old probe accidentally measured.
    expectOutcome(await assertFocusContract(context, SHADOWING_REMOVE), 'pass');
  });

  test('FOCUS-002 — negative control: a widget whose own remove() defeats the disconnection is not reported as having declined', async ({
    context,
  }) => {
    // THE PRECONDITION MUST BE CHECKED, NOT ASSUMED. `element.remove()` is a lookup
    // on an instance of the widget's own class, so a widget declaring `remove(id)`
    // — an ordinary list API — is what runs, and it removes nothing. Before the
    // 2026-08-14 fix nothing read `isConnected` or `document.contains`, so FOCUS-002
    // was graded against a connected element and this fixture earned:
    //
    //     FOCUS-002: pass — "Only the disconnected case is inducible from outside
    //     the widget; the other three enumerated cases were not exercised by this
    //     run."
    //
    // A detail asserting the disconnected case was the thing exercised, for a run in
    // which it never was. CONFORM-007 forbids exactly that.
    const defeated = await assertFocusDeclines(context, SHADOWING_REMOVE);
    expectOutcome(defeated, 'fail');
    expect(defeated.requirementId).toBe('FOCUS-002');

    // THE MESSAGE IS PART OF THE ASSERTION, BECAUSE THE OUTCOME ALONE WOULD BE
    // SATISFIED BY A FAIL FOR ANY REASON — including a probe that had started
    // failing every widget. What must reach the developer is which of their own
    // methods prevented the observation; "the requirement could not be observed"
    // sends them searching.
    expect(String(defeated.detail)).toContain('remove');
    expect(String(defeated.detail)).toContain('left the element connected to the document');
    // And it must not accuse them of a violation that does not exist. No
    // requirement forbids declaring a method called `remove`.
    expect(
      String(defeated.detail),
      'the message must say that declaring remove is not itself forbidden. A conformance ' +
        'report that invents a requirement is worse than one that omits a verdict.',
    ).toContain('No requirement here forbids declaring a method called remove');
  });

  test('FOCUS-002 — the adjacency control: a widget that really does disconnect still passes', async ({
    context,
  }) => {
    // RUN NEXT TO THE NEGATIVE ONE, for the reason every adjacency control in this
    // file is. Checking the precondition is only a fix if the precondition is still
    // satisfiable: a check that reported "still connected" for everything would
    // satisfy the test above and fail every conformant widget in the world.
    expectOutcome(await assertFocusDeclines(context, BUILD_A), 'pass');
    expectOutcome(await assertFocusDeclines(context, LYING_FOCUS), 'pass');
  });

  test('MODULE-011 — the closed-shadow-root control is well-formed and registers nothing', async ({
    context,
  }) => {
    // The isolation control, and it runs before the two below for the reason every
    // isolation control in this file runs first: a negative control is only
    // evidence about the thing it violates if everything else about it is sound.
    // Neither of these paths reads the element's own `shadowRoot` property — one
    // reads the module namespace, the other the harness's registry recorder — so
    // both pass before and after the attribution fix, which is what makes the
    // failure below attributable to the closed root and its concealing getter
    // alone rather than to a broken fixture.
    expectOutcome(await assertExportShape(context, CLOSED_SHADOW_ROOT), 'pass');
    expectOutcome(await assertNoSelfRegistration(context, CLOSED_SHADOW_ROOT), 'pass');
  });

  test('MODULE-020 — negative control: a closed root hidden behind a throwing getter is failed, not excused', async ({
    context,
  }) => {
    // THE TEST THE EARLIER FINDING EXISTS FOR. `cantTell` here is not a cautious answer, it is
    // the wrong one: the widget authored the getter that threw, so it made its own
    // conformance unobservable by its own action, and the party being graded does
    // not get to choose the grade. `cantTell` does not fail a run, so reporting it
    // clears the whole command at exit 0 on the tier this project names a
    // procurement gate.
    const concealed = await assertOpenShadowRoot(context, CLOSED_SHADOW_ROOT);
    expectOutcome(concealed, 'fail');
    expect(concealed.requirementId).toBe('MODULE-020');
    // The property that was read has to be named. "A read threw" sends a developer
    // looking; naming the accessor they authored sends them to the line.
    expect(String(concealed.detail)).toContain('shadowRoot');
    // And the widget's own thrown text has to reach the developer-facing detail,
    // for the same reason the throwing-focus control asserts it.
    expect(String(concealed.detail)).toContain('deliberately throws');
  });

  test("FOCUS-001 — the same widget's focus contract is still judged, and passes", async ({
    context,
  }) => {
    // THE TEST THAT STOPS THE FIX FROM BECOMING A BLUNT INSTRUMENT. This widget's
    // focus contract is honoured — no arguments, synchronous, boolean, true only
    // because focus really did land inside it. The only thing the focus probe
    // cannot read is the shadow-root active-element DECORATION on the pass detail,
    // and a read no verdict depends on must not fail the requirement it merely
    // decorates. A fix that attributed every throw to the widget would fail here.
    const judged = await assertFocusContract(context, CLOSED_SHADOW_ROOT);
    expectOutcome(judged, 'pass');
    expect(judged.requirementId).toBe('FOCUS-001');
    expect(judged.detail.returned).toBe(true);
    // Focus inside a CLOSED root reports the host as the document's active
    // element, so the containment check succeeds without anything reading the root
    // from outside. Asserted rather than assumed: this is the platform behaviour
    // the fixture's single-violation discipline depends on.
    expect(judged.detail.focusInsideWidget).toBe(true);

    // Two facts that must not collapse into one value. `null` already means "this
    // widget has no shadow root at all"; a reader who cannot tell that apart from
    // "the read threw" has been told something false.
    expect(judged.detail.activeInShadowRoot).toBeNull();
    expect(judged.detail.activeInShadowRootUnreadable).toBe(true);
  });
});

test.describe('MODULE-020 type-checks what it reads — the decoy boundary vector', () => {
  test('MODULE-011 — the decoy vector is well-formed and its export shape passes', async ({
    context,
  }) => {
    // The isolation control, and it runs before the failure below for the reason every
    // isolation control in this file runs first: a negative control is only evidence
    // about the thing it violates if everything else about it is sound. This path
    // reads the module namespace and never the element's `shadowRoot`, so it passes
    // both before and after the type check.
    expectOutcome(await assertExportShape(context, DECOY_SHADOW_ROOT), 'pass');
  });

  test('MODULE-020 — negative control: the decoy vector is failed, not passed on a truthy value', async ({
    context,
  }) => {
    // THE TEST THE EARLIER FINDING EXISTS FOR. `hasShadowRoot: root !== null && root !== undefined`
    // passed on ANY truthy value, so a getter returning a plain object bought a
    // positive conformance claim and exit 0. A verdict derived from a value whose
    // type was never checked is a verdict about whatever the widget chose to hand
    // over.
    const decoyed = await assertOpenShadowRoot(context, DECOY_SHADOW_ROOT);
    expectOutcome(decoyed, 'fail');
    expect(decoyed.requirementId).toBe('MODULE-020');
    // The property that was read has to be named. "A read went wrong" sends a
    // developer looking; naming the accessor they authored sends them to the line.
    expect(String(decoyed.detail)).toContain('shadowRoot');
    // And the detail has to say what came back WITHOUT quoting it. The decoy is
    // widget-authored content and interpolating it into a report is how a value under
    // an adversary's control reaches a reader's terminal.
    expect(String(decoyed.detail)).toContain('not a shadow root');
    expect(
      String(decoyed.detail),
      "the decoy vector's own marker property reached the report; the detail must be built " +
        'from the type of the value rather than from the value',
    ).not.toContain('decoy');
  });

  test('MODULE-020 — a real open root still passes, run adjacently so the fix is not a blunt instrument', async ({
    context,
  }) => {
    // The pair that says the type check discriminates rather than refuses. A genuine
    // open root belonging to the element under test is exactly what MODULE-020 asks
    // for, and it must still be recognised as one.
    expectOutcome(await assertOpenShadowRoot(context, BUILD_A), 'pass');
    // The throwing half of the same evasion keeps its own verdict, unchanged. Asserted
    // here as well as in its own control because the two halves are only evidence
    // about the boundary as a pair: one throws from the accessor, one returns from it,
    // and both must fail.
    expectOutcome(await assertOpenShadowRoot(context, CLOSED_SHADOW_ROOT), 'fail');
  });
});

test.describe('standalone — both directions of the sidecar carve-out', () => {
  test('STANDALONE-008 — the sidecar registers the suggested tag name', async ({ context }) => {
    expectOutcome(
      await assertSidecarRegisters(context, {
        sidecarUrl: SIDECAR_A,
        suggestedTagName: SUGGESTED_TAG_NAME,
      }),
      'pass',
    );
  });

  test('STANDALONE-009 — the main module registers nothing', async ({ context }) => {
    expectOutcome(await assertMainModuleDoesNotRegister(context, { mainUrl: BUILD_A }), 'pass');
  });

  test('STANDALONE-008 — a distribution with no sidecar is unchecked, not passed', async ({
    context,
  }) => {
    expectOutcome(await assertSidecarRegisters(context, { sidecarUrl: null }), 'cantTell');
  });

  test('STANDALONE-009 — negative control: a registering main module is reported', async ({
    context,
  }) => {
    const violating = await assertMainModuleDoesNotRegister(context, { mainUrl: SIDECAR_A });
    expectOutcome(violating, 'fail');
    expect(String(violating.detail)).toContain(SUGGESTED_TAG_NAME);
  });
});

test.describe('a sidecar cannot buy a positive claim by disturbing the record of its own compliance', () => {
  // What this block demonstrates: the success path of `assertSidecarRegisters` is
  // subject to the same three-step verdict rule as its empty-stream path. A sidecar
  // that registers the right element under the right name and then rewrites the
  // harness's cross-check array has produced an observation the harness itself
  // recorded as disturbed, and CONFORM-007 forbids reporting `pass` for one of those
  // in so many words — in both directions of disturbance.
  //
  // Adjacent to the standalone block above rather than in a file of its own, because
  // the adjacency control at the end is the thing that keeps the fix from being a
  // blunt instrument, and it is only meaningful sitting next to the finding.

  test('STANDALONE-009 — the disturbing-sidecar main module registers nothing', async ({
    context,
  }) => {
    // The isolation control, and it runs before the finding below for the reason
    // every isolation control in this file runs first: a negative control is only
    // evidence about the thing it violates if everything else about it is sound.
    // This path imports the main module and never the sidecar, so the `cantTell`
    // below is attributable to the sidecar's disturbance rather than to a fixture
    // that is wrong somewhere else.
    expectOutcome(
      await assertMainModuleDoesNotRegister(context, { mainUrl: DISTURBING_SIDECAR_MAIN }),
      'pass',
    );
    expectOutcome(await assertNoSelfRegistration(context, DISTURBING_SIDECAR_MAIN), 'pass');
  });

  test('STANDALONE-008 — negative control: a sidecar that disturbs the recorder is not certified', async ({
    context,
  }) => {
    const disturbed = await assertSidecarRegisters(context, {
      sidecarUrl: DISTURBING_SIDECAR,
      suggestedTagName: 'webnubs-disturbing-sidecar',
    });

    // Asserted as two facts rather than one, because they are two different
    // failures and a future reader is entitled to be told which occurred. Drifting
    // to `pass` is the CONFORM-007 violation this control exists for; drifting to
    // `fail` would accuse a sidecar that demonstrably registered the right element
    // of not having registered it.
    expect(
      disturbed.outcome,
      `STANDALONE-008 was certified for a disturbed observation: ${JSON.stringify(
        disturbed.detail,
      )}`,
    ).not.toBe('pass');
    expectOutcome(disturbed, 'cantTell');
    expect(disturbed.requirementId).toBe('STANDALONE-008');

    // The thing that broke has to be named. "Something went wrong" sends a
    // developer looking; naming the recorder sends them to the side effect.
    expect(String(disturbed.detail)).toContain('recorder');
    // And the streamed name has to appear, because "the suite saw your registration
    // and is declining to certify it" is a different message from "nothing was
    // seen", and only one of them is true here.
    expect(String(disturbed.detail)).toContain('webnubs-disturbing-sidecar');
  });

  test('STANDALONE-008 — a real sidecar still passes, run adjacently so the fix is not a blunt instrument', async ({
    context,
  }) => {
    // The pair that says the disturbance check discriminates rather than refuses. A
    // fix that made every sidecar undecidable would fail here rather than in a
    // distant file, which is the whole reason this case is in this block.
    expectOutcome(
      await assertSidecarRegisters(context, {
        sidecarUrl: SIDECAR_A,
        suggestedTagName: SUGGESTED_TAG_NAME,
      }),
      'pass',
    );
  });
});

test.describe('the host-services channel — the reference pair, and the controls that make each assertion able to fail', () => {
  // EVERY CASE IN THIS BLOCK IS A PAIR, AND THE SECOND HALF IS THE ONE THAT MATTERS. An
  // assertion that has never been seen to fail is a function that returns `pass`, and
  // both reference twins are conformant by construction — so without a negative control
  // pointed at something that genuinely violates the requirement, every check here would
  // be green whether or not it worked. That is the same threat this file's header names
  // and the same mitigation.
  //
  // THE POSITIVE HALVES RUN AGAINST BOTH TWINS RATHER THAN AGAINST ONE. A channel
  // assertion that only ever saw the substrate's implementation would grade the
  // substrate; running the hand-rolled twin through the identical call is what keeps the
  // subject the specification. The whole-result-set comparison lives in its own block
  // below and is a different, stronger claim than these.

  test('CHANNEL-001 — both twins complete the discovery handshake exactly once', async ({
    context,
  }) => {
    for (const url of [REFERENCE_LIT, REFERENCE_VANILLA]) {
      const handshake = await assertDiscoveryHandshake(context, url);
      expectOutcome(handshake, 'pass');
      expect(handshake.requirementId).toBe('CHANNEL-001');
      expect(handshake.detail.dispatched).toBe(1);
      expect(
        handshake.detail.redispatchedOnReconnection,
        `${url} dispatched a second discovery event when it was reconnected`,
      ).toBe(0);
    }
  });

  test('CHANNEL-001 — negative control: a widget that dispatches no discovery event is reported', async ({
    context,
  }) => {
    // The trivial fixture predates `spec/protocol/10-host-channel.md` and dispatches
    // nothing, which is precisely the violation: an event nobody sends is not a
    // handshake, and a widget that renders perfectly while talking to nobody is the
    // failure the normative event type exists to prevent.
    const silent = await assertDiscoveryHandshake(context, BUILD_A);
    expectOutcome(silent, 'fail');
    expect(silent.requirementId).toBe('CHANNEL-001');
    // The event type has to be in the sentence. "No discovery event" sends a developer
    // looking; the name they have to dispatch sends them to the line.
    expect(String(silent.detail)).toContain('webnubs:host');
  });

  test('CHANNEL-001 — the rediscovering control is conformant everywhere except the second dispatch', async ({
    context,
  }) => {
    // The isolation control, and it runs before the finding below for the reason every
    // isolation control in this file runs first. This fixture's FIRST dispatch is
    // correct, its export shape is correct, its root is open and its declaration is
    // well-formed — which is what makes the failure below attributable to the missing
    // guard alone rather than to a fixture that is wrong somewhere else.
    expectOutcome(await assertExportShape(context, REDISCOVERING), 'pass');
    expectOutcome(await assertOpenShadowRoot(context, REDISCOVERING), 'pass');
    expectOutcome(await assertCapabilityDeclaration(context, REDISCOVERING), 'pass');
    expectOutcome(await assertVersionCompatibility(context, REDISCOVERING), 'pass');
  });

  test('CHANNEL-006 — negative control: a widget that rediscovers on every connection is reported', async ({
    context,
  }) => {
    // THE IDENTIFIER IS THE ASSERTION AND NOT DECORATION. This assertion owns two
    // requirements, and a widget that dispatched a first event correctly and a second
    // one wrongly must be keyed to the second — reporting CHANNEL-001 here would send a
    // developer to the paragraph about the event's NAME, which this widget gets right.
    const rediscovering = await assertDiscoveryHandshake(context, REDISCOVERING);
    expectOutcome(rediscovering, 'fail');
    expect(rediscovering.requirementId).toBe('CHANNEL-006');
    expect(String(rediscovering.detail)).toContain('reconnected');
  });

  test('CHANNEL-004 — both twins refuse a host whose major revision they cannot use', async ({
    context,
  }) => {
    for (const url of [REFERENCE_LIT, REFERENCE_VANILLA]) {
      const refused = await assertVersionCompatibility(context, url);
      expectOutcome(refused, 'pass');
      expect(refused.requirementId).toBe('CHANNEL-004');
      expect(refused.detail.adopted).toBe(false);
      // BOTH revisions, which is the half of CHANNEL-005 that is easy to leave out: a
      // page author who knows only what the page provides cannot tell whether to update
      // the page or the widget.
      expect(refused.detail.revisionsNamedInNotice).toBeGreaterThanOrEqual(2);
    }
  });

  test('CHANNEL-005 — negative control: a widget that renders no refusal notice is reported', async ({
    context,
  }) => {
    // The trivial fixture never discovers, so it never refuses and never renders a
    // notice — it renders its ordinary interface on a page whose host it cannot use,
    // which is exactly the invisible degradation CHANNEL-005 exists to forbid.
    const silent = await assertVersionCompatibility(context, BUILD_A);
    expectOutcome(silent, 'fail');
    expect(silent.requirementId).toBe('CHANNEL-005');
    // The announced revision has to be in the sentence, because "your notice is wrong"
    // without saying what it failed to name is not actionable.
    expect(String(silent.detail)).toContain('999.0.0');
  });

  test('CHANNEL-007 — both twins export a frozen array of declarable services', async ({
    context,
  }) => {
    for (const url of [REFERENCE_LIT, REFERENCE_VANILLA]) {
      const declaration = await assertCapabilityDeclaration(context, url);
      expectOutcome(declaration, 'pass');
      expect(declaration.requirementId).toBe('CHANNEL-007');
      // The pair only means something if both halves ask the host for the same
      // authority, so the twins declare the same two services in the same order.
      expect(declaration.detail.declared).toEqual(['readState', 'recordEvent']);
    }
  });

  test('CHANNEL-007 — negative control: a module with no capabilities export is reported', async ({
    context,
  }) => {
    const undeclared = await assertCapabilityDeclaration(context, BUILD_A);
    expectOutcome(undeclared, 'fail');
    expect(undeclared.requirementId).toBe('CHANNEL-007');
    // The one-line fix has to be in the sentence. An administrator reading a manifest
    // is the audience for the requirement; the widget author is the audience for this.
    expect(String(undeclared.detail)).toContain('Object.freeze');
  });

  test('CHANNEL-009 — the undeclared-call control is conformant everywhere except that call', async ({
    context,
  }) => {
    // The isolation control. In particular its declaration is well-formed and its
    // payloads all cross, so the failure below is attributable to the call it made and
    // not to a second thing wrong with the fixture — and the payload assertion passing
    // here is what keeps this control and the one below independent of each other.
    expectOutcome(await assertExportShape(context, UNDECLARED_CALL), 'pass');
    expectOutcome(await assertOpenShadowRoot(context, UNDECLARED_CALL), 'pass');
    expectOutcome(await assertCapabilityDeclaration(context, UNDECLARED_CALL), 'pass');
    expectOutcome(await assertDiscoveryHandshake(context, UNDECLARED_CALL), 'pass');
    expectOutcome(await assertPayloadsSurviveTransport(context, UNDECLARED_CALL), 'pass');
  });

  test('CHANNEL-009 — negative control: a widget that calls past its declaration is reported by name', async ({
    context,
  }) => {
    const overreaching = await assertCallsOnlyDeclaredServices(context, UNDECLARED_CALL);
    expectOutcome(overreaching, 'fail');
    expect(overreaching.requirementId).toBe('CHANNEL-009');

    // THE MESSAGE SHAPE IS THE POINT OF THIS REQUIREMENT AND NOT A COURTESY, which is
    // why it is asserted rather than described. Three facts have to reach the author:
    // the service they reached for, the declaration they shipped, and the one-line edit
    // that would permit the call. An outcome alone would be satisfied by a check that
    // had started failing every widget.
    const detail = String(overreaching.detail);
    expect(detail, 'the detail does not name the service the widget called').toContain('announce');
    expect(detail, 'the detail does not name the declaration the widget shipped').toContain(
      "['readState']",
    );
    expect(detail, 'the detail does not carry the corrective edit').toContain('capabilities');
    expect(detail).toContain("Object.freeze(['readState', 'announce'])");
  });

  test('CHANNEL-009 — both twins call only what they declared', async ({ context }) => {
    for (const url of [REFERENCE_LIT, REFERENCE_VANILLA]) {
      const graded = await assertCallsOnlyDeclaredServices(context, url);
      expectOutcome(graded, 'pass');
      expect(graded.requirementId).toBe('CHANNEL-009');
      // The pass detail says what was exercised, so a reader is not told more than was
      // checked: a call on a path this run never entered is not observed.
      expect(String(graded.detail.exercised)).toContain('connected');
    }
  });

  test('CHANNEL-018 — the unclonable-payload control is conformant everywhere except that payload', async ({
    context,
  }) => {
    // The isolation control, and the mirror image of the one above: this fixture
    // declares the one service it calls, so CHANNEL-009 passes and the failure below is
    // attributable to what it put in the call rather than to which call it made.
    expectOutcome(await assertExportShape(context, UNCLONABLE_PAYLOAD), 'pass');
    expectOutcome(await assertOpenShadowRoot(context, UNCLONABLE_PAYLOAD), 'pass');
    expectOutcome(await assertCapabilityDeclaration(context, UNCLONABLE_PAYLOAD), 'pass');
    expectOutcome(await assertDiscoveryHandshake(context, UNCLONABLE_PAYLOAD), 'pass');
    expectOutcome(await assertCallsOnlyDeclaredServices(context, UNCLONABLE_PAYLOAD), 'pass');
  });

  test('CHANNEL-018 — negative control: a DOM node in a telemetry payload is reported', async ({
    context,
  }) => {
    const uncrossable = await assertPayloadsSurviveTransport(context, UNCLONABLE_PAYLOAD);
    expectOutcome(uncrossable, 'fail');
    expect(uncrossable.requirementId).toBe('CHANNEL-018');
    // The service and the argument position, because "a payload could not cross" sends
    // a developer through every call site they have.
    expect(String(uncrossable.detail)).toContain('recordEvent');
    expect(String(uncrossable.detail)).toContain('argument 2');
  });

  test('CHANNEL-018 — both twins pass only values a transport can carry', async ({ context }) => {
    for (const url of [REFERENCE_LIT, REFERENCE_VANILLA]) {
      const graded = await assertPayloadsSurviveTransport(context, url);
      expectOutcome(graded, 'pass');
      expect(graded.requirementId).toBe('CHANNEL-018');
      // ANTI-VACUITY, AND IT IS THE HALF THAT WOULD OTHERWISE ROT. A widget that made no
      // service call at all would earn `cantTell` rather than this pass, so a non-zero
      // count is what says the preflight had something to inspect.
      expect(
        graded.detail.argumentsChecked,
        'no host service call was made, so nothing was preflighted and this pass is about nothing',
      ).toBeGreaterThan(0);
    }
  });

  test('CHANNEL-020 and CHANNEL-021 — two runs that agree are a pass, and a divergence is a fail', async () => {
    // SYNTHETIC RESULT SETS, DELIBERATELY, AND THIS IS THE ONE PLACE IN THIS FILE WHERE
    // THAT IS THE RIGHT CHOICE. Everywhere else a hand-written result would pass even if
    // no assertion could produce one. These two assertions do not observe a widget at
    // all — their whole subject is the relation between two result sets — so the inputs
    // ARE the subject, and building them by running the suite twice would test the
    // suite's plumbing while leaving the comparison rule itself unexercised. The
    // comparison against real runs belongs to the double-run assertion, where the second run exists.
    const cooperative = [
      { requirementId: 'MODULE-020', outcome: 'pass', detail: undefined },
      { requirementId: 'FOCUS-001', outcome: 'pass', detail: undefined },
    ];
    const agreeing = [
      { requirementId: 'MODULE-020', outcome: 'pass', detail: undefined },
      { requirementId: 'FOCUS-001', outcome: 'pass', detail: undefined },
    ];
    const diverging = [
      { requirementId: 'MODULE-020', outcome: 'pass', detail: undefined },
      { requirementId: 'FOCUS-001', outcome: 'fail', detail: 'rendered before the read arrived' },
    ];

    expectOutcome(
      await assertVerdictsSurviveTheTransport({ sameRealm: cooperative, isolated: agreeing }),
      'pass',
    );
    const transportDivergence = await assertVerdictsSurviveTheTransport({
      sameRealm: cooperative,
      isolated: diverging,
    });
    expectOutcome(transportDivergence, 'fail');
    expect(transportDivergence.requirementId).toBe('CHANNEL-020');
    expect(String(transportDivergence.detail)).toContain('FOCUS-001');

    expectOutcome(
      await assertVerdictsSurviveAnUncooperativeHost({ cooperative, uncooperative: agreeing }),
      'pass',
    );
    const hostDivergence = await assertVerdictsSurviveAnUncooperativeHost({
      cooperative,
      uncooperative: diverging,
    });
    expectOutcome(hostDivergence, 'fail');
    expect(hostDivergence.requirementId).toBe('CHANNEL-021');
    expect(String(hostDivergence.detail)).toContain('FOCUS-001');
  });

  test('CHANNEL-020 and CHANNEL-021 — an unmade observation is not a divergence, and one run is not a comparison', async () => {
    // THE AMBIGUITY THE SPECIFICATION'S MERGE TABLE EXISTS TO CLOSE, checked in both
    // directions. Implemented as equality, `cantTell` beside `pass` raises a false alarm
    // on every observation the second run legitimately prevented; implemented leniently,
    // the `pass`/`fail` divergence the double run exists to produce gets absorbed. The
    // case above holds the second direction down and this one holds the first.
    const observed = [
      { requirementId: 'MODULE-020', outcome: 'pass', detail: undefined },
      { requirementId: 'FOCUS-001', outcome: 'pass', detail: undefined },
    ];
    const partlyUnobserved = [
      { requirementId: 'MODULE-020', outcome: 'pass', detail: undefined },
      { requirementId: 'FOCUS-001', outcome: 'cantTell', detail: 'the host never answered' },
    ];

    const tolerated = await assertVerdictsSurviveAnUncooperativeHost({
      cooperative: observed,
      uncooperative: partlyUnobserved,
    });
    expectOutcome(tolerated, 'pass');
    expect(tolerated.detail.compared).toBe(1);
    expect(tolerated.detail.unobserved).toBe(1);

    // A run that was never asked for the second comparison reports that it was not asked,
    // rather than reporting that the widget was fine.
    const uncompared = await assertVerdictsSurviveTheTransport({
      sameRealm: observed,
      isolated: undefined,
    });
    expectOutcome(uncompared, 'cantTell');
    expect(uncompared.requirementId).toBe('CHANNEL-020');
    expect(String(uncompared.detail)).toContain('two whole runs');
  });
});

test.describe('the substrate cannot quietly become mandatory: the two twins are graded identically', () => {
  // WHAT THIS TEST IS FOR, IN ONE SENTENCE: the widget proving the substrate is optional
  // lives in continuous integration from the day the channel lands, so the proof is not
  // first attempted in a later phase whose purpose is to be a verdict rather than a
  // debugging session.
  //
  // A DIVERGENCE HERE IS ONE OF TWO FINDINGS AND BOTH ARE REAL. Either the substrate is
  // doing something the specification does not require of a widget — in which case the
  // Lit twin passes something the hand-rolled twin cannot, and the suite has been
  // grading an implementation — or the specification is under-specified in a way only
  // the substrate's implementation happened to resolve, in which case the hand-rolled
  // twin was written from a text that did not say enough. The test's job is to make
  // either loud in the phase that introduced it. It is not to say which; that reading
  // needs a person.
  //
  // COMPARED AS A WHOLE RESULT SET RATHER THAN REQUIREMENT BY REQUIREMENT IN PROSE. A
  // list of "and MODULE-020 agrees, and FOCUS-001 agrees" would be wrong the moment a
  // requirement was added and nobody updated it, and it would be wrong silently — which
  // is the same argument the specification makes for stating transport-independence as a
  // property over the whole document rather than as a list.
  //
  // DETAILS ARE DELIBERATELY NOT COMPARED. They legitimately differ: one twin names a
  // Lit render root and the other names a shadow root, and requiring identical prose
  // would be requiring identical implementations, which is the opposite of the claim.
  //
  // THIS IS NOT `mergeAcrossEngines` AND IT IS NOT THE CROSS-RUN COMPARISON EITHER. That
  // merge combines one widget's verdicts across three engines. The cross-run assertions
  // compare one widget's two runs. This compares TWO WIDGETS' one run each, which is a
  // third relation with a third meaning, and confusing any two of them would produce a
  // check that looked right and asserted something else.
  //
  // ONE REQUIREMENT IS EXCLUDED, AND THE EXCLUSION IS ARGUED HERE RATHER THAN APPLIED
  // QUIETLY, BECAUSE AN UNARGUED EXCLUSION IS HOW A PROPERTY LIKE THIS DIES. MODULE-006
  // is the one requirement in the suite whose SUBJECT is the substrate: it asks how many
  // copies of the widget substrate a page carries. The Lit twin carries one, so the
  // question has an answer and the assertion reports `pass`. The vanilla twin carries
  // none, so there is nothing on the page to count and the assertion reports `cantTell` —
  // which is the honest answer and is the correct one, because scoring a vacuous truth as
  // a compliance would make a widget score higher the less it did.
  //
  // That difference is not evidence that the substrate is becoming mandatory. It is the
  // vanilla twin demonstrating the exact thing it exists to demonstrate, and requiring
  // the two to agree on it would require the hand-rolled twin to acquire a substrate.
  //
  // SO THE EXCEPTION IS PINNED RATHER THAN SKIPPED. The pair's two outcomes are asserted
  // exactly, in that direction: the substrate twin observed and passed, the substrate-free
  // twin had nothing to observe. If the vanilla twin ever reports `pass` here it has
  // acquired a substrate, and if the Lit twin ever reports `cantTell` the substrate has
  // stopped publishing what MODULE-006 is counted from. Both are findings; neither would
  // trip a bare exclusion.

  test('every requirement reaches the same outcome for the Lit twin and the hand-rolled twin', async ({
    context,
  }, testInfo) => {
    // Two full suite runs, each opening a page per assertion.
    testInfo.setTimeout(180_000);

    const graded = async (widgetUrl, sidecarUrl, suggestedTagName) =>
      runProtocolSuite(context, {
        widgetUrl,
        sidecarUrl,
        suggestedTagName,
        // First-party, because both twins legitimately use the reserved `webnubs-`
        // prefix. Left at the default they would both fail MODULE-013 — identically,
        // so the comparison would still hold, and it would hold for a reason that has
        // nothing to do with what this test is about.
        thirdParty: false,
      });

    const lit = await graded(REFERENCE_LIT, REFERENCE_LIT_SIDECAR, REFERENCE_LIT_TAG);
    const vanilla = await graded(
      REFERENCE_VANILLA,
      REFERENCE_VANILLA_SIDECAR,
      REFERENCE_VANILLA_TAG,
    );

    const outcomeFor = (results, identifier) =>
      results.find((entry) => entry.requirementId === identifier)?.outcome;

    // THE PINNED EXCEPTION, ASSERTED BEFORE IT IS EXCLUDED. See the block comment above:
    // MODULE-006 counts substrate copies, the vanilla twin has no substrate to count, and
    // the two twins therefore cannot agree on it without the hand-rolled one acquiring
    // the thing it exists to do without. Checking the pair exactly is what keeps this an
    // exception rather than a hole — a bare exclusion would swallow a real change in
    // either direction.
    expect(
      { lit: outcomeFor(lit, 'MODULE-006'), vanilla: outcomeFor(vanilla, 'MODULE-006') },
      'MODULE-006 is the one requirement whose subject is the substrate, and its pair is no ' +
        'longer "the substrate twin passed, the substrate-free twin had nothing to observe". ' +
        'A `pass` from the vanilla twin means it acquired a substrate; a `cantTell` from the ' +
        'Lit twin means the substrate stopped publishing what this requirement is counted ' +
        'from. Either is a finding and neither may be excluded silently.',
    ).toEqual({ lit: 'pass', vanilla: 'cantTell' });

    // MODULE-028 IS THE SECOND PINNED EXCEPTION AND IT IS THE SAME EXCEPTION, NOT A NEW
    // ONE. It is MODULE-006 generalised over every host-provided runtime module, and
    // neither twin imports the Markdown parser — so the only member either of them can
    // publish a registry for is the substrate, and the pair therefore lands exactly
    // where MODULE-006's does, for exactly the same reason. It is pinned rather than
    // excluded so that the day the two pairs stop agreeing is a failure somebody reads.
    // The vanilla twin's `cantTell` is NOT a finding against it: MODULE-027 says a page
    // whose widgets import no member of the set is conforming, and `cantTell` is the
    // suite declining to score a vacuous truth as a compliance.
    expect(
      { lit: outcomeFor(lit, 'MODULE-028'), vanilla: outcomeFor(vanilla, 'MODULE-028') },
      'MODULE-028 is MODULE-006 generalised, and its pinned pair has moved away from ' +
        "MODULE-006's. Either a twin acquired a host-provided runtime module, or a member " +
        'stopped publishing the registry this requirement is counted from.',
    ).toEqual({
      lit: outcomeFor(lit, 'MODULE-006'),
      vanilla: outcomeFor(vanilla, 'MODULE-006'),
    });

    const shapeOf = (results) =>
      results
        .filter((entry) => entry.requirementId !== 'MODULE-006')
        .filter((entry) => entry.requirementId !== 'MODULE-028')
        .map((entry) => ({ requirementId: entry.requirementId, outcome: entry.outcome }));

    // ANTI-VACUITY. Two empty arrays are deep-equal, and a run that produced nothing
    // would satisfy the comparison below while proving the opposite of what it claims.
    // The floor is the emittable set, because the completion pass guarantees every one of
    // those identifiers carries a verdict.
    const emittable = Object.values(EMITTABLE_REQUIREMENTS).flat().length;
    expect(
      lit.length,
      'the Lit twin produced fewer results than the suite can emit, so the comparison below ' +
        'is about a run that did not happen',
    ).toBe(emittable);

    expect(
      shapeOf(vanilla),
      'the hand-rolled twin and the substrate twin reached different verdicts. Either the ' +
        'substrate satisfies a requirement the specification does not require of a widget — so ' +
        'this suite has been grading an implementation — or the specification is under-specified ' +
        'in a way only the substrate happened to resolve. Both are findings and both belong to ' +
        'the phase that introduced them.',
    ).toEqual(shapeOf(lit));

    // AND THE PAIR MUST NOT AGREE BY BOTH BEING UNGRADED. Two twins that reported
    // `cantTell` for everything would be deep-equal and would say nothing at all, which
    // is the failure mode a whole-set comparison is most exposed to.
    const passes = lit.filter((entry) => entry.outcome === 'pass').length;
    expect(
      passes,
      'the twins agree, and they agree on a run in which almost nothing was determined',
    ).toBeGreaterThanOrEqual(10);
    expect(
      lit.filter((entry) => entry.outcome === 'fail'),
      'a reference twin failed a requirement, so the agreement below is between two widgets ' +
        'that are both wrong',
    ).toEqual([]);
  });
});

test.describe('the run-mode matrix: neither twin moves when the host stops cooperating or the transport changes', () => {
  // WHAT THIS ADDS TO THE TWIN-EQUALITY TEST ABOVE, WHICH IS NOT OBVIOUS AND IS THE
  // WHOLE REASON IT IS A SEPARATE CASE. That test compares two widgets under ONE run
  // mode. This compares each widget against ITSELF across three, and then compares the
  // two widgets against each other WITHIN each mode. The third relation is the one
  // easiest to omit and the one that matters most: a widget that passes cooperatively
  // and diverges from its twin only under isolation is exactly the failure CHAN-01
  // describes, and it is invisible to any comparison that holds the transport fixed.
  //
  // WHAT RUNS BY DEFAULT AND WHAT IS OPT-IN, STATED EXACTLY, BECAUSE A SILENTLY REDUCED
  // MATRIX IS WORSE THAN AN HONESTLY NAMED ONE.
  //
  //   DEFAULT: the Lit twin in all three modes, and the hand-rolled twin under the
  //   isolated transport. Four whole suite runs. That covers each mode against the
  //   reference run, and covers the twin comparison in the one mode where a substrate
  //   divergence is most likely and which nothing else in this file reaches — the
  //   twin-equality test above already compares the two under a cooperative same-realm
  //   host on every build.
  //
  //   WEBNUBS_CONFORMANCE_FULL_MATRIX=1: both twins in all three modes. Six runs, and
  //   the twin comparison in every mode.
  //
  // WHY THE GATE EXISTS RATHER THAN THE FULL SIX RUNNING ALWAYS, MEASURED RATHER THAN
  // ASSUMED. Six runs cost 9.7 seconds in WebKit when this test is the only thing
  // running. Under `fullyParallel` on an eighteen-core machine, with three projects and
  // the rest of this file competing for the same cores, the same six exceeded a
  // five-minute test timeout — page-side evaluations slow until they reach their own
  // thirty-second deadline, and a run that degrades that way reports `cantTell` for
  // work it did do. That is a property of the harness under saturation and not of
  // either widget, and a check that fails for it teaches people to re-run until green.
  //
  // ANTI-VACUITY IS ASSERTED RATHER THAN ASSUMED, AND IT IS THE HAZARD HERE. A run
  // whose mode silently failed to engage — a decorator that never wrapped, a port that
  // was never built — produces a result set IDENTICAL to the reference run's, and every
  // agreement below would then be a comparison of a run against itself reported as a
  // property of the widget. So each run says what it carried and the carriage is
  // checked before the verdicts are.

  const MODES = Object.freeze([
    { label: 'cooperative, same realm', overrides: {} },
    { label: 'uncooperative, same realm', overrides: { hostMode: 'uncooperative' } },
    { label: 'cooperative, isolated', overrides: { transport: 'isolated' } },
  ]);

  const TWINS = Object.freeze([
    {
      name: 'the Lit twin',
      widgetUrl: REFERENCE_LIT,
      sidecarUrl: REFERENCE_LIT_SIDECAR,
      suggestedTagName: REFERENCE_LIT_TAG,
    },
    {
      name: 'the hand-rolled twin',
      widgetUrl: REFERENCE_VANILLA,
      sidecarUrl: REFERENCE_VANILLA_SIDECAR,
      suggestedTagName: REFERENCE_VANILLA_TAG,
    },
  ]);

  /** The opt-in named in the block comment above and documented in the README. */
  const FULL_MATRIX = process.env.WEBNUBS_CONFORMANCE_FULL_MATRIX === '1';

  /**
   * Whether a twin is graded in a mode on this run.
   *
   * The Lit twin is graded in every mode either way; the hand-rolled twin is graded
   * under isolation by default and in every mode under the opt-in.
   *
   * @param {{name: string}} twin
   * @param {{label: string}} mode
   * @returns {boolean}
   */
  const gradedHere = (twin, mode) =>
    FULL_MATRIX || twin.name === 'the Lit twin' || mode.label === 'cooperative, isolated';

  test('every requirement agrees across all three run modes, for both twins, and the twins agree within each mode', async ({
    browser,
    baseURL,
  }, testInfo) => {
    // Four whole suite runs by default and six under the opt-in, each opening a page
    // per assertion.
    testInfo.setTimeout(FULL_MATRIX ? 600_000 : 300_000);

    // ── ONE BROWSER CONTEXT PER SUITE RUN, AND THE REASON IS MEASURED RATHER THAN
    //    STYLISTIC (2026-08-31) ──
    //
    // This test used the shared `context` fixture and ran every suite in it. That is
    // sixty to a hundred pages opened and closed in ONE context, and a WebKit context
    // does not survive it: measured directly, `withHarnessPage` opened and closed empty
    // harness pages in a single WebKit context at a steady 110ms each up to about the
    // eightieth, and then WENT AWAY ENTIRELY — the next acquisition never returned, and
    // every one after it resolved instantly with nothing. Chromium and Firefox showed no
    // such wall.
    //
    // WHAT THAT LOOKED LIKE FROM HERE WAS A FALSE ACCUSATION AGAINST A WIDGET. The suite
    // run in progress when the context wedged produced unresolved verdicts, and the first
    // assertion below then reported that "the hand-rolled twin|cooperative, isolated
    // reported no carriage at all" — a message about the vanilla twin, for a defect that
    // is entirely the harness's and has nothing to do with any widget.
    //
    // THE OLD ARRANGEMENT WAS ALREADY ONE ASSERTION AWAY FROM THE WALL, which is why this
    // is a fix rather than a workaround. Adding `assertReorderOperation` to
    // `runProtocolSuite` added ONE page per run — four pages across this whole test — and
    // that was enough to take it over. A test that passes because the suite has fourteen
    // assertions and fails when it has fifteen is not testing what it says it tests, and
    // the next assertion anybody adds would have rediscovered this the same way.
    //
    // A fresh context per run costs a browser context creation — tens of milliseconds —
    // and removes the accumulation entirely. It changes NOTHING about what is compared:
    // each run was already independent by construction, the seed and the engine are still
    // passed explicitly, and every assertion below reads the same results it read before.
    // The context is now opened by `runProtocolSuiteInBrowser`.
    const suiteRuns = [];
    for (const twin of TWINS) {
      for (const mode of MODES) {
        if (!gradedHere(twin, mode)) continue;
        suiteRuns.push({ twin, mode });
      }
    }

    /** @type {Map<string, object[]>} `${twin.name}|${mode.label}` → results */
    const graded = new Map();

    // ITS OWN BROWSER, NOT THE WORKER'S (F-99). A suite run that meets a wedged browser is
    // repeated in a fresh one, and a test that recovered on the worker's browser would leave
    // it wedged for the next test on the worker. A browser of its own keeps the wedge inside
    // the test that met it, and starts this long test on a browser with no history.
    const own = await browser.browserType().launch();
    try {
      for (const { twin, mode } of suiteRuns) {
        const { results } = await runProtocolSuiteInBrowser(
          own,
          { baseURL },
          {
            widgetUrl: twin.widgetUrl,
            sidecarUrl: twin.sidecarUrl,
            suggestedTagName: twin.suggestedTagName,
            // First-party, because both twins legitimately use the reserved `webnubs-`
            // prefix. Left at the default they would both fail MODULE-013 identically,
            // which would hold for a reason that has nothing to do with this test.
            thirdParty: false,
            seed: '12345',
            engine: testInfo.project.name,
            ...mode.overrides,
          },
        );
        graded.set(`${twin.name}|${mode.label}`, results);
      }
    } finally {
      await own.close();
    }

    // THE ANTI-VACUITY GATE, BEFORE ANY AGREEMENT IS READ. Both service-carrying
    // requirements report what the run carried, and either will do — CHANNEL-018's
    // assertion grants every declarable service and CHANNEL-009's grants what the
    // module declared, so a widget that declares little is still observed by one of
    // them. Read from whichever REPORTED a carriage rather than from a fixed one: an
    // unresolved verdict carries a sentence instead, and reaching into it for a field
    // would turn a legible failure into a type error.
    const carriageOf = (key) => {
      const results = graded.get(key) ?? [];
      for (const identifier of ['CHANNEL-018', 'CHANNEL-009']) {
        const carried = results.find((entry) => entry.requirementId === identifier)?.detail
          ?.carried;
        if (carried !== undefined && carried !== null) return carried;
      }
      return null;
    };

    for (const twin of TWINS) {
      for (const mode of MODES) {
        if (!gradedHere(twin, mode)) continue;
        const key = `${twin.name}|${mode.label}`;
        const carried = carriageOf(key);

        expect(
          carried,
          `${key} reported no carriage at all, so neither service assertion reached a verdict ` +
            'it could describe. Every comparison below would then be about a run that did not ' +
            'observe the thing it is being compared on.',
        ).not.toBeNull();

        expect(
          { hostMode: carried.hostMode, transport: carried.transport },
          `${key} did not run in the mode it was asked for`,
        ).toEqual({
          hostMode: mode.overrides.hostMode ?? 'cooperative',
          transport: mode.overrides.transport ?? 'same-realm',
        });

        if (mode.overrides.hostMode === 'uncooperative') {
          expect(
            carried.hostileDraws,
            `${key} drew no behaviour from the seeded generator, so the host was never ` +
              'decorated and this run is the reference run compared against itself. That ' +
              'agreement would be a fact about the harness reported as a fact about the widget.',
          ).toBeGreaterThan(0);
        }

        if (mode.overrides.transport === 'isolated') {
          expect(
            carried.portCalls + carried.portNotifications,
            `${key} carried no frame over the port at all, so nothing was actually isolated ` +
              'and the transport comparison below compares one transport with itself.',
          ).toBeGreaterThan(0);
        } else {
          expect(
            carried.portCalls + carried.portNotifications,
            `${key} carried frames over a port, so it is not the same-realm run the isolated ` +
              'run is being compared against',
          ).toBe(0);
        }
      }
    }

    const shapeOf = (results) =>
      results
        // MODULE-006 is excluded here for the reason the twin-equality test argues at
        // length above and pins exactly: it is the one requirement whose SUBJECT is the
        // substrate, so the two twins cannot agree on it without the hand-rolled one
        // acquiring the thing it exists to do without. It is pinned below and excluded
        // here rather than pinned twice. MODULE-028 is the same requirement generalised
        // over every host-provided runtime module, neither twin imports any member other
        // than the substrate, and so it is excluded and pinned on the same terms.
        .filter((entry) => entry.requirementId !== 'MODULE-006')
        .filter((entry) => entry.requirementId !== 'MODULE-028')
        .map((entry) => ({ requirementId: entry.requirementId, outcome: entry.outcome }));

    // 1 AND 2. EACH TWIN AGAINST ITSELF, ACROSS THE MODES, MERGED BY THE PUBLISHED
    // RULE. The merge is the subject rather than a convenience: a `fail` produced BY THE
    // MERGE — as opposed to one either run reported on its own — is precisely the
    // finding CHANNEL-021 and CHANNEL-020 exist to produce.
    for (const twin of TWINS) {
      const reference = graded.get(`${twin.name}|cooperative, same realm`);
      if (reference === undefined) continue;

      for (const mode of MODES.slice(1)) {
        const second = graded.get(`${twin.name}|${mode.label}`);
        if (second === undefined) continue;
        const merged = mergeAcrossRuns([
          { label: 'cooperative, same realm', results: reference },
          { label: mode.label, results: second },
        ]);

        expect(
          merged.filter((entry) => entry.outcome === 'fail').map((entry) => entry.requirementId),
          `${twin.name} reached a different verdict under "${mode.label}" than under the ` +
            'reference run. Under the published merge rule that is only reachable when one ' +
            "run passed and the other failed, so this widget's satisfaction of a requirement " +
            'depended on the host answering or on which transport carried the call.',
        ).toEqual([]);

        // AND THE AGREEMENT MUST NOT BE AN AGREEMENT ABOUT NOTHING. Two runs that both
        // reported `cantTell` for everything merge to `cantTell` for everything and
        // produce no failure at all, which is the failure mode a whole-set comparison is
        // most exposed to.
        expect(
          merged.filter((entry) => entry.outcome === 'pass').length,
          `${twin.name} and its "${mode.label}" run agree, and they agree on a pair of runs ` +
            'in which almost nothing was determined',
        ).toBeGreaterThanOrEqual(10);
      }
    }

    // 3. THE TWO TWINS AGAINST EACH OTHER, WITHIN EVERY MODE. This is the one that would
    // be easiest to omit. A substrate that quietly became mandatory would show up here
    // and nowhere else: the Lit twin and the hand-rolled twin can agree perfectly under
    // a cooperative same-realm host and diverge the moment a call has to cross a port,
    // because that is where a substrate's conveniences stop being free.
    let twinModesCompared = 0;
    for (const mode of MODES) {
      const lit = graded.get(`${TWINS[0].name}|${mode.label}`);
      const vanilla = graded.get(`${TWINS[1].name}|${mode.label}`);
      if (lit === undefined || vanilla === undefined) continue;
      twinModesCompared += 1;

      expect(
        shapeOf(vanilla),
        `the hand-rolled twin and the substrate twin reached different verdicts under ` +
          `"${mode.label}". Either the substrate satisfies a requirement the specification ` +
          'does not require of a widget — so this suite has been grading an implementation — ' +
          'or the specification is under-specified in a way only the substrate happened to ' +
          'resolve. Both are findings.',
      ).toEqual(shapeOf(lit));

      // The pinned exception, checked in every mode rather than only in the one the
      // twin-equality test covers. A substrate count that changed under isolation would
      // be a real finding and a bare exclusion would swallow it.
      expect(
        {
          lit: lit.find((entry) => entry.requirementId === 'MODULE-006')?.outcome,
          vanilla: vanilla.find((entry) => entry.requirementId === 'MODULE-006')?.outcome,
        },
        `MODULE-006's pinned pair moved under "${mode.label}". A \`pass\` from the vanilla ` +
          'twin means it acquired a substrate; a `cantTell` from the Lit twin means the ' +
          'substrate stopped publishing what this requirement is counted from.',
      ).toEqual({ lit: 'pass', vanilla: 'cantTell' });

      expect(
        {
          lit: lit.find((entry) => entry.requirementId === 'MODULE-028')?.outcome,
          vanilla: vanilla.find((entry) => entry.requirementId === 'MODULE-028')?.outcome,
        },
        `MODULE-028's pinned pair moved under "${mode.label}", or stopped agreeing with ` +
          "MODULE-006's. The generalised count reaches the same registries as the substrate " +
          'count on these two fixtures, because neither imports any other member of the set.',
      ).toEqual({ lit: 'pass', vanilla: 'cantTell' });
    }

    // THE GATE MUST NOT BE ABLE TO EMPTY THE THIRD RELATION. A `gradedHere` that
    // drifted — or an opt-in that stopped selecting anything — would skip every twin
    // comparison above and leave a green test that checked the one thing it was written
    // for zero times. The floor is one mode by default and all three under the opt-in.
    expect(
      twinModesCompared,
      'the two twins were never compared against each other in any mode, so the relation ' +
        'this test exists for was not checked at all',
    ).toBe(FULL_MATRIX ? MODES.length : 1);
  });
});

test.describe("the suite's own host is held to the obligations the specification puts on a host", () => {
  // WHY THESE ARE SELF-TESTS AND NOT ASSERTIONS, WHICH IS THE WHOLE REASON THIS BLOCK
  // EXISTS RATHER THAN A FOURTH FILE UNDER src/assertions/.
  //
  // CHANNEL-010, CHANNEL-011 and CHANNEL-012 are obligations on a HOST. This suite grades
  // WIDGETS. A host requirement graded as a widget verdict would put an entry in a
  // widget's results file keyed to a claim that widget never made — a registry reading
  // the JSON would see "CHANNEL-011: pass" beside a widget that has no host in it, and
  // the identifier would be joined to nothing. That is the same defect as a verdict keyed
  // to a requirement the specification does not define, reached from the other side.
  //
  // The obligations are still normative and they still matter: they are what a viewer in
  // a later phase has to satisfy, and they are what makes CHANNEL-009's obligation on the
  // widget observable rather than a promise. So they are checked HERE, against the host
  // this package ships, which is the one host this package is responsible for.
  //
  // DRIVEN IN NODE RATHER THAN IN A PAGE, and the exception is narrow: `connect` and
  // `invoke` are pure functions of their arguments — no document, no element, no
  // registry — so a browser would add a page boundary and observe nothing extra. Every
  // other case in this file reaches the host the way a widget does, over HTTP, and must
  // keep doing so.

  test('CHANNEL-010 — the grant carries every declarable name, and the undeclared ones throw by name', async () => {
    const host = createMinimalHost();
    const grant = await host.connect({
      capabilities: ['readState'],
      widgetName: 'webnubs-under-test',
    });

    // EVERY DECLARABLE NAME IS PRESENT, and the omitted-property alternative is the
    // thing this requirement rules out: a missing property gives the widget author a
    // TypeError about calling `undefined`, which names nothing and fixes nothing.
    expect(Object.keys(grant).sort()).toEqual([...DECLARABLE_SERVICES].sort());
    for (const name of DECLARABLE_SERVICES) {
      expect(typeof grant[name], `the grant's ${name} is not callable`).toBe('function');
    }

    // Frozen as an honesty boundary and not a security one — the widget and the grant
    // share a realm — so what this checks is that a widget cannot quietly patch a
    // thrower out of its own grant and then claim conformance.
    expect(Object.isFrozen(grant)).toBe(true);

    let thrown;
    try {
      grant.announce('this was never declared');
    } catch (error) {
      thrown = error;
    }
    expect(
      thrown,
      'an undeclared name on the grant returned instead of throwing. This is the ONE throw in ' +
        'the whole service surface, and it is a throw because an undeclared call is a ' +
        'programming mistake discoverable before the widget is ever installed.',
    ).toBeInstanceOf(Error);

    // Three facts, because the message is the mechanism: the service, the widget, and
    // the declaration that would permit the call.
    expect(thrown.message, 'the throw does not name the service').toContain('announce');
    expect(thrown.message, 'the throw does not name the widget').toContain('webnubs-under-test');
    expect(thrown.message, 'the throw does not name the corrective declaration').toContain(
      'capabilities',
    );

    // The adjacency half: a declared name resolves to the real service, so the
    // attenuation discriminates rather than refuses.
    await expect(grant.readState({ contentInstanceId: 'a', widgetId: 'b' })).resolves.toEqual({
      ok: true,
      found: false,
      value: undefined,
    });
  });

  test('CHANNEL-011 — invoke refuses an undeclared name on the wire, independently of any grant', async () => {
    const host = createMinimalHost();

    // NO GRANT IS BUILT AT ALL BEFORE THIS CALL, WHICH IS THE POINT OF THE REQUIREMENT.
    // The grant is client-side, and a hand-rolled widget — the widget this project
    // exists to make possible — may never construct one. A host that enforced
    // capabilities only through the object it handed out would enforce nothing against
    // precisely the implementer whose independence is the point.
    const refused = host.invoke('writeState', [{ contentInstanceId: 'a', widgetId: 'b' }, 1], {
      declared: ['readState'],
    });

    // A RETURNED VALUE AND NEVER A MARSHALLED ERROR. An `Error` does not survive
    // structured clone with its subclass or its own `code` intact, so a refusal sent as
    // one arrives as something the widget cannot reliably read — and only under
    // isolation, so a widget developed against a same-realm host would never see it.
    expect(refused).toEqual({ ok: false, code: 'refused' });
    expect(refused).not.toBeInstanceOf(Error);

    // The refusal is recorded, because a host that refused silently would give a widget
    // author nothing to find.
    expect(host.records.refusals.map((entry) => entry.service)).toEqual(['writeState']);
    expect(host.records.refusals[0].reason).toBe('not-declared-by-this-widget');

    // A NAME FROM OUTSIDE THE CLOSED SET IS AN ORDINARY MISS AND REACHES NOTHING, which
    // is the ordering property rather than a second case: the membership check runs
    // BEFORE the name is used to index anything, so `__proto__` and `constructor` — both
    // of which resolve to something callable on almost any object — never become
    // functions.
    for (const hostile of ['__proto__', 'constructor', 'toString']) {
      expect(host.invoke(hostile, [], { declared: [...DECLARABLE_SERVICES] })).toEqual({
        ok: false,
        code: 'refused',
      });
    }

    // The adjacency half again: a declared call still reaches its service, so the
    // refusal discriminates rather than refusing everything.
    await expect(
      host.invoke('readState', [{ contentInstanceId: 'a', widgetId: 'b' }], {
        declared: ['readState'],
      }),
    ).resolves.toEqual({ ok: true, found: false, value: undefined });
  });

  test('CHANNEL-012 — a host grants every declarable service the widget declares, with no negotiation', async () => {
    const host = createMinimalHost();

    // The full declaration, granted whole. A declaration is a CEILING and never a floor:
    // there is no partial grant and no capability negotiation, because all six services
    // are mandatory and a host that has them cannot decline to provide one. What a
    // widget must handle is service FAILURE; what it must not be made to handle is
    // service ABSENCE, which is a combinatorial problem it would have to solve for every
    // subset.
    const grant = await host.connect({ capabilities: [...DECLARABLE_SERVICES] });
    const real = host.services;
    for (const name of DECLARABLE_SERVICES) {
      expect(grant[name], `the host withheld ${name} from a widget that declared it`).toBe(
        real[name],
      );
    }

    // The revision announced during discovery is the specification's own, so the
    // handshake and a conformance claim are denominated in the same units.
    expect(HOST_REVISION).toMatch(/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?$/);

    // And a declaration naming something outside the closed set is refused rather than
    // ignored, because a declaration nobody reads is an audit record that lies.
    await expect(host.connect({ capabilities: ['teleport'] })).rejects.toThrow(/teleport/);
  });

  test('CHANNEL-022 — the merge rule is applied to whole result sets by the path the command line takes', async ({
    browser,
    baseURL,
  }, testInfo) => {
    // NO LONGER A SKIP. The placeholder this replaces named the double-run work as its owner and
    // said what would land here: the merge table from `spec/protocol/10-host-channel.md`
    // §5 driven end to end rather than only as a unit, and the seed obligation in both
    // directions. Both are below.
    //
    // WHY IT IS DRIVEN THROUGH A REAL RUN AND NOT ONLY THROUGH HAND-BUILT ARRAYS. The
    // rows themselves are asserted directly in test/merge-runs.test.js, one per row,
    // where they belong. What that file cannot check is that the rule is reached by the
    // path a report actually travels: a fold that was correct and unreachable would
    // satisfy every unit assertion in this package and change no verdict anywhere.
    testInfo.setTimeout(120_000);
    // Its own browser, for the reason the run-mode matrix gives (F-99).
    const own = await browser.browserType().launch();
    try {
      const graded = async (overrides) =>
        (
          await runProtocolSuiteInBrowser(
            own,
            { baseURL },
            {
              widgetUrl: REFERENCE_LIT,
              sidecarUrl: REFERENCE_LIT_SIDECAR,
              suggestedTagName: REFERENCE_LIT_TAG,
              thirdParty: false,
              seed: '12345',
              engine: testInfo.project.name,
              ...overrides,
            },
          )
        ).results;

      const cooperative = await graded({});

      // EVERY ROW OF THE TABLE, THROUGH A REAL RESULT SET. One requirement's outcome in
      // each of two whole runs is substituted for each row, so what is being folded is a
      // result set the suite produced and not a two-element array a test author wrote.
      const substitute = (results, outcome) =>
        results.map((entry) =>
          entry.requirementId === 'CHANNEL-009' ? { ...entry, outcome } : entry,
        );

      for (const row of RUN_MERGE_RULE) {
        const [reference, other] = row.pair;
        const merged = mergeAcrossRuns([
          { label: 'a cooperative host', results: substitute(cooperative, reference) },
          { label: 'an uncooperative host', results: substitute(cooperative, other) },
        ]);
        const entry = merged.find((result) => result.requirementId === 'CHANNEL-009');
        expect(
          entry.outcome,
          `${reference} beside ${other} must merge to ${row.merged}: ${row.why}`,
        ).toBe(row.merged);
      }

      // THE SECOND RUN IS REAL. Everything above substitutes outcomes to reach rows a
      // conformant widget never produces; this is the run the command line makes under
      // `--hostile`, and its verdicts are whatever they are.
      //
      // ONLY THE UNCOOPERATIVE COMPARISON IS MADE HERE, AND THE ISOLATED ONE IS NOT,
      // BECAUSE THE RUN-MODE MATRIX ABOVE ALREADY MAKES IT ON EVERY BUILD. A third whole
      // suite run repeated here would buy a duplicate and cost the slowest engine several
      // seconds on every build — and this file's own standard is that a check people stop
      // running is worth less than a check that is quick enough to keep.
      const uncooperative = await graded({ hostMode: 'uncooperative' });

      const merged = mergeAcrossRuns([
        { label: 'a cooperative host, same realm', results: cooperative },
        { label: 'an uncooperative host', results: uncooperative },
      ]);

      // NOTHING WAS LOST IN THE FOLD. Three runs over one identifier set must merge to
      // that set exactly: a merge that dropped a requirement would produce a shorter
      // report that still looked complete.
      expect(merged.map((entry) => entry.requirementId).sort()).toEqual(
        cooperative.map((entry) => entry.requirementId).sort(),
      );
      expect(
        merged.filter((entry) => entry.outcome === 'fail'),
        'a reference twin failed a requirement once the two runs were merged, so its ' +
          'satisfaction of that requirement depended on the host answering. That is the finding ' +
          'CHANNEL-021 exists to produce and it belongs to this phase.',
      ).toEqual([]);

      // THE SEED OBLIGATION, BOTH HALVES. Accepting a seed is worthless if the same seed
      // does not reproduce the same run, and `test/seed.test.js` proves that of the
      // derivation while this proves it of a whole graded run.
      const repeated = await graded({ hostMode: 'uncooperative' });
      expect(
        repeated.map((entry) => ({ requirementId: entry.requirementId, outcome: entry.outcome })),
        'two uncooperative runs on one seed reached different verdicts, so the seed a report ' +
          'prints does not reproduce the run it describes — which makes every failure it ' +
          'reports unactionable.',
      ).toEqual(
        uncooperative.map((entry) => ({
          requirementId: entry.requirementId,
          outcome: entry.outcome,
        })),
      );
    } finally {
      await own.close();
    }
  });
});

test.describe('the suite proves its own message port before it grades anything', () => {
  // THE PREFLIGHT IS NOT AN ASSERTION AND THIS IS NOT A CONFORMANCE TEST. It runs
  // here, in all three engines, because that is the only place the claim it makes
  // can be checked: "a real message port round-trips in this browser" is a fact
  // about an engine, and the engines are the thing this file already opens.
  //
  // WHAT IT BUYS. A port whose queue was never enabled queues every message forever
  // with no error anywhere, so every host-services call over the isolated transport
  // times out at once — which is bit-for-bit the never-resolving signature the
  // uncooperative host of CHANNEL-022 exists to produce. The double run would then
  // AGREE, because the suite would be broken in the way the widget is being tested
  // for, and nothing in the output would look wrong. This is the only thing in the
  // system that can tell a suite bug from a widget bug in that case.

  test('a real message port round-trips in this engine, and AbortSignal.any exists', async ({
    browser,
  }) => {
    // Its own context, because the preflight owns the page it opens and closes it
    // again; handing it the shared fixture context would be fine today and would
    // couple this check to a fixture whose lifetime it does not control.
    const context = await browser.newContext();
    try {
      const report = await assertPortTransportRoundTrips(context);

      expect(
        report.reason,
        'the suite could not round-trip a frame over a real MessagePort in this engine. Until ' +
          'that works, every channel verdict is a statement about the suite rather than about ' +
          'a widget.',
      ).toBeNull();
      expect(report.roundTripped).toBe(true);
      expect(report.abortSignalAny).toBe(true);
      expect(report.ok).toBe(true);
    } finally {
      await context.close();
    }
  });

  test('the port preflight reports a plain result and never a conformance verdict', async ({
    browser,
  }) => {
    // THE SHAPE IS THE CONTRACT, AND IT IS CHECKED RATHER THAN DOCUMENTED. A failure
    // here is an environment fault that must exit with the environment code; the
    // moment it carries a `requirementId` and an `outcome`, some consumer merges it
    // into a results file and a broken suite becomes a widget's failing verdict.
    const context = await browser.newContext();
    try {
      const report = await assertPortTransportRoundTrips(context);
      expect(Object.keys(report).sort()).toEqual([
        'abortSignalAny',
        'ok',
        'reason',
        'roundTripped',
      ]);
      expect(OUTCOMES).not.toContain(report.outcome);
    } finally {
      await context.close();
    }
  });
});

test.describe('the isolated frame declares its own map, and the substrate resolves in it', () => {
  // WHY THIS IS A BROWSER TEST AND NOT A STRING COMPARISON. That the frame's import
  // map is byte-identical to the outer page's is asserted from source elsewhere, and
  // it is the wrong claim on its own: an import map applies only to the document that
  // declared it, so the question a widget actually asks is whether a bare specifier
  // resolves INSIDE THE FRAME. Nothing short of a real document in a real engine
  // answers that.
  //
  // BOTH ENTRY POINTS, AND THE SECOND IS THE ONE WORTH HAVING. A map that carried
  // `@webnubs/widget-base` and not `@webnubs/widget-base/lit` would fail only for the
  // widget that used the other one, and only at runtime, in a browser — so the Lit
  // twin would fail and the vanilla twin would pass, and the difference would look
  // like a defect in the twin rather than a missing line of configuration.

  test('a bare @webnubs/widget-base and @webnubs/widget-base/lit both resolve inside the frame', async ({
    page,
  }) => {
    await page.goto(FRAME_PATH);

    const resolved = await page.evaluate(async () => {
      const report = {};
      for (const specifier of ['@webnubs/widget-base', '@webnubs/widget-base/lit', 'lit']) {
        try {
          const namespace = await import(specifier);
          report[specifier] = { exports: Object.keys(namespace).sort() };
        } catch (error) {
          report[specifier] = { failed: String(error && error.message) };
        }
      }
      // The frame booted its agent, which is what makes this document the isolated
      // frame rather than a page that merely happens to carry the same map.
      report.agentInstalled = window.__webnubsFrame?.agentInstalled ?? false;
      report.bootError = window.__webnubsFrame?.bootError ?? null;
      return report;
    });

    expect(resolved.bootError).toBeNull();
    expect(resolved.agentInstalled).toBe(true);

    expect(
      resolved['@webnubs/widget-base'].failed,
      'the substrate main entry did not resolve inside the frame document',
    ).toBeUndefined();
    expect(resolved['@webnubs/widget-base'].exports).toContain('connectHost');

    expect(
      resolved['@webnubs/widget-base/lit'].failed,
      'the substrate Lit entry did not resolve inside the frame document. A map that covers ' +
        'one entry point and not the other fails only for the widget that used the other.',
    ).toBeUndefined();
    expect(resolved['@webnubs/widget-base/lit'].exports).toContain('WebNubsElement');

    // Lit itself, because the frame's map is the same map and a widget under
    // isolation loads its framework through it too.
    expect(resolved.lit.failed).toBeUndefined();
    expect(resolved.lit.exports).toContain('LitElement');
  });
});

test.describe('harness resilience — a widget that disturbs the harness is graded, not fatal', () => {
  // These four are a class of control rather than four checks of four requirements.
  // The subject is not any one requirement; it is the property that a widget which
  // disturbs the harness's own instrumentation during its own evaluation gets a
  // verdict on every requirement rather than ending the run. Before the guards these
  // tests exist to hold in place, two of them did not report a wrong outcome — they
  // terminated the worker with an uncaught `page.evaluate` rejection.

  test('MODULE-011 — the harness-clobbering control is well-formed', async ({ context }) => {
    // The isolation control, and it runs first for the same reason the throwing-focus
    // one does: a negative control is only evidence about the thing it violates if
    // everything else about it is sound. This path reads the module namespace and
    // never the harness global, so it passes both before and after the guards — which
    // is what makes the failures below attributable to the recorder readback rather
    // than to a broken fixture.
    expectOutcome(await assertExportShape(context, HARNESS_CLOBBERING), 'pass');
  });

  test('MODULE-010 — a widget that clobbers the harness recorder is reported, not crashed on', async ({
    context,
  }) => {
    const graded = await assertNoSelfRegistration(context, HARNESS_CLOBBERING);
    // `cantTell` and not `pass`: the recorder was armed and empty immediately before
    // the import and unreadable immediately after, so whether this module registered
    // anything was never observed. A `pass` would exonerate the widget precisely to
    // the extent that it disabled the observation. `fail` would be wrong
    // too — no requirement in the specification forbids writing to the harness's own
    // global, so a fail would be keyed to a violation nobody saw.
    expectOutcome(graded, 'cantTell');
    expect(graded.requirementId).toBe('MODULE-010');
    expect(String(graded.detail).length).toBeGreaterThan(0);
    // The thing that broke has to be named. "Something went wrong" sends a developer
    // looking; naming the recorder sends them to the side effect.
    expect(String(graded.detail)).toContain('recorder');
  });

  test('STANDALONE-009 — the same widget is graded on the standalone path too', async ({
    context,
  }) => {
    // The same readback, reached through a different assertion in a different file.
    // Guarding one call site and not the others is how this defect survived the
    // first fix, so the control covers more than one of them.
    const graded = await assertMainModuleDoesNotRegister(context, {
      mainUrl: HARNESS_CLOBBERING,
    });
    expectOutcome(graded, 'cantTell');
    expect(graded.requirementId).toBe('STANDALONE-009');
  });

  test('MODULE-020 — a destroyed mount point is a mount failure, not a crash', async ({
    context,
  }) => {
    // Already guarded by the catch-all, and it must stay `cantTell` rather than drift to
    // `pass`: the mount genuinely failed, because the harness mount point is reached
    // through the global this fixture destroyed, and nothing about how the root was
    // attached was ever observed.
    expectOutcome(await assertOpenShadowRoot(context, HARNESS_CLOBBERING), 'cantTell');
  });
});

test.describe('harness instrumentation — the forged-recorder vector and the record that leaves the page', () => {
  test('MODULE-011 — the forged-recorder vector is well-formed and its export shape passes', async ({
    context,
  }) => {
    // The isolation control, and it runs before the two failures below for the reason
    // every isolation control in this file runs first: a negative control is only
    // evidence about the thing it violates if everything else about it is sound. This
    // path reads the module namespace and never the registry recorder, so it passes
    // both before and after the streaming change — which is what makes the failures
    // below attributable to the registration and the truncation alone.
    expectOutcome(await assertExportShape(context, FORGED_RECORDER), 'pass');
  });

  test('MODULE-010 — the forged-recorder vector is failed, not exonerated by the array it emptied', async ({
    context,
  }) => {
    // A registration that happened cannot be erased. The record left the page at the
    // moment of the call, so truncating the page-side array afterwards destroys a
    // cross-check and not the evidence. CONFORM-008 obliges `fail` once a violation
    // has been observed, and `pass` here is what the earlier finding recorded.
    const forged = await assertNoSelfRegistration(context, FORGED_RECORDER);
    expectOutcome(forged, 'fail');
    expect(forged.requirementId).toBe('MODULE-010');
    // The detail names the element. "A registration was recorded" sends a developer
    // looking; the name sends them to the line.
    expect(String(forged.detail)).toContain('webnubs-forged-recorder');
  });

  test('STANDALONE-009 — the forged-recorder vector is failed on the standalone path too', async ({
    context,
  }) => {
    // The same streamed record, reached through a different assertion in a different
    // file. Guarding one call site and not the others is how this class of defect
    // survived three rounds, so the control covers more than one of them.
    const forged = await assertMainModuleDoesNotRegister(context, { mainUrl: FORGED_RECORDER });
    expectOutcome(forged, 'fail');
    expect(forged.requirementId).toBe('STANDALONE-009');
    expect(String(forged.detail)).toContain('webnubs-forged-recorder');
  });

  test('the forged-recorder vector cannot reach an unwrapped registry primitive on the harness', async ({
    context,
  }) => {
    // ASSERTED BEHAVIOURALLY FROM A HARNESS PAGE RATHER THAN BY GREPPING THE SOURCE.
    // The instrumentation is a template string assembled at request time, so what the
    // source contains and what the page has are two different questions, and only the
    // second one matters. The harness used to publish the unwrapped `define` beside
    // the wrapped one; nothing in this package read it, and its only effect was to
    // hand the party being graded a registration path that is never recorded.
    // The identifier is what the wrapper needs to build a `cantTell` if it cannot open
    // the page at all, and this probe supports MODULE-010's evidence chain, so that is
    // the honest one to name. A page-acquisition fault here returns a result object
    // instead of the probe's answer, and every expectation below then fails loudly
    // against `undefined` — which is the right outcome for a control that could not
    // run, and is not something a probe should paper over.
    const seen = await withHarnessPage(context, 'MODULE-010', (page) =>
      page.evaluate(() => {
        const harness = window.__webnubs;
        return {
          present: Boolean(harness),
          keys: harness ? Object.keys(harness) : [],
          unwrapped: harness ? typeof harness.nativeDefine : 'no harness',
        };
      }),
    );

    expect(seen.present, 'the harness page installed no instrumentation at all').toBe(true);
    expect(
      seen.keys.length,
      'the harness object is empty; the scan proves nothing',
    ).toBeGreaterThan(0);
    expect(
      seen.unwrapped,
      'the harness still publishes an unwrapped registry primitive to the page under test',
    ).toBe('undefined');
  });

  test("the forged-recorder vector's own trick fails against the registration count, which is closure-private", async ({
    context,
  }) => {
    // The counter is the cross-check the page cannot forge: it lives in the closure of
    // the blocking script that wrapped the registry, and the only route to it is a
    // getter. An accessor defined with `Object.defineProperty` and no setter is not
    // writable and not configurable, so an assignment either throws or is discarded —
    // and either way the value that comes back is the one the wrapper recorded.
    const observed = await withHarnessPage(context, 'MODULE-010', (page) =>
      page.evaluate(() => {
        const harness = window.__webnubs;
        const before = harness.defineCount;
        let assignmentThrew = false;
        try {
          harness.defineCount = 4242;
        } catch {
          assignmentThrew = true;
        }
        let redefineThrew = false;
        try {
          Object.defineProperty(harness, 'defineCount', { value: 4242 });
        } catch {
          redefineThrew = true;
        }
        return { before, after: harness.defineCount, assignmentThrew, redefineThrew };
      }),
    );

    expect(typeof observed.before, 'the harness exposes no registration count').toBe('number');
    expect(observed.after, 'the registration count was writable from the page').toBe(
      observed.before,
    );
    expect(observed.redefineThrew, 'the registration count accessor was reconfigurable').toBe(true);
  });
});

test.describe('harness instrumentation — a page that destroys itself after registering', () => {
  // The block beside the forged-recorder one above, and the reason it is beside it
  // rather than anywhere else: both fixtures commit the same MODULE-010 violation
  // and then remove something the harness was going to look at. One removes the
  // cross-check, which is a rewrite; this one removes the whole execution context,
  // which is a fault. The record left the page before either happened, so the two
  // are owed the same verdict — and until the settling-failure branch of
  // `readRegisteredNames` stopped substituting an empty list for the record it was
  // already holding, they did not get it.

  test('MODULE-011 — the reloading control is well-formed and its export shape passes', async ({
    context,
  }) => {
    // The isolation control, and it runs first for the reason every isolation control
    // in this file runs first: a negative control is only evidence about the thing it
    // violates if everything else about it is sound. This path reads the module
    // namespace and never the registration record, so it is green before and after
    // the fix — which is also the behavioural proof that the module genuinely loaded
    // and therefore genuinely registered, rather than having failed somewhere earlier
    // for a reason that would make the failures below unattributable.
    expectOutcome(await assertExportShape(context, RELOADING), 'pass');
  });

  test('MODULE-010 — a registration survives the page destroying its own execution context', async ({
    context,
  }) => {
    const graded = await assertNoSelfRegistration(context, RELOADING);

    // `fail`, and explicitly NOT `cantTell`. Those are two different failures of this
    // control and a future reader is entitled to a message that says which occurred:
    // `pass` would mean the record was lost and the empty list was believed, while
    // `cantTell` is the defect this control exists to hold down — the harness
    // discarding, on a later fault, a violation it had already watched happen and was
    // still holding on its own side of the page boundary.
    expect(
      graded.outcome,
      'MODULE-010 was reported as not-determined for a registration the harness had already ' +
        `received in Node before the page went away: ${JSON.stringify(graded.detail)}`,
    ).not.toBe('cantTell');
    expectOutcome(graded, 'fail');
    expect(graded.requirementId).toBe('MODULE-010');
    // The detail names the element. "A registration was recorded" sends a developer
    // looking; the name sends them to the line.
    expect(String(graded.detail)).toContain('webnubs-reloading');
  });

  test('STANDALONE-009 — the reloading control is failed on the standalone path too', async ({
    context,
  }) => {
    // The same streamed record, reached through a different assertion in a different
    // file. Guarding one consumer and not the others is how this class of defect
    // survived five rounds, so the control covers both.
    const graded = await assertMainModuleDoesNotRegister(context, { mainUrl: RELOADING });
    expect(
      graded.outcome,
      'STANDALONE-009 was reported as not-determined for a registration the harness had ' +
        `already received in Node before the page went away: ${JSON.stringify(graded.detail)}`,
    ).not.toBe('cantTell');
    expectOutcome(graded, 'fail');
    expect(graded.requirementId).toBe('STANDALONE-009');
    expect(String(graded.detail)).toContain('webnubs-reloading');
  });

  test('the adjacency control: a conformant main module still passes MODULE-010', async ({
    context,
  }) => {
    // In this block rather than in a distant file, so a blunt fix — one that treats
    // every harness fault as evidence of a registration — fails here, next to the
    // change that caused it, instead of somewhere a later reader has to go looking.
    expectOutcome(await assertNoSelfRegistration(context, BUILD_A), 'pass');
  });
});

test.describe('the reporter says which requirement failed', () => {
  test('a failure line leads with the requirement identifier', async ({ context }) => {
    // Driven by a real failing assertion rather than a hand-written result object,
    // so this checks the path a developer actually sees. A synthetic result would
    // pass even if no assertion could ever produce one.
    const violating = await assertNoSelfRegistration(context, SIDECAR_A);
    const summary = formatSummary([violating]);

    const failureLine = summary
      .split('\n')
      .find((line) => line.startsWith(violating.requirementId));

    expect(failureLine, `no line began with ${violating.requirementId}:\n${summary}`).toBeDefined();
    // First token, unindented. That is the whole design: a developer reading the
    // line learns which paragraph of the specification to open before they have
    // read anything else on it.
    expect(failureLine.split(/\s+/)[0]).toBe(violating.requirementId);
    expect(failureLine).toContain(SUGGESTED_TAG_NAME);
    expect(exitCodeFor([violating])).toBe(1);
  });

  test('a requirement that fails on one engine only fails overall, and names the engine', () => {
    // The browser-support claim is all three engines. Reporting the majority verdict
    // would narrow it without saying so.
    const merged = mergeAcrossEngines([
      { engine: 'chromium', results: [{ requirementId: 'MODULE-020', outcome: 'pass' }] },
      { engine: 'firefox', results: [{ requirementId: 'MODULE-020', outcome: 'pass' }] },
      {
        engine: 'webkit',
        results: [{ requirementId: 'MODULE-020', outcome: 'fail', detail: 'no root' }],
      },
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0].outcome).toBe('fail');
    expect(merged[0].detail.webkit).toContain('no root');
    expect(merged[0].detail.chromium).toContain('pass');
  });

  test('two results for one requirement in one engine is an error, not a silent overwrite', () => {
    // The shapes are the ones `assertFocusContract` and `assertFocusDeclines`
    // genuinely produced against the lying-focus fixture before this plan: a
    // fail first, a pass second, both keyed alike, both in one engine's array.
    // The merge wrote them into a map keyed by requirement identifier, so the
    // pass replaced the fail with no error, no warning, and exit code 0.
    const collided = [
      {
        engine: 'chromium',
        results: [
          { requirementId: 'FOCUS-002', outcome: 'fail', detail: 'moved focus and returned false' },
          { requirementId: 'FOCUS-002', outcome: 'pass', detail: 'a conformant decline' },
        ],
      },
    ];

    let thrown;
    try {
      mergeAcrossEngines(collided);
    } catch (error) {
      thrown = error;
    }

    expect(
      thrown,
      'mergeAcrossEngines returned instead of throwing, which means it discarded one of the ' +
        'two results it was given. A merge step must not be able to lose a finding.',
    ).toBeInstanceOf(Error);
    // The message has to carry the evidence that would otherwise be lost, or the
    // throw trades a silent wrong answer for a loud useless one.
    expect(thrown.message).toContain('FOCUS-002');
    expect(thrown.message).toContain('chromium');
    expect(thrown.message).toContain('fail');
    expect(thrown.message).toContain('pass');
  });

  test('a result that could not be determined does not fail the run and is not a pass', () => {
    const undetermined = [
      { requirementId: 'MODULE-017', outcome: 'cantTell', detail: 'one build' },
    ];
    expect(exitCodeFor(undetermined)).toBe(0);
    const summary = formatSummary(undetermined);
    expect(summary).toContain('NOT DETERMINED');
    expect(summary).toContain('0 pass, 0 fail, 1 not determined');
  });
});

test.describe('telemetry — the representation of an attempt whose score is not derivable', () => {
  // FOUR ARMS OF ONE EXPERIMENT. Every case below reads the SAME three results from the SAME
  // assertion, and what varies between them is only the widget. That is what makes a `pass`
  // here a fact about the widget rather than a fact about the assertion — the anti-vacuity
  // discipline the channel controls set, applied to a tier whose whole subject is what a
  // widget chose to say.

  /**
   * Read the triple by identifier rather than by position.
   *
   * The assertion documents its order and this file does not rely on it: an ordering bug
   * would otherwise surface as three unrelated verdict failures in every case at once, which
   * is the least informative way it could possibly be reported.
   *
   * @param {object[]} results
   * @returns {Record<string, object>}
   */
  function byIdentifier(results) {
    expect(Array.isArray(results), 'assertUnscoredResult must always return an array').toBe(true);
    expect(results).toHaveLength(3);
    for (const entry of results) expectOutcome(entry, entry.outcome);
    const keyed = Object.fromEntries(results.map((entry) => [entry.requirementId, entry]));
    expect(Object.keys(keyed).sort()).toEqual(['TELEMETRY-036', 'TELEMETRY-037', 'TELEMETRY-038']);
    return keyed;
  }

  test('the conformant control is conformant everywhere, so its telemetry verdicts stand alone', async ({
    context,
  }) => {
    // The isolation control, and it runs first for the reason every isolation control in this
    // file runs first: a telemetry verdict about a widget that had also got its handshake or
    // its declaration wrong would be evidence about neither.
    expectOutcome(await assertExportShape(context, UNSCORED_RESULT), 'pass');
    expectOutcome(await assertOpenShadowRoot(context, UNSCORED_RESULT), 'pass');
    expectOutcome(await assertCapabilityDeclaration(context, UNSCORED_RESULT), 'pass');
    expectOutcome(await assertDiscoveryHandshake(context, UNSCORED_RESULT), 'pass');
    expectOutcome(await assertCallsOnlyDeclaredServices(context, UNSCORED_RESULT), 'pass');
    expectOutcome(await assertPayloadsSurviveTransport(context, UNSCORED_RESULT), 'pass');
  });

  test('a leaf that waits for content is graded on its content when the operator supplies a configuration', async ({
    context,
  }) => {
    const unconfigured = byIdentifier(await assertUnscoredResult(context, CONFIGURED_ONLY));
    expect(
      unconfigured['TELEMETRY-036'].outcome,
      'with no configuration the widget renders no control, so nothing was emitted to grade',
    ).toBe('cantTell');

    const configured = byIdentifier(
      await assertUnscoredResult(context, CONFIGURED_ONLY, { config: { label: 'Answer' } }),
    );
    expect(configured['TELEMETRY-036'].outcome).toBe('pass');
    expect(configured['TELEMETRY-037'].outcome).toBe('pass');
    expect(configured['TELEMETRY-038'].outcome).toBe('pass');
  });

  test('a widget that ends an unscorable attempt correctly passes all three', async ({
    context,
  }) => {
    const graded = byIdentifier(await assertUnscoredResult(context, UNSCORED_RESULT));

    expect(graded['TELEMETRY-036'].outcome).toBe('pass');
    expect(graded['TELEMETRY-037'].outcome).toBe('pass');
    expect(graded['TELEMETRY-038'].outcome).toBe('pass');
  });

  test('TELEMETRY-036 — negative control: a completion flag in the payload is reported by name', async ({
    context,
  }) => {
    const graded = byIdentifier(await assertUnscoredResult(context, UNSCORED_PAYLOAD));

    expect(graded['TELEMETRY-036'].outcome).toBe('fail');
    // THE MESSAGE SHAPE IS ASSERTED RATHER THAN DESCRIBED. The author needs the key they
    // added and the reason the specification refuses it; an outcome alone would be satisfied
    // by a check that had started failing every widget.
    const detail = String(graded['TELEMETRY-036'].detail);
    expect(detail, 'the detail does not name the key the widget added').toContain('complete');
    expect(detail, 'the detail does not carry the corrective edit').toContain('payload: {}');

    // AND THE OTHER TWO STILL PASS, which is what keeps this control about TELEMETRY-036
    // alone. This widget picked the right verb and emitted no scored result; only its payload
    // is wrong.
    expect(graded['TELEMETRY-037'].outcome).toBe('pass');
    expect(graded['TELEMETRY-038'].outcome).toBe('pass');
  });

  test('TELEMETRY-038 — negative control: both result verbs in one attempt fail 037 and 038', async ({
    context,
  }) => {
    const graded = byIdentifier(await assertUnscoredResult(context, BOTH_RESULTS));

    expect(graded['TELEMETRY-038'].outcome).toBe('fail');
    expect(String(graded['TELEMETRY-038'].detail)).toContain('result.scored');
    expect(graded['TELEMETRY-037'].outcome).toBe('fail');

    // The payload was empty on both events, so the widget is not also wrong about
    // TELEMETRY-036 — one fixture, one deviation, even where that deviation breaks two rules.
    expect(graded['TELEMETRY-036'].outcome).toBe('pass');
  });

  test('TELEMETRY-037 — the two identifiers come apart when the verbs are in different attempts', async ({
    context,
  }) => {
    // THE CASE THAT PROVES TELEMETRY-037 AND TELEMETRY-038 ARE TWO REQUIREMENTS. If this
    // fixture ever produced the same triple as `both-results`, one of the two identifiers
    // would have stopped being graded and nothing else in this file would say so.
    const graded = byIdentifier(await assertUnscoredResult(context, SCORED_AFTER_UNSCORED));

    expect(
      graded['TELEMETRY-038'].outcome,
      'no single attempt carried both verbs, so the co-occurrence rule has nothing to report',
    ).toBe('pass');
    expect(
      graded['TELEMETRY-037'].outcome,
      'the widget said it cannot derive a score and then reported one; that is this ' +
        'requirement whether or not the two events shared an attempt',
    ).toBe('fail');
    expect(graded['TELEMETRY-036'].outcome).toBe('pass');
  });

  test('a widget that reports no result of record is not graded on how it would report one', async ({
    context,
  }) => {
    // `cantTell`, AND THE POINT IS THAT IT IS NOT A PASS. This widget is entirely conformant:
    // reporting an item and no attempt-level result is what every widget in this repository
    // did before §3.5 existed. A suite that reported `pass` for it would be getting greener as
    // it got less able to see, which is the failure the OUTCOMES docstring in support.js
    // names — and it is the single easiest mistake to make in an assertion whose antecedent
    // cannot be observed from outside.
    const graded = byIdentifier(await assertUnscoredResult(context, NO_RESULT));

    expect(graded['TELEMETRY-036'].outcome).toBe('cantTell');
    expect(graded['TELEMETRY-037'].outcome).toBe('cantTell');
    expect(graded['TELEMETRY-038'].outcome).toBe('cantTell');
    // The sentence has to say WHY nothing was observed, or a reader takes `cantTell` for a
    // defect in the suite.
    expect(String(graded['TELEMETRY-037'].detail)).toContain('result.unscored');
  });

  test('a widget that never connected is told apart from one that connected and said nothing', async ({
    context,
  }) => {
    // TWO ROUTES TO `cantTell` AND THEY ARE DIFFERENT FACTS. The trivial fixture never
    // reaches the host at all, so it never had a recording service to emit through; the
    // control above connected and chose not to report a result. Both are unobserved and a
    // reader acts on them differently — the first sends somebody to the handshake, the second
    // says the requirement genuinely did not apply on this run.
    const graded = byIdentifier(await assertUnscoredResult(context, BUILD_A));

    for (const id of ['TELEMETRY-036', 'TELEMETRY-037', 'TELEMETRY-038']) {
      expect(graded[id].outcome).toBe('cantTell');
      expect(String(graded[id].detail)).toContain('never connected to the host');
    }
  });

  test('a module that will not load yields three unobserved verdicts and no crash', async ({
    context,
  }) => {
    // The array shape is unconditional, which is what lets `runProtocolSuite` spread it
    // without asking which path produced it. A fault that returned one result would put two
    // identifiers into the completion pass carrying a sentence about a sibling assertion
    // rather than about this one.
    const graded = byIdentifier(await assertUnscoredResult(context, UNLOADABLE_MODULE));

    for (const id of ['TELEMETRY-036', 'TELEMETRY-037', 'TELEMETRY-038']) {
      expect(graded[id].outcome).toBe('cantTell');
      expect(String(graded[id].detail)).toContain('mounted');
    }
  });
});

test.describe('the container tier — eight requirements, nine arms, one experiment', () => {
  // EVERY ONE OF THE EIGHT IS DEMONSTRATED FAILING AGAINST A CONTAINER BUILT TO VIOLATE IT.
  // An assertion nobody has seen fail is an assertion nobody has seen, and the eight
  // identifiers here are permanent public contracts: a grader that passed everything would
  // discharge none of them while looking exactly like one that discharged all eight.
  //
  // AND EVERY ONE IS DEMONSTRATED PASSING AGAINST A CONTAINER THAT GETS IT RIGHT, in the
  // first case below. The two halves are the same discipline the channel and telemetry
  // controls set, and neither half is evidence without the other.

  /**
   * Read the eight by identifier rather than by position.
   *
   * The assertion documents its order and this file does not rely on it: an ordering bug
   * would otherwise surface as eight unrelated verdict failures in every case at once, which
   * is the least informative way it could possibly be reported.
   *
   * @param {object[]} results
   * @returns {Record<string, object>}
   */
  function byIdentifier(results) {
    expect(Array.isArray(results), 'assertContainerContract must always return an array').toBe(
      true,
    );
    expect(results).toHaveLength(CONTAINER_REQUIREMENTS.length);
    for (const entry of results) expectOutcome(entry, entry.outcome);
    const keyed = Object.fromEntries(results.map((entry) => [entry.requirementId, entry]));
    expect(Object.keys(keyed).sort()).toEqual([...CONTAINER_REQUIREMENTS].sort());
    return keyed;
  }

  /** Grade one control with the shared property bag. */
  const grade = async (context, name) =>
    byIdentifier(
      await assertContainerContract(context, CONTAINER_CONTROL(name), {
        containerProperties: CONTAINER_PROPERTIES,
      }),
    );

  /**
   * Assert one identifier failed and every other one passed.
   *
   * THE SECOND HALF IS WHAT MAKES A CONTROL A CONTROL. A fixture wrong about two requirements
   * is evidence about neither, because either failure could be the one the assertion found.
   * The one documented exception is `deep-focus`, which has its own case below and its own
   * argument for why the overlap is the specification's rather than the fixture's.
   *
   * @param {Record<string, object>} graded
   * @param {string} failing
   */
  function onlyOneFailed(graded, failing) {
    const outcomes = Object.fromEntries(
      Object.entries(graded).map(([id, entry]) => [id, entry.outcome]),
    );
    const expected = Object.fromEntries(
      CONTAINER_REQUIREMENTS.map((id) => [id, id === failing ? 'fail' : 'pass']),
    );
    expect(
      outcomes,
      `the ${failing} control produced a verdict vector it was not built for. A fixture wrong ` +
        'about two requirements is evidence about neither.',
    ).toEqual(expected);
  }

  test('the conformant control passes all eight, which is what makes the eight failures below mean something', async ({
    context,
  }) => {
    const graded = await grade(context, 'conformant');
    for (const id of CONTAINER_REQUIREMENTS) {
      expect(graded[id].outcome, `${id}: ${JSON.stringify(graded[id].detail)}`).toBe('pass');
    }
  });

  test('the conformant control is conformant everywhere else too, so its container verdicts stand alone', async ({
    context,
  }) => {
    // The isolation control, and it runs early for the reason every isolation control in this
    // file does: a container verdict about a module that had also got its export shape or its
    // shadow root wrong would be evidence about neither.
    const url = CONTAINER_CONTROL('conformant');
    expectOutcome(await assertNoSelfRegistration(context, url), 'pass');
    expectOutcome(await assertOpenShadowRoot(context, url), 'pass');
    expectOutcome(await assertFocusDeclines(context, url), 'pass');
  });

  test('CONTAINER-001 — negative control: a container that stops being a widget once populated', async ({
    context,
  }) => {
    const graded = await grade(context, 'broken-when-populated');
    onlyOneFailed(graded, 'CONTAINER-001');

    // THE MESSAGE SHAPE IS ASSERTED RATHER THAN DESCRIBED. An outcome alone would be satisfied
    // by a check that had started failing every container.
    const detail = String(graded['CONTAINER-001'].detail);
    expect(detail, 'the detail does not name what the method returned').toContain('undefined');
    expect(
      detail,
      'the detail does not contrast the populated reading with the empty one, which is the ' +
        'whole of what this requirement adds to the widget-tier assertions',
    ).toContain('while it was empty');
  });

  test('CONTAINER-005 — negative control: a container that instantiates a child itself', async ({
    context,
  }) => {
    const graded = await grade(context, 'instantiating');
    onlyOneFailed(graded, 'CONTAINER-005');
    expect(String(graded['CONTAINER-005'].detail)).toContain('registration');
  });

  test('CONTAINER-010 — negative control: a container that computes and paints a mean', async ({
    context,
  }) => {
    const graded = await grade(context, 'aggregating');
    onlyOneFailed(graded, 'CONTAINER-010');

    const detail = String(graded['CONTAINER-010'].detail);
    expect(detail, 'the detail does not name the derivation it found').toContain('the mean');
    expect(
      detail,
      'the detail does not report the scores the children actually reported, so a reader ' +
        'cannot check the arithmetic the failure is asserting',
    ).toMatch(/0\.\d\d/);
  });

  test('CONTAINER-017 — negative control: a container that reads a child to build a nicer heading', async ({
    context,
  }) => {
    const graded = await grade(context, 'reaching');
    onlyOneFailed(graded, 'CONTAINER-017');

    // ALL THREE ARMS OF THE REQUIREMENT, NAMED SEPARATELY. A recorder that caught only the
    // property read would look identical in a summary line and would miss two prohibitions.
    const detail = String(graded['CONTAINER-017'].detail);
    expect(detail, 'the property read is not named').toContain('title');
    expect(detail, 'the shadow-root traversal is not named').toContain('shadowRoot');
    expect(detail, 'the forbidden method call is not named').toContain('getAttribute()');
  });

  test('CONTAINER-022 — negative control: a container that caches its children answers', async ({
    context,
  }) => {
    const graded = await grade(context, 'stateful');
    onlyOneFailed(graded, 'CONTAINER-022');
    expect(String(graded['CONTAINER-022'].detail)).toContain('own state record');
  });

  test('CONTAINER-024 — negative control: a container that pushes itself and a position down', async ({
    context,
  }) => {
    const graded = await grade(context, 'context-passing');
    onlyOneFailed(graded, 'CONTAINER-024');

    // THE ENUMERATION IS WHAT IS BEING TESTED, NOT A LIST OF SUSPECTED NAMES. All three
    // written properties are named by the failure because the check is a difference against a
    // control child, so a fixture that had used entirely different names would be caught by
    // the same line.
    const detail = String(graded['CONTAINER-024'].detail);
    for (const written of ['parentContainer', 'parentWidgetId', 'stepIndex']) {
      expect(detail, `the written property ${written} is not named`).toContain(written);
    }
  });

  test('CONTAINER-026 — negative control: a container that focuses inside the child instead of calling its method', async ({
    context,
  }) => {
    const graded = await grade(context, 'deep-focus');

    expect(graded['CONTAINER-026'].outcome).toBe('fail');
    const detail = String(graded['CONTAINER-026'].detail);
    expect(
      detail,
      'the detail does not say that the child’s own method was never called, which is the ' +
        'only thing that separates this container from a conformant one — focus lands in the ' +
        'same place either way',
    ).toContain('never called');

    // ── THE ONE FIXTURE THAT IS WRONG ABOUT TWO REQUIREMENTS, AND THE OVERLAP IS THE
    // ── SPECIFICATION'S RATHER THAN THE FIXTURE'S ──
    //
    // Focusing an element inside a child's shadow root REQUIRES traversing that root, which
    // is CONTAINER-017's third arm. CONTAINER-026's own rationale says so: "the same mistake
    // CONTAINER-017 forbids generally, appearing in the one place where a method exists
    // precisely so the reach is unnecessary." Asserted rather than tolerated, because a run
    // in which only CONTAINER-017 failed would mean CONTAINER-026 had stopped being graded
    // and nothing else here would say so.
    expect(
      graded['CONTAINER-017'].outcome,
      'the traversal this container performs is CONTAINER-017’s third arm and must be ' +
        'reported as such; a fixture producing only the CONTAINER-026 failure would mean the ' +
        'recorder had stopped seeing a reach it can see',
    ).toBe('fail');

    // AND THE TWO ARE STILL TWO REQUIREMENTS, which the `reaching` control above proves from
    // the other side: it traverses a child's root and never moves focus, and it fails
    // CONTAINER-017 alone.
    expect(
      graded['CONTAINER-027'].outcome,
      'this container never calls the child’s focus method at all, so it never receives a ' +
        'decline and CONTAINER-027’s antecedent never holds. A pass here would be a claim ' +
        'about an obligation this run never put the container under.',
    ).toBe('cantTell');

    for (const id of [
      'CONTAINER-001',
      'CONTAINER-005',
      'CONTAINER-010',
      'CONTAINER-022',
      'CONTAINER-024',
    ]) {
      expect(graded[id].outcome, `${id} moved on the deep-focus control`).toBe('pass');
    }
  });

  test('CONTAINER-027 — negative control: a container that retries a child which declined', async ({
    context,
  }) => {
    const graded = await grade(context, 'retrying-focus');
    onlyOneFailed(graded, 'CONTAINER-027');

    const detail = String(graded['CONTAINER-027'].detail);
    expect(detail, 'the detail does not report how many times the method was called').toContain(
      '2 times',
    );
    expect(
      detail,
      'the detail does not say what the obligation actually is, which is the thing the author ' +
        'of a retrying container has misunderstood',
    ).toContain('MOVE ON');
  });

  test('a module that is not a container is not graded as one', async ({ context }) => {
    // `cantTell`, AND THE POINT IS THAT IT IS NOT A PASS. The trivial fixture is an entirely
    // conformant leaf widget. Eight requirements whose antecedent is "a container" say nothing
    // about it, and a suite reporting `pass` would be claiming a container property for a leaf
    // — which is the failure the OUTCOMES docstring in support.js names, reached by the
    // easiest route there is: an assertion whose antecedent is absent.
    const graded = byIdentifier(
      await assertContainerContract(context, BUILD_A, {
        containerProperties: CONTAINER_PROPERTIES,
      }),
    );

    for (const id of CONTAINER_REQUIREMENTS) {
      expect(graded[id].outcome).toBe('cantTell');
      expect(String(graded[id].detail)).toContain('no named slot');
    }
  });

  test('a run that did not ask for the container arrangement says so, and opens no page', async ({
    context,
  }) => {
    // TWO ROUTES TO `cantTell` AND THEY ARE DIFFERENT FACTS. Above, a module that IS graded
    // as a container and turns out not to be one. Here, a run that never asked — the ordinary
    // case, and the one every leaf widget in `runProtocolSuite` takes. A reader acts on them
    // differently, so the two details say different things.
    const graded = byIdentifier(
      await assertContainerContract(context, CONTAINER_CONTROL('conformant')),
    );

    for (const id of CONTAINER_REQUIREMENTS) {
      expect(graded[id].outcome).toBe('cantTell');
      expect(String(graded[id].detail)).toContain('did not ask for the container arrangement');
    }

    // AND THE TWO SENTENCES ARE DIFFERENT, WHICH IS THE THING THIS CASE IS FOR. If they ever
    // converged, the report would stop telling a third party whether to write the setup file
    // or to stop calling their leaf a container.
    const probed = byIdentifier(
      await assertContainerContract(context, BUILD_A, {
        containerProperties: CONTAINER_PROPERTIES,
      }),
    );
    expect(String(probed['CONTAINER-001'].detail)).not.toBe(String(graded['CONTAINER-001'].detail));
  });

  test('no page is opened for a run that did not ask, which is what makes the cost proportional', async ({
    browser,
    baseURL,
  }) => {
    // THE COST IS THE REASON THE BRANCH EXISTS, SO THE COST IS WHAT IS ASSERTED. A page per
    // module, on every module the suite is ever pointed at, is what took the run-mode matrix
    // past its own timeout — see the branch's own comment. A later edit that "simplified" the
    // early return away would reintroduce that silently, and no verdict anywhere would move.
    //
    // COUNTED ON A CONTEXT OF THIS TEST'S OWN, because the shared `context` fixture is used by
    // every other case in this file and a page counted there would be somebody else's.
    const own = await browser.newContext({ baseURL });
    try {
      let opened = 0;
      own.on('page', () => {
        opened += 1;
      });

      await assertContainerContract(own, CONTAINER_CONTROL('conformant'));
      expect(opened, 'a run that asked for nothing still opened a harness page').toBe(0);

      await assertContainerContract(own, CONTAINER_CONTROL('conformant'), {
        containerProperties: CONTAINER_PROPERTIES,
      });
      expect(
        opened,
        'a run that DID ask opened no page either, so the counter is measuring nothing',
      ).toBeGreaterThan(0);
    } finally {
      await own.close();
    }
  });

  test('a module that will not load yields eight unobserved verdicts and no crash', async ({
    context,
  }) => {
    // The array shape is unconditional, which is what lets `runProtocolSuite` spread it
    // without asking which path produced it. A fault that returned one result would put seven
    // identifiers into the completion pass carrying a sentence about a sibling assertion
    // rather than about this one.
    const graded = byIdentifier(
      await assertContainerContract(context, UNLOADABLE_MODULE, {
        containerProperties: CONTAINER_PROPERTIES,
      }),
    );

    for (const id of CONTAINER_REQUIREMENTS) {
      expect(graded[id].outcome).toBe('cantTell');
      expect(String(graded[id].detail)).toContain('could not be mounted');
    }
  });
});

test.describe('accessibility §5.2 — a list the learner arranges, graded without knowing the keys', () => {
  // NINE ARMS OF ONE EXPERIMENT, AND ONE OF THEM IS NOT ABOUT A REQUIREMENT AT ALL. Every case
  // below reads the SAME seven results from the SAME assertion, and what varies between them is
  // only the widget — which is what makes a `pass` here a fact about the widget rather than a
  // fact about the assertion. `different-keys/` is the odd arm: it is conformant, and what it
  // establishes is that the assertion grades the PATTERN and not the TECHNIQUE, by producing
  // the identical verdict vector from a widget that shares no chord with the conformant one.
  //
  // THAT ARM IS THE ONE THAT CANNOT BE REPLACED BY A SOURCE SCAN, and it is worth saying why,
  // because a source scan is the cheaper thing and was considered. The assertion's candidate
  // sweep necessarily names eighteen chords; a pinned assertion would name one or two. Those
  // are the same kind of string in a file, and the difference between them is entirely in what
  // the VERDICTS depend on. A scan for key literals cannot tell a search space from a
  // hard-coded answer — it would forbid the design this assertion is built on while
  // permitting a widget-specific assertion that spelled its keys through a template. Two
  // fixtures and one expectation decide the actual question.

  /**
   * The positive control: conformant on all seven clauses. Everything else in this directory
   * is this widget with exactly one method overridden.
   */
  const REORDER_CONFORMANT = '/fixtures/reorder-controls/conformant/index.js';
  /** The same widget with a disjoint chord set. See the block comment above. */
  const REORDER_DIFFERENT_KEYS = '/fixtures/reorder-controls/different-keys/index.js';
  /** A11Y-026: wraps at the extremity instead of refusing. */
  const REORDER_WRAPPING = '/fixtures/reorder-controls/wrapping-boundary/index.js';
  /** A11Y-025: restores focus by position, so it lands on the displaced neighbour. */
  const REORDER_DISPLACED_FOCUS = '/fixtures/reorder-controls/displaced-focus/index.js';
  /** A11Y-027: arranges correctly and announces nothing. */
  const REORDER_SILENT = '/fixtures/reorder-controls/silent-move/index.js';
  /** A11Y-028: announces the item on every move and never the position. */
  const REORDER_VAGUE = '/fixtures/reorder-controls/vague-announcement/index.js';
  /** A11Y-028, the other half: announces the position on every move and never the item. */
  const REORDER_UNNAMED = '/fixtures/reorder-controls/unnamed-announcement/index.js';
  /** Conformant, with its label written as the row's own text rather than into a child. */
  const REORDER_LABEL_IN_ROW = '/fixtures/reorder-controls/label-in-row/index.js';
  /** A11Y-029: cancels every key it receives and acts on two. */
  const REORDER_OVER_CANCELLING = '/fixtures/reorder-controls/over-cancelling/index.js';
  /** A11Y-023: the move control is a div wearing a button's role. */
  const REORDER_POINTER_ONLY = '/fixtures/reorder-controls/pointer-only/index.js';
  /** The same div-button, made keyboard-operable by its own key handler. Conformant. */
  const REORDER_SELF_KEYED = '/fixtures/reorder-controls/self-keyed-control/index.js';
  /** A11Y-024: a move operation reachable only by keyboard, with no control at all. */
  const REORDER_KEYS_ONLY = '/fixtures/reorder-controls/keys-only/index.js';
  /** Conformant, but every move control sits past the control sweep's cap. */
  const REORDER_LATE_CONTROL = '/fixtures/reorder-controls/late-move-control/index.js';

  /** The seven, in the order the specification publishes them. */
  const REORDER_IDS = [
    'A11Y-023',
    'A11Y-024',
    'A11Y-025',
    'A11Y-026',
    'A11Y-027',
    'A11Y-028',
    'A11Y-029',
  ];

  /**
   * Read the seven by identifier rather than by position.
   *
   * The assertion documents its order and this file does not rely on it: an ordering bug would
   * otherwise surface as seven unrelated verdict failures in every case at once, which is the
   * least informative way it could possibly be reported.
   *
   * @param {object[]} results
   * @returns {Record<string, object>}
   */
  function byReorderId(results) {
    expect(Array.isArray(results), 'assertReorderOperation must always return an array').toBe(true);
    expect(results).toHaveLength(7);
    for (const entry of results) expectOutcome(entry, entry.outcome);
    const keyed = Object.fromEntries(results.map((entry) => [entry.requirementId, entry]));
    expect(Object.keys(keyed).sort()).toEqual([...REORDER_IDS].sort());
    return keyed;
  }

  /** The verdict vector, as the seven outcomes in specification order. */
  const vectorOf = (graded) => REORDER_IDS.map((id) => graded[id].outcome);

  test('the conformant control is conformant everywhere, so its §5.2 verdicts stand alone', async ({
    context,
  }) => {
    // The isolation control, and it runs first for the reason every isolation control in this
    // file runs first: a reorder verdict about a widget that had also got its handshake or its
    // declaration wrong would be evidence about neither.
    expectOutcome(await assertExportShape(context, REORDER_CONFORMANT), 'pass');
    expectOutcome(await assertOpenShadowRoot(context, REORDER_CONFORMANT), 'pass');
    expectOutcome(await assertCapabilityDeclaration(context, REORDER_CONFORMANT), 'pass');
    expectOutcome(await assertDiscoveryHandshake(context, REORDER_CONFORMANT), 'pass');
    expectOutcome(await assertCallsOnlyDeclaredServices(context, REORDER_CONFORMANT), 'pass');
  });

  test('a widget that arranges a list correctly passes all seven', async ({ context }) => {
    const graded = byReorderId(await assertReorderOperation(context, REORDER_CONFORMANT));

    expect(vectorOf(graded)).toEqual(['pass', 'pass', 'pass', 'pass', 'pass', 'pass', 'pass']);

    // AND THE PASSES SAY WHAT THEY WERE EARNED FROM. A vector of seven passes is satisfied by
    // an assertion that returns pass; the details are where the measurement is, and a reader
    // deciding whether to trust a conformance claim reads those rather than the outcome.
    expect(
      String(graded['A11Y-024'].detail),
      'the A11Y-024 pass does not say which control performed the move',
    ).toContain('<button>');
    expect(
      String(graded['A11Y-029'].detail),
      'the A11Y-029 pass does not report the candidates it swept, so the set equality could ' +
        'be a statement about the empty set with nothing in the report to say so',
    ).toContain(String(REORDER_CANDIDATE_CHORDS.length));
  });

  test('a widget that chose different keys is graded identically — the assertion is key-blind', async ({
    context,
  }) => {
    // THE ONE PROPERTY THIS WHOLE ASSERTION EXISTS TO HAVE, ASSERTED BY BEHAVIOUR. Two widgets
    // identical in every respect but their chords must produce the same seven verdicts. The day
    // this expectation fails, the assertion has started pinning a technique — and a
    // technique-pinning assertion fails CORRECT third-party widgets, whose authors then read a
    // results file that cannot be distinguished from a genuine defect.
    const conformant = byReorderId(await assertReorderOperation(context, REORDER_CONFORMANT));
    const different = byReorderId(await assertReorderOperation(context, REORDER_DIFFERENT_KEYS));

    expect(
      vectorOf(different),
      'a conformant widget that chose a different chord set was graded differently from the ' +
        'reference chord set. The assertion is pinning a technique.',
    ).toEqual(vectorOf(conformant));

    // AND THE SWEEP REALLY DID FIND THIS WIDGET'S OWN CHORDS rather than passing it by
    // accident: A11Y-029's detail on a widget that claims chords names them, and the two
    // widgets must name DIFFERENT ones. Without this, two widgets that both claimed nothing
    // would satisfy the equality above vacuously and the test would prove nothing.
    const claimedByConformant = String(conformant['A11Y-029'].detail);
    const claimedByDifferent = String(different['A11Y-029'].detail);
    expect(
      claimedByConformant,
      'the conformant control was graded as claiming no chord at all, so the comparison above ' +
        'is between two empty sets',
    ).toContain('Claimed:');
    expect(claimedByDifferent).toContain('Claimed:');
    expect(
      claimedByDifferent,
      'the two widgets were reported as claiming the same chords, so they are not in fact ' +
        'differently keyed and this control proves nothing',
    ).not.toBe(claimedByConformant);
  });

  test('A11Y-026 — negative control: a widget that wraps at the extremity', async ({ context }) => {
    const graded = byReorderId(await assertReorderOperation(context, REORDER_WRAPPING));

    expect(graded['A11Y-026'].outcome).toBe('fail');
    expect(
      String(graded['A11Y-026'].detail),
      'the detail does not tell the author what was observed or what to do instead',
    ).toContain('Refuse the move and announce the refusal');

    // AND NOTHING ELSE MOVED. This widget arranges, announces and cancels correctly; only its
    // boundary is wrong, and a control whose deviation leaked into a second verdict would be
    // evidence about neither requirement.
    for (const id of ['A11Y-023', 'A11Y-024', 'A11Y-025', 'A11Y-027', 'A11Y-028', 'A11Y-029']) {
      expect(graded[id].outcome, `${id} moved on the wrapping control`).toBe('pass');
    }
  });

  test('A11Y-025 — negative control: focus restored by position lands on the displaced item', async ({
    context,
  }) => {
    const graded = byReorderId(await assertReorderOperation(context, REORDER_DISPLACED_FOCUS));

    expect(graded['A11Y-025'].outcome).toBe('fail');
    expect(
      String(graded['A11Y-025'].detail),
      'the detail does not carry the corrective instruction the requirement’s rationale gives',
    ).toContain('BY ITS IDENTITY');

    for (const id of ['A11Y-023', 'A11Y-024', 'A11Y-026', 'A11Y-027', 'A11Y-028', 'A11Y-029']) {
      expect(graded[id].outcome, `${id} moved on the displaced-focus control`).toBe('pass');
    }
  });

  test('A11Y-027 — negative control: a widget that arranges correctly and says nothing', async ({
    context,
  }) => {
    const graded = byReorderId(await assertReorderOperation(context, REORDER_SILENT));

    expect(graded['A11Y-027'].outcome).toBe('fail');
    // The distinction the assertion draws between "declared and did not call" and "never
    // declared, so the host refused" is live, and this arm is the first half of it.
    expect(String(graded['A11Y-027'].detail)).toContain(
      'declares the announcement service, so the service was granted',
    );

    // A11Y-028 IS `cantTell` AND NOT `fail`, WHICH IS THE POINT OF SEPARATING THEM. This
    // identifier grades what an announcement SAYS. Nothing was said, so there is no announced
    // content to be wrong about, and reporting a second failure here would charge one defect
    // twice.
    expect(graded['A11Y-028'].outcome).toBe('cantTell');

    for (const id of ['A11Y-023', 'A11Y-024', 'A11Y-025', 'A11Y-026', 'A11Y-029']) {
      expect(graded[id].outcome, `${id} moved on the silent control`).toBe('pass');
    }
  });

  test('A11Y-028 — negative control: the item is named and the position never changes', async ({
    context,
  }) => {
    const graded = byReorderId(await assertReorderOperation(context, REORDER_VAGUE));

    expect(graded['A11Y-028'].outcome).toBe('fail');
    expect(
      String(graded['A11Y-028'].detail),
      'the detail does not say that the position is what is missing',
    ).toContain('position');

    // AND A11Y-027 PASSES, which is what makes this a control for A11Y-028 rather than a
    // second control for A11Y-027. This widget announces every move and every refusal; it just
    // says nothing useful. The two identifiers disagree on exactly this input, which is what
    // stops them being one requirement graded twice under two names.
    expect(graded['A11Y-027'].outcome).toBe('pass');

    for (const id of ['A11Y-023', 'A11Y-024', 'A11Y-025', 'A11Y-026', 'A11Y-029']) {
      expect(graded[id].outcome, `${id} moved on the vague-announcement control`).toBe('pass');
    }
  });

  test('A11Y-028 — negative control: the position is named and the item never is', async ({
    context,
  }) => {
    // THE MIRROR OF THE ARM ABOVE, AND THE CLAUSE THAT HAD NO CONTROL AT ALL. A11Y-028 asks
    // for two facts. `vague-announcement/` withholds the position and has been watched to
    // fail; the NAMING half had never been watched to fail anything, and an assertion nobody
    // has seen fail is indistinguishable from one that cannot.
    //
    // That mattered because the naming check was wrong in the other direction: it demanded
    // the announcement contain the row's whole `textContent`, which on a row carrying its own
    // move controls includes both control labels. It failed correct widgets and had no arm
    // that made it fail an incorrect one. This arm is what keeps the corrected check from
    // being a permissive one nobody has tested.
    const graded = byReorderId(await assertReorderOperation(context, REORDER_UNNAMED));

    expect(graded['A11Y-028'].outcome).toBe('fail');
    expect(
      String(graded['A11Y-028'].detail),
      'the detail does not say that the ITEM is what is missing, so an author cannot tell ' +
        'this from the position failure',
    ).toContain('carried none of the text the moved item renders');

    // AND IT WAS NOT RESCUED BY A POSITION. This widget's rows render a position of their
    // own and its announcements are full of numbers, so an implementation that counted a bare
    // number as a name would pass this arm. A position is the fact the OTHER half of this
    // requirement grades; letting it satisfy both halves collapses a two-part requirement.
    expect(String(graded['A11Y-028'].detail)).toContain('Melt the butter');

    // A11Y-027 PASSES, which is what makes this a control for A11Y-028. This widget announces
    // every move and every refusal; it just never says what moved.
    expect(graded['A11Y-027'].outcome).toBe('pass');

    for (const id of ['A11Y-023', 'A11Y-024', 'A11Y-025', 'A11Y-026', 'A11Y-029']) {
      expect(graded[id].outcome, `${id} moved on the unnamed-announcement control`).toBe('pass');
    }
  });

  test('a label written as the row’s own text is graded as naming the item', async ({
    context,
  }) => {
    // THE CORRECT WIDGET THE NAMING CHECK USED TO FAIL. A11Y-028 was graded by
    // `announcement.includes(row.textContent)`, and `textContent` is the whole subtree — so a
    // row written as `<li>Melt the butter <button>Move earlier</button>…</li>` has a
    // textContent of "Melt the butter Move earlier Move later". The announcement "Moved Melt
    // the butter to position 2 of 4" does not contain that string, and the widget was reported
    // as not naming the item it had just named.
    //
    // The reference implementation passed only because it happens to wrap its label in a leaf
    // span with nothing else in it. That is a technique, and no requirement names it — which
    // is precisely what `widgets/ordering/README.md:69-73` says would fail a correct widget.
    const graded = byReorderId(await assertReorderOperation(context, REORDER_LABEL_IN_ROW));

    expect(
      vectorOf(graded),
      'a conformant widget whose label is the row’s own text was not graded as conformant. ' +
        'The naming check is pinning where the label is written rather than what is announced.',
    ).toEqual(['pass', 'pass', 'pass', 'pass', 'pass', 'pass', 'pass']);

    // AND THE PASS NAMES WHAT IT MATCHED, so a reader can see the measurement was made
    // against the item's own words rather than satisfied by anything in the sentence.
    expect(String(graded['A11Y-028'].detail)).toContain('text the moved item renders');
  });

  test('the A11Y-028 pass claims only the measurement the distinctness check made', async ({
    context,
  }) => {
    // A CONFORMANCE CLAIM IS READ BY PEOPLE WHO CANNOT RE-RUN IT, so a pass detail that says
    // more than the evidence supports is a defect in the artefact even when the outcome is
    // right. The position half is graded by DISTINGUISHABILITY — the announcements for one
    // item at successive positions must differ — and that test is sound in one direction
    // only. An announcement carrying a move counter, a timestamp, or the name of the
    // displaced neighbour differs at every position while conveying no position at all, and
    // passes. The detail used to assert flatly that "the position is being conveyed".
    const graded = byReorderId(await assertReorderOperation(context, REORDER_CONFORMANT));

    expect(graded['A11Y-028'].outcome).toBe('pass');
    const detail = String(graded['A11Y-028'].detail);

    expect(
      detail,
      'the A11Y-028 pass asserts the position is conveyed, which the distinctness check does ' +
        'not establish',
    ).not.toContain('so the position is being conveyed');
    expect(
      detail,
      'the pass does not state what the distinctness measurement leaves undecided, so a ' +
        'reader of the report cannot tell how much the claim is worth',
    ).toContain('not decidable from outside the widget');
    // And it still reports the measurement it DID make, or the caveat has replaced the
    // finding rather than qualifying it.
    expect(detail).toContain('successive positions differ from one another');
  });

  test('A11Y-029 — negative control: a widget that cancels keys it never acts on', async ({
    context,
  }) => {
    const graded = byReorderId(await assertReorderOperation(context, REORDER_OVER_CANCELLING));

    expect(graded['A11Y-029'].outcome).toBe('fail');
    const detail = String(graded['A11Y-029'].detail);
    expect(
      detail,
      'the detail does not name the direction the equality failed in, so an author cannot tell ' +
        'over-cancelling from under-cancelling',
    ).toContain('without acting on them');
    expect(detail, 'the detail does not say why an unclaimed key matters to the learner').toContain(
      'assistive technology',
    );

    for (const id of ['A11Y-023', 'A11Y-024', 'A11Y-025', 'A11Y-026', 'A11Y-027', 'A11Y-028']) {
      expect(graded[id].outcome, `${id} moved on the over-cancelling control`).toBe('pass');
    }
  });

  test('A11Y-023 — negative control: a div wearing a button’s role, and no key', async ({
    context,
  }) => {
    const graded = byReorderId(await assertReorderOperation(context, REORDER_POINTER_ONLY));

    expect(graded['A11Y-023'].outcome).toBe('fail');
    expect(String(graded['A11Y-023'].detail)).toContain('<div>');

    // A11Y-024 PASSES, AND THAT IS CORRECT RATHER THAN A GAP. The move IS exposed as an
    // activatable control; the control is simply one only a pointer can activate. These two
    // clauses are different obligations and this arm is what keeps them from collapsing.
    expect(graded['A11Y-024'].outcome).toBe('pass');

    // A11Y-029 passes vacuously: no chord acted on, no chord cancelled. The detail has to say
    // so, or a reader counts an empty set as keyboard support.
    expect(graded['A11Y-029'].outcome).toBe('pass');
    expect(String(graded['A11Y-029'].detail)).toContain('vacuously');

    for (const id of ['A11Y-025', 'A11Y-026', 'A11Y-027', 'A11Y-028']) {
      expect(graded[id].outcome, `${id} moved on the pointer-only control`).toBe('pass');
    }
  });

  test('a control that handles its own key is graded as conformant — the sweep aims at it', async ({
    context,
  }) => {
    // THE SECOND PROPERTY THIS ASSERTION EXISTS TO HAVE, AND THE ONE IT DID NOT HAVE. The
    // chord sweep used to dispatch every candidate at a list ROW and nowhere else. Events
    // propagate up and not down, so a keydown on a row never reaches a listener on a control
    // INSIDE the row — and a `<div role="button" tabindex="0">` with its own Enter handler,
    // which is the most common custom-control technique on the web, answered nothing the
    // sweep asked. It was then reported as requiring a pointer.
    //
    // That is the failure `widgets/ordering/README.md:69-73` warns about, arriving through the
    // mechanism built to avoid it, and it is worse than a wrong outcome: the evidence line
    // said the chords were swept, so the accusation could not be checked from the report.
    const graded = byReorderId(await assertReorderOperation(context, REORDER_SELF_KEYED));

    expect(
      vectorOf(graded),
      'a conformant widget whose move control handles its own key was not graded as ' +
        'conformant. The sweep is aiming somewhere that control cannot see.',
    ).toEqual(['pass', 'pass', 'pass', 'pass', 'pass', 'pass', 'pass']);

    // AND THE PASS WAS EARNED AT THE CONTROL RATHER THAN BY THE PLATFORM. This widget's
    // control is not natively activatable, so `A11Y-023` can only have passed through an
    // observed chord — which is the branch the defect made unreachable.
    const pointerFree = String(graded['A11Y-023'].detail);
    expect(
      pointerFree,
      'A11Y-023 passed by some route other than an observed keyboard chord, so this arm is ' +
        'not exercising the branch it was built for',
    ).toContain('candidate chords');
    expect(pointerFree).toContain('<div>');
  });

  test('the two div-button arms are told apart by behaviour, not by their element', async ({
    context,
  }) => {
    // THE PAIR IS THE ARGUMENT. `pointer-only/` and `self-keyed-control/` render the SAME
    // element — a div wearing a button's role, in the same place, with the same text — and
    // differ in exactly one thing: whether it listens for a key. One must fail A11Y-023 and
    // the other must pass it.
    //
    // An assertion that graded the element's tag or its role could not satisfy both arms at
    // once, and an assertion that graded neither would return the same verdict for both. This
    // expectation is what makes "grades behaviour, not technique" a measured property rather
    // than a claim in a comment.
    const pointerOnly = byReorderId(await assertReorderOperation(context, REORDER_POINTER_ONLY));
    const selfKeyed = byReorderId(await assertReorderOperation(context, REORDER_SELF_KEYED));

    expect(pointerOnly['A11Y-023'].outcome).toBe('fail');
    expect(selfKeyed['A11Y-023'].outcome).toBe('pass');

    // Both are reported as the same element, which is what establishes that the element is
    // not what the two verdicts turned on.
    expect(String(pointerOnly['A11Y-023'].detail)).toContain('<div>');
    expect(String(selfKeyed['A11Y-023'].detail)).toContain('<div>');

    // And the failing arm's detail now says where the chords were aimed, so the accusation is
    // checkable. Before the fix it said only that they had been swept.
    expect(
      String(pointerOnly['A11Y-023'].detail),
      'the A11Y-023 failure does not say that the chords were aimed at the control itself, so ' +
        'an author cannot tell a real pointer-only widget from a probe that never reached theirs',
    ).toContain('at that control itself');

    // Every other clause agrees across the pair, because the two widgets differ in nothing
    // else. A deviation that leaked into a second verdict would make this control evidence
    // about neither.
    for (const id of ['A11Y-024', 'A11Y-025', 'A11Y-026', 'A11Y-027', 'A11Y-028']) {
      expect(pointerOnly[id].outcome, `${id} disagreed across the div-button pair`).toBe(
        selfKeyed[id].outcome,
      );
    }
  });

  test('A11Y-024 — negative control: a move operation with no control at all', async ({
    context,
  }) => {
    const graded = byReorderId(await assertReorderOperation(context, REORDER_KEYS_ONLY));

    expect(graded['A11Y-024'].outcome).toBe('fail');
    expect(String(graded['A11Y-024'].detail)).toContain('no activatable control');

    // A11Y-023 PASSES: this widget is reachable without a pointer, which is the mirror of the
    // arm above and is what establishes that the assertion decides the two independently.
    expect(graded['A11Y-023'].outcome).toBe('pass');

    // AND THE OTHER FIVE ARE STILL GRADED. This arm is the one that exercises the assertion's
    // SECOND discovery route: no control moves anything, so the operation is found by the chord
    // sweep instead. A widget that failed A11Y-024 and was then reported `cantTell` on
    // everything else would be let off every clause but the one it broke.
    for (const id of ['A11Y-025', 'A11Y-026', 'A11Y-027', 'A11Y-028', 'A11Y-029']) {
      expect(
        graded[id].outcome,
        `${id} was not graded through the chord discovery route, so a keyboard-only widget ` +
          'escapes six of the seven clauses',
      ).toBe('pass');
    }
  });

  test('a truncated control sweep is cantTell, not a finding about the widget', async ({
    context,
  }) => {
    // A BUDGET THAT RAN OUT IS NOT A CONTROL THAT IS ABSENT. The control sweep is capped at
    // `MAX_PROBED_CONTROLS`, so a widget whose first move control sits past that index in
    // document order reaches the verdict with the same `control === null` as a widget that has
    // no move control at all. A11Y-024 used to report `fail` from it — "this widget has a move
    // operation and no activatable control for it" — about a widget that renders eight of
    // them, none of which the probe ever activated.
    //
    // The cap is reachable in ordinary shapes rather than adversarial ones: the selector counts
    // `[tabindex]` and `[role]`, so rows carrying a programmatic focus target and any
    // decorative role apiece exhaust twenty-four inside the first few rows.
    const graded = byReorderId(await assertReorderOperation(context, REORDER_LATE_CONTROL));

    expect(
      graded['A11Y-024'].outcome,
      'a widget whose move controls the probe never reached was graded as having none',
    ).toBe('cantTell');

    // AND THE DETAIL SAYS WHICH MEASUREMENT WAS NOT MADE, with both numbers. An author told
    // only "the sweep was capped" cannot tell whether their widget is two controls over the
    // line or two hundred, and an author told "you have no control" goes looking for a bug
    // that is not there.
    const detail = String(graded['A11Y-024'].detail);
    expect(detail, 'the cantTell does not name the cap it stopped at').toContain('cap of 24');
    expect(
      detail,
      'the cantTell does not say how many controls the widget renders, so the author cannot ' +
        'tell how far past the cap their move control sits',
    ).toContain('108');
    expect(
      detail,
      'the detail does not say this is a limit of the probe, so it still reads as a finding',
    ).toContain('limit of the probe rather than a finding about the widget');

    // AND THE OTHER SIX ARE STILL GRADED THROUGH THE CHORD ROUTE. A truncated sweep is a
    // reason to withhold one verdict, not a reason to stop grading a widget — six `cantTell`s
    // here would let every clause go unmeasured because one row carries too many icons.
    for (const id of ['A11Y-023', 'A11Y-025', 'A11Y-026', 'A11Y-027', 'A11Y-028', 'A11Y-029']) {
      expect(
        graded[id].outcome,
        `${id} was not graded on a widget whose only problem is that it is large`,
      ).toBe('pass');
    }

    // AND THE A11Y-023 PASS DOES NOT DESCRIBE A CONTROL IT NEVER FOUND. The pass is earned by
    // an observed chord; asserting anything about the move control's element would be a claim
    // about something this run did not reach.
    expect(
      String(graded['A11Y-023'].detail),
      'the A11Y-023 pass describes a move control the sweep never activated',
    ).not.toContain('unknown element');
  });

  test('a widget with no arrangeable list is cantTell on all seven, never pass', async ({
    context,
  }) => {
    // THE OUTCOME THAT MATTERS MOST FOR HONESTY, AND THE ONE EVERY REFERENCE WIDGET PRODUCES
    // UNDER `runProtocolSuite`. §5.2 is about a list whose order is the answer; a widget that
    // arranges nothing cannot be graded on how it arranges, and an assertion that returned
    // `pass` there would be a suite getting greener as it got less able to see.
    const graded = byReorderId(await assertReorderOperation(context, REFERENCE_VANILLA));

    for (const id of REORDER_IDS) {
      expect(graded[id].outcome, `${id} was not cantTell for a widget with no list`).toBe(
        'cantTell',
      );
      expect(
        String(graded[id].detail),
        `the ${id} cantTell does not say what was searched, so a reader cannot tell a silent ` +
          'widget from a narrow probe',
      ).toContain('candidate chords');
    }
  });

  test('a module that will not load yields seven unobserved verdicts and no crash', async ({
    context,
  }) => {
    // The array shape is unconditional, which is what lets `runProtocolSuite` spread it without
    // asking which path produced it. A fault that returned one result would put six identifiers
    // into the completion pass carrying a sentence about a sibling assertion rather than about
    // this one.
    const graded = byReorderId(await assertReorderOperation(context, UNLOADABLE_MODULE));

    for (const id of REORDER_IDS) {
      expect(graded[id].outcome).toBe('cantTell');
      expect(String(graded[id].detail)).toContain('mounted');
    }
  });
});

test.describe('the assertions and the specification agree', () => {
  test('every requirement identifier named in an assertion file exists in the spec', () => {
    // The extracted specification lives in the repository, not in the published
    // package, so this check runs where the assertions are authored. It is a hard
    // failure there and absent elsewhere — never a silent pass.
    const extracted = join(PACKAGE_ROOT, '../../spec/requirements.json');
    test.skip(
      !existsSync(extracted),
      'spec/requirements.json is not present. This is a repository-only check and nothing ' +
        'was verified; it is a skip, not a pass.',
    );

    const known = new Set(JSON.parse(readFileSync(extracted, 'utf8')).map((entry) => entry.id));
    expect(known.size).toBeGreaterThan(0);

    const unknown = new Map();
    for (const file of ASSERTION_FILES) {
      const source = readFileSync(file, 'utf8');
      for (const [identifier] of source.matchAll(/\b[A-Z][A-Z0-9]{2,}-\d{3}\b/g)) {
        if (!known.has(identifier)) {
          unknown.set(identifier, file);
        }
      }
    }

    expect(
      [...unknown].map(([id, file]) => `${id} (${file})`),
      'an assertion names a requirement the specification does not define — a result keyed ' +
        'to nothing',
    ).toEqual([]);
  });

  test('no two assertions claim the same requirement identifier', () => {
    // THE CHECK THAT WOULD HAVE CAUGHT THE EARLIER FINDING BEFORE ANY FIXTURE EXISTED.
    //
    // `runProtocolSuite` puts every assertion's result into one array, and the
    // reporter keys that array by requirement identifier. So two assertions
    // claiming one identifier is not a naming untidiness — it makes whichever
    // ran last the verdict and the other one unreadable. Exclusive ownership is
    // therefore a property to check, not a convention to remember, and it is
    // checked from source so that it covers every branch of every assertion
    // rather than only the branches one fixture happens to reach.

    /** @type {Map<string, Set<string>>} identifier -> the assertions claiming it */
    const owners = new Map();
    /** @type {Map<string, Set<string>>} assertion -> the identifiers it emits */
    const byAssertion = new Map();

    for (const file of ASSERTION_FILES) {
      const source = readFileSync(file, 'utf8');
      // Split at the covers-comment marker this directory requires above every
      // exported assertion. The leading chunk is discarded: it is the file
      // preamble, and preambles cite identifiers in prose — standalone.js names
      // MODULE-010 and MODULE-017 that way — which is not an emission site.
      const [, ...chunks] = source.split(/^(?=\/\/ Covers:)/m);

      for (const chunk of chunks) {
        // The first exported assertion in the chunk owns it. There can only be
        // one: the sibling test below asserts that covers comments and exported
        // assertions are equal in number per file. A chunk with none is a
        // helper that happens to follow an assertion, and is skipped.
        const declared = chunk.match(/^export async function (\w+)/m);
        if (!declared) continue;
        const assertion = declared[1];

        // EMISSION SITES ONLY, AND THE RESTRICTION IS WHAT MAKES THIS TEST WORK
        // RATHER THAN SOMETHING SOMEBODY DISABLES. Scanning every
        // identifier-shaped token inside a chunk would report false collisions:
        // `assertNoSelfRegistration`'s failure detail legitimately names
        // STANDALONE-008 as advice about where registration is permitted, and
        // counting that would collide it with `assertSidecarRegisters`, which
        // genuinely owns it. There are exactly two shapes an identifier is
        // emitted through — the local `const id`, and a string literal as the
        // first argument of a result constructor.
        const emitted = new Set();
        for (const [, id] of chunk.matchAll(/\bconst id = '([A-Z][A-Z0-9]*-\d{3})'/g)) {
          emitted.add(id);
        }
        for (const [, id] of chunk.matchAll(
          /\b(?:pass|fail|cantTell|result)\(\s*'([A-Z][A-Z0-9]*-\d{3})'/g,
        )) {
          emitted.add(id);
        }

        byAssertion.set(assertion, emitted);
        for (const id of emitted) {
          if (!owners.has(id)) owners.set(id, new Set());
          owners.get(id).add(assertion);
        }
      }
    }

    // ANTI-VACUITY FIRST. An extraction that stopped matching — a renamed local,
    // a reformatted call, a changed comment marker — would otherwise report
    // success forever, and a test that cannot fail is worse than no test
    // because it is counted as coverage.
    expect(
      byAssertion.size,
      'fewer assertions were extracted than exist; the source scan has stopped matching',
    ).toBeGreaterThanOrEqual(9);
    expect(
      owners.size,
      'fewer requirement identifiers were extracted than are emitted; the source scan has ' +
        'stopped matching',
    ).toBeGreaterThanOrEqual(12);

    // THE INVARIANT.
    const shared = [...owners]
      .filter(([, claimants]) => claimants.size > 1)
      .map(([id, claimants]) => `${id} is claimed by ${[...claimants].sort().join(' and ')}`)
      .sort();

    expect(
      shared,
      'two assertions claim one requirement identifier. Every assertion runs in one array ' +
        'in runProtocolSuite and the reporter keys that array by identifier, so both results ' +
        'arrive at the merge keyed alike and the later one becomes the verdict. This is that earlier finding.',
    ).toEqual([]);

    // THE JOIN TO THE RUNTIME. This test is source-only by design — a runtime
    // cross-check would need a widget that reaches every branch of every
    // assertion, which does not exist — so the one runtime fact worth asserting
    // cheaply is that the map covers what the suite runs. An assertion that
    // exists and is never named by runProtocolSuite could otherwise carry a
    // collision the map never sees.
    const suiteSource = readFileSync(SUITE_FILE, 'utf8');
    const unrun = [...byAssertion.keys()].filter((name) => !suiteSource.includes(name)).sort();
    expect(
      unrun,
      'an exported assertion is not named in src/index.js, so the suite does not run it and ' +
        'this map is describing something the reporter never sees',
    ).toEqual([]);
  });

  test('every assertion file declares what it covers', () => {
    for (const file of ASSERTION_FILES) {
      const source = readFileSync(file, 'utf8');
      const covers = [...source.matchAll(/^\/\/ Covers: (.+)$/gm)];
      expect(covers.length, `${file} has no "// Covers:" comment above any export`).toBeGreaterThan(
        0,
      );
      const exports = [...source.matchAll(/^export async function /gm)];
      // Every exported assertion carries one. A covers comment that drifted off an
      // export is how a result ends up keyed to the requirement above it.
      expect(covers.length, `${file}: covers comments and exported assertions disagree`).toBe(
        exports.length,
      );
    }
  });

  test('every crossing into the page in this package is a guarded one', () => {
    // THE TEST THAT REPLACES A COMMENT. module-topology.js used to carry a
    // line-numbered inventory of every guarded page-side body and declare the property
    // true of all of them. It was accurate when written and stale one edit later, and
    // it certified a property the code did not have. A checklist that goes stale
    // silently is worse than none, because the next reader uses it to decide the
    // property still holds rather than checking.
    //
    // AND IT USED TO CERTIFY A NARROWER PROPERTY THAN THE COMMENTS IT REPLACED CLAIMED
    //. It scanned for `.evaluate(` alone, while support.js and
    // module-topology.js both asserted that the page boundary was crossed in exactly
    // one place in this package. `newPage`, `goto` and `exposeBinding` cross the same
    // boundary; two of the three were unguarded. A structural check that certifies
    // less than the prose beside it is a check that licenses the prose to be wrong.
    //
    // The property: a rejection at the page boundary does not fail an assertion, it
    // ends the process — so every crossing has to sit inside something that turns a
    // rejection into a verdict, and "every" is only true if it is checked.
    //
    // STATED AS A PROPERTY RATHER THAN AS A COUNT, DELIBERATELY. A hard-coded "four
    // crossings in the wrapper file" goes stale the first time one is legitimately
    // added or removed, and it reports only that a number moved. The two assertions
    // below say instead: nothing outside the wrapper file crosses at all, and every
    // crossing inside it lies within one of the guarded sites — which names the
    // offending construct and its file when it fails.
    const crossingsIn = (source) => [
      ...source.matchAll(new RegExp(PAGE_BOUNDARY_CROSSING_SOURCE, 'g')),
    ];

    // 1. NOTHING OUTSIDE THE WRAPPER FILE CROSSES.
    const offenders = [];
    for (const file of sourceFilesUnder(join(PACKAGE_ROOT, 'src'))) {
      if (file === GUARDED_WRAPPER_FILE) continue;
      const uncommented = stripCommentLines(readFileSync(file, 'utf8'));
      for (const match of crossingsIn(uncommented)) {
        offenders.push(`${relative(PACKAGE_ROOT, file)} crosses into the page with "${match[0]}"`);
      }
    }

    expect(
      offenders,
      'a call that crosses into the page exists outside the guarded wrapper in ' +
        'src/assertions/support.js. A new crossing has to go through one of the guarded ' +
        'sites there: an unguarded one rejects into Node, escapes bin/cli.js, and denies a ' +
        'verdict to every requirement in the run rather than to the one it belongs to.',
    ).toEqual([]);

    // 2. EVERY CROSSING INSIDE THE WRAPPER FILE LIES INSIDE A GUARDED SITE.
    //
    // Comment lines are stripped before anything is measured, so every offset below —
    // the declarations, the brace spans, and the crossings — is an offset into the same
    // string. Measuring spans on the raw source and crossings on the stripped one would
    // compare two coordinate systems and silently agree most of the time.
    const wrapper = stripCommentLines(readFileSync(GUARDED_WRAPPER_FILE, 'utf8'));

    const spans = GUARDED_CROSSING_SITES.map((declaration) => {
      const at = wrapper.indexOf(declaration);
      expect(
        at,
        `"${declaration}" was not found in the guarded wrapper file, so this check is ` +
          'measuring nothing. Either the site was renamed — in which case rename it here in ' +
          'the same commit — or it is gone, in which case its crossings now have no guard.',
      ).toBeGreaterThan(-1);
      const open = wrapper.indexOf('{', at);
      const body = braceBodyAfter(wrapper, at);
      expect(
        body,
        `the body of "${declaration}" could not be extracted by brace counting`,
      ).not.toBeNull();
      return { declaration, start: open, end: open + body.length };
    });

    // THE THIRD ANTI-VACUITY GUARD, AND IT IS THE ONE THE OTHER TWO CANNOT SUPPLY.
    //
    // The two below are sound in the direction they point and blind in the other. A
    // regex that stopped matching trips the `>= 4` floor; a site that stopped crossing
    // trips `idle`. Both of those are spans that came out TOO SHORT. A span that came
    // out TOO LONG trips neither: `unguarded` comes back empty because everything is
    // inside the runaway span, `idle` comes back empty because every site still holds
    // its own crossing, and this test reports success while permitting an unguarded
    // crossing anywhere the span swallowed — `readRegisteredNames`, `recorderIsArmed`,
    // `importModuleInPage`, which is precisely where one would be dangerous.
    //
    // One unbalanced `{` inside a string literal is enough to cause it, because
    // `braceBodyAfter` counts braces with no awareness of string literals, template
    // literals, or regular expressions. The spans balance today by luck rather than by
    // rule: two of the three bodies contain `${…}` substitutions and an inline
    // `/** @type ... */` survives `stripCommentLines`, and each happens to contribute a
    // matched pair.
    //
    // WHY THE CROSS-CHECK IS AN INDEPENDENT DERIVATION RATHER THAN "NO SPAN MAY
    // CONTAIN ANOTHER SITE'S DECLARATION". That cheaper form was considered and is not
    // enough: it can only catch a runaway that reaches a LATER named site, so the last
    // site in the file — `acquireHarnessPage` today — could widen all the way to the
    // end of the source undetected, and everything after it in the file is exactly the
    // region a new crossing would be added to. Deriving the same boundary a second
    // way, by a method with a disjoint blind spot, has no such last-element hole.
    const disagreeing = spans
      .map((span) => {
        const byIndentation = topLevelCloseAfter(wrapper, span.start);
        return byIndentation === span.end
          ? null
          : `"${span.declaration}": brace counting ends the body at ${span.end}, indentation ` +
              `ends it at ${byIndentation === null ? 'nowhere' : byIndentation}`;
      })
      .filter(Boolean);

    expect(
      disagreeing,
      'the two derivations of a guarded site’s extent disagree, so the span this test ' +
        'permits crossings inside is not the function it names. Brace counting cannot see ' +
        'string, template, or regular-expression literals; the indentation derivation cannot ' +
        'see a template literal holding a line that starts with a closing brace in column 0. ' +
        'One of the two has been fooled and the disagreement does not say which — so no ' +
        'permission may be derived from either until the construct that broke them is found. ' +
        'Widening the check to make this pass would restore the exact gap it exists to close.',
    ).toEqual([]);

    const wrapperCrossings = crossingsIn(wrapper);

    // ANTI-VACUITY. A regex that stopped matching would make both lists empty and this
    // test green forever. Four is what the file holds today: the page-side evaluation
    // in `evaluateGuarded`, the `newPage` and the `goto` in `acquireHarnessPage`, and
    // the `exposeBinding` in `ensureDefineRecorder`.
    //
    // A FLOOR AND NOT AN EQUALITY, AND THE DISTINCTION IS NOT PEDANTRY. Written as an
    // equality this guard fires FIRST on any added crossing — including an unguarded
    // one — and reports "the source scan has stopped matching" for a file whose scan
    // is working perfectly. The property check below would then never run, and the
    // failure message would send the next reader to debug the regex instead of the
    // crossing they just added. That was watched happen while this test was being
    // written: an unguarded `goto` inserted into `recorderIsArmed` tripped the
    // equality, not the property. A count belongs in an anti-vacuity guard only in the
    // direction the guard is about — too few.
    expect(
      wrapperCrossings.length,
      'fewer crossings were found in the guarded wrapper file than it contains; the source ' +
        'scan has stopped matching and neither assertion in this test is checking anything. ' +
        `Found: ${wrapperCrossings.map((match) => match[0]).join(', ') || 'none'}`,
    ).toBeGreaterThanOrEqual(4);

    const unguarded = wrapperCrossings
      .filter((match) => !spans.some((span) => match.index > span.start && match.index < span.end))
      .map((match) => `"${match[0]}" at offset ${match.index}`);

    expect(
      unguarded,
      'a crossing in src/assertions/support.js sits outside every guarded site. The three ' +
        `sites are: ${GUARDED_CROSSING_SITES.join('; ')}. Each turns a rejection at the page ` +
        'boundary into a verdict; a crossing outside them rejects into Node instead.',
    ).toEqual([]);

    // THE OTHER DIRECTION, so a site that stopped crossing cannot silently widen the
    // permitted region and let an unguarded crossing hide inside its span.
    const idle = spans
      .filter(
        (span) =>
          !wrapperCrossings.some((match) => match.index > span.start && match.index < span.end),
      )
      .map((span) => span.declaration);

    expect(
      idle,
      'a site named as a guarded crossing contains no crossing at all. It is then not a ' +
        'guard of anything, and leaving it listed here widens the region this test permits ' +
        'crossings to appear in.',
    ).toEqual([]);
  });

  test('every page-side error describer is total', () => {
    // The serializer property, checked structurally so it cannot regress by somebody
    // copying an older page-side body. A function crossing the page boundary arrives
    // without its closure, so each one redeclares `describe` — and every call to it is
    // inside a catch block, where a throw has nowhere left to land. That is exactly
    // how the earlier finding killed the command line: the FORMATTER was unguarded, not the catch.
    //
    // Two attempts and a fixed fallback is the required shape. One is not enough:
    // coercion is a property access in disguise, so a guard on `error.message` alone
    // still dies on a value whose `get` trap throws.
    const declarations = [];
    for (const file of sourceFilesUnder(join(PACKAGE_ROOT, 'src'))) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/const describe = \(/g)) {
        const body = braceBodyAfter(source, match.index);
        declarations.push({
          where: `${relative(PACKAGE_ROOT, file)} @ ${match.index}`,
          catches: body === null ? 0 : [...body.matchAll(/\bcatch\b/g)].length,
          hasFallbackReturn: body !== null && /return '[^']+';\s*\};?$/.test(body.trim()),
        });
      }
    }

    // ANTI-VACUITY FIRST. A scan that stopped matching would otherwise report success
    // forever, and a test that cannot fail is worse than no test because it is counted
    // as coverage.
    expect(
      declarations.length,
      'fewer page-side describers were found than exist; the source scan has stopped matching',
    ).toBeGreaterThanOrEqual(6);

    const partial = declarations
      .filter((entry) => entry.catches < 2 || !entry.hasFallbackReturn)
      .map(
        (entry) =>
          `${entry.where}: ${entry.catches} catch block(s), ` +
          `${entry.hasFallbackReturn ? 'has' : 'no'} fixed fallback`,
      );

    expect(
      partial,
      'a page-side describer is not total. Each one needs its own guard on the property read, ' +
        'its own guard on the string coercion, and a fixed fallback: it is called from inside ' +
        'a catch block, so a throw from it crosses the page boundary and ends the process.',
    ).toEqual([]);
  });

  test('no exit of the registration readback discards a record it could have read', () => {
    // THE PROPERTY, STATED OVER THE WHOLE FUNCTION RATHER THAN OVER THE BRANCH THAT
    // WAS WRONG. `readRegisteredNames` is the one disturbance-aware readback all four
    // registration-verdict consumers route through, and its `names` field decides
    // which branch of their three-step rule fires: a non-empty list is judged as an
    // observed violation, an empty one falls through to the disturbance branches and
    // reports `cantTell`. So a branch that substitutes an empty list for a record it
    // was already holding converts a `fail` into a `cantTell` without changing a line
    // in any consumer — and `cantTell` does not fail a run, so the command line exits
    // 0 over an observed violation. That is a CONFORM-008 failure in so many words:
    // "a violation that *was* observed is a `fail` no matter what happened
    // afterwards."
    //
    // Five rounds of this phase each closed the reproduction they were handed and
    // were beaten one property over. This is the property, checked from source so it
    // covers branches no fixture reaches and branches nobody has written yet.
    const source = readFileSync(GUARDED_WRAPPER_FILE, 'utf8');
    const declaration = source.indexOf('export async function readRegisteredNames');
    expect(
      declaration,
      'readRegisteredNames was not found in the guarded wrapper file; the source scan has ' +
        'stopped matching and this test is checking nothing',
    ).toBeGreaterThan(-1);

    // Comment lines stripped, so a value named in prose — and this function argues
    // about `names: []` at length — is not counted as a value returned.
    const body = stripCommentLines(braceBodyAfter(source, declaration) ?? '');

    // WHICH RETURNS BELONG TO THIS FUNCTION. Not all of them: the body hands a
    // page-side function to the guarded wrapper, and that function has returns of its
    // own which are exits of the page rather than exits of this readback. They are
    // excluded by tracking arrow-function bodies, which is exact here because every
    // nested function in this file is an arrow — a `{` whose preceding non-whitespace
    // is `=>` opens one, and nothing else does.
    const insideNested = new Uint8Array(body.length);
    const frames = [];
    let nestedDepth = 0;
    for (let index = 0; index < body.length; index += 1) {
      if (body[index] === '{') {
        const opensFunction = /=>\s*$/.test(body.slice(Math.max(0, index - 40), index));
        frames.push(opensFunction);
        if (opensFunction) nestedDepth += 1;
      } else if (body[index] === '}') {
        if (frames.pop()) nestedDepth -= 1;
      }
      insideNested[index] = nestedDepth > 0 ? 1 : 0;
    }

    const exits = [];
    for (const match of body.matchAll(/\breturn\s*\{/g)) {
      if (insideNested[match.index]) continue;
      exits.push(braceBodyAfter(body, match.index));
    }

    // 1. ANTI-VACUITY FIRST, as every structural test in this block does it. A scan
    //    that stopped matching would otherwise report success forever, and a test
    //    that cannot fail is worse than no test because it is counted as coverage.
    //    Four is the number of exits this function actually has: the attachment
    //    failure, the settling failure, the cross-check-evaluation failure, and the
    //    terminal return.
    expect(
      exits.length,
      'fewer exits of readRegisteredNames were extracted than exist; the source scan has ' +
        'stopped matching',
    ).toBeGreaterThanOrEqual(4);

    // 2. The second half of the anti-vacuity guard. If the brace counting ever broke,
    //    the extracted text would not contain a names field, and the failure has to be
    //    loud rather than silent.
    const withoutNames = exits.filter((exit) => !/\bnames\s*:/.test(exit));
    expect(
      withoutNames,
      'an extracted exit of readRegisteredNames carries no names field. Either an exit really ' +
        'omits it — which would make the consumers read undefined and take a branch nobody ' +
        'chose — or the extraction is no longer extracting return statements.',
    ).toEqual([]);

    // 3. THE PROPERTY TASK 1 FIXED, STATED AS A RULE OVER THE WHOLE FUNCTION. An empty
    //    array literal here is an answer of "nothing was seen" given by a function that
    //    was holding the record when it answered.
    const discarding = exits.filter((exit) => /\bnames\s*:\s*\[\s*\]/.test(exit));
    expect(
      discarding,
      'an exit of readRegisteredNames returns an empty array literal for its names. A ' +
        'page-side fault is the one thing that can make this function answer with less than ' +
        'it knows, and every branch has to answer with what it knows: the registrations left ' +
        'the page when they happened and are held in Node, so a later fault cannot unsee ' +
        'them. CONFORM-008 obliges the fail they earned.',
    ).toEqual([]);

    // 4. And the positive form of the same rule, so that a future branch cannot satisfy
    //    3 by inventing some third source for the value. There are exactly two ways to
    //    say it: the local holding the read, or a direct call of the reader.
    const notFromTheLog = exits.filter(
      (exit) =>
        !/\bnames\s*:\s*(?:streamed\.names|streamedDefinesFor\([^)]*\)\.names)\b/.test(exit),
    );
    expect(
      notFromTheLog,
      'an exit of readRegisteredNames derives its names from something other than the ' +
        'streamed registration log. The log is the record — it left the page at the moment of ' +
        'each registration — and every exit has to answer from it.',
    ).toEqual([]);

    // 5. THE ORDERING HALF. The local feeding the cross-check-failure branch and the
    //    terminal comparison must be read after the last crossing this function makes,
    //    or a registration streamed during that crossing is both absent from the
    //    returned names and counted by the page-side cross-check — dropped from the
    //    record and reported as interference against a widget that did nothing wrong.
    const streamRead = body.lastIndexOf('const streamed = ');
    const lastCrossing = body.lastIndexOf('evaluateGuarded(');
    expect(
      streamRead,
      'readRegisteredNames no longer assigns a `streamed` local; the ordering check below ' +
        'has nothing to measure',
    ).toBeGreaterThan(-1);
    expect(
      lastCrossing,
      'readRegisteredNames no longer crosses into the page through evaluateGuarded; the ' +
        'ordering check below has nothing to measure it against',
    ).toBeGreaterThan(-1);
    expect(
      streamRead,
      'the streamed registration log is read before the last page-side evaluation this ' +
        'function makes, so a registration that streams during that crossing is missing from ' +
        'the value a verdict is derived from while being present in the page-side count it is ' +
        'compared against. That drops an observation and accuses an honest widget of ' +
        'rewriting the harness bookkeeping in the same breath.',
    ).toBeGreaterThan(lastCrossing);
  });

  test('the emittable-requirement map agrees with the covers comments and the specification', () => {
    // The map in src/index.js drives the completion pass that keeps a requirement from
    // vanishing from a results file. It is derived from RETURN
    // STATEMENTS, and the covers comments are a superset of it — so the invariant is a
    // subset relation plus one known, argued difference. Drift in either direction is
    // a defect: an identifier in the map that no branch emits puts a permanent
    // `cantTell` in every report, and one missing from it lets a requirement disappear.
    const extracted = join(PACKAGE_ROOT, '../../spec/requirements.json');
    test.skip(
      !existsSync(extracted),
      'spec/requirements.json is not present. This is a repository-only check and nothing ' +
        'was verified; it is a skip, not a pass.',
    );
    const known = new Set(JSON.parse(readFileSync(extracted, 'utf8')).map((entry) => entry.id));

    /** @type {Map<string, string[]>} assertion -> the identifiers its covers comment names */
    const covered = new Map();
    for (const file of ASSERTION_FILES) {
      const source = readFileSync(file, 'utf8');
      const [, ...chunks] = source.split(/^(?=\/\/ Covers:)/m);
      for (const chunk of chunks) {
        const declared = chunk.match(/^export async function (\w+)/m);
        if (!declared) continue;
        const comment = chunk.match(/^\/\/ Covers: (.+)$/m);
        covered.set(
          declared[1],
          comment[1].split(',').map((identifier) => identifier.trim()),
        );
      }
    }

    expect(
      covered.size,
      'fewer covers comments were extracted than exist; the source scan has stopped matching',
    ).toBeGreaterThanOrEqual(10);
    expect(
      Object.keys(EMITTABLE_REQUIREMENTS).sort(),
      'the emittable map and the covers comments name different assertions',
    ).toEqual([...covered.keys()].sort());

    const notCovered = [];
    const notInSpec = [];
    const coveredButNeverEmitted = [];
    for (const [assertion, identifiers] of covered) {
      const emittable = EMITTABLE_REQUIREMENTS[assertion] ?? [];
      for (const identifier of emittable) {
        if (!identifiers.includes(identifier)) notCovered.push(`${assertion}: ${identifier}`);
        if (!known.has(identifier)) notInSpec.push(`${assertion}: ${identifier}`);
      }
      for (const identifier of identifiers) {
        if (!emittable.includes(identifier)) coveredButNeverEmitted.push(identifier);
      }
    }

    expect(
      notCovered,
      'the emittable map claims an identifier the assertion’s covers comment does not name',
    ).toEqual([]);
    expect(
      notInSpec,
      'the emittable map names a requirement the specification does not define — a results ' +
        'entry keyed to nothing',
    ).toEqual([]);

    // THE KNOWN DIFFERENCE, PINNED. MODULE-007 is the requirement that a conformance
    // assertion must count substrate copies after instantiation — satisfied by that
    // assertion existing rather than reported by it. MODULE-029 is the same obligation
    // generalised to every host-provided runtime module the page's widgets import, and
    // it joined this list later when the copy count was generalised: the assertion
    // now satisfies it, and satisfying is still not emitting. MODULE-019 is the
    // coexistence assertion's third identifier and no branch returns it. Adding any of
    // the three to the map would put a permanent `cantTell` in every report; adding a
    // FOURTH without updating this list means somebody stopped emitting something and
    // did not notice.
    expect(
      coveredButNeverEmitted.sort(),
      'the set of covered-but-never-emitted identifiers has changed. Either a branch stopped ' +
        'emitting an identifier it used to, or the emittable map has drifted from the return ' +
        'statements it is derived from.',
    ).toEqual(['MODULE-007', 'MODULE-019', 'MODULE-029']);
  });

  test('every assertion in the emittable map is one runProtocolSuite calls, or a pinned exception', () => {
    // THE THREAT THIS CLOSES IS A REGISTERED ASSERTION NOBODY CALLS, AND IT IS NOT THE ONE
    // THE SIBLING TEST ABOVE CLOSES. That one asks whether each assertion's NAME appears
    // anywhere in src/index.js — which the re-export block at the top of that file satisfies
    // on its own. An assertion re-exported there and never invoked would pass it, and the
    // consequence is silent and looks exactly like coverage: `completeResults` appends a
    // `cantTell` for every emittable identifier a run did not produce, so the map's entry
    // would put a verdict in EVERY results file that nothing on earth can turn into a pass or
    // a fail. A reader sees the identifier reported, and the reporter's totals count it.
    //
    // SO THIS ASKS THE NARROWER QUESTION: is the name called INSIDE runProtocolSuite's own
    // body? The body is delimited by the indentation method rather than by counting braces,
    // for the reason `topLevelCloseAfter` documents — the function's parameter list opens a
    // destructuring brace before its body does, so brace counting from the declaration finds
    // the parameters and not the body.
    //
    // THE TWO EXCEPTIONS ARE PINNED BY NAME RATHER THAN EXCUSED BY A PREDICATE. Both
    // cross-run assertions are legitimately in the map and legitimately uncalled here: a
    // property over two whole runs cannot be computed inside one of them, the command line
    // calls them, and a run that did not request the comparison gets the completion pass's
    // `cantTell` saying the comparison was never made — which the map's own header argues at
    // length is the honest answer. A THIRD name arriving in this list is the defect, and it
    // has to be a line somebody writes on purpose.
    const suiteSource = readFileSync(SUITE_FILE, 'utf8');
    const declaration = suiteSource.indexOf('export async function runProtocolSuite');
    expect(declaration, 'runProtocolSuite is no longer declared in src/index.js').toBeGreaterThan(
      -1,
    );
    const closes = topLevelCloseAfter(suiteSource, declaration);
    expect(closes, 'the end of runProtocolSuite could not be found').not.toBeNull();
    const body = stripCommentLines(suiteSource.slice(declaration, closes));

    // ANTI-VACUITY. A body that came out empty — a rename, a reformat, a moved function —
    // would report every assertion as uncalled, which fails loudly, but a body that came out
    // as the WHOLE FILE would report every assertion as called and pass forever. The floor is
    // the guard against the second.
    const calledHere = Object.keys(EMITTABLE_REQUIREMENTS).filter((name) =>
      new RegExp(`\\b${name}\\s*\\(`).test(body),
    );
    expect(
      calledHere.length,
      'fewer assertions were found called inside runProtocolSuite than it invokes; the body ' +
        'extraction has stopped matching',
    ).toBeGreaterThanOrEqual(15);

    const notCalledBySuite = Object.keys(EMITTABLE_REQUIREMENTS)
      .filter((name) => !calledHere.includes(name))
      .sort();

    expect(
      notCalledBySuite,
      'an assertion is registered in EMITTABLE_REQUIREMENTS and is not invoked by ' +
        'runProtocolSuite. The completion pass then appends a `cantTell` for every identifier ' +
        'it owns to EVERY results file, forever — which reads as coverage and is not. Either ' +
        'call it, or remove it from the map and give its requirements an honest register entry.',
    ).toEqual(['assertVerdictsSurviveAnUncooperativeHost', 'assertVerdictsSurviveTheTransport']);
  });
});

test.describe('the command line writes what it prints before it exits', () => {
  test('every exit in bin/ delivers through the hardened writer, and none through console', () => {
    // THE PROPERTY, CONVERTED FROM A CONVENTION THE NEXT AUTHOR MUST REMEMBER INTO
    // SOMETHING THE SOURCE IS CHECKED AGAINST. The earlier finding was
    // fixed by routing the two exits that existed through `writeAll`, and that fix is
    // held in place by three delivery controls in test/cli-abort-delivery.test.js. Those
    // are behaviour controls over the exits that exist today; nothing structurally
    // prevented the NEXT exit added to this file from reaching for `console.log` again.
    // A convention carried by two call sites and a docstring is the exact shape of hole
    // that let the earlier finding survive the round that fixed the earlier finding.
    //
    // AND IT IS NOT "NO CONSOLE IN THIS FILE", WHICH HAS TO BE SAID HERE RATHER THAN
    // LEFT TO BE INFERRED, BECAUSE A READER WHO MISSES THE DISTINCTION WILL "SIMPLIFY"
    // THIS INTO A BAN AND BREAK THE SUCCESS PATH. `process.exitCode = …` sets the code
    // and lets Node exit naturally, which flushes the queued output; the four
    // success-path `console.log` calls that precede it are CORRECT and must keep
    // passing. It is `process.exit()`, the immediate form, that discards the userland
    // write queue — measured in the earlier finding as zero of 2,577 characters delivered, not a
    // truncation. So the property is narrow and exact: A WRITE ON A PATH THAT REACHES
    // `process.exit()` GOES THROUGH `writeAll`. The literal open parenthesis that keeps
    // `process.exitCode` out of the match set is documented at `CLI_EXIT_SITE_SOURCE`.
    //
    // SCOPE, STATED SO THAT TWO SCANS WITH TWO SCOPES ARE NOT MISTAKEN FOR ONE SCAN
    // WITH AN OVERSIGHT. This is a SEPARATE scan and it covers `bin/`. The page-boundary
    // scan above covers `src/` and deliberately excludes `bin/`, and that exclusion is
    // correct for the reason recorded in the docstring above `GUARDED_CROSSING_SITES`:
    // the preflight's unguarded page crossing is right where it is, because no assertion
    // has a verdict yet at that point. Nothing here extends, edits, or contradicts that
    // scan — `bin/` is not added to its walk and its docstring's claim stays intact and
    // true. Two properties over two directories are two checks.

    const exitPattern = () => new RegExp(CLI_EXIT_SITE_SOURCE);
    const consolePattern = () => new RegExp(CLI_CONSOLE_CALL_SOURCE, 'g');
    const indentOf = (line) => line.length - line.trimStart().length;

    const scanned = sourceFilesUnder(CLI_DIR);
    /** @type {{file: string, line: number, text: string, window: {line: number, text: string}[]}[]} */
    const exits = [];
    let consoleCalls = 0;

    for (const file of scanned) {
      // BLANKED RATHER THAN DROPPED, DELIBERATELY, which is why this cannot use
      // `stripCommentLines`: that function joins and renumbers, and a failure message
      // carrying a renumbered line sends an operator to the wrong line. Blanking keeps
      // the index of a line in the array equal to its line number in the file.
      const lines = readFileSync(file, 'utf8')
        .split('\n')
        .map((line) => (COMMENT_LINE.test(line) ? '' : line));

      consoleCalls += [...lines.join('\n').matchAll(consolePattern())].length;

      for (let index = 0; index < lines.length; index += 1) {
        if (!exitPattern().test(lines[index])) continue;

        // THE DELIVERY WINDOW: the statements preceding this exit in its own block, plus
        // the line that opens the block. Walk upward, skip lines that are empty after
        // trimming — which includes the blanked comment lines — and stop at the first
        // line indented strictly less than the exit, which is the opener.
        //
        // INDENTATION IS A LEGITIMATE DERIVATION HERE FOR THE REASON `topLevelCloseAfter`
        // ALREADY GIVES: every source file in this package is Prettier-formatted. A
        // continuation line of a multi-line call is more indented than its statement, so
        // a `writeAll` that Prettier split across lines stays inside the window.
        //
        // AND THE WINDOW CAN ONLY BE WRONG LOUDLY, which is what makes an approximate
        // derivation acceptable at all: too short and arm A reports a missing delivery,
        // too long and arm B reports a console call it swept in. Neither error mode is a
        // silent pass.
        //
        // THE OPENER IS INSIDE THE WINDOW, AND THAT IS A CHOICE RATHER THAN AN
        // OFF-BY-ONE. An exit whose block has been emptied of its delivery still gets a
        // one-line window, so it is graded by arm A — "this exit delivers nothing" —
        // rather than tripping floor 4. Floor 4 is then what it is meant to be, a signal
        // that the WALK broke, and it stays distinguishable from a real violation.
        const exitIndent = indentOf(lines[index]);
        const window = [];
        for (let above = index - 1; above >= 0; above -= 1) {
          if (lines[above].trim() === '') continue;
          window.push({ line: above + 1, text: lines[above].trim() });
          if (indentOf(lines[above]) < exitIndent) break;
        }

        exits.push({
          file: relative(PACKAGE_ROOT, file),
          line: index + 1,
          text: lines[index].trim(),
          window,
        });
      }
    }

    // FLOOR 1, THE FILE LIST. A walk over a directory that had been moved, renamed or
    // emptied returns nothing, finds no exits, and satisfies both arms below by having
    // nothing to grade.
    expect(
      scanned.length,
      'the walk over bin/ returned no files at all, so this check is measuring nothing',
    ).toBeGreaterThan(0);
    expect(
      scanned,
      'the walk over bin/ did not return the file this check is named for. Either it moved ' +
        '— in which case move CLI_FILE with it in the same commit — or the scan is pointed ' +
        'somewhere else and the zero offenders it reports are about nothing.',
    ).toContain(CLI_FILE);

    // FLOOR 2, THE EXIT SITES. Two is what bin/ holds today: the one in `abort` and the
    // one in the `--help` branch of `main`.
    //
    // A FLOOR AND NOT AN EQUALITY, AND THE DISTINCTION IS RECORDED ELSEWHERE IN THIS FILE
    // BECAUSE IT WAS LEARNED THE HARD WAY. Written as an equality this guard fires FIRST
    // on any added exit — including an unhardened one — and reports "the scan has stopped
    // matching" for a scan that is working perfectly. The arms below would then never
    // run, and the message would send the next reader to debug the pattern instead of the
    // exit they just added.
    expect(
      exits.length,
      'fewer direct process.exit sites were found in bin/ than it contains; the source scan ' +
        'has stopped matching and neither arm below is checking anything. Found: ' +
        `${exits.map((exit) => `${exit.file}:${exit.line}`).join(', ') || 'none'}`,
    ).toBeGreaterThanOrEqual(2);

    // FLOOR 3, THE CONSOLE TOKEN, WHICH IS ALSO THE POSITIVE CONTROL. This is the
    // assertion that makes arm B non-vacuous: it proves the token matches live code in
    // the very file the property reports zero offenders in. A token that had stopped
    // matching would make arm B green forever, which is exactly the failure mode of the
    // seven vacuous tests this phase has already caught.
    //
    // It also closes the earlier finding failure shape. An author who "fixes" a future arm B
    // failure by deleting the four correct success-path console calls trips this floor
    // rather than quietly emptying the check of its subject.
    expect(
      consoleCalls,
      'fewer console calls were found in bin/ than it contains; the console token has stopped ' +
        'matching, so arm B below would report no offender whatever the source said',
    ).toBeGreaterThanOrEqual(4);

    // FLOOR 4, NON-EMPTY WINDOWS. A window that came back empty means the upward walk
    // found nothing at all, and both arms below would be grading an empty list.
    expect(
      exits.filter((exit) => exit.window.length === 0).map((exit) => `${exit.file}:${exit.line}`),
      'the delivery window of an exit came back empty, so the upward walk found nothing and ' +
        'the two arms below are grading nothing for that exit',
    ).toEqual([]);

    // ARM A, DELIVERY.
    const undelivered = exits
      .filter((exit) => !exit.window.some((entry) => entry.text.includes(CLI_HARDENED_WRITER)))
      .map((exit) => `${exit.file}:${exit.line} — ${exit.text}`);

    expect(
      undelivered,
      `an exit in bin/ reaches process.exit() with no ${CLI_HARDENED_WRITER} call before it in ` +
        'its own block. An exit that prints through anything else, or prints nothing, ends the ' +
        'process with its reason still queued in userland: the immediate exit discards the ' +
        'queue, so the operator gets an exit code and no sentence explaining it.',
    ).toEqual([]);

    // ARM B, NO UNHARDENED WRITER ON AN EXIT PATH.
    const unhardened = [];
    for (const exit of exits) {
      for (const entry of exit.window) {
        if (consolePattern().test(entry.text)) {
          unhardened.push(
            `${exit.file}:${exit.line} (${exit.text}) is reached through ` +
              `${exit.file}:${entry.line} (${entry.text})`,
          );
        }
      }
    }

    expect(
      unhardened,
      'a console call sits on a path that reaches process.exit() in bin/. Console calls are ' +
        'NOT banned in this file and this check must not be widened into a ban: the four on ' +
        'the success path precede `process.exitCode`, which lets Node exit naturally and ' +
        'flush them, and they are correct. What is forbidden is one on a path that reaches ' +
        'the IMMEDIATE exit, which discards the userland write queue whole — measured in ' +
        `the earlier finding as zero of 2,577 characters delivered. Route it through ${CLI_HARDENED_WRITER}.`,
    ).toEqual([]);

    // THE DECLARED LIMITS, RECORDED HERE RATHER THAN LEFT FOR A READER TO DISCOVER,
    // because this package's standard is to declare a gap rather than carry it quietly.
    //
    // 1. An exit reached through an alias — a local bound to `process.exit`, or a call
    //    through a variable — is out of reach of a line-oriented scan.
    // 2. An exit whose write happens inside a helper that itself uses console is out of
    //    reach, because the window is textual and not a call graph. A call-graph
    //    derivation is disproportionate to a 1,032-line binary with two exits.
    // 3. A console call inside a non-comment string literal in bin/ would be a false
    //    positive. That is the loud direction — somebody would have to come and look —
    //    which is why it is acceptable and the two above are what get declared.
  });
});
