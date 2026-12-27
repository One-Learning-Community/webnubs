// The audio widget: one recording a learner plays, under a title, with an optional transcript.
// No question and no score. It reports how far the learner has listened and, once, that the
// recording played to its end.
//
// THE CONTROLS ARE THE SHARED ONES (`@webnubs/widget-base/media`), the same bar the video draws.
// This file owns what is its own: the title, the transcript, what counts as progress, and what
// to say when the file cannot be played.
//
// THE BROWSER PLAYS THE FILE. There is an `<audio>` element with no browser controls, so it draws
// nothing, and the shared player wraps it. A test swaps the player through `static createPlayer`.
//
// WHAT COUNTS AS PROGRESS. The furthest point reached while playing, as a share of the
// recording's length, reported as each quarter is passed. A learner may seek freely, and one who
// skips ahead and plays from there is counted from there: this widget does not police listening.
// Completion is the recording playing to its end. Moving a stopped recording to its end is not:
// a browser reports that as ended too, and it is not counted.
//
// TIME IS COUNTED AND NOT JUDGED. Beside each event goes how long the recording has been playing
// and how much of it has gone by, under the shared media namespace in the event's `extensions`.
// A host that asks for that namespace can tell a listener from a skipper; a host that does not
// never sees it. Neither count changes what is progress or what is finished.
//
// NOTHING HERE IS A LIVE REGION. The one thing announced, that the recording could not be played,
// goes through the host's `announce` service (A11Y-005).

import { html, nothing, unsafeCSS } from 'lit';
import { block, httpsOnly } from '@webnubs/markdown-dom';
import { assetOf, preferenceStyleSheet } from '@webnubs/widget-base';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import {
  MEDIA_NAMESPACE,
  createElementPlayer,
  createPlayMeter,
  mediaControls,
  mediaStyleSheet,
} from '@webnubs/widget-base/media';
import { readOwn } from '@webnubs/widget-base/state';
import { uiStyleSheet } from '@webnubs/widget-base/ui';
import en from './messages/en.json' with { type: 'json' };
import { audioState, progressOf, quarterOf } from './state.js';
import STYLES from './styles.css?inline';

const styles = unsafeCSS(STYLES);

/** The tag name this module suggests (MODULE-011). */
export const suggestedTagName = 'webnubs-audio';

/** The host services this widget calls (CHANNEL-007). */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** @param {unknown} config */
const titleOf = (config) => {
  const title = readOwn(config, 'title');
  return typeof title === 'string' ? title : '';
};

/** The recording: its address and the transcript that came with it, or null when it cannot be loaded. */
const recordingOf = (/** @type {unknown} */ config) => assetOf(readOwn(config, 'audio'));

/** The transcript, or an empty string when there is none worth a button. */
const transcriptOf = (/** @type {unknown} */ config) => {
  const transcript = recordingOf(config)?.transcript ?? '';
  return transcript.trim() !== '' ? transcript : '';
};

/**
 * What the form schema cannot say, or says and the widget checks again: a recording it can load
 * and a title to name it by.
 *
 * @param {unknown} config
 */
function checks(config) {
  const problems = [];
  if (recordingOf(config) === null) {
    problems.push({ pointer: '/audio/src', key: 'check.audio' });
  }
  if (titleOf(config) === '') problems.push({ pointer: '/title', key: 'check.title' });
  return problems;
}

export class WidgetClass extends WebNubsElement {
  static widgetName = suggestedTagName;
  static capabilities = capabilities;
  static catalog = en;
  static catalogPrefix = 'audio.';
  static unconfigured = 'blank';
  static extraChecks = checks;
  // The record is `{stateVersion: 1, payload: {p, c?, t?, l?}}`; `state.js` says what each is.
  static state = {
    ...audioState,
    // A record that arrives after the learner pressed play is added to what they have done since.
    restoreAfterAction: true,
  };
  // The play button; when the recording cannot be played, the one control left.
  static focusTarget = (/** @type {ShadowRoot} */ root) =>
    root.querySelector('button.play') ?? root.querySelector('button.transcript-toggle');
  static styles = [uiStyleSheet(), mediaStyleSheet(), styles, preferenceStyleSheet()];

