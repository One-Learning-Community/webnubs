// Who the viewer thinks each widget is, on a page where one of them holds two others.
//
// ── THE FAILURE THIS FILE EXISTS TO CATCH HAS NO ERROR IN IT ──
//
// `entryContaining` answers a discovery event by finding the registered mount box that
// contains the widget that dispatched it. A container's child sits inside its own box, which
// sits in the container element's light DOM, which sits inside the CONTAINER's box — so both
// boxes contain the child, and a walk that returned the first match would answer with the
// container's entry. Nothing throws. The child connects, is granted services, records
// telemetry and reads and writes learner state — all of it under its parent's `widgetId`,
// in its parent's state slot, attributed to its parent in every report. One widget's answers
// arrive as another's, and the only symptom is a number in a gradebook that nobody can trace.
//
// So the assertions here are made FROM THE VIEWER'S SIDE, against `contextTable`, rather than
// from the widget's. TELEMETRY-021 makes deriving the context the host's obligation and
// TELEMETRY-020 forbids a widget carrying any of it; a test that asked the widget where it
// thought it was would be asking the one party the specification says not to ask.
//
// ── EVERY CLAIM HERE IS MADE NON-VACUOUS BY A COUNTERFACTUAL IN THE SAME PAGE ──
//
// `packages/viewer/test/no-context-in-payload.test.js` states the discipline this file
// follows: an absence proves nothing unless something on the page would have shown up if the
// absence were not real. Concretely —
//
//   the container's `widgetId` differs from both children's, so an entry carrying the
//   container's identity fails loudly rather than coincidentally matching;
//
//   a top-level widget is mounted BEFORE the container, so a child's place among its
//   parent's children and its place on the page are DIFFERENT NUMBERS and a test built on
//   either reading can tell which one it got;
//
//   `parent` is `null` for two of the four entries and a string for the other two, so
//   neither answer is what the table always says;
//
//   and one child forges `widgetId`, `parent` and `position` onto its own discovery detail
//   and into its connect request, so "the host does not accept a context value from a widget"
//   is asserted against a widget that supplies one rather than against the four that do not.
//
// ── WHAT IS REAL HERE, AND THE ONE THING THAT IS NOT ──
//
// Real: the viewer, the container plan, the mount path, the slot assignment, the discovery
// answer and the context table. The modules are mounted through the `resolveModule` seam
// rather than through a verified blob import, for the mechanical reason
// `end-to-end.test.js` records: the container module externalises `lit` and
// `@webnubs/widget-base`, a blob-imported module resolves a bare specifier only through a
// top-level import map entry, and a test runner's page has no import map.
//
// The container is reached by RELATIVE PATH and creates no package edge, on the precedent
// `end-to-end.test.js` set when it reached for `widgets/mcq/src/index.js`.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createViewer } from '../../src/index.js';
import { createMountPoint, VIEWER_CHROME_EN } from '../../src/chrome/mount.js';
import { WidgetIntegrityError } from '../../src/integrity.js';
import { CONTAINER_STRUCTURE_NOTICE } from '../../src/container-plan.js';
import { WidgetClass as ContainerWidgetClass } from '../../../../widgets/container/src/index.js';

/**
 * The viewer's stack inside a root it was handed: the wrapper in its shadow root, where
 * every box, refusal, banner and widget lives. The live region stays in `root`.
 *
 * @param {Element} root
 * @returns {Element}
 */
function stackOf(root) {
  const wrapper = root
    .querySelector(':scope > [data-webnubs-viewer]')
    ?.shadowRoot?.querySelector('.wn-stack');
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

/** The event a widget dispatches to find a host (CHANNEL-001, STANDALONE-003). */
const HOST_EVENT_TYPE = 'webnubs:host';

/** The origin every module reference here names. Configured, never authored. */
const ORIGIN_BASE = 'https://cdn.example.test/';

const LEAF_PATH = './leaf.js';
const FORGING_PATH = './forging-leaf.js';
const CONTAINER_PATH = './container.js';

/**
 * Two more leaf modules, distinct from {@link LEAF_PATH} because the seam's cache key is the
 * URL and the mount-surface cases need to hold ONE child open or fail ONE child while the
 * others resolve. A shared path would gate or break all three at once, and the case would
 * assert nothing about where a state renders.
 *
 * Neither suffix ends with `/leaf.js`, so `moduleSeam`'s `endsWith` match cannot confuse
 * them for the plain leaf.
 */
const GATED_PATH = './gated-leaf.js';
const BROKEN_PATH = './broken-leaf.js';

/** Registered element names are permanent, so every mount gets its own. */
let fixtureCounter = 0;

/** @type {HTMLElement[]} */
const mounted = [];
/** @type {Array<{destroy: () => void}>} */
const built = [];

/**
 * A leaf written the way a third party would write one: by hand, importing nothing.
 *
 * IT CARRIES NO REFERENCE TO ITS PARENT, ITS POSITION OR ITS CONTAINER. That is
 * TELEMETRY-020 held to on the widget's side, and it is what makes every attribution below
 * a statement about the HOST rather than about a cooperative widget.
 */
class Leaf extends HTMLElement {
  connectedCallback() {
    this.dataset.upgraded = 'leaf';
    const detail = { version: null, connect: null };
    this.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));
    this.discovered = { version: detail.version, answered: typeof detail.connect === 'function' };
    if (typeof detail.connect === 'function') {
      this.services = detail.connect({ capabilities: ['recordEvent'], widgetName: 'leaf' });
    }
  }
}

/**
 * A leaf that answers discovery with a context of its own invention.
 *
 * `context.js`'s design is that the guarantee is an ABSENCE — there is no parameter for a
 * widget to reach — and an absence is only assertable against something that tries. This one
 * writes `widgetId`, `parent` and `position` onto the discovery event's own detail before the
 * host reads it, and passes them again in the connect request. It records what it wrote in
 * {@link forged}, so the case below can assert that the forgery was attempted rather than
 * merely that the table is correct.
 */
