import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  clip,
  hear,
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

function returning(stored) {
  host.detach();
  host = recordingHost({ stored });
}

describe('saved state', () => {
  it('saves at each quarter, on pause and at the end', async () => {
    const element = track(await mount(clip()));
    element.player.ready(60);
    await play(element);
    await listenTo(element, 16);
    expect(host.writes).toEqual([{ stateVersion: 1, payload: { p: 16 } }]);

    await listenTo(element, 20);
    one(element, 'button.play').click();
    element.player.state('paused');
    await settle(element);
    expect(host.writes.at(-1)).toEqual({ stateVersion: 1, payload: { p: 20 } });

    await play(element);
    await listenTo(element, 60);
    element.player.state('ended');
    await settle(element);
    expect(host.writes.at(-1)).toEqual({ stateVersion: 1, payload: { p: 60, c: 1 } });
  });

  it('ends with the finished mark saved, as a browser ends a recording: a pause, then the end', async () => {
    // Found on grout-host: the two saves went out together, the earlier one landed last, and a
    // learner who finished came back unfinished. The base now sends one write at a time.
    const element = track(await mount(clip()));
    element.player.ready(60);
    await play(element);
    await listenTo(element, 60);
    element.player.state('paused');
    element.player.state('ended');
    await settle(element);

    expect(host.writes.at(-1)).toEqual({ stateVersion: 1, payload: { p: 60, c: 1 } });
    expect(host.stored).toEqual({ stateVersion: 1, payload: { p: 60, c: 1 } });
  });

  it('does not save on a pause that added nothing', async () => {
    const element = track(await mount(clip()));
    element.player.ready(60);
    await play(element);
    element.player.state('paused');
    await settle(element);

    expect(host.writes).toEqual([]);
  });

  it('picks up where a returning learner got to, without starting the attempt again', async () => {
    returning({ stateVersion: 1, payload: { p: 20 } });
    const element = track(await mount(clip()));
    element.player.ready(60);
    await settle(element);

    expect(element.player.calls).toContainEqual(['seek', 20]);
    expect(one(element, '.time').textContent.trim()).toBe('0:20 of 1:00');

    await play(element);
    await listenTo(element, 31);
    expect(verbs(host)).toEqual(['progress.changed']);
    expect(progress(host)).toEqual([0.5]);
  });

  it('picks up when the saved state arrives after the player is ready', async () => {
    host.detach();
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    host = recordingHost({ stored: { stateVersion: 1, payload: { p: 20 } }, gate });
    const element = track(await mount(clip()));
    element.player.ready(60);
    await settle(element);
    expect(element.player.calls.filter((call) => call[0] === 'seek')).toEqual([]);

    release();
    await settle(element);
    expect(element.player.calls.filter((call) => call[0] === 'seek')).toEqual([['seek', 20]]);
    expect(one(element, '.time').textContent.trim()).toBe('0:20 of 1:00');
  });

  it('keeps what a returning learner had when they play and pause before the host has answered', async () => {
    host.detach();
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    host = recordingHost({ stored: { stateVersion: 1, payload: { p: 40, t: 300, l: 280 } }, gate });
    const element = track(await mount(clip()));
    element.player.ready(60);
    await play(element);
    await hear(element, 0, 2);
    one(element, 'button.play').click();
    element.player.state('paused');
    await settle(element);
    // Nothing is written over a record the widget has not seen yet.
    expect(host.writes).toEqual([]);

    release();
    await settle(element);
    expect(host.writes).toEqual([{ stateVersion: 1, payload: { p: 40, t: 302, l: 282 } }]);
    // Nothing moved under the learner.
    expect(element.player.calls.filter((call) => call[0] === 'seek')).toEqual([]);
  });

  it('starts a finished recording from the beginning, and reports nothing more', async () => {
    returning({ stateVersion: 1, payload: { p: 60, c: 1 } });
    const element = track(await mount(clip()));
    element.player.ready(60);
    await play(element);
    for (const second of [15, 30, 45, 60]) await listenTo(element, second);
    element.player.state('ended');
    await settle(element);

    expect(element.player.calls.filter((call) => call[0] === 'seek')).toEqual([]);
    expect(host.events).toEqual([]);
  });

  it('keeps a saved position inside a shorter recording', async () => {
    returning({ stateVersion: 1, payload: { p: 500 } });
    const element = track(await mount(clip()));
    element.player.ready(60);
    await settle(element);

    // A second short of the end: moving a stopped recording to its very end ends it.
    expect(element.player.calls).toContainEqual(['seek', 59]);
  });

  it.for([
    ['legacy-record: the flat shape an earlier version saved', { v: 1, p: 20 }, 'uninterpretable'],
    ['a record of another version', { stateVersion: 9, payload: { p: 20 } }, 'unknown-version'],
    [
      'a payload with a key it does not know',
      { stateVersion: 1, payload: { p: 20, x: 1 } },
      'uninterpretable',
    ],
  ])('discards %s, and says so', async ([, stored, reason]) => {
    returning(stored);
    const reasons = [];
    const heard = (event) => reasons.push(event.detail.reason);
    document.addEventListener('webnubs-state-discarded', heard);
    try {
      const element = track(await mount(clip()));
      element.player.ready(60);
      await settle(element);

      expect(reasons).toEqual([reason]);
      expect(element.player.calls.filter((call) => call[0] === 'seek')).toEqual([]);
      expect(one(element, '.time').textContent.trim()).toBe('0:00 of 1:00');
    } finally {
      document.removeEventListener('webnubs-state-discarded', heard);
    }
  });
});
