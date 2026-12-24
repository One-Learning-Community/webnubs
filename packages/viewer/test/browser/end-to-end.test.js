// The phase's five success criteria, asserted against the assembled system rather than
// against the sum of its parts.
//
// Every other file in this tier asserts one package's behaviour. This one asserts the
// sentences the roadmap wrote down before any of them existed, and each `describe` names
// the criterion it discharges so that a reader can check the claim against the source of
// the claim. Where a criterion is only PARTLY discharged here, the gap is stated in the
// block rather than left for somebody to infer from what is missing.
//
// ── WHAT IS REAL HERE, AND THE ONE THING THAT IS NOT ──
//
// Real: the viewer, its origin resolution, its integrity verification, its registration
// cache, its discovery answer, its attenuated grant, its context table, its allocator, its
// live region and focus queue, the SCORM 1.2 adapter, and the MCQ element. Bytes are served
// from a URL-to-bytes table behind an injected `fetch`, so a request count is OBSERVED and a
// digest mismatch is produced by SERVING different bytes rather than by weakening a
// comparison. `crypto.subtle`, the blob import and the page's own registry are the
// platform's.
//
// NOT REAL, IN EXACTLY ONE PLACE: criteria 2 and 3 mount the MCQ through the
// `resolveModule` seam rather than through a verified blob import, and the seam registers a
// class this file imported. The reason is mechanical rather than a matter of taste — the
// MCQ module EXTERNALISES `lit` and `@webnubs/widget-base`, a blob-imported module resolves
// a bare specifier only through a TOP-LEVEL import map entry (established by a spike), and this
// test page has no import map. `apps/viewer-harness` is where that path runs with the real
// artifact, because a page can declare a map and a test runner's page cannot.
//
// So criterion 1 below is the one that establishes the resolution path, and it does it
// against a vanilla widget that imports nothing. Criteria 2 and 3 establish what the widget
// and the adapter do once mounted. Neither claim is stronger than its own evidence and
// neither is stated as though it were.
//
// ── NO CASE HERE READS A CLOCK ──
//
// Where ordering is the claim, the scheduler is injected and the case observes a turn
// boundary. Where settling is merely necessary, `settle` takes a fixed number of turns —
// three asynchronous steps have to complete in order (the connect, the state read, and the
// render each schedules) and a test awaiting only the last one it knows about is a test that
// passes for a while.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createViewer } from '../../src/index.js';
import { HOST_EXPECTED_ATTRIBUTE } from '../../src/marker.js';
// Reached by relative path rather than by package specifier, on the precedent
// `apps/studio-harness/test/open-and-publish.test.js` set for a cross-package fixture: a
// declared dependency from the viewer onto an adapter or onto a widget would be a real edge
// in the shipped graph, and the whole design is that the viewer knows neither. A test file
// reading a sibling package's source creates no such edge.
import { createScorm12Adapter } from '../../../telemetry-scorm12/src/index.js';
import { createFakeScorm12Api } from '../../../telemetry-scorm12/test/fake-api.js';
import { WidgetClass as McqWidgetClass } from '../../../../widgets/mcq/src/index.js';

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
 * SHA-256 of a string, lowercase hex.
 *
 * Written out rather than imported from the module under test: the comparison runs both of
 * its sides through that module's encoder, so an encoder that dropped a leading zero would
 * drop the same one on both sides and every case here would pass against a viewer that
 * verified nothing.
 *
 * @param {string} text
 * @returns {Promise<string>}
 */
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * A widget module written the way a third party would write one: by hand, importing
 * nothing, against the specification rather than against this repository.
 *
 * THAT IS THE THESIS STATED AS A FIXTURE. A fixture built on `@webnubs/widget-base` would
 * assert that the viewer agrees with the reference client; this asserts that it agrees with
 * the handshake a stranger can implement from the published contract.
 *
 * IT CARRIES NO REFERENCE TO ITS PARENT OR ITS POSITION, and criterion 5 scans this source
 * to prove the absence rather than trusting the paragraph.
 *
 * @param {{tagName: string, marker: string, capabilities: string[]}} options
 * @returns {string}
 */
const vanillaWidgetSource = ({ tagName, marker, capabilities }) => `
  export const suggestedTagName = ${JSON.stringify(tagName)};
  export class WidgetClass extends HTMLElement {
    connectedCallback() {
      this.dataset.upgraded = ${JSON.stringify(marker)};
      const detail = { version: null, connect: null };
      this.dispatchEvent(
        new CustomEvent('webnubs:host', { detail, bubbles: true, composed: true }),
      );
      this.discovered = { version: detail.version, answered: typeof detail.connect === 'function' };
      this.written = [];
      if (typeof detail.connect === 'function') {
        this.services = detail.connect({
          capabilities: ${JSON.stringify(capabilities)},
          widgetName: ${JSON.stringify(marker)},
        });
      }
    }
    async save(value) {
      const answer = await this.services.writeState(undefined, value);
      this.written.push(answer);
      return answer;
    }
  }
`;

/**
 * An origin: a URL-to-bytes table, a `fetch` that serves it, and a record of what it was
 * asked for and what the page looked like when it was asked.
 *
 * @param {{base: string}} options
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
     * substituted module looks like from the viewer's side: the pin is honest and the bytes
     * are not. Nothing about the comparison is weakened to produce it.
     *
     * @param {{corrupt?: boolean, path?: string, capabilities?: string[]}} [options]
     */
    async publish({ corrupt = false, path, capabilities = ['recordEvent', 'writeState'] } = {}) {
      fixtureCounter += 1;
      const marker = `e2e-${fixtureCounter}`;
      const modulePath = path ?? `./widgets/${marker}/index.js`;
      const honest = vanillaWidgetSource({ tagName: `vendor-${marker}`, marker, capabilities });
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
     * this copies rather than republishes. A second publication would produce a second
     * module and the case would compare two widgets that behave alike instead of one widget
     * reached from two places.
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

/** A manual scheduler, plus a bounded drain. Bounded, because a gated queue never empties. */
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
  };
}

