// The look every WebNubs widget shares: buttons, the feedback line, answer rows, drawn
// checkboxes and radios, bank chips and the tray, slots, inline blanks, icon sizing and
// tooltips. A widget adopts `uiStyleSheet()` FIRST, then its own stylesheet, then
// `preferenceStyleSheet()` (a Lit widget lists all three in `static styles`; the Solid adapter
// takes `UI_CSS` as a string, ahead of its own; a plain `HTMLElement` puts the sheet first in
// `adoptedStyleSheets`), so a widget's own rule refines a shared one at equal specificity, and
// keeps only its own layout in its own file. One copy per page, because widget-base is
// host-provided.
//
// THEMING STAYS PER WIDGET. Every rule reads the widget's own `--wn-*` tokens, which resolve
// inside that widget's shadow root from whatever the host set on that widget. Nothing here
// declares a token value, so no host ever themes "the widgets" at once (and must not: hosts
// theme each widget separately). A widget that adopts this sheet declares every token it
// reads in its `tokens.json`, with the defaults in `UI_TOKEN_DEFAULTS`; the nub-kit token
// check reads this sheet for any widget that imports it.
//
// EVERY TOKEN REFERENCE CARRIES A FALLBACK EQUAL TO ITS DOCUMENTED DEFAULT. A widget on a bare
// page has no token layer at all; without fallbacks its text and surface collapse together and
// it renders unreadable, silently, on the deployment nobody is watching.
// `test/ui.test.js` enforces the rule against `UI_TOKEN_DEFAULTS`.
//
// CONTRAST IS 7:1 FOR LEARNER-FACING TEXT, not 4.5:1: the project committed to shipping that
// default, and these values are darker than the studio's on purpose. Result text holds 7:1 on
// the surface and on its own tint (success on success tint, danger on danger tint). Do not
// lighten them to match an authoring tool.
//
// SUCCESS IS PETROL BLUE, NOT GREEN. Every green that holds 7:1 collapses into the danger red
// under protanopia or deuteranopia (packages/conformance/tests/mcq-a11y.spec.js measures it);
// #03587c is the first hue round from green that stays apart. The icon and the word carry
// right and wrong too, but the colour has to hold up on its own as well.
//
// MOTION: only opacity, background colour, border colour and outline colour transition. No
// transform animates, nothing slides in, nothing shakes. The mirror on `.wn-icon-dir` is a
// static transform, never animated.
//
// NO MEDIA QUERY. Reduced motion and raised contrast are pushed by the host and land on the
// widget's `.root` as classes (A11Y-011, A11Y-012); `preferenceStyleSheet()` turns those into
// token values, which this sheet then reads like any other token.
//
// RESULT STATE NEVER RIDES ON COLOUR ALONE. A row's state also changes its border (thicker, or
// dashed for a missed answer), and the widget writes the result's word beside it.
//
// `--_wn-state` is private: a row sets it to the colour of its state, and its mark and status
// read it. Names starting `--_wn-` are never theme tokens.
//
// This module imports nothing.

/** Every token `UI_CSS` reads, with the fallback it uses: the token's documented default. */
export const UI_TOKEN_DEFAULTS = Object.freeze({
  '--wn-accent': '#154a9e',
  '--wn-accent-tint': '#eaf1fb',
  '--wn-border': '#6f7784',
  '--wn-border-subtle': '#c4cad2',
  '--wn-border-width': '1px',
  '--wn-danger': '#8f1e18',
  '--wn-danger-tint': '#fcecea',
  '--wn-fg': '#16191d',
  '--wn-fg-muted-strong': '#424a57',
  '--wn-focus-ring-offset': '2px',
  '--wn-focus-ring-width': '2px',
  '--wn-font-size-label': '14px',
  '--wn-font-weight-label': '600',
  '--wn-motion-duration': '120ms',
  '--wn-on-accent': '#ffffff',
  '--wn-radius': '8px',
  '--wn-space-sm': '8px',
  '--wn-space-xs': '4px',
  '--wn-success': '#03587c',
  '--wn-success-tint': '#edf5f8',
  '--wn-surface': '#ffffff',
  '--wn-surface-panel': '#f1f3f5',
  '--wn-target-min': '44px',
});

