// The video container: an embedded video that pauses at each slot's authored time and presents
// the nub the host placed there.
//
// ── WHAT IT IS GIVEN, AND ALL IT IS GIVEN ──
//
// The host pushes three properties, as it does to the stepper in widgets/container:
//
//   `slots`             each slot's id, label and authored time (ENVELOPE-044), in order;
//   `slotAvailability`  one boolean per slot, from the host's gates (CONTAINER-021);
//   `aggregate`         the host's score. Accepted and not shown: a running percentage beside
//                       a video is noise, and the nubs report their own results.
//
// It is never told whether a child has been answered. The specification keeps a child's state
// off a container's surface (GT-3), so "the learner must answer before going on" is the host's
// gates: a slot waiting on the one before it is locked, and this element stops playback at the
// first locked slot's moment. That is the fence, and it is the only progress fact it has.
//
// ── WHAT IT DOES NOT DO ──
//
//   - It reads nothing off a child and calls nothing on one but `focus` (CONTAINER-017). The
//     slotted nub lives in the light DOM; the panel around it is this element's own node.
//   - It stores nothing (CONTAINER-022, CONTAINER-023): not the playhead, not which
//     intermissions were shown. A reload starts the video from the beginning.
//   - It records no telemetry. Watching is not an interaction with a question.
//   - It loads no provider script. See ./providers/youtube.js.

import { html, nothing, unsafeCSS } from 'lit';
import { validate } from '@webnubs/content-validate';
import { preferenceStyleSheet } from '@webnubs/widget-base';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import { uiStyleSheet } from '@webnubs/widget-base/ui';

import formSchema from '../form-schema.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };
import { createYouTubePlayer, embedSrc, isVideoId } from './providers/youtube.js';
import { clampSeek, crossed, fenceAt, formatTime, isLocked, readTimedSlots } from './timeline.js';
import STYLES from './styles.css?inline';

const styles = unsafeCSS(STYLES);

/**
 * The tag name this module suggests to a host (MODULE-011, MODULE-012). A suggestion: nothing
 * may depend on the name a host registers (MODULE-019).
 */
export const suggestedTagName = 'webnubs-video';

/**
 * The host services this widget calls (CHANNEL-007). `announce` alone, for the same reasons
 * the stepper gives: a container stores nothing and records nothing.
 */
export const capabilities = Object.freeze(['announce']);

/** How long the player has to answer before the element says it did not start, in ms. */
const PLAYER_ANSWER_WITHIN = 15_000;

/** The id the open panel's heading carries, inside this element's own root. */
const PANEL_HEADING_ID = 'panel-heading';

/**
 * The providers this element can frame, by the config's `provider` value.
 *
 * A provider is `{embedSrc(videoId, origin), create(frame)}`. This is the seam a second
 * provider goes into, and the one a test uses to frame a blank page with a player it drives.
 */
const PROVIDERS = Object.freeze({
  youtube: Object.freeze({ embedSrc, create: createYouTubePlayer }),
});

/**
 * The rule the form schema cannot state: FORM-041 keeps `pattern` out of a form schema, so the
 * id's alphabet is checked here, and a path or query string never reaches a frame address.
 *
 * @param {unknown} config
 * @returns {Array<{pointer: string, key: string}>}
 */
function videoIdChecks(config) {
  const videoId = /** @type {any} */ (config)?.videoId;
  return isVideoId(videoId) ? [] : [{ pointer: '/videoId', key: 'videoId' }];
}

export class WidgetClass extends WebNubsElement {
  static widgetName = suggestedTagName;

  static capabilities = capabilities;

  static schema = formSchema;

  static validate = validate;

  static extraChecks = videoIdChecks;

  static catalog = en;

  static catalogPrefix = 'video.';

  static styles = [uiStyleSheet(), styles, preferenceStyleSheet()];

  static focusTarget = (/** @type {ShadowRoot} */ root) =>
    root.getElementById(PANEL_HEADING_ID) ?? root.querySelector('button.play');

