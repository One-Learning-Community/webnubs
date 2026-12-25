// The image hotspots widget's module: the exports a host resolves and the element a learner uses.
//
// An image with regions on it. A learner opens a region to read about it. There is no question
// and no score: the widget reports which share of the regions has been opened, and completion.
//
// Everything that is protocol (the host connection, the host-set properties, the notices, the
// root wrapper, saving and restoring, telemetry plumbing, `focus()`) is the base class's.
//
// THIS MODULE REGISTERS NOTHING: no `customElements.define`, no dynamic import, no live region
// (A11Y-005: an open is announced through the host). The editor's placement control is a
// separate module, `src/authoring/`, that learners never load.
//
// REGION COORDINATES ARE PHYSICAL. A placement's `x` is measured from the image's left edge in
// every language, because an image does not mirror when the text around it does. So this file
// and its stylesheet position with `left` and `top`, never with logical properties.
//
// No display-string literal appears below: every string a learner reads that is not the
// author's content comes from the catalog.

import { html, nothing, unsafeCSS } from 'lit';
import { block } from '@webnubs/markdown-dom';
import { preferenceStyleSheet } from '@webnubs/widget-base';
import { WebNubsElement, icon } from '@webnubs/widget-base/lit';
import { readOwn } from '@webnubs/widget-base/state';
import { uiStyleSheet } from '@webnubs/widget-base/ui';
import {
  centreOf,
  popoverSide,
  readPlacement,
  trimPlacement,
  spotlightBackground,
} from './geometry.js';
import en from './messages/en.json' with { type: 'json' };
import { decodeState, encodeState, progressOf } from './state.js';
import STYLES from './styles.css?inline';

const styles = unsafeCSS(STYLES);

/** The tag name this module suggests to a host (MODULE-011, MODULE-012). */
export const suggestedTagName = 'webnubs-image-hotspots';

/** The host services this widget calls (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

const LOOKS = Object.freeze(['targets', 'boxes', 'spotlight']);

/** Below this width of the widget, in CSS pixels, a region opens below the image. */
const NARROW_BELOW = 480;

/** With less room than this beside a region, in CSS pixels, it opens below the image too. */
const MIN_ROOM = 160;

/**
 * The schemes this widget will load: the image's, and any in a region's text (TEXT-009,
 * TEXT-010). A host accepts only https for an asset (FORM-024); http is tolerated here, as in
 * the flashcard, for content that reached the widget by another route.
 * Membership of the parsed scheme, never a search for a forbidden one. A relative reference is
 * refused: a widget rendering standalone has no base to resolve it against.
 */
const PERMITTED_SCHEMES = new Set(['https:', 'http:']);

/** The normalised address when it is one this widget will load, else `null`. */
function permittedUrl(url) {
  if (typeof url !== 'string') return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  return PERMITTED_SCHEMES.has(parsed.protocol.toLowerCase()) ? parsed.href : null;
}

const isPermittedUrl = (url) => permittedUrl(url) !== null;

/** The regions as an array, without trusting the configuration to have one. */
function regionsOf(config) {
  const regions = readOwn(config, 'regions');
  return Array.isArray(regions) ? regions : [];
}

/** No regions at all: the empty notice. Any other wrong shape is the error notice. */
function hasNoRegions(config) {
  const regions = readOwn(config, 'regions');
  if (regions === undefined || regions === null) return true;
  return Array.isArray(regions) && regions.length === 0;
}

const titleOf = (region) => {
  const title = readOwn(region, 'title');
  return typeof title === 'string' ? title : '';
};

const lookOf = (config) => {
  const look = readOwn(config, 'look');
  return LOOKS.includes(look) ? look : 'targets';
};

/**
 * What this widget needs that it would otherwise draw wrongly. The host checked the settings
 * against the form schema when it accepted the content (FORM-055); content also reaches a
 * renderer by routes that never passed that gate, and a region drawn in the wrong place, or
 * left out, is a different picture from the one that was published. So nothing is part-drawn.
 */
function checks(config) {
  if (!Array.isArray(readOwn(config, 'regions')))
    return [{ pointer: '/regions', key: 'check.invalid' }];
  const problems = [];
  if (!isPermittedUrl(readOwn(config, 'image')))
    problems.push({ pointer: '/image', key: 'check.image' });
  const alt = readOwn(config, 'alt');
  if (typeof alt !== 'string' || alt === '') problems.push({ pointer: '/alt', key: 'check.alt' });
  regionsOf(config).forEach((region, index) => {
    if (titleOf(region) === '')
      problems.push({ pointer: `/regions/${index}/title`, key: 'check.region' });
    if (readPlacement(readOwn(region, 'placement')) === null) {
      problems.push({ pointer: `/regions/${index}/placement`, key: 'check.region' });
    }
  });
  return problems;
}

