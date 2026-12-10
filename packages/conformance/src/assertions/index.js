// The assertion surface, as one import.
//
// Declared in this package's exports map as `@webnubs/conformance/assertions`. A
// consumer wiring the assertions into their own runner — rather than using the
// bundled command-line entry point — imports from here.

export {
  OUTCOMES,
  HARNESS_PATH,
  cantTell,
  describeThrown,
  ensureDefineRecorder,
  evaluateGuarded,
  fail,
  pass,
  result,
  streamedDefinesFor,
  withHarnessPage,
} from './support.js';

export {
  assertExportShape,
  assertNoSelfRegistration,
  assertSingleSubstrateCopy,
  assertTwoPinnedVersionsCoexist,
  describeExportsOnPage,
} from './module-topology.js';

export {
  assertFocusContract,
  assertFocusDeclines,
  assertOpenShadowRoot,
  assertWorksInForeignShadowRoot,
} from './element-contract.js';

export { assertMainModuleDoesNotRegister, assertSidecarRegisters } from './standalone.js';

// The telemetry tier's first assertion. It returns THREE results rather than one, which is
// why a consumer wiring the assertions into their own runner has to spread it the way
// `runProtocolSuite` does — all three questions are asked of one event stream from one
// attempt sequence, and three separate mounts would be asking about three different runs.
export { assertUnscoredResult } from './telemetry.js';

// The automated accessibility tier. `analyseRaw`, `deriveObservation` and `verdictFor`
// come with it deliberately: a consumer wiring the assertions into their own runner
// gets the graded assertion, and a consumer building their own report gets the same
// observation the verdict was derived from rather than a second analysis of a page
// that may have moved between them (CONFORM-007). `DERIVED_FLOOR_MARGIN` is exported
// so a report can PRINT the floor it applied — the floor itself is measured per run
// and there is nothing else to publish about it.
//
// `assertReorderOperation` and `REORDER_CANDIDATE_CHORDS` come from the same file because
// §5.2 of the same document is where its seven requirements live, and this directory keeps
// one file per specification section. It returns SEVEN results rather than one, so a
// consumer wiring the assertions into their own runner has to spread it the way
// `runProtocolSuite` does — all seven questions are asked of ONE discovered move operation
// on ONE widget, and seven separate mounts would be seven chances to discover something
// different. The candidate chord list is exported so a report can print the search space
// that was actually swept: a `cantTell` saying only "no chord moved anything" leaves a
// reader unable to tell a silent widget from a narrow sweep.
export {
  A11Y_TIER_REQUIREMENT,
  DERIVED_FLOOR_MARGIN,
  REORDER_CANDIDATE_CHORDS,
  analyseRaw,
  assertAutomatedAccessibility,
  assertReorderOperation,
  deriveObservation,
  verdictFor,
} from './accessibility.js';

// The container tier. It returns EIGHT results rather than one — the eight normative
// widget-target records of `09-container.md` — so a consumer wiring the assertions into
// their own runner has to spread it the way `runProtocolSuite` does. `CONTAINER_REQUIREMENTS`
// travels with it because the ORDER is part of the contract and because a consumer building
// their own report needs to know which identifiers a container run can produce before it has
// produced any.
//
// A CONSUMER WHO SUPPLIES NO PROPERTY BAG GETS EIGHT `cantTell`s AND NO BROWSER PAGE, AND THAT
// IS THE DESIGNED ANSWER RATHER THAN A DEGRADED ONE. Nothing in the specification says how a
// container learns what slots it holds, so the suite is told rather than guessing; a run that
// was told nothing has not asked for the arrangement the eight requirements are about, and
// saying so is not the same claim as saying the module passed them.
export { CONTAINER_REQUIREMENTS, assertContainerContract } from './container.js';

// The last two take no browser context and are called from the command line rather
// than from `runProtocolSuite` — a cross-run property cannot be computed inside a
// single run. They are exported here with the rest because a consumer wiring the
// assertions into their own runner needs every one of them, and because leaving them
// out of a barrel named "the assertion surface" would make the surface a subset of
// itself.
export {
  assertCallsOnlyDeclaredServices,
  assertCapabilityDeclaration,
  assertDiscoveryHandshake,
  assertPayloadsSurviveTransport,
  assertVerdictsSurviveAnUncooperativeHost,
  assertVerdictsSurviveTheTransport,
  assertVersionCompatibility,
} from './channel.js';
