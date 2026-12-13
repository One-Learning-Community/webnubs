// loadDependencies with a recording importer, and on to mountPlacements so the claim that matters
// is the one observed: which status line says what.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadDependencies } from '../../src/load.js';
import { createSharedLiveRegion } from '../../src/live-region.js';
import { mountPlacements, readBlock } from '../../src/mount.js';

const persistence = { stateUrl: '/s', eventsUrl: '/e', incidentsUrl: '/i', token: 't', tokenRefreshUrl: '/r', csrfToken: 'c' };
const inline = { dataFormat: 1, mode: 'inline', origins: {}, manifest: {}, tokens: {}, content: { contentInstanceId: 'i' }, persistence };
const frame = { dataFormat: 1, mode: 'frame', frameUrl: 'https://h.test/f', title: 'T', hostOrigin: 'https://h.test', contentInstanceId: 'f', persistence };

function page(blocks) {
  document.body.replaceChildren();
  for (const block of blocks) {
    const placement = document.createElement('div');
    placement.setAttribute('data-grout-placement', '');
    const data = document.createElement('script');
    data.type = 'application/json';
    data.setAttribute('data-grout-data', '');
    data.textContent = JSON.stringify(block);
    const status = document.createElement('p');
    status.setAttribute('data-grout-status', '');
    const viewer = document.createElement('div');
    viewer.setAttribute('data-grout-viewer', '');
    placement.append(data, status, viewer);
    document.body.append(placement);
  }
  return [...document.querySelectorAll('[data-grout-placement]')];
}

/** An importer serving fakes; `fail` names specifiers that reject. */
function importer(fail = []) {
  const calls = [];
  const fn = vi.fn(async (specifier) => {
    calls.push(specifier);
    if (fail.includes(specifier)) throw new Error(`cannot load ${specifier}`);
    return {
      '@webnubs/viewer': { createViewer: () => ({ internals: { contextTable: { lookup: () => undefined } }, boot: async () => ({ mounted: 1, widgets: 1 }) }) },
      '@webnubs/player/adapter': {
        createGroutHostAdapter: () => ({ attributeEvent() {}, reportRefusal() {}, reportDiscard() {} }),
        createOperatorLogger: () => ({}),
      },
      '@webnubs/player/embed': { mountGroutFrame: () => ({ ready: Promise.resolve() }) },
    }[specifier];
  });
  fn.calls = calls;
  return fn;
}

async function run(blocks, fail) {
  const placements = page(blocks);
  const imp = importer(fail);
  const deps = await loadDependencies(placements.map(readBlock), imp);
  await mountPlacements({ document, region: createSharedLiveRegion(document), ...deps });
  return { imp, texts: placements.map((p) => p.querySelector('[data-grout-status]').textContent) };
}

afterEach(() => document.body.replaceChildren());

describe('loadDependencies', () => {
  it('never imports the viewer or the adapter for a frame-only page', async () => {
    const { imp, texts } = await run([frame, frame]);
    expect(imp.calls).toEqual(['@webnubs/player/embed']);
    expect(texts).toEqual(['framed', 'framed']);
  });

  it('never imports the embedder for an inline-only page', async () => {
    const { imp } = await run([inline]);
    expect(imp.calls).not.toContain('@webnubs/player/embed');
  });

  it('lands an inline import failure in each inline placement while frame placements still mount', async () => {
    const { texts } = await run([inline, frame, inline], ['@webnubs/viewer']);
    expect(texts).toEqual(['boot failed: cannot load @webnubs/viewer', 'framed', 'boot failed: cannot load @webnubs/viewer']);
  });

  it('lands an adapter import failure the same way', async () => {
    const { texts } = await run([inline, frame], ['@webnubs/player/adapter']);
    expect(texts).toEqual(['boot failed: cannot load @webnubs/player/adapter', 'framed']);
  });

  it('lands an embed import failure only in frame placements', async () => {
    const { texts } = await run([inline, frame], ['@webnubs/player/embed']);
    expect(texts).toEqual(['mounted 1 of 1 widget(s)', 'boot failed: cannot load @webnubs/player/embed']);
  });

  it('ignores an unreadable block when deciding what to import', async () => {
    const [placement] = page([frame]);
    placement.querySelector('[data-grout-data]').textContent = '{';
    const imp = importer();
    await loadDependencies([readBlock(placement)], imp);
    expect(imp).not.toHaveBeenCalled();
  });
});
