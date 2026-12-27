// The video container: an embedded video that pauses at each slot's authored time and presents
// the nub the host placed there.
//
// ── WHAT IT IS GIVEN, AND ALL IT IS GIVEN ──
//
// The host pushes three properties, as it does to the stepper in widgets/container:
//
//   `slots`             each slot's id and label, in order; each slot's time is in `config.intermissions`;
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
//   - It stores nothing of a child (CONTAINER-022, CONTAINER-023), and not the playhead or which
//     intermissions were shown: a reload starts the video from the beginning.
//   - It records nothing about its questions; they report for themselves.
//
// ── WHAT IT RECORDS OF ITS OWN ──
//
// How far the learner got through the video, as `progress.changed` at each quarter passed and at
// the end, and beside each report two counts under `extensions`: the clock time the video was
// playing and how much of it went by. A learner may seek freely; the counts are how a host that
// cares tells a watcher from a skipper. It starts no attempt and sends no result: a host derives
// a container's attempt and completion from its slots (CONTAINER-033). Its own saved state is the
// quarters reported and the two counts, so a returning learner goes on from them.
//   - It loads no provider script. See ./providers/youtube.js.

import { html, nothing, unsafeCSS } from 'lit';
import { block, httpsOnly } from '@webnubs/markdown-dom';
import { assetOf, preferenceStyleSheet } from '@webnubs/widget-base';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import {
  MEDIA_NAMESPACE,
  createPlayMeter,
  formatTime,
  mediaControls,
  mediaStyleSheet,
} from '@webnubs/widget-base/media';
import { uiStyleSheet } from '@webnubs/widget-base/ui';

import en from './messages/en.json' with { type: 'json' };
import { createFilePlayer, needsCrossOrigin, trackFor } from './providers/file.js';
import { createYouTubePlayer, embedSrc, isVideoId } from './providers/youtube.js';
import { clampSeek, crossed, fenceAt, isLocked, readTimedSlots } from './timeline.js';
import STYLES from './styles.css?inline';

const styles = unsafeCSS(STYLES);

/**
 * The tag name this module suggests to a host (MODULE-011, MODULE-012). A suggestion: nothing
 * may depend on the name a host registers (MODULE-019).
 */
export const suggestedTagName = 'webnubs-video';

/**
 * The host services this widget calls (CHANNEL-007): `announce` for an intermission opening, and
 * state and events for its own record of the video watched. Nothing of a child goes through them.
 */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** The shares of the video reported as they are passed; the end is the fourth report. */
const QUARTERS = Object.freeze([0.25, 0.5, 0.75]);

/** How many quarters lie at or before `current`. */
function quartersPassed(current, duration) {
  if (typeof duration !== 'number' || !(duration > 0)) return 0;
  return QUARTERS.filter((mark) => current / duration >= mark).length;
}

const isCount = (/** @type {unknown} */ value) => Number.isInteger(value) && Number(value) >= 0;

/**
 * The saved record: `q` reports made (0 to 4, the fourth being the end), `t` seconds the video was
 * playing, `l` seconds of it that went by.
 */
const videoState = Object.freeze({
  version: 1,
  // A record that arrives after the learner pressed play is added to what they watched since.
  restoreAfterAction: true,
  /** @param {{reported: number, spent: number, played: number}} model */
  encode: ({ reported, spent, played }) => ({
    q: reported,
    t: Math.round(spent),
    l: Math.round(played),
  }),
  /** @param {any} payload */
  decode(payload) {
    const keys = Object.keys(payload);
    if (keys.length !== 3 || !['q', 't', 'l'].every((key) => Object.hasOwn(payload, key))) {
      return undefined;
    }
    const { q, t, l } = payload;
    if (!isCount(q) || q > QUARTERS.length + 1 || !isCount(t) || !isCount(l)) return undefined;
    return { reported: q, spent: t, played: l };
  },
});

/** How long the player has to answer before the element says it did not start, in ms. */
const PLAYER_ANSWER_WITHIN = 15_000;

/**
 * The id the open panel's heading carries, inside this element's own root.
 *
 * The heading is a paragraph, not an `<h1>`..`<h6>` or an `aria-level`, for the stepper's
 * reason (widgets/container/src/index.js, STEP_HEADING_ID): a widget cannot know its level in
 * the host page's heading outline, and a wrong level reports a structure the page does not
 * have. The panel's group is named by it, and focus lands on it when the panel opens.
 */