/** A logger that keeps what it was told rather than printing it. */
function recordingLogger() {
  /** @type {unknown[][]} */
  const errors = [];
  return { error: (...args) => errors.push(args), errors, warn: () => {}, info: () => {} };
}

/**
 * The MCQ, registered from this file's own import, behind the viewer's module seam.
 *
 * SEE THIS FILE'S HEADER FOR WHY. The URL is still the cache key, so two mount points
 * naming one module produce ONE registration and two instances of it — which is the
 * property criterion 5 depends on and which a resolver that defined per mount point would
 * silently destroy.
 *
 * @returns {(url: string) => Promise<string>}
 */
function mcqModuleSeam() {
  /** @type {Map<string, string>} */
  const registered = new Map();
  return async (url) => {
    const known = registered.get(url);
    if (known !== undefined) return known;
    fixtureCounter += 1;
    const tagName = `webnubs-mcq-e2e-${fixtureCounter}`;
    customElements.define(tagName, class extends McqWidgetClass {});
    registered.set(url, tagName);
    return tagName;
  };
}

/** A single-answer question: four options, one key, a threshold, and two bands. */
const singleAnswerConfig = () => ({
  stem: 'Which one is **true**?',
  multipleAnswer: false,
  options: [
    { id: 'a', label: 'Alpha', correct: true },
    { id: 'b', label: 'Beta', correct: false },
    { id: 'c', label: 'Gamma', correct: false },
    { id: 'd', label: 'Delta', correct: false },
  ],
  passThreshold: 1,
  scorePolicy: 'highest',
  maxAttempts: 3,
  feedbackBands: [
    { from: 0, feedback: 'Not yet.' },
    { from: 0.5, feedback: 'That is the one.' },
  ],
});

/** A multiple-answer question: four options, two keys — the fewest D-11 permits. */
const multipleAnswerConfig = () => ({
  stem: 'Which of these are **true**?',
  multipleAnswer: true,
  options: [
    { id: 'a', label: 'Alpha', correct: true },
    { id: 'b', label: 'Beta', correct: true },
    { id: 'c', label: 'Gamma', correct: false },
    { id: 'd', label: 'Delta', correct: false },
  ],
  passThreshold: 0.75,
  scorePolicy: 'highest',
  maxAttempts: 3,
  feedbackBands: [
    { from: 0, feedback: 'Neither product found.' },
    { from: 0.4, feedback: 'Part way there.' },
    { from: 0.9, feedback: 'Both found.' },
  ],
});

/**
 * A content envelope carrying one module and as many widget entries as there are configs.
 *
 * @param {{path: string, integrity: string}} module
 * @param {object[]} configs
 * @param {{origin?: string, contentInstanceId?: string}} [options]
 */
const envelope = (module, configs, { origin = 'primary', contentInstanceId } = {}) => ({
  schemaVersion: 1,
  contentInstanceId: contentInstanceId ?? `instance-${(fixtureCounter += 1)}`,
  widgets: configs.map((config, index) => ({
    widgetId: `w${index}`,
    module: { origin, path: module.path, integrity: module.integrity },
    config,
    configVersion: 1,
  })),
});

/**
 * Let every connect, every state read, and every render they schedule land.
 *
 * @param {number} [turns]
 * @returns {Promise<void>}
 */
async function settle(turns = 10) {
  for (let turn = 0; turn < turns; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const element of deepElements(document)) {
      const pending = /** @type {any} */ (element).updateComplete;
      if (pending !== undefined) await pending;
    }
  }
}

/** Every MCQ element the viewer mounted inside a root, in mount order. */
const mcqElements = (root) =>
  [...stackOf(root).querySelectorAll('.wn-mount > *')].filter(
    (element) => /** @type {any} */ (element).renderRoot !== undefined,
  );

/** @param {Element} element @param {string} selector */
const inside = (element, selector) =>
  /** @type {any} */ (element).renderRoot.querySelector(selector);

/** @param {Element} element @param {string} selector */
const allInside = (element, selector) => [
  .../** @type {any} */ (element).renderRoot.querySelectorAll(selector),
];

