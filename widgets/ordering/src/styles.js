// The Ordering's static styles, and the one rule in them that is a protocol surface rather
// than a preference: EVERY CUSTOM-PROPERTY REFERENCE CARRIES A FALLBACK.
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
// 04 is the document these numbers actually come from.
// Every number below was read out of that document during this plan, including the ones that
// turned out to match the Rating's file. A value copied from a sibling is a value nobody
// checked against the contract: it agrees with the sibling on the day it is written, and it
// agrees with nothing afterwards. A fallback that disagrees with the token is a second palette
// nobody knows exists — invisible wherever the token layer is present, and what a bare page
// actually renders.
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
// The first three entries are this widget's own and are the reason this stylesheet is a plan
// of its own rather than a paragraph in the element's. A reorderable list is the first widget
// in this line whose PRIMARY OPERATION has a visual affordance, so it is the first one where a
// styling decision can remove a learner's ability to answer the question at all.
//
// 1. THE MOVE CONTROLS ARE VISIBLE, NOT REVEALED, AND THE FAILURE IS NAMED RATHER THAN THE
//    RULE. A control that appears on hover does not exist for a learner using a touch screen,
//    a switch, a keyboard, or any pointer that does not hover — and "does not exist" is
//    literal, because there is no state in which it is on the page for them. A control that
//    appears only on focus does not exist for a learner who has not yet worked out that
//    focusing an item is what reveals the way to move it, which is to say it is invisible to
//    everybody who does not already know it is there. Both prior-art families that recommend
//    explicit move commands SHOW the controls; the disagreement between those families is
//    about the model, not about this. So the controls are in the layout unconditionally, and
//    there is no rule anywhere below that changes a `display`, a `visibility` or an `opacity`
//    on hover or on focus. The one thing focus changes is the ring around what is focused.
//
// 2. NO CONTROL IS DISABLED AT THE END OF THE LIST, AND THIS IS THE STYLESHEET'S HALF OF THE
//    BOUNDARY DECISION IN `keys-reorder.js`. The obvious rendering — grey out "move up" on the
//    first item — is the one that must not be built, for two compounding reasons. A disabled
//    control is removed from the tab order, so a learner arriving by keyboard cannot reach it
//    to find out why nothing happens; and a disabled control answers nothing when activated,
//    which is exactly the silence `A11Y-015`'s rationale rejects. The module's boundary
//    behaviour is to REFUSE AND ANNOUNCE — a refusal a learner can hear is strictly better
//    than a control they cannot press and are not told about. So the controls stay enabled at
//    both ends, and the answer arrives as speech rather than as an absence.
//
// 3. NO MOTION CONVEYS THE MOVE, AND THE ABSENCE IS THE DECISION RATHER THAN AN OMISSION. An
//    animated reorder is the obvious thing to build and it cannot be built safely here:
//    `A11Y-012` forbids the widget determining the reduced-motion preference by reading its
//    own environment, so a widget that animated a reorder would be animating for a learner it
//    has not yet been told about — and the preference arrives as a pushed property whose
//    absence, on a bare page with no host, is indistinguishable from "no preference". It is
//    also unnecessary: `A-17` requires that no motion be load-bearing, and the move is already
//    carried by two non-visual signals — focus stays on the moved item, and the host announces
//    the new position. A transition that conveyed the move would be the one piece of motion in
//    this line that a learner who saw none of it would miss.
//
// The remaining entries are the sibling widgets' and apply here with this widget's own case
// attached.
//
// NO PREFERENCE QUERY OF ANY KIND, AND ITS ABSENCE IS THE REQUIREMENT RATHER THAN AN OMISSION.
// `A11Y-012` forbids a widget determining reduced motion "by reading its own environment,
// including by querying a user preference media feature", and `A11Y-011` puts the obligation
// on the host. In an embedded deployment the widget's environment is not the learner's
// environment: a list inside an LMS frame would be reading the LMS's chrome, not the person
// arranging it. Both preferences arrive as pushed properties; `index.js` puts them on the root
// as classes, and widget-base's shared preferences stylesheet sets custom-property values
// there, so a pushed preference and a
// platform token are indistinguishable at the point of use — which is what stops a second code
// path growing for one of them. The studio's `tokens.css` does carry such a query and is
// CORRECT to, because the studio is the host. Nothing here extends that permission.
//
// AND THERE IS NO `--wn-contrast` TOKEN HERE, WRITTEN OR READ, BECAUSE THERE IS NO SUCH TOKEN.
// The Rating was found writing a single `--wn-contrast: more` declaration that no
// stylesheet in this project reads and that `04-UI-SPEC.md` never defines. It was wrong in the
// way a preference is usually wrong: IT LOOKED IMPLEMENTED. A host pushing `contrast: 'more'`
// got a custom property nothing consumed, and a learner who had asked their platform for
// higher contrast received the ordinary rendering while every layer above reported the
// preference as delivered. `A-19` specifies what raised contrast does instead — the theme's own text
// and surface, muted text and borders at full strength, the boundary raised to
// `--wn-border-width-strong` — and widget-base's shared preferences stylesheet applies it. This file names the
// invented token once, here, so the next person to write a preference in this line reads the
// defect instead of reinventing it.
//
// NO BORDER RADIUS ANYWHERE, AND THE REASON IS THAT THERE IS NOTHING TO REFERENCE. Measured
// against `04-UI-SPEC.md`: NO RADIUS TOKEN EXISTS IN THIS SYSTEM — the contract's spacing
// section enumerates the widths exempt from the multiple-of-four rule (`--wn-border-width`,
// `--wn-border-width-strong`, `--wn-focus-ring-width`, `--wn-focus-ring-offset`,
// `--wn-invalid-rail-width`) and a radius is not among them, and the colour and typography
// sections name none either. A rounded corner here would be a hardcoded number inside a
// stylesheet that is otherwise entirely token-referenced, and the next widget would copy it.
//
// NO TEXT TRUNCATION, ANYWHERE, ON ANYTHING, AND ON THIS WIDGET IT IS THE ANSWER THAT GETS
// TRUNCATED. A truncated item label is not a shortened display of the thing being ordered — it
// is A DIFFERENT ITEM. "Boil the water for three minutes" and "Boil the water for thirty
// minutes" clip to the same string, and a learner who arranges the clipped list has arranged a
// sequence nobody published, with nothing downstream — not the telemetry, not the score, not
// the report — able to say so. Long labels wrap and the row grows. `overflow-wrap: anywhere`
// rather than a maximum inline size, for the same reason.
//
// NO FIXED BLOCK SIZE AND NO MAXIMUM INLINE SIZE OF THE WIDGET'S OWN (`L-1`), and no inner
// scroll container on the list. The viewer owns page width and the widget owns none of it. A
// list of a dozen items is a longer page, not a scroller: a scroller hides part of the
// arrangement behind a gesture, which is truncation wearing a scrollbar, and it hides it from
// the learner who is trying to see the whole order at once — which is the entire task.
//
// COLOUR IS NEVER THE ONLY SIGNAL, AND ON THIS WIDGET THE SIGNAL THAT MATTERS IS POSITION.
// Every item carries its position as a NUMBER, rendered as text, which is what a learner reads
// with all colour removed and what a screen reader reads at all. THERE IS DELIBERATELY NO
// "JUST MOVED" HIGHLIGHT: a tinted row that fades is a colour-only signal with a time limit,
// unavailable to a colour-blind learner, unavailable to a screen-reader user, and gone by the
// time anybody looks twice. The position number changed, focus is on the item that moved, and
// the host announced it — three signals, none of them a hue. The accent is reserved and the
// list is closed (§ Color, four entries): the focus ring, and nothing else in this widget.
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
 * Body role's 16px / 400 / 1.5 from § Typography. The 16px body size is functional rather than
 * aesthetic — below it one major mobile browser zooms the viewport when an input takes focus,
 * and this widget's rows are a column of buttons.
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
 * The group, its prompt, and the standing instruction.
 *
 * THE INSTRUCTION IS PART OF THE LAYOUT AND SITS BEFORE THE LIST, WHICH IS THE ONE THING BOTH
 * PRIOR-ART FAMILIES AGREE ON. An instruction discoverable only after the learner has tried
 * something is an instruction for a learner who no longer needs it, and one placed after the
 * list is read last by everybody reading in order. It takes the Label role's 14px, which under
 * § Typography is NOT WCAG "large text" (that floor is 18.66px bold / 24px regular) and
 * therefore carries the full 7:1 text floor — met by `--wn-fg-muted-strong` at 8.94:1 on the
 * surface. This is the token the divergence note in this file's header is about.
 *
 * The prompt is BLOCK-tier Markdown, so it can produce paragraphs, lists and code — the
 * first-child and last-child margin resets are what stop a rendered paragraph adding a leading
 * gap the author did not write. `--wn-surface-panel` `#F1F3F5` on a code block is § Color's
 * secondary row. `--wn-space-lg` `24px` from the stem to the group is § Spacing's own entry
 * for that gap.
 */