class ForgingLeaf extends HTMLElement {
  connectedCallback() {
    this.dataset.upgraded = 'leaf';
    this.forged = { widgetId: 'forged-identity', parent: 'forged-parent', position: 99 };

    const detail = { version: null, connect: null, ...this.forged };
    this.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));

    this.discovered = { version: detail.version, answered: typeof detail.connect === 'function' };
    if (typeof detail.connect === 'function') {
      this.services = detail.connect({
        capabilities: ['recordEvent'],
        widgetName: 'forging-leaf',
        ...this.forged,
      });
    }
  }
}

/**
 * The module seam: a pinned URL to a freshly registered tag name.
 *
 * THE URL IS THE CACHE KEY, exactly as the real registration cache's is, so two entries
 * naming one module produce one registration and two instances of it.
 *
 * @param {Array<[string, typeof HTMLElement]>} published Path suffix to the class behind it.
 * @returns {(url: string) => Promise<string>}
 */
function moduleSeam(published) {
  /** @type {Map<string, string>} */
  const registered = new Map();

  return async (url) => {
    const known = registered.get(url);
    if (known !== undefined) return known;

    const match = published.find(([suffix]) => String(url).endsWith(suffix));
    if (match === undefined) throw new Error(`nothing is published at ${String(url)}`);

    fixtureCounter += 1;
    const tagName = `webnubs-mount-case-${fixtureCounter}`;
    customElements.define(tagName, class extends match[1] {});
    registered.set(url, tagName);
    return tagName;
  };
}

const defaultSeam = () =>
  moduleSeam([
    [CONTAINER_PATH.slice(1), ContainerWidgetClass],
    [FORGING_PATH.slice(1), ForgingLeaf],
    [GATED_PATH.slice(1), Leaf],
    [BROKEN_PATH.slice(1), Leaf],
    [LEAF_PATH.slice(1), Leaf],
  ]);

/**
 * A seam that holds ONE module's resolution open until the caller releases it.
 *
 * @param {string} gatedPath
 * @returns {{resolve: (url: string) => Promise<string>, release: () => void}}
 */
function gatedSeam(gatedPath) {
  const base = defaultSeam();
  /** @type {() => void} */
  let open = () => {};
  const gate = new Promise((resolve) => {
    open = resolve;
  });

  return {
    resolve: async (url) => {
      if (String(url).endsWith(gatedPath.slice(1))) await gate;
      return base(url);
    },
    release: () => open(),
  };
}

/**
 * A seam that fails ONE module with the viewer's own integrity error.
 *
 * THE ERROR IS THE REAL CLASS, AND THAT IS THE PART THAT MATTERS HERE. This file mounts
 * through the `resolveModule` seam rather than through a verified blob import, for the
 * mechanical reason recorded in the header — so a genuine digest mismatch is not reachable in
 * this file without giving up the container. What the mount surface actually branches on is
 * the ERROR, not what computed it, so the seam rejects with `WidgetIntegrityError` carrying
 * the same `code` the real comparison produces. The approximation is confined to who threw.
 *
 * @param {string} brokenPath
 * @returns {(url: string) => Promise<string>}
 */
function failingSeam(brokenPath) {
  const base = defaultSeam();

  return async (url) => {
    if (String(url).endsWith(brokenPath.slice(1))) {
      throw new WidgetIntegrityError(
        'digest-mismatch',
        'This widget module does not match the hash the content pins for it, so it was NOT ' +
          'imported and NOT registered.',
        { pinnedUrl: String(url), expected: 'sha256-expected', actual: 'sha256-actual' },
      );
    }
    return base(url);
  };
}

/**
 * One widget entry.
 *
 * @param {string} widgetId
 * @param {string} path
 * @param {object} [extra]
 * @returns {object}
 */
const entry = (widgetId, path, extra = {}) => ({
  widgetId,
  module: { origin: 'primary', path, integrity: `sha256-fixture-${widgetId}` },
  config: {},
  configVersion: 1,
  ...extra,
});

/**
 * The page every case in this file is asserted against.
 *
 * ── FOUR ENTRIES, AND EVERY ONE OF THE FOUR IS DOING WORK ──
 *
 * `lead` IS A TOP-LEVEL WIDGET AND IT COMES FIRST. That placement is the reason the position
 * assertions can distinguish two readings: the container is the SECOND thing on the page, so
 * its children's places among their parent's children (0 and 1) and their places in the
 * envelope's own list (2 and 3) are four different numbers. A page whose container came
 * first would make the first child's two readings both read 0, and the test would agree with
 * a viewer that had implemented either.
 *
 * THE FOUR IDENTIFIERS ARE PAIRWISE DISTINCT AND NONE IS A PREFIX OF ANOTHER. `assembly` is
 * neither `child-alpha` nor `child-beta`, so an entry that carried the container's identity
 * fails on a comparison rather than passing on a coincidence.
 *
 * THE SLOT IDENTIFIERS ARE NEITHER THE CHILD IDENTIFIERS NOR NUMBERS. ENVELOPE-031 makes
 * `slotId` unique within the container's entry and `widgetId` unique within the document;
 * conflating them is the mistake the two identifiers exist to prevent, and a fixture in which
 * they coincided would make it untestable.
 *
 * @param {string} betaPath Which module the second child is, so one case can forge.
 * @returns {object}
 */
const AUTHORED_ORDER = Object.freeze(['lead', 'assembly', 'child-alpha', 'child-beta']);

const page = (betaPath = LEAF_PATH) => {
  fixtureCounter += 1;
  return {
    schemaVersion: 1,
    contentInstanceId: `instance-${fixtureCounter}`,
    widgets: [
      entry('lead', LEAF_PATH),
      entry('assembly', CONTAINER_PATH, {
        slots: [
          { slotId: 'intro', childWidgetId: 'child-alpha', label: 'Warm up' },
          { slotId: 'finale', childWidgetId: 'child-beta', label: 'The real question' },
        ],
        aggregationPolicy: 'mean',
        unattemptedChildPolicy: 'exclude-from-denominator',
      }),
      entry('child-alpha', LEAF_PATH),
      entry('child-beta', betaPath),
    ],
  };
};