describe('criterion 1 — a learner opens content and the module is resolved, verified and attached', () => {
  it('resolves through the configured origin, verifies the pin, registers, and attaches', async () => {
    const origin = createOrigin({ base: 'https://cdn.example.test/' });
    const published = await origin.publish();
    const root = viewerRoot();

    const viewer = createViewer({
      origins: { primary: origin.base },
      manifest: { [published.integrity]: { title: 'The installed one' } },
      root,
      content: envelope(published, [{}]),
      fetchImpl: origin.fetchImpl,
      logger: recordingLogger(),
    });
    built.push(viewer);
    const stats = await viewer.boot();

    // ── THE MARKER WAS ON THE PAGE BEFORE THE FIRST BYTE WAS ASKED FOR. Read inside the
    // fetch, at the moment the request went out. ──
    const requests = origin.requests();
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every((request) => request.markerPresent)).toBe(true);

    // ── IT WENT TO THE CONFIGURED BASE, AND CONTENT NEVER NAMED ONE. ──
    expect(stats.pinnedUrls[0].startsWith(origin.base)).toBe(true);

    // ── LAZILY: exactly one fetch, and nothing was fetched before boot ran. ──
    expect(origin.urls()).toHaveLength(1);

    // ── THE ELEMENT REGISTERED AND UPGRADED. ──
    const element = stackOf(root).querySelector('[data-upgraded]');
    expect(element).not.toBeNull();
    expect(customElements.get(element.localName)).toBeTypeOf('function');

    // ── AND THE HOST ATTACHED: the handshake was answered, with this host's revision, and
    // the grant carries exactly the four declarable names. ──
    expect(element.discovered.answered).toBe(true);
    expect(element.discovered.version).toBe('0.10.0-draft');
    expect(Object.keys(element.services)).toEqual([
      'readState',
      'writeState',
      'recordEvent',
      'announce',
    ]);
    expect(stats.mounted).toBe(1);
  });

  it('refuses bytes that do not match the pin, and costs only that mount point', async () => {
    // THE VERIFICATION IS THE CRITERION'S VERB AND IT NEEDS A NEGATIVE. A viewer that
    // imported whatever arrived would pass every assertion in the case above.
    const origin = createOrigin({ base: 'https://cdn.example.test/' });
    const good = await origin.publish();
    const substituted = await origin.publish({ corrupt: true });
    const root = viewerRoot();

    const viewer = createViewer({
      origins: { primary: origin.base },
      root,
      content: envelope(good, [{}]),
      fetchImpl: origin.fetchImpl,
      logger: recordingLogger(),
    });
    built.push(viewer);

    // The second entry names the substituted module, at its own path.
    viewer.destroy();
    built.pop();

    const bothRoot = viewerRoot();
    const both = createViewer({
      origins: { primary: origin.base },
      root: bothRoot,
      content: {
        schemaVersion: 1,
        contentInstanceId: `instance-${(fixtureCounter += 1)}`,
        widgets: [good, substituted].map((module, index) => ({
          widgetId: `w${index}`,
          module: { origin: 'primary', path: module.path, integrity: module.integrity },
          config: {},
          configVersion: 1,
        })),
      },
      fetchImpl: origin.fetchImpl,
      logger: recordingLogger(),
    });
    built.push(both);
    const stats = await both.boot();

    expect(stats.mounted).toBe(1);
    expect(stats.refused).toBe(1);
    expect(stackOf(bothRoot).querySelectorAll('[data-upgraded]')).toHaveLength(1);
    expect(stackOf(bothRoot).querySelectorAll('.wn-mount__notice')).toHaveLength(1);
  });

  it('behaves identically from a mirror, differing only in the resolved URL', async () => {
    // WHAT MAKES THE MIRROR VERIFIABLE RATHER THAN TRUSTED. One publication served by two
    // origins, verified against the same digest, reached by the identical call with a
    // different object — so there is no mirror-only code path to leave unexercised.
    const primary = createOrigin({ base: 'https://cdn.example.test/' });
    const mirror = createOrigin({ base: 'https://mirror.example.test/' });
    const published = await primary.publish();
    mirror.mirror(published);

    const bootAgainst = async (origin) => {
      const viewer = createViewer({
        origins: { primary: origin.base },
        root: viewerRoot(),
        content: envelope(published, [{}]),
        fetchImpl: origin.fetchImpl,
        logger: recordingLogger(),
      });
      built.push(viewer);
      return { stats: await viewer.boot(), urls: origin.urls() };
    };

    const first = await bootAgainst(primary);
    const second = await bootAgainst(mirror);

    expect(first.urls[0].startsWith(primary.base)).toBe(true);
    expect(second.urls[0].startsWith(mirror.base)).toBe(true);
    expect(first.urls[0]).not.toBe(second.urls[0]);

    // AND NOTHING ELSE DIFFERED. Compared as whole objects so a field that started
    // depending on the origin fails here by name rather than by a count.
    expect({ ...second.stats, pinnedUrls: undefined, records: undefined }).toEqual({
      ...first.stats,
      pinnedUrls: undefined,
      records: undefined,
    });
  });

  it('cannot resolve anything without having been handed a table', () => {
    // THE STRUCTURAL HALF OF "NO ORIGIN HARDCODED ANYWHERE". The textual half is
    // `packages/viewer/test/no-hardcoded-origin.test.js`, which walks every file under
    // `src/` including the catalog. This is the half a scan cannot make: the viewer has no
    // default to fall back to, so there is nothing for a literal to be needed FOR.
    expect(() =>
      createViewer({
        root: viewerRoot(),
        content: { schemaVersion: 1, contentInstanceId: 'x', widgets: [] },
        logger: recordingLogger(),
      }),
    ).toThrow();
  });
});

