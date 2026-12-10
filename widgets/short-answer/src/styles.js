// The Short Answer's static styles, and the one rule in them that is a protocol surface
// rather than a preference: EVERY CUSTOM-PROPERTY REFERENCE CARRIES A FALLBACK.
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
// the sibling on the day it is written, and it agrees with nothing afterwards. Every number
// below was read out of that document during this plan, including the ones that turned out to
// match the Rating's file, and the one place this widget uses a token no earlier widget did —
// `--wn-on-accent` on the submit control — was read there too rather than guessed from the
// name.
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
// ── WHAT IS ABSENT FROM THIS FILE, STATED SO THE ABSENCES ARE NOT READ AS OVERSIGHTS ──
//
// NO PREFERENCE QUERY OF ANY KIND, AND ITS ABSENCE IS THE REQUIREMENT RATHER THAN AN OMISSION.
// `A11Y-012` forbids a widget determining reduced motion "by reading its own environment,
// including by querying a user preference media feature", and `A11Y-011` puts the obligation on
// the host. In an embedded deployment the widget's environment is not the learner's environment: a
// field inside an LMS frame would be reading the LMS's chrome, not the person answering the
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
// sections name none either. A rounded corner here would be a hardcoded number inside a
// stylesheet that is otherwise entirely token-referenced, and the next widget would copy it.
//
// NO TEXT TRUNCATION, ANYWHERE, ON ANYTHING, AND ON THIS WIDGET THE RULE HAS A CASE THE OTHER
// THREE DO NOT HAVE. `L-3` bans truncation of an author's prose; here the longest string on
// the page is the LEARNER'S OWN, echoed back in the confirmation region, and a truncated
// answer is not a shortened display of the recorded value — it is a different answer shown to
// the one person able to notice the difference, with nothing downstream saying so. So the
// confirmation region wraps, grows, and carries `overflow-wrap: anywhere` (`L-6`) rather than
// a maximum inline size, and the field itself is never given a fixed inline size either.
//
// NO INNER SCROLL CONTAINER ON THE CONFIRMATION REGION (`L-5`). A long answer makes the page
// longer. A scroller would hide part of what was recorded behind a gesture, which is the same
// failure as truncation wearing a scrollbar.
//
// NO FIXED BLOCK SIZE AND NO MAXIMUM INLINE SIZE OF THE WIDGET'S OWN (`L-1`). The viewer owns
// page width and the widget owns none of it.
//
// COLOUR IS NEVER THE ONLY SIGNAL (WCAG 1.4.1). Two states in this widget could be tempted to
// carry one. The confirmation region is identified by its own HEADING TEXT, not by its fill —
// remove every colour and "Answer recorded" is still on the page above the answer. The refusal
// of an empty submission is identified by its SENTENCE, and its rail carries the 1.4.11
// boundary rather than its tint. The accent is reserved and the list is closed
// (§ Color, four entries): the submit control's fill, and the focus ring. The field's boundary
// is not accent, the prompt is not accent, and the confirmation region is not accent.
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
 * Body role's 16px / 400 / 1.5 from § Typography.
 *
 * THE 16px BODY SIZE IS FUNCTIONAL RATHER THAN AESTHETIC AND ON THIS WIDGET IT IS LOAD-BEARING
 * RATHER THAN INHERITED. The contract's own note is that below 16px one major mobile browser
 * zooms the viewport when an input takes focus. The MCQ is a page of radio inputs and the
 * Rating is a column of them; this widget's single control is a TEXT input, which is the exact
 * case that behaviour exists for. A "tighter" 14px field here would zoom the page out from
 * under a learner the moment they tapped it.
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
 * The author's question, rendered from the block Markdown tier.
 *
 * A PLAIN REGION AND NOT A `legend`, WHICH IS WHERE THIS WIDGET DEPARTS FROM THE RATING. A
 * `fieldset` earns its place when several controls are one answer — five radios that are one
 * choice — because the platform then computes the group's accessible name from the legend and
 * supplies the whole grouping for free. There is ONE control here. A fieldset around one input
 * is a group of one, and its legend would become that input's accessible name: block-tier
 * Markdown flattened into a single run-on string, announced on every focus. So the question is
 * a region, the field takes a short name of its own, and the question is attached to it as a
 * DESCRIPTION — read after the name, once, which is where prose belongs.
 *
 * The prompt is BLOCK-tier Markdown, so it can produce paragraphs, lists and code — the
 * first-child and last-child margin resets are what stop a rendered paragraph adding a
 * leading gap the author did not write. `--wn-surface-panel` `#F1F3F5` on a code block is
 * § Color's secondary row, and the bounded scroller inside it is `L-5`'s single permitted
 * exception, taken for the reason the contract gives: the alternative is breaking `L-2` for
 * the whole page.
 */
