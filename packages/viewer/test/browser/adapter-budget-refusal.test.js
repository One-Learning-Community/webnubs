// The store refuses a write this host admitted, and the learner is told — through
// `createViewer`, in a real document.
//
// ── WHY THIS FILE EXISTS SEPARATELY FROM THE OTHER TWO ──
//
// `packages/viewer/test/over-budget.test.js` asserts WHICH FACTS the refusal path
// produces and to whom; those are properties of a function, and a spy is the right
// instrument for them. `packages/viewer/test/browser/over-budget-notice.test.js` asserts
// what the banner LOOKS LIKE, driving `createOverBudgetNotice` directly.
//
// Neither could catch the over-budget defect, and the reason is the whole point of this file:
// the defect was in the LINK between them. `host.js` produced no raise on the store's
// refusal path, so the notice component — correct in every one of its own cases — was
// never asked to render. The subject here is therefore the assembled path: a widget calls
// the granted `writeState`, the store refuses, and a banner is in `root`. Assertions are
// on the document rather than on a spy, because a spy-level fact reaching nobody is
// precisely what shipped.
//
// ── THE ADAPTER IS A STUB, DELIBERATELY, AND NOT `createScorm12Adapter` ──
//
// What makes this refusal possible at all is that the store measures something this host
// does not: the whole serialised map, with its own framing and a quoted key per entry.
// `allocator.js`'s header refuses to model that, because modelling it would mean the
// viewer knew the adapter's encoding. So the store's number is the larger one for every
// non-empty map, and at the capacity boundary the allocator admits while the store
// refuses.
//
// A stub that simply refuses above a threshold this file names reproduces that
// relationship without reproducing the arithmetic, and that is what keeps the subject
// here the RAISE PATH. It matters concretely rather than aesthetically: the byte
// arithmetic on both sides will change, and every case below must survive that unchanged. A
// case tuned to a real adapter's encoding would break on that change and would have been
// asserting the encoding all along.
//
// ── NO CLOCK, AND A SYNCHRONOUS OPERATION LOG ──
//
// The scheduler is manual, so a case takes turns rather than waits for them. The focus
// move is observed through a `focusin` listener and the live-region write through the
// region node's own `textContent` setter — both synchronous, both on the real seams, so
// A11Y-008's ordering is read off one array rather than inferred from two sleeps.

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

/** Distinct per fixture, so no case registers a tag name another case took. */
let fixtureCounter = 0;

/** Nodes this file put in the document, removed after each case. */
const mounted = [];

/** Viewers this file built, destroyed after each case. */
const built = [];

/** Prototype patches this file installed, undone after each case. */
const restoreFocus = [];

beforeEach(() => {
  document.documentElement.removeAttribute(HOST_EXPECTED_ATTRIBUTE);
});

afterEach(() => {
  while (restoreFocus.length > 0) restoreFocus.pop()();
  while (built.length > 0) built.pop().destroy();
  while (mounted.length > 0) mounted.pop().remove();
});

/**
 * SHA-256 of a string, lowercase hex.
 *
 * Written out rather than imported from the module under test, on the precedent
 * `end-to-end.test.js` set: a comparison that ran both of its sides through the module
 * being verified would pass against a viewer that verified nothing.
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
 * nothing, against the published contract rather than against this repository.
 *
 * IT IMPORTS NOTHING, which is why it is loaded through the viewer's REAL verified blob
 * import rather than through the `resolveModule` seam. That seam exists in
 * `end-to-end.test.js` for the MCQ alone and for one mechanical reason — a blob-imported
 * module resolves a bare specifier only through a top-level import map entry, and a test
 * page has no import map. This widget has no bare specifier to resolve, so the reason does
 * not apply and the real path is available; `end-to-end.test.js` loads its own vanilla
 * fixture the same way.
 *
 * @param {{tagName: string, marker: string}} options
 * @returns {string}
 */
const vanillaWidgetSource = ({ tagName, marker }) => `
  export const suggestedTagName = ${JSON.stringify(tagName)};
  export class WidgetClass extends HTMLElement {
    connectedCallback() {
      this.dataset.upgraded = ${JSON.stringify(marker)};
      const detail = { version: null, connect: null };
      this.dispatchEvent(
        new CustomEvent('webnubs:host', { detail, bubbles: true, composed: true }),
      );
      if (typeof detail.connect === 'function') {
        this.services = detail.connect({
          capabilities: ['writeState'],
          widgetName: ${JSON.stringify(marker)},
        });
      }
    }
    async save(value) {
      return this.services.writeState(undefined, value);
    }
  }
`;