describe('criterion 2 — a learner answers, is scored, retries, and comes back to their answers', () => {
  /**
   * A viewer holding both questions, against a connected platform.
   *
   * @param {{adapter?: object, contentInstanceId?: string}} [options]
   */
  async function openBothQuestions({ adapter, contentInstanceId } = {}) {
    const origin = createOrigin({ base: 'https://cdn.example.test/' });
    const module = { path: './widgets/mcq/index.js', integrity: 'sha256-mcq-e2e' };
    const root = viewerRoot();

    const viewer = createViewer({
      origins: { primary: origin.base },
      adapter,
      root,
      content: envelope(module, [singleAnswerConfig(), multipleAnswerConfig()], {
        contentInstanceId,
      }),
      resolveModule: mcqModuleSeam(),
      fetchImpl: origin.fetchImpl,
      logger: recordingLogger(),
    });
    built.push(viewer);
    await viewer.boot();
    await settle();

    return { viewer, root, origin };
  }

  /** An adapter over a fake platform, so a write goes somewhere a case can read. */
  function connectedAdapter({ contentInstanceId, suspendDataCapacityBytes } = {}) {
    const api = createFakeScorm12Api();
    const adapter = createScorm12Adapter({
      startWindow: { API: api, parent: null, opener: null },
      contentInstanceId: contentInstanceId ?? 'e2e-document',
      logger: recordingLogger(),
      ...(suspendDataCapacityBytes === undefined ? {} : { suspendDataCapacityBytes }),
    });
    return { api, adapter };
  }

  it('gives partial credit, a verdict against the configured threshold, and the band copy', async () => {
    const { adapter, api } = connectedAdapter();
    const { root } = await openBothQuestions({ adapter });

    const [, multiple] = mcqElements(root);
    expect(multiple).toBeDefined();

    // ── BOTH HALVES OF THE STATE KEY REACHED THE WIDGET BEFORE IT RENDERED. A host that
    // never set them leaves every widget on the page reporting an empty scope, which is
    // silent: the host still answers every read correctly from its own derived context, so
    // nothing fails and every diagnostic the widget writes names nobody. ──
    expect(multiple.widgetId).toBe('w1');
    expect(multiple.contentInstanceId).not.toBe('');

    // ONE OF THE TWO KEYS AND NEITHER DISTRACTOR, which is a partial answer by
    // construction. Choosing a key AND a distractor would also be "partial" in ordinary
    // speech and would score exactly zero under D-08's arithmetic — the credit is
    // `(correct − incorrect) / keys` with a floor — so it would assert the floor while
    // reading like an assertion about partial credit.
    allInside(multiple, '.option')[0].click();
    await settle();
    inside(multiple, '.submit').click();
    await settle();

    // ── PARTIAL CREDIT, OBSERVED AT THE PLATFORM RATHER THAN INSIDE THE WIDGET. ──
    const raw = Number(api.store.get('cmi.core.score.raw'));
    expect(raw).toBeGreaterThan(0);
    expect(raw).toBeLessThan(100);

    // ── THE VERDICT IS AGAINST THE CONFIGURED THRESHOLD. 0.75 was configured and this
    // attempt is below it, so the verdict renders and says so. ──
    const verdict = inside(multiple, '.verdict');
    expect(verdict).not.toBeNull();
    expect(verdict.textContent.trim()).toBe('Not passed');

    // ── AND THE AUTHOR'S RANGE FEEDBACK FOR THE BAND THE SCORE LANDED IN. ──
    expect(inside(multiple, '.band').textContent).toContain('Part way there.');

    // Reading order is the fact, then the consequence, then the elaboration (A-12).
    // The verdict icon sits beside the text and is decorative; the text is the reading order.
    const region = inside(multiple, '.feedback-text');
    const order = [...region.children].map((child) => child.classList[0]);
    expect(order).toEqual(['score-line', 'verdict', 'band']);

    // The options stayed on screen with their markers, which is what makes partial credit
    // legible at all — including the third marker, the correct answer the learner did NOT
    // choose, which is the one an implementation forgets and the one a learner most needs.
    expect(allInside(multiple, '.option')).toHaveLength(4);
    expect(allInside(multiple, '.marker--correct')).toHaveLength(1);
    expect(allInside(multiple, '.marker--missed')).toHaveLength(1);
  });

  it('passes the same question when the answer clears the threshold (anti-vacuity)', async () => {
    // WITHOUT THIS THE CASE ABOVE IS SATISFIED BY A WIDGET THAT NEVER PASSES ANYTHING.
    const { adapter, api } = connectedAdapter();
    const { root } = await openBothQuestions({ adapter });

    const [, multiple] = mcqElements(root);
    allInside(multiple, '.option')[0].click();
    allInside(multiple, '.option')[1].click();
    await settle();
    inside(multiple, '.submit').click();
    await settle();

    expect(inside(multiple, '.verdict').textContent.trim()).toBe('Passed');
    expect(Number(api.store.get('cmi.core.score.raw'))).toBe(100);
    expect(inside(multiple, '.band').textContent).toContain('Both found.');
  });

  it('follows the configured policy on retry, at the widget and at the platform', async () => {
    // ── BOTH HALVES OF THE CRITERION, AND THEY ARE DIFFERENT HALVES ──
    //
    // The criterion is "a retry follows the configured score policy". It has a
    // learner-visible half and a platform-visible half, and each is invisible from inside
    // the other package:
    //
    //   AT THE WIDGET     the better score is retained under `highest`, carried in the
    //                     widget's own learner state and restored with it —
    //                     `applyScorePolicy` runs on every commit and
    //                     `widgets/mcq/test/policy.test.js` pins the arithmetic. Under
    //                     `latest` the retry is destructive and gated by a confirmation
    //                     naming the score about to be replaced, which is the case below.
    //
    //   AT THE PLATFORM   `result.scored` carries the RESULT OF RECORD — the retained
    //                     value under the configured policy — so `cmi.core.score.raw`
    //                     follows the policy without the adapter or the host knowing a
    //                     policy exists. A retry under `highest` therefore cannot lower
    //                     what an administrator reads.
    //
    // WHICH SCORE THE EVENT CARRIES WAS A PROTOCOL-SEMANTICS DECISION, NOT AN OVERSIGHT.
    // It was opened as D4-10 in this phase's deferred items and CLOSED by decision GC-1,
    // candidate 1: `result.scored` means the result of record. The accepted cost is that an
    // attempt's own outcome is no longer carried anywhere in the neutral stream — it
    // survives inside the widget as `attemptScore`, asserted below, and drives the verdict
    // the learner reads. A host that needs per-attempt history needs a verb this
    // vocabulary does not have, and adding one is a specification minor.
    const { adapter, api } = connectedAdapter();
    const { root } = await openBothQuestions({ adapter });

    const [single] = mcqElements(root);

    // Attempt one: correct.
    allInside(single, '.option')[0].click();
    await settle();
    inside(single, '.submit').click();
    await settle();
    expect(Number(api.store.get('cmi.core.score.raw'))).toBe(100);

    // Attempt two: wrong. Under `highest` the retry is not destructive — no confirmation
    // stands between the learner and it.
    inside(single, '.retry').click();
    await settle();
    expect(inside(single, '.confirm')).toBeNull();
    expect(inside(single, '.feedback')).toBeNull();

    allInside(single, '.option')[1].click();
    await settle();
    inside(single, '.submit').click();
    await settle();

    // The widget kept the better score. This is `applyScorePolicy` observed through the
    // element rather than through its own unit test.
    expect(single.retainedScore).toBe(1);
    expect(single.attemptScore).toBe(0);

    // AND SO DID THE PLATFORM. This is the whole of the criterion: the number an
    // administrator reads followed the policy the author configured.
    expect(
      Number(api.store.get('cmi.core.score.raw')),
      'a retry under `highest` lowered the platform record. The configured policy has ' +
        'stopped reaching the platform, which means `result.scored` is carrying the ' +
        'attempt’s own score again rather than the result of record — check the payload ' +
        'built in `submitAttempt`. Do not relax this assertion; it is the acceptance ' +
        'criterion decision GC-1 names.',
    ).toBe(100);
  });

  it('gates a destructive retry behind a confirmation naming the score at risk', async () => {
    // THE OTHER POLICY, AND THE ONE WHERE THE RETRY ITSELF VISIBLY FOLLOWS IT. Under
    // `latest` a retry can take something away, so it is confirmed; under `highest` it
    // cannot, so it is not. Two policies producing one behaviour would be a policy nobody
    // has, which is exactly what the case above records about the platform's half.
    const { adapter } = connectedAdapter();
    const origin = createOrigin({ base: 'https://cdn.example.test/' });
    const module = { path: './widgets/mcq/index.js', integrity: 'sha256-mcq-e2e' };
    const root = viewerRoot();

    const viewer = createViewer({
      origins: { primary: origin.base },
      adapter,
      root,
      content: envelope(module, [{ ...singleAnswerConfig(), scorePolicy: 'latest' }]),
      resolveModule: mcqModuleSeam(),
      fetchImpl: origin.fetchImpl,
      logger: recordingLogger(),
    });
    built.push(viewer);
    await viewer.boot();
    await settle();

    const [single] = mcqElements(root);
    allInside(single, '.option')[0].click();
    await settle();
    inside(single, '.submit').click();
    await settle();

    inside(single, '.retry').click();
    await settle();

    const confirmation = inside(single, '.confirm');
    expect(
      confirmation,
      'a destructive retry proceeded without confirmation. Under `latest` the next attempt ' +
        'replaces the score the learner already has, which is the one retry that can take ' +
        'something away.',
    ).not.toBeNull();
    // It names what is at risk rather than asking an abstract question.
    expect(inside(single, '.confirm-prompt').textContent).toMatch(/\d/);
    // And it has not happened yet: the feedback region is still there.
    expect(inside(single, '.feedback')).not.toBeNull();
  });

  it('restores the learner’s answers when they leave and come back', async () => {
    // ONE ADAPTER ACROSS TWO VIEWERS, WHICH IS WHAT LEAVING AND RETURNING IS. The store
    // outlives the page; the viewer, the element and the registration do not.
    const { adapter } = connectedAdapter({ contentInstanceId: 'returning-learner' });

    const first = await openBothQuestions({ adapter, contentInstanceId: 'returning-learner' });
    const [single] = mcqElements(first.root);
    allInside(single, '.option')[0].click();
    await settle();
    inside(single, '.submit').click();
    await settle();

    const before = allInside(single, '.option').map((option) =>
      option.getAttribute('aria-checked'),
    );
    expect(before).toEqual(['true', 'false', 'false', 'false']);

    first.viewer.destroy();
    first.root.remove();

    const second = await openBothQuestions({ adapter, contentInstanceId: 'returning-learner' });
    const [restored] = mcqElements(second.root);

    expect(
      allInside(restored, '.option').map((option) => option.getAttribute('aria-checked')),
      'the learner came back to a blank question. Restoration is read from `aria-checked` ' +
        'rather than from the element’s own field, because what is under test is what a ' +
        'learner and their assistive technology can see.',
    ).toEqual(before);

    // And the post-commit view came back with it, not just the selection.
    expect(inside(restored, '.feedback')).not.toBeNull();
  });

  it('presents one tab stop with directional movement, and four independent ones', async () => {
    const { adapter } = connectedAdapter();
    const { root } = await openBothQuestions({ adapter });
    const [single, multiple] = mcqElements(root);

    // THE CONTROL KIND AND THE TAB-ORDER SHAPE TOGETHER. Either on its own passes against
    // the wrong pattern: a checkbox group with one roving stop satisfies the first, and a
    // radiogroup with four stops satisfies the second.
    expect(inside(single, '.options').getAttribute('role')).toBe('radiogroup');
    expect(allInside(single, '.option').map((option) => option.getAttribute('role'))).toEqual([
      'radio',
      'radio',
      'radio',
      'radio',
    ]);
    expect(allInside(single, '.option').filter((option) => option.tabIndex === 0)).toHaveLength(1);

    expect(inside(multiple, '.options').getAttribute('role')).toBe('group');
    expect(allInside(multiple, '.option').map((option) => option.getAttribute('role'))).toEqual([
      'checkbox',
      'checkbox',
      'checkbox',
      'checkbox',
    ]);
    expect(allInside(multiple, '.option').map((option) => option.tabIndex)).toEqual([0, 0, 0, 0]);

    // The roving stop moves with the arrow key, in a real engine, against real focus.
    const options = allInside(single, '.option');
    options[0].focus();
    expect(single.renderRoot.activeElement).toBe(options[0]);
    options[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true }),
    );
    await settle(3);
    expect(
      single.renderRoot.activeElement,
      'the arrow key did not move the reading cursor in the single-answer group',
    ).toBe(allInside(single, '.option')[1]);
  });
});