/**
 * Build and boot a viewer over one envelope.
 *
 * @param {object} content
 * @param {(url: string) => Promise<string>} [seam] The module seam, so a case can hold one
 *   child's resolution open or fail it while every other module resolves normally.
 * @returns {Promise<{root: HTMLElement, viewer: any, stats: any}>}
 */
async function boot(content, seam = defaultSeam(), logger = undefined) {
  const { root, viewer, booting } = start(content, seam, logger);
  const stats = await booting;
  await settle();
  return { root, viewer, stats };
}

/**
 * Build a viewer and START its boot without awaiting it.
 *
 * THE MID-FLIGHT CASES NEED THIS AND NOTHING ELSE DOES. `boot()` resolves only once every
 * module has, so a `loading` assertion made after it has resolved is an assertion about a
 * state that is over. The caller polls for the state it wants, asserts, then releases the
 * gate and awaits the returned promise.
 *
 * @param {object} content
 * @param {(url: string) => Promise<string>} seam
 * @returns {{root: HTMLElement, viewer: any, booting: Promise<any>}}
 */
function start(content, seam, logger = { error: () => {}, warn: () => {}, info: () => {} }) {
  const root = document.createElement('div');
  document.body.append(root);
  mounted.push(root);

  const viewer = createViewer({
    origins: { primary: ORIGIN_BASE },
    root,
    content,
    logger,
    resolveModule: seam,
  });
  built.push(viewer);

  return { root, viewer, booting: viewer.boot() };
}

/**
 * Poll until `condition` holds, or fail loudly rather than time out silently.
 *
 * @param {() => boolean} condition
 * @param {string} what Named in the failure, so a hang says which state never arrived.
 * @returns {Promise<void>}
 */
async function until(condition, what) {
  for (let turn = 0; turn < 200; turn += 1) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`the page never reached: ${what}`);
}

/**
 * Let every connect and every render it schedules land.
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

/**
 * The context table as a plain map from `widgetId` to the whole entry.
 *
 * KEYED BY WHAT THE TABLE HOLDS RATHER THAN BY WHAT THE TEST EXPECTS. If the viewer
 * attributed both children to their parent, this map would have THREE keys rather than four
 * and the assertion that it has four is the first thing that fails — before any comparison of
 * a `parent` or a `position`, and with a message that says so.
 *
 * @param {any} viewer
 * @returns {Map<string, any>}
 */
const contextByWidgetId = (viewer) =>
  new Map(viewer.internals.contextTable.all().map(({ context }) => [context.widgetId, context]));

beforeEach(() => {
  fixtureCounter += 1;
});

afterEach(() => {
  while (built.length > 0) built.pop().destroy();
  while (mounted.length > 0) mounted.pop().remove();
});

