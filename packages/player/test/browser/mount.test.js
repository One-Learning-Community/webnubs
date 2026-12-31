// mountPlacements against a real document, with the viewer, adapter and logger faked: what is
// under test is the page glue (which block goes to which viewer, what each status line says, and
// that one placement cannot take another down), not the viewer.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createSharedLiveRegion } from '../../src/live-region.js';
import { mountPlacements } from '../../src/mount.js';

const persistence = (token) => ({
  stateUrl: '/s', eventsUrl: '/e', incidentsUrl: '/i', hostRecordUrl: '/r', resultUrl: '/o', token,
  tokenRefreshUrl: '/t', csrfToken: 'csrf', capacityBytes: 65536, capacityProvenance: 'test',
});
const inlineBlock = (id, token) => ({
  dataFormat: 1, mode: 'inline', origins: {}, manifest: {}, tokens: {},
  content: { contentInstanceId: id }, persistence: persistence(token),
});

/** @param {object[]} blocks */
function page(blocks) {
  document.body.replaceChildren();
  return blocks.map((block) => {
    const placement = document.createElement('div');
    placement.setAttribute('data-grout-placement', '');
    const data = document.createElement('script');
    data.type = 'application/json';
    data.setAttribute('data-grout-data', '');
    data.textContent = JSON.stringify(block);
    const status = document.createElement('p');
    status.setAttribute('data-grout-status', '');
    status.textContent = 'booting…';
    const viewer = document.createElement('div');
    viewer.setAttribute('data-grout-viewer', '');
    placement.append(data, status, viewer);
    document.body.append(placement);
    return placement;
  });
}

/** Fakes that record what the real modules would have been given. */
function fakes({ boots = [] } = {}) {
  const viewers = [];
  const adapters = [];
  return {
    viewers,
    adapters,
    createAdapter: vi.fn((options) => {
      const adapter = { options, attributeEvent: () => {}, reportRefusal: () => {}, reportDiscard: vi.fn() };
      adapters.push(adapter);
      return adapter;
    }),
    createOperatorLogger: () => ({}),
    createViewer: vi.fn((options) => {
      const index = viewers.length;
      const viewer = {
        options,
        internals: { contextTable: { lookup: (node) => (node?.dataset?.widget ? { widgetId: node.dataset.widget } : undefined) } },
        boot: boots[index] ?? (async () => ({ mounted: 1, widgets: 1 })),
      };
      viewers.push(viewer);
      return viewer;
    }),
  };
}

afterEach(() => document.body.replaceChildren());

