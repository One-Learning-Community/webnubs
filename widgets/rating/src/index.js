// The reference Rating widget's module: the exports a host resolves and the element a learner uses.
//
// WHAT THIS WIDGET IS FOR, IN THIS PROJECT'S TERMS. It is the first widget here to report a
// response that has no correctness. Every widget before it answered "was the learner right";
// this one answers "what did the learner say", which makes it the normal case for
// `TELEMETRY-011`'s ungraded path and for the SCORM 1.2 adapter's `rating` -> `likert` branch.
// It emits `item.responded` with `itemKind: 'rating'`, `progress.changed` and `result.unscored`,
// and never a judgement, a weight or a scored result.
//
// Everything that is protocol rather than this widget (the host connection, the host-set
// properties, the empty and error notices, the root wrapper with language, direction and
// preferences, saving and restoring, the call lifetime, telemetry plumbing and `focus()`) is the
// base class's: `WebNubsElement` from `@webnubs/widget-base/lit`. What is here is the scale.
//
// The points are native radio inputs in one group, so arrow-key movement, the single tab stop
// and "selection follows focus" are the platform's: there is no keyboard module here and no
// `.focus()` call. The selected point's weight change is keyed off the input's `:checked` state
// in the stylesheet, not off a class this element renders.
//
// Lit, `@webnubs/widget-base` and `@webnubs/markdown` are host-provided (MODULE-001): imported
// by the specifiers a host maps, never bundled. `@webnubs/markdown-dom` is bundled. Nothing is read from the environment
// (A11Y-011, A11Y-012), there is no live region (A11Y-005), and no markup string is formed: the
// author's prompt is rendered to DOM nodes by the closed-set Markdown renderer.
//
// THIS MODULE REGISTERS NOTHING. There is no `customElements.define` in it and there must not be:
// the host owns the name it registers under (MODULE-019), and `suggestedTagName` is a suggestion.
// No dynamic `import(` either, and no live region of any kind (no `role=` alert or status, no
// aria-live). The telemetry says what was said and never whether it was right: there is no
// `result.scored` anywhere in this module, only `result.unscored`.
//
// THE EXPOSED PART NAMES ARE PUBLISHED AND OPTIONAL: `scale`, `prompt`, `points`, `point`,
// `point-label`, `notice`, `notice-heading`, `notice-body`. Nothing in the viewer, the host, a
// conformance test or the protocol may depend on any of them existing.
//
// No display-string literal appears below. Every string a learner reads resolves through the
// catalog. A point's LABEL is not an exception: it is the author's content.

import { html, unsafeCSS } from 'lit';
import { block } from '@webnubs/markdown-dom';
import { preferenceStyleSheet } from '@webnubs/widget-base';
import { WebNubsElement } from '@webnubs/widget-base/lit';
import { uiStyleSheet } from '@webnubs/widget-base/ui';
import { readOwn } from '@webnubs/widget-base/state';
import en from './messages/en.json' with { type: 'json' };
import { decodeState, encodeStateValue } from './state.js';
import STYLES from './styles.css?inline';

const styles = unsafeCSS(STYLES);

/** The tag name this module suggests to a host (MODULE-011, MODULE-012). */
export const suggestedTagName = 'webnubs-rating';

/** The host services this widget calls (CHANNEL-007, CHANNEL-008). */
export const capabilities = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/**
 * The smallest number of points that is a scale. Declared in the form schema too, and the
 * duplication is deliberate: the schema stops an author, this is what the renderer does about
 * content that reached it by a route that never passed an install gate.
 */
const MINIMUM_POINTS = 2;

/**
 * The `itemId` of the one item this widget reports (TELEMETRY-008).
 *
 * FIXED, NOT AUTHORED. The requirement is an identifier of the item WITHIN the widget, and a
 * rating question is one item. A host tells one question from another by the placement it
 * already knows, so asking the author to invent a name here bought nothing.
 */
const ITEM_ID = 'question';

/**
 * The schemes an address in the prompt may carry (TEXT-009, TEXT-010). Membership of the fully
 * decoded scheme, never a search for a forbidden one. A relative reference is refused: a widget
 * rendering standalone has no asset base to resolve it against.
 */
const PERMITTED_SCHEMES = new Set(['https:', 'http:']);

