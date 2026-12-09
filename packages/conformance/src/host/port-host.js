// The suite's host, speaking over one message port.
//
// This is the host half of the isolated transport: it owns no services of its own
// and decides nothing about capabilities. It receives a host — `createMinimalHost()`
// or anything with its shape — and turns that object's `connect`, `invoke` and six
// services into frames on a port. The uncooperative host decorates a minimal host
// and is substitutable here with no change to this file, which is the whole reason
// the host arrives as a parameter rather than being constructed inside.
//
// ONE CHANNEL, ONE PORT, ALWAYS. Each `MessagePort` has its own port message queue,
// and a port message queue is its own task source. Ordering within one task source
// is guaranteed by specification; ordering ACROSS task sources is explicitly not
// guaranteed, and that holds even for two ports owned by the same object. So a
// second port — for pushes, for telemetry, for "priority" — turns a `writeState`
// followed by a `readState` into a race that returns the stale value on one engine,
// under load, one run in forty, and reproduces for nobody. Calls, responses,
// cancels, and pushes all ride this one port, discriminated by a `kind` field.
// This module creates no channel and no second port; it receives one.
//
// THE FRAMING BELOW IS A REFERENCE-IMPLEMENTATION DETAIL AND CHANNEL-019
// DELIBERATELY KEEPS IT OUT OF THE SPECIFICATION. A widget never sees a frame: it
// speaks the same-realm contract of CHANNEL-001 through CHANNEL-017 to whatever
// answered its discovery event, and under isolation that is the in-frame agent of
// `frame-agent.js`, which relays. Specifying this framing would make it a permanent
// public contract — every later change to it a breaking change to the protocol — in
// exchange for an interoperability nobody has asked for, since a widget and the
// host that isolates it are always deployed together. A third party implements
// discovery and inherits isolation for free. CHANNEL-018 is the one constraint that
// does cross: every argument and every response here has to be structured-cloneable,
// which is why an unpostable response becomes a `payload` failure rather than an
// exception.
//
// Nothing here reaches for the harness page's instrumentation. A host that knew
// about the harness would be a harness-shaped host and worthless as a reference —
// the rule `register.js` set in Phase 1, inherited by every host written since.
//
// This module imports nothing. It was permitted to import `./minimal-host.js` and
// the protocol's channel types, and needs neither: the capability decision belongs
// to the host object it wraps, and the channel types are types — importing them at
// runtime would put an empty module and a bare specifier into a document whose
// import map is owned by the harness page renderer.

/**
 * The frame kinds this host answers, and the one it sends unsolicited.
 *
 * A frozen set rather than a chain of comparisons, and membership is checked with
 * it rather than against it: a frame naming `toString` or `__proto__` as its kind
 * is an ordinary miss on a `Set`, where a lookup on an object literal would be a
 * property hit.
 */
const KNOWN_KINDS = new Set(['call', 'response', 'cancel', 'push']);

/**
 * What every isolated session announces about itself before it grades anything.
 *
 * THE SEAM EXISTS AND HAS NO CALLER, AND THAT IS THE WHOLE OF THIS WARNING.
 * `push(name, value)` below and `onPush(handler)` in `frame-agent.js` are the two halves
 * of the LIFECYCLE-023 preference delivery over this transport. Neither half is called by
 * anything: `grep -rn "onPush" packages/conformance/src` returns the declaration and
 * nothing else. So a widget graded under `--isolated` mounts with `contentLanguage`,
 * `reducedMotion` and `contrast` all `undefined`, and its own defaults decide — which is
 * exactly the failure the same-realm host closed in this phase, still open on the other
 * transport. It is tracked as deferred item D5.1-1.
 *
 * A DEFERRAL IS A SCHEDULE AND NOT AN EXEMPTION, AND THIS IS THE SHIPPED ARTIFACT THIRD
 * PARTIES RUN TO MAKE A CONFORMANCE CLAIM. Nothing currently grades receipt of the three
 * properties, so no widget receives a false verdict from this today — but the moment an
 * assertion does, a silent gap becomes a false negative against conformant widgets. A
 * green isolated run must not read as coverage of A11Y-010 or A11Y-011 in the meantime,
 * and the only thing standing between "not covered" and "covered" for a reader of the
 * output is this line.
 *
 * IT IS EMITTED PER SESSION RATHER THAN ONCE PER PROCESS. A module-level latch would make
 * the warning depend on which session happened to run first, which is the kind of hidden
 * ordering this package refuses everywhere else.
 */
