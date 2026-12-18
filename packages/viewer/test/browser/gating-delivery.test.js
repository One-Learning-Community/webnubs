// What a real page's children are actually told, and what a defective one cannot cost them.
//
// ── TWO FAILURES, NEITHER OF WHICH HAS AN ERROR IN IT ANYWHERE VISIBLE ──
//
// The first is the one `currentPreferences`'s comment describes one layer along. Gating is
// evaluated from state the host holds, and the host holds that state as one variable. If the
// mount path evaluated the gates for itself while the observer evaluated them again, a child
// mounted AFTER a sibling's state changed would take one reading and a child mounted BEFORE
// it would take the other — and the two would disagree only on a page where a child reported
// while another was still loading. Nothing throws. One learner sees a locked step and
// another, on the same content, does not.
//
// The second is D5.4-7, inherited from the aggregate work. `aggregate.js`'s `record` THROWS on a
// child score outside the unit interval, because at its own boundary a `false` for a
// malformed score is indistinguishable from a `false` for "that was not a scored event".
// `host.js` calls the viewer's sink BEFORE `adapter?.recordEvent`, so a throw escaping the
// recompute would delete the platform's record of that event for the whole page — one
// child's defect costing every widget its telemetry — and would land inside third-party
// widget code that CHANNEL-017 tells to expect nothing back at all. `index.js` catches it and
// logs an operator diagnostic. THAT CATCH SHIPPED WITH NO TEST. This file is the test.
//
// ── EVERY CLAIM IS MADE NON-VACUOUS BY SOMETHING ELSE ON THE SAME PAGE ──
//
// A top-level widget no container claimed is mounted alongside, so `available` being `true`
// somewhere is not what the assertions are reading; a slot that is NOT gated sits beside two
// that are; and the malformed-score case is followed by a well-formed score from a sibling,
// so "the ledger still works" is asserted rather than assumed.
//
// The modules are mounted through the `resolveModule` seam rather than through a verified
// blob import, for the mechanical reason `end-to-end.test.js` records: the container module
// externalises `lit` and `@webnubs/widget-base`, a blob-imported module resolves a bare
// specifier only through a top-level import map entry, and a test runner's page has none.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createViewer } from '../../src/index.js';
import {
  CHILD_AVAILABILITY_PROPERTY,
  SLOT_AVAILABILITY_PROPERTY,
} from '../../src/container-push.js';
import { WidgetClass as ContainerWidgetClass } from '../../../../widgets/container/src/index.js';

/** The event a widget dispatches to find a host (CHANNEL-001, STANDALONE-003). */
const HOST_EVENT_TYPE = 'webnubs:host';

/** The origin every module reference here names. Configured, never authored. */
const ORIGIN_BASE = 'https://cdn.example.test/';

const LEAF_PATH = './leaf.js';
const LATE_PATH = './late-leaf.js';
const CONTAINER_PATH = './container.js';

/** Registered element names are permanent, so every mount gets its own. */
let fixtureCounter = 0;

/** @type {HTMLElement[]} */
const mounted = [];
/** @type {Array<{destroy: () => void}>} */
const built = [];

/**
 * A leaf written the way a third party would write one: by hand, importing nothing.
 *
 * It carries no reference to its parent, its position or its container (TELEMETRY-020), and
 * it never reads its own `available` — so everything asserted below is a statement about
 * what the HOST wrote rather than about a cooperative widget.
 */
class Leaf extends HTMLElement {
  connectedCallback() {
    this.dataset.upgraded = 'leaf';
    const detail = { version: null, connect: null };
    this.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));
    if (typeof detail.connect === 'function') {
      this.services = detail.connect({ capabilities: ['recordEvent'], widgetName: 'leaf' });
    }
  }
}