const PROMPT = css`
  .prompt {
    display: block;
    inline-size: 100%;
    margin-block-end: var(--wn-space-lg, 24px);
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
 * The field, its visible label, and the submit control.
 *
 * THE LABEL IS VISIBLE AND ITS TEXT IS THE FIELD'S ACCESSIBLE NAME, THE SAME STRING IN BOTH
 * ROLES. A visually hidden label with a different `aria-label` beside it is WCAG 2.5.3 Label
 * in Name failing quietly: a speech-input user says the words they can see, and the words they
 * can see are not the name the control answers to. One string, rendered once, doing both jobs.
 *
 * THE FIELD TAKES THE FULL INLINE SIZE AND HAS NO `size` OR `cols`. A width in characters is a
 * width in ENGLISH characters, and the same field in a language that needs half again as many
 * would clip its own content while the box still looked deliberate.
 *
 * The boundary is `--wn-border` `#6F7784` at 4.52:1 — § Color names it for control boundaries
 * specifically and it clears the 3:1 non-text floor on every surface. It is NOT `--wn-border-
 * subtle`, which the contract marks decorative-only at 1.65:1; using that here would produce a
 * text field a low-vision learner cannot find the edges of.
 *
 * `--wn-target-min` `44px` as a MINIMUM block size on both the field and the button rather
 * than a fixed one, so a wrapped button label lengthens the control instead of clipping it.
 * Transcribed with the contract's own honesty attached: WCAG 2.1 puts 44×44 at AAA (2.5.5) and
 * the AA tier this project gates procurement on does NOT require it. It is adopted anyway, and
 * a conformance claim must never present it as an AA obligation met.
 *
 * THE BUTTON IS THE ONLY ACCENT-FILLED ELEMENT IN THE WIDGET (`L-0`, § Color reserved-for
 * entry 1), which is what makes it the widget's single visual anchor. `--wn-on-accent`
 * `#FFFFFF` on `--wn-accent` `#154A9E` measures 8.38:1. There is no second filled control and
 * no coloured section header anywhere in this file.
 *
 * THE FOCUS RING'S OFFSET IS LOAD-BEARING RATHER THAN DECORATIVE (§ Focus, reserved-for entry
 * 2). On the accent-filled button the ring clears the 3:1 non-text floor only because the 2px
 * gap exposes the surface behind it. Removing the offset to "tighten" the ring puts an accent
 * ring against an accent fill.
 *
 * ONLY THE FOUR PERMITTED PROPERTIES TRANSITION (`A-15`): `opacity`, `background-color`,
 * `border-color`, `outline-color`, at `--wn-motion-duration` `120ms`. No transform, no layout
 * animation, no animated block size. The host's reduced-motion preference zeroes that duration
 * inside this widget's root, which is a COMPLETE answer here rather than a partial one — no
 * motion in this widget is load-bearing, so a learner who sees none of it can do everything a
 * learner who sees all of it can.
 */
const FIELD = css`
  .entry {
    display: flex;
    flex-direction: column;
    gap: var(--wn-space-sm, 8px);
    margin: 0;
    padding: 0;
    border: 0;
  }

  .field-label {
    font-size: var(--wn-font-size-label, 14px);
    font-weight: var(--wn-font-weight-label, 600);
    line-height: var(--wn-line-height-body, 1.5);
  }

  .field {
    inline-size: 100%;
    min-block-size: var(--wn-target-min, 44px);
    padding-block: var(--wn-space-sm, 8px);
    padding-inline: var(--wn-space-md, 16px);
    color: var(--wn-fg, #16191d);
    background-color: var(--wn-surface, #ffffff);
    border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
    font-family: inherit;
    font-size: inherit;
    font-weight: inherit;
    line-height: inherit;
    transition:
      opacity var(--wn-motion-duration, 120ms) linear,
      background-color var(--wn-motion-duration, 120ms) linear,
      border-color var(--wn-motion-duration, 120ms) linear,
      outline-color var(--wn-motion-duration, 120ms) linear;
  }

  .field:focus-visible {
    outline: var(--wn-focus-ring-width, 2px) solid var(--wn-accent, #154a9e);
    outline-offset: var(--wn-focus-ring-offset, 2px);
  }

  .submit {
    align-self: flex-start;
    min-block-size: var(--wn-target-min, 44px);
    margin-block-start: var(--wn-space-md, 16px);
    padding-block: var(--wn-space-sm, 8px);
    padding-inline: var(--wn-space-md, 16px);
    color: var(--wn-on-accent, #ffffff);
    background-color: var(--wn-accent, #154a9e);
    border: var(--wn-border-width, 1px) solid var(--wn-accent, #154a9e);
    font-family: inherit;
    font-size: var(--wn-font-size-body, 16px);
    font-weight: var(--wn-font-weight-label, 600);
    line-height: var(--wn-line-height-body, 1.5);
    cursor: pointer;
    transition:
      opacity var(--wn-motion-duration, 120ms) linear,
      background-color var(--wn-motion-duration, 120ms) linear,
      border-color var(--wn-motion-duration, 120ms) linear,
      outline-color var(--wn-motion-duration, 120ms) linear;
  }

  .submit:focus-visible {
    outline: var(--wn-focus-ring-width, 2px) solid var(--wn-accent, #154a9e);
    outline-offset: var(--wn-focus-ring-offset, 2px);
  }
`;

