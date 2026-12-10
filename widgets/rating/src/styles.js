// The Rating's static styles, and the one rule in them that is a protocol surface rather than
// a preference: EVERY CUSTOM-PROPERTY REFERENCE CARRIES A FALLBACK.
//
// WHY, STATED AS THE FAILURE RATHER THAN AS THE RULE. A widget in a shadow root inherits no
// token layer. On a genuinely bare page — the deployment `04-standalone.md` exists to
// guarantee and the one `STANDALONE-005` makes normative — there is no host and no `:root`
// declaring the `--wn-` names. A reference written with no fallback resolves to the property's
// initial value, so the text colour collapses at the same moment the background colour does,
// and the widget renders unreadable or invisible. It does that SILENTLY, and it does it on
// exactly the deployment that has nobody watching. Every test that happens to have the viewer
// loaded passes.
//
// THE FALLBACK VALUE EQUALS THE TOKEN'S DOCUMENTED DEFAULT, TRANSCRIBED FROM THE DESIGN
// CONTRACT AND NOT COPIED FROM A SIBLING WIDGET'S STYLESHEET. The contract is the design contract
// written for the first widget, the MCQ; every later widget inherits its tokens and adds none, so
// 04 is the document these numbers actually come from. A
// value copied from a sibling is a value nobody checked against the contract: it agrees with
// the sibling on the day it is written, and it agrees with nothing afterwards. A fallback that
// disagrees with the token is a second palette nobody knows exists — invisible wherever the
// token layer is present, and what a bare page actually renders.
//
// THE VALUES DELIBERATELY DISAGREE WITH THE STUDIO'S STYLESHEET, AND THE DISAGREEMENT IS THE
// POINT. The studio is an authoring tool held to a 4.5:1 contrast floor; a widget is
// learner-facing content held to the 7:1 default this project committed to shipping. The
// contract's own divergence note is explicit that `--wn-fg-muted` (`#545c69`, measured
// 6.75:1 / 6.07:1 / 5.69:1) clears the studio's floor and is BELOW this file's, which is why
// `--wn-fg-muted-strong` (`#424a57`, 8.94:1 / 8.04:1 / 7.54:1) exists at all. DO NOT RECONCILE
// THEM. A tidying pass that copies the studio's numbers over these drops every widget's
// secondary text below the documented requirement, in one line that looks like cleanup.
//
// THE CONTRAST FLOORS HERE ARE THE LEARNER-FACING ONES: 7:1 for text and 3:1 for anything
// non-text that carries information — a control boundary, a rail, a focus ring. They are not
// the studio's 4.5:1 and they are not WCAG AA's. Copying a floor constant out of another
// surface's specification is how a widget ends up nominally conformant against the wrong
// number.
//
// ── WHAT IS ABSENT FROM THIS FILE, STATED SO THE ABSENCES ARE NOT READ AS OVERSIGHTS ──
//
// NO PREFERENCE QUERY OF ANY KIND, AND ITS ABSENCE IS THE REQUIREMENT RATHER THAN AN OMISSION.
// `A11Y-012` forbids a widget determining reduced motion "by reading its own environment,
// including by querying a user preference media feature", and `A11Y-011` puts the obligation on
// the host. In an embedded deployment the widget's environment is not the learner's environment: a
// rating scale inside an LMS frame would be reading the LMS's chrome, not the person answering the
// question. Both preferences arrive as pushed properties and are put on the widget's own root as
// classes by `index.js`, and widget-base's shared preferences stylesheet sets custom-property
// values there, so a pushed preference and a platform token are indistinguishable at the point of
// use — which is what stops a second code path growing for one of them. The studio's `tokens.css`
// does carry such a query and is CORRECT to, because the studio is the host. Nothing here extends
// that permission.
//
// NO BORDER RADIUS ANYWHERE, AND THE REASON IS THAT THERE IS NOTHING TO REFERENCE. Measured
// against `04-UI-SPEC.md`: NO RADIUS TOKEN EXISTS IN THIS SYSTEM — the contract's spacing
// section enumerates the widths exempt from the multiple-of-four rule (`--wn-border-width`,
// `--wn-border-width-strong`, `--wn-focus-ring-width`, `--wn-focus-ring-offset`,
// `--wn-invalid-rail-width`) and a radius is not among them, and the colour and typography
// sections name none either. So a rounded corner here would be a hardcoded number inside a
// stylesheet that is otherwise entirely token-referenced, and the next widget would copy it.
// If a radius is wanted it is a token with a documented default and a UI-SPEC entry, not a
// value in this file.
//
// NO TEXT TRUNCATION, ANYWHERE, ON ANYTHING. A truncated deck is visibly truncated; a
// truncated scale label is A CHANGED QUESTION. "Neither agree nor disagree" clipped to
// "Neither agree nor…" is a point a learner reads as something else, and there is no signal
// anywhere downstream — not in the telemetry, not in the report — that they answered a
// different question from the one that was published. Long labels wrap, and the row grows.
// `overflow-wrap: anywhere` rather than a maximum inline size for the same reason.
//
// NO FIXED BLOCK SIZE AND NO MAXIMUM INLINE SIZE OF THE WIDGET'S OWN (`L-1`). The viewer owns
// page width and the widget owns none of it. A scale is a horizontal-looking thing and the
// temptation to give it a fixed width is real; refuse it, because a locale whose labels run
// longer then clips, and clipping is the previous paragraph.
//
// COLOUR IS NEVER THE ONLY SIGNAL FOR THE SELECTED POINT (WCAG 1.4.1). The selection carries
// THREE independent signals: the platform's own filled radio mark, which is a SHAPE and is
// what a learner sees with all colour removed; the label's weight, which changes from the Body
// role's 400 to the Label role's 600; and the accent hue, which is the one a colour-blind
// learner may not have. Removing every colour from this widget must still leave which point is
// chosen readable, and it does. The accent is reserved and the list is closed: the selected
// radio's mark, and the focus ring. The scale boundary is not accent, the prompt is not
// accent, and a point's label is not accent.
//
// ── WHY THE STYLESHEET IS FRAGMENTS AND EVERY EXPLANATION IS A JAVASCRIPT COMMENT ──
//
// A comment inside a `css` tagged template is a comment inside a STRING. The minifier cannot
// see into it, so it survives into the built module and ships to every learner on every page.
// A comment in JavaScript is removed at build. So the rules live in fragments and the reasons
// live above them, which costs one level of indirection and keeps the argument next to the
// declaration it argues for. Do not move an explanation back inside a template.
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
 * Transcribed from `04-UI-SPEC.md`: `--wn-fg` `#16191D` and `--wn-surface` `#FFFFFF` from
 * § Color's dominant row and foreground table (17.63:1 on surface); the font stack and the
 * Body role's 16px / 400 / 1.5 from § Typography. The 16px body size is functional rather
 * than aesthetic — below it one major mobile browser zooms the viewport when an input takes
 * focus, and this widget is a row of inputs.
 *
 * No maximum inline size, deliberately (`L-1`).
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
 * The group, its legend, and the prompt's rendered Markdown.
 *
 * THE `fieldset` AND `legend` ARE RESET RATHER THAN RESTYLED, and the distinction matters
 * because the default user-agent styling of a fieldset is a border and an inset legend that
 * every engine draws slightly differently. Zeroing them leaves the platform's SEMANTICS —
 * the group, its accessible name, the single tab stop — entirely intact, which is the part
 * this widget is relying on. Nothing here changes what an assistive technology reports; it
 * changes what a sighted learner sees around it.
 *
 * THE LEGEND CARRIES THE PROMPT, so it takes the Body role rather than a heading role. A
 * rating's prompt is a sentence a learner reads, not a section title, and giving it heading
 * type would put a visual hierarchy into a widget that has exactly one thing in it.
 *
 * `display: contents` IS NOT USED ON THE LEGEND and the absence is deliberate: several
 * engines have shipped bugs where a legend removed from the box tree loses its role as the
 * fieldset's accessible name, which is the single thing this markup exists for.
 *
 * The prompt is BLOCK-tier Markdown, so it can produce paragraphs, lists and code — the
 * first-child and last-child margin resets are what stop a rendered paragraph adding a
 * leading gap the author did not write. `--wn-surface-panel` `#F1F3F5` on a code block is
 * § Color's secondary row.
 */
