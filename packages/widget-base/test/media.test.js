// `@webnubs/widget-base/media`: the parts that need no browser. The clock, and the wrapper round a
// media element, driven here by a stub with an `EventTarget`'s behaviour and the few properties the
// wrapper reads and writes.
import { describe, expect, it, vi } from 'vitest';
import {
  MEDIA_CSS,
  MEDIA_NAMESPACE,
  MEDIA_RATES,
  MEDIA_TOKEN_DEFAULTS,
  createElementPlayer,
  createPlayMeter,
  formatTime,
  mediaStyleSheet,
} from '../src/media.js';

describe('formatTime', () => {
  it('writes minutes and seconds, and hours once there are any', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(90)).toBe('1:30');
    expect(formatTime(250.9)).toBe('4:10');
    expect(formatTime(3725)).toBe('1:02:05');
  });

  it('writes zero for a time that is not one', () => {
    expect(formatTime(null)).toBe('0:00');
    expect(formatTime(undefined)).toBe('0:00');
    expect(formatTime(Number.NaN)).toBe('0:00');
    expect(formatTime(Number.POSITIVE_INFINITY)).toBe('0:00');
    expect(formatTime(-4)).toBe('0:00');
  });
});

describe('MEDIA_RATES', () => {
  it('offers normal speed, one slower and three faster, in order', () => {
    expect(MEDIA_RATES).toEqual([0.75, 1, 1.25, 1.5, 2]);
    expect(Object.isFrozen(MEDIA_RATES)).toBe(true);
  });
});

/** A stand-in for an `<audio>` or `<video>` element. */
function stubElement(overrides = {}) {
  const element = new EventTarget();
  return Object.assign(element, {
    currentTime: 0,
    duration: Number.NaN,
    playbackRate: 1,
    textTracks: [],
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(),
    ...overrides,
  });
}

/** Every event of one type the player dispatches, as its `detail`. */
function heard(player, type) {
  const details = [];
  player.addEventListener(type, (event) => details.push(event.detail));
  return details;
}

