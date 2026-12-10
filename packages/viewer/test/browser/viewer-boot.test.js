// The boot sequence, in a real document, asserted as an ORDER rather than described.
//
// Every claim this file makes is a claim about WHEN something happened relative to
// something else, which is why none of them is checkable from the outside afterwards:
//
//   the marker      present before the first byte is requested. Read INSIDE the injected
//                   fetch, at the moment the request is issued, because "the attribute is
//                   on the page once boot finished" is satisfied by a plant that happened
//                   far too late.
//   the region      exactly one, and SILENT until boot completes (UI-SPEC M-4).
//   the probe       once, before any widget fetch, and on failure exactly one diagnostic
//                   and zero widget requests (D-14, INTEGRITY-011).
//   the mounts      each resolving independently, so one bad digest costs one mount point
//                   (UI-SPEC M-3).
//   the origins     a different table produces different URLs and nothing else differs,
//                   which is what makes the mirror path a configuration rather than a
//                   code path (D-12).
//
// ── HOW THE BYTES GET HERE ──
//
// The same shape `registration.test.js` established: an origin is a URL-to-bytes table
// behind an injected `fetch`, so the request count is OBSERVED rather than inferred, a
// digest mismatch is produced by SERVING different bytes rather than by weakening the
// comparison, and no origin literal is needed in viewer source. Everything downstream is
// real — `crypto.subtle` over the served bytes, a blob import of the same buffer, and the
// page's own custom element registry.
//
// ── THE SCHEDULER IS INJECTED AND IS ONE SCHEDULER ──
//
// The announcer and the focus queue share it, because A11Y-008 orders two operations
// against each other and two schedulers have no order to compare. Injecting it is what
// lets a case observe a turn boundary rather than sleep across one; no test in this file
// reads a clock.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createViewer } from '../../src/index.js';
import { HOST_EXPECTED_ATTRIBUTE } from '../../src/marker.js';

/**
 * The viewer's stack inside a root it was handed: the wrapper in its shadow root, where
 * every box, refusal, banner and widget lives. The live region stays in `root`.
 *
 * @param {Element} root
 * @returns {Element}
 */
function stackOf(root) {
  const wrapper = root.querySelector(':scope > [data-webnubs-viewer]')?.shadowRoot?.querySelector('.wn-stack');
  if (!wrapper) throw new Error('no viewer stack in this root');
  return wrapper;
}

/** `Element.prototype.shadowRoot`'s own getter. */
const shadowRootOf = /** @type {() => ShadowRoot | null} */ (
  Object.getOwnPropertyDescriptor(Element.prototype, 'shadowRoot')?.get
);

/**
 * Every element in a tree, through every open shadow root.
 *
 * @param {Document | ShadowRoot | Element} node
 * @returns {Element[]}
 */
function deepElements(node) {
  const out = [];
  for (const element of node.querySelectorAll('*')) {
    out.push(element);
    // Through the prototype's getter, so a test that records reads on an element's own
    // properties does not see this walk as one.
    const shadowRoot = shadowRootOf.call(element);
    if (shadowRoot) out.push(...deepElements(shadowRoot));
  }
  return out;
}

const encoder = new TextEncoder();

/** Distinct per fixture, so no case can register a tag name another case took. */
let fixtureCounter = 0;

/** Nodes this file put in the document, removed after each case. */
const mounted = [];

/** Viewers this file built, destroyed after each case. */
const built = [];

beforeEach(() => {
  // The marker is a page-level attribute and every case in this file shares one page, so
  // a case that did not clear it would be asserting about the case before it.
  document.documentElement.removeAttribute(HOST_EXPECTED_ATTRIBUTE);
});

afterEach(() => {
  while (built.length > 0) built.pop().destroy();
  while (mounted.length > 0) mounted.pop().remove();
});

/** A root node the viewer owns. */
function viewerRoot() {
  const root = document.createElement('div');
  document.body.append(root);
  mounted.push(root);
  return root;
}

/**
 * The viewer's own shadow root inside a root it was handed, or `null`.
 *
 * @param {Element} root
 * @returns {ShadowRoot | null}
 */
function stackRoot(root) {
  return root.querySelector(':scope > [data-webnubs-viewer]')?.shadowRoot ?? null;
}

