// The page the Container's browser files are asserted on: a real viewer, a real container,
// and two hand-written stub leaves in its slots.
//
// ── THE HOST IS BUILT HERE RATHER THAN IMPORTED FROM THE CONFORMANCE SUITE ──
//
// That is the boundary rule `widgets/ordering/test/browser/fixture.js` states and it holds
// unchanged: the conformance suite is the artifact a third party runs against a widget they
// wrote with no file of ours in their project, so a widget test that reached into it would
// be asserting the widget against the grader's internals, and the grader would stop being
// independent of the thing it grades. Nothing under `packages/conformance` is imported here.
//
// ── AND THE HOST IS THE REAL VIEWER, WHICH IS WHERE THIS FIXTURE DEPARTS FROM ITS FIVE
// ── PREDECESSORS. THE REASON IS WHAT THE CONTAINER IS ──
//
// Every earlier widget's fixture builds a four-service recording object and calls it the
// host, because what those widgets need from a host is four functions and the claim under
// test is entirely the widget's. A container's claim is not. `CONTAINER-004` puts child
// instantiation on the host, `CONTAINER-009` and `CONTAINER-010` put the arithmetic there,
// and the container's whole visible behaviour — slots that hold children it did not create,
// a number it did not compute — is a statement about what the host did. A recording object
// that assigned the slots and computed the mean ITSELF would be a fixture asserting the
// fixture: every layer the claim actually rests on (`container-plan.js`, `aggregate.js`, the
// mount path, the context table) would be exercised by nothing, and the test would go green
// against a viewer that does none of it.
//
// So this file constructs a real `createViewer` and drives it with real content. The import
// is BY RELATIVE PATH and creates no package edge, on the precedent
// `packages/viewer/test/browser/end-to-end.test.js` already set in the other direction when
// it reached for `widgets/mcq/src/index.js`: a test file reading a sibling package's source
// is not a dependency in the shipped graph, and `pnpm gate:boundary-depcruise` sees the two
// the same way.
//
// ── ONE THING IS NOT REAL, AND IT IS THE SAME ONE THE VIEWER'S OWN END-TO-END FILE NAMES ──
//
// The modules are mounted through the viewer's `resolveModule` seam rather than through a
// verified blob import. The reason is mechanical rather than a matter of taste: this module
// EXTERNALISES `lit` and `@webnubs/widget-base`, a blob-imported module resolves a bare
// specifier only through a top-level import map entry, and a test runner's page has no
// import map. Everything downstream of the seam is the real thing — the origin table, the
// carried failure, the mount point's five states, the discovery answer, the context table,
// the aggregate ledger and the property push.

import { createViewer } from '../../../../packages/viewer/src/index.js';
import { WidgetClass } from '../../src/index.js';

/** The event a widget dispatches to find a host (CHANNEL-001, STANDALONE-003). */
const HOST_EVENT_TYPE = 'webnubs:host';

/** Registered element names are permanent, so every mount gets its own. */
let fixtureCounter = 0;

/** Nodes this file put in the document, removed by {@link teardown}. */
const mounted = [];

/** Viewers this file built, destroyed by {@link teardown}. */
const built = [];

/**
 * A leaf widget written the way a third party would write one: by hand, importing nothing,
 * against the specification rather than against this repository.
 *
 * IT CARRIES NO REFERENCE TO ITS PARENT, ITS POSITION OR ITS CONTAINER, which is
 * TELEMETRY-020 held to on the widget's side. The host derives all three, and the child in
 * this fixture has no way to tell anybody where it is even if it wanted to — which is what
 * makes the attribution assertions about the HOST rather than about a cooperative widget.
 *
 * `score` IS THE ONLY THING IT DOES. One `result.scored` event with a normalised score, on
 * the shape `05-telemetry.md` fixes, emitted through the granted service.
 */
class StubLeaf extends HTMLElement {
  connectedCallback() {
    this.dataset.upgraded = 'leaf';

    const detail = { version: null, connect: null };
    this.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));

    this.discovered = { version: detail.version, answered: typeof detail.connect === 'function' };
    if (typeof detail.connect === 'function') {
      this.services = detail.connect({ capabilities: ['recordEvent'], widgetName: 'stub-leaf' });
    }
  }

  /**
   * Report a scored result, as a child of a container does.
   *
   * @param {number} score On the unit interval.
   * @param {boolean} [complete]
   * @returns {void}
   */
  score(score, complete = true) {
    this.services.recordEvent({ verb: 'result.scored', payload: { score, complete } });
  }

  /**
   * Report an UNSCORED result (TELEMETRY-036).
   *
   * Here so that CONTAINER-013's trigger set can be asserted as a set rather than as one
   * member of it: a ledger that recomputed on any recorded event would pass every assertion
   * about `result.scored` and would still be wrong.
   *
   * ── THE QUESTION THIS METHOD WAS BUILT TO HOLD OPEN HAS BEEN ANSWERED ──
   *
   * A minor of `09-container.md` amended CONTAINER-013 to name both result verbs and added
   * §4.4's CONTAINER-031, which excludes a child that emitted this event from its container's
   * aggregate under every policy. So this method now drives a REQUIREMENT rather than pinning
   * today's behaviour against a pending decision.
   *
   * ── THE PAYLOAD IS DELIBERATELY NOT EMPTY, AND TELEMETRY-036 SAYS IT SHOULD BE ──
   *
   * That requirement's target is the WIDGET, and this fixture is a stand-in for a widget, so a
   * strict reading makes this leaf non-conformant. It is left as it is on purpose: the host
   * reads nothing out of this payload, and a fixture carrying a field the host must ignore is
   * the cheapest standing proof that it does ignore it. A fixture that matched the requirement
   * exactly could not tell a host that reads the payload from one that does not.
   *
   * @returns {void}
   */
  unscored() {
    this.services.recordEvent({ verb: 'result.unscored', payload: { reason: 'not-applicable' } });
  }
}

