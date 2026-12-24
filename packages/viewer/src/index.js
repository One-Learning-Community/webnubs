// `createViewer` — the whole configuration surface, and a boot sequence whose ORDER is
// the design rather than an implementation detail.
//
// ── THE CONFIGURATION SURFACE IS ONE CALL, AND EVERY VALUE IS A PARAMETER (D-12) ──
//
// Origins, the manifest, the adapter, the root node, the content, and the scheduler all
// arrive as construction arguments. There is no default, no environment read, and no
// global anywhere below. That is what makes two of this package's claims STRUCTURAL
// rather than grep-enforced: the viewer cannot resolve a module without having been
// handed an origins table, so "no hardcoded origin" is a property of the signature; and
// it cannot build its allocator without the adapter's declared capacity, so "the viewer
// holds no budget of its own" is a property of the same signature. It is also what makes
// the self-hosted mirror testable by passing a different object rather than by setting a
// flag — there is no mirror-only code path to leave unexercised.
//
// `packages/widget-base/src/channel.js` established the discipline and the factory shape;
// `origins.js`, `register.js`, `announce.js`, `context.js`, `allocator.js` and `host.js`
// each follow it, which is why none of them needs a global to be tested against.
//
// ── THE BOOT ORDER, AND WHAT EACH POSITION BUYS ──
//
//   1. PLANT THE PAGE MARKER, synchronously, as the first statement, before anything
//      that can throw and before the first dynamic import. The failure the marker exists
//      to catch is that this function did not finish — a module that 404'd, an integrity
//      refusal, scripts in the wrong order — so only something set before the risky work
//      survives it. A marker planted later is absent in precisely the case it was written
//      for, and the page goes back to looking exactly like a bare one (D-15).
//
//   2. MOUNT THE PAGE'S ONE LIVE REGION, build the announcer over it, and build the focus
//      queue on the same scheduler. The announcer is GATED until boot finishes, so a page
//      of six widgets does not narrate its own construction (UI-SPEC M-4). The gate reuses
//      the announcer's existing focus gate rather than adding a second mechanism: a queue
//      that already knows how to hold a turn back is a queue that can hold one back for
//      this reason too.
//
//   3. ATTACH THE DISCOVERY LISTENER, before any element is registered and before any
//      element is connected to the page. STANDALONE-011 requires exactly that ordering,
//      and the reason is CHANNEL-006: discovery happens once per element and its outcome
//      is final, so a widget that upgraded before the listener existed adopts the no-op
//      host for the rest of the page's life with nothing anywhere reporting it.
//
//   4. RUN THE BLOB-IMPORT PROBE ONCE, before any widget is fetched. On a page whose
//      policy omits the blob scheme every verified import fails identically, and ten
//      widgets produce ten reports an operator has to infer the cause from. One probe
//      produces ONE diagnostic naming the policy and the enforcement point, and boot stops
//      there rather than fetching bytes it has already established it cannot verify
//      (D-14, INTEGRITY-011).
//
//   5. RESOLVE EACH MOUNT POINT INDEPENDENTLY. A hash mismatch at one costs that mount
//      point and no other (UI-SPEC M-3). `chrome/mount.js` is what makes this structural:
//      its `mount()` does not reject, so there is no catch for a caller to forget.
//
// ── THE FENCE WAS TAKEN DOWN DELIBERATELY, AND WHERE THE NEW ONE STANDS ──
//
// Until Phase 05.4 this header said that the viewer instantiates no child widgets, fills no
// named region inside another widget, and combines no child scores into a parent's — and
// that `spec/protocol/09-container.md` was written with nothing implementing it. That is no
// longer true and the paragraph is replaced rather than deleted, because a reader who
// remembers the fence is owed the reason it moved: PROJECT.md's seventeenth key decision
// admits the container to v1 as `WIDG-07` and `VIEW-06`.
//
// So this viewer DOES instantiate a container's children, assign each to its named slot,
// and combine their scores. What it does not do, and the new fence:
//
//   * A CONTAINER NEVER INSTANTIATES ANYTHING. CONTAINER-004 puts child instantiation on
//     the host and CONTAINER-005 forbids the container constructing, defining, importing or
//     instantiating a child. A child is mounted through the SAME path as a top-level widget
//     — origin resolution, integrity verification, the install gate, `customElements.define`
//     — so the set of modules on a page stays a property of the manifest an administrator
//     approved rather than of anybody's widget code.
//   * THE SLOT IS ASSIGNED BY THE HOST, ON THE CHILD'S SIDE OF THE BOUNDARY. See
//     `mountChildren` below. That is what makes CONTAINER-005, CONTAINER-017 and
//     CONTAINER-024 satisfied by there being no code in the container at all — the same
//     guarantee-by-absence `context.js` argues for.
//   * THE ARITHMETIC IS HERE AND NOWHERE ELSE. `./aggregate.js` owns it, CONTAINER-010
//     forbids a container performing it, and the container receives a finished number.
//   * NESTING TO ANY DEPTH (CONTAINER-032). A container's child may itself be a container;
//     its aggregate lifts into the parent and its gate aspects derive from its slots.
//     `./container-plan.js` refuses claims that form a cycle (ENVELOPE-047).
//
// ── THREE LITERALS ARE DUPLICATED FROM THE WIDGET SUBSTRATE, DELIBERATELY ──
//
// The discovery event type, the announced protocol revision, and the four declarable
// service names all exist in `packages/widget-base/src/codes.js` and are written out
// again below rather than imported. `marker.js` takes the same trade and its header
// carries the full argument: a widget written by a third party, with no knowledge of this
// toolchain, reads these from the specification, and a viewer that imported the reference
// client would make every widget's handshake depend on it. `test/protocol-parity` reads
// the substrate's copies as text and asserts all three agree, which is what keeps two
// copies a design rather than a typo waiting to happen — and one of the three fails in a
// particularly unhelpful direction, because a stale announced revision makes every
// current widget refuse this host and report it as its own conformance failure.

import { createAggregateLedger } from './aggregate.js';
import { createAllocator } from './allocator.js';
import { createAnnouncer, createLiveRegion } from './announce.js';
import { blobImportAvailable } from './blob-probe.js';
import { ContainerPlanError, depthOf, flatPlan, planContainers } from './container-plan.js';
import { applyChildAvailability, applyContainerPush } from './container-push.js';
import {
  NO_ASPECTS_OBSERVED,
  aspectsAfter,
  checkGates,
  containerAspects,
  evaluateGates,
} from './gating.js';
import { createMountPoint, createStackHost, createWidgetStack } from './chrome/mount.js';
import { createOverBudgetNotice } from './chrome/notice.js';
import {
  containerResult,
  decodeRecord,
  encodeRecord,
  leafResult,
  observationAfter,
  replayEvents,
  sameResult,
} from './host-record.js';
import { createRecordWriter } from './record-writer.js';
import {
  applyPreferences,
  embedderPreferences,
  observePreferences,
  readPreferencesFor,
} from './chrome/preferences.js';
import { createContextTable } from './context.js';
import { createFocusQueue } from './focus-queue.js';
import { createHostServices } from './host.js';
import { plantHostExpectedMarker } from './marker.js';
import { resolveModuleReference } from './module-ref.js';
import { createOriginResolver } from './origins.js';
import { resolveElement } from './register.js';
import { applyTokens, hostTokens } from './tokens.js';
import VIEWER_EN from './i18n/en.json' with { type: 'json' };
import VIEWER_AUTHOR_OVERRIDES from './i18n/en-author.json' with { type: 'json' };

export { VIEWER_EN };

/**
 * The catalog for a page where an author reads the notices, such as an editor's preview. It is
 * `VIEWER_EN` with the mount refusal addressed to someone who can act on it: the file's URL, and
 * one sentence for the refusal's code (`viewer/mount/cause/<code>`). The learner catalog has no
 * cause sentences, which is what keeps them off a learner's screen. Pass it as `strings`.
 */
export const VIEWER_AUTHOR_EN = Object.freeze({ ...VIEWER_EN, ...VIEWER_AUTHOR_OVERRIDES });

export { checkConfigWith, loadWidgetClasses } from './check.js';

/**
 * The discovery event type, fixed normatively by CHANNEL-001.
 *
 * Duplicated from the substrate's `HOST_EVENT_TYPE`. See this file's header.
 */
const HOST_EVENT_TYPE = 'webnubs:host';

/**
 * The specification revision this host announces (CHANNEL-003).
 *
 * NOT DECORATION. CHANNEL-004 has a widget compare its own revision against this one and
 * CHANNEL-005 has it REFUSE a host whose minor is below its own — so a viewer announcing
 * a stale revision refuses every current widget on the page and reports it as the
 * widget's fault. The parity assertion in the boot test is what keeps that from happening
 * quietly.
 */
const VIEWER_PROTOCOL_REVISION = '0.10.0-draft';

/**
 * The four services a widget may declare and therefore may call (CHANNEL-008).
 *
 * Closed, frozen, and checked BEFORE any name from it is used to index the bound
 * services. The ordering is the security property rather than a style preference:
 * `constructor` and `__proto__` both resolve to something callable on almost any object,
 * so a name validated after it has been used as an index is a name that has already
 * become a function.
 */
const DECLARABLE_SERVICES = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/**
 * The capacity a viewer running with no adapter at all declares.
 *
 * THIS IS NOT A BUDGET AND IT IS NOT A PLATFORM'S LIMIT. It is the absence of one,
 * written in the only way an allocator that refuses to be built without a capacity can
 * accept it. A viewer with no adapter is a standalone preview: nothing is persisted
 * anywhere, so there is no store whose capacity could be exceeded and no learner whose
 * work could be lost by exceeding it. STATE-011's prohibition is on the viewer clamping a
 * store to a number the store never agreed to; there is no store here to clamp.
 */
const PREVIEW_CAPACITY_BYTES = Number.MAX_SAFE_INTEGER;

/** How that capacity is labelled in the operator report (STATE-018). */
const PREVIEW_CAPACITY_PROVENANCE = 'viewer-preview-no-adapter';

/**
 * Refuse a service the widget did not declare (CHANNEL-010).
 *
 * A named function per refusal site rather than a proxy trap, following
 * `packages/widget-base/src/grant.js`: a trap frame is anonymous in a stack trace and
 * opaque in a debugger, so the refusal a developer actually hits would arrive from
 * nowhere in particular. The set is closed at four, so naming them costs nothing.
 *
 * @param {string} serviceName
 * @param {string} widgetName
 * @returns {() => never}
 */
function refuseUndeclared(serviceName, widgetName) {
  return function undeclaredService() {
    throw new Error(
      `${widgetName} called the host service "${serviceName}" without declaring it. ` +
        'CHANNEL-008 makes the declaration the whole of a widget’s authority and ' +
        'CHANNEL-010 makes the host attenuate against it, so this is a defect in the ' +
        'widget’s manifest rather than a runtime condition — it is loud during ' +
        'development rather than a resolved failure a widget could learn to ignore.',
    );
  };
}

