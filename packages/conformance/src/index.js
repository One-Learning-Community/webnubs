// The package's programmatic surface, and the one function that ties it together.
//
// `bin/cli.js` is the command a stranger runs; this is what they import if they
// want the same run inside their own harness — a CI job that already manages
// browsers, or a registry that runs the suite against submitted widgets. The two
// share `runProtocolSuite`, so the command line can never check something the
// library does not, and neither can drift from the other.

export {
  DEFAULT_HOST,
  DEFAULT_PORT,
  ALLOW_REMOTE_ENV,
  DEFINE_BINDING_NAME,
  FRAME_PATH,
  renderFramePage,
  renderHarnessPage,
  resolveSubstrate,
  startServer,
} from './server.js';

// The deadline symbols are part of the published surface rather than an internal
// detail of the assertions. A third party embedding `runProtocolSuite` inherits the
// bound whether they ask for it or not, so they must be able to see what it is and
// move it without reaching into a subpath the package does not export.
export {
  ACQUISITION_DEADLINE_MARKER,
  DEFAULT_EVALUATION_TIMEOUT_MS,
  EVALUATION_DEADLINE_MARKER,
  OUTCOMES,
  HARNESS_PATH,
  assertPortTransportRoundTrips,
  cantTell,
  closeQuietly,
  describeThrown,
  ensureDefineRecorder,
  evaluateGuarded,
  evaluationTimeoutMs,
  fail,
  isBrowserWedged,
  pass,
  result,
  setEvaluationTimeout,
  streamedDefinesFor,
  withHarnessPage,
} from './assertions/support.js';

export {
  assertExportShape,
  assertNoSelfRegistration,
  assertSingleSubstrateCopy,
  assertTwoPinnedVersionsCoexist,
  describeExportsOnPage,
} from './assertions/module-topology.js';

export {
  assertFocusContract,
  assertFocusDeclines,
  assertOpenShadowRoot,
  assertWorksInForeignShadowRoot,
} from './assertions/element-contract.js';

export {
  assertMainModuleDoesNotRegister,
  assertSidecarRegisters,
} from './assertions/standalone.js';

// The telemetry tier's first assertion. It returns THREE results rather than one, and a
// consumer wiring it into their own runner has to spread it the way `runProtocolSuite`
// does below.
export { assertUnscoredResult } from './assertions/telemetry.js';

export { CONFIG_CHECK_REQUIREMENTS, assertConfigCheck } from './assertions/config-check.js';

// The container tier's one assertion. It returns EIGHT results rather than one, and a
// consumer wiring it into their own runner has to spread it the way `runProtocolSuite` does
// below. It is named here for the same reason `assertAutomatedAccessibility` is: the
// runtime-join check in tests/protocol.spec.js reads this file's SOURCE, and an exported
// assertion absent from it is one the suite does not run.
export { CONTAINER_REQUIREMENTS, assertContainerContract } from './assertions/container.js';

// The automated accessibility tier, and the four values a consumer needs to read its
// result rather than merely receive it. `assertAutomatedAccessibility` is named here
// because the runtime-join check in tests/protocol.spec.js reads this file's SOURCE:
// an exported assertion absent from it is one the suite does not run, and the
// emittable map would then be describing something the reporter never sees.
//
// `assertReorderOperation` arrives from the same file with the same obligation, and it
// returns SEVEN results rather than one. `REORDER_CANDIDATE_CHORDS` is named alongside it so
// that a report can print the search space the sweep actually covered — the assertion grades
// a keyboard requirement without knowing which keys the widget chose, and the width of the
// candidate set is the only thing that makes its `cantTell` readable.
export {
  A11Y_TIER_REQUIREMENT,
  DERIVED_FLOOR_MARGIN,
  REORDER_CANDIDATE_CHORDS,
  analyseRaw,
  assertAutomatedAccessibility,
  assertReorderOperation,
  deriveObservation,
  verdictFor,
} from './assertions/accessibility.js';

// The two cross-run assertions are re-exported here and deliberately NOT imported
// below, because nothing in this file calls them: a property over two whole runs
// cannot be computed inside `runProtocolSuite`, which produces one. Being named in
// this block is what satisfies the runtime-join check in tests/protocol.spec.js —
// every exported assertion has to appear in this file's source, or the emittable map
// is describing something the reporter never sees.
export {
  assertCallsOnlyDeclaredServices,
  assertCapabilityDeclaration,
  assertDiscoveryHandshake,
  assertPayloadsSurviveTransport,
  assertVerdictsSurviveAnUncooperativeHost,
  assertVerdictsSurviveTheTransport,
  assertVersionCompatibility,
} from './assertions/channel.js';