/** A root node the viewer owns. */
function viewerRoot() {
  const root = document.createElement('div');
  document.body.append(root);
  mounted.push(root);
  return root;
}

/**
 * A store that refuses above a threshold this file names, and accepts below it.
 *
 * `capacityBytes` is set far above anything a case writes, so the viewer's own allocator
 * ADMITS every write and the refusal can only come from here. That is the configuration
 * the whole file is about: a capacity the host believes it is inside, and a store that
 * disagrees for reasons the host cannot see. See the header.
 *
 * @param {{refuseAbove?: number, capacityBytes?: number}} [options]
 */
function storeStub({ refuseAbove = 200, capacityBytes = 65_536 } = {}) {
  /** @type {Array<{scope: object, value: unknown, bytes: number}>} */
  const writes = [];

  return {
    capacityBytes,
    capacityProvenance: 'operator-declared',
    readState: () => ({ ok: true, found: false }),
    recordEvent: () => {},
    writeState(scope, value) {
      const bytes = encoder.encode(JSON.stringify(value)).length;
      writes.push({ scope, value, bytes });
      // The store's own measurement, and it is the only one that decides here.
      return bytes > refuseAbove ? { ok: false, code: 'budget' } : { ok: true };
    },
    writes,
  };
}

/** A logger that keeps what it was told rather than printing it. */
function recordingLogger() {
  /** @type {unknown[][]} */
  const errors = [];
  return { error: (...args) => errors.push(args), errors, warn: () => {}, info: () => {} };
}

/**
 * A booted viewer holding one hand-written widget, against a store this case controls.
 *
 * @param {{adapter: object, title?: string | null}} options
 */
async function openPage({ adapter, title = 'Photosynthesis check' }) {
  fixtureCounter += 1;
  const marker = `abr-${fixtureCounter}`;
  const base = 'https://cdn.example.test/';
  const path = `./widgets/${marker}/index.js`;
  const source = vanillaWidgetSource({ tagName: `vendor-${marker}`, marker });
  const integrity = `sha256-${await sha256Hex(source)}`;
  const moduleUrl = new URL(path, base).href;

  const fetchImpl = async (asked) =>
    String(asked) === moduleUrl
      ? new Response(source, { headers: { 'content-type': 'text/javascript' } })
      : new Response('', { status: 404 });

  const root = viewerRoot();

  /** @type {Array<() => void>} */
  let queued = [];
  const schedule = (run) => {
    queued.push(run);
  };

  const logger = recordingLogger();

  const viewer = createViewer({
    origins: { primary: base },
    // The banner's name for the widget comes from the INSTALL RECORD, because the content
    // envelope's widget entry is closed over four keys and has nowhere for a title to
    // live. `index.js`'s `titleFor` says so in as many words.
    manifest: title === null ? {} : { [integrity]: { title } },
    adapter,
    root,
    content: {
      schemaVersion: 1,
      contentInstanceId: `instance-${marker}`,
      widgets: [
        {
          widgetId: 'q1',
          module: { origin: 'primary', path, integrity },
          config: {},
          configVersion: 1,
        },
      ],
    },
    schedule,
    fetchImpl,
    logger,
  });
  built.push(viewer);
  await viewer.boot();

  // ── THE OPERATION LOG, ON BOTH REAL SEAMS AND BOTH SYNCHRONOUS ──
  const log = [];

  // THE HOST'S OWN FOCUS CALL, NOT A `focusin` LISTENER. The two are the same event only
  // when the move lands, and this file must be able to tell the host's operation apart
  // from its effect. That distinction is what let the file record the detached-heading
  // defect while it existed — a `focusin` listener sees nothing at all when the move is a
  // no-op, and would have reported an absent move as an absent request — and it is what
  // the ordering case now uses to prove the move both happens AND lands, on the recorded
  // `connected` field. The patch observes `focus-queue.js` calling `target.focus()`,
  // which is the operation A11Y-008 orders, and it is restored after every case.
  const originalFocus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function patched(...args) {
    log.push({ kind: 'focus', target: this, connected: this.isConnected });
    return originalFocus.apply(this, args);
  };
  restoreFocus.push(() => {
    HTMLElement.prototype.focus = originalFocus;
  });

  const region = root.querySelector('[data-wn-live-region]');
  const textContentDescriptor = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
  Object.defineProperty(region, 'textContent', {
    configurable: true,
    get() {
      return textContentDescriptor.get.call(this);
    },
    set(value) {
      // The blank the repair writes is recorded too. An observer that hid it would be a
      // filtered view of the writes, which `announce.js`'s own header rules out.
      log.push({ kind: 'announce', text: value });
      textContentDescriptor.set.call(this, value);
    },
  });

  return {
    root,
    viewer,
    logger,
    log,
    element: () => stackOf(root).querySelector('[data-upgraded]'),
    banner: () => stackOf(root).querySelector('[data-wn-over-budget]'),
    /** Take turns until the queue is empty. Bounded, because a gated queue never empties. */
    flush(rounds = 30) {
      for (let round = 0; round < rounds && queued.length > 0; round += 1) {
        const turn = queued;
        queued = [];
        for (const run of turn) run();
      }
    },
  };
}

