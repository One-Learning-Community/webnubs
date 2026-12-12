// The host page's boot. The server has already resolved origins, manifest and content
// (App\Grout\Viewer\ViewerConfiguration) and the persistence endpoints
// (App\Grout\State\AdapterConfiguration); this only hands them to the viewer.
//
// Everything arrives as inert JSON in a non-executable <script type="application/json">
// block, read with textContent — including the bearer token the adapter sends on every request,
// and the CSRF token this page spends only on refreshing it.
// Nothing here evals, and nothing constructs a module from page data.
//
// Both imports are BARE specifiers, resolved by the page's nonced import map. The map is the
// one place a URL is chosen, and it carries the runtime build's digest and adapter.js's
// `?v=`. A specifier resolved against this file's own URL would silently drop the version,
// and a browser could pair a new boot with a stale cached viewer or adapter.

// IMPORTED INSIDE THE TRY, NOT AT THE TOP. A static import that fails (a fetch error, or a byte
// that does not match the import map's integrity) fails the whole module before any of it runs,
// so nothing would ever report it and the page would sit at "booting…". A dynamic import of the
// same bare specifier is resolved through the same map, integrity included, and its failure lands
// in the catch below.

const { origins, manifest, tokens, content, persistence } = JSON.parse(
  document.getElementById('grout-data').textContent,
);
const root = document.getElementById('viewer');
const status = document.getElementById('status');

try {
  const { createViewer } = await import('@webnubs/viewer');
  const { createGroutHostAdapter, createOperatorLogger } = await import('grout-host/adapter');
  const adapter = createGroutHostAdapter({
    ...persistence,
    contentInstanceId: content.contentInstanceId,
    onAuthExpired: (rejected) => refreshToken(persistence, content.contentInstanceId, rejected),
  });

  // The viewer's operator channel (STATE-018). Everything still reaches the console; a write
  // the viewer's allocator refused is also reported to this server, which never sees it
  // otherwise, and shows on the operator page as client-reported.
  const logger = createOperatorLogger({ forward: console, reportRefusal: adapter.reportRefusal });

  // The adapter is the store; its attributeEvent is the viewer's sink, because the viewer
  // hands the widget context it derived (TELEMETRY-021) to the sink and never to
  // adapter.recordEvent.
  const viewer = createViewer({ origins, manifest, tokens, root, content, adapter, logger, sink: adapter.attributeEvent });

  // A widget reports stored state it had to discard with a composed, bubbling
  // `webnubs-state-discarded` event (STATE-007). Listening BEFORE boot, because a widget can
  // discard during its first read, which happens inside boot.
  //
  // The widget is identified through the viewer's own context table, walking the event's
  // composed path, and NEVER from anything in the event: a widget can dispatch any event
  // with any detail, but it cannot put itself in another widget's table entry.
  // `viewer.internals` is the only route the viewer offers a host for attributing a
  // DOM-level widget report — F-10's gap, seen from the host side.
  root.addEventListener('webnubs-state-discarded', (event) => {
    const context = event
      .composedPath()
      .map((node) => viewer.internals.contextTable.lookup(node))
      .find((found) => found !== undefined);

    if (context === undefined) {
      console.error(
        '[grout-host] webnubs-state-discarded came from something that is not a mounted ' +
          'widget; it has no scope to be filed under and was not reported.',
      );
      return;
    }

    adapter.reportDiscard(
      context.widgetId,
      typeof event.detail?.reason === 'string' ? event.detail.reason : 'unspecified',
    );
  });

  const stats = await viewer.boot();
  status.textContent = `mounted ${stats.mounted} of ${stats.widgets} widget(s)`;
  status.dataset.ok = String(stats.mounted === stats.widgets);
} catch (error) {
  status.textContent = `boot failed: ${error.message}`;
  status.dataset.ok = 'false';
  throw error;
}

/**
 * An expired token is answered with this page's session: POST /grout/tokens, same-origin. The
 * refused token goes with it, because it is what proves the learner once the session has lapsed.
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