// `mergeAcrossRuns` and `RUN_MERGE_RULE` are published alongside `mergeAcrossEngines`
// and deliberately not instead of it. A third party embedding this package to run the
// suite twice needs both — the per-engine fold for one run's three browsers, and the
// cross-run fold for the comparison — and the rule itself is exported as a value so a
// report can print the table it applied rather than asserting that it applied one.
export {
  RUN_MERGE_RULE,
  exitCodeFor,
  formatSummary,
  mergeAcrossEngines,
  mergeAcrossRuns,
  sectionOf,
  summarise,
  writeResults,
} from './reporter.js';

import {
  assertExportShape,
  assertNoSelfRegistration,
  assertSingleSubstrateCopy,
  assertTwoPinnedVersionsCoexist,
} from './assertions/module-topology.js';
import {
  assertFocusContract,
  assertFocusDeclines,
  assertOpenShadowRoot,
  assertWorksInForeignShadowRoot,
} from './assertions/element-contract.js';
import {
  assertMainModuleDoesNotRegister,
  assertSidecarRegisters,
} from './assertions/standalone.js';
import {
  assertAutomatedAccessibility,
  assertReorderOperation,
} from './assertions/accessibility.js';
import { assertUnscoredResult } from './assertions/telemetry.js';
import { assertConfigCheck } from './assertions/config-check.js';
import { CONTAINER_REQUIREMENTS, assertContainerContract } from './assertions/container.js';
// Five of the seven channel assertions, and not the two cross-run ones. See the
// re-export block above for why the other two are absent from this list.
import {
  assertCallsOnlyDeclaredServices,
  assertCapabilityDeclaration,
  assertDiscoveryHandshake,
  assertPayloadsSurviveTransport,
  assertVersionCompatibility,
} from './assertions/channel.js';
import { ACQUISITION_DEADLINE_MARKER, cantTell, closeQuietly } from './assertions/support.js';

/**
 * Every requirement identifier each assertion can actually RETURN, keyed by the
 * assertion's exported name and listed in the order `runProtocolSuite` runs them.
 *
 * WHY THIS EXISTS. An assertion that owns four identifiers emits exactly one of them
 * per run, because the first branch that matches returns. Until this map, the other
 * three were simply ABSENT from the results file, so a registry reading the JSON
 * could not tell "this requirement does not apply to this widget" from "this
 * requirement was never evaluated" — and the printed requirement count varied per
 * run and per engine with nothing saying why. That is review finding WR-09.
 *
 * DERIVED FROM RETURN STATEMENTS, NOT FROM THE `// Covers:` COMMENTS, AND THE
 * DIFFERENCE IS DELIBERATE. Two identifiers are covered by an assertion and never
 * emitted by it: `MODULE-007` is the substrate-copy assertion's second identifier —
 * it is the requirement that a conformance assertion must count copies after
 * instantiation, which the existence of that assertion satisfies rather than
 * something it reports on — and `MODULE-019` is the coexistence assertion's third.
 * Adding either here would put an identifier in every results file that no branch
 * can ever produce, which is a different lie from the one this map removes. If a
 * later change makes one of them emittable, add it here in the same commit; do not
 * "fix" the difference by copying the covers comments.
 *
 * THE TWO CROSS-RUN ENTRIES LOOK LIKE THE MISTAKE THE PARAGRAPH ABOVE WARNS AGAINST
 * AND ARE NOT. `CHANNEL-020` and `CHANNEL-021` are each returned by a branch that can
 * genuinely produce them — `verdictForRunPair` in assertions/channel.js — but by an
 * assertion `runProtocolSuite` does not call, because a property over two whole runs
 * cannot be computed inside one of them. A run that did not request the isolated or
 * the uncooperative comparison therefore produces no result for them, the completion
 * pass below appends an unresolved entry saying so, and a reader learns the comparison
 * was never made rather than that the widget was fine. That is the honest answer and
 * it is exactly what this map exists to make possible.
 */
