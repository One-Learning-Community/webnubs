import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  clip,
  listenTo,
  mount,
  one,
  play,
  progress,
  recordingHost,
  settle,
  verbs,
} from './fixture.js';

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

async function ready(config = clip(), duration = 60) {
  const element = track(await mount(config));
  element.player.ready(duration);
  await settle(element);
  return element;
}

describe('telemetry', () => {
  it('reports nothing until the learner plays', async () => {
    await ready();
    expect(host.events).toEqual([]);
    expect(host.writes).toEqual([]);
  });

  it('starts the attempt on the first play, and only then', async () => {
    const element = await ready();
    await play(element);
    expect(verbs(host)).toEqual(['attempt.started']);

    one(element, 'button.play').click();
    element.player.state('paused');
    await settle(element);
    await play(element);
    expect(verbs(host)).toEqual(['attempt.started']);
  });

  it('reports progress at each quarter of the recording, once each', async () => {
    const element = await ready();
    await play(element);
    for (const second of [5, 14, 15, 16, 29, 31, 44, 45, 59]) await listenTo(element, second);

    expect(progress(host)).toEqual([0.25, 0.5, 0.75]);
    expect(verbs(host)).not.toContain('result.unscored');
  });

  it('reports the whole recording and completion when it ends', async () => {
    const element = await ready();
    await play(element);
    for (const second of [15, 30, 45, 60]) await listenTo(element, second);
    element.player.state('ended');
    await settle(element);

    expect(verbs(host)).toEqual([
      'attempt.started',
      'progress.changed',
      'progress.changed',
      'progress.changed',
      'progress.changed',
      'result.unscored',
    ]);
    expect(progress(host)).toEqual([0.25, 0.5, 0.75, 1]);
    expect(host.events.at(-1).payload).toEqual({});
  });

  it('does not count moving the slider to the end, while stopped, as finishing', async () => {
    // A browser reports that a recording ended when a stopped one is moved to its end.
    const element = await ready();
    const slider = one(element, 'input.scrubber');
    slider.value = '60';
    slider.dispatchEvent(new Event('input'));
    element.player.time(60, 60);
    element.player.state('ended');
    await settle(element);

    expect(host.events).toEqual([]);
    expect(host.writes).toEqual([]);
  });

  it('counts from where a learner skips to, once they play from there', async () => {
    const element = await ready();
    const slider = one(element, 'input.scrubber');
    slider.value = '50';
    slider.dispatchEvent(new Event('input'));
    element.player.time(50, 60);
    await settle(element);
    expect(progress(host)).toEqual([]);

    await play(element);
    await listenTo(element, 51);
    expect(progress(host)).toEqual([0.75]);

    await listenTo(element, 60);
    element.player.state('paused');
    element.player.state('ended');
    await settle(element);
    expect(progress(host)).toEqual([0.75, 1]);
    expect(verbs(host).at(-1)).toBe('result.unscored');
  });

  it('reports completion once, however often the recording is played again', async () => {
    const element = await ready();
    await play(element);
    element.player.state('ended');
    await settle(element);
    const count = host.events.length;

    await play(element);
    for (const second of [15, 30, 45, 60]) await listenTo(element, second);
    element.player.state('ended');
    await settle(element);

    expect(host.events).toHaveLength(count);
    expect(verbs(host).filter((verb) => verb === 'result.unscored')).toHaveLength(1);
  });

  it('reports no progress by quarters while the length is unknown, and still completes', async () => {
    const element = track(await mount(clip()));
    element.player.dispatchEvent(new CustomEvent('ready'));
    await play(element);
    element.player.dispatchEvent(
      new CustomEvent('time', { detail: { current: 500, duration: null } }),
    );
    await settle(element);
    expect(progress(host)).toEqual([]);

    element.player.state('ended');
    await settle(element);
    expect(progress(host)).toEqual([1]);
    expect(verbs(host).at(-1)).toBe('result.unscored');
  });

  it('never reports a response or a score', async () => {
    const element = await ready();
    await play(element);
    for (const second of [15, 30, 45, 60]) await listenTo(element, second);
    element.player.state('ended');
    await settle(element);

    expect(verbs(host)).not.toContain('item.responded');
    expect(verbs(host)).not.toContain('result.scored');
  });
});