/**
 * A leaf that answers discovery with a context of its own invention.
 *
 * `context.js`'s guarantee is an ABSENCE — there is no parameter for a widget to reach — and
 * an absence is only assertable against something that tries. This one writes `widgetId`,
 * `parent` and `position` onto the discovery event's own detail before the host sees it, and
 * the host is expected to hold exactly what it derived.
 */
class ForgingLeaf extends StubLeaf {
  connectedCallback() {
    this.dataset.upgraded = 'leaf';

    const detail = {
      version: null,
      connect: null,
      widgetId: 'forged-widget-id',
      parent: 'forged-parent',
      position: 99,
      context: { widgetId: 'forged-widget-id', parent: 'forged-parent', position: 99 },
    };
    this.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));

    this.discovered = { version: detail.version, answered: typeof detail.connect === 'function' };
    if (typeof detail.connect === 'function') {
      this.services = detail.connect({
        capabilities: ['recordEvent'],
        widgetName: 'forging-leaf',
        widgetId: 'forged-widget-id',
        parent: 'forged-parent',
        position: 99,
      });
    }
  }
}

/**
 * A root node the viewer owns.
 *
 * @returns {HTMLElement}
 */
export function viewerRoot() {
  const root = document.createElement('div');
  document.body.append(root);
  mounted.push(root);
  return root;
}

/** A logger that keeps what it was told rather than printing it. */
export function recordingLogger() {
  /** @type {unknown[][]} */
  const errors = [];
  return { errors, error: (...args) => errors.push(args), warn: () => {}, info: () => {} };
}

/**
 * The module seam: a pinned URL to a freshly registered tag name.
 *
 * THE URL IS THE CACHE KEY, exactly as the real registration cache's is, so two entries
 * naming one module produce ONE registration and two instances of it. A resolver that
 * defined per mount point would silently destroy that property, and it is the property the
 * whole widget line depends on.
 *
 * @param {Map<string, typeof HTMLElement>} classesByPath Path suffix to the class to
 *   register for it.
 * @returns {(url: string) => Promise<string>}
 */
export function moduleSeam(classesByPath) {
  /** @type {Map<string, string>} */
  const registered = new Map();

  return async (url) => {
    const known = registered.get(url);
    if (known !== undefined) return known;

    let elementClass;
    for (const [suffix, candidate] of classesByPath) {
      if (String(url).endsWith(suffix)) elementClass = candidate;
    }
    if (elementClass === undefined) {
      throw new Error(`fixture: nothing is published at ${String(url)}`);
    }

    fixtureCounter += 1;
    const tagName = `webnubs-container-case-${fixtureCounter}`;
    customElements.define(tagName, class extends elementClass {});
    registered.set(url, tagName);
    return tagName;
  };
}

/** The paths this fixture publishes at, and the classes behind them. */
export const CONTAINER_PATH = './container.js';
export const LEAF_PATH = './leaf.js';
export const FORGING_LEAF_PATH = './forging-leaf.js';

/** The origin every module reference in this fixture names. Configured, never authored. */
export const ORIGIN_BASE = 'https://cdn.example.test/';

/**
 * The default seam: the real container at one path and the stub leaf at the other.
 *
 * @returns {(url: string) => Promise<string>}
 */
export const defaultSeam = () =>
  moduleSeam(
    new Map([
      [CONTAINER_PATH.slice(1), WidgetClass],
      [LEAF_PATH.slice(1), StubLeaf],
      [FORGING_LEAF_PATH.slice(1), ForgingLeaf],
    ]),
  );

/**
 * One widget entry.
 *
 * @param {{widgetId: string, path: string}} options
 * @param {object} [extra] The container keys, when this entry is a container.
 * @returns {object}
 */
export const widgetEntry = ({ widgetId, path }, extra = {}) => ({
  widgetId,
  module: { origin: 'primary', path, integrity: `sha256-fixture-${widgetId}` },
  config: {},
  configVersion: 1,
  ...extra,
});

