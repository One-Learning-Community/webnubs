// The zero-dependency main entry. The whole host-services channel, and no framework.
//
// NOTHING REACHABLE FROM THIS FILE MAY IMPORT A BARE SPECIFIER. Not `lit`, not
// `@webnubs/protocol-types`, not a Node builtin, not anything. That is D-12's checkable
// claim and it is the reason this package has two entry points rather than one: a
// vanilla `HTMLElement` implementer gets discovery, the revision check, the capability
// grant, the channel, both transports, and the default host from here, and inherits no
// framework in exchange. The moment one bare import appears anywhere in the reachable
// graph, that implementer inherits it silently — their bundle grows, their import map
// gains an entry they did not ask for, and the project's core claim has become false
// without anybody editing a sentence that says it.
//
// The claim is enumerated rather than asserted. `test/no-lit-in-main.test.js` walks this
// graph from source and fails on the first non-relative specifier it finds.
//
// `connectHost` at the bottom is the one function a widget calls. Everything above it in
// this file is re-exported for host and viewer implementers, who need the channel and
// the transports to build the other end; everything below it — discovery, the version
// check, the grant, the default host — is reachable by a widget only through it, which
// is what makes the outcome of a connection three shapes rather than a sequence of steps
// a widget could get half-way through.
//
// Grouped re-export blocks by source module, alphabetised within a group, then a
// separate import block for the three symbols this file itself calls. Importing *and*
// re-exporting rather than writing a bare barrel is `packages/conformance/src/index.js`'s
// precedent and it earns its verbosity here: the import block is the honest list of what
// the entry point depends on, and a bare barrel would hide it.

export {
  DECLARABLE,
  DEFAULT_TIMEOUT_MS,
  FAILURE_CODES,
  FRAME_KINDS,
  HOST_EVENT_TYPE,
  HOST_EXPECTED_ATTRIBUTE,
  PROTOCOL_REVISION,
} from './codes.js';

export { createConfigCheck } from './check.js';

// The rule for an address a widget loads an image or a recording from.
export { assetAddress, assetOf } from './address.js';

export { isCompatible, parseRevision } from './version.js';

export { buildGrant } from './grant.js';

export { createChannel } from './channel.js';

export { createDirectTransport, narrowToTransport } from './transport/direct.js';

export { createPortTransport } from './transport/port.js';

export { createDefaultHost } from './default-host.js';

export { acquireHost } from './discovery.js';

// Re-exported from the framework-free entry rather than from `./lit`, so a vanilla
// `HTMLElement` implementer gets the D-15 banner on the same terms as everything else
// here. Withholding it would make the one diagnostic that only exists because a page
// broke available exclusively to people who took the Lit shortcut, which is the boundary
// this package's two entry points draw pointing the wrong way. The module builds DOM
// against the root it is handed and imports nothing — the no-bare-specifier claim is
// untouched.
export {
  HOST_ABSENT_PART,
  HOST_ABSENT_STRINGS,
  renderHostAbsentNotice,
} from './host-absent-notice.js';

// The pushed preferences as one stylesheet and the class names that switch it on, so every
// widget applies raised contrast and reduced motion the same way and none writes an inline
// style. Framework-free, like everything else here.
export { PREFERENCE_CSS, preferenceClasses, preferenceStyleSheet } from './preferences.js';

import { PROTOCOL_REVISION } from './codes.js';
import { createDefaultHost } from './default-host.js';
import { acquireHost } from './discovery.js';

/**
 * Every element that has ever attempted discovery, mapped to the connection it got.
 *
 * CHANNEL-006 makes discovery exactly once per element and its outcome final for the
 * life of that element, and STANDALONE-011 is the host-side obligation that makes the
 * rule safe — a host attaches its listener before it registers the element and before it
 * connects that element to a document, so there is no window in which a widget can
 * dispatch into an empty page that will have a host a moment later. The two requirements
 * are meaningless apart, and this map is the widget's half.
 *
 * A `WeakMap`, so an element that is discarded takes its connection with it. A `Map`
 * would hold every widget a long-lived page ever mounted, which on a page of paged
 * content is an unbounded leak that looks like nothing at all.
 *
 * The value is the promise rather than the settled connection, so two calls that overlap
 * are one discovery. Memoising on resolution instead would dispatch twice whenever the
 * second call arrived before the first host had answered — a race that reproduces under
 * a slow host and nowhere else.
 *
 * @type {WeakMap<EventTarget, Promise<object>>}
 */
const connections = new WeakMap();