/** A payload larger than the stub's threshold, and one comfortably under it. */
const overThreshold = 'x'.repeat(600);
const underThreshold = 'ok';

describe('adapter-budget-refusal', () => {
  it('puts the banner in the document when the store refuses a write the host admitted', async () => {
    const adapter = storeStub();
    const page = await openPage({ adapter });

    const answer = await page.element().save(overThreshold);
    page.flush();

    // The host admitted it — the store is the only participant that refused — and the
    // widget was told so in the typed code alone.
    expect(adapter.writes).toHaveLength(1);
    expect(answer).toEqual({ ok: false, code: 'budget' });

    // AND THE LEARNER WAS TOLD. This is the assertion the phase shipped without: the
    // condition existed, the console had it, and nothing reached the document.
    expect(page.banner()).not.toBeNull();
  });

  it('names the widget by its authored title, never by the resolved tag name', async () => {
    const page = await openPage({ adapter: storeStub(), title: 'Photosynthesis check' });

    await page.element().save(overThreshold);
    page.flush();

    const banner = page.banner();
    expect(banner.textContent).toContain('Photosynthesis check');
    // MODULE-019 makes the resolved name host-determined and non-contractual, and it names
    // nothing a learner would recognise in any case.
    expect(banner.textContent).not.toContain(page.element().localName);
    expect(banner.textContent).not.toContain('vendor-');
  });

  it('carries no digit at all, because a learner cannot act on a byte count (C-2)', async () => {
    const page = await openPage({ adapter: storeStub() });

    await page.element().save(overThreshold);
    page.flush();

    // The numbers go to the console, where the person who can act on them is. Asserted
    // against the whole banner rather than against the body, so a figure added to the
    // heading or to a list row fails here too.
    expect(/\d/.test(page.banner().textContent)).toBe(false);

    // The anti-vacuity: the operator's half of the same refusal DOES carry the numbers, so
    // the assertion above is about where they went rather than about their absence.
    const report = page.logger.errors
      .flat()
      .find((entry) => typeof entry === 'object' && entry !== null);
    expect(report).toMatchObject({ capacityBytes: 65_536 });
  });

  it('lands focus on the banner heading once, and before the announcement (A11Y-008)', async () => {
    // ── ORDERING AND LANDING, AND WHY THE SECOND HALF WAS ONCE WITHHELD ──
    //
    // The ordering half is A11Y-008's rule: the raise produces a focus move and an
    // announcement, once each, in that order. An announcement written first is cut off
    // mid-word by the accessible name of whatever just took focus — it is not delayed, it
    // is lost.
    //
    // The landing half — `document.activeElement`, and the recorded call's `connected`
    // field — is asserted here as of an earlier change, and until then this case carried a paragraph
    // explaining why it declined to. The property was genuinely unreachable: `index.js`
    // calls `syncNotice()` twice per refused write, once from `onOverBudget` and once
    // from `writeStateAndSync`'s `finally`, and `notice.js` `show` rebuilt every child on
    // the second call. The heading the focus queue was holding was therefore detached
    // before the scheduled move ran, and `.focus()` on a node with no parent is a silent
    // no-op. The fix's own verification recorded it directly — `connected: false`,
    // `document.activeElement: <body>` — and the 2026-08-18 verification entry
    // carried it as the phase's last open gap.
    //
    // `notice.js` now holds the heading in its closure and rebuilds around it, so the
    // node the queue is given is the node still in the document when the turn arrives.
    // These are therefore the assertions that prove ROADMAP criterion 3's "visibly"
    // clause end to end — a banner that renders is only half of it, because a learner
    // mid-answer and scrolled below it cannot be relied on to notice a warning prepended
    // above them by chance. They are also the assertions that go red if the reuse is ever
    // undone, which is the job the old paragraph could not do.
    const page = await openPage({ adapter: storeStub() });

    await page.element().save(overThreshold);
    page.flush();

    const kinds = page.log.map((entry) => entry.kind);
    expect(kinds).toContain('focus');
    expect(kinds).toContain('announce');
    expect(kinds.indexOf('focus')).toBeLessThan(kinds.indexOf('announce'));

    // ONCE PER APPEARANCE, NOT ONCE PER CALL. A second widget joining the list must not
    // move focus out from under a learner mid-answer, and the same guard is what stops the
    // two `syncNotice()` calls above from taking focus twice for one condition.
    expect(kinds.filter((kind) => kind === 'focus')).toHaveLength(1);

    // The target is the banner's heading, and it is out of the tab order so a learner
    // tabbing the page afterwards never lands back on a paragraph.
    const moved = page.log.find((entry) => entry.kind === 'focus');
    expect(moved.target.className).toContain('wn-notice__heading');
    expect(moved.target.getAttribute('tabindex')).toBe('-1');

    // ── AND IT LANDED. READ AFTER `page.flush()`, NEVER BEFORE IT ──
    //
    // The move is scheduled onto the manual scheduler, so a read taken before the turn
    // runs would be asserting the absence of a move rather than its landing.
    const heading = page.banner().querySelector('.wn-notice__heading');
    // Focus lands inside the viewer's own shadow root: the document sees the viewer's
    // element as focused, and the shadow root sees the heading.
    const shadowRoot = /** @type {ShadowRoot} */ (heading.getRootNode());
    expect(shadowRoot.host.hasAttribute('data-webnubs-viewer')).toBe(true);
    expect(document.activeElement).toBe(shadowRoot.host);
    expect(shadowRoot.activeElement).toBe(heading);

    // THE MECHANISM RATHER THAN THE SYMPTOM. The harness records `connected` at the
    // moment `focus-queue.js` invokes `target.focus()`; an earlier change observed `false` there, and
    // that single field is what made the banner render while the move went nowhere.
    expect(moved.connected).toBe(true);

    // The node the host focused is the node still in the document. An earlier change recorded this
    // comparison as `sameAsCurrentHeading: false`.
    expect(moved.target).toBe(heading);
  });

  it('withdraws the banner when the store accepts a write from the widget again', async () => {
    const adapter = storeStub();
    const page = await openPage({ adapter });

    await page.element().save(overThreshold);
    page.flush();
    expect(page.banner()).not.toBeNull();

    const accepted = await page.element().save(underThreshold);
    page.flush();

    // A banner nobody withdrew is a learner reading a warning about work that has since
    // been saved, and the presence of this element is the whole of its signal (E6 `empty`).
    expect(accepted).toEqual({ ok: true });
    expect(page.banner()).toBeNull();
  });

  it('shows no banner at all on a run the store accepts throughout (negative control)', async () => {
    // WITHOUT THIS, EVERY CASE ABOVE PASSES FOR A VIEWER THAT ALWAYS SHOWS A BANNER. It is
    // also the E6 `empty` row asserted through the assembled path: no rejected write, no
    // notice, no reserved space and no zero state.
    const adapter = storeStub();
    const page = await openPage({ adapter });

    const first = await page.element().save(underThreshold);
    page.flush();
    const second = await page.element().save(underThreshold);
    page.flush();

    expect([first, second]).toEqual([{ ok: true }, { ok: true }]);
    expect(adapter.writes).toHaveLength(2);
    expect(page.banner()).toBeNull();
    expect(page.viewer.stats().noticeShown).toBe(false);
  });
});
