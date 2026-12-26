// The YouTube player, driven by messages to its frame. No YouTube script is loaded.
//
// ── WHY NOT `iframe_api` ──
//
// YouTube's documented route is to load `https://www.youtube.com/iframe_api` into the page.
// That is unpinned third-party code running beside every other widget, on a page whose whole
// security model is that code is installed deliberately, against a hash. The embedded player
// speaks the same protocol over `postMessage` whether or not that script is present, so this
// file speaks it directly:
//
//   - a `{"event":"listening"}` message asks the player to start reporting;
//   - `{"event":"command","func":…,"args":[…]}` messages drive it;
//   - it answers with `onReady`, `infoDelivery` (currentTime, duration, playerState),
//     `onStateChange` and `onError`, each a JSON string.
//
// THE PROTOCOL IS UNDOCUMENTED. It has been stable for years and is what `iframe_api` itself
// uses, but it could change. Everything that knows it is in this one file, behind the `Player`
// shape below, so a change costs one adapter.
//
// ── WHO IS BELIEVED ──
//
// A message is read only if its origin is exactly the nocookie origin AND its source is this
// player's own frame. Either check alone is not enough: another YouTube frame on the page shares
// the origin, and any window can claim a source-shaped object it does not control only through
// the origin. Nothing is parsed before both pass.

export const YOUTUBE_ORIGIN = 'https://www.youtube-nocookie.com';

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** How often the adapter repeats `listening` until the player first answers, in milliseconds. */
const LISTEN_EVERY = 250;

/** YouTube's numeric player states, as the names the element uses. */
const STATES = Object.freeze({ 0: 'ended', 1: 'playing', 2: 'paused', 3: 'buffering' });

/**
 * Whether a value is a YouTube video id: eleven characters of its URL-safe alphabet.
 *
 * The form schema can only hold the length (FORM-041 forbids `pattern`), so this is the check
 * that keeps a path or a query string out of the frame address.
 *
 * @param {unknown} value
 * @returns {value is string}
 */
export function isVideoId(value) {
  return typeof value === 'string' && VIDEO_ID.test(value);
}

/**
 * The frame address for one video.
 *
 * `controls=0` and `disablekb=1` because the element draws its own controls: the provider's
 * scrubber cannot be fenced at a locked intermission. `cc_load_policy=1` turns captions on.
 * `origin` is the page's, which the player needs before it will answer messages.
 *
 * @param {string} videoId An id that passed {@link isVideoId}.
 * @param {string} origin The embedding page's origin.
 * @returns {string}
 */
export function embedSrc(videoId, origin) {
  return (
    `${YOUTUBE_ORIGIN}/embed/${videoId}?enablejsapi=1&controls=0&disablekb=1` +
    `&cc_load_policy=1&rel=0&playsinline=1&origin=${encodeURIComponent(origin)}`
  );
}

/**
 * @typedef {EventTarget & {
 *   play(): void,
 *   pause(): void,
 *   seek(seconds: number): void,
 *   setCaptions(on: boolean): void,
 *   destroy(): void,
 * }} Player
 *
 * Events, each a CustomEvent:
 *   - `ready`, once, when the player first answers;
 *   - `time`, detail `{current: number, duration: number | null}`;
 *   - `state`, detail `'playing' | 'paused' | 'ended' | 'buffering'`;
 *   - `error`, detail YouTube's numeric error code.
 */

/**
 * Drive the player in one frame. The frame's `src` is the caller's to set, with
 * {@link embedSrc}.
 *
 * @param {HTMLIFrameElement} frame
 * @returns {Player}
 */
export function createYouTubePlayer(frame) {
  const events = new EventTarget();
  let ready = false;
  let duration = /** @type {number | null} */ (null);

  /** @param {object} message */
  const post = (message) => {
    frame.contentWindow?.postMessage(JSON.stringify(message), YOUTUBE_ORIGIN);
  };
  /** @param {string} func @param {unknown[]} [args] */
  const command = (func, args = []) => post({ event: 'command', func, args });
  /** @param {string} type @param {unknown} [detail] */
  const emit = (type, detail) => events.dispatchEvent(new CustomEvent(type, { detail }));

  const listen = () => post({ event: 'listening' });
  listen();
  let listening = setInterval(listen, LISTEN_EVERY);
  frame.addEventListener('load', listen);

  const answered = () => {
    if (listening !== null) {
      clearInterval(listening);
      listening = null;
    }
    if (!ready) {
      ready = true;
      emit('ready');
    }
  };

  /** @param {unknown} code */
  const reportState = (code) => {
    const state = STATES[/** @type {keyof typeof STATES} */ (code)];
    if (state !== undefined) emit('state', state);
  };

  /** @param {MessageEvent} event */
  const onMessage = (event) => {
    if (event.origin !== YOUTUBE_ORIGIN || event.source !== frame.contentWindow) return;
    if (typeof event.data !== 'string') return;

    /** @type {any} */
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    if (message === null || typeof message !== 'object') return;

    switch (message.event) {
      case 'onReady':
      case 'initialDelivery':
        answered();
        break;
      case 'infoDelivery': {
        answered();
        const info = message.info ?? {};
        if (typeof info.duration === 'number' && info.duration > 0) duration = info.duration;
        if (typeof info.currentTime === 'number') {
          emit('time', { current: info.currentTime, duration });
        }
        if ('playerState' in info) reportState(info.playerState);
        break;
      }
      case 'onStateChange':
        reportState(message.info);
        break;
      case 'onError':
        emit('error', message.info);
        break;
      default:
        break;
    }
  };
  window.addEventListener('message', onMessage);

  return Object.assign(events, {
    play: () => command('playVideo'),
    pause: () => command('pauseVideo'),
    /** @param {number} seconds */
    seek: (seconds) => command('seekTo', [seconds, true]),
    /** @param {boolean} on */
    setCaptions: (on) => command(on ? 'loadModule' : 'unloadModule', ['captions']),
    setRate: (rate) => command('setPlaybackRate', [rate]),
    destroy: () => {
      window.removeEventListener('message', onMessage);
      frame.removeEventListener('load', listen);
      if (listening !== null) clearInterval(listening);
      listening = null;
    },
  });
}