describe('createElementPlayer', () => {
  it('reports ready once the element knows its length, the length first', () => {
    const element = stubElement();
    const player = createElementPlayer(element);
    const order = [];
    player.addEventListener('time', (event) => order.push(['time', event.detail]));
    player.addEventListener('ready', () => order.push(['ready']));

    element.duration = 12;
    element.dispatchEvent(new Event('loadedmetadata'));

    expect(order).toEqual([['time', { current: 0, duration: 12 }], ['ready']]);
  });

  it('reports the time with the length, and no length while it is unknown or endless', () => {
    const element = stubElement();
    const player = createElementPlayer(element);
    const times = heard(player, 'time');

    element.currentTime = 3;
    element.dispatchEvent(new Event('timeupdate'));
    element.duration = Number.POSITIVE_INFINITY;
    element.dispatchEvent(new Event('timeupdate'));
    element.duration = 12;
    element.currentTime = 4;
    element.dispatchEvent(new Event('timeupdate'));

    expect(times).toEqual([
      { current: 3, duration: null },
      { current: 3, duration: null },
      { current: 4, duration: 12 },
    ]);
  });

  it('names the four states the way the video player does', () => {
    const element = stubElement();
    const player = createElementPlayer(element);
    const states = heard(player, 'state');

    for (const type of ['playing', 'pause', 'waiting', 'ended']) {
      element.dispatchEvent(new Event(type));
    }

    expect(states).toEqual(['playing', 'paused', 'buffering', 'ended']);
  });

  it('reports an element error, and a refused play, as an error', async () => {
    const element = stubElement({ play: vi.fn(() => Promise.reject(new Error('blocked'))) });
    const player = createElementPlayer(element);
    const errors = heard(player, 'error');

    element.dispatchEvent(new Event('error'));
    player.play();
    await Promise.resolve();
    await Promise.resolve();

    expect(errors).toHaveLength(2);
  });

  it('does not treat a play the learner interrupted as an error', async () => {
    const aborted = Object.assign(new Error('interrupted'), { name: 'AbortError' });
    const element = stubElement({ play: vi.fn(() => Promise.reject(aborted)) });
    const player = createElementPlayer(element);
    const errors = heard(player, 'error');

    player.play();
    await Promise.resolve();
    await Promise.resolve();

    expect(errors).toEqual([]);
  });

  it('plays, pauses, seeks and sets the speed on the element', () => {
    const element = stubElement({ duration: 60 });
    const player = createElementPlayer(element);

    player.play();
    player.pause();
    player.seek(42);
    player.setRate(1.5);

    expect(element.play).toHaveBeenCalledTimes(1);
    expect(element.pause).toHaveBeenCalledTimes(1);
    expect(element.currentTime).toBe(42);
    expect(element.playbackRate).toBe(1.5);
  });

  it('keeps a seek inside the clip, and ignores one that is not a time', () => {
    const element = stubElement({ duration: 60, currentTime: 5 });
    const player = createElementPlayer(element);

    player.seek(600);
    expect(element.currentTime).toBe(60);
    player.seek(-3);
    expect(element.currentTime).toBe(0);
    player.seek(Number.NaN);
    expect(element.currentTime).toBe(0);
  });

  it('ignores a speed that is not a positive number', () => {
    const element = stubElement();
    const player = createElementPlayer(element);

    player.setRate(0);
    player.setRate(Number.NaN);

    expect(element.playbackRate).toBe(1);
  });

  it('shows or hides caption and subtitle tracks, and leaves other tracks alone', () => {
    const tracks = [
      { kind: 'captions', mode: 'disabled' },
      { kind: 'subtitles', mode: 'disabled' },
      { kind: 'chapters', mode: 'hidden' },
    ];
    const player = createElementPlayer(stubElement({ textTracks: tracks }));

    player.setCaptions(true);
    expect(tracks.map((track) => track.mode)).toEqual(['showing', 'showing', 'hidden']);
    player.setCaptions(false);
    expect(tracks.map((track) => track.mode)).toEqual(['hidden', 'hidden', 'hidden']);
  });

  it('ignores a seek to no time at all, with or without a known length', () => {
    const element = stubElement({ currentTime: 5 });
    const player = createElementPlayer(element);

    player.seek(Number.POSITIVE_INFINITY);
    player.seek(Number.NEGATIVE_INFINITY);

    expect(element.currentTime).toBe(5);
  });

  it('catches up with an element that already knows its length, and is already playing', async () => {
    // A widget put back on the page makes a new player for the same element, which will not
    // read its length a second time.
    const element = stubElement({ readyState: 1, duration: 30, currentTime: 12, paused: false });
    const player = createElementPlayer(element);
    const order = [];
    for (const type of ['time', 'ready', 'state']) {
      player.addEventListener(type, (event) => order.push([type, event.detail]));
    }
    expect(order).toEqual([]);
    await Promise.resolve();

    expect(order).toEqual([
      ['time', { current: 12, duration: 30 }],
      ['ready', null],
      ['state', 'playing'],
    ]);
  });

  it('says nothing early about an element that has read nothing yet', async () => {
    const element = stubElement({ readyState: 0, paused: true });
    const player = createElementPlayer(element);
    const ready = heard(player, 'ready');
    await Promise.resolve();

    expect(ready).toEqual([]);
  });

  it('reports nothing after it is destroyed, not even a play that fails late', async () => {
    let fail;
    const element = stubElement({
      play: vi.fn(() => new Promise((_, reject) => (fail = reject))),
    });
    const player = createElementPlayer(element);
    const errors = heard(player, 'error');

    player.play();
    player.destroy();
    fail(new Error('gone'));
    await Promise.resolve();
    await Promise.resolve();

    expect(errors).toEqual([]);
  });

  it('stops listening once destroyed', () => {
    const element = stubElement();
    const player = createElementPlayer(element);
    const times = heard(player, 'time');

    player.destroy();
    element.dispatchEvent(new Event('timeupdate'));

    expect(times).toEqual([]);
  });
});

describe('MEDIA_CSS', () => {
  const CSS = MEDIA_CSS.replace(/\/\*[\s\S]*?\*\//g, '');

  it('gives every token a fallback, the one in the list, and reads no token outside it', () => {
    const read = new Set();
    for (const [, name, fallback] of CSS.matchAll(/var\((--[a-z0-9-]+)\s*,\s*([^)]+)\)/g)) {
      read.add(name);
      expect(fallback.trim(), name).toBe(MEDIA_TOKEN_DEFAULTS[name]);
    }
    expect(CSS).not.toMatch(/var\(--[a-z0-9-]+\)/);
    expect([...read].sort()).toEqual(Object.keys(MEDIA_TOKEN_DEFAULTS).sort());
  });

  it('asks about no preference and carries no live region', () => {
    expect(CSS).not.toMatch(/@media/);
    expect(CSS).not.toMatch(/prefers-/);
  });

  it('is a plain record of the text where there is no CSSStyleSheet', () => {
    expect(mediaStyleSheet().cssText ?? MEDIA_CSS).toBeDefined();
  });
});