export const ISOLATED_PREFERENCE_GAP =
  '@webnubs/conformance: the isolated transport does not yet deliver LIFECYCLE-023 ' +
  'preferences — a widget graded under --isolated receives no contentLanguage, no ' +
  'reducedMotion and no contrast, and answers from its own defaults. Results for ' +
  'A11Y-010 and A11Y-011 under --isolated are NOT evidence. Tracked as D5.1-1.';

/**
 * Serve one host over one already-entangled message port.
 *
 * @param {object} options
 * @param {{invoke: Function, connect?: Function}} options.host The host to serve.
 *   Anything with a minimal host's shape; the uncooperative host of the double run
 *   is one of these.
 * @param {MessagePort} options.port The port this session owns for its whole life.
 *   Entangled and transferred by someone else — see `frame-agent.js`.
 * @param {readonly string[]} [options.declared] What the widget on the other end
 *   declared. Known statically rather than negotiated over the wire, and that is
 *   CHANNEL-007 working as intended: `capabilities` is a frozen export readable
 *   without instantiating the widget, so the host that installed those bytes
 *   already knows the answer before the widget connects. It is also what makes
 *   CHANNEL-011 enforceable against a hand-rolled widget that never calls a connect
 *   function at all — the refusal below consults this declaration and no grant
 *   object.
 * @param {(message: string) => void} [options.warn] Where {@link ISOLATED_PREFERENCE_GAP}
 *   goes. A seam for tests, in the same spirit as `installFrameAgent`'s `view` and
 *   `attach`'s `root`: the announcement is a behaviour of this function and has to be
 *   assertable without reading the process's console.
 * @returns {{push: (name: string, value: unknown) => void, close: () => void, records: object}}
 */
