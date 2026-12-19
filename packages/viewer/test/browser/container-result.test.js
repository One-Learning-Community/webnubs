// What the page is told about each placement's result, and what survives a reload.
//
// ── THE TWO HALVES OF ONE FIX ──
//
// A page grades what it placed. Since containers nest, that is often a container, whose score
// is the host's arithmetic (CONTAINER-009) — so the viewer reports each top-level entry's result
// through `onResult`. And because restoring state emits no events, the viewer keeps what it
// observed in a record of its own, through the adapter's optional `readHostRecord` and
// `writeHostRecord`, so a reload rebuilds the score, the open gates and the report.
//
// ── THE REPORT FOLLOWS THE SAVE ──
//
// With the record members present, `onResult` fires for a value only once the record holding it
// is stored. Several cases below hold the store's answer open to watch that ordering directly.
//
// Every leaf here is written by hand the way a third party would write one, and the modules are
// mounted through the `resolveModule` seam, for the reason `gating-delivery.test.js` gives.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AGGREGATE_PROPERTY, CHILD_AVAILABILITY_PROPERTY } from '../../src/container-push.js';
import { createViewer } from '../../src/index.js';
import { WidgetClass as ContainerWidgetClass } from '../../../../widgets/container/src/index.js';

const HOST_EVENT_TYPE = 'webnubs:host';
const ORIGIN_BASE = 'https://cdn.example.test/';
const LEAF_PATH = './leaf.js';
const CONTAINER_PATH = './container.js';

let fixtureCounter = 0;
/** @type {HTMLElement[]} */
const mounted = [];
/** @type {Array<{destroy: () => void}>} */
const built = [];

class Leaf extends HTMLElement {
  connectedCallback() {
    const detail = { version: null, connect: null };
    this.dispatchEvent(new CustomEvent(HOST_EVENT_TYPE, { detail, bubbles: true, composed: true }));
    if (typeof detail.connect === 'function') {
      this.services = detail.connect({
        capabilities: ['recordEvent', 'readState', 'writeState'],
        widgetName: 'leaf',
      });
    }
  }
}

function moduleSeam() {
  /** @type {Map<string, string>} */
  const registered = new Map();
  const published = [
    [CONTAINER_PATH.slice(1), ContainerWidgetClass],
    [LEAF_PATH.slice(1), Leaf],
  ];
  return async (url) => {
    const known = registered.get(url);
    if (known !== undefined) return known;
    const match = published.find(([suffix]) => String(url).endsWith(suffix));
    if (match === undefined) throw new Error(`nothing is published at ${String(url)}`);
    fixtureCounter += 1;
    const tagName = `webnubs-result-case-${fixtureCounter}`;
    customElements.define(tagName, class extends match[1] {});
    registered.set(url, tagName);
    return tagName;
  };
}

const entry = (widgetId, path, extra = {}) => ({
  widgetId,
  module: { origin: 'primary', path, integrity: `sha256-fixture-${widgetId}` },
  config: {},
  configVersion: 1,
  ...extra,
});

const stepper = (widgetId, children, policy = 'mean', unattempted = 'count-as-zero', extra = {}) =>
  entry(widgetId, CONTAINER_PATH, {
    slots: children.map((childWidgetId, index) => ({
      slotId: `s${index + 1}`,
      childWidgetId,
      label: `Step ${index + 1}`,
    })),
    aggregationPolicy: policy,
    unattemptedChildPolicy: unattempted,
    ...extra,
  });

/** One envelope: a stepper over leaves. The instance id is fixed so a second viewer shares it. */
const content = (instance, widgets) => ({ schemaVersion: 1, contentInstanceId: instance, widgets });
const twoStepPage = (instance, policy, unattempted, extra) =>
  content(instance, [
    stepper('steps-1', ['q1', 'q2'], policy, unattempted, extra),
    entry('q1', LEAF_PATH),
    entry('q2', LEAF_PATH),
  ]);

/**
 * A platform store: per-widget state plus the host's record.
 *
 * @param {{record?: boolean, hold?: boolean, refuseRecord?: boolean, readFails?: 'refuse' | 'throw'}} [options]
 */
