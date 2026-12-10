// The MCQ's static styles, and the one rule in them that is a protocol surface rather than
// a preference: EVERY CUSTOM-PROPERTY REFERENCE CARRIES A FALLBACK.
//
// WHY, STATED AS THE FAILURE RATHER THAN AS THE RULE. A widget in a shadow root inherits no
// token layer. On a genuinely bare page — the deployment `04-standalone.md` exists to
// guarantee and the one `STANDALONE-005` makes normative — there is no host and no `:root`
// declaring `--wn-*`. A reference with no fallback resolves to the property's initial value,
// so the text colour collapses at the same moment the background colour does, and the widget
// renders unreadable or invisible. It does that SILENTLY, and it does it on exactly the
// deployment that has nobody watching. Every test that happens to have the viewer loaded
// passes. `test/token-fallbacks.test.js` is the enforcement, and it is proven against three
// kinds of manufactured violation rather than asserted.
//
// THE FALLBACK VALUE EQUALS THE TOKEN'S DOCUMENTED DEFAULT, transcribed from
// `04-UI-SPEC.md`'s Colour and Spacing tables. A fallback that disagrees with the token is a
// second palette nobody knows exists: it is invisible wherever the token layer is present
// and it is what a bare page actually renders.
//
// THE VALUES ARE TRANSCRIBED FROM THE DESIGN CONTRACT AND NOT FROM THE STUDIO'S STYLESHEET,
// AND THE TWO DELIBERATELY DISAGREE. `04-UI-SPEC.md` records the divergence in full and
// names the reason: the studio is an authoring tool held to a 4.5:1 contrast floor, and a
// widget is learner-facing content held to the 7:1 default this project committed to
// shipping. Three widget values are therefore darker than the studio's — the secondary text
// colour, the accent, and the destructive colour. DO NOT RECONCILE THEM. A tidying pass that
// copies the studio's numbers over these drops every widget's secondary text below the
// documented requirement, in one line that looks like cleanup.
//
// NO PREFERENCE MEDIA QUERY APPEARS IN THIS FILE, AND ITS ABSENCE IS THE REQUIREMENT. `A11Y-012`
// forbids a widget determining reduced motion "by reading its own environment, including by
// querying a user preference media feature", and `A11Y-011` puts the obligation on the host. In an
// embedded deployment the widget's environment is not the learner's environment. Both preferences
// arrive as pushed properties and are put on the widget's own root as classes by `index.js`, and
// widget-base's shared preferences stylesheet sets custom-property values there, so a pushed
// preference and a platform token are indistinguishable at the point of use — which is what stops
// a second code path growing for one of them. The studio's `tokens.css` does carry a preference
// query and is CORRECT to, because the studio is the host. Nothing extends that permission here.
//
// MOTION: ONLY FOUR PROPERTIES MAY TRANSITION — opacity, background colour, border colour,
// and outline colour. No transform, no layout animation, no animated block size, and
// specifically no feedback slide-in, no score count-up and no shake. A score that animates
// upward is a number the learner cannot read while it moves; a shake is a vestibular trigger
// delivering zero information, aimed at somebody who just got a question wrong. No motion
// here is load-bearing, which is what makes the reduced-motion answer complete rather than
// partial.
//
// LAYOUT: logical properties only, no fixed block sizes anywhere, and no inner scroll
// container except a fenced code block inside the stem. A fixed-height option row is the
// standard way to fail WCAG 1.4.12 text spacing, and an MCQ is nothing but rows. The widget
// fills its container's inline size and imposes no maximum of its own — the viewer owns page
// width and the widget owns none of it.
//
// ── WHY THE STYLESHEET IS SEVEN FRAGMENTS AND EVERY EXPLANATION IS A JAVASCRIPT COMMENT ──
//
// A comment inside a `css` tagged template is a comment inside a STRING. The minifier cannot
// see into it, so it survives into the built module and ships to every learner on every page
// — measured at roughly 1.5 kB gzipped of prose in a bundle whose whole budget is tens of
// kilobytes. A comment in JavaScript is removed at build. So the rules live in fragments and
// the reasons live above them, which costs one level of indirection and keeps the argument
// next to the declaration it argues for. Do not move an explanation back inside a template.
//
// This module imports `lit` and nothing else.