const PANEL_HEADING_ID = 'panel-heading';

/**
 * The providers this element can frame, by the config's `provider` value.
 *
 * A provider is `{embedSrc(videoId, origin), create(frame)}`. This is the seam a second
 * provider goes into, and the one a test uses to frame a blank page with a player it drives.
 */
const PROVIDERS = Object.freeze({
  youtube: Object.freeze({ embedSrc, create: createYouTubePlayer }),
  // A file has no frame and no address to build: the widget draws a `<video>` for it.
  file: Object.freeze({ create: createFilePlayer }),
});

/** The provider value for a video file the browser plays itself. */
const FILE = 'file';

/** The file a config plays: an asset, with its caption tracks, poster and transcript, or null. */
const fileOf = (/** @type {unknown} */ config) =>
  assetOf(/** @type {any} */ (config)?.video ?? undefined);

/**
 * What tells one video from another, so a change of it starts a new session and a new player:
 * the id for a framed video, the address for a file.
 *
 * @param {unknown} config
 */
function videoKey(config) {
  const settings = /** @type {any} */ (config) ?? {};
  if (settings.provider === FILE) return `file:${fileOf(settings)?.src ?? ''}`;
  return typeof settings.videoId === 'string' ? settings.videoId : '';
}

/**
 * The rule the form schema cannot state: FORM-041 keeps `pattern` out of a form schema, so the
 * id's alphabet is checked here, and a path or query string never reaches a frame address.
 *
 * @param {unknown} config
 * @returns {Array<{pointer: string, key: string}>}
 */
function videoIdChecks(config) {
  // Each service needs its own setting, and the schema requires neither: which one depends on
  // the other field's value, which a form schema has no keyword to say here.
  if (/** @type {any} */ (config)?.provider === FILE) {
    const file = fileOf(config);
    if (file === null) return [{ pointer: '/video/src', key: 'video' }];
    // A caption file or a poster this widget will not load is left out when the video is
    // drawn. Left unsaid, an author would publish a video whose captions never appear.
    const stored = /** @type {any} */ (config).video ?? {};
    const problems = [];
    const kept = new Set(file.tracks.map((track) => track.src));
    (Array.isArray(stored.tracks) ? stored.tracks : []).forEach(
      (/** @type {any} */ track, /** @type {number} */ index) => {
        let address = null;
        try {
          address = new URL(track?.src).href;
        } catch {
          // Not an address at all.
        }
        const usable =
          address !== null &&
          kept.has(address) &&
          typeof track?.lang === 'string' &&
          track.lang !== '';
        if (!usable) problems.push({ pointer: `/video/tracks/${index}/src`, key: 'track' });
      },
    );
    if (typeof stored.poster === 'string' && stored.poster !== '' && file.poster === '') {
      problems.push({ pointer: '/video/poster', key: 'poster' });
    }
    return problems;
  }
  const videoId = /** @type {any} */ (config)?.videoId;
  return isVideoId(videoId) ? [] : [{ pointer: '/videoId', key: 'videoId' }];
}

export class WidgetClass extends WebNubsElement {
  static widgetName = suggestedTagName;

  static capabilities = capabilities;

  static state = videoState;

  /** The clock watching is timed by, in milliseconds. A test hands in one it can move. */
  static now = () => performance.now();

  static extraChecks = videoIdChecks;

  static catalog = en;

  static catalogPrefix = 'video.';

  static styles = [uiStyleSheet(), mediaStyleSheet(), styles, preferenceStyleSheet()];

  static focusTarget = (/** @type {ShadowRoot} */ root) =>
    root.getElementById(PANEL_HEADING_ID) ?? root.querySelector('button.play');

  /** @type {Readonly<Record<string, {embedSrc?: (id: string, origin: string) => string, create: (frame: any) => any}>>} */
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
    rate: { state: true },
    canRate: { state: true },
    frameFailed: { state: true },
    /** Which caption track of a file shows, an index; null until the learner or the page's language chose. */
    captionTrack: { state: true },
    transcriptOpen: { state: true },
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

  /**
   * Where playback resumes once the last panel closes: the time of the last slot playback
   * stopped for, or null when no playback stop is pending (a panel opened from the list on a
   * stopped video). A detour through the list keeps it, so the learner comes back to where the
   * video stopped, with the intermissions still due there.
   */
  #resumeAt = /** @type {number | null} */ (null);

