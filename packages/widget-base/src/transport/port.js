// The message-port transport, and the one place a port's lifecycle is owned.
//
// The second implementation of the transport seam (CHANNEL-018): the same three
// methods — `postFrame`, `setFrameHandler`, `close` — as `./direct.js`, so the
// channel above holds one of the two and cannot tell which. This file receives a
// port that someone else entangled and transferred; it never creates one.
//
// ONE CHANNEL, ONE PORT, ALWAYS. Each `MessagePort` has its own port message
// queue, and a port message queue is its own task source. Ordering within one
// task source is guaranteed by specification; ordering ACROSS task sources is
// explicitly not guaranteed, and that holds even for two ports owned by the same
// object. So a second port — for pushes, for telemetry, for "priority" — turns a
// `writeState` followed by a `readState` into a race that returns the stale
// value on one engine, under load, one run in forty, and reproduces for nobody.
// Calls, responses, cancels, and pushes all ride this one port, discriminated by
// a `kind` field (CHANNEL-019).
//
// That framing is a reference-implementation detail and CHANNEL-019 together
// with D-07 deliberately keep it out of the specification. Specifying it would
// make it a permanent public contract and would put the whole of it on the
// vanilla implementer this project exists to serve — who by construction speaks
// only the same-realm contract and never sees a frame at all.
//
// This module imports `../codes.js` and `./direct.js` and nothing else. In
// particular it does not clone: the platform applies structured clone on this
// path whether or not anyone asks, so a clone here would be the second one.

import { FAILURE_CODES, FRAME_KINDS } from '../codes.js';
import { narrowToTransport } from './direct.js';

/**
 * The one failure code this file can produce, and the one frame kind it can
 * synthesise — checked against the closed sets at module load for the same
 * reason `./direct.js` checks them, and stated there.
 */
const PAYLOAD = 'payload';
const RESPONSE = 'response';

if (!FAILURE_CODES.includes(PAYLOAD) || !FRAME_KINDS.includes(RESPONSE)) {
  throw new Error(
    'transport/port.js speaks a vocabulary codes.js no longer has: expected ' +
      `'${PAYLOAD}' in FAILURE_CODES and '${RESPONSE}' in FRAME_KINDS.`,
  );
}

/** The name used in a failure detail when a frame carries no service name. */
const UNNAMED_SERVICE = 'a host service';

/**
 * A transport over an already-entangled `MessagePort`.
 *
 * @param {MessagePort} port the port this channel owns for its whole life
 * @returns {{postFrame: (frame: object) => unknown, setFrameHandler: (fn: (frame: object) => void) => void, close: () => void}}
 */
export function createPortTransport(port) {
  /** @type {((frame: object) => void) | null} */
  let handler = null;
  let closed = false;

  return {
    /**
     * One frame out.
     *
     * No clone here — `postMessage` applies structured clone unavoidably, and a
     * clone of our own would only be a second one. What this does do is
     * pre-flight the frame with the *same* `narrowToTransport` the direct
     * transport uses, for two reasons. It turns a `DataCloneError` into a value
     * instead of an exception thrown out of `postMessage` and into whatever
     * widget code is on the stack; and because it is literally the same
     * function, the two transports produce the identical failure — the same
     * code and the same detail text — for the identical input. A second
     * cloneability check written here would disagree with that one on some edge,
     * and the disagreement would surface as a widget that passes the conformance
     * suite and fails in production.
     *
     * The pre-flight's clone is discarded and the original frame is posted; the
     * platform makes its own. Once closed the transport is inert and returns
     * `undefined`, dropping the frame rather than throwing on later use.
     */
    postFrame(frame) {
      if (closed) return undefined;

      const narrowed = narrowToTransport(frame, frame?.service ?? UNNAMED_SERVICE);

      if (!narrowed.ok) {
        // Delivered on a later task rather than synchronously, so a failing
        // pre-flight settles on the same schedule as a real response and a
        // widget cannot learn to tell the two apart by their timing.
        setTimeout(() => {
          if (handler) handler({ kind: RESPONSE, id: frame?.id, ...narrowed });
        }, 0);
        return narrowed;
      }

      port.postMessage(frame);
      return narrowed;
    },

    /**
     * One frame in — and the port's message queue enabled in the same breath.
     *
     * The handler is attached by ASSIGNING `onmessage`, not by registering an
     * event listener, and that choice is the mitigation rather than a stylistic
     * preference. A port's message queue starts disabled. Enabling it requires
     * an explicit `start()` whenever the handler is registered as an event
     * listener; it is implied only by assigning `onmessage`. A forgotten enable
     * does not error — it queues every message forever, so every call times out
     * and the channel reports a host that never answers. That is precisely the
     * never-resolving signature the uncooperative host of CHAN-04 exists to
     * test, so the double run would agree with itself and nothing anywhere
     * would look wrong.
     *
     * Assigning `onmessage` removes the possibility instead of documenting it.
     * If a later change ever genuinely needs the listener-registration form, the
     * `start()` call goes inside this same function, on the next line, so the
     * two cannot be separated by a refactor that only reads one of them.
     *
     * The listener-registration method is named nowhere in this file, and that
     * is on purpose rather than by accident of phrasing: its bare presence
     * anywhere under `src/transport/` is the warning sign, and the gate that
     * enforces this is a grep for the identifier across the directory. Writing
     * it even inside a comment would blind the gate to the real thing.
     */
    setFrameHandler(fn) {
      handler = fn;
      port.onmessage = (event) => {
        if (handler) handler(event.data);
      };
    },

    /** Close the port and clear the handler. */
    close() {
      closed = true;
      handler = null;
      port.onmessage = null;
      port.close();
    },
  };
}