/**
 * A container with two children, and nothing else on the page.
 *
 * THE SLOT IDENTIFIERS ARE DELIBERATELY NOT THE CHILD IDENTIFIERS AND NOT NUMBERS EITHER.
 * `intro` is neither `child-alpha` nor `0`, so an assertion that passes cannot be passing
 * because the host happened to use the widget's identity or its index as a slot name.
 * ENVELOPE-031 makes `slotId` unique within the container's entry and `widgetId` unique
 * within the document; conflating them is the mistake the two identifiers exist to prevent.
 *
 * THE THREE IDENTIFIERS ARE ALSO PAIRWISE DISTINCT ACROSS THE WHOLE ENVELOPE — the container
 * is `assembly`, the children are `child-alpha` and `child-beta` — so an entry attributed to
 * the container rather than to itself fails loudly rather than coincidentally matching.
 *
 * @param {object} [overrides] Applied to the container's own entry.
 * @returns {object}
 */
export function containerEnvelope(overrides = {}) {
  fixtureCounter += 1;
  return {
    schemaVersion: 1,
    contentInstanceId: `instance-${fixtureCounter}`,
    widgets: [
      widgetEntry(
        { widgetId: 'assembly', path: CONTAINER_PATH },
        {
          slots: [
            { slotId: 'intro', childWidgetId: 'child-alpha', label: 'Warm up' },
            { slotId: 'finale', childWidgetId: 'child-beta', label: 'The real question' },
          ],
          aggregationPolicy: 'mean',
          unattemptedChildPolicy: 'exclude-from-denominator',
          ...overrides,
        },
      ),
      widgetEntry({ widgetId: 'child-alpha', path: LEAF_PATH }),
      widgetEntry({ widgetId: 'child-beta', path: LEAF_PATH }),
    ],
  };
}

/**
 * Build and boot a viewer over one envelope.
 *
 * @param {object} content
 * @param {{resolveModule?: (url: string) => Promise<string>}} [options]
 * @returns {Promise<{root: HTMLElement, viewer: object, stats: object, logger: object}>}
 */
export async function boot(content, { resolveModule = defaultSeam() } = {}) {
  const root = viewerRoot();
  const logger = recordingLogger();

  const viewer = createViewer({
    origins: { primary: ORIGIN_BASE },
    root,
    content,
    logger,
    resolveModule,
  });
  built.push(viewer);

  const stats = await viewer.boot();
  await settle();
  return { root, viewer, stats, logger };
}

/**
 * Let every connect, every state read, and every render they schedule land.
 *
 * A fixed number of turns rather than a wait on one promise, because several asynchronous
 * steps have to complete in order — the connect promise and the render each of them schedules
 * — and a test that awaited only the last one it knows about is a test that passes for a
 * while.
 *
 * @param {number} [turns]
 * @returns {Promise<void>}
 */
export async function settle(turns = 10) {
  for (let turn = 0; turn < turns; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const element of deepElements(document)) {
      const pending = /** @type {any} */ (element).updateComplete;
      if (pending !== undefined) await pending;
    }
  }
}

/** `Element.prototype.shadowRoot`'s own getter. */
const shadowRootOf = /** @type {() => ShadowRoot | null} */ (
  Object.getOwnPropertyDescriptor(Element.prototype, 'shadowRoot')?.get
);

/**
 * Every element in a tree, through every open shadow root. The viewer mounts inside its
 * own shadow root, so a walk of the light tree alone finds no widget.
 *
 * @param {Document | ShadowRoot | Element} node
 * @returns {Element[]}
 */
export function deepElements(node) {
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

/**
 * The viewer's stack inside a root it was handed: the wrapper in the viewer's own shadow
 * root, where every box and widget lives.
 *
 * @param {Element} root
 * @returns {Element}
 */
export function stackOf(root) {
  const wrapper = root
    .querySelector(':scope > [data-webnubs-viewer]')
    ?.shadowRoot?.querySelector('.wn-stack');
  if (!wrapper) throw new Error('no viewer stack in this root');
  return wrapper;
}

/** Release everything this fixture put on the page. */
export function teardown() {
  while (built.length > 0) built.pop().destroy();
  while (mounted.length > 0) mounted.pop().remove();
}

/**
 * The container element the viewer mounted, found from the page rather than from the viewer.
 *
 * BY ITS RENDER ROOT AND NEVER BY ITS TAG NAME. MODULE-019 makes the resolved name
 * host-determined and non-contractual, so a query naming one would be asserting against a
 * derivation the specification says nothing about.
 *
 * @param {Element} root
 * @returns {any}
 */
export const containerElement = (root) =>
  [...stackOf(root).querySelectorAll('.wn-mount > *')].find(
    (element) => /** @type {any} */ (element).renderRoot !== undefined,
  );

/**
 * The leaves the viewer mounted, in document order.
 *
 * @param {Element} root
 * @returns {any[]}
 */
export const leafElements = (root) => [...stackOf(root).querySelectorAll('[data-upgraded="leaf"]')];

/**
 * One node inside a Lit element's own root.
 *
 * @param {any} element
 * @param {string} selector
 * @returns {any}
 */
export const inside = (element, selector) => element.renderRoot.querySelector(selector);

/**
 * Every node matching a selector inside a Lit element's own root.
 *
 * @param {any} element
 * @param {string} selector
 * @returns {any[]}
 */
export const allInside = (element, selector) => [...element.renderRoot.querySelectorAll(selector)];