export const UI_CSS = `
/* Icons: sized to the text around them; a direction icon mirrors on a right-to-left page. */
.wn-icon {
  inline-size: 1.125em;
  block-size: 1.125em;
  flex: none;
  vertical-align: -0.2em;
}
.wn-icon-dir:dir(rtl) {
  transform: scaleX(-1);
}

/* Buttons: as wide as their label. Primary is the one accent fill; secondary is outlined. */
.wn-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--wn-space-sm, 8px);
  min-block-size: var(--wn-target-min, 44px);
  min-inline-size: var(--wn-target-min, 44px);
  padding-block: var(--wn-space-xs, 4px);
  padding-inline: 1em;
  box-sizing: border-box;
  font: inherit;
  font-weight: var(--wn-font-weight-label, 600);
  border: var(--wn-border-width, 1px) solid var(--wn-accent, #154a9e);
  border-radius: var(--wn-radius, 8px);
  cursor: pointer;
  transition:
    background-color var(--wn-motion-duration, 120ms),
    border-color var(--wn-motion-duration, 120ms),
    outline-color var(--wn-motion-duration, 120ms);
}
.wn-btn--primary {
  color: var(--wn-on-accent, #ffffff);
  background-color: var(--wn-accent, #154a9e);
}
.wn-btn--secondary {
  color: var(--wn-accent, #154a9e);
  background-color: var(--wn-surface, #ffffff);
}
.wn-btn--secondary:hover:not(:disabled, [aria-disabled='true']) {
  background-color: var(--wn-accent-tint, #eaf1fb);
}
.wn-btn--icon,
.wn-btn--round {
  padding: 0;
  color: var(--wn-fg, #16191d);
  background-color: var(--wn-surface, #ffffff);
  border-color: var(--wn-border, #6f7784);
}
.wn-btn--icon:hover:not(:disabled, [aria-disabled='true']),
.wn-btn--round:hover:not(:disabled, [aria-disabled='true']) {
  background-color: var(--wn-surface-panel, #f1f3f5);
}
.wn-btn--round {
  border-radius: 50%;
}
/* A dimmed control. 0.8, not lower: measured on the flashcard's neutral buttons against the
   surface, it is the lowest opacity that keeps the label at 7:1 and the boundary at 3:1, and a
   control dimmed with aria-disabled is still in the tab order. */
.wn-btn:disabled,
.wn-btn[aria-disabled='true'] {
  opacity: 0.8;
  cursor: default;
}
.wn-btn:focus-visible,
.wn-option:focus-visible,
.wn-option.is-focus,
.wn-slot > select:focus-visible,
.wn-blank:focus-visible,
.wn-chip:focus-visible {
  outline: var(--wn-focus-ring-width, 2px) solid var(--wn-accent, #154a9e);
  outline-offset: var(--wn-focus-ring-offset, 2px);
}

/* A tooltip naming an icon-only button: the button's own spoken name, shown on hover and on
   keyboard focus. The name still comes from aria-label; this only makes it visible.
   BESIDE THE BUTTON, NEVER ABOVE IT. A label above covers the row above, and since it is the
   button's own ::after, a click on it moves this row instead of that one. It sits on the
   button's inline-start side (.wn-tip--end: inline-end), centred on it, over text rather
   than another control; a widget with a neighbouring button sets --_wn-tip-offset to clear it.
   WCAG 1.4.13: the shown label is HOVERABLE (it touches its button through a transparent
   border, and a pseudo-element under the pointer keeps its button hovered) and DISMISSIBLE
   (Escape, through dismissTips() below, until focus or the pointer leaves). Hidden, it is
   visibility: hidden, so it takes no pointer and covers nothing. */
.wn-tip {
  position: relative;
}
.wn-tip::after {
  content: attr(data-tip);
  position: absolute;
  inset-block: 0;
  inset-inline-end: calc(100% + var(--_wn-tip-offset, 0px));
  block-size: max-content;
  margin-block: auto;
  padding-block: 2px;
  padding-inline: var(--wn-space-sm, 8px);
  white-space: nowrap;
  font-size: var(--wn-font-size-label, 14px);
  font-weight: var(--wn-font-weight-label, 600);
  color: var(--wn-surface, #ffffff);
  background-color: var(--wn-fg, #16191d);
  background-clip: padding-box;
  border-inline-end: 6px solid transparent;
  border-radius: calc(var(--wn-radius, 8px) / 2);
  visibility: hidden;
  opacity: 0;
  z-index: 1;
  transition: opacity var(--wn-motion-duration, 120ms);
}
.wn-tip--end::after {
  inset-inline-end: auto;
  inset-inline-start: calc(100% + var(--_wn-tip-offset, 0px));
  border-inline-end: 0;
  border-inline-start: 6px solid transparent;
}
.wn-tip:hover::after,
.wn-tip:focus-visible::after {
  visibility: visible;
  opacity: 1;
}
.wn-tip[data-tip-dismissed]::after {
  visibility: hidden;
  opacity: 0;
}

/* The feedback line: an icon and a bold coloured headline, then the explanation in body text. */
.wn-feedback {
  display: flex;
  align-items: flex-start;
  gap: var(--wn-space-sm, 8px);
}
.wn-feedback > .wn-icon {
  margin-block-start: 0.15em;
}
.wn-feedback--success {
  color: var(--wn-success, #03587c);
}
.wn-feedback--danger {
  color: var(--wn-danger, #8f1e18);
}
.wn-feedback__title {
  font-weight: var(--wn-font-weight-label, 600);
}
.wn-feedback__body {
  color: var(--wn-fg, #16191d);
}

/* Answer rows. State shows as border colour plus a matching inner ring (no layout shift), a
   tint, and the word in the row's status. A missed answer is dashed, untinted. */
.wn-option {
  --_wn-state: var(--wn-accent, #154a9e);
  display: flex;
  align-items: center;
  gap: var(--wn-space-sm, 8px);
  min-block-size: var(--wn-target-min, 44px);
  padding-block: var(--wn-space-xs, 4px);
  padding-inline: 0.875em;
  box-sizing: border-box;
  color: var(--wn-fg, #16191d);
  background-color: var(--wn-surface, #ffffff);
  border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
  border-radius: var(--wn-radius, 8px);
  cursor: pointer;
  transition:
    background-color var(--wn-motion-duration, 120ms),
    border-color var(--wn-motion-duration, 120ms),
    outline-color var(--wn-motion-duration, 120ms);
}
.wn-option.is-selected,
.wn-option.is-correct,
.wn-option.is-incorrect {
  border-color: var(--_wn-state);
  box-shadow: inset 0 0 0 1px var(--_wn-state);
}
.wn-option.is-selected {
  background-color: var(--wn-accent-tint, #eaf1fb);
}
.wn-option.is-correct {
  --_wn-state: var(--wn-success, #03587c);
  background-color: var(--wn-success-tint, #edf5f8);
}
.wn-option.is-incorrect {
  --_wn-state: var(--wn-danger, #8f1e18);
  background-color: var(--wn-danger-tint, #fcecea);
}
.wn-option.is-missed {
  --_wn-state: var(--wn-success, #03587c);
  border-style: dashed;
  border-color: var(--_wn-state);
}
.wn-option[aria-disabled='true'] {
  cursor: default;
}

/* The trailing result: icon and word. In a row it sits at the inline end. */
.wn-status {
  display: inline-flex;
  align-items: center;
  gap: var(--wn-space-xs, 4px);
  font-size: var(--wn-font-size-label, 14px);
  font-weight: var(--wn-font-weight-label, 600);
}
.wn-option > .wn-status {
  margin-inline-start: auto;
}
.wn-status--success {
  color: var(--wn-success, #03587c);
}
.wn-status--danger {
  color: var(--wn-danger, #8f1e18);
}

/* Drawn checkbox and radio. Off is an empty box or ring; on fills with the row's state colour. */
.wn-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  inline-size: 1.125em;
  block-size: 1.125em;
  box-sizing: border-box;
  color: var(--wn-on-accent, #ffffff);
  background-color: transparent;
  border: 2px solid var(--wn-fg-muted-strong, #424a57);
}
.wn-mark--check {
  border-radius: calc(var(--wn-radius, 8px) / 2);
}
.wn-mark--radio {
  border-radius: 50%;
}
.wn-mark--check.is-on {
  background-color: var(--_wn-state, var(--wn-accent, #154a9e));
  border-color: var(--_wn-state, var(--wn-accent, #154a9e));
}
.wn-mark--radio.is-on {
  border: 0.3125em solid var(--_wn-state, var(--wn-accent, #154a9e));
}
.wn-mark > .wn-icon {
  inline-size: 0.8em;
  block-size: 0.8em;
  stroke-width: 3;
}

/* The bank tray and its chips. A used chip is dashed and muted, and keeps its "(used)" text. */
.wn-bank {
  display: flex;
  flex-wrap: wrap;
  gap: var(--wn-space-sm, 8px);
  padding: 0.75em;
  background-color: var(--wn-surface-panel, #f1f3f5);
  border: var(--wn-border-width, 1px) solid var(--wn-border-subtle, #c4cad2);
  border-radius: calc(var(--wn-radius, 8px) + 2px);
}
.wn-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--wn-space-xs, 4px);
  min-block-size: var(--wn-target-min, 44px);
  padding-block: var(--wn-space-xs, 4px);
  padding-inline: 0.375em 0.75em;
  box-sizing: border-box;
  color: var(--wn-fg, #16191d);
  background-color: var(--wn-surface, #ffffff);
  border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
  border-radius: var(--wn-radius, 8px);
}
.wn-chip.is-used {
  color: var(--wn-fg-muted-strong, #424a57);
  background-color: var(--wn-surface-panel, #f1f3f5);
  border-style: dashed;
}
.wn-chip__grip {
  display: inline-flex;
  color: var(--wn-fg-muted-strong, #424a57);
  cursor: grab;
}

/* Slots (a native select dressed as a box) and inline blanks share the row states. */
.wn-slot {
  position: relative;
  display: flex;
  align-items: center;
  min-inline-size: 0;
}
.wn-slot > select,
.wn-blank {
  --_wn-state: var(--wn-accent, #154a9e);
  box-sizing: border-box;
  font: inherit;
  color: var(--wn-fg, #16191d);
  background-color: var(--wn-surface, #ffffff);
  border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
  border-radius: var(--wn-radius, 8px);
  transition:
    background-color var(--wn-motion-duration, 120ms),
    border-color var(--wn-motion-duration, 120ms),
    outline-color var(--wn-motion-duration, 120ms);
}
.wn-slot > select {
  inline-size: 100%;
  min-block-size: var(--wn-target-min, 44px);
  padding-block: var(--wn-space-xs, 4px);
  padding-inline: 0.75em 2.25em;
  appearance: none;
}
.wn-slot > .wn-icon {
  position: absolute;
  inset-inline-end: 0.75em;
  pointer-events: none;
  color: var(--wn-fg-muted-strong, #424a57);
}
.wn-blank {
  min-inline-size: 5.5em;
  padding-block: 2px;
  padding-inline: 0.5em;
}
.wn-slot.is-empty > select,
.wn-blank.is-empty {
  border-style: dashed;
}
.wn-slot.is-filled > select,
.wn-blank.is-filled,
.wn-slot.is-correct > select,
.wn-blank.is-correct,
.wn-slot.is-incorrect > select,
.wn-blank.is-incorrect {
  border-color: var(--_wn-state);
  box-shadow: inset 0 0 0 1px var(--_wn-state);
}
.wn-slot.is-filled > select,
.wn-blank.is-filled {
  background-color: var(--wn-accent-tint, #eaf1fb);
}
.wn-slot.is-correct > select,
.wn-blank.is-correct {
  --_wn-state: var(--wn-success, #03587c);
  background-color: var(--wn-success-tint, #edf5f8);
}
.wn-slot.is-incorrect > select,
.wn-blank.is-incorrect {
  --_wn-state: var(--wn-danger, #8f1e18);
  background-color: var(--wn-danger-tint, #fcecea);
}
`;