export const EMITTABLE_REQUIREMENTS = Object.freeze({
  assertExportShape: Object.freeze(['MODULE-011', 'MODULE-012', 'MODULE-013', 'MODULE-014']),
  assertNoSelfRegistration: Object.freeze(['MODULE-010']),
  // TWO IDENTIFIERS FROM ONE OBSERVATION, AND THIS IS THE ONE ASSERTION IN THE MAP THAT
  // RETURNS TWO RESULTS RATHER THAN ONE OF SEVERAL. MODULE-006 grades the widget
  // substrate's copy count; MODULE-028 grades the same property over every host-provided
  // runtime module. Both are here because the assertion genuinely returns both from every
  // branch it can reach — the three terminal faults carry one sentence to each, and the
  // counting branches grade two name sets from a single page observation — rather than
  // because the covers comment names them, which is what the paragraph above forbids.
  // `runProtocolSuite` spreads the pair into the results array.
  //
  // MODULE-029 IS DELIBERATELY ABSENT AND IS THE THIRD MEMBER OF THE SET THE PARAGRAPH
  // ABOVE OPENS WITH. Like MODULE-007 it obliges an assertion to EXIST — it requires a
  // conformance assertion to count, for each host-provided runtime module the page's
  // widgets import, the copies present after every widget has been instantiated — which
  // that assertion satisfies rather than reports. No branch can return it, and adding it
  // would put a verdict in every results file that nothing can produce. Its honest home
  // is the `review-verified` entry it now holds in spec/coverage.json.
  assertSingleSubstrateCopy: Object.freeze(['MODULE-006', 'MODULE-028']),
  assertTwoPinnedVersionsCoexist: Object.freeze(['MODULE-017', 'MODULE-018']),
  assertOpenShadowRoot: Object.freeze(['MODULE-020']),
  assertWorksInForeignShadowRoot: Object.freeze(['MODULE-030']),
  assertFocusContract: Object.freeze(['FOCUS-001', 'FOCUS-005']),
  assertFocusDeclines: Object.freeze(['FOCUS-002']),
  // FOUR FROM ONE PAGE: nothing interactive before a configuration, and the three things a
  // declared `checkConfig` must be. LIFECYCLE-027 is absent because it is a MAY.
  assertConfigCheck: Object.freeze([
    'LIFECYCLE-010',
    'LIFECYCLE-028',
    'LIFECYCLE-029',
    'LIFECYCLE-030',
  ]),
  assertSidecarRegisters: Object.freeze(['STANDALONE-008']),
  assertMainModuleDoesNotRegister: Object.freeze(['STANDALONE-009']),
  assertDiscoveryHandshake: Object.freeze(['CHANNEL-001', 'CHANNEL-006']),
  assertVersionCompatibility: Object.freeze(['CHANNEL-004', 'CHANNEL-005']),
  assertCapabilityDeclaration: Object.freeze(['CHANNEL-007', 'CHANNEL-008']),
  assertCallsOnlyDeclaredServices: Object.freeze(['CHANNEL-009']),
  assertPayloadsSurviveTransport: Object.freeze(['CHANNEL-018']),
  assertVerdictsSurviveTheTransport: Object.freeze(['CHANNEL-020']),
  assertVerdictsSurviveAnUncooperativeHost: Object.freeze(['CHANNEL-021']),
  // THE TIER RETURNS THIS IDENTIFIER FROM EVERY BRANCH, WHICH IS WHY IT BELONGS HERE
  // AND WHY IT IS ONE ENTRY RATHER THAN MANY. Every axe rule the engine reports lands
  // on `A11Y-020` and the rule identifiers go in the detail, so the tier's arrival adds
  // exactly one identifier to this map however many rules axe-core ships this week. A
  // tier that minted an identifier per rule would publish a requirement set that changes
  // whenever a dependency does, and the per-rule granularity a registry wants is kept by
  // the standards-vocabulary artifact instead — two output shapes carrying two
  // granularities, deliberately.
  assertAutomatedAccessibility: Object.freeze(['A11Y-020']),
  // THE TELEMETRY SECTION'S FIRST ENTRY, AND ITS THREE IDENTIFIERS ARE ALL GENUINELY
  // RETURNABLE — which is the test this map's opening paragraphs set and the reason
  // MODULE-007, MODULE-019 and MODULE-029 are absent from it. Every branch of
  // `assertUnscoredResult` returns three results in this order:
  //
  //   TELEMETRY-036 — pass when every `result.unscored` the widget emitted carried an empty
  //     payload, fail when one carried keys or a non-object, `cantTell` when it emitted none.
  //   TELEMETRY-037 — pass when the widget emitted `result.unscored` and no `result.scored`
  //     anywhere in the run, fail when it emitted both, `cantTell` when it never emitted
  //     `result.unscored` at all, because derivability is internal and the widget's own
  //     event is the only testimony to it a black-box suite can have.
  //   TELEMETRY-038 — pass when no single attempt carried both result verbs, fail when one
  //     did, `cantTell` when the widget reported no result of record at all.
  //
  // NONE OF THE THREE OBLIGES AN ASSERTION TO EXIST, which is the distinction that decides
  // membership here. All three are obligations on a WIDGET, gradable from what the widget
  // handed a host, so a register entry for any of them would be an excuse for work that has
  // been done. TELEMETRY-039 is deliberately not here and is not a register entry either:
  // it is a MAY addressed to an adapter, and a permission is not something to have coverage
  // for.
  //
  // `runProtocolSuite` spreads the three into the results array.
  assertUnscoredResult: Object.freeze(['TELEMETRY-036', 'TELEMETRY-037', 'TELEMETRY-038']),
  // §5.2's SEVEN, AND THEY ARE THE FIRST `A11Y` KEYBOARD REQUIREMENTS IN THIS PROJECT
  // BACKED BY AN ASSERTION RATHER THAN BY THE REGISTER. `A11Y-013` through `A11Y-018` — the
  // two selection patterns — are `target-not-yet-asserted` entries in spec/coverage.json and
  // remain so; nothing here changes that, and this map is not the place to imply otherwise.
  //
  // ALL SEVEN ARE GENUINELY RETURNABLE FROM A BRANCH, which is the test this map's opening
  // paragraphs set and the reason MODULE-007, MODULE-019 and MODULE-029 are absent from it.
  // Every path out of `assertReorderOperation` returns seven results in this order:
  //
  //   A11Y-023 — pass when the control that performed the move is natively keyboard-operable
  //     or some candidate chord did the work; fail when the only route found is a pointer;
  //     `cantTell` when the widget has no learner-arranged list.
  //   A11Y-024 — pass when activating a control rearranged the list; fail when a chord did
  //     and no control did, which is a move operation with no activatable control for it.
  //   A11Y-025 — pass when focus after the move was WITHIN the item that moved; fail when it
  //     reached a neighbour, the container, or nothing.
  //   A11Y-026 — pass when an extremity walk ended in a refusal with the order unchanged;
  //     fail when it brought back an arrangement already seen, which is a wrap.
  //   A11Y-027 — pass when every move and every refusal enqueued an announcement; fail on
  //     any silent one; `cantTell` when the widget never connected to a host.
  //   A11Y-028 — pass when every announcement carried the moved item's own rendered text and
  //     the announcements for one item at successive positions differ; fail on an unnamed
  //     item, on two identical announcements at different positions, or on two identical
  //     refusals at opposite extremities.
  //   A11Y-029 — pass when the chords acted on are exactly the chords cancelled, INCLUDING
  //     when both sets are empty; fail in either direction, each named separately.
  //
  // NONE OF THE SEVEN OBLIGES AN ASSERTION TO EXIST, which is the distinction that decides
  // membership here. All seven are obligations on a WIDGET, gradable from outside it, so a
  // register entry for any of them would be an excuse for work that has been done.
  //
  // `runProtocolSuite` spreads the seven into the results array.
  assertReorderOperation: Object.freeze([
    'A11Y-023',
    'A11Y-024',
    'A11Y-025',
    'A11Y-026',
    'A11Y-027',
    'A11Y-028',
    'A11Y-029',
  ]),
  // §9-container's EIGHT, AND THEY ARE EVERY NORMATIVE WIDGET-TARGET RECORD THAT DOCUMENT
  // HAS. `09-container.md` publishes thirty-one; twenty-two are `Target: host`, which this
  // suite has no tier to grade against, and the ninth widget-target record is `CONTAINER-006`,
  // a `MAY` — a permission, which is not something to have coverage for. The remaining
  // twenty-three keep the `target-not-yet-asserted` entries they hold in spec/coverage.json.
  //
  // ALL EIGHT ARE GENUINELY RETURNABLE FROM A BRANCH, which is the test this map's opening
  // paragraphs set and the reason MODULE-007, MODULE-019 and MODULE-029 are absent from it.
  // Every path out of `assertContainerContract` returns eight results in this order:
  //
  //   CONTAINER-001 — pass when the element contract still holds with the suite's children in
  //     the container's slots: an open shadow root, and a focus method taking no arguments and
  //     answering synchronously with a boolean. Fail when it holds only while empty, which is
  //     the case this requirement exists to close; `cantTell` when there is no root to read it
  //     through.
  //   CONTAINER-005 — fail on a registration during the run, on a hyphenated element the
  //     container constructed, or on a widget element in its tree the suite never supplied.
  //   CONTAINER-010 — fail when the container's own rendered, announced or recorded output
  //     carries a value derivable from the children's scores while the host pushed no
  //     aggregate; `cantTell` when only one slot was declared, so no child reported a score.
  //   CONTAINER-017 — fail on any read of a property of a slotted child or any call on one
  //     other than `focus`, watched over the child's whole prototype chain; `cantTell` when
  //     nothing could be watched.
  //   CONTAINER-022 — fail on a state write scoped to a child's identifier, or on one carrying
  //     a value derivable from what the children reported; `cantTell` when neither happened
  //     and there was nothing to store.
  //   CONTAINER-024 — fail on any own property or attribute a slotted child has that a child
  //     of the same class mounted outside any container does not.
  //   CONTAINER-026 — pass when the child holding focus had its own focus method called
  //     exactly once; fail when focus is inside a child whose method was never called;
  //     `cantTell` when this container moved focus into no child, because the requirement is
  //     conditional on its doing so.
  //   CONTAINER-027 — from a SECOND arrangement in which the current child declines. Fail on a
  //     second call to that child's method, on focus forced into it anyway, or on a `true`
  //     claiming a move that did not happen; `cantTell` when it was never offered focus.
  //
  // NONE OF THE EIGHT OBLIGES AN ASSERTION TO EXIST, which is the distinction that decides
  // membership here. All eight are obligations on a WIDGET — a container is a widget — gradable
  // from outside it, so a register entry for any of them would be an excuse for work that has
  // been done.
  //
  // `runProtocolSuite` spreads the eight into the results array.
  //
  // THE CONSTANT, NOT A THIRD COPY OF IT. The same eight identifiers are written down in
  // `assertions/container.js` as `CONTAINER_REQUIREMENTS` — which drives the `cantTell` vector
  // every unobserved path returns and the documented emission order — and in that module's
  // `// Covers:` comment, which tests/protocol.spec.js joins to THIS map. Restating them here
  // made three lists of which only two were tied together: the constant could drift from the
  // map and only an ordering assertion, on a path that has to run to notice, would say so.
  // Imported so the drift is not expressible.
  assertContainerContract: CONTAINER_REQUIREMENTS,
});