/**
 * The refusal of an empty submission, and the confirmation of a recorded one.
 *
 * THE REFUSAL TAKES THE INVALID CHROME AND NOT A NEW ONE: the inline-start rail plus the tint,
 * which is what the MCQ's notices and the studio's invalid fields already carry. A learner who
 * has seen one recognises the other, and one treatment is one thing to keep at contrast rather
 * than three. Transcribed from § Color: `--wn-danger-tint` `#FCECEA` as the fill, `--wn-danger`
 * `#8F1E18` as the rail at `--wn-invalid-rail-width` `3px`. THE TINT IS A FILL AND NEVER A
 * BOUNDARY — it measures 1.15:1 against white, far below the 3:1 non-text floor, and the RAIL
 * at 8.87:1 is what carries WCAG 1.4.11. A future change that drops the rail because the tint
 * "already shows the region" removes the only element meeting it.
 *
 * IT IS NOT A LIVE REGION AND MUST NEVER BECOME ONE. `A11Y-005` puts the single page-wide
 * region in the host, so nothing here may carry `aria-live` or a role with implicit live
 * semantics. That is exactly why the same sentence also goes through the host's announcement
 * service: a visible message alone is a message a screen-reader user never hears, and giving
 * this element a role to fix that is the shortest path to the violation.
 *
 * THE CONFIRMATION REGION IS NEUTRAL RATHER THAN A SECOND SEMANTIC COLOUR. It takes
 * `--wn-surface-panel` `#F1F3F5`, § Color's secondary row, with the `--wn-border` boundary. A
 * success green would be a third semantic colour the contract does not have, and § Color's
 * argument for its absence is an accessibility one rather than a stylistic one.
 *
 * `white-space: pre-wrap` ON THE RECORDED ANSWER, AND IT IS THE ONE DECLARATION IN THIS FILE
 * THAT IS ABOUT HONESTY RATHER THAN ABOUT LAYOUT. The recorded value is the learner's string
 * exactly as typed, runs of spaces included. Default collapsing would show them a value that
 * is not the value that was recorded — a small difference, in the one place on the page whose
 * whole purpose is to say what was taken. `anywhere` beside it so an unbroken token still
 * breaks rather than forcing horizontal scroll at 320px (`L-6`), and no maximum block size and
 * no scroller, so a long answer lengthens the page (`L-5`).
 */
const RESPONSE = css`
  .hint {
    margin-block: var(--wn-space-md, 16px) 0;
    padding: var(--wn-space-md, 16px);
    color: var(--wn-fg, #16191d);
    background-color: var(--wn-danger-tint, #fcecea);
    border-inline-start: var(--wn-invalid-rail-width, 3px) solid var(--wn-danger, #8f1e18);
    overflow-wrap: anywhere;
  }

  .recorded {
    margin-block-start: var(--wn-space-xl, 32px);
    padding: var(--wn-space-md, 16px);
    background-color: var(--wn-surface-panel, #f1f3f5);
    border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
  }

  .recorded-heading {
    margin-block: 0 var(--wn-space-sm, 8px);
    font-size: var(--wn-font-size-label, 14px);
    font-weight: var(--wn-font-weight-label, 600);
    line-height: var(--wn-line-height-body, 1.5);
  }

  .recorded-answer {
    margin-block: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
`;

/**
 * The notice that replaces the question, and the muted treatment for an unresolved key.
 *
 * A NOTICE REPLACES THE ENTIRE QUESTION RATHER THAN SITTING BESIDE IT (`L-0`). On this widget
 * that is not a matter of having one visual anchor: a field rendered next to a notice is a
 * field a learner will type into, and what they type would be recorded against a question that
 * was never published. The notice is what is rendered, and nothing operable is.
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
  ${PROMPT}
  ${FIELD}
  ${RESPONSE}
  ${NOTICE}
`;