const PROMPT = css`
  .arrangement {
    margin: 0;
    padding: 0;
    border: 0;
    min-inline-size: 0;
  }

  .prompt {
    display: block;
    inline-size: 100%;
    padding: 0;
    margin-block-end: var(--wn-space-sm, 8px);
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

  .instruction {
    margin-block: 0 var(--wn-space-lg, 24px);
    font-size: var(--wn-font-size-label, 14px);
    line-height: var(--wn-line-height-body, 1.5);
    color: var(--wn-fg-muted-strong, #424a57);
    overflow-wrap: anywhere;
  }

  .wn-md__pre {
    max-inline-size: 100%;
    overflow-x: auto;
    padding: var(--wn-space-sm, 8px);
    background-color: var(--wn-surface-panel, #f1f3f5);
  }
`;

/**
 * The list: a single column of rows, each carrying its position, its label, and its two move
 * controls.
 *
 * A COLUMN, AND THE DIRECTION IS THE OPERATION'S. A reorder list is the one widget in this
 * line where the layout axis is not a presentation choice: the operation is "earlier" and
 * "later", the controls point up and down, and a horizontal rendering would leave the vertical
 * arrows pointing across the screen. It also wraps and never truncates, which the header's
 * truncation entry requires and a row of side-by-side cards cannot do.
 *
 * `--wn-target-min` `44px` AS A MINIMUM BLOCK SIZE RATHER THAN A BLOCK SIZE, so a wrapped label
 * lengthens the row instead of clipping it. Transcribed with the contract's own honesty
 * attached: WCAG 2.1 puts 44×44 at AAA (2.5.5) and the AA tier this project gates procurement
 * on does NOT require it. It is adopted anyway, and a conformance claim must never present it
 * as an AA obligation met. It applies to the move controls too, which are the smallest targets
 * on the page and the ones the whole widget is operated through.
 *
 * THE POSITION NUMBER IS CONTENT, NOT DECORATION, and it is rendered as text by the element
 * rather than generated by a counter in this file. A CSS-generated number is invisible to a
 * screen reader in several engines and unselectable everywhere, and it is the one signal that
 * survives with all colour removed. `--wn-fg-muted-strong` `#424A57` at the Label role's 14px,
 * which needs and has the full 7:1 floor.
 *
 * `--wn-border` `#6F7784` IS THE CONTROL BOUNDARY AND `--wn-border-subtle` IS NOT USED. The
 * contract is explicit that the subtle token is for decorative dividers only and never for a
 * control boundary — it measures 1.65:1, below the 3:1 non-text floor. Every row here is a
 * control, so every boundary here is the 4.52:1 one.
 *
 * THE FOCUS RING'S OFFSET IS LOAD-BEARING RATHER THAN DECORATIVE (§ Focus, reserved-for entry
 * 2). The 2px gap exposes the surface behind the ring, which is what lets it clear the 3:1
 * non-text floor against the row boundary it sits next to.
 *
 * ONLY THE FOUR PERMITTED PROPERTIES TRANSITION (`A-15`), and what they transition is CHROME
 * RATHER THAN THE MOVE: a control's own fill and boundary as a pointer passes over it. The
 * reorder itself is instantaneous, per the third entry in this file's header. The host's
 * reduced-motion preference zeroes `--wn-motion-duration` inside this widget's root, which is
 * a COMPLETE answer here rather than a partial one — nothing in this widget's motion carries
 * information, so a learner who sees none of it can do everything a learner who sees all of it
 * can.
 */