const percent = (value) => `${value}%`;

// Lengths written into element styles below. They repeat the stylesheet's tokens, with the same
// fallbacks, because a position that mixes a percentage of the image with a token cannot be
// written in the stylesheet without a private custom property per region.
const HALF_TARGET = 'calc(var(--wn-target-min, 44px) / 2)';
const MIN_BOX = '24px';
const GAP = 'var(--wn-space-sm, 8px)';
const POPOVER_SIZE = `min(20rem, calc(100% - 2 * ${GAP}))`;

export class WidgetClass extends WebNubsElement {
  static widgetName = suggestedTagName;
  static capabilities = capabilities;
  static catalog = en;
  static catalogPrefix = 'hotspots.';
  static unconfigured = 'blank';
  static empty = hasNoRegions;
  static emptyPointer = '/regions';
  static extraChecks = checks;
  // The record is `{v: 1, o: [<index>, ...]}`; `state.js` says why it is by position.
  static state = {
    write: ({ opened, completed }) => encodeState(opened, completed),
    read(value, config) {
      const result = decodeState(value, regionsOf(config).length);
      if (result.discarded) return result;
      return { discarded: false, model: { opened: result.opened, completed: result.completed } };
    },
  };
  static focusTarget = (root) =>
    root.querySelector('button.region[aria-expanded="true"]') ??
    root.querySelector('button.region');
  static styles = [uiStyleSheet(), styles, preferenceStyleSheet()];

  static properties = {
    openIndex: { state: true },
    imageFailed: { state: true },
    opened: { state: true },
    narrow: { state: true },
    stageHeight: { state: true },
  };

  /** Whether completion has been reported, or was already reached before this page load. */
  #completed = false;
  #resize = null;
  /** Selector to style properties, gathered while rendering and written in `updated()`. */
  #styles = new Map();
  #frame = 0;
  /** What the image and the regions were at the last config, to tell a change from a re-push. */
  #imageKey = null;
  #regionsKey = null;
  /** Set when a region opens, so `updated()` can move focus to a panel that is not beside it. */
  #justOpened = false;
  #focusWasInPopover = false;

  constructor() {
    super();
    this.openIndex = null;
    this.imageFailed = false;
    /** @type {number[]} The positions of the regions opened so far. */
    this.opened = [];
    this.narrow = false;
    /** The image's rendered height in CSS pixels, 0 until it is known. */
    this.stageHeight = 0;
  }