/**
 * Append a `cantTell` for every emittable identifier a results array does not carry.
 *
 * Called at the end of a normal run and again by the command line's top-level
 * backstop, so that a run which ended before it finished still produces a results
 * file naming every requirement it could have reported on. A consumer can then
 * distinguish "not evaluated" from "not present", which is the whole of WR-09.
 *
 * Every appended entry carries an outcome from the closed set, so the reporter's
 * counter — which increments a fixed three-key object — cannot be handed a key it
 * does not have and cannot produce a non-numeric total.
 *
 * @param {object[]} results The results a run produced, in the order it produced them.
 * @param {string} detail Why the appended identifiers were not separately evaluated.
 * @returns {object[]} The input followed by the missing identifiers, in map order.
 */
export function completeResults(results, detail) {
  const present = new Set();
  for (const entry of results) {
    if (entry && typeof entry.requirementId === 'string') present.add(entry.requirementId);
  }

  const completed = [...results];
  for (const identifiers of Object.values(EMITTABLE_REQUIREMENTS)) {
    for (const identifier of identifiers) {
      if (present.has(identifier)) continue;
      present.add(identifier);
      completed.push(cantTell(identifier, detail));
    }
  }
  return completed;
}

/**
 * Run the whole protocol tier against one widget in one browser context.
 *
 * Sequential rather than concurrent, deliberately. Each assertion opens its own
 * page, and running them in parallel would put several widget instances in flight
 * against one server for no benefit a third party would notice — the whole run is
 * a few seconds. A suite that is hard to reason about when it fails is a suite
 * people stop running.
 *
 * @param {import('playwright').BrowserContext} context
 * @param {object} options
 * @param {string} options.widgetUrl The main module, as served by the harness.
 * @param {string|null} [options.compareUrl] A second pinned build of the same widget.
 * @param {string|null} [options.sidecarUrl] The registration sidecar, if there is one.
 * @param {string} [options.suggestedTagName] The name the main module exports.
 * @param {boolean} [options.thirdParty] Apply the reserved-prefix rule (MODULE-013).
 * @param {'cooperative'|'uncooperative'} [options.hostMode] Whether the host the
 *   channel assertions build answers, or delays and refuses and sometimes never
 *   answers at all. The uncooperative host's badness is drawn from `seed`.
 * @param {'same-realm'|'isolated'} [options.transport] Whether a granted host-service
 *   call is a direct call or a frame across a real message port.
 * @param {string} [options.seed] The run seed a report prints and accepts back.
 * @param {string} [options.engine] The browser engine name. One axis of the seed's
 *   fan-out, so three engines draw three streams rather than sharing one.
 * @param {(observed: {url: string, raw: any[], state: string}) => void} [options.onRawAnalysis]
 *   Where the accessibility tier's per-state analyses go, for a caller assembling the
 *   standards-vocabulary artifact. Optional and absent by default: a caller who wants only
 *   verdicts pays nothing, and the tier runs identically either way. It is passed to that
 *   one assertion explicitly rather than folded into `run` below, because `run` reaches
 *   five channel assertions that have no analysis to report and no business being handed a
 *   sink for one.
 * @param {Record<string, unknown>|null} [options.containerProperties] The properties a host
 *   sets on a CONTAINER before it renders — the slot list among them. Absent by default, and
 *   absent for every ordinary widget: a leaf needs none and a container that is handed none
 *   declares no named slot, so the container tier reports eight `cantTell`s with the reason.
 *   The suite is TOLD rather than deriving this because nothing in the specification says how
 *   a container learns what slots it holds; hard-coding a property name here would specify
 *   that mechanism by accident, inside a grader. See src/assertions/container.js.
 * @param {unknown} [options.widgetConfig] The configuration the operator supplied with
 *   `--config`, set on the widget as a host sets `config` (LIFECYCLE-008). `null` by default,
 *   and then the suite supplies none: it invents no content, for the reason below. Handed to
 *   the two tiers that grade what a widget renders and emits, the accessibility tier and the
 *   telemetry probe; the rest grade the module and the channel, which content does not change.
 * @returns {Promise<object[]>}
 */