describe('criterion 3 — the adapter derives the score, and an over-budget write fails loudly', () => {
  it('derives raw, max, scaled and success, with per-item detail intact', async () => {
    const api = createFakeScorm12Api();
    const adapter = createScorm12Adapter({
      startWindow: { API: api, parent: null, opener: null },
      contentInstanceId: 'derivation-document',
      logger: recordingLogger(),
    });

    const origin = createOrigin({ base: 'https://cdn.example.test/' });
    const module = { path: './widgets/mcq/index.js', integrity: 'sha256-mcq-e2e' };
    const root = viewerRoot();

    const viewer = createViewer({
      origins: { primary: origin.base },
      adapter,
      root,
      content: envelope(module, [multipleAnswerConfig()]),
      resolveModule: mcqModuleSeam(),
      fetchImpl: origin.fetchImpl,
      logger: recordingLogger(),
    });
    built.push(viewer);
    await viewer.boot();
    await settle();

    const [question] = mcqElements(root);
    allInside(question, '.option')[0].click();
    allInside(question, '.option')[1].click();
    await settle();
    inside(question, '.submit').click();
    await settle();

    // ── ALL FOUR DERIVED VALUES. `scaled` is the neutral 0-to-1 number the widget emitted;
    // this target has no element for it, so it is carried as raw against a written max and
    // min — which is why max and min are written on EVERY projection rather than left to
    // the platform's default. A platform that defaulted max to something else would make
    // the same raw mean a different fraction. ──
    expect(api.store.get('cmi.core.score.raw')).toBe('100');
    expect(api.store.get('cmi.core.score.max')).toBe('100');
    expect(api.store.get('cmi.core.score.min')).toBe('0');

    const raw = Number(api.store.get('cmi.core.score.raw'));
    const max = Number(api.store.get('cmi.core.score.max'));
    const min = Number(api.store.get('cmi.core.score.min'));
    expect((raw - min) / (max - min)).toBe(1);

    // ── SUCCESS. `lesson_status` is where this target carries the pass/fail verdict, and
    // it is derived from the score against the threshold rather than reported by the
    // widget. ──
    expect(api.store.get('cmi.core.lesson_status')).toBe('passed');

    // ── PER-ITEM RESPONSE DETAIL, ONE ENTRY PER OPTION, WITH IDENTIFIERS AND NOT LABELS.
    // The interaction elements are write-only against this double, so they are read from
    // its store rather than through its API — which is exactly the trap the double models.
    const interactions = [...api.store.keys()].filter((key) => key.startsWith('cmi.interactions.'));
    expect(interactions.length).toBeGreaterThan(0);

    const ids = interactions
      .filter((key) => key.endsWith('.id'))
      .map((key) => api.store.get(key))
      .sort();
    expect(ids).toEqual(['a', 'b', 'c', 'd']);

    const results = interactions
      .filter((key) => key.endsWith('.result'))
      .map((key) => api.store.get(key));
    expect(results).toHaveLength(4);

    // NOTHING A LEARNER TYPED OR AN AUTHOR WROTE IS IN THERE. The option labels are content
    // and telemetry carries identifiers.
    const everythingWritten = [...api.store.values()].join(' ');
    for (const label of ['Alpha', 'Beta', 'Gamma', 'Delta', 'Which of these']) {
      expect(everythingWritten, `the label "${label}" reached the platform`).not.toContain(label);
    }
  });

  it('refuses an over-budget write outright, tells the widget, the operator and the learner', async () => {
    const api = createFakeScorm12Api();
    const adapter = createScorm12Adapter({
      startWindow: { API: api, parent: null, opener: null },
      contentInstanceId: 'cramped-document',
      // Declared by the ADAPTER, not held by the viewer. The viewer carries this number to
      // the ledger and interprets none of it.
      suspendDataCapacityBytes: 48,
      logger: recordingLogger(),
    });

    const origin = createOrigin({ base: 'https://cdn.example.test/' });
    const published = await origin.publish({ capabilities: ['writeState'] });
    const root = viewerRoot();
    const logger = recordingLogger();

    const viewer = createViewer({
      origins: { primary: origin.base },
      adapter,
      manifest: { [published.integrity]: { title: 'Photosynthesis, revised' } },
      root,
      content: envelope(published, [{}]),
      fetchImpl: origin.fetchImpl,
      logger,
    });
    built.push(viewer);
    await viewer.boot();

    const element = stackOf(root).querySelector('[data-upgraded]');
    const refused = await element.save({
      chosen: ['a', 'b', 'c', 'd'],
      note: 'far more than forty-eight encoded bytes of learner state',
    });

    // ── THE WIDGET RECEIVES THE TYPED CODE, not a throw and not a silent success. ──
    expect(refused).toEqual({ ok: false, code: 'budget' });

    // ── NOTHING WAS TRUNCATED AND NOTHING WAS PARTIALLY WRITTEN. STATE-017: a write that
    // cannot be committed in full is not committed at all, so the platform holds no
    // suspend data whatsoever — not a shortened copy of one. ──
    expect(api.store.has('cmi.suspend_data')).toBe(false);

    // ── THE OPERATOR REPORT CARRIES THE LEDGER AND THE PROVENANCE. Without the provenance
    // an administrator cannot tell a conservative default from a verified capacity, which
    // is the difference between "raise the setting" and "the store is genuinely full". ──
    const report = logger.errors
      .flat()
      .find((entry) => typeof entry === 'object' && entry !== null);
    expect(report).toMatchObject({
      capacityBytes: 48,
      capacityProvenance: 'operator-declared',
    });
    expect(report).toHaveProperty('ledger');

    // ── AND THE LEARNER SEES IT. One banner, naming the widget by its installed title,
    // carrying no digit at all and nothing to make it go away. ──
    const banner = stackOf(root).querySelector('[data-wn-over-budget]');
    expect(banner).not.toBeNull();
    expect(banner.textContent).toContain('Photosynthesis, revised');
    expect(banner.textContent).not.toMatch(/\d/);
    expect(banner.querySelector('button')).toBeNull();
    expect(viewer.stats().noticeShown).toBe(true);
  });

  it('writes and withdraws nothing when the state fits (anti-vacuity)', async () => {
    // THE CASE ABOVE IS SATISFIED BY AN ADAPTER THAT REFUSES EVERYTHING. This is the same
    // adapter, the same widget and a smaller value.
    const api = createFakeScorm12Api();
    const adapter = createScorm12Adapter({
      startWindow: { API: api, parent: null, opener: null },
      contentInstanceId: 'roomy-document',
      suspendDataCapacityBytes: 4096,
      logger: recordingLogger(),
    });

    const origin = createOrigin({ base: 'https://cdn.example.test/' });
    const published = await origin.publish({ capabilities: ['writeState'] });
    const root = viewerRoot();

    const viewer = createViewer({
      origins: { primary: origin.base },
      adapter,
      root,
      content: envelope(published, [{}]),
      fetchImpl: origin.fetchImpl,
      logger: recordingLogger(),
    });
    built.push(viewer);
    await viewer.boot();

    const element = stackOf(root).querySelector('[data-upgraded]');
    expect(await element.save({ chosen: ['a'] })).toEqual({ ok: true });
    expect(api.store.get('cmi.suspend_data')).toBeTypeOf('string');
    expect(stackOf(root).querySelector('[data-wn-over-budget]')).toBeNull();
  });
});

