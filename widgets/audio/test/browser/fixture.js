// What the browser tests share: a recording host, a stand-in player, and a mount.
//
// THE PLAYER IS A STAND-IN, as in the video's tests. A headless browser may refuse to make sound,
// and a test that waited on real playback would be timing a codec. The widget takes its player
// from `static createPlayer`, so a test hands it one it can drive: `time`, `state`, `ready`,
// `fail`. `real.test.js` is the one file that uses the real player on a real file.
import { PROTOCOL_REVISION } from '@webnubs/widget-base';
import { WidgetClass } from '../../src/index.js';
import notesUrl from '../../examples/media/three-notes.wav?no-inline';

const HOST_EVENT_TYPE = 'webnubs:host';
let defined = 0;

export const AUDIO = new URL(notesUrl, location.href).href;
export const OTHER_AUDIO = `${AUDIO}?other=1`;
export const MISSING_AUDIO = new URL('/no-such-folder/no-such-recording.wav', location.href).href;

export class FakePlayer extends EventTarget {
  constructor(element) {
    super();
    this.element = element;
    this.calls = [];
    this.destroyed = false;
  }

  play() {
    this.calls.push('play');
  }

  pause() {
    this.calls.push('pause');
  }

  seek(seconds) {
    this.calls.push(['seek', seconds]);
  }

  setRate(rate) {
    this.calls.push(['rate', rate]);
  }

  setCaptions() {}

  destroy() {
    this.destroyed = true;
  }

  /** As the real player does: the length first, then ready. */
  ready(duration = 60) {
    this.time(0, duration);
    this.dispatchEvent(new CustomEvent('ready'));
  }

  time(current, duration = 60) {
    this.dispatchEvent(new CustomEvent('time', { detail: { current, duration } }));
  }

  state(state) {
    this.dispatchEvent(new CustomEvent('state', { detail: state }));
  }

  fail() {
    this.dispatchEvent(new CustomEvent('error'));
  }
}

/**
 * The clock the widget times listening by. It stands still unless a test moves it, so a test
 * that is not about time sees none pass.
 */
export const clock = { at: 0 };

export function recordingHost(options = {}) {
  const host = {
    events: [],
    announcements: [],
    reads: [],
    writes: [],
    stored: options.stored,
    detach: () => {},
  };
  const services = {
    async readState(scope) {
      host.reads.push(scope);
      // A host that is slow to answer, so a test can have the player ready first.
      if (options.gate !== undefined) await options.gate;
      if (host.stored === undefined) return { ok: true, found: false };
      return { ok: true, found: true, value: host.stored };
    },
    async writeState(scope, value) {
      host.writes.push(value);
      host.stored = value;
      return { ok: true };
    },
    recordEvent(event) {
      host.events.push(event);
    },
    announce(message) {
      host.announcements.push(message);
    },
  };
  const listener = (event) => {
    event.detail.version = PROTOCOL_REVISION;
    event.detail.connect = () => services;
    event.stopPropagation();
  };
  document.addEventListener(HOST_EVENT_TYPE, listener);
  host.detach = () => document.removeEventListener(HOST_EVENT_TYPE, listener);
  return host;
}

export async function settle(element) {
  for (let turn = 0; turn < 8; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (element?.updateComplete !== undefined) await element.updateComplete;
  }
}

/**
 * Mount the widget with a stand-in player, or the real one.
 *
 * @param {unknown} config
 * @param {{width?: number, real?: boolean}} [options]
 * @returns {Promise<HTMLElement & {player: FakePlayer | null, players: FakePlayer[]}>}
 */
export async function mount(config, options = {}) {
  defined += 1;
  clock.at = 0;
  const tag = `webnubs-audio-case-${defined}`;
  const players = [];
  customElements.define(
    tag,
    options.real
      ? class extends WidgetClass {}
      : class extends WidgetClass {
          static now = () => clock.at;
          static createPlayer = (element) => {
            const player = new FakePlayer(element);
            players.push(player);
            return player;
          };
        },
  );
  const frame = document.createElement('div');
  frame.style.cssText = `inline-size:${options.width ?? 800}px;margin:0;padding:0`;
  const element = document.createElement(tag);
  element.config = config;
  element.contentInstanceId = 'instance-1';
  element.widgetId = 'audio-1';
  frame.append(element);
  document.body.append(frame);
  await settle(element);
  Object.defineProperty(element, 'players', { value: players });
  Object.defineProperty(element, 'player', { get: () => players.at(-1) ?? null });
  return element;
}

export const one = (element, selector) => element.renderRoot.querySelector(selector);
export const all = (element, selector) => [...element.renderRoot.querySelectorAll(selector)];
export const verbs = (host) => host.events.map((event) => event.verb);
export const progress = (host) =>
  host.events
    .filter((event) => event.verb === 'progress.changed')
    .map((event) => event.payload.progress);

/**
 * A config. `audio` is the recording's address and `transcript` its transcript: the two are
 * given flat, as the tests name them, and stored as the one asset the widget reads
 * (`{src, transcript}`). Pass `asset` to store something else in its place.
 */
export function clip(overrides = {}) {
  const {
    audio = AUDIO,
    transcript = 'Three notes: a **low** one, a middle one and a high one.',
    asset,
    ...rest
  } = { ...overrides };
  const stored = 'asset' in overrides ? asset : { src: audio, transcript };
  if (stored !== null && typeof stored === 'object') {
    if ('audio' in overrides && overrides.audio === undefined) delete stored.src;
    if ('transcript' in overrides && overrides.transcript === undefined) delete stored.transcript;
  }
  return { audio: stored, title: 'Three notes', ...rest };
}

/** Press play and let the player say it is playing. */
export async function play(element) {
  one(element, 'button.play').click();
  element.player.state('playing');
  await settle(element);
}

/** Play from where it is to `seconds`, one report a second. */
export async function listenTo(element, seconds, duration = 60) {
  element.player.time(seconds, duration);
  await settle(element);
}

/**
 * Listen from `from` to `to` as a player reports it, a report for each second of the recording,
 * each `ms` of the clock after the last: 1000 is normal speed, 500 is double.
 */
export async function hear(element, from, to, ms = 1000, duration = 60) {
  for (let second = from + 1; second <= to; second += 1) {
    clock.at += ms;
    element.player.time(second, duration);
  }
  await settle(element);
}

/** What an event says of the learner's time, or undefined when it says nothing. */
export const timeOf = (event) => event.extensions?.['webnubs.media'];