  /** What makes a player for the audio element. A test hands in one it can drive. */
  static createPlayer = createElementPlayer;

  /** The clock listening is timed by, in milliseconds. A test hands in one it can move. */
  static now = () => performance.now();

  static properties = {
    current: { state: true },
    duration: { state: true },
    playing: { state: true },
    rate: { state: true },
    failed: { state: true },
    transcriptOpen: { state: true },
  };

  /** The player, once the audio element exists; replaced when the recording changes. */
  #player = /** @type {any} */ (null);
  /** The recording the player was made for. */
  #playerFor = '';
  /** Whether the player has read the recording's length. */
  #ready = false;
  /** The recording at the last config, to tell a change from the same content pushed again. */
  #sourceKey = /** @type {string | null} */ (null);
  /** The furthest point reached, in seconds. */
  #furthest = 0;
  /** The furthest point at the last save, so a pause that added nothing saves nothing. */
  #saved = 0;
  /** Whether the recording has played to its end, now or before this page load. */
  #completed = false;
  /** The last quarter reported, or 1 once the end has been. */
  #reported = 0;
  /** Where a returning learner got to: still to be seeked to, and still to be counted. */
  #resumeTo = 0;
  #restored = 0;
  /** Whether the restored position has been counted against the length. */
  #counted = true;
  /**
   * Whether the learner last moved the slider while the recording was stopped. A browser says a
   * stopped recording moved to its end has ended, and that is not the recording being played.
   */
  #movedWhileStopped = false;
  /** The two counts of time: the clock while playing, and the recording gone by. */
  #meter = this.#newMeter();
  /** Whether the learner has pressed play or moved the slider since the page opened. */
  #acted = false;
  /** Whether the meter is counting: the player said it is playing and has not said otherwise. */
  #listening = false;
  /** The clock count at the last save, in whole seconds: a second listen is worth saving. */
  #savedSpent = 0;

  constructor() {
    super();
    this.current = 0;
    this.duration = /** @type {number | null} */ (null);
    this.playing = false;
    /** The speed the learner chose; 1 is normal. Kept across a change of recording. */
    this.rate = 1;
    this.failed = false;
    this.transcriptOpen = false;
  }

