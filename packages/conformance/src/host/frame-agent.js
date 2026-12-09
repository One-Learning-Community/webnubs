// The frame-side agent: the half of the isolated transport that lives inside the
// isolated document, and the handoff that delivers a port to it.
//
// THE AGENT IS NOT AN OPTIMISATION. Functions are not structured-cloneable, and
// CHANNEL-002 requires a host to set a connect FUNCTION on the discovery event's
// detail before the dispatch returns. Therefore the outer realm physically cannot
// answer a discovery event raised inside an isolated frame: there is no way to put
// a function on a detail across a browsing context, and no amount of care with
// `postMessage` changes that. The agent exists in the frame's own realm, so its
// connect is a real local function, the discovery answer is synchronous exactly as
// it is on a bare page, and the widget's code path is byte-identical to the
// same-realm case. That identity is what makes "a widget's satisfaction of any
// requirement must not depend on which transport carries its host services"
// (CHANNEL-020) a fact rather than an approximation.
//
// The agent is the suite's own, written from the published specification text
// rather than imported from the reference client. A suite that imported the
// implementation it grades could not fail that implementation, and the failure
// would be invisible because every test would still be green (CONF-01).
//
// NO DEADLINE LIVES HERE, AND THE ABSENCE IS THE DESIGN. CHANNEL-014 puts the
// deadline at the caller, where it can be kept without the peer's cooperation. An
// agent-side deadline would be worse than redundant: an outer host that never
// answers is precisely what the uncooperative run of CHANNEL-022 exists to produce,
// and an agent that settled such a call early would convert it into a prompt
// failure the widget's own deadline never sees. The two runs would then diverge for
// a reason belonging to the harness rather than to the widget. What the agent does
// guarantee is that a call cannot outlive the channel: closing settles every
// outstanding call with `transport` from the closed set of CHANNEL-016.
//
// TWO THINGS THIS MODULE DELIBERATELY DOES NOT DO, written down so the omissions
// read as decisions rather than as gaps.
//
// 1. It does not build an import map. A map applies only to the document that
//    declared it and is not inherited by a frame, so the frame document does need
//    one of its own with its own integrity block — but the harness page renderer
//    already builds exactly that from the resolved substrate, and two renderers
//    that must agree about one map will eventually disagree. The disagreement would
//    surface as a bare-specifier failure only inside the frame, which is the
//    hardest place in the system to see it. The frame document parameterises the
//    existing renderer instead.
// 2. It does not reach for the harness page's instrumentation. A host that knew
//    about the harness would be a harness-shaped host and worthless as a reference
//    — the rule `register.js` set in Phase 1.
//
// One ordering obligation belongs to whoever mounts the frame document, and it is
// STANDALONE-011: the agent's discovery listener is installed when the port
// arrives, so the widget element must not be created until after that. A widget
// upgraded before a host is listening runs discovery, finds nothing, and adopts the
// default no-op host permanently, because CHANNEL-006 makes that outcome final.
//
// This module imports nothing. It was permitted the protocol's channel types and
// needs none of them at runtime: they are types, and importing them here would put
// an empty module and a bare specifier into a document whose import map is owned
// elsewhere.

/**
 * The message that carries a port into the frame.
 *
 * One constant with two consumers — the outer realm posts it, the agent matches it
 * — because a literal spelled twice is a literal that can drift, and the drifted
 * form is not an error anywhere: the frame simply never receives a port, the widget
 * inside it never finds a host, and every channel verdict degrades to a timeout
 * with nothing naming the cause.
 */
export const PORT_HANDOFF_KIND = 'webnubs:port';

/**
 * The discovery event type, fixed normatively by CHANNEL-001.
 *
 * Written here rather than imported from the suite's same-realm host, and the
 * distinction matters: this is not a copy of a sibling module's local choice, it is
 * the specification's own value, and both modules derive it from the same sentence.
 * A frame-side agent is exactly the artefact a third party writes for their own
 * deployment, and it must be writable from the published text alone.
 */
const DISCOVERY_EVENT_TYPE = 'webnubs:host';