export function createPortHost({ host, port, declared = [], warn = console.warn }) {
  // ANNOUNCED BEFORE THE PORT IS WIRED, so a session that fails to establish has still
  // said what it would not have delivered.
  warn(ISOLATED_PREFERENCE_GAP);

  const session = { declared };

  /**
   * What this session saw. The suite asserts against these: "the client sent a
   * cancel" is only checkable against a host that kept the list, and a dropped
   * frame that left no trace would be indistinguishable from a frame that never
   * arrived.
   */
  const records = {
    /** @type {Array<{id: unknown, service: string}>} */ calls: [],
    /** @type {Array<{service: string}>} */ notifications: [],
    /** @type {Array<{id: unknown}>} */ cancels: [],
    /** @type {unknown[]} */ dropped: [],
    /** @type {Array<{id: unknown, description: string}>} */ errors: [],
  };

  let closed = false;

  /**
   * Post one frame, and never throw at the caller.
   *
   * `postMessage` throws `DataCloneError` synchronously when a value cannot cross
   * (CHANNEL-018), and this is called from inside a message handler where a throw
   * is not catchable by anybody. So the failure is converted into the one thing the
   * client can read: an unsuccessful response carrying `payload` from the closed
   * five-value set of CHANNEL-016. A refusal or a failure is always a plain object
   * and never a marshalled error — structured clone keeps only `name`, `message`
   * and `stack` on an error and drops every own property of a subclass, so a `code`
   * sent that way would not arrive.
   *
   * @param {object} frame
   * @param {unknown} [id] The correlation id, when there is one to fall back on.
   * @returns {void}
   */
  function post(frame, id) {
    if (closed) return;

    try {
      port.postMessage(frame);
    } catch {
      if (id === undefined) return;
      try {
        port.postMessage({ kind: 'response', id, response: { ok: false, code: 'payload' } });
      } catch {
        // The fallback is a plain object of two primitives, so reaching here means
        // the port itself is gone. Dropping is all that is left, and the client's
        // own deadline under CHANNEL-014 is what settles the call — which is
        // exactly why that deadline is required to live at the caller.
      }
    }
  }

  /**
   * One frame in — and the port's message queue enabled in the same breath.
   *
   * THE HANDLER IS ATTACHED BY ASSIGNING `onmessage`, AND THAT IS THE MITIGATION
   * RATHER THAN A STYLISTIC PREFERENCE. A port's message queue starts disabled.
   * Enabling it takes an explicit `start()` whenever the handler is registered as an
   * event listener; it is implied only by assigning `onmessage`. A forgotten enable
   * does not error — it queues every frame forever, so every call times out and the
   * suite reports a host that never answers. That is precisely the never-resolving
   * signature the uncooperative host exists to test, so the double run would agree
   * with itself and nothing anywhere would look wrong. Assigning removes the
   * possibility instead of documenting it.
   *
   * The listener-registration method is named nowhere in this file, deliberately
   * rather than by accident of phrasing: its bare presence under `src/host/` is the
   * warning sign, and writing it even inside a comment would blind a grep to the
   * real thing.
   */
  port.onmessage = (event) => {
    const frame = event.data;

    // Anything unrecognised is dropped in SILENCE, and dropping rather than
    // throwing is required. A throw out of a message handler is not catchable by
    // the host that owns this port — it surfaces as an unhandled error in whatever
    // task delivered the message — so a single malformed frame would end the
    // channel with nothing naming the cause and every subsequent call would report
    // a host that stopped answering.
    if (!KNOWN_KINDS.has(frame?.kind)) {
      records.dropped.push(frame);
      return;
    }

    if (frame.kind === 'cancel') {
      // Recorded, and nothing else happens. Cancellation is best-effort by
      // construction: under CHANNEL-014 the call has ALREADY settled at the client
      // by the time this frame arrives, because the client's deadline does not wait
      // for this host's acknowledgement. A host that ignores cancellation entirely
      // is conformant and merely wasteful. What recording buys is an assertion that
      // can observe the client sent one.
      records.cancels.push({ id: frame.id });
      return;
    }

    if (frame.kind !== 'call') {
      // `response` and `push` travel the other way. Receiving one means the peer is
      // confused about which end it is; there is nothing useful to answer with, so
      // it joins everything else that is dropped.
      records.dropped.push(frame);
      return;
    }

    // A call with no correlation id is a fire-and-forget send, and NOTHING IS
    // POSTED BACK FOR IT. An acknowledgement would make `recordEvent` and
    // `announce` awaitable through the back door, which is exactly the dependency
    // LIFECYCLE-021 and LIFECYCLE-022 forbid — a widget that awaited one would have
    // made telemetry a blocking step of its own rendering.
    const correlated = frame.id !== undefined;

    if (correlated) records.calls.push({ id: frame.id, service: frame.service });
    else records.notifications.push({ service: frame.service });

    // The whole route is guarded, because the host being served is not necessarily
    // this suite's own: a decorated host may throw, and an unhandled rejection out
    // of an asynchronous message handler is as unreachable as a synchronous throw.
    // A correlated call whose route threw is left unanswered on purpose rather than
    // answered with an invented code — the client's own deadline settles it, which
    // is CHANNEL-014's guarantee being kept without this end's cooperation.
    Promise.resolve()
      .then(() => host.invoke(frame.service, frame.args, { declared: session.declared }))
      .then(
        (response) => {
          if (correlated) post({ kind: 'response', id: frame.id, response }, frame.id);
        },
        (error) => {
          records.errors.push({ id: frame.id, description: String(error?.message ?? error) });
        },
      );
  };

  return {
    records,

    /**
     * Send an unsolicited frame with no correlation id.
     *
     * The preference push of LIFECYCLE-023 travels this seam in reverse, over the
     * same one port for the reason shouted in the header: a second port for pushes
     * is the change that makes ordering undefined.
     *
     * @param {string} name
     * @param {unknown} value
     * @returns {void}
     */
    push(name, value) {
      post({ kind: 'push', name, value });
    },

    /**
     * Close the port and clear the handler. Idempotent — a real port does not enjoy
     * being closed twice, and a session tearing down along two paths at once is
     * ordinary rather than a bug.
     *
     * @returns {void}
     */
    close() {
      if (closed) return;
      closed = true;
      port.onmessage = null;
      port.close();
    },
  };
}