describe('criterion 4 — announcements arrive through one region, in order, behind a focus move', () => {
  it('drains two widgets’ messages one per task, in enqueue order, after the focus move', async () => {
    const origin = createOrigin({ base: 'https://cdn.example.test/' });
    const first = await origin.publish({ capabilities: ['announce'] });
    const second = await origin.publish({ capabilities: ['announce'] });
    const root = viewerRoot();
    const clock = manualScheduler();

    const viewer = createViewer({
      origins: { primary: origin.base },
      root,
      content: {
        schemaVersion: 1,
        contentInstanceId: `instance-${(fixtureCounter += 1)}`,
        widgets: [first, second].map((module, index) => ({
          widgetId: `w${index}`,
          module: { origin: 'primary', path: module.path, integrity: module.integrity },
          config: {},
          configVersion: 1,
        })),
      },
      fetchImpl: origin.fetchImpl,
      logger: recordingLogger(),
      schedule: clock.schedule,
    });
    built.push(viewer);
    await viewer.boot();
    clock.flush();

    // ── EXACTLY ONE REGION ON THE PAGE, IN THE VIEWER'S OWN TREE, AND NONE IN EITHER
    // WIDGET. A11Y-005 forbids a widget creating one at all. ──
    expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-wn-live-region]')).toHaveLength(1);

    /** The shared operation log. One list, so "before" is an index comparison. */
    const log = [];
    const stopObserving = viewer.internals.announcer.onWrite((text) => log.push(`write:${text}`));

    const heading = document.createElement('h2');
    heading.tabIndex = -1;
    heading.focus = () => {
      log.push('focus');
    };
    root.append(heading);

    const [alpha, beta] = [...stackOf(root).querySelectorAll('[data-upgraded]')];

    // Focus first, then two announcements from two different widgets.
    viewer.internals.focusQueue.requestFocus(heading);
    alpha.services.announce('the first widget spoke');
    beta.services.announce('the second widget spoke');

    // ── ONE PER TASK, WHICH IS WHAT "NEVER OVERLAPPING" MEANS FOR A REGION THAT IS ONE
    // NODE: two writes in one task are two mutations of the accessibility tree and the
    // first is never spoken. After a single turn the SECOND message has not been written,
    // however many turns the first one needed. ──
    clock.flush(1);
    expect(
      log.some((entry) => entry.includes('the second widget spoke')),
      'both messages were written inside one task, so the first was overwritten before it ' +
        'could be read',
    ).toBe(false);

    clock.flush();
    stopObserving();

    // ── THE FOCUS MOVE IS AHEAD OF THE FIRST WRITE IN THE ONE LOG. Not "a focus happened
    // and a write happened" — an index comparison inside a single ordered list (A11Y-008).
    expect(log[0]).toBe('focus');
    expect(log.indexOf('focus')).toBeLessThan(log.findIndex((entry) => entry.startsWith('write:')));

    // ── AND IN ENQUEUE ORDER, WITH THE BLANK-THEN-REWRITE REPAIR BETWEEN THEM WHERE THE
    // ANNOUNCER PUT ONE. The two messages appear once each, in the order they were made.
    const spoken = log
      .filter((entry) => entry.startsWith('write:') && entry !== 'write:')
      .map((entry) => entry.slice('write:'.length));
    expect(spoken).toEqual(['the first widget spoke', 'the second widget spoke']);
  });
});