function fakeStore({ record = true, hold = false, refuseRecord = false, readFails } = {}) {
  const store = {
    state: new Map(),
    /** @type {unknown} */
    host: undefined,
    events: [],
    recordWrites: 0,
    /** @type {Array<() => void>} */
    held: [],
    adapter: /** @type {any} */ (null),
    releaseAll() {
      while (store.held.length > 0) store.held.shift()();
    },
  };
  store.adapter = {
    capacityBytes: 4096,
    capacityProvenance: 'test',
    async readState(scope) {
      return store.state.has(scope.widgetId)
        ? { ok: true, found: true, value: store.state.get(scope.widgetId) }
        : { ok: true, found: false };
    },
    async writeState(scope, value) {
      store.state.set(scope.widgetId, value);
      return { ok: true };
    },
    recordEvent(event) {
      store.events.push(event);
    },
  };
  if (record) {
    store.adapter.readHostRecord = async () => {
      if (readFails === 'refuse') return { ok: false, code: 'transport' };
      if (readFails === 'throw') throw new Error('the network went away');
      return store.host === undefined ? { ok: true, found: false } : { ok: true, found: true, value: structuredClone(store.host) };
    };
    store.adapter.writeHostRecord = (value) => {
      store.recordWrites += 1;
      if (refuseRecord) return Promise.resolve({ ok: false, code: 'budget' });
      const land = () => {
        store.host = structuredClone(value);
        return { ok: true };
      };
      if (!hold) return Promise.resolve(land());
      return new Promise((resolve) => store.held.push(() => resolve(land())));
    };
  }
  return store;
}

/**
 * Build and boot a viewer.
 *
 * @param {object} envelope
 * @param {ReturnType<typeof fakeStore>} store
 * @param {{onResult?: Function, logger?: object}} [extra]
 */
async function boot(envelope, store, extra = {}) {
  const root = document.createElement('div');
  document.body.append(root);
  mounted.push(root);
  /** @type {any[]} */
  const reports = [];
  const errors = [];
  const viewer = createViewer({
    origins: { primary: ORIGIN_BASE },
    root,
    content: envelope,
    adapter: store.adapter,
    logger: { error: (...args) => errors.push(args), warn: () => {}, info: () => {} },
    resolveModule: moduleSeam(),
    onResult: (result) => reports.push(result),
    ...extra,
  });
  built.push(viewer);
  await viewer.boot();
  await settle();
  return { viewer, reports, errors };
}

async function settle(turns = 10) {
  for (let turn = 0; turn < turns; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const element of document.querySelectorAll('*')) {
      const pending = /** @type {any} */ (element).updateComplete;
      if (pending !== undefined) await pending;
    }
  }
}

const elementFor = (viewer, widgetId) =>
  viewer.internals.contextTable.all().find(({ context }) => context.widgetId === widgetId)?.element;

const emit = (viewer, widgetId, verb, payload = {}) =>
  elementFor(viewer, widgetId).services.recordEvent({ verb, payload });

const score = (viewer, widgetId, value, complete = true) =>
  emit(viewer, widgetId, 'result.scored', { score: value, complete });

const scoresOf = (reports, widgetId) =>
  reports.filter((report) => report.widgetId === widgetId).map((report) => report.score);

beforeEach(() => {
  fixtureCounter += 1;
});

afterEach(() => {
  while (built.length > 0) built.pop().destroy();
  while (mounted.length > 0) mounted.pop().remove();
});

