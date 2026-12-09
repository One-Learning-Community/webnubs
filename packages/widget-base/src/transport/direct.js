// The same-realm transport, deliberately narrowed until it matches a message port.
//
// This is one of the two implementations of the transport seam (CHANNEL-018). A
// transport is three methods — `postFrame`, `setFrameHandler`, `close` — and
// everything else about one is private to the file that implements it. The
// channel above holds one of these and cannot tell which it is holding, which is
// what makes D-06's claim ("the transport is a construction argument, not a
// branch in widget code") literally true rather than aspirational. A fourth
// method here would become a branch in the channel and would falsify it.
//
// What this file deliberately is not: a fast path. Both ends share a realm, no
// value here needs serialising, and it serialises every frame anyway. That line
// is not an oversight and it is not a leftover — read the SHOUTED comment in
// `narrowToTransport` before touching it.
//
// The concrete failure prevented (CHANNEL-020): a widget developed against a
// same-realm host passes a class instance, a callback, or a DOM node to
// `writeState`, works perfectly for months, and breaks the first time anyone
// runs it under isolation — which is by definition the deployment nobody is
// testing daily.
//
// This module imports `../codes.js` and nothing else.

import { FAILURE_CODES, FRAME_KINDS } from '../codes.js';

/**
 * The one failure code this file can produce, and the one frame kind it can
 * synthesise.
 *
 * They are written as literals and then checked against the closed sets rather
 * than indexed out of them, because an index that misses yields `undefined`
 * silently and a literal that has gone stale still reads correctly. The check
 * below throws at module load, which is both the earliest and the cheapest
 * moment for the mistake to surface — and the alternative is a frame carrying a
 * code no consumer branches on, arriving at a channel that has no case for it.
 */
const PAYLOAD = 'payload';
const RESPONSE = 'response';

if (!FAILURE_CODES.includes(PAYLOAD) || !FRAME_KINDS.includes(RESPONSE)) {
  throw new Error(
    'transport/direct.js speaks a vocabulary codes.js no longer has: expected ' +
      `'${PAYLOAD}' in FAILURE_CODES and '${RESPONSE}' in FRAME_KINDS.`,
  );
}

/** The name used in a failure detail when a frame carries no service name. */
const UNNAMED_SERVICE = 'a host service';

/**
 * The single sentence this package says about a value that cannot be
 * transferred. One string, one place, so both transports say it identically —
 * the parity test compares the details, not only the codes.
 *
 * @param {string} service the service the offending argument was passed to
 * @returns {{ok: false, code: string, detail: string}}
 */
function payloadFailure(service) {
  return {
    ok: false,
    code: PAYLOAD,
    detail:
      `the argument passed to ${service} cannot cross a host-services transport. ` +
      'Functions, DOM nodes, symbols, and proxies cannot be transferred, and class ' +
      'instances lose their prototype and their private fields. Pass plain JSON data.',
  };
}

/**
 * The delivery hop.
 *
 * It is deliberately a MACROTASK and not a microtask. A microtask hop still
 * settles before the frame the widget was rendered in has painted, so a widget
 * could observe a same-realm host resolving before first paint and could come to
 * depend on it — and that dependence is exactly what breaks against a real
 * transport.
 *
 * Say plainly what this is worth: the hop is cheap insurance, not the guarantee.
 * A widget determined to race it still can. What actually catches such a widget
 * is the double run against the uncooperative host, and this hop
 * exists so that the common accident is impossible rather than merely detected.
 *
 * @param {() => void} deliver
 */
function deliverLater(deliver) {
  setTimeout(deliver, 0);
}

/**
 * The pre-flight both transports run before a frame leaves.
 *
 * Reported as a value and never thrown. CHANNEL-015 has exactly one exception in
 * the whole service surface — the capability refusal, thrown in the widget's own
 * realm — and this is not it. A `DataCloneError` escaping `postFrame` would
 * unwind into whatever widget code happened to be on the stack and would take
 * the channel with it, silently.
 *
 * @param {unknown} value the frame, or the argument, being checked
 * @param {string} service the service name to blame in the detail
 * @returns {{ok: true, value: unknown} | {ok: false, code: string, detail: string}}
 */
export function narrowToTransport(value, service) {
  try {
    // THE LOAD-BEARING LINE, AND IT LOOKS LIKE WASTE.
    //
    // Structured clone is not a superset of JavaScript values. Functions and DOM
    // nodes throw. Symbols and proxies are unsupported. The prototype chain is
    // not walked, property descriptors and accessors are not preserved, and
    // class private fields are not duplicated — so a class instance arrives as a
    // plain object carrying its enumerable own data properties and none of its
    // methods.
    //
    // Without this line the same-realm path accepts every one of those by
    // reference, and a widget written against it works perfectly until the first
    // run under isolation. Cloning here makes both transports fail identically,
    // which is what CHAN-01 actually claims. Its cost is one clone per frame
    // over payloads the specification already caps — `spec/protocol/06-state.md`
    // publishes the budget in encoded bytes — so if the cost ever matters the
    // fix is to narrow that budget, never to remove this call.
    return { ok: true, value: structuredClone(value) };
  } catch {
    return payloadFailure(service);
  }
}

/**
 * A transport over a host living in the same realm.
 *
 * @param {{receive: (frame: object) => void, onFrame: (fn: (frame: object) => void) => void, detach: () => void}} host
 * @returns {{postFrame: (frame: object) => unknown, setFrameHandler: (fn: (frame: object) => void) => void, close: () => void}}
 */
export function createDirectTransport(host) {
  /** @type {((frame: object) => void) | null} */
  let handler = null;
  let subscribed = false;
  let closed = false;

  return {
    /**
     * One frame out.
     *
     * The pre-flight, not a bare clone: a non-transferable payload becomes a
     * `payload` failure carried back on the frame's own correlation id, so the
     * call above settles rather than hanging until its deadline.
     *
     * Returns the pre-flight result as a convenience for a caller that wants it
     * synchronously; the seam's contract is `void` and a channel that ignores it
     * still settles, because the failure is also delivered as a frame. Once
     * closed the transport is inert and returns `undefined` — dropping the frame
     * rather than throwing on later use, and leaving the draining of pending
     * calls to the channel that owns them.
     */
    postFrame(frame) {
      if (closed) return undefined;

      const narrowed = narrowToTransport(frame, frame?.service ?? UNNAMED_SERVICE);

      if (!narrowed.ok) {
        deliverLater(() => {
          if (handler) handler({ kind: RESPONSE, id: frame?.id, ...narrowed });
        });
        return narrowed;
      }

      deliverLater(() => host.receive(narrowed.value));
      return narrowed;
    },

    /**
     * One frame in.
     *
     * The subscription to the host is made once and the handler is swapped
     * behind it, so replacing the handler cannot leave two subscriptions
     * delivering the same frame twice.
     */
    setFrameHandler(fn) {
      handler = fn;
      if (subscribed) return;
      subscribed = true;

      host.onFrame((frame) => {
        if (!handler) return;

        let cloned;
        try {
          // Narrowness applies in both directions. A host that hands back a
          // value a port could not have carried is the same bug wearing the
          // other coat, and a widget that received it in one realm and not the
          // other would have no way to tell which behaviour was the contract.
          cloned = structuredClone(frame);
        } catch {
          handler({
            kind: RESPONSE,
            id: frame?.id,
            ...payloadFailure(frame?.service ?? UNNAMED_SERVICE),
          });
          return;
        }

        handler(cloned);
      });
    },

    /** Release the handler and detach from the host. */
    close() {
      closed = true;
      handler = null;
      host.detach();
    },
  };
}
