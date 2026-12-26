// What is reported: the attempt, progress, and completion. Never a response or a score.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { boatConfig, mount, open, recordingHost, verbs } from './fixture.js';

let host;
const mounted = [];
const track = (element) => {
  mounted.push(element);
  return element;
};

beforeEach(() => {
  host = recordingHost();
});

afterEach(() => {
  for (const element of mounted.splice(0)) element.parentElement.remove();
  host.detach();
});

const progress = () =>
  host.events
    .filter((event) => event.verb === 'progress.changed')
    .map((event) => event.payload.progress);

describe('telemetry', () => {
  it('reports nothing until a region is opened', async () => {
    track(await mount(boatConfig()));
    expect(host.events).toEqual([]);
  });

  it('starts the attempt on the first open, then reports progress', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 1);
    expect(verbs(host)).toEqual(['attempt.started', 'progress.changed']);
    expect(host.events[1].payload).toEqual({ progress: 1 / 3 });
  });

  it('reports progress each time it grows, and completion once every region has been opened', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 0);
    await open(element, 2);
    await open(element, 1);
    expect(verbs(host)).toEqual([
      'attempt.started',
      'progress.changed',
      'progress.changed',
      'progress.changed',
      'result.unscored',
    ]);
    expect(progress()).toEqual([1 / 3, 2 / 3, 1]);
    expect(host.events.at(-1).payload).toEqual({});
  });

  it('reports nothing for closing or for opening a region again', async () => {
    const element = track(await mount(boatConfig()));
    await open(element, 0);
    const count = host.events.length;
    await open(element, 0);
    await open(element, 0);
    await open(element, 0);
    expect(host.events).toHaveLength(count);
  });

  it('reports completion once, however often regions are opened afterwards', async () => {
    const element = track(await mount(boatConfig()));
    for (const index of [0, 1, 2, 0, 1, 2, 2]) await open(element, index);
    expect(verbs(host).filter((verb) => verb === 'result.unscored')).toHaveLength(1);
  });

  it('completes a one-region image on its first open', async () => {
    const config = boatConfig();
    config.regions.length = 1;
    const element = track(await mount(config));
    await open(element, 0);
    expect(verbs(host)).toEqual(['attempt.started', 'progress.changed', 'result.unscored']);
    expect(progress()).toEqual([1]);
  });

  it('does not start the attempt again for a learner who comes back', async () => {
    host.detach();
    host = recordingHost({ stored: { stateVersion: 1, payload: { o: [0] } } });
    const element = track(await mount(boatConfig()));
    await open(element, 1);
    expect(verbs(host)).toEqual(['progress.changed']);
    expect(host.events[0].payload).toEqual({ progress: 2 / 3 });
  });

  it('never reports a response or a score', async () => {
    const element = track(await mount(boatConfig()));
    for (const index of [0, 1, 2]) await open(element, index);
    expect(verbs(host)).not.toContain('item.responded');
    expect(verbs(host)).not.toContain('result.scored');
  });
});