/**
 * Hand a port into a frame, from the outer realm.
 *
 * NEVER A WILDCARD TARGET ORIGIN. The target origin names who may receive a
 * capability-bearing object, and the wildcard names everyone — including whatever
 * navigated the frame between the moment this code read `contentWindow` and the
 * moment the message was delivered. The port itself is safe once entangled, because
 * only its two ends can post to it; the one dangerous moment in the whole design is
 * this delivery, which is why the parameter is required, has no default, and is
 * rejected when it is not a usable origin.
 *
 * Rejected by throwing rather than by returning a code, deliberately. This is a
 * mistake in the code that mounts a frame — the outer realm's own, discoverable
 * before anything ships — and not a runtime condition a widget must handle, so
 * CHANNEL-015's "resolve, never throw" does not reach it. Failing quietly here
 * would mean a capability delivered to an unnamed recipient, which is the entire
 * threat this function exists to close.
 *
 * @param {Window} frameWindow The frame's content window.
 * @param {MessagePort} port The port to transfer. Transferred, never cloned.
 * @param {string} targetOrigin The one origin permitted to receive it. Required.
 * @returns {void}
 */
export function handOffPort(frameWindow, port, targetOrigin) {
  if (typeof targetOrigin !== 'string' || targetOrigin.trim() === '') {
    throw new TypeError(
      'handOffPort requires an explicit target origin naming the single frame permitted to ' +
        'receive this port. There is no default and there is no wildcard: a capability-bearing ' +
        'object offered to every origin is offered to whatever navigated the frame.',
    );
  }

  // Validated by PARSING IT AS AN ORIGIN rather than by rejecting the one string
  // that is not one. A denylist of forbidden spellings is the model this project
  // rejects everywhere else, and it is wrong here for the ordinary reason: the
  // wildcard is not the only value that fails to name a single recipient. An origin
  // is a scheme, a host and a port and nothing else, so a value that survives a
  // round trip through the platform's own parser unchanged is an origin, and
  // everything else — a path, a pattern, a bare hostname — is refused with the
  // value quoted back.
  let parsed;
  try {
    parsed = new URL(targetOrigin);
  } catch {
    parsed = null;
  }

  if (parsed === null || parsed.origin !== targetOrigin) {
    throw new TypeError(
      `handOffPort refuses the target origin "${targetOrigin}", which does not name exactly one ` +
        'origin. The recipient of a capability-bearing object is named in full — scheme, host ' +
        'and port — or the port is not handed over at all.',
    );
  }

  frameWindow.postMessage({ kind: PORT_HANDOFF_KIND }, targetOrigin, [port]);
}

/**
 * Build the function CHANNEL-010 requires to be bound to a declarable name the
 * widget did not declare.
 *
 * CONSTRUCTED IN THIS REALM AND NEVER MARSHALLED ACROSS THE PORT, which is forced
 * rather than chosen. Structured clone preserves only `name`, `message` and an
 * implementation-defined `stack` on an error, drops every own property of a
 * subclass, and rebuilds the value with a built-in prototype — so a refusal that
 * crossed would arrive with no `code`, no subclass identity, and a stack from the
 * wrong realm, defeating the one legibility requirement it exists to serve. The
 * widget is in this realm; so is its error.
 *
 * @param {string} service
 * @param {string} widgetName
 * @returns {() => never}
 */
function refuse(service, widgetName) {
  return function refused() {
    throw new Error(
      `${widgetName} called the host service "${service}", which it did not declare. ` +
        `Add "${service}" to the module's \`capabilities\` export and reinstall the widget:\n` +
        `  export const capabilities = Object.freeze([..., '${service}']);`,
    );
  };
}

/**
 * Install the in-frame agent.
 *
 * @param {object} options
 * @param {string} options.hostOrigin The one origin a port handoff is accepted
 *   from. Required, and compared before the transferred port is taken.
 * @param {string} options.revision The specification revision the outer host
 *   implements, announced on the discovery detail under CHANNEL-003. Supplied by
 *   whoever renders the frame document, because the outer host is the one that
 *   knows it — the agent announces a revision, it does not own one.
 * @param {readonly string[]} options.declarableServices The closed declarable set
 *   of CHANNEL-008, against which a widget's declaration is validated before any
 *   part of it is used to index anything.
 * @param {Window} [options.view] The frame's own window. A seam for tests; defaults
 *   to the global.
 * @param {EventTarget} [options.root] Where the discovery listener goes. Defaults
 *   to the frame's document, which is outside every widget's shadow root — which is
 *   why STANDALONE-003 makes the event composed and bubbling.
 * @returns {{detach: () => void, onPush: (handler: (payload: {name: string, value: unknown}) => void) => void}}
 */