  connectedCallback() {
    super.connectedCallback();
    // The widget's own width, not a preference and not the page's: it decides only where a
    // region opens. A container query could not move the popover out of the image's layer.
    // Applied on the next frame: re-rendering inside the observer's own callback changes this
    // element's height in the frame being observed, which the browser reports as a loop.
    this.#resize = new ResizeObserver(([entry]) => {
      const narrow = entry.contentRect.width < NARROW_BELOW;
      cancelAnimationFrame(this.#frame);
      this.#frame = requestAnimationFrame(() => {
        if (narrow !== this.narrow) this.narrow = narrow;
        this.measureStage();
      });
    });
    this.#resize.observe(this);
  }

  disconnectedCallback() {
    cancelAnimationFrame(this.#frame);
    this.#resize?.disconnect();
    this.#resize = null;
    super.disconnectedCallback();
  }

  /** The image's rendered height: how much room there is to open a region beside it. */
  measureStage() {
    const height = this.renderRoot?.querySelector('.image')?.clientHeight ?? 0;
    if (height !== this.stageHeight) this.stageHeight = height;
  }

  willUpdate(changed) {
    super.willUpdate?.(changed);
    this.#focusWasInPopover =
      this.renderRoot?.querySelector('.popover')?.matches(':focus-within') ?? false;
    if (!changed.has('config')) return;
    // A host often pushes the same content again, as a new object. Only a real change resets
    // anything: a learner reading a region must not have it close under them.
    const imageKey = JSON.stringify(readOwn(this.config, 'image') ?? null);
    const regionsKey = JSON.stringify(
      regionsOf(this.config).map((region) => [titleOf(region), readOwn(region, 'placement')]),
    );
    if (this.#imageKey !== null && imageKey !== this.#imageKey) this.imageFailed = false;
    if (this.#regionsKey !== null && regionsKey !== this.#regionsKey) {
      // Positions refer to the new list.
      const count = regionsOf(this.config).length;
      this.openIndex = null;
      this.opened = this.opened.filter((index) => index < count);
      this.#reportIfComplete();
    }
    this.#imageKey = imageKey;
    this.#regionsKey = regionsKey;
  }

  /**
   * Write the positions gathered while rendering, through the CSSOM. Not a `style` attribute:
   * a strict content security policy refuses those, and an LMS frame is where this runs.
   */
  updated(changed) {
    super.updated?.(changed);
    for (const node of this.renderRoot.querySelectorAll('.region, .window, .popover')) {
      node.removeAttribute('style');
    }
    for (const [selector, properties] of this.#styles) {
      const node = this.renderRoot.querySelector(selector);
      if (node === null) continue;
      for (const [name, value] of Object.entries(properties)) node.style.setProperty(name, value);
    }
    // What opened is drawn in a different place when it moves between beside its region and
    // below the image, so it is a new element and focus inside the old one is gone.
    const popover = this.renderRoot.querySelector('.popover');
    if (this.#focusWasInPopover && popover !== null && !popover.matches(':focus-within')) {
      (popover.matches('.popover--panel') ? popover : popover.querySelector('button'))?.focus();
    }
    this.#focusWasInPopover = false;
    if (this.#justOpened) {
      this.#justOpened = false;
      // Below the image, what opened is no longer next to its region in reading or tab order,
      // so focus goes to it. Beside the region it follows its button and needs no help.
      this.renderRoot.querySelector('.popover--panel')?.focus();
    }
  }

  // ── Saved state ────────────────────────────────────────────────────────────────────────

  saveState() {
    return { opened: this.opened, completed: this.#completed };
  }

  /**
   * Restored regions were reported when the learner opened them: nothing is emitted for them.
   * The one exception is completion that was never reported (see `#reportIfComplete`).
   */
  restoreState({ opened, completed }) {
    this.opened = opened;
    // The attempt these regions were opened in is still the attempt: no second start.
    if (opened.length > 0) this.resumeAttempt();
    this.#completed = completed;
    this.#reportIfComplete();
  }

  /**
   * Report completion that the content, not the learner, brought about: an author removed the
   * regions a learner had not opened. Without this the host would hold the activity incomplete
   * for good, because opening a region already opened reports nothing.
   */
  #reportIfComplete() {
    if (this.#completed || this.opened.length === 0) return;
    if (progressOf(this.opened, regionsOf(this.config).length) < 1) return;
    this.#completed = true;
    this.record('progress.changed', { progress: 1 });
    this.record('result.unscored', {});
    this.save();
  }

  // ── The interaction ────────────────────────────────────────────────────────────────────

  /** Open a region, or close it when it is the open one. */
  toggleRegion(index) {
    if (this.openIndex === index) {
      this.openIndex = null;
      return;
    }
    const regions = regionsOf(this.config);
    this.openIndex = index;
    this.#justOpened = true;
    this.noteAction();
    this.announce(
      this.text('announce.opened', {
        title: titleOf(regions[index]),
        n: index + 1,
        total: regions.length,
      }),
    );
    if (this.opened.includes(index)) return;

    this.beginAttempt();
    this.opened = [...this.opened, index].sort((a, b) => a - b);
    const progress = progressOf(this.opened, regions.length);
    this.record('progress.changed', { progress });
    if (progress >= 1 && !this.#completed) {
      this.#completed = true;
      this.record('result.unscored', {});
    }
    this.save();
  }

  /** Close what is open and put focus back on its region. */
  closeRegion() {
    const index = this.openIndex;
    if (index === null) return;
    this.openIndex = null;
    this.focusAfterRender(`button.region[data-index="${index}"]`);
  }

  onKeydown(event) {
    if (event.key !== 'Escape' || this.openIndex === null) return;
    event.preventDefault();
    this.closeRegion();
  }

  onImageError(source) {
    this.imageFailed = true;
    console.warn(`[webnubs-image-hotspots] The image could not be loaded: ${source}`);
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  renderActivity() {
    this.#styles.clear();
    const config = this.config;
    const look = lookOf(config);
    const source = permittedUrl(readOwn(config, 'image'));
    const alt = String(readOwn(config, 'alt'));
    const regions = regionsOf(config).map((region, index) => ({
      index,
      title: titleOf(region),
      text: readOwn(region, 'text'),
      // Checked already (a region with no usable placement is the error notice). Trimmed, so a
      // box that runs past the image in content no editor made stops at the image's edge.
      placement: trimPlacement(readPlacement(readOwn(region, 'placement'))),
      opened: this.opened.includes(index),
    }));
    const total = regions.length;
    const open = this.openIndex === null ? undefined : regions[this.openIndex];
    const note = html`<span id="opened-note" hidden>${this.text('region.opened')}</span>`;

    if (this.imageFailed) {
      // The image is gone but what the author wrote about it is not: every region, in order,
      // as the same buttons, with what opens straight after its button.
      return html`
        <div class="activity is-list" data-look=${look} @keydown=${this.onKeydown}>
          <p class="image-unavailable" part="image-unavailable">
            ${this.text('image.unavailable', { alt })}
          </p>
          <div class="list">
            ${regions.map((region) => [
              this.renderRegion(region, look, null),
              region === open ? this.renderPopover(region, null) : nothing,
            ])}
          </div>
          ${note}
        </div>
      `;
    }

    const side = open === undefined ? null : this.sideOf(open, look);
    const inPanel = side === 'panel';
    return html`
      <div class="activity" data-look=${look} @keydown=${this.onKeydown}>
        <div class="stage" part="stage">
          <img
            class="image"
            part="image"
            src=${source}
            alt=${alt}
            decoding="async"
            @load=${() => this.measureStage()}
            @error=${() => this.onImageError(source)}
          />
          ${look === 'spotlight' ? html`<div class="dim"></div>` : nothing}
          <div class="layer">
            ${regions.map((region) => [
              look === 'spotlight' ? this.renderWindow(region, source) : nothing,
              this.renderRegion(region, look, source),
              region === open && !inPanel
                ? this.renderPopover(region, { side, look, total })
                : nothing,
            ])}
          </div>
        </div>
        ${open !== undefined && inPanel ? this.renderPopover(open, 'panel') : nothing} ${note}
      </div>
    `;
  }

  /** Where an open region's popover goes: beside it on the image, or in the panel below. */
  sideOf(region, look) {
    if (this.narrow) return 'panel';
    const { placement } = region;
    const onTarget = look === 'targets';
    const top = onTarget ? centreOf(placement).y : placement.y;
    const bottom = onTarget ? centreOf(placement).y : placement.y + placement.height;
    const side = popoverSide(top, bottom);
    if (side === 'panel' || this.stageHeight === 0) return side;
    // A share of a short image is not much room. Measured in pixels, less what the popover
    // keeps clear of its region (a target's radius, about 22) and of the image's edge. The 22
    // is half the default `--wn-target-min`; a host that changes it shifts this by a few pixels.
    const share = side === 'below' ? 100 - bottom : top;
    const room = (share / 100) * this.stageHeight - (onTarget ? 38 : 16);
    return room < MIN_ROOM ? 'panel' : side;
  }

  /**
   * The spotlight's window for one region: the undimmed image, showing through at exactly the
   * region's box. It is its own element, not the button's background, because a button is kept
   * at a pressable size and inside the image, and a window that followed it would show the wrong
   * part of the picture.
   */
  renderWindow(region, source) {
    const { index, placement } = region;
    const background = spotlightBackground(placement);
    this.#styles.set(`.layer > .window[data-index="${index}"]`, {
      left: percent(placement.x),
      top: percent(placement.y),
      width: percent(placement.width),
      height: percent(placement.height),
      'border-radius': percent(placement.rounding),
      'background-image': `url(${JSON.stringify(source)})`,
      'background-size': `${percent(background.sizeX)} ${percent(background.sizeY)}`,
      'background-position': `${percent(background.posX)} ${percent(background.posY)}`,
    });
    return html`<span class="window" data-index=${index}></span>`;
  }

  /**
   * One region's button. Its text is its number, then its title: the number is what a sighted
   * learner sees on the image, and the two together are its accessible name (WCAG 2.5.3: the
   * visible label is part of the name).
   */
  renderRegion(region, look, source) {
    const { index, placement, opened } = region;
    const expanded = this.openIndex === index;
    if (source !== null) {
      const at = `button.region[data-index="${index}"]`;
      if (look === 'targets') {
        const centre = centreOf(placement);
        this.#styles.set(at, {
          left: `clamp(${HALF_TARGET}, ${centre.x}%, calc(100% - ${HALF_TARGET}))`,
          top: `clamp(${HALF_TARGET}, ${centre.y}%, calc(100% - ${HALF_TARGET}))`,
        });
      } else {
        this.#styles.set(at, {
          left: `min(${placement.x}%, calc(100% - ${MIN_BOX}))`,
          top: `min(${placement.y}%, calc(100% - ${MIN_BOX}))`,
          width: percent(placement.width),
          height: percent(placement.height),
          'border-radius': percent(placement.rounding),
        });
      }
    }
    // prettier-ignore
    return html`<button
        type="button"
        class="region"
        part="region"
        data-index=${index}
        ?data-opened=${opened}
        aria-expanded=${expanded ? 'true' : 'false'}
        aria-describedby=${opened ? 'opened-note' : nothing}
        aria-controls=${expanded ? 'popover' : nothing}
        @click=${() => this.toggleRegion(index)}
      ><span class="marker" part="marker"><span class="number">${index + 1}</span>${opened ? icon('check') : nothing}</span><span class="region-title"><span class="separator">. </span>${region.title}</span></button>`;
  }

  /**
   * What opens for a region: its title, its text, and a way to close it.
   *
   * The title is not a heading element. A widget cannot know what heading level the page around
   * it has reached, and a guessed level breaks the page's outline. It names the group instead.
   *
   * @param {object} region
   * @param {{side: string, look: string, total: number} | 'panel' | null} anchor Where on the
   *   image it opens; `'panel'` for below the image; `null` in the list, after its button.
   */
  renderPopover(region, anchor) {
    const source = typeof region.text === 'string' ? region.text : '';
    const beside = anchor !== null && anchor !== 'panel';
    if (beside) {
      const { placement } = region;
      const centre = centreOf(placement);
      const below = anchor.side === 'below';
      // The region's button as it is really drawn: a target is held inside the image, and a box
      // is never smaller than a pressable size. The popover keeps clear of that, not of the
      // numbers in the content.
      let top;
      let bottom;
      let middle;
      if (anchor.look === 'targets') {
        const y = `clamp(${HALF_TARGET}, ${centre.y}%, calc(100% - ${HALF_TARGET}))`;
        top = `calc(${y} - ${HALF_TARGET})`;
        bottom = `calc(${y} + ${HALF_TARGET})`;
        middle = `clamp(${HALF_TARGET}, ${centre.x}%, calc(100% - ${HALF_TARGET}))`;
      } else {
        top = `min(${placement.y}%, calc(100% - ${MIN_BOX}))`;
        bottom = `calc(${top} + max(${placement.height}%, ${MIN_BOX}))`;
        middle = `${centre.x}%`;
      }
      this.#styles.set('.layer > .popover', {
        left: `clamp(${GAP}, calc(${middle} - ${POPOVER_SIZE} / 2), calc(100% - ${POPOVER_SIZE} - ${GAP}))`,
        width: POPOVER_SIZE,
        ...(below
          ? { top: `calc(${bottom} + ${GAP})`, 'max-height': `calc(100% - ${bottom} - 2 * ${GAP})` }
          : {
              bottom: `calc(100% - ${top} + ${GAP})`,
              'max-height': `calc(${top} - 2 * ${GAP})`,
            }),
      });
    }
    const kind = beside
      ? `popover--${anchor.side}`
      : anchor === 'panel'
        ? 'popover--flow popover--panel'
        : 'popover--flow';
    return html`
      <div
        class="popover ${kind}"
        id="popover"
        part="popover"
        role="group"
        aria-labelledby="popover-title"
        tabindex=${beside ? '0' : anchor === 'panel' ? '-1' : nothing}
      >
        <div class="popover-head">
          <p class="popover-title" part="popover-title" id="popover-title">${region.title}</p>
          <button
            type="button"
            class="wn-btn wn-btn--icon popover-close"
            aria-label=${this.text('popover.close')}
            @click=${() => this.closeRegion()}
          >
            ${icon('circle-x')}
          </button>
        </div>
        ${
          source === ''
            ? nothing
            : html`<div class="popover-text" part="popover-text">
                ${this.memo(`text-${region.index}`, source, () => block(source, { urlPolicy: isPermittedUrl }))}
              </div>`
        }
      </div>
    `;
  }
}
