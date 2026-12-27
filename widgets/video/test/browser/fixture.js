// A video element against a recording host and a fake player.
//
// THE FAKE PLAYER COMES IN THROUGH THE PROVIDER SEAM, NOT A TEST HOOK. `WidgetClass.providers`
// is how the element finds a provider for `config.provider`; a test registers a subclass whose
// `youtube` provider frames a blank page and hands back a player the test drives. Nothing here
// reaches the network or loads a YouTube script.

import { PROTOCOL_REVISION } from '@webnubs/widget-base';
import { WidgetClass } from '../../src/index.js';

const HOST_EVENT_TYPE = 'webnubs:host';

let defined = 0;

/** A player that records what it is told and reports what the test says. */
export class FakePlayer extends EventTarget {
  /** @param {HTMLIFrameElement} frame */
  constructor(frame) {
    super();
    this.frame = frame;
    /** @type {Array<string | [string, unknown]>} */
    this.calls = [];
    this.destroyed = false;
  }

  play() {
    this.calls.push('play');
  }

  pause() {
    this.calls.push('pause');
  }

  /** @param {number} t */
  seek(t) {
    this.calls.push(['seek', t]);
  }

  /** @param {boolean} on */
  setCaptions(on, index) {
    this.calls.push(index === undefined ? ['captions', on] : ['captions', on, index]);
  }

  setRate(rate) {
    this.calls.push(['rate', rate]);
  }

  destroy() {
    this.destroyed = true;
  }

  ready() {
    this.dispatchEvent(new CustomEvent('ready'));
  }

  /** @param {number} current @param {number} [duration] */
  time(current, duration = 370) {
    this.dispatchEvent(new CustomEvent('time', { detail: { current, duration } }));
  }

  /** @param {'playing' | 'paused' | 'ended' | 'buffering'} state */
  state(state) {
    this.dispatchEvent(new CustomEvent('state', { detail: state }));
  }

  /** @param {number} code */
  fail(code) {
    this.dispatchEvent(new CustomEvent('error', { detail: code }));
  }
}

/**
 * The clock the widget times watching by. It stands still unless a test moves it, so a test that
 * is not about time sees none pass.
 */
export const clock = { at: 0 };

/**
 * A host that records announcements, events and state writes.
 *
 * @param {{stored?: unknown, gate?: Promise<unknown>}} [options] `gate` holds the state read.
 */
export function recordingHost(options = {}) {
  const host = {
    announcements: /** @type {string[]} */ ([]),
    events: /** @type {any[]} */ ([]),
    writes: /** @type {unknown[]} */ ([]),
    stored: options.stored,
    detach: () => {},
  };
  const services = {
    async readState() {
      if (options.gate !== undefined) await options.gate;
      if (host.stored === undefined) return { ok: true, found: false };
      return { ok: true, found: true, value: host.stored };
    },
    /** @param {unknown} scope @param {unknown} value */
    async writeState(scope, value) {
      host.writes.push(value);
      host.stored = value;
      return { ok: true };
    },
    /** @param {unknown} event */
    recordEvent(event) {
      host.events.push(event);
    },
    /** @param {string} message */
    announce(message) {
      host.announcements.push(message);
    },
  };
  /** @param {CustomEvent} event */
  const listener = (event) => {
    event.detail.version = PROTOCOL_REVISION;
    event.detail.connect = () => services;
    event.stopPropagation();
  };
  document.addEventListener(HOST_EVENT_TYPE, /** @type {EventListener} */ (listener));
  host.detach = () =>
    document.removeEventListener(HOST_EVENT_TYPE, /** @type {EventListener} */ (listener));
  return host;
}

/** @param {HTMLElement} element */
export async function settle(element) {
  for (let turn = 0; turn < 8; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (/** @type {any} */ (element)?.updateComplete !== undefined) {
      await /** @type {any} */ (element).updateComplete;
    }
  }
}

export const CONFIG = Object.freeze({
  provider: 'youtube',
  videoId: 'dQw4w9WgXcQ',
  title: 'Photosynthesis in six minutes',
  intermissions: Object.freeze([
    Object.freeze({ at: 90, slot: 'check' }),
    Object.freeze({ at: 250, slot: 'terms' }),
  ]),
});

export const SLOTS = Object.freeze([
  Object.freeze({ slotId: 'check', label: 'Check-in' }),
  Object.freeze({ slotId: 'terms', label: 'Key terms' }),
]);