const SCALE = css`
  .scale {
    margin: 0;
    padding: 0;
    border: 0;
    min-inline-size: 0;
  }

  .prompt {
    display: block;
    inline-size: 100%;
    padding: 0;
    margin-block-end: var(--wn-space-lg, 24px);
    font-size: var(--wn-font-size-body, 16px);
    font-weight: var(--wn-font-weight-body, 400);
    line-height: var(--wn-line-height-body, 1.5);
    overflow-wrap: anywhere;
  }

  .prompt > :first-child {
    margin-block-start: 0;
  }

  .prompt > :last-child {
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
 * The points: one stacked column of rows, each a native radio and its label.
 *
 * A COLUMN RATHER THAN A ROW, AND THAT IS AN ACCESSIBILITY DECISION RATHER THAN A TASTE ONE.
 * The canonical picture of a rating scale is five points side by side under a shared
 * left-to-right axis. That layout puts each label under a target roughly one character wide,
 * forces truncation as soon as a label is longer than "Agree" — which is the previous
 * paragraph in the header — and collapses unusably at 320px with no query available to
 * rescue it, since a preference query is forbidden here and a width query would still be a
 * second layout to keep correct. A column wraps, never truncates, gives every point the same
 * full-width target, and reads identically at every viewport. If a horizontal presentation is
 * ever wanted it is a form-schema field with a UI-SPEC entry, not a rule added here.
 *
 * THE WHOLE ROW IS THE HIT AREA, NOT A BOX AROUND A SMALL CONTROL. `--wn-target-min` `44px`
 * as a MINIMUM block size rather than a block size, so a wrapped label lengthens the row
 * instead of clipping it. Transcribed with the contract's own honesty attached: WCAG 2.1 puts
 * 44×44 at AAA (2.5.5) and the AA tier this project gates procurement on does NOT require it.
 * It is adopted anyway, and a conformance claim must never present it as an AA obligation met.
 *
 * `accent-color` IS HOW A NATIVE RADIO IS THEMED, AND USING IT IS THE WHOLE ARGUMENT FOR
 * NATIVE RADIOS. The alternative — hiding the input and drawing a circle — is what every
 * "custom radio" recipe does, and it discards the platform's focus behaviour, its high-contrast
 * rendering, its forced-colours handling and its checked mark, all of which are the things
 * this widget chose native inputs to get. One declaration replaces all of it.
 *
 * ── THE SELECTED POINT CARRIES THREE SIGNALS AND ONLY ONE OF THEM IS COLOUR ──
 *
 * The platform's filled mark is a SHAPE and is what remains with all colour removed. The
 * label's weight moves from the Body role's 400 to the Label role's 600, which is the second
 * non-colour signal and the one that survives a monochrome print. The accent hue is the third.
 * WCAG 1.4.1 is met by either of the first two alone, which is the property being aimed at:
 * the requirement is not "add a glyph", it is "the colour is never doing the work by itself".
 *
 * The weight change is keyed off the input's own `:checked` state through the adjacent-sibling
 * combinator rather than off a class the element renders. That is deliberate: a class would be
 * a second copy of the selection, maintained by `index.js`, and the two would disagree the
 * first time a learner arrowed through the group — because selection follows focus in a native
 * radio group and the platform moves the checked state without asking the widget first.
 *
 * THE FOCUS RING'S OFFSET IS LOAD-BEARING RATHER THAN DECORATIVE (§ Focus, reserved-for entry
 * 2). The 2px gap is what exposes the surface behind the ring, and it is what lets the ring
 * clear the 3:1 non-text floor against the accent-coloured mark it sits next to. Removing the
 * offset to "tighten" the ring puts an accent ring against an accent fill.
 *
 * ONLY THE FOUR PERMITTED PROPERTIES TRANSITION (`A-15`): `opacity`, `background-color`,
 * `border-color`, `outline-color`, at `--wn-motion-duration` `120ms`. No transform, no layout
 * animation, no animated block size. The host's reduced-motion preference zeroes that duration
 * inside this widget's root, which is a COMPLETE answer here rather than a partial one — no
 * motion in this widget is load-bearing, so a learner who sees none of it can do everything a
 * learner who sees all of it can.
 */
const POINTS = css`
  .points {
    display: flex;
    flex-direction: column;
    gap: var(--wn-space-sm, 8px);
  }

  .point {
    display: flex;
    align-items: center;
    gap: var(--wn-space-xs, 4px);
    min-block-size: var(--wn-target-min, 44px);
    padding-block: var(--wn-space-sm, 8px);
    padding-inline: var(--wn-space-md, 16px);
    background-color: var(--wn-surface, #ffffff);
    border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
    cursor: pointer;
    transition:
      opacity var(--wn-motion-duration, 120ms) linear,
      background-color var(--wn-motion-duration, 120ms) linear,
      border-color var(--wn-motion-duration, 120ms) linear,
      outline-color var(--wn-motion-duration, 120ms) linear;
  }

  .point input[type='radio'] {
    flex: none;
    margin: 0;
    accent-color: var(--wn-accent, #154a9e);
  }

  .point input[type='radio']:focus-visible {
    outline: var(--wn-focus-ring-width, 2px) solid var(--wn-accent, #154a9e);
    outline-offset: var(--wn-focus-ring-offset, 2px);
  }

  .point-label {
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }

  .point input[type='radio']:checked + .point-label {
    font-weight: var(--wn-font-weight-label, 600);
  }
`;

/**
 * The two notices that replace the scale, and the muted treatment for an unresolved key.
 *
 * A NOTICE REPLACES THE ENTIRE SCALE RATHER THAN SITTING BESIDE IT (`L-0`). The widget has
 * one visual anchor, and a notice rendered next to a scale with two points in it would be two
 * anchors and a learner answering a question that was never published. On this widget that is
 * sharper than on the Flashcard: a partial scale is INVISIBLY wrong, because five points
 * rendered as the three that validated look exactly like a three-point scale somebody meant to
 * write.
 *
 * The treatment is the inline-start rail plus the tint, which is the chrome the MCQ's notices
 * and the studio's invalid fields already carry — a learner who has seen one recognises the
 * other, and one treatment is one thing to keep at contrast rather than three. Transcribed
 * from § Color: `--wn-danger-tint` `#FCECEA` as the fill, `--wn-danger` `#8F1E18` as the
 * rail at `--wn-invalid-rail-width` `3px`.
 *
 * THE TINT IS A FILL AND NEVER A BOUNDARY. `--wn-danger-tint` measures 1.15:1 against white,
 * far below the 3:1 non-text floor, and that is not a defect: the RAIL is what carries the
 * boundary requirement, at 8.87:1. A future change that drops the rail because the tint
 * "already shows the region" removes the only element meeting WCAG 1.4.11.
 *
 * The heading takes the Heading role (20px / 600 / 1.2) and the body takes Body, both from
 * § Typography.
 *
 * A MISSING CATALOG KEY RENDERS THE KEY ITSELF, VISIBLY, in `--wn-fg-muted-strong` — never
 * blank and never a hardcoded English fallback. A raw key on screen is searchable and
 * obviously wrong; a blank notice reads as a design decision. At 14px that colour is not WCAG
 * "large text" and therefore takes the full 7:1 text floor, which it clears at 8.94:1 on the
 * surface — this is the token the divergence note in this file's header is about.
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
    font-size: var(--wn-font-size-label, 14px);
    color: var(--wn-fg-muted-strong, #424a57);
  }
`;

/**
 * The element's styles.
 *
 * Named and exported rather than assigned inline on the class, so a token check reads one file
 * whose entire content is the subject of the rule.
 */
export const styles = css`
  ${BASE}
  ${SCALE}
  ${POINTS}
  ${NOTICE}
`;