describe('container-child-attributed-to-itself', () => {
  it('container-child-attributed-to-itself registers each child under its OWN widgetId', async () => {
    const { viewer, stats } = await boot(page());

    expect(stats.mounted).toBe(4);

    const table = viewer.internals.contextTable;

    // FOUR ENTRIES FOR FOUR WIDGETS. Under the first-match attribution both children resolve
    // to the container's box, `register` is called three times with the SAME `widgetId`, and
    // this count is 4 only because the table is keyed by ELEMENT — so the count alone would
    // not catch it. The identity comparison below is what does.
    expect(table.size()).toBe(4);

    const byId = contextByWidgetId(viewer);
    expect([...byId.keys()].sort()).toEqual(['assembly', 'child-alpha', 'child-beta', 'lead']);

    // THE COUNTERFACTUAL, STATED AS AN ASSERTION RATHER THAN AS A COMMENT. The container's
    // identity is a fourth distinct string, so an entry that carried it instead of the
    // child's own would show up here rather than coincide with the right answer.
    expect(byId.get('child-alpha').widgetId).toBe('child-alpha');
    expect(byId.get('child-beta').widgetId).toBe('child-beta');
    expect(byId.get('child-alpha').widgetId).not.toBe('assembly');
    expect(byId.get('child-beta').widgetId).not.toBe('assembly');

    // And all four name ONE content instance. The state key is the pair
    // (contentInstanceId, widgetId), so a child reached by a different route and given a
    // different instance would read and write in a slot no other widget on the page shares —
    // a data-loss defect with no error in it, exactly like the attribution one above.
    const instances = new Set([...byId.values()].map((context) => context.contentInstanceId));
    expect(instances.size).toBe(1);
    expect(typeof [...instances][0]).toBe('string');
  });

  it('container-child-attributed-to-itself gives each child the container as its parent, and top-level widgets null', async () => {
    const { viewer } = await boot(page());
    const byId = contextByWidgetId(viewer);

    // BOTH DIRECTIONS IN ONE PAGE. Two entries answer `null` and two answer a string, so
    // neither answer is what this table always says — which is what an assertion about
    // `parent` needs in order to mean anything at all.
    expect(byId.get('lead').parent).toBeNull();
    expect(byId.get('assembly').parent).toBeNull();
    expect(byId.get('child-alpha').parent).toBe('assembly');
    expect(byId.get('child-beta').parent).toBe('assembly');

    // `null` AND NOT `undefined`, on `context.js`'s own `title` reasoning: an omitted key is
    // indistinguishable from a key nobody got round to setting, and a `null` is a value
    // somebody wrote down. A consumer testing `'parent' in context` must get `true` for a
    // top-level widget.
    expect('parent' in byId.get('lead')).toBe(true);
    expect(byId.get('lead').parent).not.toBeUndefined();
  });

  it('container-child-attributed-to-itself positions a child within its parent and not within the page', async () => {
    const { viewer } = await boot(page());
    const byId = contextByWidgetId(viewer);

    // THE PAGE'S OWN ORDER, WHICH IS THE READING THAT DID NOT CHANGE. `lead` is the first
    // thing on the page and the container is the second.
    expect(byId.get('lead').position).toBe(0);
    expect(byId.get('assembly').position).toBe(1);

    // THE CHILDREN'S, WHICH IS THE READING D-18 CHANGED. `child-beta` is the SECOND child of
    // its parent and the FOURTH entry of the envelope — 1 against 3. A viewer that had kept
    // the page-wide reading would answer 3 here, and a viewer that had confused the two would
    // answer 2 for `child-alpha` rather than 0. Both are visible.
    expect(byId.get('child-alpha').position).toBe(0);
    expect(byId.get('child-beta').position).toBe(1);
    expect(byId.get('child-beta').position).not.toBe(3);
    expect(byId.get('child-alpha').position).not.toBe(2);

    // AND THE TWO READINGS ARE GENUINELY DIFFERENT ON THIS PAGE, asserted rather than left
    // true by construction. A fixture whose container came first would make `child-alpha`'s
    // two readings both read 0, and every case above would agree with a viewer that had
    // implemented either. Read off `AUTHORED_ORDER`, which is the array `page()` builds.
    expect(AUTHORED_ORDER.indexOf('child-alpha')).toBe(2);
    expect(AUTHORED_ORDER.indexOf('child-beta')).toBe(3);
    expect(AUTHORED_ORDER.indexOf('child-alpha')).not.toBe(byId.get('child-alpha').position);
    expect(AUTHORED_ORDER.indexOf('child-beta')).not.toBe(byId.get('child-beta').position);
  });

  it('container-child-attributed-to-itself keeps hidden and slotted children in the register the host walks', async () => {
    const { viewer } = await boot(page());

    // `contextTable.all()` IS THE REGISTER THE RE-PUSH LOOP WALKS. A slotted child is still an
    // element this viewer owns — D-15 puts every child in the tree from mount precisely so
    // that each of them can report, be gated and sit in a denominator — so a register that
    // held only the top-level widgets would stop delivering `contentLanguage`,
    // `reducedMotion` and `contrast` to two of the four widgets on this page, and would do it
    // silently.
    const all = viewer.internals.contextTable.all();
    expect(all).toHaveLength(4);
    expect(all.map(({ context }) => context.widgetId)).toContain('child-alpha');
    expect(all.map(({ context }) => context.widgetId)).toContain('child-beta');

    // Every row holds a real element, so the walk has something to write a property onto.
    for (const { element } of all) {
      expect(element).toBeInstanceOf(HTMLElement);
      expect(element.isConnected).toBe(true);
    }
  });

  it('container-child-attributed-to-itself ignores a context a widget supplies through the handshake', async () => {
    const { root, viewer } = await boot(page(FORGING_PATH));
    const byId = contextByWidgetId(viewer);

    // ANTI-VACUITY FIRST: the forgery was attempted, and the handshake it was attached to was
    // answered. Without this, "the table holds the derived values" is equally well explained
    // by a widget that never wrote anything and by a host that never listened.
    const forger = [...stackOf(root).querySelectorAll('[data-upgraded="leaf"]')].find(
      (element) => /** @type {any} */ (element).forged !== undefined,
    );
    expect(forger).toBeDefined();
    expect(/** @type {any} */ (forger).discovered.answered).toBe(true);
    expect(/** @type {any} */ (forger).forged).toEqual({
      widgetId: 'forged-identity',
      parent: 'forged-parent',
      position: 99,
    });

    // AND THE TABLE HOLDS WHAT THE VIEWER DERIVED. Not one of the three forged values reached
    // it, and the three derived ones are exactly what an honest child in that slot would have
    // been given — which is `context.js`'s "the guarantee is an absence, not a check"
    // expressed as a behaviour: there is no parameter on `register` for a widget to reach, so
    // there is nothing here that had to notice the forgery in order to refuse it.
    expect(byId.has('forged-identity')).toBe(false);
    expect(byId.get('child-beta')).toEqual({
      contentInstanceId: byId.get('child-beta').contentInstanceId,
      widgetId: 'child-beta',
      title: null,
      parent: 'assembly',
      position: 1,
    });

    // No entry anywhere on the page took the forged parent or the forged position either.
    for (const context of byId.values()) {
      expect(context.parent).not.toBe('forged-parent');
      expect(context.position).not.toBe(99);
    }

    // THE OTHER DIRECTION FOR THE SAME CLAIM. The other three widgets are unaffected, so the
    // forgery did not merely fail to be adopted — it failed to disturb anything.
    expect(byId.get('lead').parent).toBeNull();
    expect(byId.get('assembly').parent).toBeNull();
    expect(byId.get('child-alpha').parent).toBe('assembly');
    expect(byId.get('child-alpha').position).toBe(0);
  });

  it("container receives each slot's at when the entry carries it (ENVELOPE-044)", async () => {
    const pushedSlots = async (content) => {
      const { root } = await boot(content);
      const element = [...stackOf(root).querySelectorAll('*')].find((candidate) =>
        Array.isArray(/** @type {any} */ (candidate).slots),
      );
      return /** @type {any} */ (element).slots;
    };

    const timed = page();
    timed.widgets[1].slots[0].at = 0;
    timed.widgets[1].slots[1].at = 90;
    expect(await pushedSlots(timed)).toEqual([
      { slotId: 'intro', label: 'Warm up', at: 0 },
      { slotId: 'finale', label: 'The real question', at: 90 },
    ]);

    // An untimed slot carries no `at` key at all, rather than one that is undefined.
    const untimed = await pushedSlots(page());
    expect(untimed.map((slot) => Object.hasOwn(slot, 'at'))).toEqual([false, false]);
    expect(Object.isFrozen(untimed[0])).toBe(true);
  });

  it('container-child-attributed-to-itself mounts each child in its own box, inside the slot the host assigned', async () => {
    const { root } = await boot(page());

    // The mount surface, which is the second thing the tracer was written to settle. UI-SPEC
    // E1 requires a child's loading skeleton and its integrity-failure notice to render at the
    // child's own mount point INSIDE the slot, and `createMountPoint` renders both into its
    // own `container` — so the box has to be the thing carrying the slot, and it has to be per
    // child. Two children sharing one mount point would have one `clear()` erase the other.
    const boxes = [...stackOf(root).querySelectorAll('.wn-mount')];

    // Three: the lead's, the container's, and one per child. The children's are NOT direct
    // children of the root, which is why `stackOf(root).querySelectorAll(':scope > .wn-mount')` — the
    // walk that fills the viewer's `boxes` map for the top level — sees only two.
    expect(boxes).toHaveLength(4);
    expect(stackOf(root).querySelectorAll(':scope > .wn-mount')).toHaveLength(2);

    const slotted = boxes.filter((box) => box.hasAttribute('slot'));
    expect(slotted.map((box) => box.getAttribute('slot'))).toEqual(['intro', 'finale']);

    // Each slotted box holds exactly one element and it is the child, and each is in the
    // LIGHT DOM of the container element rather than in its shadow root — which is what
    // leaves the container with no code that could have put it there.
    for (const box of slotted) {
      expect(box.children).toHaveLength(1);
      expect(box.firstElementChild.dataset.upgraded).toBe('leaf');
      expect(box.parentElement.renderRoot).toBeDefined();
    }
  });
});