/** @type {CSSStyleSheet | Readonly<{cssText: string}> | undefined} */
let sheet;

/**
 * The shared stylesheet, built on first call, then the same object every time. Where there is
 * no `CSSStyleSheet` (Node, a server renderer) it is a frozen `{ cssText }`, as with
 * `preferenceStyleSheet()`, so a widget still defines there.
 *
 * @returns {CSSStyleSheet | Readonly<{cssText: string}>}
 */
export function uiStyleSheet() {
  if (sheet === undefined) {
    if (typeof globalThis.CSSStyleSheet === 'function') {
      const built = new CSSStyleSheet();
      built.replaceSync(UI_CSS);
      sheet = built;
    } else {
      sheet = Object.freeze({ cssText: UI_CSS });
    }
  }
  return sheet;
}

/**
 * Escape hides a shown tooltip (`.wn-tip`) until focus or the pointer leaves its button, as WCAG
 * 1.4.13 asks of content shown on hover or focus. A tooltip shown by hover alone is dismissed
 * too, so the key is heard on the document, wherever focus is. The key's default is left alone,
 * so no other handler loses it.
 *
 * @param {ShadowRoot | Element} root Where the tooltips are.
 * @returns {() => void} Removes the listeners.
 */
export function dismissTips(root) {
  const doc = root.ownerDocument ?? globalThis.document;
  /** @param {Event} event */
  const tipOf = (event) => {
    const target = /** @type {Element | null} */ (event.target);
    return target !== null && typeof target.closest === 'function' ? target.closest('.wn-tip') : null;
  };
  /** @param {Event} event */
  const onKeydown = (event) => {
    if (/** @type {KeyboardEvent} */ (event).key !== 'Escape') return;
    for (const tip of root.querySelectorAll('.wn-tip')) {
      if (tip.matches(':hover') || tip.contains(/** @type {any} */ (root).activeElement ?? null)) {
        tip.setAttribute('data-tip-dismissed', '');
      }
    }
  };
  /** @param {Event} event */
  const onLeave = (event) => {
    const tip = tipOf(event);
    if (tip === null) return;
    const next = /** @type {FocusEvent | PointerEvent} */ (event).relatedTarget;
    // Moving between the button and its own icon is not leaving.
    if (next instanceof Node && tip.contains(next)) return;
    tip.removeAttribute('data-tip-dismissed');
  };
  doc.addEventListener('keydown', onKeydown);
  root.addEventListener('focusout', onLeave);
  root.addEventListener('pointerout', onLeave);
  return () => {
    doc.removeEventListener('keydown', onKeydown);
    root.removeEventListener('focusout', onLeave);
    root.removeEventListener('pointerout', onLeave);
  };
}