const LIST = css`
  .items {
    display: flex;
    flex-direction: column;
    gap: var(--wn-space-sm, 8px);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .item {
    display: flex;
    align-items: center;
    gap: var(--wn-space-md, 16px);
    min-block-size: var(--wn-target-min, 44px);
    padding-block: var(--wn-space-sm, 8px);
    padding-inline: var(--wn-space-md, 16px);
    background-color: var(--wn-surface, #ffffff);
    border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
  }

  .item-position {
    flex: none;
    font-size: var(--wn-font-size-label, 14px);
    font-weight: var(--wn-font-weight-label, 600);
    color: var(--wn-fg-muted-strong, #424a57);
  }

  .item-label {
    flex: 1 1 auto;
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }

  .item-controls {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--wn-space-xs, 4px);
  }

  .move {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-inline-size: var(--wn-target-min, 44px);
    min-block-size: var(--wn-target-min, 44px);
    padding-block: var(--wn-space-xs, 4px);
    padding-inline: var(--wn-space-sm, 8px);
    font: inherit;
    color: var(--wn-fg, #16191d);
    background-color: var(--wn-surface, #ffffff);
    border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
    cursor: pointer;
    transition:
      opacity var(--wn-motion-duration, 120ms) linear,
      background-color var(--wn-motion-duration, 120ms) linear,
      border-color var(--wn-motion-duration, 120ms) linear,
      outline-color var(--wn-motion-duration, 120ms) linear;
  }

  .move:hover {
    background-color: var(--wn-surface-panel, #f1f3f5);
  }

  .move:focus-visible,
  .item:focus-visible {
    outline: var(--wn-focus-ring-width, 2px) solid var(--wn-accent, #154a9e);
    outline-offset: var(--wn-focus-ring-offset, 2px);
  }
`;