describe('mountPlacements', () => {
  it('mounts every placement', async () => {
    const [a, b] = page([inlineBlock('one', 'token-one'), inlineBlock('two', 'token-two')]);
    const deps = fakes();
    const results = await mountPlacements({ document, region: createSharedLiveRegion(document), ...deps });

    expect(results.map((r) => r.ok)).toEqual([true, true]);
    for (const placement of [a, b]) {
      const status = placement.querySelector('[data-grout-status]');
      expect(status.textContent).toBe('mounted 1 of 1 widget(s)');
      expect(status.dataset.ok).toBe('true');
      expect(status.hidden).toBe(true);
    }
    expect(deps.createAdapter).toHaveBeenCalledTimes(2);
    expect(deps.adapters.map((adapter) => adapter.options.token)).toEqual(['token-one', 'token-two']);
    expect(deps.adapters.map((adapter) => adapter.options.contentInstanceId)).toEqual(['one', 'two']);
  });

  it('one failing placement does not stop the others', async () => {
    const [a, b] = page([inlineBlock('one', 't1'), inlineBlock('two', 't2')]);
    const deps = fakes({ boots: [async () => Promise.reject(new Error('nope'))] });
    const results = await mountPlacements({ document, region: createSharedLiveRegion(document), ...deps });

    expect(results.map((r) => r.ok)).toEqual([false, true]);
    expect(results[0].error.message).toBe('nope');
    expect(a.querySelector('[data-grout-status]').textContent).toBe('boot failed: nope');
    expect(a.querySelector('[data-grout-status]').dataset.ok).toBe('false');
    expect(b.querySelector('[data-grout-status]').textContent).toBe('mounted 1 of 1 widget(s)');
  });

  it('shows the line when a widget did not mount, and hides it when all did', async () => {
    const [a, b] = page([inlineBlock('one', 't1'), inlineBlock('two', 't2')]);
    const deps = fakes({ boots: [async () => ({ mounted: 1, widgets: 2 })] });
    b.querySelector('[data-grout-status]').hidden = true;
    a.querySelector('[data-grout-status]').hidden = true;
    await mountPlacements({ document, region: createSharedLiveRegion(document), ...deps });

    expect(a.querySelector('[data-grout-status]').textContent).toBe('mounted 1 of 2 widget(s)');
    expect(a.querySelector('[data-grout-status]').hidden).toBe(false);
    expect(b.querySelector('[data-grout-status]').hidden).toBe(true);
  });

  it('leaves a placement the server refused alone, and mounts its neighbour', async () => {
    const [good] = page([inlineBlock('two', 't2')]);
    const refused = document.createElement('div');
    refused.setAttribute('data-grout-placement', '');
    refused.setAttribute('data-grout-refused', '');
    const reason = document.createElement('p');
    reason.setAttribute('data-grout-status', '');
    reason.dataset.ok = 'false';
    reason.textContent = 'module acme is not installed';
    refused.append(reason);
    document.body.prepend(refused);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const deps = fakes();
    const results = await mountPlacements({ document, region: createSharedLiveRegion(document), ...deps });

    const status = refused.querySelector('[data-grout-status]');
    expect(status.textContent).toBe('module acme is not installed');
    expect(status.dataset.ok).toBe('false');
    expect(results).toHaveLength(1);
    expect(errors).not.toHaveBeenCalled();
    expect(good.querySelector('[data-grout-status]').dataset.ok).toBe('true');
    errors.mockRestore();
  });

  it('refuses an unknown dataFormat without creating a viewer for it', async () => {
    const [a, b] = page([{ ...inlineBlock('one', 't1'), dataFormat: 2 }, inlineBlock('two', 't2')]);
    const deps = fakes();
    await mountPlacements({ document, region: createSharedLiveRegion(document), ...deps });

    expect(a.querySelector('[data-grout-status]').textContent).toBe('boot failed: unsupported data format 2');
    expect(deps.createViewer).toHaveBeenCalledTimes(1);
    expect(deps.viewers[0].options.content.contentInstanceId).toBe('two');
    expect(b.querySelector('[data-grout-status]').dataset.ok).toBe('true');
  });

  it('refuses a block that is not JSON, in that placement only', async () => {
    const [a, b] = page([inlineBlock('one', 't1'), inlineBlock('two', 't2')]);
    a.querySelector('[data-grout-data]').textContent = '{not json';
    const deps = fakes();
    await mountPlacements({ document, region: createSharedLiveRegion(document), ...deps });

    expect(a.querySelector('[data-grout-status]').textContent).toMatch(/^boot failed: /);
    expect(b.querySelector('[data-grout-status]').dataset.ok).toBe('true');
  });

  it('keeps one live region for the page and hands each viewer its stand-in', async () => {
    page([inlineBlock('one', 't1'), inlineBlock('two', 't2')]);
    const standIns = [{ textContent: '' }, { textContent: '' }];
    const region = { forViewer: vi.fn(() => standIns[region.forViewer.mock.calls.length - 1]) };
    const deps = fakes();
    await mountPlacements({ document, region, ...deps });
    expect(deps.viewers.map((viewer) => viewer.options.liveRegion)).toEqual(standIns);

    // And the real one: two viewers, one element, and both write into it.
    const real = createSharedLiveRegion(document);
    await mountPlacements({ document, region: real, ...fakes() });
    expect(document.querySelectorAll('[aria-live]').length).toBe(1);
  });

  it('writes both viewers announcements into the one region', async () => {
    page([inlineBlock('one', 't1'), inlineBlock('two', 't2')]);
    const deps = fakes();
    await mountPlacements({ document, region: createSharedLiveRegion(document), ...deps });
    const [first, second] = deps.viewers.map((viewer) => viewer.options.liveRegion);
    const region = document.querySelector('[aria-live]');
    // The blank between the two is one task long, so it is recorded, not polled for.
    const seen = [];
    new MutationObserver(() => seen.push(region.textContent)).observe(region, { childList: true, characterData: true, subtree: true });
    first.textContent = 'Correct';
    second.textContent = 'Correct';
    await vi.waitFor(() => expect(seen).toEqual(['Correct', '', 'Correct']));
    expect(document.querySelectorAll('[aria-live]').length).toBe(1);
  });

  it('attributes a discard report to the viewer whose root it came from', async () => {
    const [a, b] = page([inlineBlock('one', 't1'), inlineBlock('two', 't2')]);
    const deps = fakes();
    await mountPlacements({ document, region: createSharedLiveRegion(document), ...deps });

    const widget = document.createElement('div');
    widget.dataset.widget = 'quiz-2';
    b.querySelector('[data-grout-viewer]').append(widget);
    widget.dispatchEvent(new CustomEvent('webnubs-state-discarded', { bubbles: true, composed: true, detail: { reason: 'schema' } }));

    expect(deps.adapters[1].reportDiscard).toHaveBeenCalledExactlyOnceWith('quiz-2', 'schema');
    expect(deps.adapters[0].reportDiscard).not.toHaveBeenCalled();
    expect(a.querySelector('[data-grout-status]').dataset.ok).toBe('true');
  });

  it('mounts a frame placement through the embedder and never needs a viewer', async () => {
    const [a] = page([{
      dataFormat: 1, mode: 'frame', frameUrl: 'https://h.test/frame/x', title: 'Quiz', hostOrigin: 'https://h.test',
      contentInstanceId: 'x', persistence: persistence('tok'),
    }]);
    const mountFrame = vi.fn(() => ({ ready: Promise.resolve() }));
    const results = await mountPlacements({ document, region: createSharedLiveRegion(document), mountFrame });

    expect(results[0].ok).toBe(true);
    expect(a.querySelector('[data-grout-status]').textContent).toBe('framed');
    expect(a.querySelector('[data-grout-status]').hidden).toBe(true);
    const call = mountFrame.mock.calls[0][0];
    expect(call).toMatchObject({ frameUrl: 'https://h.test/frame/x', token: 'tok', contentInstanceId: 'x', endpoints: { stateUrl: '/s', eventsUrl: '/e', incidentsUrl: '/i', hostRecordUrl: '/r', resultUrl: '/o' } });
    expect(call.container).toBe(a.querySelector('[data-grout-viewer]'));
  });
});
