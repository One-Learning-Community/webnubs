// packages/viewer/test/browser/live-region-option.test.js
// An embedder that keeps the live region outside the viewer's document (a framed page, where
// the region must sit in the outer page, A11Y-004 / plan §1.9) hands the viewer a stand-in.
// The queue, its task separation and the blank-before-identical repair stay in the viewer;
// only the writes leave.
import { afterEach, describe, expect, it } from 'vitest';
import { createViewer } from '../../src/index.js';

const roots = [];
const built = [];
afterEach(() => {
  while (built.length > 0) built.pop().destroy();
  while (roots.length > 0) roots.pop().remove();
});

function viewerRoot() {
  const root = document.createElement('div');
  document.body.append(root);
  roots.push(root);
  return root;
}

function manualScheduler() {
  let queued = [];
  return {
    schedule: (run) => queued.push(run),
    /** One task per call: runs what is queued now, not what that queues. */
    turn() {
      const now = queued;
      queued = [];
      for (const run of now) run();
    },
    flush(rounds = 30) {
      for (let i = 0; i < rounds && queued.length > 0; i += 1) this.turn();
    },
  };
}

function recordingRegion() {
  const writes = [];
  let text = '';
  return {
    writes,
    get textContent() {
      return text;
    },
    set textContent(value) {
      text = value;
      writes.push(value);
    },
  };
}

const adapter = () => ({
  capacityBytes: 1_000_000,
  capacityProvenance: 'test-declared',
  readState: async () => ({ ok: true, found: false }),
  writeState: async () => ({ ok: true }),
  recordEvent: () => {},
});

const EMPTY = Object.freeze({ contentInstanceId: 'c', widgets: [] });

describe('createViewer({ liveRegion })', () => {
  it('creates no region of its own and writes to the one it was given', async () => {
    const root = viewerRoot();
    const region = recordingRegion();
    const clock = manualScheduler();
    const viewer = createViewer({
      origins: { primary: 'https://cdn.example.test/' },
      root,
      content: EMPTY,
      adapter: adapter(),
      logger: { error: () => {} },
      schedule: clock.schedule,
      liveRegion: region,
    });
    built.push(viewer);
    await viewer.boot();

    expect(root.querySelectorAll('[data-wn-live-region], [aria-live]')).toHaveLength(0);

    viewer.internals.announcer.announce(root, 'saved');
    clock.flush();
    expect(region.writes).toEqual(['saved']);
  });

  it('keeps the blank-before-identical repair, one write per task', async () => {
    const root = viewerRoot();
    const region = recordingRegion();
    const clock = manualScheduler();
    const viewer = createViewer({
      origins: { primary: 'https://cdn.example.test/' },
      root,
      content: EMPTY,
      adapter: adapter(),
      logger: { error: () => {} },
      schedule: clock.schedule,
      liveRegion: region,
    });
    built.push(viewer);
    await viewer.boot();

    viewer.internals.announcer.announce(root, 'saved');
    clock.flush();
    viewer.internals.announcer.announce(root, 'saved');

    const perTask = [];
    for (let i = 0; i < 10; i += 1) {
      const before = region.writes.length;
      clock.turn();
      perTask.push(region.writes.length - before);
    }
    expect(region.writes).toEqual(['saved', '', 'saved']);
    expect(Math.max(...perTask)).toBe(1);
  });

  it('leaves a given region alone on destroy', async () => {
    const region = recordingRegion();
    const viewer = createViewer({
      origins: { primary: 'https://cdn.example.test/' },
      root: viewerRoot(),
      content: EMPTY,
      adapter: adapter(),
      logger: { error: () => {} },
      liveRegion: region,
    });
    await viewer.boot();
    expect(() => viewer.destroy()).not.toThrow();
  });
});