/** @param {string} url */
function isPermittedUrl(url) {
  if (typeof url !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return PERMITTED_SCHEMES.has(parsed.protocol.toLowerCase());
}

/** The scale's points as an array, without trusting the configuration to have one. */
function pointsOf(config) {
  const points = readOwn(config, 'points');
  return Array.isArray(points) ? points : [];
}

const pointIdsOf = (config) => pointsOf(config).map((point) => String(readOwn(point, 'id')));

/**
 * Whether the configuration offers too few points to be a scale. Checked before the schema
 * verdict, so the specific "nothing to choose from" notice is not swallowed by the generic one.
 *
 * The shape is checked before the length: `points` ABSENT is the author writing no answers, and
 * `points` a LIST that is too short is the author writing too few. Every other shape (a string,
 * an object) is a packaging fault and belongs to the error notice, which tells an administrator
 * to look at the content rather than telling an author to edit a field.
 */
function hasTooFewPoints(config) {
  const points = readOwn(config, 'points');
  if (points === undefined || points === null) return true;
  return Array.isArray(points) && points.length < MINIMUM_POINTS;
}

export class WidgetClass extends WebNubsElement {
  static widgetName = suggestedTagName;
  static capabilities = capabilities;
  static catalog = en;
  // This widget's catalog keys already carry their own namespace (`rating.error.heading`).
  static catalogPrefix = 'rating.';
  // No config: a blank root. Too few points: the empty notice, before the schema is consulted.
  static unconfigured = 'blank';
  static empty = hasTooFewPoints;
  static emptyPointer = '/points';
  /**
   * The one shape this widget insists on itself: `points` must be a list, because the scale
   * is drawn from it. Everything else about the settings was checked by the host when it
   * accepted the content (FORM-055). A `points` that is absent is the empty notice, and one that
   * is not a list is the error notice, here and in `checkConfig`.
   */
  static extraChecks = (config) =>
    Array.isArray(readOwn(config, 'points')) ? [] : [{ pointer: '/points', key: 'check.invalid' }];
  // The record is `{v: 1, p: <pointId>}`, kept as it was saved. A point the scale no longer has
  // is a discard, never a snap to a neighbour (STATE-005); `state.js` carries the argument.
  static state = {
    write: (pointId) => encodeStateValue(pointId),
    read(value, config) {
      const result = decodeState(value, pointIdsOf(config));
      return result.discarded ? result : { discarded: false, model: result.value };
    },
  };
  static focusTarget = (root) =>
    root.querySelector('input[type="radio"]:checked') ?? root.querySelector('input[type="radio"]');
  static styles = [uiStyleSheet(), styles, preferenceStyleSheet()];

  static properties = {
    selectedId: { state: true },
  };

  constructor() {
    super();
    this.selectedId = null;
  }

  // ── Saved state ────────────────────────────────────────────────────────────────────────

  saveState() {
    return this.selectedId;
  }

  /** A restored answer was reported when the learner gave it: nothing is emitted for it. */
  restoreState(pointId) {
    this.selectedId = pointId;
  }

  // ── The interaction ────────────────────────────────────────────────────────────────────

  /**
   * The learner selected a point. Selection follows focus in a native radio group, so this runs
   * once per arrow press with no debounce: the announcement is one string per selection, and
   * the platform has already put focus on the radio the learner operated.
   */
  choosePoint(id, label, index, total) {
    this.beginAttempt();
    this.selectedId = id;
    this.record('item.responded', {
      itemId: ITEM_ID,
      itemKind: 'rating',
      response: id,
    });
    this.record('progress.changed', { progress: 1 });
    this.record('result.unscored', {});
    this.save();
    this.announce(this.text('announce.selected', { label, n: index + 1, total }, total));
  }

  // ── Rendering ──────────────────────────────────────────────────────────────────────────

  renderActivity() {
    const points = pointsOf(this.config);
    const prompt = readOwn(this.config, 'prompt');
    const source = typeof prompt === 'string' ? prompt : '';
    return html`
      <fieldset class="scale" part="scale">
        <legend class="prompt" part="prompt">
          ${this.memo('prompt', source, () => block(source, { urlPolicy: isPermittedUrl }))}
        </legend>
        <div class="points" part="points">
          ${points.map((point, index) => this.renderPoint(point, index, points.length))}
        </div>
      </fieldset>
    `;
  }

  renderPoint(point, index, total) {
    const id = String(readOwn(point, 'id'));
    const label = String(readOwn(point, 'label'));
    const chosen = this.selectedId === id;
    return html`
      <label class="point wn-option" part="point">
        <input
          class="wn-mark wn-mark--radio"
          type="radio"
          name="rating-point"
          .value=${id}
          .checked=${chosen}
          @change=${() => this.choosePoint(id, label, index, total)}
        />
        <span class="point-label" part="point-label">${label}</span>
      </label>
    `;
  }
}