  /** @param {{spent?: number, played?: number}} [had] */
  #newMeter(had) {
    return createPlayMeter({ now: () => /** @type {any} */ (this.constructor).now(), ...had });
  }

  #stopMeter() {
    this.#listening = false;
    this.#meter.stop();
  }

  /** What goes beside an event: the two counts, under the namespace a host may ask for. */
  #time() {
    return { [MEDIA_NAMESPACE]: this.#meter.report() };
  }

  #unsaved() {
    return this.#furthest > this.#saved || this.#meter.report().secondsSpent !== this.#savedSpent;
  }

  disconnectedCallback() {
    // An element taken off the page stops playing, and nothing tells the widget once its player
    // is gone. So it stops here, and saves what was listened to since the last save while the
    // host can still be reached.
    this.playing = false;
    this.#stopMeter();
    if (this.#unsaved()) this.#save();
    super.disconnectedCallback();
    this.#dropPlayer();
  }

  /** @param {Map<string, unknown>} changed */
  willUpdate(changed) {
    super.willUpdate?.(changed);
    if (!changed.has('config')) return;
    // A host often pushes the same content again, as a new object. Only a new recording resets
    // anything: a learner part-way through must not be sent back to the start.
    const sourceKey = JSON.stringify(readOwn(this.config, 'audio') ?? null);
    if (this.#sourceKey !== null && sourceKey !== this.#sourceKey) {
      this.failed = false;
      this.playing = false;
      this.current = 0;
      this.duration = null;
    }
    this.#sourceKey = sourceKey;
  }

  /** @param {Map<string, unknown>} changed */
  updated(changed) {
    super.updated?.(changed);
    const audio = /** @type {HTMLAudioElement | null} */ (this.renderRoot.querySelector('audio'));
    if (audio === null) {
      this.#dropPlayer();
      return;
    }
    const source = audio.getAttribute('src') ?? '';
    if (this.#player !== null && this.#playerFor === source) return;

    this.#dropPlayer();
    const player = /** @type {any} */ (this.constructor).createPlayer(audio);
    this.#player = player;
    this.#playerFor = source;
    player.addEventListener('ready', () => {
      this.#ready = true;
      if (this.rate !== 1) player.setRate(this.rate);
      this.#resume();
    });
    player.addEventListener('time', (/** @type {CustomEvent} */ event) =>
      this.#onTime(event.detail),
    );
    player.addEventListener('state', (/** @type {CustomEvent} */ event) =>
      this.#onState(event.detail),
    );
    player.addEventListener('error', () => this.#onError(source));
  }

  #dropPlayer() {
    this.#player?.destroy();
    this.#stopMeter();
    this.#player = null;
    this.#playerFor = '';
    this.#ready = false;
  }

  // ── Saved state ────────────────────────────────────────────────────────────────────────

  saveState() {
    return {
      furthest: this.#furthest,
      completed: this.#completed,
      spent: this.#meter.spent,
      played: this.#meter.played,
    };
  }

  /**
   * What a returning learner reached was reported when they reached it: nothing is emitted for
   * it. A finished recording starts from the beginning; an unfinished one picks up where it was.
   *
   * @param {{furthest: number, completed: boolean, spent: number, played: number}} model
   */
  restoreState({ furthest, completed, spent, played }) {
    if (this.#acted) {
      this.#addRestored({ furthest, completed, spent, played });
      return;
    }
    this.#meter = this.#newMeter({ spent, played });
    this.#meter.rate(this.rate);
    this.#savedSpent = this.#meter.report().secondsSpent;
    this.#furthest = furthest;
    this.#saved = furthest;
    this.#completed = completed;
    if (completed) this.#reported = 1;
    this.#restored = furthest;
    this.#counted = false;
    this.#resumeTo = completed ? 0 : furthest;
    // The attempt this was listened in is still the attempt: no second start.
    if (furthest > 0 || completed) this.resumeAttempt();
    this.#count();
    this.#resume();
  }

  /**
   * The record arrived after the learner pressed play or moved the slider. It is added to what
   * they have done since, and nothing moves under them: no seek, and the position stays theirs.
   *
   * @param {{furthest: number, completed: boolean, spent: number, played: number}} had
   */
  #addRestored({ furthest, completed, spent, played }) {
    const listening = this.#listening;
    this.#stopMeter();
    this.#meter = this.#newMeter({
      spent: spent + this.#meter.spent,
      played: played + this.#meter.played,
    });
    this.#meter.rate(this.rate);
    if (listening) this.#meter.start(this.current);
    this.#furthest = Math.max(this.#furthest, furthest);
    this.#completed ||= completed;
    if (this.#completed) this.#reported = 1;
    this.#restored = furthest;
    this.#counted = false;
    this.#count();
    // The sum is not what was last saved, whatever was marked saved before the record came.
    this.#save();
  }

  /** Seek to where a returning learner got to, once, as soon as the player can. */
  #resume() {
    if (!this.#ready || this.#resumeTo <= 0 || this.#player === null) return;
    // Never to the very end: a stopped recording moved there is reported as ended.
    const to =
      typeof this.duration === 'number'
        ? Math.max(0, Math.min(this.#resumeTo, Math.floor(this.duration) - 1))
        : this.#resumeTo;
    this.#resumeTo = 0;
    this.#player.seek(to);
    this.#meter.jump(to);
    this.current = to;
  }

  /**
   * Count the quarters a returning learner had already passed, once the length is known, so they
   * are not reported a second time.
   */
  #count() {
    if (this.#counted || typeof this.duration !== 'number') return;
    this.#counted = true;
    this.#reported = Math.max(this.#reported, quarterOf(progressOf(this.#restored, this.duration)));
  }

  // ── The player's reports ───────────────────────────────────────────────────────────────

  /** @param {{current: number, duration: number | null}} detail */
  #onTime({ current, duration }) {
    if (typeof duration === 'number' && duration > 0) {
      this.duration = duration;
      this.#count();
      this.#resume();
    }
    this.current = current;
    this.#meter.tick(current);
    // Only playback counts. A time reported while stopped is the slider being moved.
    if (!this.playing || current <= this.#furthest) return;
    this.#furthest = current;
    const quarter = quarterOf(progressOf(current, this.duration));
    if (quarter <= this.#reported) return;
    this.#reported = quarter;
    this.record('progress.changed', { progress: quarter }, this.#time());
    this.#save();
  }

  /** @param {string} state */
  #onState(state) {
    if (state === 'playing') {
      this.playing = true;
      this.#movedWhileStopped = false;
      this.#listening = true;
      this.#meter.start(this.current);
      return;
    }
    // Waiting for more of the file is not listening: the clock stops until it plays again.
    this.#stopMeter();
    if (state === 'buffering') return;
    this.playing = false;
    if (state === 'ended' && !this.#movedWhileStopped) this.#finish();
    else if (this.#unsaved()) this.#save();
  }

  /** The recording played to its end. Reported once, however often it is played again. */
  #finish() {
    this.#furthest = Math.max(this.#furthest, this.duration ?? this.current);
    if (this.#completed) {
      // A second listen is reported by nothing, and still kept.
      if (this.#unsaved()) this.#save();
      return;
    }
    this.#completed = true;
    this.#reported = 1;
    this.record('progress.changed', { progress: 1 }, this.#time());
    this.record('result.unscored', {}, this.#time());
    this.#save();
  }

  #save() {
    this.#saved = this.#furthest;
    this.#savedSpent = this.#meter.report().secondsSpent;
    this.save();
  }

  /** @param {string} source */
  #onError(source) {
    if (this.failed) return;
    // The control that has focus is about to go. Focus follows to what is left, so a keyboard
    // learner is not dropped at the top of the page.
    if (this.renderRoot?.activeElement?.closest?.('.controls')) {
      this.focusAfterRender(
        transcriptOf(this.config) === '' ? '.unavailable' : 'button.transcript-toggle',
      );
    }
    this.failed = true;
    this.playing = false;
    this.#stopMeter();
    this.announce(this.text('unavailable'));
    console.warn(`[webnubs-audio] The recording could not be played: ${source}`);
  }

  // ── What the learner does ──────────────────────────────────────────────────────────────

  #play() {
    this.#acted = true;
    this.noteAction();
    this.beginAttempt();
    this.#resumeTo = 0;
    this.#player?.play();
  }

  #pause() {
    this.#player?.pause();
  }

  /** @param {number} seconds */
  #seek(seconds) {
    this.#acted = true;
    this.noteAction();
    this.#resumeTo = 0;
    if (!this.playing) this.#movedWhileStopped = true;
    this.#player?.seek(seconds);
    this.#meter.jump(seconds);
    this.current = seconds;
  }

  /** @param {number} rate */
  #setRate(rate) {
    this.rate = rate;
    this.#meter.rate(rate);
    this.#player?.setRate(rate);
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  renderActivity() {
    const config = this.config;
    // Checked already: a recording with no usable address is the error notice.
    const source = recordingOf(config)?.src ?? '';
    const transcript = transcriptOf(config);

    return html`
      <div class="audio" part="audio" role="group" aria-labelledby="title">
        <p class="title" id="title" part="title">${titleOf(config)}</p>
        ${
          this.failed
            ? html`<p class="unavailable" part="unavailable" tabindex="-1">
                ${this.text('unavailable')}
              </p>`
            : html`<audio part="media" preload="metadata" src=${source}></audio> ${mediaControls(
                  html,
                  {
                    text: (key, values) => this.text(key, values),
                    playing: this.playing,
                    current: this.current,
                    duration: this.duration,
                    onPlay: () => this.#play(),
                    onPause: () => this.#pause(),
                    onSeek: (seconds) => this.#seek(seconds),
                    rate: { value: this.rate, onChange: (rate) => this.#setRate(rate) },
                  },
                )}`
        }
        ${transcript === '' ? nothing : this.#transcript(transcript)}
      </div>
    `;
  }

  /** @param {string} source The author's Markdown. */
  #transcript(source) {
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
}
