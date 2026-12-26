// The two counts of time the widget sends beside its events: the clock time the recording was
// playing, and how much of the recording went by. Neither changes what counts as progress or as
// finishing. They are there so a host that cares can tell a listener from a skipper.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { clip, clock, hear, mount, one, play, recordingHost, settle, timeOf } from './fixture.js';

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

const named = (verb) => host.events.filter((event) => event.verb === verb);

async function pause(element) {
  one(element, 'button.play').click();
  element.player.state('paused');
  await settle(element);
}

function seekTo(element, seconds) {
  const slider = one(element, 'input.scrubber');
  slider.value = String(seconds);
  slider.dispatchEvent(new Event('input'));
  element.player.time(seconds, 60);
}

describe('time spent', () => {
  it('travels with each progress report, under a namespace and nowhere else', async () => {
    const element = await ready();
    await play(element);
    await hear(element, 0, 15);

    const [event] = named('progress.changed');
    expect(event).toEqual({
      verb: 'progress.changed',
      payload: { progress: 0.25 },
      extensions: { 'webnubs.media': { secondsSpent: 15, secondsPlayed: 15 } },
    });
  });

  it('says nothing of time when the attempt starts', async () => {
    const element = await ready();
    await play(element);
    expect(host.events).toEqual([{ verb: 'attempt.started', payload: {} }]);
  });

  it('travels with the end of the recording, on both of its events', async () => {
    const element = await ready();
    await play(element);
    await hear(element, 0, 60);
    // As a browser ends a recording: a pause, then the end.
    element.player.state('paused');
    element.player.state('ended');
    await settle(element);

    const whole = { secondsSpent: 60, secondsPlayed: 60 };
    expect(timeOf(named('progress.changed').at(-1))).toEqual(whole);
    expect(timeOf(named('result.unscored')[0])).toEqual(whole);
    expect(named('result.unscored')[0].payload).toEqual({});
  });

  it('shows a learner who skipped to the end for what they heard', async () => {
    const element = await ready();
    seekTo(element, 50);
    await play(element);
    await hear(element, 50, 60);
    element.player.state('ended');
    await settle(element);

    expect(timeOf(named('result.unscored')[0])).toEqual({ secondsSpent: 10, secondsPlayed: 10 });
  });

  it('does not count a jump made while playing as recording heard', async () => {
    const element = await ready();
    await play(element);
    await hear(element, 0, 5);
    seekTo(element, 50);
    await hear(element, 50, 60);
    element.player.state('ended');
    await settle(element);

    expect(timeOf(named('result.unscored')[0])).toEqual({ secondsSpent: 15, secondsPlayed: 15 });
  });

  it('does not count a short jump made while playing, which the clock alone could not tell', async () => {
    const element = await ready();
    await play(element);
    await hear(element, 0, 5);
    clock.at += 1000;
    seekTo(element, 8);
    await hear(element, 8, 10);
    await pause(element);

    expect(host.writes.at(-1)).toEqual({ stateVersion: 1, payload: { p: 10, t: 8, l: 7 } });
  });

  it('does not count the clock while the recording waits for more of the file', async () => {
    const element = await ready();
    await play(element);
    await hear(element, 0, 5);
    element.player.state('buffering');
    clock.at += 4000;
    element.player.state('playing');
    await hear(element, 5, 15);

    expect(one(element, 'button.pause, button.play')).not.toBeNull();
    expect(timeOf(named('progress.changed')[0])).toEqual({ secondsSpent: 15, secondsPlayed: 15 });
  });

  it('times a fast listener by the speed they chose, through a silence', async () => {
    const element = await ready();
    const speed = one(element, 'select');
    speed.value = '2';
    speed.dispatchEvent(new Event('change', { bubbles: true }));
    await play(element);
    clock.at += 15_000;
    element.player.time(30, 60);
    await settle(element);

    expect(timeOf(named('progress.changed').at(-1))).toEqual({
      secondsSpent: 15,
      secondsPlayed: 30,
    });
  });

  it('tells a fast listener apart: half the clock, the whole recording', async () => {
    const element = await ready();
    await play(element);
    await hear(element, 0, 60, 500);
    element.player.state('ended');
    await settle(element);

    expect(timeOf(named('result.unscored')[0])).toEqual({ secondsSpent: 30, secondsPlayed: 60 });
  });

  it('does not count the clock while the recording is stopped', async () => {
    const element = await ready();
    await play(element);
    await hear(element, 0, 10);
    await pause(element);
    clock.at += 60_000;
    await play(element);
    await hear(element, 10, 15);

    expect(timeOf(named('progress.changed')[0])).toEqual({ secondsSpent: 15, secondsPlayed: 15 });
  });

  it('is saved, so a returning learner goes on from what they had', async () => {
    const element = await ready();
    await play(element);
    await hear(element, 0, 20);
    await pause(element);
    expect(host.writes.at(-1)).toEqual({ stateVersion: 1, payload: { p: 20, t: 20, l: 20 } });
    const stored = host.stored;
    element.parentElement.remove();
    mounted.length = 0;
    host.detach();

    host = recordingHost({ stored });
    const back = await ready();
    await play(back);
    await hear(back, 20, 30);
    expect(timeOf(named('progress.changed')[0])).toEqual({ secondsSpent: 30, secondsPlayed: 30 });
  });

  it('saves a second listen on pause, though the learner got no further', async () => {
    const element = await ready();
    await play(element);
    await hear(element, 0, 20);
    await pause(element);
    const writes = host.writes.length;

    seekTo(element, 0);
    await play(element);
    await hear(element, 0, 10);
    await pause(element);

    expect(host.writes).toHaveLength(writes + 1);
    expect(host.writes.at(-1)).toEqual({ stateVersion: 1, payload: { p: 20, t: 30, l: 30 } });
  });

  it('saves what was heard when the element is taken off the page mid-play', async () => {
    const element = await ready();
    await play(element);
    await hear(element, 0, 10);
    clock.at += 1000;
    element.parentElement.remove();
    mounted.length = 0;
    await settle();

    expect(host.writes.at(-1)).toEqual({ stateVersion: 1, payload: { p: 10, t: 11, l: 10 } });
  });

  it('saves a second listen right through, and reports nothing more for it', async () => {
    const element = await ready();
    await play(element);
    await hear(element, 0, 60);
    element.player.state('ended');
    await settle(element);
    const events = host.events.length;

    seekTo(element, 0);
    await play(element);
    await hear(element, 0, 60);
    element.player.state('ended');
    await settle(element);

    expect(host.events).toHaveLength(events);
    expect(host.writes.at(-1)).toEqual({
      stateVersion: 1,
      payload: { p: 60, c: 1, t: 120, l: 120 },
    });
  });
});