  /** @type {Readonly<Record<string, {embedSrc: (id: string, origin: string) => string, create: (frame: HTMLIFrameElement) => any}>>} */
  static providers = PROVIDERS;

  static properties = {
    slots: { attribute: false },
    slotAvailability: { attribute: false },
    aggregate: { attribute: false },
    current: { state: true },
    duration: { state: true },
    playing: { state: true },
    open: { state: true },
    captions: { state: true },
    frameFailed: { state: true },
  };

  /** The player, once the frame exists; replaced when the video changes. */
  #player = /** @type {any} */ (null);

  /** The video the player was made for, so a new id makes a new player. */
  #playerFor = '';

  /** The last time playback reported, the start of the next `crossed` window. */
  #last = 0;

  /** Slots opened this session, so playback through one again does not reopen it. */
  #fired = new Set();

  /** Slots still to open at the current pause, after the one that is open. */
  #queue = /** @type {string[]} */ ([]);

  /** Whether the open panel was opened by playback (Continue resumes) or by its button. */
  #openedByPlayback = false;

  /** The timer that gives up on a player that never answers. */
  #answerTimer = /** @type {ReturnType<typeof setTimeout> | null} */ (null);

  constructor() {
    super();
    this.slots = [];
    this.slotAvailability = null;
    this.aggregate = null;
    this.current = 0;
    this.duration = /** @type {number | null} */ (null);
    this.playing = false;
    this.open = /** @type {string | null} */ (null);
    this.captions = true;
    this.frameFailed = false;
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#dropPlayer();
  }