/**
 * SHA-256 of a string, lowercase hex.
 *
 * Written out rather than imported from the module under test, on the reason
 * `registration.test.js` gives: the comparison runs both of its sides through that
 * module's encoder, so an encoder that dropped a leading zero would drop the same one on
 * both sides and every case here would pass while the viewer verified nothing.
 *
 * @param {string} text
 * @returns {Promise<string>}
 */
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * The source of a widget module that performs the discovery handshake by hand.
 *
 * BY HAND, AND NOT THROUGH `@webnubs/widget-base`. The viewer must answer a widget that
 * has never heard of this toolchain — that is the whole thesis — so a fixture that
 * imported the reference client would assert the viewer agrees with the reference client
 * rather than with the specification. Twelve lines is the size the specification says
 * this handshake is.
 *
 * @param {{tagName: string, marker: string, capabilities: string[]}} options
 * @returns {string}
 */
const widgetSource = ({ tagName, marker, capabilities }) => `
  export const suggestedTagName = ${JSON.stringify(tagName)};
  export class WidgetClass extends HTMLElement {
    static FIXTURE_MARKER = ${JSON.stringify(marker)};
    connectedCallback() {
      this.dataset.upgraded = ${JSON.stringify(marker)};
      const detail = { version: null, connect: null };
      this.dispatchEvent(
        new CustomEvent('webnubs:host', { detail, bubbles: true, composed: true }),
      );
      this.discovered = { version: detail.version, answered: typeof detail.connect === 'function' };
      if (typeof detail.connect === 'function') {
        this.services = detail.connect({
          capabilities: ${JSON.stringify(capabilities)},
          widgetName: ${JSON.stringify(marker)},
        });
      }
    }
  }
`;

/**
 * An origin: a URL-to-bytes table, a `fetch` that serves it, and a record of what it was
 * asked for and what the page looked like when it was asked.
 *
 * @param {{base: string}} options The base this origin serves from. Passed in rather than
 *   written here, so a case can stand up a second origin and compare.
 */
function createOrigin({ base }) {
  /** @type {Map<string, string>} */
  const bodies = new Map();
  /** @type {Array<{url: string, markerPresent: boolean}>} */
  const requested = [];

  return {
    base,

    /**
     * Put a widget module on this origin and return the pin an install record carries.
     *
     * `corrupt` serves DIFFERENT bytes from the ones that were hashed, which is what a
     * substituted module looks like from the viewer's side: the pin is honest and the
     * bytes are not. Nothing about the comparison is weakened to produce it.
     *
     * @param {{corrupt?: boolean, path?: string, capabilities?: string[]}} [options]
     */
    async publish({ corrupt = false, path, capabilities = ['recordEvent', 'writeState'] } = {}) {
      fixtureCounter += 1;
      const marker = `bootfixture-${fixtureCounter}`;
      const modulePath = path ?? `./widgets/${marker}/index.js`;
      const honest = widgetSource({ tagName: `vendor-${marker}`, marker, capabilities });
      const integrity = `sha256-${await sha256Hex(honest)}`;

      bodies.set(
        new URL(modulePath, base).href,
        corrupt ? `${honest}\nexport const T = 1;` : honest,
      );
      return { path: modulePath, integrity, marker, source: honest };
    },

    /**
     * Serve bytes another origin already published, at the same path.
     *
     * THE MIRROR'S CLAIM IS BYTE-IDENTICAL ARTIFACTS VERIFIED AGAINST THE SAME DIGEST, so
     * this copies the source rather than republishing. A second publication would produce
     * a second widget, and the case would then be comparing two modules that happen to
     * behave alike instead of one module reached from two places.
     *
     * @param {{path: string, source: string}} published
     */
    mirror(published) {
      bodies.set(new URL(published.path, base).href, published.source);
    },

    fetchImpl: async (url) => {
      requested.push({
        url: String(url),
        markerPresent: document.documentElement.hasAttribute(HOST_EXPECTED_ATTRIBUTE),
      });
      const body = bodies.get(String(url));
      if (body === undefined) return new Response('', { status: 404 });
      return new Response(body, { headers: { 'content-type': 'text/javascript' } });
    },

    requests: () => requested,
    urls: () => requested.map((request) => request.url),
  };
}

/**
 * A manual scheduler, plus a bounded drain.
 *
 * BOUNDED DELIBERATELY. The announcer hands a turn back without dequeuing anything while
 * it is gated, so an unbounded loop against a gate that never opens would hang rather
 * than fail — and a test that hangs teaches nobody which claim was wrong.
 */