// ── THE MOUNT SURFACE A CONTAINER'S CHILDREN INHERIT FROM THE VIEWER ──
//
// UI-SPEC E1's three rows — `loading`, `error`, `partial` — and SL-3. Every one of them is a
// claim about WHERE something renders, so every assertion below is a CONTAINMENT
// relationship in the composed tree: the box a node sits in, the slot that box is assigned
// to, the `.step` that slot lives in. A document-wide `querySelector('.wn-mount__notice')`
// would pass on a refusal rendered at the top of the page, at the bottom of it, or in the
// wrong container — which is the failure these rows exist to prevent.
//
// `assignedSlot` is the load-bearing part. A child's mount box is a LIGHT-DOM node of the
// container element carrying `slot="…"`; the browser assigns it to the `<slot name="…">` in
// the container's shadow root, and reading that assignment back is the only way to say "in
// the slot" that a class name in the right place cannot fake.

/**
 * The container element on a booted page, and the ordered slot names it renders.
 *
 * @param {HTMLElement} root
 * @returns {{element: any, steps: Element[], slotNames: Array<string | null>}}
 */
function containerChrome(root) {
  const element = [...stackOf(root).querySelectorAll('*')].find(
    (candidate) => /** @type {any} */ (candidate).renderRoot !== undefined,
  );
  const steps = [...element.renderRoot.querySelectorAll('.step')];
  return {
    element,
    steps,
    slotNames: steps.map((step) => step.querySelector('slot')?.getAttribute('name') ?? null),
  };
}

/**
 * A page whose container contradicts itself: it claims its own widgetId.
 *
 * ONE HEALTHY TOP-LEVEL WIDGET ON EITHER SIDE OF IT, which is what makes the M-3 assertion
 * mean anything. A page with the refused container last would agree with a viewer that
 * stopped rendering at the first refusal.
 *
 * @returns {object}
 */
const contradictoryPage = () => {
  fixtureCounter += 1;
  return {
    schemaVersion: 1,
    contentInstanceId: `instance-${fixtureCounter}`,
    widgets: [
      entry('lead', LEAF_PATH),
      entry('assembly', CONTAINER_PATH, {
        slots: [{ slotId: 'intro', childWidgetId: 'assembly', label: 'Warm up' }],
        aggregationPolicy: 'mean',
        unattemptedChildPolicy: 'exclude-from-denominator',
      }),
      entry('trailer', LEAF_PATH),
    ],
  };
};