/**
 * A module seam that resolves each published suffix to its own registered tag name.
 *
 * @param {Array<[string, typeof HTMLElement]>} published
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
    const tagName = `webnubs-gating-case-${fixtureCounter}`;
    customElements.define(tagName, class extends match[1] {});
    registered.set(url, tagName);
    return tagName;
  };
}

const defaultSeam = () =>
  moduleSeam([
    [CONTAINER_PATH.slice(1), ContainerWidgetClass],
    [LATE_PATH.slice(1), Leaf],
    [LEAF_PATH.slice(1), Leaf],
  ]);

/**
 * A seam that holds ONE module's resolution open until the caller releases it.
 *
 * This is what makes "a child mounted after the change" a real thing on a real page rather
 * than a second push invoked by hand.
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
 * The page these cases are asserted against.
 *
 * FOUR SLOTS ARE NOT DECLARED AND THREE ARE, AND ONE OF THE THREE IS UNGATED. `intro` is
 * observed and gates nothing; `early` and `late` are each gated on it. `lead` is top-level,
 * so a reading of `available` that came from somewhere other than the gate would have to be
 * wrong about it as well.
 *
 * The two gates name DIFFERENT governed slots. Two conditions over one slot is a conjunction
 * the grammar has no combinator for, and `gating.js` refuses it — see that file.
 *
 * @param {string} latePath Which module the late child is, so one case can hold it open.
 * @returns {object}
 */
const page = (latePath = LEAF_PATH) => {
  fixtureCounter += 1;
  return {
    schemaVersion: 1,
    contentInstanceId: `instance-${fixtureCounter}`,
    widgets: [
      entry('lead', LEAF_PATH),
      entry('assembly', CONTAINER_PATH, {
        slots: [
          { slotId: 'intro', childWidgetId: 'child-intro', label: 'Warm up' },
          { slotId: 'early', childWidgetId: 'child-early', label: 'The second question' },
          { slotId: 'late', childWidgetId: 'child-late', label: 'The slow question' },
        ],
        aggregationPolicy: 'mean',
        unattemptedChildPolicy: 'exclude-from-denominator',
        gates: [
          { slotId: 'early', observedSlotId: 'intro', aspect: 'attempted', equals: true },
          { slotId: 'late', observedSlotId: 'intro', aspect: 'attempted', equals: true },
        ],
      }),
      entry('child-intro', LEAF_PATH),
      entry('child-early', LEAF_PATH),
      entry('child-late', latePath),
    ],
  };
};

/**
 * Build a viewer and START its boot without awaiting it.
 *
 * @param {object} content
 * @param {(url: string) => Promise<string>} seam
 * @param {object} [extra] Adapter, sink and logger, for the D5.4-7 case.
 * @returns {{root: HTMLElement, viewer: any, booting: Promise<any>}}
 */
function start(content, seam, extra = {}) {
  const root = document.createElement('div');
  document.body.append(root);
  mounted.push(root);

  const viewer = createViewer({
    origins: { primary: ORIGIN_BASE },
    root,
    content,
    logger: { error: () => {}, warn: () => {}, info: () => {} },
    resolveModule: seam,
    ...extra,
  });
  built.push(viewer);

  return { root, viewer, booting: viewer.boot() };
}

/**
 * Build and boot a viewer over one envelope.
 *
 * @param {object} content
 * @param {(url: string) => Promise<string>} [seam]
 * @param {object} [extra]
 * @returns {Promise<{root: HTMLElement, viewer: any}>}
 */
async function boot(content, seam = defaultSeam(), extra = {}) {
  const { root, viewer, booting } = start(content, seam, extra);
  await booting;
  await settle();
  return { root, viewer };
}

/**
 * Poll until `condition` holds, or fail loudly rather than time out silently.
 *
 * @param {() => boolean} condition
 * @param {string} what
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
    for (const element of document.querySelectorAll('*')) {
      const pending = /** @type {any} */ (element).updateComplete;
      if (pending !== undefined) await pending;
    }
  }
}

/**
 * The element this viewer holds for one `widgetId`, read from the context table.
 *
 * FROM THE VIEWER'S OWN REGISTER RATHER THAN FROM A DOM QUERY, because the register is what
 * the re-delivery loop walks — so a child the loop would miss is a child this lookup misses
 * too, and the case fails rather than passing against a node found some other way.
 *
 * @param {any} viewer
 * @param {string} widgetId
 * @returns {any}
 */
