// `@webnubs/widget-base/media`: what a widget needs to play a recording. One control bar, its
// stylesheet, the clock that writes a time, and a wrapper that makes an `<audio>` or `<video>`
// element answer the same calls as the video widget's YouTube player, so a widget can hold either
// behind the same controls.
//
// WHERE THIS CAME FROM. The control bar, its styles and `formatTime` were the video widget's own
// until 2026-12-25. They moved here, markup unchanged, when the audio widget needed the same bar.
//
// THIS MODULE IMPORTS NOTHING, like every subpath but `./lit` and `./solid`. The control bar is a
// Lit template all the same: the caller hands its own `html` tag in, so the template is built by
// the page's one copy of Lit and this module never names it.
//
// IT CARRIES NO WORDS. Every string is asked of the caller's `text(key, values)`, which resolves it
// in the widget's own catalog and the page's language. The keys are listed on `mediaControls`.
//
// NO LIVE REGION, NO `innerHTML`, NO PREFERENCE MEDIA QUERY: the widget rules hold here too. The
// slider speaks its own time through `aria-valuetext`.

/** The playback speeds the control offers, slowest first. Normal speed is `1`. */
export const MEDIA_RATES = Object.freeze([0.75, 1, 1.25, 1.5, 2]);

/**
 * The value each token falls back to, the same as `tokens.json` in every widget that adopts this
 * sheet. `test/media.test.js` holds the stylesheet to this list.
 */
export const MEDIA_TOKEN_DEFAULTS = Object.freeze({
  '--wn-accent': '#154a9e',
  '--wn-border': '#6f7784',
  '--wn-border-width': '1px',
  '--wn-fg': '#16191d',
  '--wn-fg-muted-strong': '#424a57',
  '--wn-focus-ring-offset': '2px',
  '--wn-focus-ring-width': '2px',
  '--wn-font-size-label': '14px',
  '--wn-radius': '8px',
  '--wn-space-sm': '8px',
  '--wn-space-xs': '4px',
  '--wn-surface': '#ffffff',
  '--wn-target-min': '44px',
});

export const MEDIA_CSS = `
/* The control bar: one row that wraps, so a narrow widget stacks it without a media query. */
.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--wn-space-sm, 8px);
  margin-block-start: var(--wn-space-sm, 8px);
}
.scrubber {
  flex: 1 1 12rem;
  min-inline-size: 8rem;
  accent-color: var(--wn-accent, #154a9e);
}
.time {
  font-size: var(--wn-font-size-label, 14px);
  color: var(--wn-fg-muted-strong, #424a57);
  font-variant-numeric: tabular-nums;
}
/* The speed control: a native select, as tall as a button. Its own appearance is dropped,
   because WebKit will not make the native one taller, and the arrow is drawn from two
   gradients: no image to load, and it takes the text colour. */
.rate {
  appearance: none;
  box-sizing: border-box;
  min-block-size: var(--wn-target-min, 44px);
  padding-block: var(--wn-space-xs, 4px);
  padding-inline: var(--wn-space-sm, 8px) 2em;
  font: inherit;
  color: var(--wn-fg, #16191d);
  background-color: var(--wn-surface, #ffffff);
  background-image:
    linear-gradient(45deg, transparent 50%, currentColor 50%),
    linear-gradient(135deg, currentColor 50%, transparent 50%);
  background-position:
    calc(100% - 1.05em) 50%,
    calc(100% - 0.7em) 50%;
  background-size: 0.35em 0.35em;
  background-repeat: no-repeat;
  border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
  border-radius: var(--wn-radius, 8px);
}
.rate:dir(rtl) {
  background-position:
    0.7em 50%,
    1.05em 50%;
}
/* The clip button, alone on whatever it sits in: a button from the shared sheet, held to the
   height of a target for a widget that draws it without that sheet. */
.clip {
  min-block-size: var(--wn-target-min, 44px);
}
.scrubber:focus-visible,
.rate:focus-visible {
  outline: var(--wn-focus-ring-width, 2px) solid var(--wn-accent, #154a9e);
  outline-offset: var(--wn-focus-ring-offset, 2px);
}
`;

/** @type {CSSStyleSheet | Readonly<{cssText: string}> | undefined} */
let sheet;