describe('container-structural-refusal-surface', () => {
  it('container-structural-refusal-surface renders a child’s skeleton at the child’s own place inside the slot', async () => {
    const seam = gatedSeam(GATED_PATH);
    const { root, booting } = start(page(GATED_PATH), seam.resolve);

    await until(
      () => stackOf(root).querySelectorAll('.wn-mount[slot] .wn-mount__skeleton').length > 0,
      'a slotted child showing the M-1 skeleton',
    );

    // ── ONE SKELETON, AND IT IS THE GATED CHILD'S ──
    const skeletons = [...stackOf(root).querySelectorAll('.wn-mount__skeleton')];
    expect(skeletons).toHaveLength(1);

    const skeleton = skeletons[0];
    const box = skeleton.closest('.wn-mount');

    // CONTAINMENT 1: the skeleton is inside the child's OWN mount box, and that box is
    // assigned to the container's `finale` slot, which lives in a `.step` of the container's
    // own chrome. Not at the top of the container, not at the page level.
    expect(box.contains(skeleton)).toBe(true);
    expect(box.getAttribute('slot')).toBe('finale');
    expect(box.assignedSlot).not.toBeNull();
    expect(box.assignedSlot.getAttribute('name')).toBe('finale');
    expect(box.assignedSlot.closest('.step')).not.toBeNull();

    // `aria-busy` IS ON THAT BOX AND NOWHERE ELSE (M-1).
    expect(box.getAttribute('aria-busy')).toBe('true');

    const { element: containerElement } = containerChrome(root);
    expect(containerElement.hasAttribute('aria-busy')).toBe(false);
    expect(containerElement.closest('.wn-mount').hasAttribute('aria-busy')).toBe(false);
    expect([...stackOf(root).querySelectorAll('[aria-busy="true"]')]).toEqual([box]);

    // CONTAINMENT 2: the container adds no loading state of its own. Every skeleton found
    // anywhere beneath the container element belongs to a slotted child's box, and the
    // container's shadow root — the only DOM the container itself writes — has none. A
    // container that waited for all its children before rendering would make its first paint
    // the slowest child's.
    for (const inside of containerElement.querySelectorAll('.wn-mount__skeleton')) {
      expect(inside.closest('.wn-mount').hasAttribute('slot')).toBe(true);
    }
    expect(containerElement.renderRoot.querySelector('.wn-mount__skeleton')).toBeNull();
    expect(containerElement.renderRoot.querySelector('[aria-busy]')).toBeNull();

    // The other child is already mounted, so the page is genuinely mid-flight rather than
    // uniformly unresolved — which is what makes "at the child's own place" a distinction.
    expect(stackOf(root).querySelectorAll('[data-upgraded="leaf"]').length).toBeGreaterThan(0);

    seam.release();
    await booting;
    await settle();

    // And the skeleton is replaced by the child, in the same box, still in the same slot.
    expect(stackOf(root).querySelectorAll('.wn-mount__skeleton')).toHaveLength(0);
    expect(box.firstElementChild.dataset.upgraded).toBe('leaf');
    expect(box.assignedSlot.getAttribute('name')).toBe('finale');
  });

  it('container-structural-refusal-surface renders a failed child’s notice at the child’s own place, without renumbering', async () => {
    // THE HEALTHY CASE FIRST, so the numbering claim has two numbers to compare rather than
    // one number and an expectation.
    const { root: healthyRoot } = await boot(page());
    const healthy = containerChrome(healthyRoot);

    const { root, stats } = await boot(page(BROKEN_PATH), failingSeam(BROKEN_PATH));
    const broken = containerChrome(root);

    // ── THE NUMBERING, STATED AS BOTH NUMBERS ──
    //
    // Renumbering would make a step number depend on what happened to load, so two learners
    // on the same content would be given different numbers for the same question. The step
    // count and the ordered slot names are fixed at mount and are identical in the two pages.
    expect(healthy.steps).toHaveLength(2);
    expect(broken.steps).toHaveLength(2);
    expect(healthy.slotNames).toEqual(['intro', 'finale']);
    expect(broken.slotNames).toEqual(['intro', 'finale']);
    expect(broken.slotNames).toEqual(healthy.slotNames);

    // ── CONTAINMENT: THE NOTICE IS IN THE FAILED CHILD'S OWN BOX, IN ITS OWN SLOT ──
    const notices = [...stackOf(root).querySelectorAll('.wn-mount__notice')];
    expect(notices).toHaveLength(1);

    const failedBox = notices[0].closest('.wn-mount');
    expect(failedBox.contains(notices[0])).toBe(true);
    expect(failedBox.getAttribute('slot')).toBe('finale');
    expect(failedBox.assignedSlot.getAttribute('name')).toBe('finale');
    expect(failedBox.assignedSlot.closest('.step')).not.toBeNull();

    // M-2's copy, not CW-8's: a child whose bytes did not verify is a packaging fault and the
    // sentence says so. The structural copy would be the wrong sentence for it.
    expect(notices[0].querySelector('.wn-mount__notice-heading').textContent).toBe(
      VIEWER_CHROME_EN['viewer/mount/error/heading'],
    );

    // ── THE CONTAINER RENDERS NORMALLY AROUND IT ──
    //
    // Its own mount box holds the container element rather than a notice, and the healthy
    // sibling is mounted in its own slot. A container that had adopted its child's failure
    // would show the notice here instead.
    const containerBox = broken.element.closest('.wn-mount');
    expect(containerBox.hasAttribute('slot')).toBe(false);
    expect(containerBox.querySelector(':scope > .wn-mount__notice')).toBeNull();
    expect(containerBox.firstElementChild).toBe(broken.element);

    const healthyChildBox = [...stackOf(root).querySelectorAll('.wn-mount[slot="intro"]')][0];
    expect(healthyChildBox.firstElementChild.dataset.upgraded).toBe('leaf');
    expect(healthyChildBox.assignedSlot.getAttribute('name')).toBe('intro');

    // ── PARTIAL (UI-SPEC E1's `partial` ROW) ──
    //
    // Every step renders, one of them showing M-2, and NEITHER the container NOR the page
    // shows an aggregate-level error: exactly one notice exists on the whole page and it is
    // the child's.
    expect(stats.widgets).toBe(4);
    expect(stats.mounted).toBe(3);
    expect(stats.refused).toBe(1);

    // THE STACK STATE IS `ready`, NOT `partial`, AND THAT IS SL-3 RATHER THAN A GAP.
    // `stats.state` is the TOP-LEVEL stack's, and both top-level entries — the lead and the
    // container — mounted. SL-3 says a child that failed integrity keeps its step and the
    // container renders normally around it, so a refused child is a fact about that step
    // rather than about the page; the partiality is reported through `mounted` and `refused`,
    // which are counted over every mount point including the children's.
    expect(stats.state).toBe('ready');

    // THE COUNTERFACTUAL, so the line above is a statement about WHERE the failure was
    // rather than about a viewer that says `ready` whatever happens. A TOP-LEVEL widget
    // failing on the same page does move the page-level state.
    const { stats: topLevelFailure } = await boot(
      {
        schemaVersion: 1,
        contentInstanceId: `instance-top-${fixtureCounter}`,
        widgets: [entry('lead', LEAF_PATH), entry('broken', BROKEN_PATH)],
      },
      failingSeam(BROKEN_PATH),
    );
    expect(topLevelFailure.state).toBe('partial');
  });

  it('container-structural-refusal-surface renders CW-8 at the refused container’s own mount point', async () => {
    const { root, stats } = await boot(contradictoryPage());

    // THE REST OF THE PAGE MOUNTED (M-3). Two healthy widgets, one on either side of the
    // refused container, and the refusal cost exactly one of the three.
    expect(stats.widgets).toBe(3);
    expect(stats.mounted).toBe(2);
    expect(stats.refused).toBe(1);

    const boxes = [...stackOf(root).querySelectorAll(':scope > .wn-mount')];
    expect(boxes).toHaveLength(3);

    const [leadBox, refusedBox, trailerBox] = boxes;

    // CONTAINMENT: the notice is inside the MIDDLE box — the refused container's own place in
    // the flow — and there is exactly one on the page.
    expect(stackOf(root).querySelectorAll('.wn-mount__notice')).toHaveLength(1);
    const notice = refusedBox.querySelector('.wn-mount__notice');
    expect(notice).not.toBeNull();
    expect(refusedBox.contains(notice)).toBe(true);

    // CW-8'S COPY, RESOLVED THROUGH THE CATALOG RATHER THAN WRITTEN INTO THE VIEWER.
    expect(notice.querySelector('.wn-mount__notice-heading').textContent).toBe(
      VIEWER_CHROME_EN[CONTAINER_STRUCTURE_NOTICE.headingKey],
    );
    expect(notice.querySelector('.wn-mount__notice-body').textContent).toBe(
      VIEWER_CHROME_EN[CONTAINER_STRUCTURE_NOTICE.bodyKey],
    );

    // AND IT IS NOT M-2'S SENTENCE, which is the assertion that would fail if the refusal had
    // fallen through to the integrity copy — a sentence naming a pinned URL and telling the
    // learner to have a widget reinstalled, for a widget that is installed and fine.
    expect(notice.textContent).not.toContain(VIEWER_CHROME_EN['viewer/mount/error/heading']);
    expect(notice.textContent).not.toContain(ORIGIN_BASE);

    // CONTAINMENT: the refused container renders NO CHROME OF ITS OWN. A container that was
    // never mounted has none — no element, no shadow root, no steps, no slots — so its box
    // holds the notice and nothing else.
    expect(refusedBox.children).toHaveLength(1);
    expect(refusedBox.firstElementChild).toBe(notice);
    expect(refusedBox.querySelector('[data-upgraded]')).toBeNull();
    expect(
      [...refusedBox.querySelectorAll('*')].some(
        (node) => /** @type {any} */ (node).renderRoot !== undefined,
      ),
    ).toBe(false);

    // CONTAINMENT: the widgets either side each hold their own mounted leaf, in their own
    // boxes, unaffected.
    expect(leadBox.firstElementChild.dataset.upgraded).toBe('leaf');
    expect(trailerBox.firstElementChild.dataset.upgraded).toBe('leaf');
    expect(leadBox.querySelector('.wn-mount__notice')).toBeNull();
    expect(trailerBox.querySelector('.wn-mount__notice')).toBeNull();
  });

  it('container-structural-refusal-surface falls back to M-2 when a refusal names a key the catalog lacks', async () => {
    // THE BRANCH THAT KEEPS A RAW KEY OFF A LEARNER'S SCREEN. `noticeCopyFor` honours an
    // error's `noticeCopy` only when BOTH keys are own keys of the strings table in hand, so
    // a refusal naming a key this deployment's catalog does not carry renders the surface
    // that is always populated instead. Driven directly, because provoking it through a real
    // envelope would mean shipping a viewer with a broken catalog.
    const box = document.createElement('div');
    document.body.append(box);
    mounted.push(box);

    const point = createMountPoint({
      container: box,
      ref: {
        widgetId: 'x',
        configVersion: 1,
        module: { url: `${ORIGIN_BASE}x.js`, integrity: 'sha256-x' },
      },
      resolve: () => {
        const error = new Error('refused');
        /** @type {any} */ (error).noticeCopy = {
          headingKey: 'viewer/mount/nowhere/heading',
          bodyKey: 'viewer/mount/nowhere/body',
        };
        return Promise.reject(error);
      },
    });

    expect(await point.mount()).toBe('error');

    const heading = box.querySelector('.wn-mount__notice-heading').textContent;
    expect(heading).toBe(VIEWER_CHROME_EN['viewer/mount/error/heading']);
    expect(heading).not.toContain('viewer/mount/nowhere');

    // ANTI-VACUITY: the same seam naming keys the catalog DOES carry renders those instead,
    // so the fallback above is about the missing keys rather than about the honouring branch
    // never firing at all.
    const second = document.createElement('div');
    document.body.append(second);
    mounted.push(second);

    const honoured = createMountPoint({
      container: second,
      ref: {
        widgetId: 'y',
        configVersion: 1,
        module: { url: `${ORIGIN_BASE}y.js`, integrity: 'sha256-y' },
      },
      resolve: () => {
        const error = new Error('refused');
        /** @type {any} */ (error).noticeCopy = CONTAINER_STRUCTURE_NOTICE;
        return Promise.reject(error);
      },
    });

    expect(await honoured.mount()).toBe('error');
    expect(second.querySelector('.wn-mount__notice-heading').textContent).toBe(
      VIEWER_CHROME_EN[CONTAINER_STRUCTURE_NOTICE.headingKey],
    );
  });
});