const elementFor = (viewer, widgetId) =>
  viewer.internals.contextTable.all().find(({ context }) => context.widgetId === widgetId)?.element;

beforeEach(() => {
  fixtureCounter += 1;
});

afterEach(() => {
  while (built.length > 0) built.pop().destroy();
  while (mounted.length > 0) mounted.pop().remove();
});

describe('a child mounted before a state change and one mounted after are told the same thing', () => {
  it('gives a late-mounting child the same availability the early one was re-pushed', async () => {
    const seam = gatedSeam(LATE_PATH);
    const { viewer, booting } = start(page(LATE_PATH), seam.resolve);

    // ── BEFORE THE CHANGE ──
    await until(() => elementFor(viewer, 'child-early') !== undefined, 'the early child mounts');
    await settle(3);

    const early = elementFor(viewer, 'child-early');
    const intro = elementFor(viewer, 'child-intro');
    const lead = elementFor(viewer, 'lead');

    expect(early[CHILD_AVAILABILITY_PROPERTY]).toBe(false);
    // The observed slot itself is ungated, and a widget no container claimed is told `true`.
    expect(intro[CHILD_AVAILABILITY_PROPERTY]).toBe(true);
    expect(lead[CHILD_AVAILABILITY_PROPERTY]).toBe(true);
    // The late child has not mounted at all, so there is nothing yet to compare against.
    expect(elementFor(viewer, 'child-late')).toBeUndefined();

    // ── THE CHANGE, MADE BY A WIDGET THROUGH ITS OWN GRANT ──
    intro.services.recordEvent({ verb: 'attempt.started', payload: {} });
    await settle(3);

    expect(early[CHILD_AVAILABILITY_PROPERTY]).toBe(true);

    // ── AND NOW THE CHILD THAT MOUNTS AFTERWARDS ──
    seam.release();
    await booting;
    await settle();

    const late = elementFor(viewer, 'child-late');
    expect(late, 'the late child mounted once its module resolved').toBeDefined();

    // THE ASSERTION THIS FILE EXISTS FOR. One was pushed at mount and re-pushed by the
    // observer; the other was pushed once, at a mount that happened after the change. They
    // read from one variable, so they agree.
    expect(late[CHILD_AVAILABILITY_PROPERTY]).toBe(early[CHILD_AVAILABILITY_PROPERTY]);
    expect(late[CHILD_AVAILABILITY_PROPERTY]).toBe(true);
  });

  it('hands the container a map of booleans, one per slot, and nothing else', async () => {
    const { viewer } = await boot(page());
    const assembly = elementFor(viewer, 'assembly');

    // GT-3, at the real boundary rather than against a hand-built map. Serialised, because
    // that is what a container and anything it is composed with can actually see.
    expect(JSON.stringify(assembly[SLOT_AVAILABILITY_PROPERTY])).toBe(
      '{"intro":true,"early":false,"late":false}',
    );

    elementFor(viewer, 'child-intro').services.recordEvent({
      verb: 'attempt.started',
      payload: {},
    });
    await settle(3);

    expect(JSON.stringify(assembly[SLOT_AVAILABILITY_PROPERTY])).toBe(
      '{"intro":true,"early":true,"late":true}',
    );
  });
});