/**
 * Acquire a host and connect to it. The one function a widget calls.
 *
 * Resolves to one of five shapes, distinguished by `mode`, and never rejects:
 *
 * - `{mode: 'default', services, signal, close}` — nothing answered discovery on a page
 *   that never claimed to have a host, so the widget is talking to the no-op host of
 *   STANDALONE-005. Not an error and not a degraded mode: §1 of `04-standalone.md`
 *   requires a widget not to branch on it.
 * - `{mode: 'host-absent', services, signal, close}` — nothing answered discovery on a
 *   page that said a host was expected (D-15). Structurally identical to `default`,
 *   because the widget must stay fully usable, and named differently because the page is
 *   broken and somebody has to be told. See below.
 * - `{mode: 'host', services, signal, close}` — a compatible host answered and granted.
 * - `{mode: 'incompatible', hostRevision, widgetRevision}` — a host answered with a
 *   revision this widget cannot use (CHANNEL-004). No services, deliberately.
 * - `{mode: 'unavailable', hostRevision, widgetRevision}` — a compatible host answered
 *   and then failed to complete the connection. No services, for the same reason.
 *
 * `host-absent` CARRIES SERVICES AND THE OTHER TWO FAILURE SHAPES DO NOT, WHICH IS NOT AN
 * INCONSISTENCY. The prohibition below is on substituting the no-op for a host that is
 * *present* on the page and unusable; there, something works and the widget must not talk
 * past it. Here nothing is present at all, so there is nothing to talk past and no
 * substitution being hidden — withholding services would take a working activity away
 * from a learner on top of not recording it. What `host-absent` adds is the name: this
 * widget is not recording, and the caller renders a notice saying so rather than letting
 * a broken page pass for a bare one.
 *
 * THE TWO REFUSAL SHAPES CARRY NO `services` KEY AT ALL, AND THAT IS D-04 EXPRESSED AS A
 * SHAPE RATHER THAN AS A RULE SOMEBODY HAS TO FOLLOW. CHANNEL-005 forbids substituting
 * the default host for an incompatible one, and the reason is that the substitution is
 * invisible: on a page that has a working host, a widget quietly talking to a no-op
 * renders, accepts a learner's answers, and routes every one of them and every telemetry
 * event into nowhere. Nobody notices until a report comes back empty, weeks later, with
 * no error anywhere to explain it. Leaving the key absent rather than binding it to the
 * default host means there is nothing to call, so the substitution cannot be performed
 * by an edit that looked harmless.
 *
 * @param {EventTarget} element The widget element.
 * @param {object} [options]
 * @param {string} [options.revision] The revision the widget was written against.
 * @param {readonly string[]} [options.capabilities] The widget's frozen `capabilities`
 *   export (CHANNEL-007). Absent is an empty declaration and never a full grant.
 * @param {string} [options.name] Diagnostic name for a refusal message.
 * @returns {Promise<object>}
 */
export function connectHost(element, { revision = PROTOCOL_REVISION, capabilities, name } = {}) {
  const existing = connections.get(element);
  if (existing !== undefined) return existing;

  const connection = establish(element, { revision, capabilities, name });
  connections.set(element, connection);
  return connection;
}

/**
 * The body of one connection attempt, run at most once per element.
 *
 * @param {EventTarget} element
 * @param {{revision: string, capabilities?: readonly string[], name?: string}} widget
 * @returns {Promise<object>}
 */
