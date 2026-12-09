// One correlator for a closed four-service surface.
//
// This file is the whole of the guarantee that a widget's service call settles.
// It hands a call to a transport with a correlation id attached, holds the
// settle function in a map until an answer for that id comes back, and settles
// it exactly once whatever arrives afterwards. The deadline that bounds the wait
// is this end's, composed with the caller's own `AbortSignal` into one signal, so
// that a call settles without the peer's cooperation and without its consent.
// That is all it is (CHANNEL-013 through CHANNEL-017, CHANNEL-019).
//
// What it deliberately is not: a general RPC layer. There is no method
// registry, no serialisation strategy, no retry, no backpressure, and no
// streaming. The service surface it correlates is closed at four names and the
// argument shapes are the specification's, so every generalisation this file
// could grow is a feature nobody can call. The concrete failure that discipline
// prevents is the one CHAN-04 exists to catch: a host that accepts a call and
// never answers, leaving a widget's promise pending forever, its abort listener
// attached, and its response payload alive — a leak that looks like a working
// widget right up until the tab is an hour old.
//
// ONE CHANNEL USES EXACTLY ONE TRANSPORT AND, OVER A PORT, EXACTLY ONE PORT.
// Message ordering is guaranteed within a port's task source and is explicitly
// undefined across two ports that share one owner, so a second port for pushes
// or for priority makes a write followed by a read a race with no fix. It would
// reproduce on one engine, under load, one run in forty. If a future change
// wants a second channel of communication, it gets a second `kind` on this port
// and never a second port.
//
// Nothing here knows which transport it is talking to. `postFrame`,
// `setFrameHandler`, and `close` are the entire seam, and the transports implement
// that seam twice — once by direct call, once over a `MessagePort` — without
// this file gaining a branch.
//
// This module imports only `./codes.js`.

import { DEFAULT_TIMEOUT_MS, FRAME_KINDS } from './codes.js';

// Membership is checked against the frozen set rather than by a chain of
// comparisons, so a frame naming `toString` or `__proto__` as its kind is an
// ordinary miss. `Set` for the same reason the pending entries live in a `Map`:
// neither has a prototype chain a wire-supplied string can reach through.
const KNOWN_KINDS = new Set(FRAME_KINDS);

// The failure codes below are written as literals. They are members of
// `FAILURE_CODES` in `./codes.js`, and a name lookup here would not make a typo
// any less possible — so the link is enforced where it can actually fail, by a
// test asserting that every code this module produces is in that closed set.
//
// A fresh object per settlement rather than one shared frozen constant. A widget
// owns a value this module handed it and may do what it likes with it, and a
// shared frozen object would turn a harmless `response.detail = …` into a
// TypeError thrown out of a module whose whole contract is that it does not
// throw at its caller.
const transportFailure = () => ({ ok: false, code: 'transport' });

/**
 * Create a channel over one transport.
 *
 * @param {{postFrame: (frame: object) => void, setFrameHandler: (handler: (frame: unknown) => void) => void, close: () => void}} transport
 * @param {{timeoutMs?: number}} [options] The default deadline, in
 *   milliseconds, for every request/response call this channel issues.
 *   Overridable per call.
 * @returns {{request: Function, notify: Function, onPush: Function, close: () => void}}
 */