function manualScheduler() {
  /** @type {Array<() => void>} */
  let queued = [];
  return {
    schedule: (run) => {
      queued.push(run);
    },
    flush(rounds = 30) {
      for (let round = 0; round < rounds && queued.length > 0; round += 1) {
        const turn = queued;
        queued = [];
        for (const run of turn) run();
      }
    },
    depth: () => queued.length,
  };
}

/** A logger that keeps what it was told rather than printing it. */
function recordingLogger() {
  /** @type {unknown[][]} */
  const errors = [];
  return { error: (...args) => errors.push(args), errors };
}

/** An adapter that declares a capacity and stores nothing anywhere real. */
function fakeAdapter({ capacityBytes = 1_000_000 } = {}) {
  /** @type {Map<string, unknown>} */
  const store = new Map();
  /** @type {object[]} */
  const events = [];
  const key = (scope) => `${scope.contentInstanceId}::${scope.widgetId}`;
  return {
    capacityBytes,
    capacityProvenance: 'test-declared',
    connected: true,
    events,
    store,
    async readState(scope) {
      return store.has(key(scope))
        ? { ok: true, found: true, value: store.get(key(scope)) }
        : { ok: true, found: false };
    },
    async writeState(scope, value) {
      store.set(key(scope), value);
      return { ok: true };
    },
    recordEvent(event) {
      events.push(event);
    },
  };
}

/**
 * A content envelope in its published shape, with the module reference in the
 * origin-key form the origins table resolves.
 *
 * @param {Array<{path: string, integrity: string}>} modules
 * @param {{origin?: string}} [options]
 */
const envelope = (modules, { origin = 'primary' } = {}) => ({
  schemaVersion: 1,
  contentInstanceId: `instance-${(fixtureCounter += 1)}`,
  widgets: modules.map((module, index) => ({
    widgetId: `w${index}`,
    module: { origin, path: module.path, integrity: module.integrity },
    config: { stem: 'anything' },
    configVersion: 1,
  })),
});