describe('a child’s out-of-range score costs the page its aggregate and nothing else', () => {
  it('delivers the malformed event to the adapter and to the embedder’s sink, and does not throw at the widget', async () => {
    // ── D5.4-7. THE CATCH IN `recomputeAggregate`, ASSERTED ──
    /** @type {object[]} */
    const toAdapter = [];
    /** @type {object[]} */
    const toSink = [];
    /** @type {string[]} */
    const diagnostics = [];

    const { viewer } = await boot(page(), defaultSeam(), {
      adapter: {
        capacityBytes: 64 * 1024,
        capacityProvenance: 'declared',
        recordEvent: (event) => toAdapter.push(event),
        read: () => undefined,
        write: () => {},
      },
      sink: (event, context) => toSink.push({ event, context }),
      logger: {
        error: (message) => diagnostics.push(String(message)),
        warn: () => {},
        info: () => {},
      },
    });

    const offender = elementFor(viewer, 'child-early');
    const sibling = elementFor(viewer, 'child-intro');
    const assembly = elementFor(viewer, 'assembly');

    const malformed = { verb: 'result.scored', payload: { score: 5, complete: true } };

    // CHANNEL-017 tells a widget to expect nothing back from a host call, and an exception
    // is something back. This is the widget's own grant, called the way a widget calls it.
    expect(() => offender.services.recordEvent(malformed)).not.toThrow();
    await settle(3);

    // THE TELEMETRY SURVIVED. `host.js` calls the sink BEFORE `adapter?.recordEvent`, so an
    // escaping throw would have taken the platform's record of this event with it.
    expect(toAdapter).toContain(malformed);
    expect(toSink.some((recorded) => recorded.event === malformed)).toBe(true);

    // THE OPERATOR WAS TOLD, IN NUMBERS, AND THE LEARNER GETS THE HONEST ABSENCE.
    expect(diagnostics.some((line) => line.includes('child-early'))).toBe(true);
    expect(diagnostics.some((line) => line.includes('aggregate was not recomputed'))).toBe(true);
    expect(assembly.aggregate).toEqual({ state: 'absent' });

    // AND THE LEDGER IS NOT POISONED. A sibling scoring correctly afterwards still produces
    // a grade, which is what makes "the defect was confined to that child" an assertion
    // rather than a hope. `exclude-from-denominator` with one scored child of three is that
    // child's own score.
    expect(() =>
      sibling.services.recordEvent({
        verb: 'result.scored',
        payload: { score: 0.5, complete: true },
      }),
    ).not.toThrow();
    await settle(3);

    expect(assembly.aggregate).toEqual({ state: 'scored', value: 0.5 });
    expect(toAdapter.length).toBe(2);
  });
});

describe('a gate observing a nested container (CONTAINER-033)', () => {
  const nested = () => {
    fixtureCounter += 1;
    return {
      schemaVersion: 1,
      contentInstanceId: `instance-${fixtureCounter}`,
      widgets: [
        entry('outer', CONTAINER_PATH, {
          slots: [
            { slotId: 'quiz', childWidgetId: 'inner', label: 'Mini quiz' },
            { slotId: 'after', childWidgetId: 'last', label: 'After the quiz' },
          ],
          aggregationPolicy: 'mean',
          unattemptedChildPolicy: 'exclude-from-denominator',
          gates: [{ slotId: 'after', observedSlotId: 'quiz', aspect: 'complete', equals: true }],
        }),
        entry('inner', CONTAINER_PATH, {
          slots: [
            { slotId: 'q1', childWidgetId: 'deep-a', label: 'One' },
            { slotId: 'q2', childWidgetId: 'deep-b', label: 'Two' },
          ],
          aggregationPolicy: 'mean',
          unattemptedChildPolicy: 'exclude-from-denominator',
        }),
        entry('last', LEAF_PATH),
        entry('deep-a', LEAF_PATH),
        entry('deep-b', LEAF_PATH),
      ],
    };
  };

  it('opens only when every slot of the nested container is complete', async () => {
    const { viewer } = await boot(nested());
    const finish = (id) =>
      elementFor(viewer, id).services.recordEvent({
        verb: 'result.scored',
        payload: { score: 1, complete: true },
      });

    expect(elementFor(viewer, 'last')[CHILD_AVAILABILITY_PROPERTY]).toBe(false);

    finish('deep-a');
    await settle(3);
    expect(elementFor(viewer, 'last')[CHILD_AVAILABILITY_PROPERTY]).toBe(false);

    finish('deep-b');
    await settle(3);
    expect(elementFor(viewer, 'last')[CHILD_AVAILABILITY_PROPERTY]).toBe(true);
    expect(JSON.stringify(elementFor(viewer, 'outer')[SLOT_AVAILABILITY_PROPERTY])).toBe(
      '{"quiz":true,"after":true}',
    );
  });
});