  /** @returns {ReadonlyArray<import('./timeline.js').TimedPlace>} */
  get #places() {
    const read = readTimedSlots(this.slots);
    return Array.isArray(read) ? read : [];
  }

  get #fence() {
    return fenceAt(this.#places, this.slotAvailability);
  }

  // ── Rendering ────────────────────────────────────────────────────────────────────────────

  renderActivity() {
    const read = readTimedSlots(this.slots);
    if (read === null) return this.#notice('error.body');
    if (read === 'untimed') return this.#notice('refused.untimed');
    if (this.frameFailed) return this.#notice('refused.frame');

    const config = /** @type {any} */ (this.config);
    const provider = /** @type {any} */ (this.constructor).providers[config.provider];
    const src = provider.embedSrc(config.videoId, globalThis.location?.origin ?? '');
    const covered = this.open !== null;

    return html`
      <div class="stage" part="stage">
        <iframe
          class="frame ${covered ? 'is-covered' : ''}"
          part="frame"
          title=${config.title}
          src=${src}
          aria-hidden=${covered ? 'true' : nothing}
          tabindex=${covered ? '-1' : nothing}
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerpolicy="strict-origin-when-cross-origin"
        ></iframe>
        ${read.map((place) => this.#panel(place))}
      </div>
      ${this.#controls()} ${read.length > 0 ? this.#list(read) : nothing}
    `;
  }

  /** @param {import('./timeline.js').TimedPlace} place */
  #panel(place) {
    const isOpen = this.open === place.slotId;
    const locked = isLocked(this.slotAvailability, place.slotId);
    const label = place.label ?? this.text('intermission.unlabelled');

    return html`
      <div
        class="panel ${isOpen ? 'is-current' : 'is-hidden'}"
        part="panel"
        role="group"
        aria-labelledby=${isOpen ? PANEL_HEADING_ID : nothing}
      >
        <p class="panel-heading" id=${isOpen ? PANEL_HEADING_ID : nothing} tabindex="-1">
          ${label}
        </p>
        <slot name=${place.slotId}></slot>
        <div class="panel-footer">
          ${
            locked
              ? html`<span class="locked">${this.text('locked')}</span>`
              : html`<button
                  type="button"
                  class="continue wn-btn wn-btn--secondary"
                  part="continue"
                  @click=${() => this.#continue()}
                >
                  ${this.text('continue')}
                </button>`
          }
        </div>
      </div>
    `;
  }

  #controls() {
    const fence = this.#fence;
    const end = this.duration ?? 0;
    const max = Number.isFinite(fence) ? Math.min(end || fence, fence) : end;
    const time = this.text('time', {
      current: formatTime(this.current),
      duration: formatTime(this.duration),
    });

    return html`
      <div class="controls" part="controls">
        <button
          type="button"
          class="play wn-btn wn-btn--primary"
          part="play"
          @click=${() => (this.playing ? this.#pause() : this.#play())}
        >
          ${this.text(this.playing ? 'pause' : 'play')}
        </button>
        <input
          class="scrubber"
          part="scrubber"
          type="range"
          min="0"
          max=${String(max)}
          step="1"
          .value=${String(Math.min(this.current, max))}
          aria-label=${this.text('position')}
          aria-valuetext=${time}
          @input=${(/** @type {Event} */ event) =>
            this.#seek(Number(/** @type {HTMLInputElement} */ (event.target).value))}
        />
        <span class="time" part="time">${time}</span>
        <button
          type="button"
          class="captions wn-btn wn-btn--secondary"
          part="captions"
          aria-pressed=${this.captions ? 'true' : 'false'}
          @click=${() => this.#toggleCaptions()}
        >
          ${this.text('captions')}
        </button>
      </div>
    `;
  }

  /**
   * Every intermission as a button, in time order: the way to each nub that does not depend on
   * seeing the video.
   *
   * NONE IS EVER DISABLED, the stepper's rule (GT-1): a disabled button leaves the tab order,
   * so a keyboard learner could not reach it to find out why. The fence stops playback and
   * seeking; it does not stop a learner opening a panel, and a locked slot's panel says
   * Locked, as the host's push lets the child say for itself.
   *
   * @param {ReadonlyArray<import('./timeline.js').TimedPlace>} places
   */
  #list(places) {
    return html`
      <div class="intermissions" part="intermissions" role="group" aria-labelledby="intermissions">
        <p class="intermissions-heading" id="intermissions">${this.text('intermissions')}</p>
        <ul>
          ${places.map((place) => {
            const locked = isLocked(this.slotAvailability, place.slotId);
            const label = place.label ?? this.text('intermission.unlabelled');
            const values = { time: formatTime(place.at), label };
            return html`<li>
              <button
                type="button"
                class="intermission wn-btn wn-btn--secondary"
                part="intermission"
                aria-label=${this.text(locked ? 'intermission.name.locked' : 'intermission.name', values)}
                @click=${() => this.#openSlots([place.slotId], false)}
              >
                <span class="at" aria-hidden="true">${formatTime(place.at)}</span>
                <span aria-hidden="true">${label}</span>
              </button>
            </li>`;
          })}
        </ul>
      </div>
    `;
  }

  /** @param {string} bodyKey A key under this widget's catalog prefix. */
  #notice(bodyKey) {
    return html`<div class="notice" part="notice">
      <p class="notice-heading" part="notice-heading">${this.text('error.heading')}</p>
      <p class="notice-body" part="notice-body">${this.text(bodyKey)}</p>
    </div>`;
  }

  // ── The player ───────────────────────────────────────────────────────────────────────────

  /** @param {Map<string, unknown>} changed */
  updated(changed) {
    super.updated?.(changed);
    const frame = /** @type {HTMLIFrameElement | null} */ (this.renderRoot.querySelector('iframe'));
    const videoId = /** @type {any} */ (this.config)?.videoId ?? '';
    if (frame === null) {
      this.#dropPlayer();
      return;
    }
    if (this.#player !== null && this.#playerFor === videoId) return;

    this.#dropPlayer();
    const provider = /** @type {any} */ (this.constructor).providers[
      /** @type {any} */ (this.config).provider
    ];
    const player = provider.create(frame);
    this.#player = player;
    this.#playerFor = videoId;

    this.#answerTimer = setTimeout(() => {
      this.frameFailed = true;
    }, PLAYER_ANSWER_WITHIN);
    player.addEventListener('ready', () => {
      if (this.#answerTimer !== null) clearTimeout(this.#answerTimer);
      this.#answerTimer = null;
      if (!this.captions) player.setCaptions(false);
    });
    player.addEventListener('error', () => {
      this.frameFailed = true;
    });
    player.addEventListener('time', (/** @type {CustomEvent} */ event) =>
      this.#onTime(event.detail),
    );
    player.addEventListener('state', (/** @type {CustomEvent} */ event) =>
      this.#onState(event.detail),
    );
  }

  #dropPlayer() {
    if (this.#answerTimer !== null) clearTimeout(this.#answerTimer);
    this.#answerTimer = null;
    this.#player?.destroy();
    this.#player = null;
    this.#playerFor = '';
  }

  /** @param {{current: number, duration: number | null}} detail */
  #onTime({ current, duration }) {
    if (typeof duration === 'number' && duration > 0) this.duration = duration;
    const from = this.#last;
    this.#last = current;
    this.current = current;
    if (!this.playing || this.open !== null) return;

    const fence = this.#fence;
    if (current >= fence) {
      this.#pause();
      this.#player?.seek(fence);
      this.current = fence;
      this.#last = fence;
    }
    const due = crossed(from, Math.min(current, fence), this.#places, this.#fired, false);
    if (due.length > 0) this.#openSlots(due, true);
  }

  /** @param {string} state */
  #onState(state) {
    if (state === 'playing') this.playing = true;
    if (state === 'paused') this.playing = false;
    if (state !== 'ended') return;
    this.playing = false;
    if (this.open !== null) return;
    const due = crossed(this.#last, Infinity, this.#places, this.#fired, true);
    if (due.length > 0) this.#openSlots(due, true);
  }

  #play() {
    const fence = this.#fence;
    if (this.current > fence) {
      this.#player?.seek(fence);
      this.current = fence;
      this.#last = fence;
    }
    if (this.current >= fence) {
      const locked = this.#places.find((place) => place.at === fence);
      if (locked !== undefined) this.#openSlots([locked.slotId], false);
      return;
    }
    this.playing = true;
    this.#player?.play();
  }

  #pause() {
    this.playing = false;
    this.#player?.pause();
  }

  /** @param {number} requested */
  #seek(requested) {
    const to = clampSeek(requested, this.#fence);
    this.#player?.seek(to);
    this.current = to;
    this.#last = to;
    const scrubber = /** @type {HTMLInputElement | null} */ (
      this.renderRoot.querySelector('.scrubber')
    );
    if (scrubber !== null && Number(scrubber.value) !== to) scrubber.value = String(to);
  }

  #toggleCaptions() {
    this.captions = !this.captions;
    this.#player?.setCaptions(this.captions);
  }

  // ── Intermissions ────────────────────────────────────────────────────────────────────────

  /**
   * Open the first of `slotIds` and queue the rest, pausing playback.
   *
   * Focus first, then speak (A11Y-008): moving focus interrupts speech, so the announcement is
   * written after focus lands on the panel heading.
   *
   * @param {string[]} slotIds
   * @param {boolean} byPlayback
   */
  #openSlots(slotIds, byPlayback) {
    if (this.playing) this.#pause();
    const [first, ...rest] = slotIds;
    this.#queue = rest;
    this.#openedByPlayback = byPlayback;
    this.#show(first);
  }

  /** @param {string} slotId */
  #show(slotId) {
    this.#fired.add(slotId);
    this.open = slotId;
    this.performUpdate();
    this.renderRoot.getElementById(PANEL_HEADING_ID)?.focus();

    const place = this.#places.find((candidate) => candidate.slotId === slotId);
    const label = place?.label ?? this.text('intermission.unlabelled');
    this.announce(this.text('announce.open', { label }));
  }

  #continue() {
    const next = this.#queue.shift();
    if (next !== undefined) {
      this.#show(next);
      return;
    }

    const closing = this.#places.find((place) => place.slotId === this.open);
    this.open = null;
    this.performUpdate();
    /** @type {HTMLElement | null} */ (this.renderRoot.querySelector('button.play'))?.focus();

    if (!this.#openedByPlayback || closing === undefined) return;
    this.#player?.seek(closing.at);
    this.current = closing.at;
    this.#last = closing.at;
    this.#play();
  }
}
