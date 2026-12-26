// The YouTube adapter against a fake peer. The frame is a same-origin blank page whose
// `postMessage` the test replaces, so what the adapter SENDS is recorded; what the player would
// SEND BACK is dispatched on `window` as a MessageEvent carrying the origin and source a real
// player's message would carry. No network, and no YouTube script, at any point.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  YOUTUBE_ORIGIN,
  createYouTubePlayer,
  embedSrc,
  isVideoId,
} from '../../src/providers/youtube.js';

/** @type {HTMLIFrameElement} */
let frame;
/** @type {Array<{message: unknown, target: string}>} */
let sent;

beforeEach(() => {
  frame = document.createElement('iframe');
  document.body.append(frame);
  sent = [];
  /** @type {any} */ (frame.contentWindow).postMessage = (message, target) => {
    sent.push({ message: JSON.parse(message), target });
  };
});

afterEach(() => frame.remove());

/**
 * A message as the player would send it.
 *
 * @param {object} data
 * @param {{origin?: string, source?: unknown}} [from]
 */
function fromPlayer(data, { origin = YOUTUBE_ORIGIN, source = frame.contentWindow } = {}) {
  window.dispatchEvent(
    new MessageEvent('message', {
      data: JSON.stringify(data),
      origin,
      source: /** @type {any} */ (source),
    }),
  );
}

/** @param {EventTarget} player @param {string} type */
function record(player, type) {
  /** @type {unknown[]} */
  const seen = [];
  player.addEventListener(type, (event) => seen.push(/** @type {CustomEvent} */ (event).detail));
  return seen;
}

describe('embedSrc', () => {
  it('frames the nocookie player with its controls hidden and captions on', () => {
    expect(embedSrc('dQw4w9WgXcQ', 'https://host.test')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?enablejsapi=1&controls=0&disablekb=1' +
        '&cc_load_policy=1&rel=0&playsinline=1&origin=https%3A%2F%2Fhost.test',
    );
  });

  it('knows a video id by its alphabet and length', () => {
    expect(isVideoId('dQw4w9WgXcQ')).toBe(true);
    expect(isVideoId('a_b-C123xyZ')).toBe(true);
    expect(isVideoId('../x/abcdef')).toBe(false);
    expect(isVideoId('dQw4w9WgXc')).toBe(false);
    expect(isVideoId(42)).toBe(false);
  });
});

describe('createYouTubePlayer', () => {
  it('asks the player to start talking, addressed to the nocookie origin only', () => {
    const player = createYouTubePlayer(frame);
    expect(sent[0]).toEqual({ message: { event: 'listening' }, target: YOUTUBE_ORIGIN });
    player.destroy();
  });

  it('sends play, pause and a seek as commands', () => {
    const player = createYouTubePlayer(frame);
    sent.length = 0;
    player.play();
    player.pause();
    player.seek(42);
    expect(sent.map((s) => s.message)).toEqual([
      { event: 'command', func: 'playVideo', args: [] },
      { event: 'command', func: 'pauseVideo', args: [] },
      { event: 'command', func: 'seekTo', args: [42, true] },
    ]);
    expect(sent.every((s) => s.target === YOUTUBE_ORIGIN)).toBe(true);
    player.destroy();
  });

  it('turns captions on and off through the captions module', () => {
    const player = createYouTubePlayer(frame);
    sent.length = 0;
    player.setCaptions(false);
    player.setCaptions(true);
    expect(sent.map((s) => s.message)).toEqual([
      { event: 'command', func: 'unloadModule', args: ['captions'] },
      { event: 'command', func: 'loadModule', args: ['captions'] },
    ]);
    player.destroy();
  });

  it('sets the playback speed', () => {
    const player = createYouTubePlayer(frame);
    sent.length = 0;
    player.setRate(1.5);
    expect(sent.map((s) => s.message)).toEqual([
      { event: 'command', func: 'setPlaybackRate', args: [1.5] },
    ]);
    player.destroy();
  });

  it('reports ready, the time and the state from the player', () => {
    const player = createYouTubePlayer(frame);
    const ready = record(player, 'ready');
    const time = record(player, 'time');
    const state = record(player, 'state');

    fromPlayer({ event: 'onReady' });
    fromPlayer({
      event: 'infoDelivery',
      info: { currentTime: 12.5, duration: 370, playerState: 1 },
    });
    fromPlayer({ event: 'onStateChange', info: 0 });

    expect(ready).toHaveLength(1);
    expect(time).toEqual([{ current: 12.5, duration: 370 }]);
    expect(state).toEqual(['playing', 'ended']);
    player.destroy();
  });

  it('ignores a message from another origin, or from any window but its own frame', () => {
    const player = createYouTubePlayer(frame);
    const time = record(player, 'time');
    const info = { event: 'infoDelivery', info: { currentTime: 99, duration: 370 } };

    fromPlayer(info, { origin: 'https://evil.test' });
    fromPlayer(info, { source: window });
    fromPlayer(info, { origin: 'https://www.youtube.com' });
    window.dispatchEvent(
      new MessageEvent('message', {
        data: '{not json',
        origin: YOUTUBE_ORIGIN,
        source: /** @type {any} */ (frame.contentWindow),
      }),
    );

    expect(time).toEqual([]);
    player.destroy();
  });

  it('reports an error the player sends', () => {
    const player = createYouTubePlayer(frame);
    const errors = record(player, 'error');
    fromPlayer({ event: 'onError', info: 150 });
    expect(errors).toEqual([150]);
    player.destroy();
  });

  it('stops listening once destroyed', () => {
    const player = createYouTubePlayer(frame);
    const time = record(player, 'time');
    player.destroy();
    fromPlayer({ event: 'infoDelivery', info: { currentTime: 5, duration: 370 } });
    expect(time).toEqual([]);
  });

  it('adds no script to the document', () => {
    const before = document.scripts.length;
    const player = createYouTubePlayer(frame);
    fromPlayer({ event: 'onReady' });
    expect(document.scripts.length).toBe(before);
    expect([...document.scripts].some((s) => s.src.includes('youtube'))).toBe(false);
    player.destroy();
  });
});