import { css } from 'lit';

/**
 * The element box and the widget's own root region.
 *
 * `:host` carries only the display type. Everything else is on the root region inside it,
 * because that is where the pushed preferences land as custom-property values and a
 * declaration that read them from `:host` would be reading them from outside the layer that
 * sets them.
 *
 * No maximum inline size, deliberately (`L-1`). A widget that centred itself in a fixed
 * column would fight every container it is ever placed in, and page width is the viewer's.
 */
const BASE = css`
  :host {
    display: block;
  }

  .root {
    box-sizing: border-box;
    inline-size: 100%;
    color: var(--wn-fg, #16191d);
    background-color: var(--wn-surface, #ffffff);
    font-family: var(
      --wn-font-sans,
      system-ui,
      -apple-system,
      'Segoe UI',
      Roboto,
      'Helvetica Neue',
      Arial,
      sans-serif
    );
    font-size: var(--wn-font-size-body, 16px);
    font-weight: var(--wn-font-weight-body, 400);
    line-height: var(--wn-line-height-body, 1.5);
  }

  .root *,
  .root *::before,
  .root *::after {
    box-sizing: inherit;
  }
`;

/**
 * The question stem, rendered from the block Markdown tier.
 *
 * `overflow-wrap: anywhere` is `L-6`: an unbroken token — a URL with no spaces — breaks
 * rather than forcing horizontal scroll at the narrow width.
 *
 * The fenced code block is THE SINGLE PERMITTED INNER SCROLLER IN THIS PHASE (`L-5`). It
 * scrolls within its own bounded inline size because the alternative is letting it set the
 * widget's inline size, which breaks reflow for the entire page rather than for one block.
 * The class name is the one `@webnubs/markdown-lit` emits at its default prefix.
 */
const QUESTION = css`
  .question {
    margin-block-end: var(--wn-space-lg, 24px);
    overflow-wrap: anywhere;
  }

  .question > :first-child {
    margin-block-start: 0;
  }

  .question > :last-child {
    margin-block-end: 0;
  }

  .wn-md__pre {
    max-inline-size: 100%;
    overflow-x: auto;
    padding: var(--wn-space-sm, 8px);
    background-color: var(--wn-surface-panel, #f1f3f5);
  }
`;

/**
 * The option group and its rows.
 *
 * THE WHOLE ROW IS THE HIT AREA, NOT A BOX AROUND A SMALL CONTROL. A minimum block size
 * rather than a block size, so a wrapped label lengthens the row instead of clipping — a
 * fixed row height is the standard way to fail the text-spacing requirement, and an MCQ is
 * nothing but rows.
 *
 * The inline-start border is a transparent rail at full width from the start, so the marked
 * states below colour it rather than adding it. A rail that appeared on scoring would shift
 * every row's content by three pixels at the moment the learner is reading it.
 *
 * The focus ring is one of the accent's four reserved uses. Its offset is load-bearing rather
 * than decorative: on an accent-filled control the ring clears the 3:1 non-text floor only
 * because the gap exposes the surface behind it.
 *
 * The selected mark is the second reserved use. Labels wrap and never truncate (`L-3`): an
 * elided answer option is an unanswerable question.
 */