async function establish(element, { revision, capabilities, name }) {
  const acquired = acquireHost(element, { revision });

  if (acquired.kind === 'incompatible') {
    // Refused before adoption rather than after it. A widget that connected and then
    // refused would already have made the host allocate a grant and, over an isolated
    // transport, exchange a port — for a host it was never going to talk to.
    return {
      mode: 'incompatible',
      hostRevision: acquired.hostRevision,
      widgetRevision: acquired.widgetRevision,
    };
  }

  if (acquired.kind === 'default' || acquired.kind === 'expected') {
    // ONE PATH FOR BOTH, DELIBERATELY. The two outcomes differ in what the page claimed
    // and in nothing the widget does afterwards: the same no-op host, the same grant, the
    // same teardown, the same everything. Writing them as two branches would invite the
    // second to drift into a degraded mode — a withheld service here, a stubbed answer
    // there — and a widget that is *less* usable on a broken page has turned one failure
    // into two. The only difference is the mode, and the mode is the notice.
    //
    // The default host is constructed here rather than shared at module scope. Sharing
    // one would be safe today, because nothing in it holds state, and would stop being
    // safe the first time it grew a store — at which point two widgets on one bare page
    // would read each other's answers, which is the cross-contamination bug the state
    // key's instance tuple exists to prevent everywhere else.
    const host = createDefaultHost();

    // PREFERENCES BEFORE THE CONNECTION, AND BEFORE THIS FUNCTION'S FIRST `await`, WHICH
    // IS WHAT MAKES "BEFORE THE WIDGET FIRST RENDERS" TRUE RATHER THAN LIKELY.
    // LIFECYCLE-023 is a MUST on a host to deliver the content language and the user
    // preferences before first render, and a preference that arrives after the first
    // paint is a preference the first paint ignored. There is no `await` above this line
    // on the default path, so the push completes synchronously inside the
    // `connectHost(...)` call a widget makes from its `connectedCallback` — one tick
    // ahead of the microtask in which `ReactiveElement` schedules its first update, and
    // ahead of anything a hand-rolled widget could render.
    //
    // This ORDER is the same one `packages/conformance`'s harness host uses when it
    // mounts a widget, and the agreement is deliberate: the bare page and the hosted page
    // deliver the same things in the same order, so a widget cannot tell which it is on
    // by watching when its properties arrive. That is STANDALONE-002 held at the one
    // place it would otherwise be easy to break.
    host.pushPreferences(element);

    const services = host.connect({ capabilities, widgetName: name });
    return connected(
      acquired.kind === 'expected' ? 'host-absent' : 'default',
      host.version,
      revision,
      services,
    );
  }

  try {
    // `await` rather than a direct call, because a real host's connect is asynchronous:
    // over an isolated transport it has a port to exchange before it can answer. The
    // default host's is synchronous and awaits identically, so the two are one path.
    const services = await acquired.connect({ capabilities, widgetName: name });
    return connected('host', acquired.hostRevision, revision, services);
  } catch {
    // A host that announced a usable revision and then failed to hand back a grant is a
    // host that cannot be adopted, and the same prohibition applies as above: it is NOT
    // replaced by the default host, because a working host is present on this page.
    //
    // The thrown value is deliberately discarded rather than carried on the result. What
    // a widget puts on this object is a candidate for being rendered, and a stack or an
    // internal path rendered to a learner is a disclosure nobody authorised
    // (LIFECYCLE-026). Whoever is debugging the host has the exception in their own
    // realm, where it belongs.
    return {
      mode: 'unavailable',
      hostRevision: acquired.hostRevision,
      widgetRevision: revision,
    };
  }
}

/**
 * Assemble a successful connection, with its lifetime signal and its teardown.
 *
 * @param {'default'|'host-absent'|'host'} mode
 * @param {string} hostRevision
 * @param {string} widgetRevision
 * @param {object} services The grant the host built (CHANNEL-010), passed through
 *   untouched. It is not re-wrapped: the grant is the host's attenuation of its own
 *   authority, and a client that rebuilt it would be enforcing its own opinion of what
 *   the host granted rather than what the host granted.
 * @returns {{mode: string, hostRevision: string, widgetRevision: string, services: object, signal: AbortSignal, close: () => void}}
 */
function connected(mode, hostRevision, widgetRevision, services) {
  // The connection's lifetime as an `AbortSignal`, which is the hook CHANNEL-013
  // explicitly invites a widget to pass to every request/response call it makes.
  //
  // THIS IS WHAT MAKES `close()` LOAD-BEARING RATHER THAN CEREMONIAL, AND IT IS THE
  // LIFECYCLE-014 OBLIGATION IN FULL. One pending service call is a deadline, an entry in
  // the channel's pending map, and an abort listener on a signal the caller may keep for
  // the rest of the session — three leaks, not one. A widget that disconnects mid-call
  // and does not close leaks all three per call, and on a page of paged content that is
  // per call per slide. Aborting the signal settles every call issued under it with
  // `{ok: false, code: 'aborted'}`, which drains the map and removes the listeners, and
  // it does so without the host's cooperation or consent.
  const lifetime = new AbortController();

  return {
    mode,
    hostRevision,
    widgetRevision,
    services,
    signal: lifetime.signal,

    /**
     * Tear the connection down. Idempotent — a widget tearing down along two paths at
     * once is ordinary rather than a bug, and a second abort on a settled controller is
     * a no-op in the platform anyway. The guard is written down so that reading this
     * function answers the question rather than sending a reader to a specification.
     *
     * @returns {void}
     */
    close() {
      if (lifetime.signal.aborted) return;
      lifetime.abort();
    },
  };
}