export function createChannel(transport, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  /**
   * Correlation id to the function that settles that call.
   *
   * A `Map`, not an object: the key arrives off the wire, and a `Map` lookup for
   * `__proto__` or `constructor` is a miss rather than a property hit.
   *
   * @type {Map<number, (response: unknown) => void>}
   */
  const pending = new Map();

  // A monotonic integer rather than `crypto.randomUUID()`, and this is a choice
  // rather than an oversight — please do not "fix" it. A correlation id is only
  // ever compared against the ids of one channel instance; it is not a global
  // identifier, it names nothing outside this closure, and it is never persisted
  // or logged anywhere it could collide with another channel's. An integer keeps
  // the frames short and, far more usefully, keeps a message trace readable: a
  // reader can see at a glance that the response to call 7 arrived after call 9
  // was issued. Thirty-six characters of hex would hide that.
  let nextId = 1;

  let closed = false;

  /** @type {((payload: {name: string, value: unknown}) => void)|null} */
  let pushHandler = null;

  transport.setFrameHandler((frame) => {
    // Anything unrecognised is dropped in silence, and dropping rather than
    // throwing is required. A throw out of a message handler is not catchable by
    // the widget that owns this channel — it surfaces as an unhandled error in
    // whatever task delivered the message — so a single malformed frame would
    // end the channel with nothing to catch and nothing to report. CHANNEL-015
    // has exactly one exception and this is not it.
    if (!KNOWN_KINDS.has(frame?.kind)) return;

    if (frame.kind === 'response') {
      // An id with no pending entry is a response to a call that already
      // settled — by deadline, by abort, or by an earlier duplicate — and there
      // is nothing left to do with it.
      pending.get(frame.id)?.(frame.response);
      return;
    }

    if (frame.kind === 'push') {
      // The `kind` stays here. What a widget receives is the payload, because
      // the framing is a reference-implementation detail (CHANNEL-019) and a
      // widget that read `kind` would be depending on it.
      pushHandler?.({ name: frame.name, value: frame.value });
    }

    // `call` and `cancel` travel the other way. Receiving one means the peer is
    // confused about which end it is; there is no useful response, so it joins
    // everything else that is dropped.
  });

  /**
   * Issue a request/response call.
   *
   * Resolves. Never rejects — a failure arrives as `{ok: false, code}` so that a
   * widget which forgot a `try`/`catch` cannot produce an unhandled rejection.
   *
   * @param {string} service
   * @param {unknown[]} args
   * @param {{signal?: AbortSignal, timeout?: number}} [options] `signal` is the
   *   caller's own cancellation; `timeout` overrides the channel's default for
   *   this call alone.
   * @returns {Promise<unknown>}
   */
  function request(service, args, { signal, timeout = timeoutMs } = {}) {
    return new Promise((settle) => {
      if (closed) {
        // Nothing is posted. A closed channel has no peer to answer, and a frame
        // written into a dead transport is at best ignored and at worst throws
        // from somewhere a caller cannot see.
        settle(transportFailure());
        return;
      }

      if (signal?.aborted) {
        // Read rather than waited for. `AbortSignal.any` is immediately aborted
        // when any input already is, which handles this case correctly — but an
        // `abort` listener added to an already-aborted signal never fires, so an
        // implementation that only listened would sit out the full deadline for a
        // call the caller had already given up on.
        //
        // No id is allocated and no frame is posted. A call cancelled before it
        // left has nothing on the wire to cancel, and posting a call followed
        // immediately by a cancel for it is two frames of pure noise.
        settle({ ok: false, code: 'aborted' });
        return;
      }

      const id = nextId++;

      // `AbortSignal.any` aborts on whichever input aborts first and adopts that
      // signal's reason. Baseline since March 2024, and it works in workers.
      //
      // The alternative is `Promise.race` plus a manual settled flag, and it is
      // worse in the way that matters here: the losing promise stays pending with
      // its listener attached, so the leak this composition avoids is exactly the
      // leak the hand-rolled version reintroduces.
      //
      // THE TIMEOUT SIGNAL IS BOUND TO A VARIABLE RATHER THAN INLINED INTO THE
      // `any` CALL, AND THAT BINDING IS A FIX RATHER THAN A STYLE PREFERENCE.
      // Please do not fold it back into the expression.
      //
      // A timeout signal is driven by a timer that refers to the signal WEAKLY.
      // It has to: a deadline that strongly pinned its own signal would keep an
      // engine's event loop alive for every call in flight. The consequence is
      // that a timeout signal nothing else refers to may be collected before it
      // expires, after which the timer wakes, finds nothing to abort, and the
      // deadline silently never arrives. Composition does not rescue it —
      // `AbortSignal.any` links its inputs through abort algorithms rather than
      // owning them, and an engine is free to hold the source signals weakly too.
      // Node 22.14.0 does exactly that; `AbortSignal.any([signal,
      // AbortSignal.timeout(15)])` there never aborts at all once a collection
      // lands inside the fifteen milliseconds. Measured, not reasoned: a live
      // composite was held while a `FinalizationRegistry` watched its source
      // timeout signal be collected out from under it.
      //
      // The failure that produces is the worst shape this file has: the promise
      // stays pending forever, the pending entry is never deleted, and the abort
      // listener is never removed. That is CHAN-04's leak reached THROUGH the
      // deadline that exists to prevent it, and reached only under memory
      // pressure — which is to say in a long-lived tab and never in a test that
      // runs alone. Node 24 retains sources strongly and hides it entirely. A
      // browser is under no obligation to, and this package ships to browsers.
      //
      // Only the composed branch was ever exposed. On the branch below it the
      // timeout signal IS `deadline`, which the closures hold strongly.
      /** @type {AbortSignal|null} */
      let expiry = AbortSignal.timeout(timeout);
      const deadline = signal ? AbortSignal.any([signal, expiry]) : expiry;

      // SETTLE EXACTLY ONCE, ALWAYS DELETE THE PENDING ENTRY, AND ALWAYS REMOVE
      // THE ABORT LISTENER. The three are one rule with one implementation: the
      // map membership check IS the settle-once guard, so a `finish` that resolved
      // without deleting would let the very next duplicate response through, and a
      // `finish` that deleted without the check would be a second resolve on an
      // already-settled promise. Both failures are silent.
      //
      // The listener removal is not housekeeping either. A caller that reuses one
      // long-lived `AbortSignal` across a session — the pattern CHANNEL-013
      // explicitly invites, because `disconnectedCallback` is the obvious place to
      // put the controller — accumulates one listener per call on it. After a few
      // hundred interactions a single `abort()` fires a few hundred handlers, and
      // every one of them has held its call's response payload alive in the
      // meantime. `{once: true}` below is belt and braces: the two mechanisms fail
      // in different ways, and this is the settlement route that `{once: true}`
      // does not cover, because a call answered by the host never fires `abort` at
      // all.
      function finish(response) {
        if (!pending.has(id)) return;
        pending.delete(id);
        deadline.removeEventListener('abort', onAbort);

        // Releases the timeout signal retained above, and this line carries the
        // other half of that fix. Writing to `expiry` from an inner function is
        // what forces the binding to be captured at all rather than treated as a
        // temporary of the expression it was extracted from — so the reference is
        // guaranteed, not merely likely. And bounding it here is what keeps the
        // retention per-call: `expiry` is reachable only through this closure,
        // this closure only through `pending` and the listener removed on the line
        // above, and both go at settlement. A module-level set of live timeout
        // signals would have fixed the hang by becoming exactly the leak that
        // `test/leaks.test.js` exists to catch.
        expiry = null;

        settle(response);
      }

      function onAbort() {
        if (!pending.has(id)) return;

        // Which of the two inputs fired is the whole of the distinction. A caller
        // signal that is aborted means the caller gave up; anything else means the
        // deadline elapsed.
        finish({ ok: false, code: signal?.aborted ? 'aborted' : 'timeout' });

        // An `AbortSignal` cannot cross the transport at all — it is neither
        // structured-cloneable nor transferable, and the platform issue asking for
        // it is still open — so a cancellation is a frame carrying the correlation
        // id and nothing else.
        //
        // BEST-EFFORT BY CONSTRUCTION. The call has ALREADY settled locally on the
        // line above, per CHANNEL-014's rule that the guarantee must not depend on
        // the peer. A host that ignores cancel frames entirely is conformant and
        // merely wasteful, and a host that answers one anyway changes nothing:
        // that response arrives for an id with no pending entry and is dropped.
        transport.postFrame({ kind: 'cancel', id });
      }

      pending.set(id, finish);
      deadline.addEventListener('abort', onAbort, { once: true });
      transport.postFrame({ kind: 'call', id, service, args });
    });
  }

  /**
   * Send a fire-and-forget call.
   *
   * RETURNS NOTHING, AND THAT IS THE CONTRACT RATHER THAN AN OMISSION.
   * LIFECYCLE-021/022 forbid a widget depending on whether or when one of these
   * is delivered. A resolved promise returned here for symmetry would be an
   * invitation to `await`, and a widget that awaits a fire-and-forget send hangs
   * forever against a host that never resolves — which is precisely the failure
   * those two requirements exist to make impossible. It has no correlation id
   * and allocates no pending entry, so the `request` path above is not reachable
   * from here even by mistake.
   *
   * @param {string} service
   * @param {unknown[]} args
   * @returns {void}
   */
  function notify(service, args) {
    if (!closed) transport.postFrame({ kind: 'call', service, args });
  }

  /**
   * Register the handler for host-initiated pushes. The last registration wins;
   * one channel serves one widget, and a widget with two opinions about a
   * preference change has a bug this API should not help it hide.
   *
   * @param {(payload: {name: string, value: unknown}) => void} handler
   * @returns {void}
   */
  function onPush(handler) {
    pushHandler = handler;
  }

  /**
   * Drain everything and close the transport.
   *
   * LIFECYCLE-014 requires releasing every timer, observer, and listener on
   * disconnection, and one pending channel call is all three at once: a deadline,
   * an entry in the map, and an abort listener on a signal the caller may keep
   * for the rest of the session. A `disconnectedCallback` that does not call this
   * leaks all three per call.
   *
   * Idempotent. A second call is a no-op rather than a second `transport.close()`,
   * because a real port does not enjoy being closed twice and a widget tearing
   * down along two paths at once is a normal thing rather than a bug.
   *
   * @returns {void}
   */
  function close() {
    if (closed) return;
    closed = true;

    // A copy, because `finish` deletes from the map it is being iterated out of.
    for (const finish of [...pending.values()]) finish(transportFailure());
    pending.clear();

    transport.close();
  }

  return { request, notify, onPush, close };
}
