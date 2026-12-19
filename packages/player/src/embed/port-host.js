// The embedder's half of the port: answers a framed page's calls with a fetch adapter it holds,
// hands announcements and heights to the embedder, and pushes focus in. Nothing the frame sends is
// trusted to name anything the server has not scoped: the adapter's requests carry the embedder's
// bearer token, and the server refuses another learner's or another content's rows.

const TRANSPORT = Object.freeze({ ok: false, code: 'transport' });

export function servePort({ transport, adapter, onAnnounce, onHeight, logger = console }) {
  const calls = new Map([
    ['readState', (scope) => adapter.readState(scope)],
    ['writeState', (scope, value) => adapter.writeState(scope, value)],
    ['readHostRecord', () => adapter.readHostRecord()],
    ['writeHostRecord', (value) => adapter.writeHostRecord(value)],
  ]);
  const notifies = new Map([
    ['postEvent', (envelope) => adapter.postEvent(envelope)],
    ['reportDiscard', (widgetId, reason) => adapter.reportDiscard(widgetId, reason)],
    ['reportRefusal', (widgetId, detail) => adapter.reportRefusal(widgetId, detail)],
    ['recordResult', (result) => adapter.recordResult?.(result)],
    ['announce', (text) => typeof text === 'string' && onAnnounce(text)],
    ['height', (px) => typeof px === 'number' && Number.isFinite(px) && px >= 0 && onHeight(px)],
  ]);
  let closed = false;

  transport.setFrameHandler((frame) => {
    if (closed || frame === null || typeof frame !== 'object' || frame.kind !== 'call') return;
    if (typeof frame.service !== 'string' || !Array.isArray(frame.args)) return;

    if (frame.id !== undefined) {
      const route = calls.get(frame.service);
      const answer = (response) => {
        if (!closed) transport.postFrame({ kind: 'response', id: frame.id, response });
      };
      if (route === undefined) return answer(TRANSPORT);
      Promise.resolve()
        .then(() => route(...frame.args))
        .then(answer, () => answer(TRANSPORT));
      return;
    }

    const route = notifies.get(frame.service);
    if (route === undefined) return;
    try {
      route(...frame.args);
    } catch (error) {
      logger.warn(`[grout-embed] a framed page's ${frame.service} failed: ${error?.message ?? String(error)}`);
    }
  });

  return {
    push(name, value) {
      if (!closed) transport.postFrame({ kind: 'push', name, value });
    },
    close() {
      closed = true;
      transport.close();
    },
  };
}