/**
 * The control bar's stylesheet, built on first call, then the same object every time. Where there
 * is no `CSSStyleSheet` (Node, a server renderer) it is a frozen `{ cssText }`, as with
 * `uiStyleSheet()`. A widget lists it in `static styles` beside `uiStyleSheet()`, which styles the
 * two buttons.
 *
 * @returns {CSSStyleSheet | Readonly<{cssText: string}>}
 */
export function mediaStyleSheet() {
  if (sheet === undefined) {
    if (typeof globalThis.CSSStyleSheet === 'function') {
      const built = new CSSStyleSheet();
      built.replaceSync(MEDIA_CSS);
      sheet = built;
    } else {
      sheet = Object.freeze({ cssText: MEDIA_CSS });
    }
  }
  return sheet;
}

/**
 * A time as a clock reads it: `m:ss`, or `h:mm:ss` once there are hours. Anything that is not a
 * time (unknown, negative, endless) reads as zero.
 *
 * @param {number | null | undefined} seconds
 * @returns {string}
 */
export function formatTime(seconds) {
  const whole =
    typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
      ? Math.floor(seconds)
      : 0;
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = String(whole % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/**
 * @typedef {object} MediaControlsModel
 * @property {(key: string, values?: Record<string, unknown>) => string} text The caller's catalog.
 *   Asked for `play`, `pause`, `position`, `time` (with `{current, duration}`, each already
 *   written by `formatTime`), and, when those controls are drawn, `captions`, `speed` and
 *   `speed.option` (with `{rate}`).
 * @property {boolean} playing
 * @property {number} current Seconds.
 * @property {number | null | undefined} duration Seconds, or nothing while it is unknown.
 * @property {number} [max] A seek limit in seconds: the slider stops there. Leave it out, or pass
 *   `Infinity`, for none.
 * @property {() => void} onPlay
 * @property {() => void} onPause
 * @property {(seconds: number) => void} onSeek
 * @property {{on: boolean, onToggle: () => void}} [captions] Draws the captions toggle.
 * @property {{value: number, onChange: (rate: number) => void}} [rate] Draws the speed control.
 */

/**
 * The control bar: play or pause, a position slider that speaks its time, the time, and the speed
 * and captions controls when asked for. It holds no state: the caller renders it again whenever
 * the model changes.
 *
 * The play button is a `.wn-btn`, styled by `uiStyleSheet()`. It is never disabled, so it never
 * leaves the tab order.
 *
 * @param {Function} html Lit's `html` tag, from the caller.
 * @param {MediaControlsModel} model
 * @returns {unknown} A Lit template.
 */
export function mediaControls(html, model) {
  const { text, playing, current, duration, onPlay, onPause, onSeek, captions, rate } = model;
  const end =
    typeof duration === 'number' && Number.isFinite(duration) && duration > 0 ? duration : 0;
  const limit = typeof model.max === 'number' && Number.isFinite(model.max) ? model.max : null;
  const max = limit === null ? end : Math.min(end || limit, limit);
  const at = Math.min(typeof current === 'number' && current > 0 ? current : 0, max);
  const time = text('time', { current: formatTime(current), duration: formatTime(duration) });

  return html`
    <div class="controls" part="controls">
      <button
        type="button"
        class="play wn-btn wn-btn--primary"
        part="play"
        @click=${() => (playing ? onPause() : onPlay())}
      >
        ${text(playing ? 'pause' : 'play')}
      </button>
      <input
        class="scrubber"
        part="scrubber"
        type="range"
        min="0"
        max=${String(max)}
        step="1"
        .value=${String(at)}
        aria-label=${text('position')}
        aria-valuetext=${time}
        @input=${(/** @type {Event} */ event) =>
          onSeek(Number(/** @type {HTMLInputElement} */ (event.target).value))}
      />
      <span class="time" part="time">${time}</span>
      ${
        rate
          ? html`<select
              class="rate"
              part="rate"
              aria-label=${text('speed')}
              @change=${(/** @type {Event} */ event) =>
                rate.onChange(Number(/** @type {HTMLSelectElement} */ (event.target).value))}
            >
              ${MEDIA_RATES.map(
                (each) =>
                  html`<option value=${String(each)} ?selected=${each === rate.value}>
                    ${text('speed.option', { rate: String(each) })}
                  </option>`,
              )}
            </select>`
          : ''
      }
      ${
        captions
          ? html`<button
              type="button"
              class="captions wn-btn wn-btn--secondary"
              part="captions"
              aria-pressed=${captions.on ? 'true' : 'false'}
              @click=${() => captions.onToggle()}
            >
              ${text('captions')}
            </button>`
          : ''
      }
    </div>
  `;
}

/**
 * @typedef {object} ClipButtonModel
 * @property {(key: string) => string} text The caller's catalog. Asked for `clip.play` and
 *   `clip.stop`.
 * @property {boolean} playing
 * @property {() => void} onPlay
 * @property {() => void} onStop Stopping is the caller's to define; for a clip it is a pause and
 *   a return to the start, so the next play is the whole clip.
 */

/**
 * One button for a short clip: it plays, and while the clip plays it stops it. For a recording a
 * learner hears whole and hears again (a word said aloud on a card), where a slider and a speed
 * control would be furniture. A long recording wants `mediaControls`.
 *
 * It is a `.wn-btn`, styled by `uiStyleSheet()`, and it says what it does in its words: no
 * pressed state, which would say "on" about a clip that has ended. It is never disabled and is
 * the same element in both states, so focus stays on it.
 *
 * @param {Function} html Lit's `html` tag, from the caller.
 * @param {ClipButtonModel} model
 * @returns {unknown} A Lit template.
 */
export function clipButton(html, { text, playing, onPlay, onStop }) {
  return html`<button
    type="button"
    class="clip wn-btn wn-btn--secondary"
    part="clip"
    @click=${() => (playing ? onStop() : onPlay())}
  >
    ${text(playing ? 'clip.stop' : 'clip.play')}
  </button>`;
}

/** What the element calls each change of state, as the name a widget hears. */
const STATE_EVENTS = Object.freeze({
  playing: 'playing',
  pause: 'paused',
  waiting: 'buffering',
  ended: 'ended',
});

/**
 * A player over an `<audio>` or `<video>` element, with the events and methods of the video
 * widget's YouTube player, so one widget can drive either.
 *
 * Events, on the returned `EventTarget`: `ready` once the element knows its length, straight
 * after a `time` that carries it; `time` with
 * `{current, duration}` (duration `null` while unknown or endless); `state` with `playing`,
 * `paused`, `buffering` or `ended`; and `error` when the file cannot be loaded or played.
 *
 * An element that has already read its length when the player is made is reported the same way,
 * a moment later.
 *
 * It does not create the element, set its source or remove it: the widget renders the element and
 * owns it. `destroy()` only stops listening.
 *
 * @param {HTMLMediaElement} element
 * @returns {EventTarget & {
 *   play: () => void,
 *   pause: () => void,
 *   seek: (seconds: number) => void,
 *   setRate: (rate: number) => void,
 *   setCaptions: (on: boolean) => void,
 *   destroy: () => void,
 * }}
 */
export function createElementPlayer(element) {
  const events = new EventTarget();
  let destroyed = false;
  const emit = (type, detail) => {
    // Nothing after `destroy()`: a play that fails late must not reach a widget that has gone.
    if (!destroyed) events.dispatchEvent(new CustomEvent(type, { detail }));
  };

  const lengthOf = () =>
    Number.isFinite(element.duration) && element.duration > 0 ? element.duration : null;

  /** @type {Array<[string, EventListener]>} */
  const listeners = [
    // The length first, so whoever hears `ready` already has it.
    [
      'loadedmetadata',
      () => {
        emit('time', { current: element.currentTime, duration: lengthOf() });
        emit('ready');
      },
    ],
    ['timeupdate', () => emit('time', { current: element.currentTime, duration: lengthOf() })],
    ['durationchange', () => emit('time', { current: element.currentTime, duration: lengthOf() })],
    ['error', () => emit('error')],
    ...Object.entries(STATE_EVENTS).map(
      ([type, state]) =>
        /** @type {[string, EventListener]} */ ([type, () => emit('state', state)]),
    ),
  ];
  for (const [type, listener] of listeners) element.addEventListener(type, listener);

  // An element that already knows its length will not say so again (a widget put back on the
  // page makes a new player for the same element), so say it for it, once the caller has had
  // the chance to listen.
  if (element.readyState >= 1) {
    queueMicrotask(() => {
      emit('time', { current: element.currentTime, duration: lengthOf() });
      emit('ready');
      if (element.paused === false) emit('state', 'playing');
    });
  }

  return Object.assign(events, {
    play: () => {
      // A browser may refuse to play (the file is gone, the page may not make sound). Pausing
      // while a play is still starting also rejects, with an AbortError, and that is not a fault.
      Promise.resolve(element.play()).catch((reason) => {
        if (reason?.name !== 'AbortError') emit('error');
      });
    },
    pause: () => element.pause(),
    seek: (seconds) => {
      if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return;
      const end = lengthOf();
      element.currentTime = Math.max(0, end === null ? seconds : Math.min(seconds, end));
    },
    setRate: (rate) => {
      if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0)
        element.playbackRate = rate;
    },
    setCaptions: (on) => {
      for (const track of Array.from(element.textTracks ?? [])) {
        if (track.kind === 'captions' || track.kind === 'subtitles') {
          track.mode = on ? 'showing' : 'hidden';
        }
      }
    },
    destroy: () => {
      destroyed = true;
      for (const [type, listener] of listeners) element.removeEventListener(type, listener);
    },
  });
}

/**
 * The namespace a play meter's report travels under, in a telemetry event's `extensions`
 * (TELEMETRY-032). A host that wants the numbers registers this name; one that does not never
 * sees them (TELEMETRY-034).
 */
export const MEDIA_NAMESPACE = 'webnubs.media';

/** The longest silence between reports, in seconds, that is taken as it stands. */
const LONGEST_GAP = 5;
/**
 * How much faster than the clock a recording may go by and still count as played. Twice the top
 * speed offered: anything quicker is a jump, whoever made it.
 */
const FASTEST = 4;

const countOf = (/** @type {unknown} */ value) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

/**
 * Two counts of what a learner did with a recording, both in seconds and both counting a replay
 * again: `spent`, the clock time it was playing, and `played`, how much of the recording went
 * by. They differ at any speed but normal, and a learner who skips has little of either.
 *
 * It measures and judges nothing. The widget says when playing starts and stops, hands over each
 * position the player reports, and says when the learner jumps or changes speed.
 *
 * @param {{now?: () => number, spent?: number, played?: number}} [options] `now` is a clock in
 *   milliseconds; `spent` and `played` are what a returning learner already had.
 */
export function createPlayMeter(options = {}) {
  const now = options.now ?? (() => performance.now());
  let spent = countOf(options.spent);
  let played = countOf(options.played);
  let running = false;
  let mark = 0;
  let last = 0;
  let speed = 1;

  /** The clock time since the last mark, in seconds, as it is. */
  const gap = () => {
    const at = now();
    const seconds = Math.max(0, at - mark) / 1000;
    mark = at;
    return seconds;
  };

  return {
    /** Playing began, at this position. */
    start(position) {
      if (running) return;
      running = true;
      mark = now();
      last = countOf(position);
    },
    /** The speed the learner chose, which turns recording into clock through a long silence. */
    rate(value) {
      speed = countOf(value) || 1;
    },
    /** The player reported this position. */
    tick(position) {
      if (!running) return;
      const seconds = gap();
      const step = position - last;
      const playing = step > 0 && step <= seconds * FASTEST;
      if (playing) played += step;
      // A LONG SILENCE IS NOT TRUSTED AS IT STANDS. A page that heard nothing for minutes was
      // asleep with its laptop, and the recording stood still, or was behind a locked screen
      // with the sound going on. The recording says which: the clock gets what it moved, at
      // the speed chosen, and never more than the silence.
      if (seconds <= LONGEST_GAP) spent += seconds;
      else spent += playing ? Math.min(seconds, step / speed) : LONGEST_GAP;
      last = position;
    },
    /** The learner moved to this position: what lies between was not played. */
    jump(position) {
      last = countOf(position);
    },
    /** Playing stopped. */
    stop() {
      if (!running) return;
      spent += Math.min(gap(), LONGEST_GAP);
      running = false;
    },
    get spent() {
      return spent;
    },
    get played() {
      return played;
    },
    /** Both counts in whole seconds, as they go under `MEDIA_NAMESPACE`. */
    report() {
      return { secondsSpent: Math.round(spent), secondsPlayed: Math.round(played) };
    },
  };
}
