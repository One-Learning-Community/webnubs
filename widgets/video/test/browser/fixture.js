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
  setCaptions(on) {
    this.calls.push(['captions', on]);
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

/** A host that records announcements. */
export function recordingHost() {
  const host = { announcements: /** @type {string[]} */ ([]), detach: () => {} };
  const services = {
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
});

export const SLOTS = Object.freeze([
  Object.freeze({ slotId: 'check', label: 'Check-in', at: 90 }),
  Object.freeze({ slotId: 'terms', label: 'Key terms', at: 250 }),
]);

/**
 * Mount one video with two slotted children, and its fake player.
 *
 * @param {{config?: unknown, slots?: unknown, slotAvailability?: unknown}} [pushed]
 */
export async function mountVideo(pushed = {}) {
  /** @type {{player: FakePlayer | null}} */
  const made = { player: null };
  class TestVideo extends WidgetClass {
    static providers = Object.freeze({
      youtube: Object.freeze({
        embedSrc: () => 'about:blank',
        /** @param {HTMLIFrameElement} frame */
        create: (frame) => {
          made.player = new FakePlayer(frame);
          return made.player;
        },
      }),
    });
  }
  defined += 1;
  const tag = `test-video-${defined}`;
  customElements.define(tag, TestVideo);

  const host = recordingHost();
  const element = /** @type {any} */ (document.createElement(tag));
  element.config = 'config' in pushed ? pushed.config : CONFIG;
  element.slots = 'slots' in pushed ? pushed.slots : SLOTS;
  element.slotAvailability = pushed.slotAvailability ?? null;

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