describe('onResult, as AscendLX checks it', () => {
  it('mean with count-as-zero reports 0.5 and then 0.75', async () => {
    const store = fakeStore();
    const { viewer, reports } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store);
    score(viewer, 'q1', 1);
    await settle();
    score(viewer, 'q2', 0.5);
    await settle();
    expect(scoresOf(reports, 'steps-1')).toEqual([
      { state: 'scored', value: 0.5 },
      { state: 'scored', value: 0.75 },
    ]);
  });

  it('exclude-from-denominator reports 1 after the first child', async () => {
    const store = fakeStore();
    const { viewer, reports } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'exclude-from-denominator'), store);
    score(viewer, 'q1', 1);
    await settle();
    expect(scoresOf(reports, 'steps-1')).toEqual([{ state: 'scored', value: 1 }]);
  });

  it('an outer stepper follows the inner stepper’s aggregate as its child score', async () => {
    const store = fakeStore();
    const envelope = content(`i-${fixtureCounter}`, [
      stepper('outer', ['inner', 'q3'], 'mean', 'exclude-from-denominator'),
      stepper('inner', ['q1', 'q2'], 'mean', 'count-as-zero'),
      entry('q1', LEAF_PATH),
      entry('q2', LEAF_PATH),
      entry('q3', LEAF_PATH),
    ]);
    const { viewer, reports } = await boot(envelope, store);
    score(viewer, 'q1', 1);
    await settle();
    score(viewer, 'q3', 0);
    await settle();
    expect(scoresOf(reports, 'outer')).toEqual([
      { state: 'scored', value: 0.5 },
      { state: 'scored', value: 0.25 },
    ]);
    expect(reports.every((report) => report.widgetId === 'outer')).toBe(true);
  });

  it('a container whose only finished child sent result.unscored is absent and ungradable, never 0', async () => {
    const store = fakeStore();
    const { viewer, reports } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store);
    emit(viewer, 'q1', 'result.unscored');
    await settle();
    expect(reports.at(-1)).toMatchObject({ widgetId: 'steps-1', score: { state: 'absent' }, ungradable: true });
    expect(reports.some((report) => report.score.state === 'scored')).toBe(false);
  });

  it('nothing reports a score of 0 before any child scores', async () => {
    const store = fakeStore();
    const { viewer, reports } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store);
    emit(viewer, 'q1', 'attempt.started');
    emit(viewer, 'q1', 'item.responded');
    await settle();
    expect(reports.length).toBeGreaterThan(0);
    expect(reports.every((report) => report.score.state === 'absent')).toBe(true);
  });

  it('a single top-level widget reports what its own events say', async () => {
    const store = fakeStore();
    const envelope = content(`i-${fixtureCounter}`, [entry('solo', LEAF_PATH)]);
    const { viewer, reports } = await boot(envelope, store);
    score(viewer, 'solo', 0.4, false);
    await settle();
    score(viewer, 'solo', 0.9, true);
    await settle();
    expect(reports.map(({ score: s, ungradable, aspects }) => ({ s, ungradable, complete: aspects.complete }))).toEqual([
      { s: { state: 'scored', value: 0.4 }, ungradable: false, complete: false },
      { s: { state: 'scored', value: 0.9 }, ungradable: false, complete: true },
    ]);
  });

  it('aspects.complete becomes true for a container only when every slot is complete', async () => {
    const store = fakeStore();
    const { viewer, reports } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store);
    score(viewer, 'q1', 1, true);
    await settle();
    expect(reports.at(-1).aspects.complete).toBe(false);
    score(viewer, 'q2', 1, true);
    await settle();
    expect(reports.at(-1).aspects.complete).toBe(true);
  });

  it('a throwing onResult does not stop other widgets’ events reaching the adapter', async () => {
    const store = fakeStore();
    const { viewer, errors } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store, {
      onResult: () => {
        throw new Error('page code');
      },
    });
    score(viewer, 'q1', 1);
    await settle();
    score(viewer, 'q2', 1);
    await settle();
    expect(store.events.map((event) => event.verb)).toEqual(['result.scored', 'result.scored']);
    expect(errors.length).toBeGreaterThan(0);
  });
});

describe('a container whose structure is refused', () => {
  // The viewer falls back to mounting every entry at the top level so the page still renders, but
  // the children are still the container's: the page placed the container, not them, and a page
  // told about them would store grades for widgets it never placed.
  it('reports none of the children it claimed as placements', async () => {
    const store = fakeStore();
    const envelope = content(`i-${fixtureCounter}`, [
      entry('steps-1', CONTAINER_PATH, {
        slots: [
          { slotId: 's1', childWidgetId: 'q1', label: 'One' },
          { slotId: 's1', childWidgetId: 'q2', label: 'Two' },
        ],
        aggregationPolicy: 'mean',
        unattemptedChildPolicy: 'count-as-zero',
      }),
      entry('q1', LEAF_PATH),
      entry('q2', LEAF_PATH),
      entry('solo', LEAF_PATH),
    ]);
    const { viewer, reports } = await boot(envelope, store);
    score(viewer, 'q1', 1);
    score(viewer, 'solo', 0.5);
    await settle();
    expect(reports.map((report) => report.widgetId)).toEqual(['solo']);
  });
});