describe('viewer-boot', () => {
  describe('the marker', () => {
    it('is on the page before the first byte is requested', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const published = await origin.publish();

      const viewer = createViewer({
        origins: { primary: origin.base },
        root: viewerRoot(),
        content: envelope([published]),
        adapter: fakeAdapter(),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
      });
      built.push(viewer);

      await viewer.boot();

      // ── ANTI-VACUITY FIRST. A fetch that never happened satisfies every claim about
      // what was true when it did. ──
      const requests = origin.requests();
      expect(requests.length).toBeGreaterThan(0);

      // THE CLAIM. Read inside the fetch, at the moment the request went out — not read
      // afterwards, which a plant made at the very end of boot would also satisfy.
      expect(
        requests.every((request) => request.markerPresent),
        'a widget module was requested before the page marker was planted. D-15’s whole ' +
          'mechanism is that the marker survives a boot that failed, and a marker planted ' +
          'after the risky work is absent in precisely the case it was written for.',
      ).toBe(true);
    });

    it('is on the page even when the probe stops the boot before any fetch', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const published = await origin.publish();

      const viewer = createViewer({
        origins: { primary: origin.base },
        root: viewerRoot(),
        content: envelope([published]),
        adapter: fakeAdapter(),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
        probe: async () => false,
      });
      built.push(viewer);

      await viewer.boot();

      expect(document.documentElement.hasAttribute(HOST_EXPECTED_ATTRIBUTE)).toBe(true);
      expect(origin.urls()).toEqual([]);
    });

    it('is planted by construction, before boot is even called', () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });

      built.push(
        createViewer({
          origins: { primary: origin.base },
          root: viewerRoot(),
          content: envelope([]),
          adapter: fakeAdapter(),
          logger: recordingLogger(),
        }),
      );

      expect(document.documentElement.hasAttribute(HOST_EXPECTED_ATTRIBUTE)).toBe(true);
    });
  });

  describe('the live region', () => {
    it('exists exactly once in the viewer’s own tree after boot', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const published = await origin.publish();
      const root = viewerRoot();

      const viewer = createViewer({
        origins: { primary: origin.base },
        root,
        content: envelope([published]),
        adapter: fakeAdapter(),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
      });
      built.push(viewer);
      await viewer.boot();

      expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);
      expect(root.querySelectorAll('[data-wn-live-region]')).toHaveLength(1);
      expect(root.querySelector('[aria-live]').getAttribute('aria-live')).toBe('polite');
    });

    it('says nothing until boot completes, and then says it (M-4)', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const published = await origin.publish();
      const root = viewerRoot();
      const clock = manualScheduler();

      const viewer = createViewer({
        origins: { primary: origin.base },
        root,
        content: envelope([published]),
        adapter: fakeAdapter(),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
        schedule: clock.schedule,
      });
      built.push(viewer);

      const region = root.querySelector('[data-wn-live-region]');
      viewer.internals.announcer.announce(root, 'a widget spoke during construction');

      // Every turn the announcer could possibly take, taken — and it still wrote nothing,
      // because boot has not finished. Without the flush this case would pass against an
      // announcer that simply had not been given a turn yet.
      clock.flush();
      expect(
        region.textContent,
        'the viewer narrated its own construction. A page of six widgets each announcing ' +
          'as it mounts is the failure M-4 names',
      ).toBe('');

      await viewer.boot();
      clock.flush();

      // ANTI-VACUITY IN THE OTHER DIRECTION: the message was held, not dropped.
      expect(region.textContent).toBe('a widget spoke during construction');
    });
  });

  describe('the probe', () => {
    it('runs exactly once however many widgets are on the page', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const published = await Promise.all([origin.publish(), origin.publish(), origin.publish()]);
      let probes = 0;

      const viewer = createViewer({
        origins: { primary: origin.base },
        root: viewerRoot(),
        content: envelope(published),
        adapter: fakeAdapter(),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
        probe: async () => {
          probes += 1;
          return true;
        },
      });
      built.push(viewer);
      await viewer.boot();

      expect(probes).toBe(1);
      expect(viewer.stats().mounted).toBe(3);
    });

    it('reports a restricted policy once, and fetches nothing (INTEGRITY-011)', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const published = await Promise.all([origin.publish(), origin.publish()]);
      const logger = recordingLogger();

      const viewer = createViewer({
        origins: { primary: origin.base },
        root: viewerRoot(),
        content: envelope(published),
        adapter: fakeAdapter(),
        fetchImpl: origin.fetchImpl,
        logger,
        probe: async () => false,
      });
      built.push(viewer);
      await viewer.boot();

      // ONE DIAGNOSTIC, NOT N. Two widgets on this page; a viewer without the probe would
      // report one failure each and leave an operator to infer the cause from the
      // sameness of them.
      expect(logger.errors).toHaveLength(1);

      const [reported] = logger.errors[0];
      expect(reported).toContain('blob');
      expect(reported).toContain('script-src');
      expect(reported).toContain('INTEGRITY-011');

      // AND NOTHING WAS FETCHED. The probe's whole purpose is to stop before pulling
      // bytes it has already established it cannot verify.
      expect(origin.urls()).toEqual([]);
      expect(viewer.stats().mounted).toBe(0);
      expect(viewer.stats().blobImport).toBe(false);
    });
  });

  describe('the mount points', () => {
    it('resolve independently: one bad digest costs one widget (M-3)', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const good = await origin.publish();
      const bad = await origin.publish({ corrupt: true });
      const alsoGood = await origin.publish();
      const root = viewerRoot();

      const viewer = createViewer({
        origins: { primary: origin.base },
        root,
        content: envelope([good, bad, alsoGood]),
        adapter: fakeAdapter(),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
      });
      built.push(viewer);
      const stats = await viewer.boot();

      expect(stats.mounted).toBe(2);
      expect(stats.refused).toBe(1);
      expect(stats.state).toBe('partial');

      // The refusal renders where it happened, at the widget's own place in the flow.
      expect(stackOf(root).querySelectorAll('.wn-mount__notice')).toHaveLength(1);
      expect(stackOf(root).querySelectorAll('[data-upgraded]')).toHaveLength(2);
    });

    it('refuses a module the install record does not carry', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const known = await origin.publish();
      const stranger = await origin.publish();
      const root = viewerRoot();

      const viewer = createViewer({
        origins: { primary: origin.base },
        manifest: { [known.integrity]: { title: 'The installed one' } },
        root,
        content: envelope([known, stranger]),
        adapter: fakeAdapter(),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
      });
      built.push(viewer);
      const stats = await viewer.boot();

      expect(stats.mounted).toBe(1);
      expect(stats.refused).toBe(1);

      // Refused BEFORE the network. Installing is the deliberate administrative act that
      // grants a module the privilege of running, and content cannot perform it by
      // naming a digest.
      expect(origin.urls()).toHaveLength(1);
    });
  });

  describe('the origins table', () => {
    it('yields mirror URLs from an identical call, and nothing else differs', async () => {
      const primary = createOrigin({ base: 'https://cdn.example.test/' });
      const mirror = createOrigin({ base: 'https://mirror.example.test/' });

      // ONE PUBLICATION, SERVED BY BOTH. The mirror's whole claim is that it serves
      // byte-identical artifacts verified against the same digest, so publishing twice
      // would test two different widgets rather than one widget from two places.
      const published = await primary.publish();
      mirror.mirror(published);

      /** The identical call, twice, differing only in the object it is handed. */
      const bootAgainst = async (origin) => {
        const viewer = createViewer({
          origins: { primary: origin.base },
          root: viewerRoot(),
          content: envelope([published]),
          adapter: fakeAdapter(),
          fetchImpl: origin.fetchImpl,
          logger: recordingLogger(),
        });
        built.push(viewer);
        return { stats: await viewer.boot(), urls: origin.urls() };
      };

      const first = await bootAgainst(primary);
      const second = await bootAgainst(mirror);

      // The URLs differ, and they differ in exactly the base that was configured.
      expect(first.urls[0].startsWith(primary.base)).toBe(true);
      expect(second.urls[0].startsWith(mirror.base)).toBe(true);
      expect(first.urls[0]).not.toBe(second.urls[0]);

      // AND NOTHING ELSE DID. Compared as whole objects so a field that started
      // depending on the origin fails here by name rather than by a count.
      expect({ ...second.stats, pinnedUrls: undefined, records: undefined }).toEqual({
        ...first.stats,
        pinnedUrls: undefined,
        records: undefined,
      });
    });

    it('refuses a pinned URL naming an origin nobody configured (INTEGRITY-010)', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const published = await origin.publish();
      const content = envelope([published]);

      // The published envelope shape: an absolute pinned URL rather than an origin key.
      // Accepted when its origin is configured, refused when it is not — content chooses
      // WHICH configured origin and never WHAT origin.
      content.widgets[0].module = {
        url: new URL(published.path, 'https://elsewhere.example.test/').href,
        integrity: published.integrity,
      };

      const viewer = createViewer({
        origins: { primary: origin.base },
        root: viewerRoot(),
        content,
        adapter: fakeAdapter(),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
      });
      built.push(viewer);
      const stats = await viewer.boot();

      expect(stats.refused).toBe(1);
      expect(origin.urls()).toEqual([]);
    });

    it('accepts a pinned URL on an origin that IS configured (anti-vacuity)', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const published = await origin.publish();
      const content = envelope([published]);

      content.widgets[0].module = {
        url: new URL(published.path, origin.base).href,
        integrity: published.integrity,
      };

      const viewer = createViewer({
        origins: { primary: origin.base },
        root: viewerRoot(),
        content,
        adapter: fakeAdapter(),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
      });
      built.push(viewer);

      expect((await viewer.boot()).mounted).toBe(1);
    });
  });

  describe('the host attachment', () => {
    it('answers discovery and grants only what the widget declared (CHANNEL-010)', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const published = await origin.publish({ capabilities: ['recordEvent'] });
      const root = viewerRoot();
      const adapter = fakeAdapter();

      const viewer = createViewer({
        origins: { primary: origin.base },
        root,
        content: envelope([published]),
        adapter,
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
      });
      built.push(viewer);
      await viewer.boot();

      const element = stackOf(root).querySelector('[data-upgraded]');
      expect(element.discovered.answered).toBe(true);

      // The grant's own keys are the closed four, in that order, whatever was declared.
      expect(Object.keys(element.services)).toEqual([
        'readState',
        'writeState',
        'recordEvent',
        'announce',
      ]);

      // The declared one works …
      element.services.recordEvent({ kind: 'attempt-started' });
      expect(adapter.events).toEqual([{ kind: 'attempt-started' }]);

      // … and every undeclared one refuses by name rather than resolving to nothing.
      expect(() => element.services.announce('hello')).toThrow(/announce/);
      expect(() => element.services.readState()).toThrow(/readState/);
    });

    it('attributes two widgets’ identical events to two different instances', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const first = await origin.publish({ capabilities: ['recordEvent'] });
      const second = await origin.publish({ capabilities: ['recordEvent'] });
      const root = viewerRoot();

      const viewer = createViewer({
        origins: { primary: origin.base },
        root,
        content: envelope([first, second]),
        adapter: fakeAdapter(),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
      });
      built.push(viewer);
      await viewer.boot();

      const elements = [...stackOf(root).querySelectorAll('[data-upgraded]')];
      expect(elements).toHaveLength(2);

      const event = { kind: 'attempt-started' };
      for (const element of elements) element.services.recordEvent(event);

      const { records } = viewer.stats();
      expect(records.map((record) => record.context.widgetId)).toEqual(['w0', 'w1']);
      expect(records.map((record) => record.context.position)).toEqual([0, 1]);

      // The two events are the same object, so nothing in either could have said which.
      expect(records[0].event).toBe(records[1].event);
    });

    it('does not answer a discovery event from something it did not mount', () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const root = viewerRoot();
      built.push(
        createViewer({
          origins: { primary: origin.base },
          root,
          content: envelope([]),
          adapter: fakeAdapter(),
          logger: recordingLogger(),
        }),
      );

      // A stranger inside the viewer's root — not a mount point, so not this viewer's
      // widget. Answering it would attach services with no context behind them; halting
      // it would stop a host further out from answering a widget that is genuinely
      // that host's.
      const stranger = document.createElement('div');
      root.append(stranger);

      const detail = { version: null, connect: null };
      stranger.dispatchEvent(
        new CustomEvent('webnubs:host', { detail, bubbles: true, composed: true }),
      );

      expect(detail.connect).toBeNull();
      expect(detail.version).toBeNull();
    });
  });

  describe('the over-budget wiring', () => {
    it('raises the banner on a refused write and withdraws it on a write that fits', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const published = await origin.publish({ capabilities: ['writeState'] });
      const root = viewerRoot();

      const viewer = createViewer({
        origins: { primary: origin.base },
        // A capacity small enough that one ordinary answer does not fit, declared by the
        // adapter — the viewer holds no budget of its own and this is where the number
        // it uses comes from.
        adapter: fakeAdapter({ capacityBytes: 40 }),
        manifest: { [published.integrity]: { title: 'Photosynthesis, revised' } },
        root,
        content: envelope([published]),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
      });
      built.push(viewer);
      await viewer.boot();

      const element = stackOf(root).querySelector('[data-upgraded]');
      expect(viewer.stats().noticeShown).toBe(false);

      const refused = await element.services.writeState(undefined, {
        chosen: ['a', 'b', 'c', 'd'],
        note: 'far more than forty encoded bytes of learner state',
      });

      expect(refused).toEqual({ ok: false, code: 'budget' });

      // THE BANNER NAMES THE WIDGET BY ITS INSTALLED TITLE, not by the resolved tag name.
      const banner = stackOf(root).querySelector('[data-wn-over-budget]');
      expect(banner).not.toBeNull();
      expect(banner.textContent).toContain('Photosynthesis, revised');
      expect(banner.textContent).not.toContain(element.localName);

      // AND IT IS WITHDRAWN WHEN THE WIDGET IS STORING AGAIN. `host.js` removes the
      // widget from its set on a write the store accepted and tells nobody; without the
      // viewer re-reading that set, a learner would keep reading a warning about work
      // that has since been saved.
      const accepted = await element.services.writeState(undefined, { c: 1 });

      expect(accepted).toEqual({ ok: true });
      expect(stackOf(root).querySelector('[data-wn-over-budget]')).toBeNull();
      expect(viewer.stats().noticeShown).toBe(false);
    });
  });

  describe('the container fence', () => {
    it('renders zero widgets as an empty viewer holding only the live region', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const root = viewerRoot();

      const viewer = createViewer({
        origins: { primary: origin.base },
        root,
        content: envelope([]),
        adapter: fakeAdapter(),
        logger: recordingLogger(),
      });
      built.push(viewer);
      const stats = await viewer.boot();

      expect(stats.state).toBe('empty');
      // The live region, and the viewer's own element holding nothing and taking no space
      // (E9: no placeholder chrome, no reserved space).
      expect(stackOf(root).children).toHaveLength(0);
      expect([...root.children].map((child) => child.getAttributeNames().join())).toEqual([
        expect.stringContaining('data-wn-live-region'),
        'data-webnubs-viewer',
      ]);
      const stackHostElement = /** @type {HTMLElement} */ (root.children[1]);
      expect(stackHostElement.getBoundingClientRect().height).toBe(0);
    });
  });

  describe('the stack host', () => {
    /** Boot one viewer on `root` with one good module and return it. */
    async function bootOne(root, options = {}) {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const published = await origin.publish();
      const viewer = createViewer({
        origins: { primary: origin.base },
        root,
        content: envelope([published]),
        adapter: fakeAdapter(),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
        ...options,
      });
      built.push(viewer);
      await viewer.boot();
      return viewer;
    }

    it('adds one child to the root beside the live region, and nothing to the root itself', async () => {
      const root = viewerRoot();
      root.className = 'host-own';
      const attributesBefore = root.getAttributeNames();

      await bootOne(root);

      expect(root.getAttributeNames()).toEqual(attributesBefore);
      expect(root.className).toBe('host-own');
      const children = [...root.children];
      expect(children).toHaveLength(2);
      expect(children[0].hasAttribute('data-wn-live-region')).toBe(true);
      expect(children[1].hasAttribute('data-webnubs-viewer')).toBe(true);
      expect(children[1].localName).toBe('div');
      expect(children[1].shadowRoot?.mode).toBe('open');
    });

    it('adds only the stack host when the host passes its own live region', async () => {
      const root = viewerRoot();
      const liveRegion = document.createElement('div');
      mounted.push(liveRegion);
      document.body.append(liveRegion);

      await bootOne(root, { liveRegion });

      expect([...root.children].map((child) => child.hasAttribute('data-webnubs-viewer'))).toEqual([true]);
    });

    it('keeps every widget element out of reach of the document', async () => {
      const root = viewerRoot();
      await bootOne(root);

      expect(document.querySelectorAll('[data-upgraded]')).toHaveLength(0);
      expect(stackRoot(root)?.querySelectorAll('[data-upgraded]')).toHaveLength(1);
      expect(stackRoot(root)?.querySelector('[data-upgraded]')?.discovered?.answered).toBe(true);
    });

    it('leaves the root as it was given on destroy, and a second viewer boots on it', async () => {
      const root = viewerRoot();
      const viewer = await bootOne(root);
      built.splice(built.indexOf(viewer), 1);
      viewer.destroy();

      expect(root.children).toHaveLength(0);
      expect(root.getAttributeNames()).toEqual([]);

      await bootOne(root);
      expect(stackRoot(root)?.querySelectorAll('[data-upgraded]')).toHaveLength(1);
    });

    it('gives two viewers on one page a stack each, sharing one sheet', async () => {
      const first = viewerRoot();
      const second = viewerRoot();
      await bootOne(first);
      await bootOne(second);

      const a = stackRoot(first);
      const b = stackRoot(second);
      expect(a).not.toBeNull();
      expect(b).not.toBeNull();
      expect(a).not.toBe(b);
      expect(a?.adoptedStyleSheets).toHaveLength(1);
      expect(a?.adoptedStyleSheets[0]).toBe(b?.adoptedStyleSheets[0]);
    });
  });

  describe('teardown', () => {
    it('releases the context, the ledger and the region together', async () => {
      const origin = createOrigin({ base: 'https://cdn.example.test/' });
      const published = await origin.publish();
      const root = viewerRoot();

      const viewer = createViewer({
        origins: { primary: origin.base },
        root,
        content: envelope([published]),
        adapter: fakeAdapter(),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
      });
      await viewer.boot();

      expect(viewer.internals.contextTable.size()).toBe(1);

      viewer.destroy();

      expect(viewer.internals.contextTable.size()).toBe(0);
      expect(root.querySelectorAll('[data-wn-live-region]')).toHaveLength(0);

      // AND THE MARKER STAYS. A page whose viewer has been destroyed is a page that
      // expected a host and no longer has one, which is exactly what the marker says.
      expect(document.documentElement.hasAttribute(HOST_EXPECTED_ATTRIBUTE)).toBe(true);
    });
  });
});