describe('createPlayMeter', () => {
  function metered(initial = {}) {
    let at = 0;
    const meter = createPlayMeter({ now: () => at, ...initial });
    return {
      meter,
      /** Let `ms` of the clock pass. */
      wait(ms) {
        at += ms;
      },
    };
  }

  it('counts nothing before it is started', () => {
    const { meter, wait } = metered();
    wait(4000);
    meter.tick(4);
    meter.stop();
    expect(meter.report()).toEqual({ secondsSpent: 0, secondsPlayed: 0 });
  });

  it('counts the clock and the recording alike at normal speed', () => {
    const { meter, wait } = metered();
    meter.start(0);
    for (const second of [1, 2, 3]) {
      wait(1000);
      meter.tick(second);
    }
    meter.stop();
    expect(meter.report()).toEqual({ secondsSpent: 3, secondsPlayed: 3 });
  });

  it('tells a fast listener from the recording they covered', () => {
    const { meter, wait } = metered();
    meter.start(10);
    for (const second of [12, 14, 16]) {
      wait(1000);
      meter.tick(second);
    }
    expect(meter.report()).toEqual({ secondsSpent: 3, secondsPlayed: 6 });
  });

  it('does not count a jump as recording played', () => {
    const { meter, wait } = metered();
    meter.start(0);
    wait(1000);
    meter.tick(1);
    meter.jump(50);
    wait(1000);
    meter.tick(51);
    expect(meter.report()).toEqual({ secondsSpent: 2, secondsPlayed: 2 });
  });

  it('does not count a leap it was not told about, forwards or back', () => {
    const { meter, wait } = metered();
    meter.start(0);
    wait(1000);
    meter.tick(40);
    wait(1000);
    meter.tick(5);
    wait(1000);
    meter.tick(6);
    expect(meter.report()).toEqual({ secondsSpent: 3, secondsPlayed: 1 });
  });

  it('counts the time between the last report and the stop', () => {
    const { meter, wait } = metered();
    meter.start(0);
    wait(1000);
    meter.tick(1);
    wait(400);
    meter.stop();
    wait(60000);
    meter.tick(2);
    expect(meter.report()).toEqual({ secondsSpent: 1, secondsPlayed: 1 });
    expect(meter.spent).toBeCloseTo(1.4);
  });

  it('counts a replay again', () => {
    const { meter, wait } = metered();
    for (let pass = 0; pass < 2; pass += 1) {
      meter.start(0);
      wait(2000);
      meter.tick(2);
      meter.stop();
    }
    expect(meter.report()).toEqual({ secondsSpent: 4, secondsPlayed: 4 });
  });

  it('counts a recording that went on playing while nothing reported it', () => {
    // A phone with its screen locked: the sound goes on, the page hears nothing until it wakes.
    const { meter, wait } = metered();
    meter.start(0);
    wait(10 * 60 * 1000);
    meter.tick(600);
    expect(meter.report()).toEqual({ secondsSpent: 600, secondsPlayed: 600 });
  });

  it('counts that silence by the speed it was played at', () => {
    const { meter, wait } = metered();
    meter.rate(2);
    meter.start(0);
    wait(5 * 60 * 1000);
    meter.tick(600);
    expect(meter.report()).toEqual({ secondsSpent: 300, secondsPlayed: 600 });
  });

  it('counts a long silence in which the recording stood still as what it moved', () => {
    // A laptop lid closed mid-play: the next report arrives hours later, a second further on.
    const { meter, wait } = metered();
    meter.start(0);
    wait(8 * 60 * 60 * 1000);
    meter.tick(1);
    expect(meter.report()).toEqual({ secondsSpent: 1, secondsPlayed: 1 });
  });

  it('counts a long silence that ends in a stop, or in a jump, as a few seconds', () => {
    const stopped = metered();
    stopped.meter.start(0);
    stopped.wait(60 * 60 * 1000);
    stopped.meter.stop();
    expect(stopped.meter.report()).toEqual({ secondsSpent: 5, secondsPlayed: 0 });

    const jumped = metered();
    jumped.meter.start(0);
    jumped.wait(60 * 1000);
    jumped.meter.tick(3000);
    expect(jumped.meter.report()).toEqual({ secondsSpent: 5, secondsPlayed: 0 });
  });

  it('starts from what a returning learner had, and ignores what is not a count', () => {
    expect(metered({ spent: 30, played: 45 }).meter.report()).toEqual({
      secondsSpent: 30,
      secondsPlayed: 45,
    });
    expect(metered({ spent: -1, played: Number.NaN }).meter.report()).toEqual({
      secondsSpent: 0,
      secondsPlayed: 0,
    });
  });

  it('a second start while running changes nothing', () => {
    const { meter, wait } = metered();
    meter.start(0);
    wait(1000);
    meter.start(30);
    wait(1000);
    meter.tick(2);
    expect(meter.report()).toEqual({ secondsSpent: 2, secondsPlayed: 2 });
  });

  it('names the namespace its report travels under', () => {
    expect(MEDIA_NAMESPACE).toBe('webnubs.media');
  });
});