export async function runProtocolSuite(
  context,
  {
    widgetUrl,
    compareUrl = null,
    sidecarUrl = null,
    suggestedTagName = '',
    thirdParty = true,
    hostMode = 'cooperative',
    transport = 'same-realm',
    seed = '0',
    engine = 'unknown',
    onRawAnalysis,
    containerProperties = null,
    widgetConfig = null,
  },
) {
  const substrateUrls = compareUrl ? [widgetUrl, compareUrl] : [widgetUrl];

  // WHAT A COMPARISON RUN CHANGES, AND WHAT IT DELIBERATELY DOES NOT. Only the five
  // channel assertions take this, because only they build a host — and that is not a
  // gap in the comparison, it is the comparison being honest about its own reach. The
  // other nine grade module topology, the element contract and standalone
  // registration, none of which involves a host service at all, so their verdicts are
  // invariant under both axes BY CONSTRUCTION rather than by measurement. A run that
  // pretended otherwise would report agreement it had not earned.
  const run = { hostMode, transport, seed, engine };

  const results = [
    await assertExportShape(context, widgetUrl, { thirdParty }),
    await assertNoSelfRegistration(context, widgetUrl),
    // SPREAD, BECAUSE THIS ONE RETURNS A PAIR. MODULE-006 and MODULE-028 are the same
    // count taken over two name sets, and they must come from one observation of one
    // page rather than from two assertions that each open their own — a second page is
    // a second observation of something that may have moved, which CONFORM-007 forbids
    // reporting from. The order inside the pair is the order it documents.
    ...(await assertSingleSubstrateCopy(context, substrateUrls)),
    await assertTwoPinnedVersionsCoexist(context, widgetUrl, compareUrl),
    await assertOpenShadowRoot(context, widgetUrl),
    await assertWorksInForeignShadowRoot(context, widgetUrl),
    await assertFocusContract(context, widgetUrl),
    await assertFocusDeclines(context, widgetUrl),
    // SPREAD, BECAUSE THIS ONE RETURNS FOUR, from one page: the operator's configuration is
    // one of the configurations `checkConfig` is asked about.
    ...(await assertConfigCheck(context, widgetUrl, {
      config: widgetConfig === null ? undefined : widgetConfig,
    })),
    await assertSidecarRegisters(context, { sidecarUrl, suggestedTagName }),
    await assertMainModuleDoesNotRegister(context, { mainUrl: widgetUrl }),
    await assertDiscoveryHandshake(context, widgetUrl, run),
    await assertVersionCompatibility(context, widgetUrl, run),
    await assertCapabilityDeclaration(context, widgetUrl, run),
    await assertCallsOnlyDeclaredServices(context, widgetUrl, run),
    await assertPayloadsSurviveTransport(context, widgetUrl, run),
    // SPREAD, BECAUSE THIS ONE RETURNS THREE. TELEMETRY-036, TELEMETRY-037 and
    // TELEMETRY-038 are three questions about ONE event stream from ONE attempt sequence,
    // and three assertions that each mounted the widget separately would be asking about
    // three different runs — a widget whose behaviour varied between them could pass each
    // identifier on a different page. The order inside the triple is the order the
    // assertion documents.
    ...(await assertUnscoredResult(context, widgetUrl, {
      config: widgetConfig === null ? undefined : widgetConfig,
    })),
    // THE AUTOMATED ACCESSIBILITY TIER, RUN BY DEFAULT AND ON EVERY ENGINE.
    //
    // UNCONDITIONAL, AND THERE IS NO FLAG TO TURN IT OFF. Running the suite against any
    // widget must produce axe-core results executed in real browsers; a suppressible
    // tier is the negotiated gate by another name, and the documentation already
    // promises there is nothing to configure about it.
    //
    // ON ALL THREE ENGINES LIKE EVERY OTHER ASSERTION, AND THE REASON IS CONTRAST. Most
    // axe results are near enough engine-independent that a single-engine tier would
    // look adequate. Colour contrast is not: it is read from computed style and layout,
    // which is exactly what three engines can disagree about. The worst-first
    // cross-engine merge already handles a disagreement, and it reports which engine
    // said what, so a widget that fails on one of the three supported engines has failed
    // rather than quietly narrowed the support claim.
    //
    // LAST IN THE ARRAY BECAUSE IT IS THE MOST EXPENSIVE. It mounts a widget and runs an
    // analysis per driven state, so an ordinary run's cheaper verdicts are already in
    // hand by the time it starts.
    //
    // AND IT IS THE ONE ASSERTION HANDED THE ARTIFACT SINK. The vocabulary artifact is
    // built from the SAME observation this verdict came from — a second analysis for it
    // would be a second observation of a page that may have moved between the two, which
    // is what `CONFORM-007` forbids reporting from. The sink is optional; when no caller
    // supplies one the tier behaves exactly as it did before it existed.
    await assertAutomatedAccessibility(context, widgetUrl, {
      ...run,
      onRawAnalysis,
      config: widgetConfig === null ? undefined : widgetConfig,
    }),
    // SPREAD, BECAUSE THIS ONE RETURNS SEVEN. §5.2's clauses are seven questions about ONE
    // discovered move operation on ONE widget, and seven assertions that each rediscovered
    // it would be seven chances to discover something different — a widget whose control
    // sweep found one control on one page and another on the next could pass each clause
    // about a different operation. The order inside the seven is the order the assertion
    // documents, which is the specification's.
    //
    // NO CONFIGURATION IS PASSED, AND THAT IS THE SAME REFUSAL `mountForAnalysis` MAKES.
    // This function knows nothing about any widget's configuration shape and inventing one
    // would be widget knowledge by another name. (An operator's `--config` reaches the
    // telemetry and accessibility tiers above; it is not passed here, because this
    // assertion's graded evidence lives with its purpose-built controls.) The consequence is stated rather than
    // discovered: a reference widget mounted with no configuration renders no list, so this
    // assertion reports seven honest `cantTell`s for it here, and the grading evidence lives
    // in tests/protocol.spec.js against purpose-built controls — exactly where the telemetry
    // tier's does.
    ...(await assertReorderOperation(context, widgetUrl)),
    // SPREAD, BECAUSE THIS ONE RETURNS EIGHT. §9's eight normative widget-target records are
    // eight questions about ONE container holding ONE set of children, and eight assertions
    // that each mounted the container separately would be asking about eight arrangements — a
    // container whose behaviour varied between them could pass each identifier on a different
    // page, which is what CONFORM-007 forbids reporting from. The order inside the eight is
    // the order the assertion documents.
    //
    // CALLED ON EVERY RUN AND NOT ONLY IN CONTAINER MODE, WHICH IS WHY IT IS HERE AND NOT ONLY
    // IN THE COMMAND LINE. Every results file carries all eight identifiers, whatever the
    // module: an identifier missing from a results file and an identifier the run could not
    // observe are different claims, and only one of them is honest. That is the same
    // discipline `assertReorderOperation` follows for a widget with no learner-arranged list.
    //
    // WHAT IT COSTS ON AN ORDINARY RUN IS NOTHING, and that is a property rather than an
    // accident. Without a property bag the assertion returns eight `cantTell`s naming the
    // reason and opens no page at all — see the early return in assertions/container.js, which
    // carries the argument and the measurement that made it worth writing down.
    //
    // THE PROPERTY BAG IS THE ONE THING THE SUITE CANNOT DERIVE. Nothing in the specification
    // says how a container learns what slots it holds, so the operator supplies the properties
    // a host sets on this container and the suite applies them verbatim. Absent by default;
    // `bin/cli.js` reads it from the file the container-mode environment variable names.
    ...(await assertContainerContract(context, widgetUrl, { containerProperties })),
  ];

  // The completion pass. Every identifier the executed assertions could have emitted
  // now carries a verdict, so a requirement cannot vanish from the report merely
  // because the assertion that owns it reported against a sibling identifier.
  //
  // TWO SENTENCES RATHER THAN ONE, BECAUSE THERE ARE NOW TWO REASONS AN IDENTIFIER CAN
  // BE UNEVALUATED AND THEY ARE NOT THE SAME FACT. The original reason is a sibling
  // identifier: an assertion owning several returns one of them, so the others were
  // never reached. The second arrived with the cross-run properties, which no single
  // run can evaluate at all — a reader who was told the sibling story about one of
  // those would go looking for an assertion that had already run, and would not find it.
  return completeResults(
    results,
    'not separately evaluated on this run. Either the assertion that owns this requirement ' +
      'reported against a different identifier it also owns, so this one was never reached; ' +
      'or the requirement is a property over two whole runs — a comparison of this run ' +
      'against a second one under a different transport or a different host — and this run ' +
      'was not asked for that comparison, so there was nothing to compare it with. ' +
      'Both are "not evaluated" and neither is "not applicable": the two are different ' +
      'claims and a results file that omitted the identifier made them indistinguishable.',
  );
}