  /** The video this session's progress belongs to, so a new video starts a new session. */
  #sessionFor = /** @type {string | null} */ (null);

  /** The timer that gives up on a player that never answers. */
  #answerTimer = /** @type {ReturnType<typeof setTimeout> | null} */ (null);

  /** Whether the player has answered at all. */
  #answered = false;

  /** Whether the next player starts from the beginning: the element was put back on the page. */
  #rewind = false;

  /** The caption files the player was last told about, so a change of them is told again. */
  #tracksFor = '';

  /**
   * Whether a play nobody asked this widget for is being sent round through `#play`. A video
   * element can be played from outside the controls (a media key, the browser's own menu or
   * picture-in-picture window); see `#onState`.
   */
  #rerouting = false;

  /** Whether the video has played to its end since it last played. */
  #ended = false;

  /**
   * Where the last seek went, and when. A player's time reports already in flight when the
   * seek was sent arrive after it; until one lands near the target (or two seconds pass),
   * reports are from before the seek and must not count as playback over the stretch the seek
   * jumped. Otherwise dragging the scrubber would open the intermissions it skipped.
   */
  #seekTarget = /** @type {{at: number, when: number} | null} */ (null);

  /** The clock time the video was playing, and how much of it went by. */
  #meter = this.#newMeter();

  /** Whether the meter is counting: the player said it is playing and has not said otherwise. */
  #watching = false;

  /**
   * Whether the learner moved the position while the video was stopped. A player may answer a
   * move to the very end with "ended", and that is not the video having been watched to its end.
   */
  #movedWhileStopped = false;

  /** Reports made: one for each quarter passed, and a fourth for the end. */
  #reported = 0;

