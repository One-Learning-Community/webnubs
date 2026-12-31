// The framed page's boot: boot.js's inline path with two substitutions. The adapter is the
// port adapter, and the viewer's live region is a stand-in whose writes cross to the outer page's
// one region. Nothing boots until the port arrives: a widget that ran discovery before its host
// existed would adopt the no-op host for good (CHANNEL-006).
// IMPORTED INSIDE THE TRY, NOT AT THE TOP. A static import that fails (a fetch error, or a byte
// that does not match the import map's integrity) fails the whole module before any of it runs,
// so nothing would ever report it and the page would sit at "booting…". A dynamic import of the
// same bare specifier is resolved through the same map, integrity included, and its failure lands
// in start()'s caller, which reports it in #status.

import { readFrameBlock, reportFrameFailure } from './frame-block.js';

const VERSION = 1;
const root = document.querySelector('[data-grout-viewer]');
const status = document.querySelector('[data-grout-status]');

const read = readFrameBlock(document);
if (!read.ok) {
  reportFrameFailure(status, read.error);
  throw read.error;
}
const { origins, manifest, tokens, content, frame } = read.block;
let started = false;

window.addEventListener('message', (event) => {
  if (started || event.source !== window.parent || event.origin !== frame.hostOrigin) return;
  const data = event.data;
  if (data === null || typeof data !== 'object' || data.kind !== 'grout:frame-port' || data.version !== VERSION) return;
  const port = event.ports[0];
  if (port === undefined) return;
  started = true;
  start(port).catch((error) => {
    reportFrameFailure(status, error);
  });
});

window.parent.postMessage({ kind: 'grout:frame-hello', version: VERSION }, frame.hostOrigin);

async function start(port) {
  const [{ createViewer }, { createPortTransport }, { createOperatorLogger, measureRecordFraming }, { createPortAdapter }] =
    await Promise.all([
      import('@webnubs/viewer'),
      import('@webnubs/widget-base'),
      import('@webnubs/player/adapter'),
      import('@webnubs/player/port-adapter'),
    ]);
  const link = createPortAdapter({
    transport: createPortTransport(port),
    contentInstanceId: content.contentInstanceId,
    capacityBytes: frame.capacityBytes,
    capacityProvenance: frame.capacityProvenance,
    hostBookkeepingBytes: (entries, options) => measureRecordFraming(entries.map((entry) => entry.widgetId), options),
    // The server says whether the embedding page keeps the viewer's record (frame.hostRecord).
    hostRecord: frame.hostRecord === true,
  });

  // The page's one live region is in the outer document. Every write crosses, the blank one too.
  let spoken = '';
  const liveRegion = {
    get textContent() {
      return spoken;
    },
    set textContent(text) {
      spoken = String(text);
      link.notify('announce', [spoken]);
    },
  };

  link.onPush((name, value) => {
    if (name !== 'focusEnter') return;
    // Start: the page's <main>, so reading begins at the content and Tab reaches its first control.
    // End: the end marker, so Shift+Tab reaches its last.
    if (value === 'end') document.getElementById('grout-end')?.focus();
    else document.querySelector('main')?.focus();
  });

  new ResizeObserver(() => {
    requestAnimationFrame(() => link.notify('height', [Math.ceil(document.documentElement.getBoundingClientRect().height)]));
  }).observe(document.documentElement);

  const logger = createOperatorLogger({ forward: console, reportRefusal: link.adapter.reportRefusal });
  const viewer = createViewer({ origins, manifest, tokens, root, content, adapter: link.adapter, logger, sink: link.adapter.attributeEvent, liveRegion, onResult: link.adapter.recordResult });

  // The same discard wiring boot.js has, over the port.
  root.addEventListener('webnubs-state-discarded', (event) => {
    const context = event.composedPath().map((node) => viewer.internals.contextTable.lookup(node)).find((found) => found !== undefined);
    if (context === undefined) {
      console.error('[grout-host] webnubs-state-discarded came from something that is not a mounted widget; it was not reported.');
      return;
    }
    link.adapter.reportDiscard(context.widgetId, typeof event.detail?.reason === 'string' ? event.detail.reason : 'unspecified');
  });

  const stats = await viewer.boot();
  status.textContent = `mounted ${stats.mounted} of ${stats.widgets} widget(s)`;
  const ok = stats.mounted === stats.widgets;
  status.dataset.ok = String(ok);
  status.hidden = ok;
}
