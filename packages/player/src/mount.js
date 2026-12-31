// Every placement on a page, mounted independently. PURE: each browser module (the viewer, the
// adapter, the logger, the frame embedder) arrives as an argument, so a test passes fakes and the
// real boot.js passes the real ones.
//
// A placement is <div data-grout-placement> holding an inert JSON block ([data-grout-data]), a
// status line ([data-grout-status]) and the element the viewer mounts into ([data-grout-viewer]).
// One placement failing, whether its JSON, its data format, its viewer or its boot, is reported in
// its own status line and never stops the others.

/** The data contract version this player reads. */
export const DATA_FORMAT = 1;

/**
 * Read a placement's block. Never throws: a block that cannot be read is a refusal for that
 * placement only.
 *
 * @param {Element} placement
 * @returns {{ok: true, block: any} | {ok: false, error: Error}}
 */
export function readBlock(placement) {
  try {
    const element = placement.querySelector('[data-grout-data]');
    if (element === null) throw new Error('no data block');
    const block = JSON.parse(element.textContent);
    if (block === null || typeof block !== 'object') throw new Error('the data block is not an object');
    return { ok: true, block };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * An expired token is answered with this page's session: POST to the refresh URL, same-origin.
 * The refused token goes with it, because it is what proves the learner once the session has lapsed.
 *
 * @param {any} persistence
 * @param {string} contentInstanceId
 * @param {string} rejected
 * @returns {Promise<string>}
 */
async function refreshToken(persistence, contentInstanceId, rejected) {
  const response = await fetch(persistence.tokenRefreshUrl, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-CSRF-TOKEN': persistence.csrfToken,
    },
    body: JSON.stringify({ contentInstanceId, token: rejected }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()).token;
}

/**
 * @param {Element} placement
 * @param {string} text
 * @param {boolean} ok
 */
function report(placement, text, ok) {
  const status = placement.querySelector('[data-grout-status]');
  if (status === null) return;
  status.textContent = text;
  status.dataset.ok = String(ok);
  // Nothing to tell a learner once everything has mounted. The text stays for tests and support.
  status.hidden = ok;
}

/**
 * @param {Element} placement
 * @param {any} block
 * @param {object} deps
 */
async function mountInline(placement, block, { createViewer, createAdapter, createOperatorLogger, region }) {
  const root = placement.querySelector('[data-grout-viewer]');
  if (root === null) throw new Error('no viewer element');
  const { origins, manifest, tokens, content, persistence } = block;
  const adapter = createAdapter({
    ...persistence,
    contentInstanceId: content.contentInstanceId,
    onAuthExpired: (rejected) => refreshToken(persistence, content.contentInstanceId, rejected),
  });

  // The viewer's operator channel (STATE-018). Everything still reaches the console; a write the
  // viewer's allocator refused is also reported to this server, which never sees it otherwise.
  const logger = createOperatorLogger({ forward: console, reportRefusal: adapter.reportRefusal });

  // The adapter is the store; its attributeEvent is the viewer's sink, because the viewer hands
  // the widget context it derived (TELEMETRY-021) to the sink and never to adapter.recordEvent.
  const viewer = createViewer({
    origins, manifest, tokens, root, content, adapter, logger,
    sink: adapter.attributeEvent,
    liveRegion: region.forViewer(),
    // Each placed entry's result, a container's included, as the viewer computes it. Present
    // only when the server named a result endpoint.
    onResult: adapter.recordResult,
  });

  // A widget reports stored state it had to discard with a composed, bubbling
  // `webnubs-state-discarded` event (STATE-007). Listened for BEFORE boot, because a widget can
  // discard during its first read. The listener is on THIS placement's root, and the widget is
  // identified through THIS viewer's own context table, walking the event's composed path, and
  // never from anything in the event: a widget can dispatch any event with any detail, but it
  // cannot put itself in another widget's table entry.
  root.addEventListener('webnubs-state-discarded', (event) => {
    const context = event
      .composedPath()
      .map((node) => viewer.internals.contextTable.lookup(node))
      .find((found) => found !== undefined);
    if (context === undefined) {
      console.error(
        '[grout-host] webnubs-state-discarded came from something that is not a mounted widget; ' +
          'it has no scope to be filed under and was not reported.',
      );
      return;
    }
    adapter.reportDiscard(context.widgetId, typeof event.detail?.reason === 'string' ? event.detail.reason : 'unspecified');
  });

  const stats = await viewer.boot();
  report(placement, `mounted ${stats.mounted} of ${stats.widgets} widget(s)`, stats.mounted === stats.widgets);
  return stats;
}

/**
 * Frame mode: the content is in a sandboxed frame the embedder creates, so this page holds the
 * bearer token and the endpoints and nothing else of the content.
 *
 * @param {Element} placement
 * @param {any} block
 * @param {{mountFrame?: Function}} deps
 */
async function mountFramed(placement, block, { mountFrame }) {
  const container = placement.querySelector('[data-grout-viewer]');
  if (container === null) throw new Error('no viewer element');
  if (mountFrame === undefined) throw new Error('frame mode is not available on this page');
  const { persistence } = block;
  const mount = mountFrame({
    container,
    frameUrl: block.frameUrl,
    title: block.title,
    hostOrigin: block.hostOrigin,
    token: persistence.token,
    endpoints: {
      stateUrl: persistence.stateUrl,
      eventsUrl: persistence.eventsUrl,
      incidentsUrl: persistence.incidentsUrl,
      // The viewer's own record and each placement's result. The frame is told the host keeps a
      // record (frame.hostRecord), so the outer adapter has to be able to answer for it.
      hostRecordUrl: persistence.hostRecordUrl,
      resultUrl: persistence.resultUrl,
    },
    contentInstanceId: block.contentInstanceId,
    onAuthExpired: (rejected) => refreshToken(persistence, block.contentInstanceId, rejected),
  });
  await mount.ready;
  report(placement, 'framed', true);
  return undefined;
}

/**
 * @param {object} options
 * @param {Document} options.document
 * @param {Function} [options.createViewer] absent on a page that has only frame placements
 * @param {Function} [options.createAdapter]
 * @param {Function} [options.createOperatorLogger]
 * @param {Function} [options.mountFrame] `mountGroutFrame`, for frame placements
 * @param {{forViewer: () => {textContent: string}}} options.region
 * @returns {Promise<Array<{placement: Element, ok: boolean, stats?: any, error?: Error}>>}
 */
export function mountPlacements({ document, ...deps }) {
  // A placement the server refused carries `data-grout-refused` (or no data block at all): it
  // already says why in its status line, so the player leaves it alone and reports nothing.
  const placements = [...document.querySelectorAll('[data-grout-placement]')].filter(
    (placement) => !placement.hasAttribute('data-grout-refused') && placement.querySelector('[data-grout-data]') !== null,
  );
  return Promise.all(
    placements.map(async (placement) => {
      try {
        const read = readBlock(placement);
        if (!read.ok) throw read.error;
        const { block } = read;
        if (block.dataFormat !== DATA_FORMAT) throw new Error(`unsupported data format ${String(block.dataFormat)}`);
        if (block.mode === 'inline') return { placement, ok: true, stats: await mountInline(placement, block, deps) };
        if (block.mode === 'frame') {
          await mountFramed(placement, block, deps);
          return { placement, ok: true };
        }
        throw new Error(`unsupported mode ${String(block.mode)}`);
      } catch (error) {
        const failure = error instanceof Error ? error : new Error(String(error));
        report(placement, `boot failed: ${failure.message}`, false);
        return { placement, ok: false, error: failure };
      }
    }),
  );
}