describe('the report follows the save', () => {
  it('onResult does not fire until the write resolves ok', async () => {
    const store = fakeStore({ hold: true });
    const { viewer, reports } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store);
    score(viewer, 'q1', 1);
    await settle();
    expect(store.held.length).toBe(1);
    expect(reports).toEqual([]);
    store.releaseAll();
    await settle();
    expect(scoresOf(reports, 'steps-1')).toEqual([{ state: 'scored', value: 0.5 }]);
  });

  it('without record members onResult fires immediately and nothing fires at boot', async () => {
    const store = fakeStore({ record: false });
    const { viewer, reports } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store);
    expect(reports).toEqual([]);
    score(viewer, 'q1', 1);
    expect(scoresOf(reports, 'steps-1')).toEqual([{ state: 'scored', value: 0.5 }]);
  });

  it('progress events write nothing', async () => {
    const store = fakeStore();
    const { viewer } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store);
    emit(viewer, 'q1', 'item.progress', { fraction: 0.5 });
    await settle();
    expect(store.recordWrites).toBe(0);
  });

  it('a refused record write reports nothing and widget writes still succeed', async () => {
    const store = fakeStore({ refuseRecord: true });
    const { viewer, reports, errors } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store);
    score(viewer, 'q1', 1);
    await settle();
    expect(reports).toEqual([]);
    expect(errors.length).toBeGreaterThan(0);
    const written = await elementFor(viewer, 'q1').services.writeState(undefined, { stateVersion: 1, payload: { a: 1 } });
    expect(written.ok).toBe(true);
  });
});