describe('criterion 5 — no widget names its parent or its position, and the viewer records both', () => {
  it('attributes two instances of one module from the event’s origin alone', async () => {
    const origin = createOrigin({ base: 'https://cdn.example.test/' });
    // ONE MODULE, TWO ENTRIES. Two different modules would let a case pass because the two
    // widgets differ; the whole claim is that two IDENTICAL widgets are told apart.
    const published = await origin.publish({ capabilities: ['recordEvent'] });
    const root = viewerRoot();

    const viewer = createViewer({
      origins: { primary: origin.base },
      root,
      content: envelope(published, [{}, {}]),
      fetchImpl: origin.fetchImpl,
      logger: recordingLogger(),
    });
    built.push(viewer);
    await viewer.boot();

    const elements = [...stackOf(root).querySelectorAll('[data-upgraded]')];
    expect(elements).toHaveLength(2);

    // ONE IMPORT, ONE REGISTRATION, TWO INSTANCES.
    expect(origin.urls()).toHaveLength(1);
    expect(new Set(elements.map((element) => element.localName)).size).toBe(1);

    // THE SAME OBJECT, EMITTED BY BOTH. Nothing inside it could have told the viewer which
    // widget it came from, because there is only one of it.
    const event = { verb: 'attempt.started', payload: {} };
    for (const element of elements) element.services.recordEvent(event);

    const { records } = viewer.stats();
    expect(records.map((record) => record.context.widgetId)).toEqual(['w0', 'w1']);
    expect(records.map((record) => record.context.position)).toEqual([0, 1]);
    expect(records[0].event).toBe(records[1].event);
    expect(records[0].context.contentInstanceId).toBe(records[1].context.contentInstanceId);
  });

  it('carries no parent or position anywhere in the widget’s own source', async () => {
    // THE OTHER HALF OF THE CRITERION, AND IT IS A SCAN BECAUSE THE CLAIM IS AN ABSENCE.
    // The fixture is a widget a stranger could have written; if the viewer's attribution
    // depended on a widget volunteering its place, this source would have to name it.
    const origin = createOrigin({ base: 'https://cdn.example.test/' });
    const published = await origin.publish();

    for (const forbidden of ['position', 'parentElement', 'parentNode', 'contentInstanceId']) {
      expect(published.source, `the fixture widget names "${forbidden}"`).not.toContain(forbidden);
    }

    // ANTI-VACUITY: the scan reads something. An empty source satisfies every absence.
    expect(published.source).toContain('webnubs:host');
  });
});