const OPTIONS = css`
  .options {
    display: flex;
    flex-direction: column;
    gap: var(--wn-space-sm, 8px);
    padding: var(--wn-space-md, 16px);
    background-color: var(--wn-surface-panel, #f1f3f5);
    border: var(--wn-border-width, 1px) solid var(--wn-border-subtle, #c4cad2);
  }

  .option {
    display: flex;
    align-items: center;
    gap: var(--wn-space-sm, 8px);
    min-block-size: var(--wn-target-min, 44px);
    padding: var(--wn-space-sm, 8px) var(--wn-space-md, 16px);
    background-color: var(--wn-surface, #ffffff);
    border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
    border-inline-start: var(--wn-invalid-rail-width, 3px) solid transparent;
    cursor: pointer;
    transition:
      background-color var(--wn-motion-duration, 120ms) linear,
      border-color var(--wn-motion-duration, 120ms) linear,
      outline-color var(--wn-motion-duration, 120ms) linear,
      opacity var(--wn-motion-duration, 120ms) linear;
  }

  .option:focus-visible,
  .control:focus-visible,
  .feedback:focus-visible {
    outline: var(--wn-focus-ring-width, 2px) solid var(--wn-accent, #154a9e);
    outline-offset: var(--wn-focus-ring-offset, 2px);
  }

  .option[aria-disabled='true'] {
    cursor: default;
    background-color: var(--wn-surface-sunken, #e9ecef);
  }

  .mark {
    flex: none;
    inline-size: var(--wn-space-md, 16px);
    block-size: var(--wn-space-md, 16px);
    border: var(--wn-border-width-strong, 2px) solid var(--wn-border, #6f7784);
    transition: background-color var(--wn-motion-duration, 120ms) linear;
  }

  .mark--single {
    border-radius: 50%;
  }

  .option[aria-checked='true'] .mark {
    background-color: var(--wn-accent, #154a9e);
    border-color: var(--wn-accent, #154a9e);
  }

  .option-label {
    flex: 1 1 auto;
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }
`;

/**
 * Per-option state after scoring: a fill, a rail, a glyph and visible text.
 *
 * CORRECT IS THE ACCENT AND NOT A SUCCESS GREEN. Red against green is the single worst
 * pairing available and a correct-versus-incorrect distinction carried by those two hues is
 * invisible to a large minority of learners. There is no third semantic colour in this
 * widget, and the accent already carries correctness through the selected mark.
 *
 * A TINT IS A FILL AND NEVER A BOUNDARY: both tints measure near 1.15:1 against white. The
 * RAIL is what carries the non-text contrast requirement, so a change that drops a rail on
 * the grounds that the tint already shows the region removes the only element meeting it.
 *
 * The marker text is the Label role at the full text contrast floor, because 14px is not
 * WCAG large text and the floor this contract documents is 7:1 rather than 4.5:1.
 */
const MARKERS = css`
  .option--correct {
    background-color: var(--wn-accent-tint, #eaf1fb);
    border-inline-start-color: var(--wn-accent, #154a9e);
  }

  .option--incorrect {
    background-color: var(--wn-danger-tint, #fcecea);
    border-inline-start-color: var(--wn-danger, #8f1e18);
  }

  .marker {
    display: inline-flex;
    align-items: center;
    gap: var(--wn-space-xs, 4px);
    flex: none;
    font-size: var(--wn-font-size-label, 14px);
    font-weight: var(--wn-font-weight-label, 600);
    line-height: var(--wn-line-height-label, 1.5);
  }

  .marker--correct,
  .marker--missed {
    color: var(--wn-accent, #154a9e);
  }

  .marker--incorrect {
    color: var(--wn-danger, #8f1e18);
  }

  .marker svg {
    flex: none;
  }
`;

/**
 * The attempt metadata and the two controls.
 *
 * EXACTLY ONE ACCENT-FILLED CONTROL EXISTS AT A TIME, and it is the widget's single visual
 * anchor. A second filled control would take that away one control at a time.
 *
 * At the narrow width a control takes the full inline size rather than overflowing, and it
 * GROWS to fit its label: no block size, no truncation, so a localized label wraps to two
 * lines and the box gets taller instead of clipping.
 */
