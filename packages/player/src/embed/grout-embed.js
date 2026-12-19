// grout-embed.js — host a grout-host content page in one sandboxed, opaque-origin iframe.
//
// What it does: creates the iframe (sandbox="allow-scripts" and nothing else), answers the frame's
// hello with ONE MessageChannel port, serves the frame's persistence through the fetch adapter with
// the page's bearer token, writes the frame's announcements into ONE live region per outer document
// (A11Y-004; plan §1.9: a live region inside an iframe is unreliable), sizes the iframe to the
// frame's content, and moves focus in on request.
//
// THE FRAME SPEAKS FIRST. A sandboxed frame's origin is opaque, so no targetOrigin can name it and
// the port goes out with '*' — to the exact window that said hello (event.source), checked against
// this iframe's contentWindow, and carrying nothing the frame is not meant to have: five calls for
// one learner and one content instance, which the server scopes on every request.
import { createPortTransport } from '@webnubs/widget-base';
import { createGroutHostAdapter } from '../adapter.js';
import { regionFor, writerFor } from '../live-region.js';
import { servePort } from './port-host.js';

export const FRAME_PROTOCOL_VERSION = 1;
const HELLO = 'grout:frame-hello';
const PORT = 'grout:frame-port';

/** A runaway resize loop (content sized in vh): stop following after this many changes a second. */
const MAX_HEIGHT_CHANGES_PER_SECOND = 20;

/** How long the height must be still before a stopped frame is followed again. */
const HEIGHT_QUIET_MS = 1000;

export function mountGroutFrame({
  container, frameUrl, title, hostOrigin, token, endpoints, contentInstanceId,
  onAuthExpired, liveRegion, minHeight = 150, logger = console,
}) {
  if (!(container instanceof Element)) throw new TypeError('mountGroutFrame needs a container element.');
  if (new URL(frameUrl).origin !== hostOrigin) {
    throw new TypeError(`mountGroutFrame: the frame URL ${frameUrl} is not on the host origin ${hostOrigin}.`);
  }
  // The bearer token goes wherever these point, so they must be on the host it was issued by.
  for (const name of ['stateUrl', 'eventsUrl', 'incidentsUrl', 'hostRecordUrl', 'resultUrl']) {
    // The record and result endpoints are optional; when given, they carry the token too.
    if ((name === 'hostRecordUrl' || name === 'resultUrl') && endpoints?.[name] === undefined) continue;
    let origin;
    try {
      origin = new URL(endpoints?.[name]).origin;
    } catch {
      origin = null;
    }
    if (origin !== hostOrigin) {
      throw new TypeError(`mountGroutFrame: endpoints.${name} (${String(endpoints?.[name])}) is not on the host origin ${hostOrigin}.`);
    }
  }

  const doc = container.ownerDocument;
  const view = doc.defaultView;
  const region = regionFor(doc, liveRegion);
  const adapter = createGroutHostAdapter({
    ...endpoints, token, onAuthExpired, contentInstanceId, capacityBytes: 0, capacityProvenance: '', logger,
  });

  const iframe = doc.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts');
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  iframe.title = title;
  iframe.style.cssText = `display:block;inline-size:100%;border:0;block-size:${minHeight}px`;

  let session = null;
  // Settles once: resolved by the first handshake, rejected by a version refusal or by destroy()
  // before any hello. Observed here too, so a page that never awaits it logs nothing extra.
  let settleReady;
  let refuseReady;
  let readySettled = false;
  const ready = new Promise((resolve, reject) => {
    settleReady = () => {
      readySettled = true;
      resolve();
    };
    refuseReady = (message) => {
      if (readySettled) return;
      readySettled = true;
      reject(new Error(`grout-embed: ${message}`));
    };
  });
  ready.catch(() => {});

  let lastHeight = null;
  let latestHeight = null;
  const changes = [];
  let runaway = false;
  let quietTimer = 0;

  function setHeight(height) {
    lastHeight = height;
    iframe.style.blockSize = `${Math.max(height, 1)}px`;
  }

  // A burst is not a loop. Widgets mounting one after another, or a transition, can change the
  // height twenty times in a second too, so a stopped frame is followed again once its height has
  // been still for a second, and lands on the latest height: nothing stays clipped. A true loop
  // (content sized in vh) is never still, so it stays stopped.
  function resumeWhenQuiet() {
    view.clearTimeout(quietTimer);
    quietTimer = view.setTimeout(() => {
      runaway = false;
      changes.length = 0;
      if (latestHeight !== null && latestHeight !== lastHeight) setHeight(latestHeight);
    }, HEIGHT_QUIET_MS);
  }

  function applyHeight(px) {
    const height = Math.ceil(px);
    latestHeight = height;
    if (runaway) {
      resumeWhenQuiet();
      return;
    }
    if (height === lastHeight) return;
    const now = view.performance.now();
    while (changes.length > 0 && now - changes[0] > 1000) changes.shift();
    if (changes.length >= MAX_HEIGHT_CHANGES_PER_SECOND) {
      runaway = true;
      logger.warn(`[grout-embed] the framed page's height changed ${MAX_HEIGHT_CHANGES_PER_SECOND} times in a second; ` +
        'following it stopped until it is still for a second. Content sized in vh inside a sized frame loops this way.');
      resumeWhenQuiet();
      return;
    }
    changes.push(now);
    setHeight(height);
  }

  function showError(message) {
    const p = doc.createElement('p');
    p.setAttribute('data-grout-embed-error', '');
    p.textContent = message;
    container.append(p);
    logger.error(`[grout-embed] ${message}`);
  }

  function onMessage(event) {
    if (event.source !== iframe.contentWindow) return;
    const data = event.data;
    if (data === null || typeof data !== 'object' || data.kind !== HELLO) return;
    if (data.version !== FRAME_PROTOCOL_VERSION) {
      // A refused hello ends any session the frame had: the document that spoke it is not one this
      // page serves, and the old port must not keep answering it.
      session?.close();
      session = null;
      const message = `This content speaks frame protocol version ${String(data.version)}; this page supports ${FRAME_PROTOCOL_VERSION}.`;
      showError(message);
      refuseReady(message);
      return;
    }
    // A hello while a session is open is the frame's document replacing itself (content may
    // reload its own frame). The window is the one this embedder created and the new document can
    // reach nothing the old one could not, so it gets a fresh port; the old one is closed.
    if (session !== null) session.close();
    const channel = new MessageChannel();
    session = servePort({
      transport: createPortTransport(channel.port1),
      adapter,
      onAnnounce: writerFor(region, view),
      onHeight: applyHeight,
      logger,
    });
    event.source.postMessage({ kind: PORT, version: FRAME_PROTOCOL_VERSION }, '*', [channel.port2]);
    if (!readySettled) settleReady();
  }

  view.addEventListener('message', onMessage);
  iframe.src = frameUrl;
  container.append(iframe);

  return {
    ready,
    focus(edge = 'start') {
      iframe.focus();
      session?.push('focusEnter', edge === 'end' ? 'end' : 'start');
    },
    destroy() {
      view.removeEventListener('message', onMessage);
      view.clearTimeout(quietTimer);
      refuseReady('the frame was destroyed before it said hello.');
      session?.close();
      session = null;
      iframe.remove();
    },
  };
}