  /** What the last save held, so a pause that added nothing saves nothing. */
  #saved = { reported: 0, spent: 0 };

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
    /** The playback speed the learner chose; 1 is normal. Kept across a change of video. */
    this.rate = 1;
    /** Whether this player can change speed, known once there is a player. */
    this.canRate = false;
    this.frameFailed = false;
    this.captionTrack = /** @type {number | null} */ (null);
    this.transcriptOpen = false;
  }

  /** @param {{spent?: number, played?: number}} [had] */
  #newMeter(had) {
    return createPlayMeter({ now: () => /** @type {any} */ (this.constructor).now(), ...had });
  }

  #startMeter() {
    this.#watching = true;
    this.#meter.start(this.current);
  }

  #stopMeter() {
    this.#watching = false;
    this.#meter.stop();
  }

  /** What goes beside a report: the two counts, under the namespace a host may ask for. */
  #time() {
    return { [MEDIA_NAMESPACE]: this.#meter.report() };
  }

  saveState() {
    return { reported: this.#reported, spent: this.#meter.spent, played: this.#meter.played };
  }

  /**
   * What a returning learner had is added to anything watched before the answer came. Nothing is
   * reported for what was restored: each quarter was reported when it was passed.
   *
   * @param {{reported: number, spent: number, played: number}} model
   */
  restoreState({ reported, spent, played }) {
    const watching = this.#watching;
    this.#stopMeter();
    this.#meter = this.#newMeter({
      spent: spent + this.#meter.spent,
      played: played + this.#meter.played,
    });
    this.#meter.rate(this.rate);
    if (watching) this.#startMeter();
    const added = this.#meter.spent > spent || this.#reported > reported;
    this.#reported = Math.max(this.#reported, reported);
    this.#saved = { reported: this.#reported, spent: this.#meter.report().secondsSpent };
    // Something watched before the record came makes a sum that has not been saved.
    if (added) this.save();
  }

  /** Save, when a report was made or a whole second more was watched since the last save. */
  #keep() {
    const spent = this.#meter.report().secondsSpent;
    if (this.#reported === this.#saved.reported && spent === this.#saved.spent) return;
    this.#saved = { reported: this.#reported, spent };
    this.save();
  }

  /** Report the quarters passed by `current`, or the end, once each. */
  #report(current, ended = false) {
    const reached = ended ? QUARTERS.length + 1 : quartersPassed(current, this.duration);
    if (reached <= this.#reported) return;
    this.#reported = reached;
    this.record('progress.changed', { progress: ended ? 1 : QUARTERS[reached - 1] }, this.#time());
    this.#keep();
  }

  disconnectedCallback() {
    // A frame taken off the page stops playing and nothing says so once its player is gone. What
    // was watched since the last save is saved while the host can still be reached.
    this.#stopMeter();
    this.#keep();
    super.disconnectedCallback();
    this.#dropPlayer();
  }

  connectedCallback() {
    super.connectedCallback();
    // A frame put back on the page loads again, from the start of the video. A video element
    // keeps its place, so it is sent back to the start when its player is ready.
    if (this.hasUpdated) {
      this.#resetSession();
      this.#rewind = true;
    }
  }

  /** @param {Map<string, unknown>} changed */
  willUpdate(changed) {
    super.willUpdate?.(changed);
    const videoId = videoKey(this.config);
    if (this.#sessionFor !== null && this.#sessionFor !== videoId) {
      this.#resetSession();
      this.captionTrack = null;
      this.transcriptOpen = false;
      // One video that could not be played says nothing about the next.
      this.frameFailed = false;
      // Another video is another record: what was watched of the last one says nothing of it.
      this.#meter = this.#newMeter();
      this.#meter.rate(this.rate);
      this.#reported = 0;
    }
    this.#sessionFor = videoId;
  }

  /** Forget this session's progress: what was shown, what is due, and where playback was. */
  #resetSession() {
    this.#fired.clear();
    this.#queue = [];
    this.#resumeAt = null;
    this.#last = 0;
    this.#ended = false;
    this.#seekTarget = null;
    this.open = null;
    this.current = 0;
    this.duration = null;
    this.playing = false;
    this.#stopMeter();
  }

  /** @returns {ReadonlyArray<import('./timeline.js').TimedPlace>} */
  get #places() {
    const read = readTimedSlots(this.slots, /** @type {any} */ (this.config)?.intermissions);
    return Array.isArray(read) ? read : [];
  }

  get #fence() {
    return fenceAt(this.#places, this.slotAvailability);
  }

  // ── Rendering ────────────────────────────────────────────────────────────────────────────

  renderActivity() {
    const read = readTimedSlots(this.slots, /** @type {any} */ (this.config)?.intermissions);
    if (read === null) return this.#notice('error.body');
    if (read === 'untimed') return this.#notice('refused.untimed');
    if (this.frameFailed) {
      const isFile = /** @type {any} */ (this.config)?.provider === FILE;
      return this.#notice(isFile ? 'refused.file' : 'refused.frame');
    }

    const config = /** @type {any} */ (this.config);
    const covered = this.open !== null;
    if (config.provider === FILE) return this.#fileActivity(config, read, covered);

    const provider = /** @type {any} */ (this.constructor).providers[config.provider];
    const src = provider.embedSrc(config.videoId, globalThis.location?.origin ?? '');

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

  /**
   * A video file, drawn as a `<video>` the browser plays itself, under the same controls.
   *
   * NO BROWSER CONTROLS. The shared controls below are the one way to play, move and caption
   * it, as they are for a framed video, so the fence at a locked intermission holds here too:
   * a native scrub bar would carry a learner past it.
   *
   * @param {any} config
   * @param {ReadonlyArray<import('./timeline.js').TimedPlace>} read
   * @param {boolean} covered
   */
  #fileActivity(config, read, covered) {
    const file = fileOf(config);
    if (file === null) return this.#notice('error.body');
    const shown = this.captions ? this.#track : -1;

    return html`
      <div class="stage" part="stage">
        <video
          class="frame ${covered ? 'is-covered' : ''}"
          part="frame"
          aria-label=${config.title}
          src=${file.src}
          poster=${file.poster === '' ? nothing : file.poster}
          crossorigin=${
            needsCrossOrigin(file.tracks, globalThis.location?.origin ?? '') ? 'anonymous' : nothing
          }
          preload="metadata"
          playsinline
          disablepictureinpicture
          disableremoteplayback
          aria-hidden=${covered ? 'true' : nothing}
          tabindex=${covered ? '-1' : nothing}
          @contextmenu=${(/** @type {Event} */ event) => event.preventDefault()}
        >
          ${file.tracks.map(
            (track, index) =>
              html`<track
                kind=${track.kind}
                src=${track.src}
                srclang=${track.lang}
                label=${track.label === '' ? track.lang : track.label}
                ?default=${index === shown}
              />`,
          )}
        </video>
        ${read.map((place) => this.#panel(place))}
      </div>
      ${this.#controls(file.tracks)}
      ${file.transcript.trim() === '' ? nothing : this.#transcript(file.transcript)}
      ${read.length > 0 ? this.#list(read) : nothing}
    `;
  }

  /** The transcript that came with a file: a button, and the words under it. */
  #transcript(/** @type {string} */ source) {
    const open = this.transcriptOpen;
    return html`
      <button
        type="button"
        class="transcript-toggle wn-btn wn-btn--secondary"
        part="transcript-toggle"
        aria-expanded=${open ? 'true' : 'false'}
        aria-controls="transcript"
        @click=${() => {
          this.transcriptOpen = !open;
        }}
      >
        ${this.text(open ? 'transcript.hide' : 'transcript.show')}
      </button>
      <div
        class="transcript"
        id="transcript"
        part="transcript"
        role="group"
        aria-labelledby="transcript-heading"
        ?hidden=${!open}
      >
        <p class="transcript-heading" id="transcript-heading">${this.text('transcript.heading')}</p>
        ${this.memo('transcript', source, () => block(source, { urlPolicy: httpsOnly }))}
      </div>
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

  /**
   * @param {ReadonlyArray<{lang: string, label: string}>} [tracks] A file's caption tracks. A
   *   framed video passes none: its captions are the provider's, and the toggle is always drawn.
   */
  #controls(tracks) {
    const fence = this.#fence;
    // A file with no caption file has nothing to turn on, so it gets no toggle.
    const captions =
      tracks === undefined || tracks.length > 0
        ? { on: this.captions, onToggle: () => this.#toggleCaptions() }
        : undefined;
    const shared = mediaControls(html, {
      text: (key, values) => this.text(key, values),
      playing: this.playing,
      current: this.current,
      duration: this.duration,
      max: fence,
      onPlay: () => this.#play(),
      onPause: () => this.#pause(),
      onSeek: (seconds) => this.#seek(seconds),
      // Only a player that can change speed gets the control.
      rate: this.canRate
        ? { value: this.rate, onChange: (rate) => this.#setRate(rate) }
        : undefined,
      captions,
    });
    if (tracks === undefined || tracks.length < 2) return shared;

    // Several caption files: the learner says which. Choosing one turns captions on.
    const chosen = this.#track;
    return html`${shared}
      <label class="caption-track" part="caption-track">
        <span>${this.text('captions.language')}</span>
        <select
          class="caption-language wn-select"
          @change=${(/** @type {Event} */ event) =>
            this.#chooseTrack(Number(/** @type {HTMLSelectElement} */ (event.target).value))}
        >
          ${tracks.map(
            (track, index) =>
              html`<option value=${index} ?selected=${index === chosen}>
                ${track.label === '' ? track.lang : track.label}
              </option>`,
          )}
        </select>
      </label>`;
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
                ${locked ? html`<span class="lock" aria-hidden="true">${this.text('locked')}</span>` : nothing}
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
    const frame = /** @type {any} */ (this.renderRoot.querySelector('.frame'));
    const videoId = videoKey(this.config);
    if (frame === null) {
      this.#dropPlayer();
      return;
    }
    // The caption files can change under the same video (an author adding one): the player
    // is told again, once the new tracks are on the element.
    const tracks = JSON.stringify(fileOf(this.config)?.tracks ?? []);
    const retold = tracks !== this.#tracksFor;
    this.#tracksFor = tracks;
    if (this.#player !== null && this.#playerFor === videoId) {
      if (retold && /** @type {any} */ (this.config)?.provider === FILE) {
        this.#showCaptions(this.#player);
      }
      return;
    }

    this.#dropPlayer();
    const provider = /** @type {any} */ (this.constructor).providers[
      /** @type {any} */ (this.config).provider
    ];
    const player = provider.create(frame);
    this.#player = player;
    this.#playerFor = videoId;
    this.canRate = typeof player.setRate === 'function';

    // The wait starts when the frame has loaded, not when it was made: on a slow connection
    // the embed alone can take longer than the wait, and a working video must not be replaced
    // by the notice for that. A frame the page's policy blocks still loads (an error page), so
    // a missing frame-src still ends in the notice.
    this.#answered = false;
    const wait = () => {
      if (this.#answered || this.#player !== player || this.#answerTimer !== null) return;
      this.#answerTimer = setTimeout(() => {
        if (!this.#answered && this.#player === player) this.frameFailed = true;
      }, PLAYER_ANSWER_WITHIN);
    };
    // A file has no frame to wait on: the element says so itself when it cannot be played.
    if (frame instanceof HTMLIFrameElement) {
      frame.addEventListener('load', wait);
      // A same-origin blank frame has loaded before this line runs; a provider's frame has not.
      if (frame.contentDocument?.readyState === 'complete') wait();
    }
    player.addEventListener('ready', () => {
      this.#answered = true;
      if (this.#answerTimer !== null) clearTimeout(this.#answerTimer);
      this.#answerTimer = null;
      // A framed player starts with captions on (its own setting); a file's tracks start
      // off until one is chosen, so a file is always told.
      if (!this.captions || /** @type {any} */ (this.config)?.provider === FILE) {
        this.#showCaptions(player);
      }
      if (this.#rewind) {
        this.#rewind = false;
        if (/** @type {any} */ (this.config)?.provider === FILE) player.seek(0);
      }
      if (this.rate !== 1) player.setRate?.(this.rate);
    });
    player.addEventListener('error', () => {
      this.playing = false;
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
    // A player that is gone plays nothing and will not say so.
    if (this.#watching) {
      this.#stopMeter();
      this.#keep();
    }
  }

  /** @param {{current: number, duration: number | null}} detail */
  #onTime({ current, duration }) {
    if (typeof duration === 'number' && duration > 0) this.duration = duration;
    if (this.#seekTarget !== null) {
      const stale = Math.abs(current - this.#seekTarget.at) > 1.5;
      if (stale && Date.now() - this.#seekTarget.when < 2000) return;
      this.#seekTarget = null;
    }
    const from = this.#last;
    this.#last = current;
    this.current = current;
    this.#meter.tick(current);
    if (this.playing) this.#report(current);

    // The fence holds whatever else is going on, an open panel included: the frame behind a
    // panel is still a player, and nothing may carry it past a locked slot.
    const fence = this.#fence;
    if (!this.playing || this.open !== null) {
      if (current > fence + 0.5) {
        this.#pause();
        this.#seekTo(fence);
      }
      return;
    }

    if (current >= fence) {
      this.#pause();
      this.#seekTo(fence);
    }
    const due = crossed(from, Math.min(current, fence), this.#places, this.#fired, false);
    if (due.length > 0) this.#openSlots(due, true);
  }

  /** @param {string} state */
  #onState(state) {
    const isFile = /** @type {any} */ (this.config)?.provider === FILE;
    // A VIDEO ELEMENT CAN BE PLAYED FROM OUTSIDE THE CONTROLS: a media key, the browser's
    // picture-in-picture window, its own menu. That play did not go through `#play`, which is
    // where a panel due at this moment is opened and where the fence is checked. So it is
    // stopped: behind an open panel it stays stopped, and otherwise it is sent round through
    // `#play` once the element says it has paused, to start again only if `#play` lets it.
    if (isFile && state === 'playing' && (!this.playing || this.open !== null)) {
      this.#rerouting = this.open === null;
      this.playing = false;
      this.#stopMeter();
      this.#player?.pause();
      return;
    }
    if (isFile && state === 'paused' && this.#rerouting) {
      this.#rerouting = false;
      this.playing = false;
      this.#play();
      return;
    }
    if (state === 'playing') {
      this.playing = true;
      this.#ended = false;
      this.#movedWhileStopped = false;
      this.#startMeter();
      // A player may drop a speed set before it was playing.
      if (this.rate !== 1) this.#player?.setRate?.(this.rate);
    }
    // A video waiting for more of itself is not being watched.
    if (state !== 'playing') this.#stopMeter();
    if (state === 'paused') {
      this.playing = false;
      this.#keep();
    }
    if (state !== 'ended') return;
    this.playing = false;
    this.#ended = true;
    if (!this.#movedWhileStopped) this.#report(this.current, true);
    this.#keep();
    if (this.open !== null) return;
    const due = crossed(this.#last, Infinity, this.#places, this.#fired, true);
    if (due.length > 0) this.#openSlots(due, true);
  }

  #play() {
    // Play on an open panel leaves the panel, as Continue does: the video behind it must not
    // play unseen.
    if (this.open !== null) {
      this.#continue();
      if (this.open !== null || this.playing) return;
    }

    const fence = this.#fence;
    if (this.current > fence) this.#seekTo(fence);
    if (this.current >= fence) {
      // Every slot at the fence's moment still to be met: the locked one, and any other there
      // not yet shown. Never only the first, which may be one already answered.
      const due = this.#places
        .filter(
          (place) =>
            place.at === fence &&
            (!this.#fired.has(place.slotId) || isLocked(this.slotAvailability, place.slotId)),
        )
        .map((place) => place.slotId);
      if (due.length > 0) this.#openSlots(due, false);
      return;
    }

    // An intermission at the very moment playback starts from, not yet shown: a slot at 0:00,
    // or one the fence stopped at while it was locked and the host has since unlocked.
    const here = this.#places
      .filter((place) => !this.#fired.has(place.slotId) && Math.abs(place.at - this.current) < 0.5)
      .map((place) => place.slotId);
    if (here.length > 0) {
      this.#openSlots(here, true);
      return;
    }

    this.playing = true;
    this.#player?.play();
  }

  #pause() {
    this.playing = false;
    this.#stopMeter();
    this.#player?.pause();
    this.#keep();
  }

  /** @param {number} requested */
  #seek(requested) {
    const to = clampSeek(requested, this.#fence);
    if (!this.playing) this.#movedWhileStopped = true;
    this.#seekTo(to);
    const scrubber = /** @type {HTMLInputElement | null} */ (
      this.renderRoot.querySelector('.scrubber')
    );
    if (scrubber !== null && Number(scrubber.value) !== to) scrubber.value = String(to);
  }

  /** @param {number} to */
  #seekTo(to) {
    this.#player?.seek(to);
    this.#seekTarget = { at: to, when: Date.now() };
    this.#meter.jump(to);
    this.current = to;
    this.#last = to;
  }

  /** @param {number} rate */
  #setRate(rate) {
    this.rate = rate;
    this.#meter.rate(rate);
    this.#player?.setRate?.(rate);
  }

  #toggleCaptions() {
    this.captions = !this.captions;
    this.#showCaptions(this.#player);
  }

  /** The caption track that shows: the learner's choice, or the one in the page's language. */
  get #track() {
    const tracks = fileOf(this.config)?.tracks ?? [];
    // A choice that no longer names a file (one was removed) is no choice.
    if (this.captionTrack !== null && this.captionTrack < tracks.length) return this.captionTrack;
    const language = this.closest?.('[lang]')?.getAttribute('lang') ?? navigator.language ?? '';
    return trackFor(tracks, language);
  }

  /** Tell a player what to show: captions on or off, and for a file which track. */
  #showCaptions(/** @type {any} */ player) {
    if (/** @type {any} */ (this.config)?.provider === FILE) {
      player?.setCaptions(this.captions, this.#track);
    } else player?.setCaptions(this.captions);
  }

  /** @param {number} index */
  #chooseTrack(index) {
    this.captionTrack = index;
    this.captions = true;
    this.#showCaptions(this.#player);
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
    if (byPlayback) {
      this.#queue = rest;
      const last = this.#places.find((place) => place.slotId === slotIds[slotIds.length - 1]);
      this.#resumeAt = last?.at ?? null;
    } else if (this.open === null) {
      this.#queue = rest;
      this.#resumeAt = null;
    } else {
      // A detour from an open panel: what was still due stays due, after this.
      this.#queue = [...rest, ...this.#queue];
    }
    this.#show(first);
  }

  /** @param {string} slotId */
  #show(slotId) {
    // A locked slot is shown but not counted as met: once the host unlocks it, playback must
    // still stop there.
    if (!isLocked(this.slotAvailability, slotId)) this.#fired.add(slotId);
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

    const resumeAt = this.#resumeAt;
    this.#resumeAt = null;
    this.open = null;
    this.performUpdate();
    /** @type {HTMLElement | null} */ (this.renderRoot.querySelector('button.play'))?.focus();

    // After the video ended short of this slot, there is nothing left to resume: playing an
    // ended video starts it again from the beginning.
    if (resumeAt === null || this.#ended) return;
    this.#seekTo(resumeAt);
    this.#play();
  }
}