const CONTROLS = css`
  .meta {
    margin-block-start: var(--wn-space-sm, 8px);
    color: var(--wn-fg-muted-strong, #424a57);
    font-size: var(--wn-font-size-label, 14px);
    font-weight: var(--wn-font-weight-regular, 400);
    line-height: var(--wn-line-height-label, 1.5);
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wn-space-sm, 8px);
    margin-block-start: var(--wn-space-lg, 24px);
  }

  .control {
    flex: 1 1 auto;
    min-block-size: var(--wn-target-min, 44px);
    padding: var(--wn-space-sm, 8px) var(--wn-space-md, 16px);
    font-family: inherit;
    font-size: var(--wn-font-size-body, 16px);
    font-weight: var(--wn-font-weight-label, 600);
    line-height: var(--wn-line-height-body, 1.5);
    color: var(--wn-fg, #16191d);
    background-color: transparent;
    border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
    cursor: pointer;
    overflow-wrap: anywhere;
    transition:
      background-color var(--wn-motion-duration, 120ms) linear,
      border-color var(--wn-motion-duration, 120ms) linear,
      outline-color var(--wn-motion-duration, 120ms) linear;
  }

  .control--primary {
    color: var(--wn-on-accent, #ffffff);
    background-color: var(--wn-accent, #154a9e);
    border-color: var(--wn-accent, #154a9e);
  }

  .control--destructive {
    color: var(--wn-on-danger, #ffffff);
    background-color: var(--wn-danger, #8f1e18);
    border-color: var(--wn-danger, #8f1e18);
  }

  .confirm {
    margin-block-start: var(--wn-space-lg, 24px);
    padding: var(--wn-space-md, 16px);
    background-color: var(--wn-danger-tint, #fcecea);
    border-inline-start: var(--wn-invalid-rail-width, 3px) solid var(--wn-danger, #8f1e18);
  }

  .confirm-prompt {
    margin-block: 0 var(--wn-space-sm, 8px);
    overflow-wrap: anywhere;
  }
`;

/**
 * The feedback region: score line, then verdict, then the author's range feedback.
 *
 * The score line takes the Label role in the muted-strong colour and the verdict takes the
 * Heading role, which is the typographic form of the reading order: the fact, then its
 * consequence, then the elaboration.
 *
 * No inner scroller and no block size, so several paragraphs of authored feedback lengthen
 * the region and the page rather than trapping the learner in a box.
 */
const FEEDBACK = css`
  .feedback {
    margin-block-start: var(--wn-space-xl, 32px);
    padding: var(--wn-space-md, 16px);
    background-color: var(--wn-surface-panel, #f1f3f5);
    overflow-wrap: anywhere;
  }

  .score-line {
    margin-block: 0;
    color: var(--wn-fg-muted-strong, #424a57);
    font-size: var(--wn-font-size-label, 14px);
    font-weight: var(--wn-font-weight-regular, 400);
    line-height: var(--wn-line-height-label, 1.5);
  }

  .verdict {
    margin-block: var(--wn-space-sm, 8px) 0;
    font-size: var(--wn-font-size-heading, 20px);
    font-weight: var(--wn-font-weight-heading, 600);
    line-height: var(--wn-line-height-heading, 1.2);
  }

  .band {
    margin-block-start: var(--wn-space-sm, 8px);
  }

  .band > :first-child {
    margin-block-start: 0;
  }

  .band > :last-child {
    margin-block-end: 0;
  }
`;

/**
 * The two states that replace the question, and the muted treatment for an unresolved
 * catalog key.
 *
 * A missing key renders THE KEY ITSELF, visibly, in the muted-strong colour — never blank and
 * never a hardcoded English fallback. A raw key on screen is searchable and obviously wrong;
 * a blank primary control reads as a design decision.
 */
const NOTICE = css`
  .notice {
    padding: var(--wn-space-md, 16px);
    color: var(--wn-fg, #16191d);
    background-color: var(--wn-danger-tint, #fcecea);
    border-inline-start: var(--wn-invalid-rail-width, 3px) solid var(--wn-danger, #8f1e18);
    overflow-wrap: anywhere;
  }

  .notice-heading {
    margin-block: 0 var(--wn-space-sm, 8px);
    font-size: var(--wn-font-size-heading, 20px);
    font-weight: var(--wn-font-weight-heading, 600);
    line-height: var(--wn-line-height-heading, 1.2);
  }

  .notice-body {
    margin-block: 0;
  }

  .unresolved {
    color: var(--wn-fg-muted-strong, #424a57);
  }
`;

/**
 * The element's styles.
 *
 * Named and exported rather than assigned inline on the class, so the token check reads one
 * file whose entire content is the subject of the rule.
 */
export const styles = css`
  ${BASE}
  ${QUESTION}
  ${OPTIONS}
  ${MARKERS}
  ${CONTROLS}
  ${FEEDBACK}
  ${NOTICE}
`;
