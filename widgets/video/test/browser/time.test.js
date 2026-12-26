// Time spent on the video: how far the learner got, reported a quarter at a time, with two
// counts beside each report: the clock time the video was playing, and how much of it went by.
// A host that cares can tell a watcher from a skipper. The video still records nothing about
// its questions; those report for themselves.
import { afterEach, describe, expect, it } from 'vitest';

import { clock, mountVideo, settle, timeOf, watch } from './fixture.js';

/** A video of 370 seconds with no intermissions, so nothing stops it. */
const PLAIN = { slots: [] };

let video;
afterEach(() => video?.cleanup());

async function playing(pushed = PLAIN) {
  video = await mountVideo(pushed);
  video.root.querySelector('button.play').click();
  video.player.state('playing');
  await settle(video.element);
  return video;
}

describe('time spent on the video', () => {
  it('records nothing for pressing play, and starts no attempt', async () => {
    await playing();
    expect(video.host.events).toEqual([]);
  });

  it('reports each quarter passed, with the time beside it and nothing of its questions', async () => {
    await playing();
    await watch(video, 0, 93);

    expect(video.host.events).toEqual([
      {
        verb: 'progress.changed',
        payload: { progress: 0.25 },
        extensions: { 'webnubs.media': { secondsSpent: 93, secondsPlayed: 93 } },
      },
    ]);
  });

  it('reports the end once, as progress and never as a result', async () => {
    await playing();
    await watch(video, 0, 370);
    video.player.state('ended');
    await settle(video.element);

    expect(video.host.events.map((event) => event.verb)).toEqual([
      'progress.changed',
      'progress.changed',
      'progress.changed',
      'progress.changed',
    ]);
    expect(video.host.events.map((event) => event.payload.progress)).toEqual([0.25, 0.5, 0.75, 1]);
    expect(timeOf(video.host.events.at(-1))).toEqual({ secondsSpent: 370, secondsPlayed: 370 });

    video.player.state('playing');
    video.player.state('ended');
    await settle(video.element);
    expect(video.host.events).toHaveLength(4);
  });

  it('shows a learner who skipped to the end for what they watched', async () => {
    await playing();
    await watch(video, 0, 2);
    const slider = video.root.querySelector('input.scrubber');
    slider.value = '368';
    slider.dispatchEvent(new Event('input'));
    video.player.time(368);
    await watch(video, 368, 370);
    video.player.state('ended');
    await settle(video.element);

    expect(video.host.events.at(-1).payload).toEqual({ progress: 1 });
    expect(timeOf(video.host.events.at(-1))).toEqual({ secondsSpent: 4, secondsPlayed: 4 });
  });

  it('tells a fast watcher apart: half the clock, the whole stretch', async () => {
    await playing();
    video.root.querySelector('select.rate').value = '2';
    video.root.querySelector('select.rate').dispatchEvent(new Event('change'));
    await watch(video, 0, 100, 500);
    video.root.querySelector('button.play').click();
    await settle(video.element);

    expect(video.host.writes.at(-1).payload).toEqual({ q: 1, t: 50, l: 100 });
  });

  it('does not count the clock while an intermission is open', async () => {
    await playing({ slots: [{ slotId: 'check', label: 'Check-in', at: 30 }] });
    await watch(video, 0, 30);
    expect(video.element.open).toBe('check');
    video.player.state('paused');
    clock.at += 60_000;
    video.root.querySelector('button.continue').click();
    video.player.state('playing');
    await watch(video, 30, 93);

    expect(timeOf(video.host.events[0])).toEqual({ secondsSpent: 93, secondsPlayed: 93 });
  });

  it('saves the reports made and the two counts, and nothing else', async () => {
    await playing();
    await watch(video, 0, 100);
    video.root.querySelector('button.play').click();
    video.player.state('paused');
    await settle(video.element);

    expect(video.host.writes.at(-1)).toEqual({
      stateVersion: 1,
      payload: { q: 1, t: 100, l: 100 },
    });
  });

  it('goes on from what a returning learner had, and repeats no report', async () => {
    await playing({
      slots: [],
      stored: { stateVersion: 1, payload: { q: 2, t: 200, l: 190 } },
    });
    await watch(video, 0, 190);
    expect(video.host.events).toEqual([]);

    video.player.time(280);
    await watch(video, 280, 281);
    expect(video.host.events).toHaveLength(1);
    expect(video.host.events[0].payload).toEqual({ progress: 0.75 });
    // The 200 and 190 they had, and the 190 seconds watched now. The jump to 280 adds nothing.
    expect(timeOf(video.host.events[0])).toEqual({ secondsSpent: 390, secondsPlayed: 380 });
  });

  it('does not count the clock while the video waits for more of itself', async () => {
    await playing();
    await watch(video, 0, 10);
    video.player.state('buffering');
    clock.at += 30_000;
    video.player.state('playing');
    await watch(video, 10, 93);

    expect(timeOf(video.host.events[0])).toEqual({ secondsSpent: 93, secondsPlayed: 93 });
  });

  it('stops counting, and saves, when the player fails mid-play', async () => {
    await playing();
    await watch(video, 0, 20);
    video.player.fail(150);
    await settle(video.element);
    expect(video.host.writes.at(-1).payload).toEqual({ q: 0, t: 20, l: 20 });

    clock.at += 60_000;
    video.element.remove();
    await settle(video.element);
    expect(video.host.writes.at(-1).payload).toEqual({ q: 0, t: 20, l: 20 });
  });

  it('does not report the end for a stopped video dragged to its end', async () => {
    video = await mountVideo(PLAIN);
    video.player.time(0);
    await settle(video.element);
    const slider = video.root.querySelector('input.scrubber');
    slider.value = '370';
    slider.dispatchEvent(new Event('input'));
    video.player.time(370);
    video.player.state('ended');
    await settle(video.element);

    expect(video.host.events).toEqual([]);
  });

  it('keeps what a returning learner had when they pause before the host has answered', async () => {
    let open = () => {};
    const gate = new Promise((resolve) => {
      open = resolve;
    });
    await playing({
      slots: [],
      gate,
      stored: { stateVersion: 1, payload: { q: 4, t: 3000, l: 2900 } },
    });
    await watch(video, 0, 2);
    video.root.querySelector('button.play').click();
    await settle(video.element);
    expect(video.host.writes).toEqual([]);

    open();
    await settle(video.element);
    expect(video.host.writes).toEqual([{ stateVersion: 1, payload: { q: 4, t: 3002, l: 2902 } }]);
  });

  it('discards a saved record it cannot read, and counts from nothing', async () => {
    await playing({ slots: [], stored: { stateVersion: 1, payload: { q: 9, t: -1, l: 0 } } });
    await watch(video, 0, 93);
    expect(timeOf(video.host.events[0])).toEqual({ secondsSpent: 93, secondsPlayed: 93 });
  });

  it('saves what was watched when the element is taken off the page mid-play', async () => {
    await playing();
    await watch(video, 0, 40);
    video.element.remove();
    await settle(video.element);

    expect(video.host.writes.at(-1)).toEqual({ stateVersion: 1, payload: { q: 0, t: 40, l: 40 } });
  });
});