export function installFrameAgent({
  hostOrigin,
  revision,
  declarableServices,
  view = globalThis,
  root = view.document,
}) {
  if (typeof hostOrigin !== 'string' || hostOrigin.trim() === '') {
    throw new TypeError(
      'installFrameAgent requires the origin it will accept a port from. An agent that ' +
        'accepted a port from anywhere would accept a capability from anywhere.',
    );
  }

  /** @type {MessagePort|null} The one port this agent will ever hold. */
  let port = null;

  /** @type {(() => void)|null} */
  let detachDiscovery = null;

  /** @type {((payload: {name: string, value: unknown}) => void)|null} */
  let pushHandler = null;

  /**
   * Correlation id to the function that settles that call.
   *
   * A `Map` rather than an object: the key arrives off the wire, and a `Map` lookup
   * for `__proto__` or `constructor` is a miss rather than a property hit.
   *
   * @type {Map<number, (response: unknown) => void>}
   */
  const pending = new Map();

  let nextId = 1;

  /**
   * Relay one request/response call and settle on the matching response.
   *
   * Resolves, never rejects: a widget that omitted a `try`/`catch` must not be able
   * to produce an unhandled rejection out of a host call (CHANNEL-015), and a
   * payload that cannot cross becomes the `payload` code of CHANNEL-016 rather than
   * a `DataCloneError` thrown at the widget's own call site.
   *
   * @param {string} service
   * @param {unknown[]} args
   * @returns {Promise<unknown>}
   */
  function relayCall(service, args) {
    return new Promise((settle) => {
      if (port === null) {
        settle({ ok: false, code: 'transport' });
        return;
      }

      const id = nextId;
      nextId += 1;

      pending.set(id, (response) => {
        if (!pending.has(id)) return;
        pending.delete(id);
        settle(response);
      });

      try {
        port.postMessage({ kind: 'call', id, service, args });
      } catch {
        pending.delete(id);
        settle({ ok: false, code: 'payload' });
      }
    });
  }

  /**
   * Relay one fire-and-forget call.
   *
   * RETURNS NOTHING, AND THAT IS THE CONTRACT RATHER THAN AN OMISSION (CHANNEL-017).
   * A resolved promise returned here for symmetry would be an invitation to await a
   * service LIFECYCLE-021 and LIFECYCLE-022 forbid a widget depending on, and a
   * widget that awaited one would hang against an outer host that never answers. No
   * correlation id is allocated, so the settling path above is not reachable from
   * here even by mistake.
   *
   * @param {string} service
   * @param {unknown[]} args
   * @returns {void}
   */
  function relayNotify(service, args) {
    if (port === null) return;
    try {
      port.postMessage({ kind: 'call', service, args });
    } catch {
      // A payload that cannot cross is dropped, because there is no correlation id
      // to report it on and nothing is permitted to be returned from here. The
      // alternative — throwing at the widget — is the one thing CHANNEL-015 forbids.
    }
  }

  /**
   * The connect function the agent sets on the discovery detail: a REAL LOCAL
   * FUNCTION IN THE FRAME'S OWN REALM, which is the whole reason this module exists.
   *
   * It builds the same attenuated grant the outer host builds, by picking from the
   * closed declarable set rather than by wrapping anything in a proxy — a trap frame
   * is anonymous in a stack trace and opaque in a debugger, so the refusal a
   * developer actually hits would arrive from nowhere in particular. Every declared
   * name is validated against `declarableServices` BEFORE it is used to select
   * anything, because a declaration is data that arrived with the widget and a
   * string like `constructor` used as an index resolves to something callable on
   * almost any object.
   *
   * Freezing the grant is an honesty boundary and not a security boundary: the
   * widget and this object share a realm and the same privileges. What the wire
   * refusal on the far side of this port enforces, under CHANNEL-011, is the rule
   * itself — and it does so whether or not the widget ever called this function.
   *
   * @param {{capabilities?: readonly string[], widgetName?: string}} [request]
   * @returns {Promise<Readonly<Record<string, Function>>>}
   */
  async function connect({ capabilities, widgetName = 'the widget' } = {}) {
    // An absent declaration is an EMPTY declaration and never a full grant. The
    // permissive reading inverts CHANNEL-009 exactly, and it does so silently.
    const declared = capabilities ?? [];

    for (const name of declared) {
      if (!declarableServices.includes(name)) {
        throw new Error(
          `${widgetName} declared the host service "${String(name)}", which does not exist. ` +
            `The declarable services are: ${declarableServices.join(', ')}. CHANNEL-008 closes ` +
            'that set, so this is a defect in the widget’s manifest rather than a runtime ' +
            'condition.',
        );
      }
    }

    const granted = new Set(declared);

    /** @type {Record<string, Function>} */
    const grant = {};
    for (const name of declarableServices) {
      if (!granted.has(name)) {
        grant[name] = refuse(name, widgetName);
        continue;
      }

      // The two fire-and-forget services return nothing; the two request/response
      // services return a promise. Which is which is the specification's, and the
      // agent must not blur it — returning a promise from `announce` would be the
      // invitation CHANNEL-017 exists to remove.
      grant[name] =
        name === 'readState' || name === 'writeState'
          ? (...args) => relayCall(name, args)
          : (...args) => relayNotify(name, args);
    }

    return Object.freeze(grant);
  }

  /**
   * Answer discovery in-frame, synchronously, during the dispatch (CHANNEL-002).
   *
   * The same two fields the outer host would set on a bare page, set by the same
   * kind of listener on the same kind of root. That sameness is the point.
   *
   * @returns {void}
   */
  function installDiscovery() {
    const listener = (event) => {
      event.detail.version = revision;
      event.detail.connect = connect;

      // Load-bearing rather than tidiness: the event is composed and bubbling, so
      // without the stop an outer listener in this same document would also answer
      // and overwrite the nearest answer with its own.
      event.stopPropagation();
    };

    root.addEventListener(DISCOVERY_EVENT_TYPE, listener);
    detachDiscovery = () => root.removeEventListener(DISCOVERY_EVENT_TYPE, listener);
  }

  /**
   * Take the port, once, from the one origin permitted to offer it.
   *
   * @param {MessageEvent} event
   * @returns {void}
   */
  function onHandoff(event) {
    // THE ORIGIN CHECK COMES BEFORE THE PORT IS TAKEN, NOT AFTER. An entangled port
    // is a capability: once it exists only its two ends can post to it, so the check
    // has exactly one place it can be and that place is the moment before the
    // capability is accepted. Checked after, it checks nothing — the capability is
    // already held, and whoever sent it is already inside.
    if (event.origin !== hostOrigin) return;

    if (event.data?.kind !== PORT_HANDOFF_KIND) return;

    const offered = event.ports[0];
    if (!offered) return;

    // ONE CHANNEL, ONE PORT, ALWAYS. A second handoff is ignored rather than
    // adopted: ordering is guaranteed within a port's task source and explicitly
    // not guaranteed across two of them, so a second port would make a write
    // followed by a read a race that reproduces one run in forty.
    if (port !== null) return;

    port = offered;

    port.onmessage = (message) => {
      const frame = message.data;

      if (frame?.kind === 'response') {
        // An id with no pending entry is a response to a call that already settled.
        // There is nothing left to do with it, and dropping it is not an error.
        pending.get(frame.id)?.(frame.response);
        return;
      }

      if (frame?.kind === 'push') {
        // The `kind` stays here. What a consumer receives is the payload, because
        // the framing is a reference-implementation detail under CHANNEL-019 and
        // anything that read `kind` would be depending on it.
        pushHandler?.({ name: frame.name, value: frame.value });
      }

      // Everything else — a `call`, a `cancel`, a kind nobody knows — is dropped in
      // silence. A throw out of a message handler is not catchable by anybody and
      // would end the channel with nothing naming the cause.
    };

    installDiscovery();
  }

  view.addEventListener('message', onHandoff);

  return {
    /**
     * Register the handler for host-initiated pushes — the preference delivery of
     * LIFECYCLE-023, arriving over the same one port in reverse. The last
     * registration wins; one agent serves one frame.
     *
     * @param {(payload: {name: string, value: unknown}) => void} handler
     * @returns {void}
     */
    onPush(handler) {
      pushHandler = handler;
    },

    /**
     * Release everything: the handoff listener, the discovery listener, the port,
     * and every call still waiting on it.
     *
     * Outstanding calls settle with `transport` rather than being abandoned. A
     * promise left pending forever holds its response payload and its caller's
     * continuation alive, and looks exactly like a working widget until the tab is
     * an hour old.
     *
     * @returns {void}
     */
    detach() {
      view.removeEventListener('message', onHandoff);
      detachDiscovery?.();
      detachDiscovery = null;

      for (const settle of [...pending.values()]) settle({ ok: false, code: 'transport' });
      pending.clear();

      if (port !== null) {
        port.onmessage = null;
        port.close();
        port = null;
      }
    },
  };
}
