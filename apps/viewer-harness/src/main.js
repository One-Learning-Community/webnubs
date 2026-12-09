// The page: fetch the install record, build the three arguments, boot a viewer.
//
// EVERY INTERESTING DECISION IS IN `config.js` AND EVERY UNTESTABLE ONE IS HERE. What is
// left in this file is wiring a document — reading a control, replacing a viewer, writing a
// status line — and that is deliberate: `apps/studio-harness` splits the same way, so the
// half worth asserting can be asserted in the fast project against a returned object.
//
// ── THE ADAPTER IS CONSTRUCTED OVER AN INJECTED WINDOW CHAIN ──
//
// `createScorm12Adapter` walks from a starting window looking for a platform API. This page
// hands it a chain with no API in it, on purpose, so the harness runs on anybody's machine
// with no LMS anywhere. What that produces is the adapter's THIRD ABSENCE STATE — not an
// error and not a degraded mode, but an adapter that keeps learner state in memory for the
// session and reports `connected: false`. A person opening this page therefore watches the
// real adapter's real code path, including its own diagnostic about the absence.
//
// A HARNESS THAT WALKED THE REAL WINDOW CHAIN WOULD BE A DIFFERENT PAGE ON EVERY MACHINE.
// Opened inside a frame in a real LMS it would find that platform's API and start writing a
// learner's record — which is a demonstration page committing to somebody's transcript.

import { createViewer } from '@webnubs/viewer';
import { createScorm12Adapter } from '@webnubs/telemetry-scorm12';

import { buildViewerConfig, CONTENT_INSTANCE_ID, INSTALL_RECORD_PATH } from './config.js';

/**
 * A window chain with no platform in it.
 *
 * A PLAIN OBJECT RATHER THAN `window`, and the two differences are both the reason. It
 * terminates — `parent` is itself, so the walk stops — and it carries no `API`, so the
 * search fails the way it fails on a page nobody embedded. `findApi` reads exactly these
 * three members, so nothing else has to be modelled.
 */
const detachedWindowChain = (() => {
  /** @type {{parent: object, opener: null, API: undefined}} */
  const top = { parent: /** @type {any} */ (null), opener: null, API: undefined };
  top.parent = top;
  return top;
})();

/** The declared capacity a full platform store is simulated with, in encoded bytes. */
const CRAMPED_CAPACITY_BYTES = 48;

const root = /** @type {HTMLElement} */ (document.getElementById('viewer'));
const stateLine = /** @type {HTMLElement} */ (document.getElementById('harness-state'));
const originButton = /** @type {HTMLButtonElement} */ (document.getElementById('harness-origin'));
const budgetButton = /** @type {HTMLButtonElement} */ (document.getElementById('harness-budget'));

/** Which configured origin the content currently names. */
let origin = 'primary';

/** Whether the platform store is currently being simulated as full. */
let cramped = false;

/** The viewer on the page, or `null` before the first boot. */
let viewer = null;

/**
 * Tear down whatever is on the page and boot a fresh viewer against the current settings.
 *
 * REBUILT RATHER THAN RECONFIGURED, because there is nothing to reconfigure: `createViewer`
 * takes its origins table and its adapter once, at construction, and holds no setter for
 * either. That is the property the two controls on this page demonstrate — changing where
 * bytes come from, or what a platform will hold, is a different call with a different
 * object and not a flag inside a code path.
 *
 * @returns {Promise<void>}
 */
async function boot() {
  viewer?.destroy();
  root.replaceChildren();

  const installRecord = await (await fetch(new URL(INSTALL_RECORD_PATH, location.href))).json();
  const { origins, manifest, content } = buildViewerConfig({
    installRecord,
    href: location.href,
    origin,
  });

  const adapter = createScorm12Adapter({
    startWindow: detachedWindowChain,
    contentInstanceId: CONTENT_INSTANCE_ID,
    ...(cramped ? { suspendDataCapacityBytes: CRAMPED_CAPACITY_BYTES } : {}),
  });

  viewer = createViewer({ origins, manifest, adapter, root, content });
  const stats = await viewer.boot();

  originButton.textContent =
    origin === 'primary' ? 'Serve from the mirror instead' : 'Serve from the primary instead';
  budgetButton.textContent = cramped
    ? 'Restore the platform store’s capacity'
    : 'Simulate a full platform store';

  // The status line is the harness talking about itself, which is why it carries figures
  // the learner-facing surfaces are forbidden to: the over-budget banner inside the viewer
  // has no digits at all, by design, and this line is not that banner.
  stateLine.textContent =
    `origin: ${origin} · mounted: ${stats.mounted} of ${stats.widgets} · ` +
    `platform: ${adapter.connected ? 'connected' : 'absent, state kept in memory'} · ` +
    `declared capacity: ${adapter.capacityBytes} bytes (${adapter.capacityProvenance})`;
}

originButton.addEventListener('click', () => {
  origin = origin === 'primary' ? 'mirror' : 'primary';
  void boot();
});

budgetButton.addEventListener('click', () => {
  cramped = !cramped;
  void boot();
});

await boot();