describe('a reload', () => {
  it('reports the saved result at boot, and never drops to a partial afterwards', async () => {
    const instance = `i-${fixtureCounter}`;
    const store = fakeStore();
    const first = await boot(twoStepPage(instance, 'mean', 'count-as-zero'), store);
    score(first.viewer, 'q1', 1);
    await settle();
    score(first.viewer, 'q2', 0.5);
    await settle();
    first.viewer.destroy();

    const second = await boot(twoStepPage(instance, 'mean', 'count-as-zero'), store);
    expect(scoresOf(second.reports, 'steps-1')).toEqual([{ state: 'scored', value: 0.75 }]);

    score(second.viewer, 'q2', 0.5);
    await settle();
    score(second.viewer, 'q2', 0);
    await settle();
    expect(scoresOf(second.reports, 'steps-1')).toEqual([
      { state: 'scored', value: 0.75 },
      { state: 'scored', value: 0.5 },
    ]);
  });

  it('pushes the restored aggregate to the container in its first push', async () => {
    const instance = `i-${fixtureCounter}`;
    const store = fakeStore();
    const first = await boot(twoStepPage(instance, 'mean', 'count-as-zero'), store);
    score(first.viewer, 'q1', 1);
    score(first.viewer, 'q2', 0.5);
    await settle();
    first.viewer.destroy();

    const second = await boot(twoStepPage(instance, 'mean', 'count-as-zero'), store);
    expect(elementFor(second.viewer, 'steps-1')[AGGREGATE_PROPERTY]).toEqual({ state: 'scored', value: 0.75 });
  });

  it('keeps a gated step unlocked that was unlocked before the reload', async () => {
    const instance = `i-${fixtureCounter}`;
    const gates = { gates: [{ slotId: 's2', observedSlotId: 's1', aspect: 'attempted', equals: true }] };
    const store = fakeStore();
    const first = await boot(twoStepPage(instance, 'mean', 'count-as-zero', gates), store);
    expect(elementFor(first.viewer, 'q2')[CHILD_AVAILABILITY_PROPERTY]).toBe(false);
    emit(first.viewer, 'q1', 'attempt.started');
    await settle();
    expect(elementFor(first.viewer, 'q2')[CHILD_AVAILABILITY_PROPERTY]).toBe(true);
    first.viewer.destroy();

    const second = await boot(twoStepPage(instance, 'mean', 'count-as-zero', gates), store);
    expect(elementFor(second.viewer, 'q2')[CHILD_AVAILABILITY_PROPERTY]).toBe(true);
  });

  it('a policy edited between visits recomputes', async () => {
    const instance = `i-${fixtureCounter}`;
    const store = fakeStore();
    const first = await boot(twoStepPage(instance, 'mean', 'count-as-zero'), store);
    score(first.viewer, 'q1', 1);
    score(first.viewer, 'q2', 0.5);
    await settle();
    first.viewer.destroy();

    const second = await boot(twoStepPage(instance, 'best-of', 'count-as-zero'), store);
    expect(scoresOf(second.reports, 'steps-1')).toEqual([{ state: 'scored', value: 1 }]);
  });

  it('a child that discards its state keeps its recorded result', async () => {
    const instance = `i-${fixtureCounter}`;
    const store = fakeStore();
    const first = await boot(twoStepPage(instance, 'mean', 'count-as-zero'), store);
    await elementFor(first.viewer, 'q1').services.writeState(undefined, { stateVersion: 1, payload: {} });
    score(first.viewer, 'q1', 1);
    await settle();
    first.viewer.destroy();

    store.state.clear();
    const second = await boot(twoStepPage(instance, 'mean', 'count-as-zero'), store);
    expect(scoresOf(second.reports, 'steps-1')).toEqual([{ state: 'scored', value: 0.5 }]);
  });

  it('a removed child’s record is ignored', async () => {
    const instance = `i-${fixtureCounter}`;
    const store = fakeStore();
    const first = await boot(twoStepPage(instance, 'mean', 'count-as-zero'), store);
    score(first.viewer, 'q1', 1);
    score(first.viewer, 'q2', 0);
    await settle();
    first.viewer.destroy();

    const shrunk = content(instance, [stepper('steps-1', ['q1']), entry('q1', LEAF_PATH)]);
    const second = await boot(shrunk, store);
    expect(scoresOf(second.reports, 'steps-1')).toEqual([{ state: 'scored', value: 1 }]);
  });

  it('an unreadable record is discarded and boot carries on', async () => {
    const store = fakeStore();
    store.host = { v: 1, o: { q1: 'not an entry' } };
    const { viewer, reports, errors } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store);
    expect(reports).toEqual([]);
    expect(errors).toHaveLength(1);
    expect(elementFor(viewer, 'q1')).toBeDefined();
  });

  // ── A RECORD THE VIEWER COULD NOT READ IS NOT OVERWRITTEN ──
  //
  // If it were, the learner's next answer would save a record holding only that answer, and the
  // page would be told a lower grade than it stored: the very regression this feature closes.
  for (const readFails of /** @type {const} */ (['refuse', 'throw'])) {
    it(`a read that fails (${readFails}) leaves the stored record alone and reports nothing`, async () => {
      const store = fakeStore({ readFails });
      const saved = { v: 1, o: { q1: [1, 7] } };
      store.host = structuredClone(saved);
      const { viewer, reports, errors } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store);
      score(viewer, 'q2', 0.5);
      await settle();
      expect(store.recordWrites).toBe(0);
      expect(store.host).toEqual(saved);
      expect(reports).toEqual([]);
      expect(errors.length).toBeGreaterThan(0);
      // The widgets themselves are untouched by any of this.
      expect(store.events.map((event) => event.verb)).toEqual(['result.scored']);
    });
  }

  it('a record from a newer viewer is not overwritten', async () => {
    const store = fakeStore();
    store.host = { v: 2, o: { q1: { whatever: true } } };
    const { viewer, reports } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store);
    score(viewer, 'q2', 0.5);
    await settle();
    expect(store.recordWrites).toBe(0);
    expect(store.host).toEqual({ v: 2, o: { q1: { whatever: true } } });
    expect(reports).toEqual([]);
  });

  it('a corrupt record is replaced by what this session observes', async () => {
    const store = fakeStore();
    store.host = { v: 1, o: { q1: 'not an entry' } };
    const { viewer, reports } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store);
    score(viewer, 'q1', 1);
    await settle();
    expect(store.recordWrites).toBe(1);
    expect(scoresOf(reports, 'steps-1')).toEqual([{ state: 'scored', value: 0.5 }]);
  });

  it('nothing is reported after destroy', async () => {
    const store = fakeStore({ hold: true });
    const { viewer, reports } = await boot(twoStepPage(`i-${fixtureCounter}`, 'mean', 'count-as-zero'), store);
    score(viewer, 'q1', 1);
    await settle();
    viewer.destroy();
    store.releaseAll();
    await settle();
    expect(reports).toEqual([]);
  });

  it('replayed results never reach telemetry', async () => {
    const instance = `i-${fixtureCounter}`;
    const store = fakeStore();
    const first = await boot(twoStepPage(instance, 'mean', 'count-as-zero'), store);
    score(first.viewer, 'q1', 1);
    await settle();
    first.viewer.destroy();
    store.events.length = 0;

    await boot(twoStepPage(instance, 'mean', 'count-as-zero'), store);
    expect(store.events).toEqual([]);
  });
});