/**
 * Whether a run met a browser that stopped loading pages.
 *
 * Read from the serialised detail rather than a field because the marker travels inside a
 * `cantTell` sentence, and a detail can be a string or an object that embeds one.
 *
 * @param {object[]} results
 * @returns {boolean}
 */
function metAWedgedBrowser(results) {
  return results.some((entry) =>
    JSON.stringify(entry?.detail ?? '').includes(ACQUISITION_DEADLINE_MARKER),
  );
}

/**
 * One suite run in its own context, with the run's analyses held back.
 *
 * HELD BACK, NOT FORWARDED AS THEY ARRIVE, because the run may be discarded. A sink that
 * received a discarded run's analyses would publish observations of a run whose verdicts
 * were thrown away, and nothing in the artifact could tell them apart.
 *
 * @param {import('playwright').Browser} browser
 * @param {object} contextOptions
 * @param {Parameters<typeof runProtocolSuite>[1]} suiteOptions
 * @returns {Promise<{results: object[], forward: () => void}>}
 */
async function runInOwnContext(browser, contextOptions, suiteOptions) {
  const sink = suiteOptions.onRawAnalysis;
  const held = [];
  const context = await browser.newContext(contextOptions);
  try {
    const results = await runProtocolSuite(context, {
      ...suiteOptions,
      onRawAnalysis: sink === undefined ? undefined : (observed) => void held.push(observed),
    });
    return {
      results,
      forward: () => {
        if (sink !== undefined) for (const observed of held) sink(observed);
      },
    };
  } finally {
    await closeQuietly(context, 'browser context');
  }
}