/** A video file with two caption files, a poster and a transcript, served beside the page. */
export const FILE_CONFIG = Object.freeze({
  provider: 'file',
  title: 'Photosynthesis in six minutes',
  video: Object.freeze({
    src: 'https://media.example.org/photosynthesis.mp4',
    poster: 'https://media.example.org/photosynthesis.png',
    transcript: '**Narrator:** Light falls on a leaf.',
    tracks: Object.freeze([
      Object.freeze({ src: 'https://media.example.org/en.vtt', lang: 'en', label: 'English' }),
      Object.freeze({ src: 'https://media.example.org/es.vtt', lang: 'es', kind: 'subtitles' }),
    ]),
  }),
  intermissions: CONFIG.intermissions,
});

/**
 * Split a test's slot list, written the readable way with each slot's time beside it, into what
 * a host pushes (id and label) and what the settings hold (`intermissions`, configVersion 2). A
 * slot written without `at` gets no intermission, which is how a test plants a missing time.
 *
 * @param {ReadonlyArray<{slotId: string, label?: string, at?: number}>} timed
 * @param {object} [config]
 */
export function withTimes(timed, config = CONFIG) {
  return {
    slots: timed.map(({ slotId, label }) => (label === undefined ? { slotId } : { slotId, label })),
    config: {
      ...config,
      intermissions: timed
        .filter((slot) => Object.hasOwn(slot, 'at'))
        .map((slot) => ({ at: slot.at, slot: slot.slotId })),
    },
  };
}

/**
 * Mount one video with two slotted children, and its fake player.
 *
 * @param {{config?: unknown, slots?: unknown, slotAvailability?: unknown, stored?: unknown, gate?: Promise<unknown>}} [pushed]
 */
export async function mountVideo(pushed = {}) {
  /** @type {{player: FakePlayer | null}} */
  const made = { player: null };
  clock.at = 0;
  class TestVideo extends WidgetClass {
    static now = () => clock.at;

    static providers = Object.freeze({
      youtube: Object.freeze({
        embedSrc: () => 'about:blank',
        /** @param {HTMLIFrameElement} frame */
        create: (frame) => {
          made.player = new FakePlayer(frame);
          return made.player;
        },
      }),
      // A file has no frame: the widget draws a `<video>` and the player is made over it.
      file: Object.freeze({
        create: (element) => {
          made.player = new FakePlayer(element);
          return made.player;
        },
      }),
    });
  }
  defined += 1;
  const tag = `test-video-${defined}`;
  customElements.define(tag, TestVideo);

  const host = recordingHost({ stored: pushed.stored, gate: pushed.gate });
  const element = /** @type {any} */ (document.createElement(tag));
  // A slot list written with times is split into pushed slots and settings (`withTimes`), so the
  // tests read as they did when a slot carried its own time.
  const timed =
    Array.isArray(pushed.slots) &&
    pushed.slots.some((slot) => slot !== null && typeof slot === 'object' && 'at' in slot)
      ? withTimes(pushed.slots, 'config' in pushed ? pushed.config : CONFIG)
      : null;
  element.config = timed ? timed.config : 'config' in pushed ? pushed.config : CONFIG;
  element.slots = timed ? timed.slots : 'slots' in pushed ? pushed.slots : SLOTS;
  element.slotAvailability = pushed.slotAvailability ?? null;
  element.contentInstanceId = 'instance-1';
  element.widgetId = 'video-1';

  for (const slot of SLOTS) {
    const child = document.createElement('button');
    child.slot = slot.slotId;
    child.textContent = `Answer ${slot.label}`;
    element.append(child);
  }
  document.body.append(element);
  await settle(element);
  made.player?.ready();
  await settle(element);

  return {
    element,
    host,
    get player() {
      return /** @type {FakePlayer} */ (made.player);
    },
    root: /** @type {ShadowRoot} */ (element.renderRoot),
    cleanup() {
      element.remove();
      host.detach();
    },
  };
}

/**
 * Watch from `from` to `to` as a player reports it, a report for each second of the video, each
 * `ms` of the clock after the last: 1000 is normal speed, 500 is double.
 *
 * @param {{element: HTMLElement, player: FakePlayer}} video
 */
export async function watch(video, from, to, ms = 1000) {
  for (let second = from + 1; second <= to; second += 1) {
    clock.at += ms;
    video.player.time(second);
  }
  await settle(video.element);
}

/** What an event says of the learner's time, or undefined when it says nothing. */
export const timeOf = (/** @type {any} */ event) => event?.extensions?.['webnubs.media'];