/**
 * The attenuated grant one widget receives (CHANNEL-008, CHANNEL-010).
 *
 * Written here rather than imported from `packages/widget-base/src/grant`, on the same
 * terms the conformance suite's host states for its own copy: a host that imported the
 * reference client's attenuation could not fail a reference client whose attenuation was
 * wrong, and a widget written without that package never calls it at all — so the host's
 * own refusal is the whole of the enforcement for exactly the implementer this project
 * exists for.
 *
 * ── AT MODULE SCOPE, AND EXPORTED, BECAUSE THE KEY LIST IS A SECURITY BOUNDARY ──
 *
 * The grant is the entire surface a widget may call. Its key list is therefore an
 * invariant somebody should be able to assert cheaply, and while this function was a
 * closure inside `createViewer` the only way to reach it was to boot a whole viewer in a
 * real browser. An invariant that costs a browser to check is an invariant that gets
 * checked once. Here it is a pure function of what it is handed, so the node tier can
 * hold the line: `packages/viewer/test/preferences-grant.test.js` is that assertion.
 *
 * ── THE KEY LIST COMES FROM `DECLARABLE_SERVICES` AND NEVER FROM `bound` ──
 *
 * Note which object is walked below. A builder that enumerated the bound services would
 * hand a widget whatever the host happened to have bound, so a host-initiated operation
 * added to the binding one day would become widget-callable the same day, silently, with
 * no requirement behind it and nothing to fail. Walking the closed list means widening the
 * set is an edit to the list — which is the thing every parity and coverage check in this
 * repository already watches.
 *
 * @param {Readonly<Record<string, Function>>} bound The services already bound to one
 *   element. May carry more members than the declarable four; the extras are not reachable
 *   through the returned object, which is the point.
 * @param {readonly string[] | undefined} declared What the widget asked for.
 * @param {string} widgetName The widget's own name, used only in refusals.
 * @param {() => void} afterWriteState Run after every state write settles, in a `finally`.
 * @returns {Readonly<Record<string, Function>>}
 */
export function buildViewerGrant(bound, declared, widgetName, afterWriteState) {
  const names = declared ?? [];

  for (const name of names) {
    if (!DECLARABLE_SERVICES.includes(name)) {
      throw new Error(
        `${widgetName} declared the host service "${String(name)}", which does not ` +
          `exist. The declarable services are: ${DECLARABLE_SERVICES.join(', ')}.`,
      );
    }
  }

  const granted = new Set(names);

  /**
   * The state write, with the banner re-synced after the store has answered.
   *
   * THE OTHER EDGE OF THE CONDITION, AND THE ONLY PLACE THE VIEWER CAN SEE IT.
   * `host.js` raises a request on a refusal and removes the widget from its set on a
   * write the store accepted — but the removal notifies nobody, so without this wrapper
   * a recovered widget stays named on the banner until the next refusal happens to
   * redraw it. The wrapper adds no policy: the caller's callback re-reads the single copy
   * of that fact.
   *
   * The result is returned untouched, so nothing a widget branches on is changed by
   * being observed.
   *
   * @param {...unknown} args
   * @returns {Promise<object>}
   */
  async function writeStateAndSync(...args) {
    try {
      return await bound.writeState(...args);
    } finally {
      // In a `finally` for the reason the focus queue's counter is: a store that threw
      // must not leave the banner permanently out of step with the ledger.
      afterWriteState();
    }
  }

  /** @type {Record<string, Function>} */
  const grant = {};
  for (const name of DECLARABLE_SERVICES) {
    const service = name === 'writeState' ? writeStateAndSync : bound[name];
    grant[name] = granted.has(name) ? service : refuseUndeclared(name, widgetName);
  }

  return Object.freeze(grant);
}

/**
 * Normalise the manifest into a digest-keyed lookup.
 *
 * ── WHAT THE MANIFEST IS, AND WHY IT IS KEYED ON THE DIGEST ──
 *
 * It is the install-time record: the audit artifact produced when an administrator
 * deliberately installed a widget against a pinned, hashed source. Its key is the
 * module's `integrity` digest, which is to say the key IS the content hash — the project
 * constraint reads "the manifest pins content hashes, not origins", and a manifest keyed
 * on a URL would be pinning an origin under another name. Where the bytes are fetched
 * from is the ORIGINS table's business and the two are separate arguments for that
 * reason.
 *
 * A `Map`, because the key arrives in the content envelope and is therefore data from
 * outside this process — `channel.js` lines 66-74 give the rule and the reason.
 *
 * SUPPLYING ONE TURNS ON AN INSTALL GATE, AND THAT IS DELIBERATE. A digest the manifest
 * does not carry is a widget nobody installed, and it is refused on the ordinary mount
 * surface. A manifest consulted only for a display name would be an audit record nothing
 * enforces, which is this project's own idiom about optional integrity applied one layer
 * out. Omitting the manifest omits the gate, which is the standalone-preview case.
 *
 * @param {Record<string, {title?: string, configVersion?: number, tokens?: Array<{name: string, syntax: string, default?: string}>}> | Map<string, object> | undefined} manifest
 * @returns {Map<string, {title?: string, configVersion?: number}> | undefined}
 */
function toManifestMap(manifest) {
  if (manifest === undefined || manifest === null) return undefined;
  if (manifest instanceof Map) return new Map(manifest);
  if (typeof manifest !== 'object') {
    throw new TypeError(
      'The manifest is the install-time record, keyed by each installed module’s ' +
        'integrity digest. It must be an object or a Map; there is no default, because a ' +
        'manifest the viewer invented would be an audit record with nobody behind it.',
    );
  }
  return new Map(Object.entries(manifest));
}

/**
 * Build a viewer.
 *
 * @param {object} options
 * @param {Record<string, string> | Map<string, string>} options.origins Origin name to
 *   base URL (D-12). No default and no fallback. A content reference names WHICH
 *   configured origin; it never names WHAT origin.
 * @param {Record<string, object> | Map<string, object>} [options.manifest] The
 *   install-time record, keyed by integrity digest. See {@link toManifestMap}.
 * @param {object} [options.adapter] The telemetry and state adapter, already constructed
 *   by the embedder. Its `capacityBytes` and `capacityProvenance` are read and passed
 *   straight through; the viewer interprets neither.
 * @param {Element} options.root The node the viewer owns. Everything it renders — the
 *   live region, the chrome, the mount points — goes inside this and nowhere else.
 * @param {{contentInstanceId: string, widgets: Array<object>}} options.content The content
 *   envelope. Inert JSON, never a code carrier.
 * @param {(run: () => void) => void} [options.schedule] How a later task is reached. ONE
 *   scheduler for the announcer and the focus queue, because A11Y-008 orders two
 *   operations against each other and two schedulers have no order to compare.
 * @param {(event: object, context: object) => void} [options.sink] The viewer's own
 *   attributed telemetry record. Defaults to an in-memory log readable through
 *   {@link stats}, which is a real recording sink rather than a placeholder.
 * @param {number | ((entries: ReadonlyArray<{widgetId: string, bytes: number}>) => number)}
 *   [options.hostBookkeepingBytes] What the host's own framing costs inside the same total
 *   (STATE-012).
 *
 *   PRECEDENCE, STATED BECAUSE TWO SOURCES FOR ONE NUMBER IS OTHERWISE A QUESTION A READER
 *   HAS TO ANSWER BY EXPERIMENT: the ADAPTER's own declaration wins, then this option, then
 *   zero. The adapter is preferred because it is the participant that knows — its framing is
 *   a function of its own encoding and of which widgets are present, which is why the seam
 *   takes a callable at all. This option remains for an embedder whose store is framed by
 *   something outside the adapter, and for the tests that predate the seam. An embedder that
 *   supplies it alongside an adapter that declares is asking two participants the same
 *   question; the one that can actually see the answer is used.
 * @param {{error: Function, warn?: Function}} [options.logger] Where operator diagnostics go.
 *   An ignored theming-token value is reported through `warn` when it exists, else `error`.
 * @param {Record<string, {values?: Record<string, string>, authorTheming?: boolean}> | Map<string, object>} [options.tokens]
 *   The host's theme values, keyed by each installed module's integrity digest like the
 *   manifest: the values it sets under an author's (ENVELOPE-038), and `authorTheming: false`
 *   to decline the author's for that module. Applied only to tokens the manifest entry
 *   declares, as its `tokens` (MODULE-031, MODULE-032).
 * @param {() => Promise<boolean>} [options.probe] The blob-import probe. A seam so the
 *   restricted-policy path is reachable without a policy; the default is the real one.
 * @param {typeof resolveElement} [options.resolveModule] The registration cache. A seam
 *   for the same reason, defaulting to the real thing.
 * @param {typeof fetch} [options.fetchImpl] Forwarded untouched to the integrity path.
 * @param {SubtleCrypto} [options.subtle] Forwarded untouched to the integrity path.
 * @param {Readonly<Record<string, string>>} [options.strings] The viewer's catalog.
 * @param {{textContent: string}} [options.liveRegion] Where announcements are written, when the
 *   page's one live region is not in this viewer's document (a framed page keeps it in the
 *   outer page, plan §1.9). The queue, its separation and its repair still run here; only the
 *   writes leave. Absent: the viewer creates and owns the region inside `root`, as always.
 * @param {{contentLanguage?: string, reducedMotion?: boolean, contrast?: string}} [options.preferences]
 *   The learner's preferences as the embedder knows them: an in-app setting, a language
 *   picker, a preview toolbar. Each member given replaces what the viewer would read from the
 *   page (the document's `lang`, the reduced-motion and contrast media features); each member
 *   left out is still read, at boot and after a media change. Refused at construction when it
 *   is not an object of those members with those types.
 * @returns {{boot: () => Promise<object>, destroy: () => void, stats: () => object}}
 */