/**
 * Run the suite in a browser, and repeat it once in a fresh browser if this one wedged.
 *
 * WHY A FRESH BROWSER AND NOT A FRESH CONTEXT (F-99, measured 2026-10-02). A WebKit browser
 * can stop sending navigations; once it has, a new page and a new context in it hang the
 * same way, and a newly launched browser loads at once. The harness bounds the wait and
 * marks the result with `ACQUISITION_DEADLINE_MARKER`; this function is the recovery, and it
 * lives here rather than in the harness because only the code that launches browsers knows
 * how to launch another one.
 *
 * A REPEAT IS SOUND BECAUSE THE WEDGED RUN OBSERVED NOTHING after the wedge: no page loaded,
 * so no widget code ran. The first run's results are discarded whole rather than merged —
 * a merge would report a run that never happened.
 *
 * ONCE. A fresh browser that wedges too is reported as it is, with its marked `cantTell`s;
 * a loop would hide a browser that is broken for good. A relaunch that fails returns the
 * first run, for the same reason.
 *
 * The browser passed in is never closed or replaced here: it belongs to the caller. It stays
 * marked as wedged (`isBrowserWedged`), so a caller that keeps one browser across runs should
 * replace it once `rerun` is true.
 *
 * @param {import('playwright').Browser} browser
 * @param {object} contextOptions Passed to `newContext` for both runs; in practice
 *   `{ baseURL }`.
 * @param {Parameters<typeof runProtocolSuite>[1]} suiteOptions
 * @param {import('playwright').LaunchOptions} [launchOptions] Passed to the relaunch, so the
 *   fresh browser is configured like the caller's (an `executablePath`, a `channel`, `args`).
 * @returns {Promise<{results: object[], rerun: boolean}>}
 */
export async function runProtocolSuiteInBrowser(
  browser,
  contextOptions,
  suiteOptions,
  launchOptions = {},
) {
  const first = await runInOwnContext(browser, contextOptions, suiteOptions);
  if (!metAWedgedBrowser(first.results)) {
    first.forward();
    return { results: first.results, rerun: false };
  }

  let fresh;
  try {
    fresh = await browser.browserType().launch(launchOptions);
  } catch {
    first.forward();
    return { results: first.results, rerun: false };
  }

  // A REPEAT THAT THROWS RETURNS THE FIRST RUN, for the reason a failed launch does: the
  // first run's marked results are an honest report, and a rejection here would replace
  // them with nothing.
  let second;
  try {
    second = await runInOwnContext(fresh, contextOptions, suiteOptions);
  } catch {
    first.forward();
    return { results: first.results, rerun: false };
  } finally {
    await closeQuietly(fresh, 'fresh browser');
  }
  second.forward();
  return { results: second.results, rerun: true };
}