/**
 * The notices that replace the list, and the muted treatment for an unresolved catalog key.
 *
 * A NOTICE REPLACES THE ENTIRE LIST RATHER THAN SITTING BESIDE IT (`L-0`). The widget has one
 * visual anchor, and a notice rendered next to a partial list would be two anchors and a
 * learner arranging a sequence that was never published. On this widget that is sharper than
 * on the Rating: an ordering with items missing is INVISIBLY wrong, because six steps rendered
 * as the four that validated look exactly like a four-step sequence somebody meant to write,
 * and the learner would arrange them correctly and be marked against a different question.
 *
 * The treatment is the inline-start rail plus the tint, which is the chrome the MCQ's notices
 * and the studio's invalid fields already carry — a learner who has seen one recognises the
 * other, and one treatment is one thing to keep at contrast rather than three. Transcribed
 * from § Color: `--wn-danger-tint` `#FCECEA` as the fill, `--wn-danger` `#8F1E18` as the rail
 * at `--wn-invalid-rail-width` `3px`.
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
 * obviously wrong; a blank notice reads as a design decision. This matters more here than on
 * the sibling widgets, because the move controls' accessible names come from the same catalog:
 * a blank one is a button whose purpose nobody can determine, and the widget is operated
 * entirely through them.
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
  ${LIST}
  ${NOTICE}
`;