// ── NESTED CONTAINERS (CONTAINER-032) ──

const box = (widgetId, path, slots) =>
  entry(widgetId, path, {
    slots: slots.map(([slotId, childWidgetId]) => ({ slotId, childWidgetId, label: slotId })),
    aggregationPolicy: 'mean',
    unattemptedChildPolicy: 'exclude-from-denominator',
  });

const nestedPage = (innerPath = CONTAINER_PATH) => {
  fixtureCounter += 1;
  return {
    schemaVersion: 1,
    contentInstanceId: `instance-${fixtureCounter}`,
    widgets: [
      box('outer', CONTAINER_PATH, [
        ['step-1', 'inner'],
        ['step-2', 'last'],
      ]),
      box('inner', innerPath, [
        ['inner-1', 'deep-a'],
        ['inner-2', 'deep-b'],
      ]),
      entry('last', LEAF_PATH),
      entry('deep-a', LEAF_PATH),
      entry('deep-b', LEAF_PATH),
    ],
  };
};

describe('nested containers', () => {
  it('a container in a slot mounts and receives its own children', async () => {
    const { viewer, stats } = await boot(nestedPage());

    expect(stats.mounted).toBe(5);
    const byId = contextByWidgetId(viewer);
    expect(byId.get('inner').parent).toBe('outer');
    expect(byId.get('deep-a').parent).toBe('inner');
    expect(byId.get('deep-b').parent).toBe('inner');
    expect(byId.get('deep-b').position).toBe(1);

    const innerElement = viewer.internals.contextTable
      .all()
      .find(({ context }) => context.widgetId === 'inner').element;
    const slotted = [...innerElement.children].filter((node) => node.hasAttribute('slot'));
    expect(slotted.map((node) => node.getAttribute('slot'))).toEqual(['inner-1', 'inner-2']);
    for (const node of slotted) expect(node.firstElementChild.dataset.upgraded).toBe('leaf');
  });

  it('a middle container that fails integrity leaves its children unmounted and the page rendered', async () => {
    const { viewer } = await boot(nestedPage(BROKEN_PATH), failingSeam(BROKEN_PATH));

    const ids = [...contextByWidgetId(viewer).keys()].sort();
    expect(ids).toEqual(['last', 'outer']);
  });

  it('three containers deep is within CONTAINER-003 and logs nothing', async () => {
    fixtureCounter += 1;
    const warnings = [];
    const logger = { error: () => {}, info: () => {}, warn: (m) => warnings.push(String(m)) };
    const three = {
      schemaVersion: 1,
      contentInstanceId: `instance-${fixtureCounter}`,
      widgets: [
        box('d1', CONTAINER_PATH, [['s', 'd2']]),
        box('d2', CONTAINER_PATH, [['s', 'd3']]),
        box('d3', CONTAINER_PATH, [['s', 'q']]),
        entry('q', LEAF_PATH),
      ],
    };
    const { stats } = await boot(three, defaultSeam(), logger);

    expect(stats.mounted).toBe(4);
    expect(warnings.filter((m) => m.includes('CONTAINER-003'))).toEqual([]);
  });

  it('past depth three the viewer logs one author diagnostic and still renders', async () => {
    fixtureCounter += 1;
    const warnings = [];
    const logger = { error: () => {}, info: () => {}, warn: (m) => warnings.push(String(m)) };
    const deep = {
      schemaVersion: 1,
      contentInstanceId: `instance-${fixtureCounter}`,
      widgets: [
        box('d1', CONTAINER_PATH, [['s', 'd2']]),
        box('d2', CONTAINER_PATH, [['s', 'd3']]),
        box('d3', CONTAINER_PATH, [['s', 'd4']]),
        box('d4', CONTAINER_PATH, [['s', 'q']]),
        entry('q', LEAF_PATH),
      ],
    };
    const { stats } = await boot(deep, defaultSeam(), logger);

    expect(stats.mounted).toBe(5);
    const depthWarnings = warnings.filter((m) => m.includes('CONTAINER-003'));
    expect(depthWarnings).toHaveLength(1);
  });

  it('a viewer destroyed while deep content is still mounting logs no depth diagnostic', async () => {
    fixtureCounter += 1;
    const warnings = [];
    const logger = { error: () => {}, info: () => {}, warn: (m) => warnings.push(String(m)) };
    const deep = {
      schemaVersion: 1,
      contentInstanceId: `instance-${fixtureCounter}`,
      widgets: [
        box('d1', CONTAINER_PATH, [['s', 'd2']]),
        box('d2', CONTAINER_PATH, [['s', 'd3']]),
        box('d3', CONTAINER_PATH, [['s', 'd4']]),
        box('d4', CONTAINER_PATH, [['s', 'q']]),
        entry('q', GATED_PATH),
      ],
    };
    const seam = gatedSeam(GATED_PATH);
    const { viewer, booting } = start(deep, seam.resolve, logger);
    await settle(3);

    viewer.destroy();
    seam.release();
    await booting.catch(() => {});
    await settle();

    expect(warnings.filter((m) => m.includes('CONTAINER-003'))).toEqual([]);
  });

  it("answering a grandchild moves the outer container's score without a reload", async () => {
    const { viewer } = await boot(nestedPage());
    const element = (id) =>
      viewer.internals.contextTable.all().find(({ context }) => context.widgetId === id).element;
    const score = (id, value) =>
      element(id).services.recordEvent({
        verb: 'result.scored',
        payload: { score: value, complete: true },
      });

    score('deep-a', 1);
    await settle(3);
    expect(element('inner').aggregate).toEqual({ state: 'scored', value: 1 });
    expect(element('outer').aggregate).toEqual({ state: 'scored', value: 1 });

    score('deep-b', 0);
    score('last', 1);
    await settle(3);
    expect(element('inner').aggregate).toEqual({ state: 'scored', value: 0.5 });
    expect(element('outer').aggregate).toEqual({ state: 'scored', value: 0.75 });
  });

  it('an outer container that refuses its aggregate costs the containers below it nothing', async () => {
    const errors = [];
    const logger = { error: (m) => errors.push(String(m)), info: () => {}, warn: () => {} };
    const { viewer } = await boot(nestedPage(), defaultSeam(), logger);
    const element = (id) =>
      viewer.internals.contextTable.all().find(({ context }) => context.widgetId === id).element;
    Object.defineProperty(element('outer'), 'aggregate', {
      configurable: true,
      set() {
        throw new Error('a third-party container refused its aggregate');
      },
    });

    expect(() =>
      element('deep-a').services.recordEvent({
        verb: 'result.scored',
        payload: { score: 1, complete: true },
      }),
    ).not.toThrow();
    await settle(3);
    expect(element('inner').aggregate).toEqual({ state: 'scored', value: 1 });
    expect(errors.some((m) => m.includes('refused its aggregate'))).toBe(true);
  });
});
