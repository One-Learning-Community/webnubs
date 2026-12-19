// The framed page's adapter: the same surface as createGroutHostAdapter, spoken over the one port
// grout-embed.js handed this frame. No imports, so node can import it and so the frame's import map
// needs one entry for it. The transport arrives constructed (createPortTransport from
// @webnubs/widget-base), which owns the port's queue and its pre-flight clone check.
//
// ONE PORT, ONE ORDER: calls, notifies and pushes ride the same port, because two ports are two
// task sources and a write followed by a read could then be answered out of order.
//
// Every call carries its own deadline and settles with what the fetch adapter settles with, so the
// viewer cannot tell which transport it is on. Attribution happens HERE, where the viewer's sink
// runs: an event object does not survive a structured clone with its identity, so the embedder is
// sent a finished envelope.

const TRANSPORT = Object.freeze({ ok: false, code: 'transport' });

/** A response the embedder may pass through; anything else is transport. */
function settled(response) {
  if (response === null || typeof response !== 'object') return TRANSPORT;
  if (response.ok === true) return response;
  if (response.ok === false && typeof response.code === 'string') return { ok: false, code: response.code };
  return TRANSPORT;
}

/**
 * The frame's deadline: longer than the embedder's (10 s, the fetch adapter's), so the embedder
 * always settles a call first and the frame never reports `transport` for a write that then lands.
 */
const FRAME_TIMEOUT_MS = 12000;

/**
 * A value as inline mode records it: through JSON, which drops functions and undefined members.
 * Without this, structured clone refuses a function the JSON path would quietly drop, and the two
 * modes would record different events. Undefined when JSON cannot hold it at all (a BigInt).
 */
function narrow(value) {
  try {
    const text = JSON.stringify(value);
    return text === undefined ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function createPortAdapter({ transport, contentInstanceId, capacityBytes, capacityProvenance, hostBookkeepingBytes, hostRecord = false, timeoutMs = FRAME_TIMEOUT_MS }) {
  /** @type {Map<number, (response: unknown) => void>} */
  const pending = new Map();
  const attributions = new WeakMap();
  let nextId = 1;
  let pushHandler = null;

  transport.setFrameHandler((frame) => {
    if (frame === null || typeof frame !== 'object') return;
    if (frame.kind === 'response') {
      // A pre-flight refusal from createPortTransport arrives with its fields at the top level.
      pending.get(frame.id)?.(Object.hasOwn(frame, 'response') ? frame.response : frame);
      return;
    }
    if (frame.kind === 'push' && typeof frame.name === 'string') {
      try {
        pushHandler?.(frame.name, frame.value);
      } catch {
        // A throw out of a message handler is catchable by nobody.
      }
    }
  });

  function call(service, args) {
    return new Promise((resolve) => {
      const id = nextId;
      nextId += 1;
      const timer = setTimeout(() => finish(TRANSPORT), timeoutMs);
      function finish(response) {
        if (!pending.has(id)) return;
        pending.delete(id);
        clearTimeout(timer);
        resolve(settled(response));
      }
      pending.set(id, finish);
      transport.postFrame({ kind: 'call', id, service, args });
    });
  }

  function notify(service, args) {
    transport.postFrame({ kind: 'call', service, args });
  }

  const adapter = {
    capacityBytes,
    capacityProvenance,
    hostBookkeepingBytes,
    readState: (scope) => call('readState', [scope]),
    writeState: (scope, value) => call('writeState', [scope, value]),
    // The viewer's own record crosses only when the embedder said its host keeps one: offered to
    // a host that does not, every change would end in a refused write.
    ...(hostRecord === true
      ? {
          readHostRecord: () => call('readHostRecord', []),
          writeHostRecord: (value) => call('writeHostRecord', [value]),
        }
      : {}),
    recordResult(result) {
      const narrowed = narrow(result);
      if (narrowed !== undefined) notify('recordResult', [narrowed]);
    },
    attributeEvent(event, context) {
      try {
        if (event === null || typeof event !== 'object' || context === null || typeof context !== 'object') return;
        attributions.set(event, { contentInstanceId: context.contentInstanceId, widgetId: context.widgetId });
      } catch {
        // A sink that throws would cost every widget its telemetry for this event.
      }
    },
    recordEvent(event) {
      let attributed;
      try {
        attributed = event !== null && typeof event === 'object' ? attributions.get(event) : undefined;
      } catch {
        attributed = undefined;
      }
      const envelope = narrow({ contentInstanceId: attributed?.contentInstanceId ?? contentInstanceId, widgetId: attributed?.widgetId ?? null, event });
      if (envelope === undefined) {
        let verb;
        try {
          verb = typeof event?.verb === 'string' ? event.verb : undefined;
        } catch {
          verb = undefined;
        }
        const named = verb === undefined ? 'a telemetry event' : `a telemetry event (verb ${JSON.stringify(verb)})`;
        console.warn(`[grout-host] ${named} could not be represented as JSON and was not sent.`);
        return;
      }
      notify('postEvent', [envelope]);
    },
    reportDiscard: (widgetId, reason) => notify('reportDiscard', [widgetId, reason]),
    reportRefusal: (widgetId, detail) => notify('reportRefusal', [widgetId, narrow(detail)]),
  };

  return {
    adapter,
    notify,
    timeoutMs,
    onPush(handler) {
      pushHandler = handler;
    },
    close() {
      for (const finish of [...pending.values()]) finish(TRANSPORT);
      transport.close();
    },
  };
}