describe('the container fence — asserted, rather than asserted to have been respected', () => {
  it('populates no named slot and instantiates no child widget', async () => {
    const origin = createOrigin({ base: 'https://cdn.example.test/' });
    const module = { path: './widgets/mcq/index.js', integrity: 'sha256-mcq-e2e' };
    const root = viewerRoot();

    const adapterHome = createFakeScorm12Api();
    const viewer = createViewer({
      origins: { primary: origin.base },
      adapter: createScorm12Adapter({
        startWindow: { API: adapterHome, parent: null, opener: null },
        contentInstanceId: 'fence-document',
        logger: recordingLogger(),
      }),
      root,
      content: envelope(module, [singleAnswerConfig(), multipleAnswerConfig()]),
      resolveModule: mcqModuleSeam(),
      fetchImpl: origin.fetchImpl,
      logger: recordingLogger(),
    });
    built.push(viewer);
    const stats = await viewer.boot();
    await settle();

    // ── NO SLOT IS POPULATED ANYWHERE UNDER THE VIEWER, INCLUDING INSIDE A WIDGET'S OWN
    // SHADOW ROOT. Walked rather than queried at the top level, because a slot inside a
    // shadow root is exactly where one would appear if a container had been built. ──
    const slots = [];
    const walk = (node) => {
      for (const element of node.querySelectorAll('*')) {
        if (element.localName === 'slot') slots.push(element);
        const shadow = /** @type {any} */ (element).renderRoot ?? element.shadowRoot;
        if (shadow !== undefined && shadow !== null && shadow !== element) walk(shadow);
      }
    };
    walk(root);
    expect(slots.map((slot) => slot.getAttribute('name'))).toEqual([]);

    // ── AND NO WIDGET WAS INSTANTIATED ON ANOTHER'S BEHALF: as many mounts as the envelope
    // declared, and no more. ──
    expect(stats.widgets).toBe(2);
    expect(stackOf(root).querySelectorAll('.wn-mount')).toHaveLength(2);
    expect(mcqElements(root)).toHaveLength(2);

    // ── AND NOTHING AGGREGATES. The viewer reports what it mounted and what it recorded;
    // there is no combined score anywhere in what it returns, because combining one is a
    // later-version requirement with nothing implementing it. ──
    for (const key of Object.keys(stats)) {
      expect(key).not.toMatch(/score|aggregate|total/i);
    }
  });
});

describe('a viewer torn down while it is still booting', () => {
  it('stops: no widget element is created for a box that left the page', async () => {
    // A host that swaps content tears the first viewer down and boots a second, and nothing
    // guarantees the first boot finished. The first viewer's boxes go with `destroy()`, so a
    // boot that carried on would build widgets into detached boxes on behalf of a page that
    // no longer has it.
    const origin = createOrigin({ base: 'https://cdn.example.test/' });
    const published = await origin.publish();
    const root = viewerRoot();

    const viewer = createViewer({
      origins: { primary: origin.base },
      root,
      content: envelope(published, [{}]),
      fetchImpl: origin.fetchImpl,
      logger: recordingLogger(),
    });

    const booting = viewer.boot();
    const boxes = [...root.children];
    expect(boxes.length).toBeGreaterThan(0);
    viewer.destroy();
    await booting;

    for (const box of boxes) {
      expect(box.isConnected).toBe(false);
      // Any element with a hyphen in its name is a custom element; the viewer suffixes tags,
      // so the suggested name alone would miss it.
      const widgets = [...box.querySelectorAll('*')].filter((el) => el.localName.includes('-'));
      expect(widgets).toEqual([]);
    }
  });
});