export function createViewer({
  origins,
  manifest,
  adapter,
  root,
  content,
  schedule,
  sink,
  hostBookkeepingBytes = 0,
  logger = console,
  tokens,
  probe = blobImportAvailable,
  resolveModule = resolveElement,
  fetchImpl,
  subtle,
  strings = VIEWER_EN,
  liveRegion,
  preferences,
  onResult,
}) {
  const fromEmbedder = embedderPreferences(preferences);
  if (root === null || typeof root !== 'object') {
    throw new TypeError(
      'A viewer needs the node it owns. Everything it renders goes inside that node, ' +
        'which is what keeps the viewer’s chrome out of an embedder’s page.',
    );
  }

  const ownerDocument = root.ownerDocument ?? globalThis.document;

  // ── 1. THE MARKER, FIRST AND SYNCHRONOUSLY ──
  //
  // Before the live region, before the listener, before the probe, and before anything
  // below can throw. `plantHostExpectedMarker` is documented as non-throwing precisely so
  // that the first statement of a boot cannot be the thing that ends it.
  plantHostExpectedMarker(ownerDocument);

  const resolver = createOriginResolver(origins);
  const installed = toManifestMap(manifest);
  const hostTokenValues = hostTokens(tokens);

  /**
   * Every element this viewer themed, with what it was themed from, so a preference change
   * (raised contrast, A11Y-030) can recompute its values. Cleared on destroy.
   *
   * @type {Map<HTMLElement, {declared: any, host: any, author: unknown, authorTheming: boolean | undefined}>}
   */
  const themed = new Map();

  /** One ignored token value, reported to the operator, never to the learner. */
  const warnToken = (message) => (logger.warn ?? logger.error).call(logger, message);

  /** The viewer's own attributed telemetry record, when the embedder supplied no sink. */
  const records = [];

  /** Where the attributed record actually goes: the embedder's sink, or this one. */
  const recordSomewhere =
    typeof sink === 'function'
      ? sink
      : (event, context) => {
          records.push({ event, context });
        };

  /**
   * The recording sink the host services are constructed with (CONTAINER-013).
   *
   * ── COMPOSED HERE RATHER THAN BUILT INTO `host.js`, AND THAT IS THE DESIGN ──
   *
   * `host.js`'s header is an argument for why that file is short: every collaborator arrives
   * as a construction argument, it looks the context up once at bind time and closes over
   * it, and it explicitly must not learn to attenuate or to accumulate. Its `recordEvent`
   * already calls `sink(event, context)` unconditionally with the host-derived context
   * beside the event — which is to say CONTAINER-013's trigger is ALREADY DELIVERED, with
   * the attribution TELEMETRY-021 obliges the host to derive, at one function. There is
   * nothing to add there and one wrapper to add here.
   *
   * THE IDENTIFIERS ARE READ OFF THE DERIVED CONTEXT AND NEVER OFF THE EVENT. TELEMETRY-020
   * forbids a widget carrying its parent, its container, its ancestry or its position in an
   * event or an event payload, so a wrapper that reached into `event.payload` for a parent
   * would be reading a field a conformant widget does not write and a hostile one would.
   *
   * The embedder's sink runs FIRST and unconditionally. A recording that depended on the
   * aggregate not throwing would make one container's arithmetic able to lose another
   * widget's telemetry.
   *
   * ── THE CONTAINMENT BOUNDARY IS HERE, AROUND THE WHOLE DERIVATION ──
   *
   * `recomputeAggregate` carries the argument for why a refusal may not travel further:
   * `host.js`'s `recordEvent` calls this sink BEFORE `adapter?.recordEvent`, so an escaping
   * throw deletes every widget's telemetry delivery for that event, and `recordEvent` is
   * called by a widget, so the throw lands inside third-party code that CHANNEL-017 tells to
   * expect nothing back. That argument is about the SEAM, not about the ledger: it applies
   * word for word to `reevaluateGates()` (`checkGates` raises `GatingError`),
   * `redeliverAvailability()` (`availabilityRecord` raises a `TypeError` on a non-boolean)
   * and the `pushContainer` that runs after the ledger's own catch closes. Placing the guard
   * around only one of the four made the protection depend on three separate invariants
   * holding rather than on the catch — and an invariant you have to verify is a guarantee one
   * refactor can lose silently. The inner catch stays, because its MESSAGE is specific.
   */
  const recordingSink = (event, context) => {
    recordSomewhere(event, context);
    try {
      observeChildEvent(event, context);
    } catch (error) {
      logger.error(
        "[webnubs] A container's host-side derivation failed and was contained at the " +
          'telemetry seam, so no widget lost its record of this event. ' +
          `${/** @type {any} */ (error)?.message ?? String(error)}`,
      );
    }
  };

  // ── 2. THE ONE LIVE REGION, THE ANNOUNCER, AND THE FOCUS QUEUE ──

  const region = liveRegion ?? createLiveRegion(ownerDocument);
  if (liveRegion === undefined) root.append(region);

  // ── 2a. THE VIEWER'S ONE ELEMENT IN THE ROOT, AND ITS SHADOW ROOT ──
  //
  // Created here, before the notice and the discovery listener, because both live inside
  // it. Everything below renders into `stackHost.wrapper`; see `createStackHost`.
  const stackHost = createStackHost(root);

  const focusQueue = createFocusQueue(schedule === undefined ? {} : { schedule });

  /**
   * Whether boot has finished.
   *
   * The announcer's gate is reused rather than a second one being added. It already
   * knows how to hand a turn back without dequeuing anything, which is exactly the
   * behaviour M-4 needs: a message enqueued during construction is held, in order, and
   * spoken once the page has stopped assembling itself.
   */
  let booted = false;
  /** Set by `destroy()`; a boot still in flight checks it after every wait and stops. */
  let destroyed = false;

  const announcer = createAnnouncer(region, {
    ...(schedule === undefined ? {} : { schedule }),
    focusPending: () => !booted || focusQueue.pending(),
  });

  const contextTable = createContextTable();

  const allocator = createAllocator({
    // STRAIGHT THROUGH, UNINTERPRETED. The viewer never learns which adapters exist and
    // never learns what a platform's limit is; it carries the adapter's declaration to
    // the ledger and to the operator report, and that is the whole of its involvement.
    capacityBytes: adapter === undefined ? PREVIEW_CAPACITY_BYTES : adapter.capacityBytes,
    capacityProvenance:
      adapter === undefined ? PREVIEW_CAPACITY_PROVENANCE : adapter.capacityProvenance,
    // THE ADAPTER'S DECLARATION FIRST, AND STRAIGHT THROUGH LIKE THE OTHER TWO. The viewer
    // does not call this, does not read what it returns, and does not know what the number is
    // made of — the allocator hands it the entries and carries the answer. Falling back to
    // the option and then to zero keeps every embedder that predates this seam working, and
    // keeps "the host stores nothing of its own" the honest default.
    hostBookkeepingBytes: adapter?.hostBookkeepingBytes ?? hostBookkeepingBytes,
  });

  if (adapter === undefined) {
    // ONE OPERATOR DIAGNOSTIC AND NOTHING TO THE LEARNER. A learner cannot act on the
    // absence of a platform, and this is also the ordinary shape of a standalone preview
    // — a normal mode rather than a degraded one, on the same terms the earlier change's adapter uses
    // for its own no-platform case.
    logger.error(
      '[viewer] no adapter was supplied; learner state and telemetry are being kept in ' +
        'memory for this session only. This is the standalone preview mode and nothing ' +
        'is rendered to the learner for it.',
    );
  }

  const notice = createOverBudgetNotice({
    root: stackHost.wrapper,
    announcer,
    focusQueue,
    strings,
  });

  const services = createHostServices({
    contextTable,
    allocator,
    announcer,
    adapter,
    sink: recordingSink,
    onOverBudget: () => syncNotice(),
    logger,
  });

  /**
   * The widgets currently over budget, named the way a learner would recognise them.
   *
   * `host.js` maintains the SET and this is the only place it becomes a list of names,
   * which is what keeps `services.affected()` the single copy of that fact rather than
   * one of two. The join is through the context table, so the name is the authored title
   * or a documented absence — and never the resolved tag name, on any path.
   *
   * @returns {Array<{widgetId: string, title: string | null}>}
   */
  function affectedList() {
    const byWidgetId = new Map(
      contextTable.all().map(({ context }) => [context.widgetId, context.title]),
    );
    return services.affected().map((widgetId) => ({
      widgetId,
      // `null` for a widget the table no longer holds — one torn down while over budget.
      // The notice gives it the generic phrase and its own row rather than dropping it,
      // because a silently short list understates what is not being saved.
      title: byWidgetId.get(widgetId) ?? null,
    }));
  }

  /**
   * Bring the banner into agreement with the ledger.
   *
   * CALLED ON BOTH EDGES, AND THE SECOND ONE IS THE ONE THAT IS EASY TO FORGET. A refusal
   * raises the condition; a write that succeeds afterwards ENDS it for that widget, and
   * `host.js` removes it from the set at that moment without telling anybody. A banner
   * nobody withdrew is a learner reading a warning about work that has since been saved,
   * which UI-SPEC E6's `empty` row rules out as directly as it rules out an empty shell:
   * the presence of this banner is the whole of its signal, so a stale one is a false one.
   *
   * @returns {void}
   */
  function syncNotice() {
    notice.show(affectedList());
  }

  /**
   * Mount box to the content entry that box is rendering.
   *
   * The context table is keyed by the widget ELEMENT, and the element does not exist
   * until `mount()` creates it — so the entry is looked up from the box on the way back,
   * at the one moment the element is both constructed and connected. That moment is the
   * discovery event, which a widget dispatches from its own `connectedCallback`.
   *
   * A CONTAINER'S CHILD HAS ITS OWN BOX IN HERE, AND IT LIVES INSIDE THE CONTAINER'S. That
   * nesting is what `entryContaining` below had to be taught about; see its comment.
   *
   * @type {Map<Element, {entry: object, parent: string | null, position: number}>}
   */
  const boxes = new Map();

  /**
   * The content entry whose box contains a node, or `undefined`.
   *
   * `contains` rather than a class-name lookup: the containment is the fact, and a check
   * written against a class name would silently stop working the day the chrome renamed
   * one. `n` is the number of widgets on a page, so the walk costs nothing.
   *
   * ── THE INNERMOST MATCH, AND THE FIRST MATCH IS A REAL DEFECT RATHER THAN A NICETY ──
   *
   * Until containers existed, every box was a direct child of `root` and no box could
   * contain another, so "the first box that contains it" and "the innermost box that
   * contains it" were the same answer and the first was cheaper to write. A container's
   * child sits inside its own box, which sits in the container element's light DOM, which
   * sits inside the CONTAINER'S box — so both boxes contain the child and the first-match
   * walk returns whichever the map happened to hold first.
   *
   * That is not an off-by-one. It is EVERY CHILD ON THE PAGE ATTRIBUTED TO ITS PARENT: the
   * child's discovery event would be answered with the container's `widgetId`, so one
   * widget's learner state would be read and written under another widget's key and one
   * widget's telemetry recorded under another widget's identity, with nothing anywhere
   * reporting an error. `packages/viewer/test/browser/container-mount.test.js` asserts the
   * child's own identity with a counterfactual that fails under the first-match reading.
   *
   * Every candidate contains the node, so the candidates are ancestors-or-self of it and
   * form a chain — which means "innermost" is well defined and is found by keeping whichever
   * of two candidates the other one contains.
   *
   * @param {EventTarget} node
   * @returns {{entry: object, parent: string | null, position: number} | undefined}
   */
  function entryContaining(node) {
    /** @type {{entry: object, parent: string | null, position: number} | undefined} */
    let innermost;
    /** @type {Element | undefined} */
    let innermostBox;

    for (const [box, placed] of boxes) {
      if (!box.contains(/** @type {Node} */ (node))) continue;
      if (innermostBox === undefined || innermostBox.contains(box)) {
        innermost = placed;
        innermostBox = box;
      }
    }

    return innermost;
  }

  /**
   * The attenuated grant one widget receives, bound to this viewer's services.
   *
   * The assembly is `buildViewerGrant` at module scope; this closure is the part that
   * needs the viewer — which element to bind against, and which banner to re-sync.
   *
   * @param {Element} element
   * @param {readonly string[] | undefined} declared
   * @param {string} widgetName
   * @returns {Readonly<Record<string, Function>>}
   */
  function grantFor(element, declared, widgetName) {
    return buildViewerGrant(services.bindFor(element), declared, widgetName, syncNotice);
  }

  /**
   * Answer discovery, synchronously, during the dispatch (STANDALONE-004, CHANNEL-002).
   *
   * Synchronously is the requirement rather than a performance choice: a widget that had
   * to wait could not tell an absent host from a slow one and would have to pick a
   * timeout that is wrong on somebody's machine.
   *
   * @param {Event & {detail?: {version: unknown, connect: unknown}}} event
   */
  function answerDiscovery(event) {
    const target = /** @type {Element} */ (event.target);
    const placed = entryContaining(target);

    // A discovery event from something this viewer did not mount is not answered and is
    // not halted. Answering it would attach services with no context behind them, and
    // halting it would stop a host further out from answering a widget that is genuinely
    // that host's — which is the nearest-host-wins rule failing in the other direction.
    if (placed === undefined) return;

    // Registered HERE, at the one moment the element exists and is connected. Registering
    // replaces any previous entry for the same element, so a re-mount corrects the
    // position rather than leaving two attributions behind.
    // BOTH NEW VALUES COME FROM `placed`, WHICH THIS VIEWER COMPUTED, AND NO PARAMETER IS
    // ADDED FOR A WIDGET TO REACH. `context.js`'s header invariant — the guarantee is an
    // absence, not a check — survives this change verbatim: `register` still takes an
    // element the viewer created and a record the viewer derived, and the discovery event's
    // own `detail` is read for exactly two fields, neither of which is context.
    contextTable.register(target, {
      contentInstanceId: content.contentInstanceId,
      widgetId: placed.entry.widgetId,
      title: titleFor(placed.entry),
      parent: placed.parent,
      position: placed.position,
    });

    // ── THE HOST'S BASIS FOR THE OBSERVABLE ASPECTS BEGINS HERE (CONTAINER-030) ──
    //
    // §5.1: a host "has a basis for all three from the moment that widget is instantiated",
    // and this is that moment — the one place the element exists and is connected. Seeding
    // three honest falses is what makes ABSENCE mean something narrower than "nothing has
    // happened yet": a slot whose child never resolved stays out of `observedAspects`
    // entirely, and a condition observing it is unsatisfied rather than compared.
    //
    // AND IT IS A STATE CHANGE, SO IT RE-EVALUATES. A condition of the form "…has not been
    // attempted" is UNSATISFIED while its observed sibling is absent and SATISFIED once that
    // sibling exists, so a gate can legitimately open at this moment. Without the
    // re-evaluation the affected child would keep whatever it was pushed before its sibling
    // instantiated — which on a page mounted in authored order is most of them.
    if (!observedAspects.has(placed.entry.widgetId)) {
      observedAspects.set(placed.entry.widgetId, NO_ASPECTS_OBSERVED);
      reevaluateGates();
      redeliverAvailability();
    }

    const detail = event.detail;
    if (detail === undefined || detail === null) return;

    detail.version = VIEWER_PROTOCOL_REVISION;
    detail.connect = ({ capabilities, widgetName } = {}) =>
      grantFor(target, capabilities, widgetName ?? placed.entry.widgetId);

    // THE STOP IS LOAD-BEARING RATHER THAN TIDINESS. The event is composed and bubbling,
    // so without it a host further out also runs its listener and overwrites this answer.
    // Nearest host wins is what makes two hosts on one page work at all, and a widget
    // that silently got the other host's connect function would read and write learner
    // state in the wrong store with nothing anywhere reporting an error.
    event.stopPropagation();
  }

  /**
   * The authored title for one content entry, or `null`.
   *
   * IT COMES FROM THE MANIFEST BECAUSE THE ENVELOPE CANNOT CARRY ONE. The content
   * envelope's widget entry is `additionalProperties: false` over exactly four keys, so
   * there is nowhere in published content for a per-widget title to live today. The
   * install record is the next-best owner: an administrator installed a named thing, and
   * that name is the same name for every instance of it on the page.
   *
   * NEVER THE RESOLVED TAG NAME, on any path. MODULE-019 makes that name host-determined
   * and non-contractual, and it names nothing a learner would recognise.
   *
   * @param {object} entry
   * @returns {string | null}
   */
  function titleFor(entry) {
    const record = installed?.get(entry?.module?.integrity);
    const title = record?.title;
    return typeof title === 'string' && title.length > 0 ? title : null;
  }

  // ON THE VIEWER'S SHADOW ROOT, NOT ON `root`. Discovery is composed, so it would reach
  // `root` too — but retargeted: past the shadow boundary `event.target` is the stack host,
  // not the widget, and `entryContaining` would attribute every widget to nothing. Inside
  // the shadow root the target is the widget element itself (its own shadow root's
  // internals are retargeted to it), which is the identity the answer is bound to.
  stackHost.shadowRoot.addEventListener(HOST_EVENT_TYPE, answerDiscovery);

  // ── 5. THE MOUNT POINTS ──
  //
  // The stack is built now so the boxes exist and the entry lookup above has something to
  // answer with; nothing is FETCHED until `boot` runs the probe.

  const entries = Array.isArray(content?.widgets) ? content.widgets : [];

  /**
   * Which entries a container claimed, in what order, and what each entry's parent and
   * position are (D-03, D-18).
   *
   * ── THE CALL SITE IS SHAPED FOR REFUSAL EVEN THOUGH THIS SLICE RAISES ONE CODE ──
   *
   * `planContainers` throws a `ContainerPlanError` naming the offending CONTAINER, and the
   * refusal is recorded against that container's own widget entry so its mount point renders
   * the ordinary refusal surface (UI-SPEC M-2) at its own place in the flow while the rest of
   * the page renders (M-3). The four refusal codes and their catalog string live in `./container-plan.js` and
   * `packages/content-validate`; nothing here changes when one is added.
   *
   * @type {Map<string, Error>} widgetId → the structural refusal recorded against it.
   */
  const structuralRefusals = new Map();

  let plan;
  try {
    plan = planContainers(entries);
  } catch (error) {
    if (!(error instanceof ContainerPlanError)) throw error;
    structuralRefusals.set(error.widgetId, error);
    // Every entry top-level, which is what a page with no container is. See `flatPlan`.
    plan = flatPlan(entries);
  }

  /**
   * The children's scored results, per container, and the aggregate derived from them.
   *
   * CONTAINER-009 and CONTAINER-010: the arithmetic is the host's and a container must not
   * perform it. Declared here at construction rather than lazily at the first score, so a
   * policy this viewer cannot compute is a refusal an operator sees at boot rather than a
   * readout that silently never moves.
   */
  const ledger = createAggregateLedger();

  /**
   * Each container's gating conditions, checked once against its own slot list.
   *
   * A container is ABSENT from this register when its gates were refused, which is what
   * keeps a malformed condition from being re-refused at every event a child emits.
   *
   * @type {Map<string, ReadonlyArray<{slotId: string, observedSlotId: string, aspect: string, equals: boolean}>>}
   */
  const gatesOf = new Map();

  /**
   * A claimed child's place: which container claimed it, and into which slot.
   *
   * The reverse of `plan.slotsOf`, built once. A child is told its own availability under
   * CONTAINER-021 and the availability is keyed by SLOT, so the push path needs this join;
   * doing it by search at every push would be the same fact computed twice.
   *
   * @type {Map<string, Readonly<{containerWidgetId: string, slotId: string}>>}
   */
  const placementOf = new Map();

  for (const [containerWidgetId, placed] of plan.slotsOf) {
    // EVERY ENTRY, NOT ONLY THE TOP LEVEL: a container may sit in a slot (CONTAINER-032). The
    // first entry carrying the id, which is the one `planContainers` resolved.
    const entry = entries.find((candidate) => candidate?.widgetId === containerWidgetId);

    for (const slot of placed) {
      placementOf.set(
        slot.childWidgetId,
        Object.freeze({ containerWidgetId, slotId: slot.slotId }),
      );
    }

    try {
      ledger.declare({
        containerWidgetId,
        childWidgetIds: placed.map((slot) => slot.childWidgetId),
        aggregationPolicy: entry?.aggregationPolicy,
        unattemptedChildPolicy: entry?.unattemptedChildPolicy,
      });

      // ── THE GATES ARE CHECKED HERE, IN THE SAME LOOP AND ON THE SAME TERMS ──
      //
      // At BOOT rather than at the first event, for `ledger.declare`'s own stated reason: a
      // condition this host cannot evaluate is a fact about this container's entry, and it
      // belongs at that container's own mount point as a visible refusal an operator can act
      // on — not as a step that quietly never unlocks halfway through a learner's session.
      // `checkGates` is separable from `evaluateGates` precisely so that this is possible
      // without an observation to evaluate against.
      gatesOf.set(
        containerWidgetId,
        checkGates({
          containerWidgetId,
          slotIds: placed.map((slot) => slot.slotId),
          gates: entry?.gates,
        }),
      );
    } catch (error) {
      // Same refusal channel as a structural contradiction, and for the same reason: both
      // are facts about this container's own entry, and both belong at this container's own
      // mount point rather than on a page the learner cannot use at all.
      structuralRefusals.set(containerWidgetId, /** @type {Error} */ (error));
      gatesOf.delete(containerWidgetId);
    }
  }

  /**
   * The container element this viewer mounted for one container `widgetId`.
   *
   * The register the aggregate re-push walks, on the shape `observePreferences` uses for the
   * three preferences. Populated by `pushHostValues` at the one moment the element exists
   * and is about to be connected.
   *
   * @type {Map<string, Element>}
   */
  const containerElements = new Map();

  /**
   * What this host has observed each widget do (CONTAINER-029).
   *
   * ── AN ENTRY IS THE HOST HAVING A BASIS. NO ENTRY IS CONTAINER-030's ABSENT CASE ──
   *
   * §5.1: a host "has a basis for all three from the moment that widget is instantiated", so
   * the entry is seeded at the one moment the element exists and is connected — beside the
   * context-table registration, which is that moment. A child whose module never resolved
   * has no entry, and a condition observing it is UNSATISFIED rather than compared against
   * three falses, because a defaulted aspect is a gate that opens because nothing happened.
   *
   * A `Map`, because a `widgetId` is authored data. Derived entirely from the event stream:
   * nothing here is declared by, registered by, or asked of a widget.
   *
   * @type {Map<string, Readonly<{attempted: boolean, responded: boolean, complete: boolean}>>}
   */
  const observedAspects = new Map();

  // ── WHAT THE PAGE IS TOLD, AND WHAT SURVIVES A RELOAD (the container-result design) ──
  //
  // A page grades what it placed, and what it placed is often a container whose score is this
  // host's arithmetic (CONTAINER-009). `onResult` tells the page each TOP-LEVEL entry's result —
  // leaf or container — whenever it changes. And because restoring a widget's state emits no
  // event, the viewer keeps what it observed in a record of its own, through the adapter's
  // optional `readHostRecord`/`writeHostRecord`, and replays it at boot: the running score, the
  // open gates and the report all come back after a reload. `host-record.js` says what the
  // record holds and why it holds observations rather than results.

  /** The empty observation, by identity, so an event that changes nothing writes nothing. */
  const NOTHING_OBSERVED = Object.freeze({ unscored: false, aspects: NO_ASPECTS_OBSERVED });

  /**
   * Each LEAF's observation: its latest scored payload, the unscored latch, its aspects.
   *
   * @type {Map<string, Readonly<object>>}
   */
  const observed = new Map();

  /** Whether `widgetId` is a leaf this content holds, which is what a record may name. */
  const isLeaf = (widgetId) =>
    !plan.slotsOf.has(widgetId) && entries.some((candidate) => candidate?.widgetId === widgetId);

  /**
   * The entries a page placed: the ones no slot claims.
   *
   * READ OFF THE ENVELOPE'S OWN CLAIMS, NOT OFF THE PLAN. When a container's structure is
   * refused the plan falls back to mounting every entry at the top level, so the page still
   * renders; the children are still the container's all the same. Reporting them would tell a
   * page about placements it never made, and it would store grades for them.
   */
  const claimedByAnySlot = new Set(
    entries.flatMap((candidate) =>
      Array.isArray(/** @type {any} */ (candidate)?.slots)
        ? /** @type {any} */ (candidate).slots.map((slot) => slot?.childWidgetId)
        : [],
    ),
  );
  const topLevelIds = plan.topLevel
    .map((topEntry) => /** @type {any} */ (topEntry)?.widgetId)
    .filter((widgetId) => typeof widgetId === 'string' && !claimedByAnySlot.has(widgetId));

  /**
   * What one entry reports now.
   *
   * @param {string} widgetId
   * @returns {import('./host-record.js').Result}
   */
  function currentResult(widgetId) {
    const { score, ungradable } = plan.slotsOf.has(widgetId)
      ? containerResult(ledger.aggregate(widgetId), ledger.ungradableCount(widgetId))
      : leafResult(observed.get(widgetId));
    return Object.freeze({
      widgetId,
      score,
      ungradable,
      aspects: aspectsOf(widgetId) ?? NO_ASPECTS_OBSERVED,
    });
  }

  /**
   * The last result each top-level entry was reported with. Seeded with what an entry reports
   * when nothing has been observed, so a page is never told "absent" for an entry nobody has
   * touched — on a host without the record members, nothing fires at boot.
   */
  const lastReported = new Map(topLevelIds.map((widgetId) => [widgetId, currentResult(widgetId)]));

  /**
   * Tell the page about every result that differs from what it was last told.
   *
   * FIRE AND FORGET, AND CONTAINED. A throw from the page's code must not reach a widget, which
   * called `recordEvent` expecting nothing back (CHANNEL-017), nor cost another widget its
   * telemetry. And nothing is reported for a page this viewer has given up.
   *
   * @param {ReadonlyArray<import('./host-record.js').Result>} results
   */
  function deliverResults(results) {
    for (const result of results) {
      if (destroyed || typeof onResult !== 'function') return;
      if (sameResult(lastReported.get(result.widgetId), result)) continue;
      lastReported.set(result.widgetId, result);
      try {
        onResult(result);
      } catch (error) {
        logger.error(
          `[webnubs] The page's onResult threw, and was contained. ${/** @type {any} */ (error)?.message ?? String(error)}`,
        );
      }
    }
  }

  /** Record support is all or nothing: both members, or the viewer neither reads nor writes. */
  const recordSupport =
    typeof adapter?.readHostRecord === 'function' && typeof adapter?.writeHostRecord === 'function';

  /**
   * THE REPORT FOLLOWS THE SAVE. With the record members present, the results are captured
   * beside the record that carries them and delivered only once that write is stored, so the
   * page can never hold a result the record lacks. See `record-writer.js`.
   */
  const recordWriter = recordSupport
    ? createRecordWriter({ adapter, allocator, logger, onSaved: deliverResults })
    : null;

  /**
   * Whether this page load may write the record and report from it.
   *
   * ── A RECORD THE VIEWER COULD NOT READ IS NEVER OVERWRITTEN ──
   *
   * Turned off when the read failed (a network blip, a timeout, a server error) or when the
   * record was written by a version of the viewer this one does not know. In both cases the
   * store may hold observations this page cannot see; writing would replace them with only what
   * this session observed, and the page would then be told a lower grade than it already stored.
   * So nothing is written and nothing is reported until the next page load reads it. A record
   * refused for its SHAPE is different: it is corrupt, it can never be read, and replacing it is
   * the only way back to a working one.
   */
  let recordUsable = true;

  /** An observation changed: save it, and report what it changed once it is saved. */
  function observationsChanged() {
    if (recordWriter !== null && !recordUsable) return;
    const results = topLevelIds.map(currentResult);
    if (recordWriter === null) deliverResults(results);
    else recordWriter.write({ record: encodeRecord(observed), results });
  }

  /**
   * Read the record, and replay it through the same functions live events use.
   *
   * Before anything mounts, so a gate evaluated at mount sees the restored aspects and a
   * container's first push carries the restored aggregate. Nothing here reaches `recordEvent`
   * or the sink: these are observations from an earlier session, not events anyone said now.
   *
   * @returns {Promise<void>}
   */
  async function restoreRecord() {
    /** @type {any} */
    let read;
    try {
      read = await adapter.readHostRecord();
    } catch (error) {
      recordUsable = false;
      logger.error(
        "[webnubs] The viewer's record of what it observed could not be read, so this page " +
          'neither saves nor reports results; the stored record is left as it is. ' +
          `${/** @type {any} */ (error)?.message ?? String(error)}`,
      );
      return;
    }
    if (read?.ok !== true) {
      recordUsable = false;
      logger.error(
        "[webnubs] The viewer's record of what it observed could not be read " +
          `(${JSON.stringify(read?.code ?? null)}), so this page neither saves nor reports ` +
          'results; the stored record is left as it is.',
      );
      return;
    }
    if (read.found !== true) return;

    const decoded = decodeRecord(read.value, isLeaf);
    if (!decoded.ok && decoded.reason === 'version') {
      recordUsable = false;
      logger.error(
        "[webnubs] The viewer's record of what it observed was written by a version of the " +
          'viewer this one does not know, so this page neither saves nor reports results and ' +
          'leaves that record as it is.',
      );
      return;
    }
    if (!decoded.ok) {
      logger.error(
        "[webnubs] The viewer's record of what it observed was discarded whole " +
          `(${decoded.reason}): nothing in it was repaired or partly adopted, and this page ` +
          'starts from nothing observed.',
      );
      return;
    }

    /** @type {Set<string>} */
    const parents = new Set();
    for (const [widgetId, observation] of decoded.observed) {
      observed.set(widgetId, observation);
      observedAspects.set(widgetId, observation.aspects);
      const parent = plan.claimedBy.get(widgetId);
      if (parent === undefined) continue;
      for (const event of replayEvents(observation)) {
        try {
          ledger.record({ containerWidgetId: parent, childWidgetId: widgetId, event });
        } catch (error) {
          logger.error(
            `[webnubs] A restored result was not replayed. ${/** @type {any} */ (error)?.message ?? String(error)}`,
          );
        }
      }
      parents.add(parent);
    }
    for (const parent of parents) liftAggregate(parent);
    reevaluateGates();

    // The store holds this record already, so its bytes are counted from here on. A record that
    // no longer fits beside what the store reports is the operator's to see; nothing is evicted.
    try {
      const decision = allocator.admitHostRecord(JSON.stringify(read.value));
      if (decision.admitted) allocator.commitHostRecord(decision);
      else
        logger.error(
          "[webnubs] The viewer's stored record exceeds the store's declared capacity beside " +
            'the widgets’ state.',
          allocator.report(decision),
        );
    } catch (error) {
      logger.error(`[webnubs] The viewer's stored record could not be measured. ${/** @type {any} */ (error)?.message ?? String(error)}`);
    }

    // THE BOOT REPORT, NOW AND NOT AFTER MOUNTING. These values are already saved, so the page
    // may take them as true; reporting them before any widget can emit means a later, saved
    // change can never be overtaken by this older one.
    deliverResults(topLevelIds.map(currentResult));
  }

  /**
   * Every container's per-slot availability, as this host currently evaluates it.
   *
   * ── ONE VARIABLE, WRITTEN IN ONE PLACE, READ IN TWO — `currentPreferences`'s OWN SHAPE ──
   *
   * The long comment above `currentPreferences` states the failure in full and it is the
   * same failure here: if the mount path evaluated the gates for itself while the observer
   * evaluated them again, an element mounted after a state change would take one reading and
   * an element mounted before it would take the other, and the two would disagree on exactly
   * the page where it matters — one where a child reported during boot. So this is written
   * in `reevaluateGates` and nowhere else, and both the mount push and the re-push read it.
   *
   * @type {Map<string, Map<string, boolean>>}
   */
  let currentAvailability = new Map();

  /**
   * A child's observable aspects: what it emitted for a leaf, and for a container what its
   * own slots add up to (CONTAINER-033), at any depth. Absent when nothing was observed.
   *
   * @param {string} widgetId
   * @returns {Readonly<{attempted: boolean, responded: boolean, complete: boolean}> | undefined}
   */
  function aspectsOf(widgetId) {
    const placed = plan.slotsOf.get(widgetId);
    if (placed === undefined) return observedAspects.get(widgetId);
    return containerAspects(placed.map((slot) => aspectsOf(slot.childWidgetId)));
  }

  /**
   * Re-evaluate every container's gates from the aspects this host currently holds.
   *
   * The whole map is replaced rather than edited in place, on `observePreferences`'s
   * precedent: the change listener replaces the preferences object on a media change for the same
   * reason, which is that a reader holding the previous value holds a value that was true
   * when it read it.
   *
   * @returns {void}
   */
  function reevaluateGates() {
    /** @type {Map<string, Map<string, boolean>>} */
    const next = new Map();

    for (const [containerWidgetId, conditions] of gatesOf) {
      const placed = plan.slotsOf.get(containerWidgetId) ?? [];

      // The observation is keyed by SLOT, because that is the vocabulary a condition speaks
      // (ENVELOPE-035 names both ends by `slotId`, never by `widgetId`, so that a gate
      // cannot reach across the envelope to a widget in a different container). A slot whose
      // child the host holds nothing for is left OUT of this map rather than given falses.
      /** @type {Map<string, object>} */
      const observed = new Map();
      for (const slot of placed) {
        const aspects = aspectsOf(slot.childWidgetId);
        if (aspects !== undefined) observed.set(slot.slotId, aspects);
      }

      next.set(
        containerWidgetId,
        evaluateGates({
          containerWidgetId,
          slotIds: placed.map((slot) => slot.slotId),
          gates: conditions,
          observed,
        }),
      );
    }

    currentAvailability = next;
  }

  /**
   * One claimed child's own availability, read from the held variable.
   *
   * Fails CLOSED on a container this host holds no evaluation for, which is CONTAINER-030's
   * direction: a gate that stays shut because the host does not know is a visible defect,
   * and a gate that opens because the host does not know is an invisible one.
   *
   * @param {Readonly<{containerWidgetId: string, slotId: string}>} placement
   * @returns {boolean}
   */
  const availabilityIn = (placement) =>
    currentAvailability.get(placement.containerWidgetId)?.get(placement.slotId) ?? false;

  /**
   * The availability a widget is told it has.
   *
   * ── A WIDGET NO CONTAINER CLAIMED IS TOLD `true`, AND THAT IS DELIBERATE ──
   *
   * CONTAINER-021 obliges a host to deliver a CHILD's own availability to that child, and a
   * top-level widget is not a child of anything: no gate can name it, because both ends of a
   * condition are slots of one container's own entry. Telling it anyway is `applyPreferences`'s
   * argument carried one step further — a property left undefined is a property the widget's
   * own class default answers, silently and in either direction, and a widget that
   * initialised `available` to `false` would present itself as locked on a page with no
   * container on it at all. `true` here is a fact rather than a default: nothing on this page
   * can gate that widget.
   *
   * @param {string} widgetId
   * @returns {boolean}
   */
  function availabilityOf(widgetId) {
    const placement = placementOf.get(widgetId);
    return placement === undefined ? true : availabilityIn(placement);
  }

  // Evaluated once at construction so the FIRST push has a real value rather than a hole.
  // LIFECYCLE-023 obliges a host to deliver before the widget first renders, and a variable
  // the mount path would find empty is that obligation met with an undefined.
  reevaluateGates();

  /**
   * One mount point's resolution, decided once.
   *
   * The origin is resolved eagerly so that a configuration fault is a fact about this
   * mount point rather than something rediscovered per attempt, and the failure is
   * carried rather than thrown — `mount()` is the surface that renders it, at the widget's
   * own place in the flow.
   *
   * @type {Array<{entry: object, pinnedUrl: string | undefined, failure: Error | undefined}>}
   */
  const resolutions = entries.map((entry) => {
    // A STRUCTURAL REFUSAL IS CARRIED THE SAME WAY A RESOLUTION FAILURE IS, so it renders on
    // the same surface, at the same place, with no second branch anywhere downstream. The
    // module is not fetched: content this viewer cannot interpret is refused before any
    // bytes are asked for, on `checkConfigVersion`'s own footing.
    const structural = structuralRefusals.get(entry?.widgetId);
    if (structural !== undefined) {
      return { entry, pinnedUrl: undefined, failure: structural };
    }

    try {
      return { entry, pinnedUrl: resolveFor(entry), failure: undefined };
    } catch (error) {
      return { entry, pinnedUrl: undefined, failure: /** @type {Error} */ (error) };
    }
  });

  /**
   * Entry object to its resolution.
   *
   * Keyed by the ENTRY OBJECT for the reason `byRef` gives for its own key: identity is
   * exact, and a `widgetId` lookup would be a second place depending on ENVELOPE-007's
   * uniqueness holding.
   *
   * @type {Map<object, {entry: object, pinnedUrl: string | undefined, failure: Error | undefined}>}
   */
  const resolutionOf = new Map(entries.map((entry, index) => [entry, resolutions[index]]));

  /** One entry's module reference as a configured URL. See `./module-ref.js`. */
  function resolveFor(entry) {
    return resolveModuleReference(entry, resolver);
  }

  /**
   * The mount reference for one resolution.
   *
   * `module.url` is what the refusal surface names, so a resolution that failed still
   * carries the one part of the reference a learner can relay to an administrator — the
   * path — rather than leaving the sentence with a visible placeholder in it.
   *
   * @param {{entry: object, pinnedUrl: string | undefined}} resolution
   * @returns {object}
   */
  function mountRef({ entry, pinnedUrl }) {
    return {
      widgetId: entry.widgetId,
      // THE OTHER HALF OF THE STATE KEY, CARRIED HERE SO THE MOUNT SURFACE CAN PUSH BOTH
      // BEFORE THE ELEMENT CONNECTS. `chrome/mount.js` sets them beside `config` and its
      // comment carries the reasoning; without this line a host that answered every read
      // correctly would still hand every widget on the page an empty scope to show a
      // learner and to name in its own diagnostics.
      contentInstanceId: content.contentInstanceId,
      config: entry.config,
      configVersion: entry.configVersion,
      module: {
        ...entry.module,
        url: pinnedUrl ?? String(entry?.module?.path ?? entry?.module?.url ?? ''),
      },
    };
  }

  /**
   * Mount reference to the resolution it was built from.
   *
   * Keyed by the REF OBJECT rather than by `widgetId`. `createMountPoint` hands `resolve`
   * back the very object it was constructed with, so identity is available and is exact —
   * whereas a `widgetId` lookup would be a second place that depends on ENVELOPE-007's
   * uniqueness holding, and would silently pick the first of two duplicates rather than
   * failing.
   *
   * @type {Map<object, {entry: object, pinnedUrl: string | undefined, failure: Error | undefined}>}
   */
  const byRef = new Map();

  /**
   * A mount reference for one resolution, remembered so `resolve` can find its way back.
   *
   * @param {{entry: object, pinnedUrl: string | undefined, failure: Error | undefined}} resolution
   * @returns {object}
   */
  function refFor(resolution) {
    const ref = mountRef(resolution);
    byRef.set(ref, resolution);
    return ref;
  }

  /**
   * The resolutions that get a mount box at the top of the page, in authored order.
   *
   * THE SUBTRACTION, ARRIVING AT THE ONE PLACE IT CHANGES ANYTHING. A page with no container
   * has `plan.topLevel` equal to `entries`, so this is the array it always was; a page with
   * one has the claimed children removed from it, and they get their boxes inside the
   * container element instead. Nothing marks a child as claimed — see `container-plan.js`.
   */
  const topLevelResolutions = plan.topLevel.map(
    (entry) =>
      /** @type {{entry: object, pinnedUrl: string | undefined, failure: Error | undefined}} */ (
        resolutionOf.get(entry)
      ),
  );

  const refs = topLevelResolutions.map(refFor);

  /**
   * The learner's environment as this viewer currently understands it (LIFECYCLE-023).
   *
   * READ ONCE AND HELD, RATHER THAN READ AT EACH PUSH, AND THE REASON IS FORWARD-LOOKING
   * ENOUGH TO BE WORTH WRITING DOWN BEFORE ANYTHING DEPENDS ON IT. This variable is
   * the single place a media-feature change updates: the change listener
   * replaces it, and the re-push walks the mounted elements reading from it. If the mount
   * path instead read the platform for itself at each push, there would be two readers of
   * the same fact — and the moment a preference changed, an element mounted afterwards
   * would take the live value while an element mounted before took the re-pushed one, or
   * worse, an element mounted DURING a change would take boot-time values that nothing
   * ever corrected. One variable, one reading, one place to update.
   *
   * `defaultView` off the viewer's own document rather than off a global, for the reason
   * `chrome/preferences.js` argues: inside a frame the element's own view is the frame's,
   * which is the environment the learner is actually looking at.
   */
  let currentPreferences = readPreferencesFor(
    ownerDocument?.defaultView,
    ownerDocument,
    fromEmbedder,
  );

  /**
   * Release the media-feature subscription below.
   *
   * ── WHY THIS HOST RE-DELIVERS AT ALL, WHEN NOTHING REQUIRES IT ──
   *
   * LIFECYCLE-023 obliges a host to deliver the three properties BEFORE the widget first
   * renders and says nothing whatsoever about what happens afterwards. A host that read
   * the environment once at boot and never again would be conformant. This one is not
   * written that way, and the choice is deliberate rather than incidental — which is
   * precisely why it is written down: a later reader who finds a subscription the
   * specification does not compel has no way to tell a decision from an accident, and the
   * cheapest thing to do with an accident is delete it.
   *
   * The reason is the learner. A11Y-011's "MUST supply" reads as a standing obligation
   * rather than a single event, and a learner who turns reduced motion on halfway through
   * a lesson has just told the operating system something about themselves. A host that
   * heard it and waited for a page reload to act has withheld the answer for as long as
   * the lesson lasts — and a reload is exactly what a learner in the middle of an
   * unsaved attempt cannot afford. The same argument covers raised contrast: a learner
   * who reaches for it is usually reaching for it BECAUSE of what is currently on screen.
   *
   * ── TWO FACTS THAT HAVE TO BE TRUE TOGETHER ──
   *
   * The callback WRITES `currentPreferences` and then re-applies it. It does not push a
   * freshly-read value straight at the elements, and the difference is the whole design.
   * The mount path reads `currentPreferences` through its provider closure at push time,
   * so an element mounted AFTER a change takes the changed values from the same variable
   * the observer just wrote — rather than the boot-time reading, which nothing would ever
   * have corrected. One variable written in one place and read in two is what stops the
   * mount path and the observer answering differently.
   *
   * The register walked is the context table, which holds every element this viewer
   * currently owns, keyed by the element itself. The mount references are not that
   * register: they are the resolutions this viewer was constructed from, and a widget
   * whose module never resolved has a reference and no element.
   */
  const releasePreferences = observePreferences(ownerDocument?.defaultView, () => {
    currentPreferences = readPreferencesFor(
      ownerDocument?.defaultView,
      ownerDocument,
      fromEmbedder,
    );
    for (const { element } of contextTable.all()) applyPreferences(element, currentPreferences);
    // A11Y-030: colours a host or an author set are withdrawn while the learner asks for more
    // contrast, and restored when they stop. Diagnostics were reported at mount; not again.
    for (const [element, layers] of themed) {
      applyTokens(element, layers.declared, { ...layers, contrast: currentPreferences.contrast });
    }
  });

  /**
   * Resolve one mount reference to a registered tag name.
   *
   * A NAMED FUNCTION RATHER THAN A CLOSURE PASSED ONCE, because a container's children are
   * mounted after the stack rather than by it, and they must go through the SAME resolution:
   * the same origin table, the same carried failure, the same install gate, the same
   * registration cache. Two copies of this would be two chances for a child to be fetched by
   * a path that skipped one of the four.
   *
   * @param {object} ref
   * @returns {Promise<string>}
   */
  function resolveMountRef(ref) {
    const resolution = byRef.get(ref);

    if (resolution === undefined) {
      return Promise.reject(new Error('No resolution was recorded for this mount point.'));
    }
    if (resolution.failure !== undefined) return Promise.reject(resolution.failure);

    const digest = resolution.entry?.module?.integrity;

    // THE INSTALL GATE. A digest the install record does not carry is a widget nobody
    // installed, refused here rather than fetched — code and content are separate
    // privileges, and installing is the deliberate, auditable act that grants the first
    // of them. IT BINDS A CONTAINER'S CHILD EXACTLY AS IT BINDS A TOP-LEVEL WIDGET, which is
    // what keeps CONTAINER-005's rationale true: the set of modules on a page stays a
    // property of the manifest an administrator approved, not of anybody's container.
    if (installed !== undefined && !installed.has(digest)) {
      return Promise.reject(
        Object.assign(
          new Error(
            `The module pinned for "${String(/** @type {any} */ (ref).widgetId)}" is not in this ` +
              'deployment’s install record. Installing a widget is a deliberate ' +
              'administrative act against a pinned, hashed source, and content cannot ' +
              'perform it by naming a digest.',
          ),
          { code: 'not-installed' },
        ),
      );
    }

    return resolveModule(/** @type {string} */ (resolution.pinnedUrl), digest, {
      fetchImpl,
      subtle,
    });
  }

  /**
   * Write this host's container values onto an element it has just created (CONTAINER-016's
   * host-to-widget push).
   *
   * ── A PROPERTY WRITE, ON `applyPreferences`'s SHAPE, AND NOT A CHANNEL FRAME ──
   *
   * `packages/widget-base/src/channel.js` also carries a framed push kind, and using it here
   * would be a SECOND realisation of one specification shape — which is the thing
   * CONTAINER-016's rationale warns about: an unnamed mechanism gets built anyway, and then
   * two of them have to be kept in agreement. The viewer already delivers `contentLanguage`,
   * `reducedMotion` and `contrast` as properties in this exact window, so this is the
   * mechanism that exists rather than a new one.
   *
   * ── BOTH VALUES ARE WRITTEN UNCONDITIONALLY, FOR `applyPreferences`'s STATED REASON ──
   *
   * A conditional assignment reintroduces the undefined property the mechanism exists to
   * close: a container whose aggregate happens to be absent at mount would be left with the
   * property its own class default answers, which is the same failure wearing a subtler
   * shape. The absent arm is a real value and it is written.
   *
   * ── WHAT IS DELIBERATELY NOT PUSHED ──
   *
   * `childWidgetId`. CONTAINER-024's whole subject is a child's identity and position
   * travelling through container code, and a container has no use for either: it renders one
   * `<slot name>` per slot and the host assigns the children. Sending it would put the
   * identity inside the boundary and leave the requirement satisfied only by the container's
   * good manners.
   *
   * @param {Element} element
   * @param {object} ref
   * @returns {void}
   */
  function pushHostValues(element, ref) {
    const widgetId = /** @type {any} */ (ref).widgetId;

    // THEMING TOKENS, BEFORE THE ELEMENT IS CONNECTED, so its first render is already themed.
    // The declarations come from the install record (MODULE-032), the host's values from the
    // `tokens` option and the author's from the entry (ENVELOPE-036..038). A container's
    // children inherit what is set on it (ENVELOPE-039), because they sit in its light DOM.
    const entry = /** @type {any} */ (byRef.get(ref))?.entry;
    const digest = entry?.module?.integrity;
    const declared = digest === undefined ? undefined : installed?.get(digest)?.tokens;
    if (Array.isArray(declared) && declared.length > 0) {
      const host = digest === undefined ? undefined : hostTokenValues.get(digest);
      const layers = {
        declared,
        host: host?.values,
        author: entry?.tokens,
        authorTheming: host?.authorTheming,
      };
      themed.set(/** @type {HTMLElement} */ (element), layers);
      applyTokens(
        /** @type {HTMLElement} */ (element),
        declared,
        { ...layers, contrast: currentPreferences.contrast },
        warnToken,
      );
    }

    // CONTAINER-021, ON THE MOUNT PATH BESIDE `applyPreferences`, AND FOR ITS REASON. The
    // push must land before the element is connected: LIFECYCLE-023 obliges a host to
    // deliver before the widget first renders, and a value pushed after the element is in
    // the document is a value the first render ignored. `mount.js` calls this immediately
    // after `applyPreferences` and immediately before `append`, which is that window.
    applyChildAvailability(element, availabilityOf(widgetId));

    const placed = plan.slotsOf.get(widgetId);
    if (placed === undefined) return;

    containerElements.set(widgetId, element);

    /** @type {any} */ (element).slots = Object.freeze(
      // A slot is its id and its label. Any other fact about a placement, such as a video's
      // time for it, is the container's own setting beside its slot field (FORM-056).
      placed.map((slot) => Object.freeze({ slotId: slot.slotId, label: slot.label })),
    );

    pushContainer(widgetId);
  }

  /**
   * Deliver one container's current aggregate to its element.
   *
   * ONE VARIABLE, ONE READING, TWO READERS — which is `observePreferences`'s own shape and is
   * here for the same reason. The mount push above and this update path both take the number
   * from `ledger.aggregate`, so a container mounted before a score and a container mounted
   * after one cannot answer differently. A recompute that pushed a freshly computed value
   * straight at the element while the mount path computed its own would be two readers of one
   * fact, and the disagreement would appear only on a page where a child scored during boot.
   *
   * @param {string} containerWidgetId
   * @returns {void}
   */
  function pushContainer(containerWidgetId) {
    const element = containerElements.get(containerWidgetId);
    if (element === undefined) return;

    // BOTH VALUES COME OFF THE HELD SOURCES AND BOTH ARE WRITTEN EVERY TIME. One function
    // writes both, so there is no path on which a container's map is refreshed and its grade
    // is not; and neither is conditional, for `applyPreferences`'s reason — see
    // `container-push.js`. `slotAvailability` and `aggregate` are the two pushes NO
    // `CONTAINER` requirement demands, and that record is in `container-push.js` rather than
    // here so it sits on the module that makes them.
    //
    // ONE CONTAINER'S REFUSAL STAYS WITH THAT CONTAINER. Every container is pushed on every
    // availability change, and with nesting a grandchild's score is lifted through each
    // container above it. A third-party element that throws on its setter would otherwise
    // stop the walk, and every other container on the page would miss the update.
    try {
      applyContainerPush(element, {
        availability: currentAvailability.get(containerWidgetId) ?? new Map(),
        aggregate: ledger.aggregate(containerWidgetId),
      });
    } catch (error) {
      logger.error(
        `[webnubs] The container "${containerWidgetId}" did not accept its slot availability ` +
          `or aggregate, and was skipped. ${/** @type {any} */ (error)?.message ?? String(error)}`,
      );
    }
  }

  /**
   * Re-deliver availability to every element this viewer currently owns.
   *
   * ── `observePreferences`'s LOOP, COPIED EXACTLY, AND THE SHAPE IS THE POINT ──
   *
   * The callback writes the held variable and then walks `contextTable.all()` re-applying
   * it. It does not push a freshly evaluated value straight at the elements. That is what
   * makes an element mounted AFTER a change and an element mounted BEFORE it take the same
   * answer: the mount path reads `currentAvailability` through `availabilityOf` at push
   * time, so both readings come from the one variable the evaluation just wrote.
   *
   * The register walked is the context table, which holds every element this viewer
   * currently owns keyed by the element itself. A widget whose module never resolved has a
   * mount reference and no element, and is therefore not in it.
   *
   * @returns {void}
   */
  function redeliverAvailability() {
    for (const { element, context } of contextTable.all()) {
      applyChildAvailability(element, availabilityOf(context.widgetId));
    }

    for (const containerWidgetId of containerElements.keys()) pushContainer(containerWidgetId);
  }

  /**
   * One event, two consumers, at the seam that already carries the derived context.
   *
   * ── GATING AND AGGREGATION ARE TWO CONSUMERS OF ONE TRIGGER, NOT TWO SUBSCRIPTIONS ──
   *
   * A gating condition observes sibling state that changes when a child reports, and
   * CONTAINER-013's recompute trigger is a child reporting a score. Those are the same
   * event arriving at the same place with the same host-derived attribution, so the two
   * are consumers of one trigger rather than two subscriptions to two. A second seam would
   * be a second place the attribution could be read differently — and TELEMETRY-021 makes
   * deriving that attribution the host's obligation precisely so it has ONE answer.
   *
   * ── THE ORDER IS DELIBERATE: OBSERVE FIRST, THEN AGGREGATE ──
   *
   * `ledger.record` THROWS on a child score outside the unit interval, and that refusal is
   * caught below. Deriving the observable aspects first means one child's malformed score
   * costs the page its aggregate and nothing else: the attempt that child started, and the
   * items it answered, are facts the ledger's arithmetic has no bearing on, and a gate
   * waiting on `attempted` must not stay shut because a later score was out of range.
   *
   * @param {object} event
   * @param {object} context
   * @returns {void}
   */
  function observeChildEvent(event, context) {
    const widgetId = /** @type {any} */ (context)?.widgetId;

    if (typeof widgetId === 'string') {
      const before = observedAspects.get(widgetId) ?? NO_ASPECTS_OBSERVED;
      const after = aspectsAfter(before, event);

      // `aspectsAfter` answers with the SAME record by identity when nothing changed, so a
      // page whose widgets are emitting progress events does not re-evaluate every gate on
      // every one of them.
      if (after !== before) {
        observedAspects.set(widgetId, after);
        reevaluateGates();
        redeliverAvailability();
      }
    }

    recomputeAggregate(event, context);

    // AFTER THE AGGREGATE, so a container's report reads the number this event produced. Only
    // a leaf's observation is kept; a container's derives from its slots.
    if (typeof widgetId === 'string' && isLeaf(widgetId)) {
      const before = observed.get(widgetId) ?? NOTHING_OBSERVED;
      const after = observationAfter(
        before,
        event,
        observedAspects.get(widgetId) ?? NO_ASPECTS_OBSERVED,
      );
      if (after !== before) {
        observed.set(widgetId, after);
        observationsChanged();
      }
    }
  }

  /**
   * CONTAINER-013, at the seam that already carries every event with its derived context.
   *
   * @param {object} event
   * @param {object} context
   * @returns {void}
   */
  function recomputeAggregate(event, context) {
    const parent = /** @type {any} */ (context)?.parent;
    if (typeof parent !== 'string') return;

    /** @type {boolean} */
    let changed;
    try {
      changed = ledger.record({
        containerWidgetId: parent,
        childWidgetId: /** @type {any} */ (context).widgetId,
        event,
      });
    } catch (error) {
      // ── THE LEDGER'S REFUSAL IS AN OPERATOR DIAGNOSTIC AND IT STOPS HERE ──
      //
      // `aggregate.js` throws rather than returning `false` when a child reports a score
      // outside the unit interval, because at its own boundary a `false` is
      // indistinguishable from "that was not a scored event" — the denominator would move
      // and nobody would be told. That refusal must not travel any further than this
      // function, for two reasons that are both about other people's code.
      //
      // `host.js`'s `recordEvent` calls this sink BEFORE `adapter?.recordEvent`, so a throw
      // escaping here would make one widget's malformed score delete every widget's
      // telemetry delivery for that event — a defect in one child silently costing the
      // platform its record of the page. And `recordEvent` is called by a widget, so the
      // throw would land inside third-party code that CHANNEL-017 tells to expect nothing
      // back at all.
      //
      // `04-UI-SPEC.md` C-2's split applies: the numbers go to the operator console and the
      // learner gets the honest absence, which is what the container renders while the
      // ledger holds no entry for that child.
      logger.error(
        `[webnubs] A container's aggregate was not recomputed. ${/** @type {any} */ (error)?.message ?? String(error)}`,
      );
      return;
    }

    if (!changed) return;

    pushContainer(parent);
    liftAggregate(parent);
  }

  /**
   * CONTAINER-032: carry a container's aggregate up to each container above it.
   *
   * A container emits no `result.scored` of its own, so its parent learns its score here, and
   * that parent's parent in turn. The walk stops at the first level whose inputs did not
   * change. Nothing here reaches telemetry: a container's grade is the host's arithmetic, and
   * the adapter already received the leaf event that started the walk.
   *
   * @param {string} containerWidgetId The container whose aggregate just changed.
   * @returns {void}
   */
  function liftAggregate(containerWidgetId) {
    let child = containerWidgetId;
    let parent = plan.claimedBy.get(child);
    while (parent !== undefined) {
      if (
        !ledger.recordAggregate({
          containerWidgetId: parent,
          childWidgetId: child,
          aggregate: ledger.aggregate(child),
        })
      ) {
        return;
      }
      pushContainer(parent);
      child = parent;
      parent = plan.claimedBy.get(child);
    }
  }

  const stack = createWidgetStack({
    container: stackHost.wrapper,
    refs,
    strings,
    preferences: () => currentPreferences,
    push: pushHostValues,
    resolve: resolveMountRef,
    live: () => !destroyed,
  });

  // The boxes the stack created, in mount order, joined back to the entries they render.
  //
  // JOINED THROUGH THE STACK'S OWN ARRAY AND NEVER THROUGH THE DOM. `refs` is
  // `topLevelResolutions.map(refFor)`, and `createWidgetStack` creates one box per ref in
  // that order, so `stack.pointBoxes[i]` IS the box for `topLevelResolutions[i]` — an
  // identity rather than a correspondence anybody has to preserve.
  //
  // The query this replaced (`root.querySelectorAll(':scope > .wn-mount')`) answered with
  // whatever was in the DOM. On a root a previous viewer had used — `destroy()` left every
  // box planted until this change — it returned the STALE boxes first, so every new entry
  // was registered against a dead element and no live box entered `boxes` at all.
  // `entryContaining` then answered `undefined` for every widget on the page,
  // `answerDiscovery` returned early, and not one widget received `detail.version` or
  // `detail.connect`. No error anywhere; each widget reported it as its own standalone
  // fallback. This phase made `parent` and `position` depend on that join, so the same
  // defect now costs a container its children's attribution as well as its host.
  topLevelResolutions.forEach((resolution, index) => {
    const box = stack.pointBoxes[index];
    if (box === undefined) return;
    boxes.set(box, { entry: resolution.entry, ...placementFor(resolution.entry, index) });
  });

  /**
   * What the context table records for one entry, with a stated fallback.
   *
   * The plan computes a placement for every entry it saw. The fallback exists for the entry
   * it did not — a widget the structural refusal path replaced the plan for — and it is the
   * page-order reading, which is what that entry is.
   *
   * @param {object} entry
   * @param {number} index
   * @returns {{parent: string | null, position: number}}
   */
  function placementFor(entry, index) {
    return plan.placementOf.get(entry) ?? { parent: null, position: index };
  }

  /**
   * The mount points for the children, created when their containers exist.
   *
   * @type {Array<{mount: () => Promise<string>, state: () => string}>}
   */
  const childPoints = [];

  /**
   * Offer focus to whatever a child's mount box currently holds, and answer honestly.
   *
   * THE BOX HOLDS EXACTLY ONE NODE AT A TIME — `createMountPoint`'s three states are
   * exclusive and its `clear()` empties the box between them — so "the first element child"
   * is the whole of the box's contents rather than a guess about which one to pick.
   *
   * THE ANSWER IS NARROWED TO `true` DELIBERATELY. A mounted widget returns `FOCUS-001`'s
   * boolean and it is passed straight through. A skeleton, a refusal notice, or an empty box
   * answers something that is not `true` — `undefined` from the DOM's own `focus()`, or
   * nothing at all — and this reports `false`, which is the honest answer because focus did
   * not move. `packages/viewer/src/focus-queue.js` treats a non-boolean as a move MADE, and
   * the divergence is deliberate rather than an inconsistency: that queue's non-widget
   * targets are host chrome the host chose to focus and knows is focusable, where this box's
   * non-widget contents are unfocusable by construction.
   *
   * A WIDGET WHOSE `focus` THROWS IS NOT CAUGHT HERE. The container calling across this
   * boundary is the party that has to survive a defective child without dropping an
   * exception into a learner's click handler, and it does; swallowing it here as well would
   * put two handlers on one failure and leave the diagnostic in the layer that knows least
   * about what the learner was doing.
   *
   * @param {Element} box
   * @returns {boolean}
   */
  function focusThroughBox(box) {
    const held = box.firstElementChild;
    if (held === null) return false;
    return /** @type {any} */ (held).focus() === true;
  }

  /**
   * Mount every container's children into its named slots (CONTAINER-004).
   *
   * ── WHY THE CHILD GETS ITS OWN BOX AND THE BOX CARRIES THE SLOT ──
   *
   * The two consequences of that measurement are these. A
   * child appended straight into the container element, carrying `slot` itself, would share
   * one mount point's `container` with every sibling — and `createMountPoint`'s `clear()`
   * empties that container, so the second child's mount would erase the first. Its skeleton
   * and its refusal notice would also be unslotted children of a shadow host whose template
   * declares only NAMED slots, which means neither would render at all, and UI-SPEC E1
   * requires both at the child's own place inside the slot.
   *
   * So the box is the host's own chrome node, it carries `slot = slotId`, and the mount point
   * renders into it. CONTAINER-004 is satisfied entirely in the light DOM by an act the HOST
   * performs on a node the HOST owns — which is what leaves CONTAINER-005, CONTAINER-017 and
   * CONTAINER-024 satisfied by there being no container code that could violate them.
   *
   * ── AFTER THE STACK, BECAUSE THE ELEMENT HAS TO EXIST TO BE APPENDED INTO ──
   *
   * A container whose module was refused has no light DOM to hold anything, so its children
   * are not mounted and its own mount point renders the refusal. That is one place where this
   * slice is deliberately thinner than the specification will want: a child of a refused
   * container is currently silent rather than separately refused.
   *
   * @returns {Promise<void>}
   */
  async function mountChildren() {
    // ONE LEVEL AT A TIME, TO ANY DEPTH (CONTAINER-032). A container's element is registered
    // in `containerElements` when it is pushed on mount, so a child container's own children
    // can only be placed once that child has mounted. Each pass mounts one level and the next
    // pass takes the containers among what it mounted. A container whose module failed never
    // registers, so its subtree is skipped and the rest of the page still renders.
    /** @type {ReadonlyArray<any>} */
    let level = topLevelResolutions;
    while (level.length > 0) {
      level = await mountLevel(level);
    }

    // A viewer destroyed mid-mount has nothing left to warn about.
    if (destroyed) return;

    // Depth counts CONTAINERS, so a leaf under three nested containers is depth three.
    const deepest = Math.max(0, ...[...plan.slotsOf.keys()].map((id) => depthOf(plan, id)));
    if (deepest > 3) {
      (logger.warn ?? logger.error).call(
        logger,
        `[webnubs] This content nests containers ${deepest} deep. Past three, the outer ` +
          'score is derived through enough policies that an author is unlikely to predict ' +
          'it (CONTAINER-003). It renders regardless.',
      );
    }
  }

  /**
   * Mount the slotted children of every container among `parents`.
   *
   * @param {ReadonlyArray<any>} parents Resolutions whose children to mount.
   * @returns {Promise<any[]>} The child resolutions mounted, for the next level.
   */
  async function mountLevel(parents) {
    /** @type {any[]} */
    const next = [];
    /** @type {any[]} */
    const points = [];

    for (const resolution of parents) {
      const placed = plan.slotsOf.get(resolution.entry?.widgetId);
      if (placed === undefined || placed.length === 0) continue;

      const containerElement = containerElements.get(resolution.entry.widgetId);
      if (containerElement === undefined) continue;

      for (const slot of placed) {
        const childResolution = resolutionOf.get(slot.entry);
        if (childResolution === undefined) continue;

        const box = ownerDocument.createElement('div');
        // CONTAINER-004, HOST-SET, ON THE HOST'S OWN NODE. Not a line of container code.
        box.slot = slot.slotId;

        // ── THE BOX HONOURS `FOCUS-001` ACROSS ITS OWN INTERPOSITION, AND THAT IS THIS
        // ── HOST'S OBLIGATION RATHER THAN THE CONTAINER'S ──
        //
        // `CONTAINER-026` requires a container that moves focus into a child to call
        // `FOCUS-001`'s method on it. What a container can name is THE ELEMENT IN ITS SLOT,
        // and on this viewer that element is this box rather than the widget — because the
        // box exists for the two reasons above and neither of them is negotiable.
        //
        // Left as a plain `div`, `focus()` here is `HTMLElement.prototype.focus` on a node
        // with no tabindex: it moves nothing and returns `undefined`. A container reading
        // that correctly as "not `true`" would fall to its own step heading on EVERY step
        // change, and focus would never once reach a child. The failure is silent, it looks
        // exactly like a well-behaved child declining, and it would make `CONTAINER-026`
        // unreachable in the reference implementation of the specification that states it.
        //
        // So the wrapper is transparent to the one method the contract puts across it. The
        // delegation returns the widget's own boolean UNCHANGED — never `true` for a widget
        // that returned `false`, and never `true` for a skeleton or a refusal notice, both
        // of which are unfocusable nodes whose `focus()` answers `undefined`. That is
        // `FOCUS-005` honoured by the host on the host's own node: a step whose child failed
        // integrity declines, and the container's terminal candidate takes focus, which is
        // the behaviour SL-3 already describes for that step in every other respect.
        //
        // WHY AN OWN PROPERTY RATHER THAN A CUSTOM ELEMENT. A registered wrapper element
        // would put a host-defined tag inside a container's light DOM, which is a second
        // thing a container could come to depend on; an own function on a node the host
        // created, owns, and removes is visible to nobody but the caller holding the box.
        box.focus = () => focusThroughBox(box);

        containerElement.append(box);

        boxes.set(box, {
          entry: slot.entry,
          parent: resolution.entry.widgetId,
          position: slot.position,
        });

        next.push(childResolution);
        const point = createMountPoint({
          container: box,
          ref: refFor(childResolution),
          strings,
          preferences: () => currentPreferences,
          push: pushHostValues,
          resolve: resolveMountRef,
          live: () => !destroyed,
        });
        childPoints.push(point);
        points.push(point);
      }
    }

    // Concurrently and independently, on `mountAll`'s own reasoning: sequential mounting
    // would make the first slow origin the second child's problem, and `mount()` never
    // rejects, so one refusal cannot abort the batch.
    await Promise.all(points.map((point) => point.mount()));
    return destroyed ? [] : next;
  }

  /** @type {boolean | undefined} */
  let blobImport;

  return {
    /**
     * Run the boot sequence and return what it reached.
     *
     * @returns {Promise<object>}
     */
    async boot() {
      // ── 4. THE PROBE, ONCE, BEFORE ANY WIDGET IS FETCHED ──
      blobImport = await probe();
      if (destroyed) return this.stats();

      if (blobImport === false) {
        logger.error(
          '[viewer] this page cannot import verified module bytes, so no widget was ' +
            'fetched. The viewer digests a widget’s bytes and imports them from a blob ' +
            'URL, which is the enforcement point of its integrity claim, and this page’s ' +
            'content-security-policy omits the blob scheme from script-src. Add blob: to ' +
            'script-src, and serve the page from a secure context so the digest ' +
            'primitive exists (INTEGRITY-011).',
        );
        booted = true;
        return this.stats();
      }

      // THE RECORD IS REPLAYED BEFORE ANYTHING MOUNTS. See `restoreRecord`.
      if (recordSupport) {
        await restoreRecord();
        if (destroyed) return this.stats();
      }

      await stack.mountAll();
      // A viewer torn down while its widgets loaded stops here: its boxes are gone, and the
      // children and the announcer's gate belong to a page it no longer hosts.
      if (destroyed) return this.stats();

      // AFTER THE STACK AND BEFORE `booted`, WHICH IS THE ANNOUNCER'S GATE. A container's
      // children are part of the page assembling itself, so holding the gate over them is
      // the same M-4 obligation the top-level widgets already get: a page of six steps must
      // not narrate its own construction six times.
      await mountChildren();

      booted = true;
      return this.stats();
    },

    /**
     * Release everything this viewer owns.
     *
     * The three releases happen together because they are one event: an element leaving
     * the page is an element whose context, whose ledger entry, and whose place in the
     * viewer's tree all stop being true at the same moment.
     *
     * THE MARKER IS DELIBERATELY LEFT PLANTED. A page whose viewer has been destroyed is
     * a page that expected a host and no longer has one, which is exactly what the marker
     * says; removing it would send a widget still on the page back to the bare-page
     * branch, which is the one claim that would be false.
     */
    destroy() {
      themed.clear();
      destroyed = true;
      // A save in flight may land; nothing is reported for it and nothing pending is written.
      recordWriter?.stop();
      stackHost.shadowRoot.removeEventListener(HOST_EVENT_TYPE, answerDiscovery);

      // The media-feature subscription is a resource on the same terms the discovery
      // listener is, and it is released here for the same reason: a host that gave up its
      // elements and kept a live subscription would go on re-reading the environment and
      // writing properties on behalf of a page it no longer hosts. Released BEFORE the
      // context table is emptied, so there is no window in which a change could arrive
      // against a half-released viewer.
      releasePreferences();

      for (const { element, context } of contextTable.all()) {
        allocator.release(context.widgetId);
        contextTable.release(element);
      }

      // THE VIEWER'S ELEMENT GOES WITH IT, and every box, refusal and widget inside it.
      // The root is left exactly as the host handed it over (a host-passed live region
      // aside), so a second `createViewer` on it starts from nothing.
      stackHost.host.remove();

      boxes.clear();
      // A container element this viewer no longer owns must not go on receiving pushed
      // aggregates: a late recompute against a torn-down page would write a property onto an
      // element on behalf of a viewer that has given up its elements, which is the same
      // resource the media-feature subscription is and is released for the same reason.
      containerElements.clear();
      notice.hide();
      if (liveRegion === undefined) region.remove();
    },

    /**
     * What the boot reached, as facts rather than as a rendering.
     *
     * @returns {object}
     */
    stats() {
      // EVERY MOUNT POINT, INCLUDING THE CHILDREN'S. `widgets` counts every entry in the
      // envelope, so counting only the top-level stack's outcomes would report a page of one
      // container and two children as one widget mounted out of three.
      //
      // `state` REMAINS THE TOP-LEVEL STACK'S, and that is deliberate rather than an
      // omission: UI-SPEC SL-3 says a child that failed integrity keeps its step and the
      // container renders normally around it, so a refused child is a fact about that step
      // rather than about the page. It is visible in `refused` and at its own mount point.
      const states = [...stack.points, ...childPoints].map((point) => point.state());
      return Object.freeze({
        widgets: entries.length,
        mounted: states.filter((state) => state === 'ready').length,
        refused: states.filter((state) => state === 'error').length,
        state: stack.state(),
        blobImport,
        booted,
        pinnedUrls: Object.freeze(resolutions.map((resolution) => resolution.pinnedUrl)),
        records: Object.freeze([...records]),
        affected: services.affected(),
        noticeShown: notice.shown(),
      });
    },

    /** The pieces a chrome surface is built against. Not configuration; construction. */
    internals: Object.freeze({
      announcer,
      focusQueue,
      contextTable,
      allocator,
      services,
      region,
      notice,
    }),
  };
}
