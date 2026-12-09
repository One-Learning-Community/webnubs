// The Container's static styles, and the one rule in them that is a protocol surface rather
// than a preference: EVERY CUSTOM-PROPERTY REFERENCE CARRIES A FALLBACK.
//
// WHY, STATED AS THE FAILURE RATHER THAN AS THE RULE. A widget in a shadow root inherits no
// token layer. On a genuinely bare page — the deployment `04-standalone.md` exists to
// guarantee and the one `STANDALONE-005` makes normative — there is no host and no `:root`
// declaring the `--wn-` names. A reference written with no fallback resolves to the property's
// initial value, so the text colour collapses at the same moment the background colour does.
// It does that SILENTLY, and it does it on exactly the deployment that has nobody watching.
// On a CONTAINER the consequence is worse than on any earlier widget in this line: the whole
// job of this stylesheet is to make the container's chrome distinguishable from the child
// inside it, so collapsed tokens do not merely make the frame ugly — they frame a working
// widget in an invisible frame, and a learner cannot tell what belongs to the question from
// what belongs to the navigation.
//
// THE FALLBACK VALUE EQUALS THE TOKEN'S DOCUMENTED DEFAULT, TRANSCRIBED FROM THE DESIGN
// CONTRACT AND NOT COPIED FROM A SIBLING WIDGET'S STYLESHEET. The contract is the design contract
// written for the first widget, the MCQ; every later widget inherits its tokens and adds none — so
// every number below is read out of 04. Every one of
// them was read out of that document during this plan, including the ones that turned out to
// match a sibling's file. A value copied from a sibling is a value nobody checked against the
// contract: it agrees with the sibling on the day it is written and with nothing afterwards,
// and two files agreeing proves only that somebody copied.
//
// THE `--wn-fg-muted` DIVERGENCE STANDS AND MUST NOT BE RECONCILED. `--wn-fg-muted` `#545c69`
// measures 6.75:1 / 6.07:1 / 5.69:1 — below this contract's 7:1 floor on all three surfaces —
// and `--wn-fg-muted-strong` `#424a57` (8.94:1 / 8.04:1 / 7.54:1) exists for that reason. A
// tidying pass that collapses the two drops the step position, the `Locked` marker and the
// score readout below the documented requirement, in one line that looks like cleanup.
//
// ── WHAT IS ABSENT FROM THIS FILE, STATED SO THE ABSENCES ARE NOT READ AS OVERSIGHTS ──
//
// 1. THE CONTAINER OWNS NO ACCENT, AND THIS IS THE ONE PLACE THIS WIDGET DEPARTS FROM
//    `04-UI-SPEC.md` L-0. L-0 gives every widget ONE primary visual anchor — the only
//    accent-filled element in it. This container's slot holds a widget that, by L-0, already
//    has one. If the container also filled `Next step` with the accent, a learner would meet
//    TWO ACCENT-FILLED CONTROLS OF EQUAL VISUAL WEIGHT AND UNEQUAL CONSEQUENCE: one answers
//    the question and one leaves it, and the more consequential of the two belongs to the
//    child. So both step controls are neutral — `--wn-surface` fill, `--wn-border` boundary,
//    `--wn-fg` text — and the accent is spent on the focus ring and on nothing else. THE
//    CONTAINER IS CHROME AROUND SOMEBODY ELSE'S FOCAL POINT AND MUST NOT COMPETE WITH IT.
//
// 2. NO CONTROL IS EVER DISABLED, AT EITHER END OF THE SEQUENCE, AND THERE IS NO GREYED-OUT
//    STATE BELOW FOR ONE. This is the stylesheet's half of `./index.js`'s absence 5, and it is
//    the third time this house has answered this question the same way — `04-UI-SPEC.md` E4 and
//    `widgets/ordering/src/styles.js` entry 2 before it. A greyed control is removed from the
//    tab order, so a learner arriving by keyboard cannot reach it to find out why nothing
//    happens, and it answers nothing when activated. The boundary behaviour is to refuse and
//    ANNOUNCE, so the answer arrives as speech rather than as an absence.
//
// 3. NOTHING ABOUT A STEP CHANGE IS ANIMATED — no slide, no crossfade, no height animation,
//    no page turn — AND THE REASON IS ONE NO EARLIER WIDGET IN THIS LINE HAS HAD. The region
//    being animated CONTAINS A THIRD-PARTY WIDGET'S SHADOW ROOT. The container does not know
//    the child's layout, must not measure it, and would be animating a box whose contents it
//    has no contract over. Worse, the DOM change reaches assistive technology IMMEDIATELY
//    while a sighted learner sees it arrive at the end of the transition, so the announcement
//    and the picture disagree for its whole duration — on a transition carrying no information
//    at all, since the step number, the label and the announcement already say what happened.
//    The four permitted properties transition here on CONTROL CHROME ONLY, as a pointer passes.
//
// 4. A NON-CURRENT STEP IS HIDDEN BY `display: none` ON THE CONTAINER'S OWN WRAPPER, AND EVERY
//    ALTERNATIVE IS REJECTED IN WRITING RATHER THAN MERELY UNUSED (UI-SPEC SL-2, CS-2).
//    Rendering runs over the flattened tree, so a non-rendered ancestor of a `<slot>` removes
//    the assigned light-DOM nodes from the accessibility tree AND from the tab order at once —
//    and it does it without the container touching the child, which is the whole point.
//      `visibility: hidden` — removes it from the tree but the box still takes its space, so
//        five steps would reserve five steps' worth of blank page. MEASURED
//        AND THE DISTINCTION MATTERS MORE THAN IT LOOKS: on Chromium this mechanism removes
//        the child from the accessibility tree AND from the tab order, exactly as
//        `display: none` does, so it is NOT a counterfactual that can prove either of those
//        two assertions is measuring anything. Its rejection is a LAYOUT rejection and always
//        was — the sentence above is the whole of the reason — and a reader who takes it for
//        an accessibility rejection will reach for the wrong control when testing this file.
//        `test/browser/hidden-step.test.js` carries the measurement as a committed case
//        rather than leaving it here to be believed.
//      `opacity: 0` — hides NOTHING. The child stays in the accessibility tree and stays
//        tabbable. This is the keyboard trap with no visible cause: a learner tabs forward and
//        lands inside a question they cannot see. IT IS THEREFORE THE COUNTERFACTUAL THAT
//        DISCRIMINATES, and it is the one the tests use for that job.
//      A clip or an off-screen transform — same failure as opacity, with extra machinery, and
//        measured to be so: an absolutely positioned step at `left: -9999px` is in the tree
//        and in the tab order on Chromium.
//      `inert` alone — removes interactivity but is an attribute the container would set, and
//        the container's own wrapper is not where the child's interactivity lives.
//      `child.hidden = true` — THE ONE AN IMPLEMENTER WILL ACTUALLY REACH FOR, and it is a
//        property set ON THE CHILD, which is precisely the coupling `CONTAINER-017` exists to
//        prevent even though setting a property is on none of its three enumerated lists.
//    THE CONSEQUENCE IS ASSERTED ON CHROMIUM, in `test/browser/hidden-step.test.js`,
//    as two separate cases because the two facts fail independently: a non-current child is
//    absent from the accessibility tree, and it is absent from a recorded Tab walk. THE
//    THREE-ENGINE CLAIM IS MADE in `packages/conformance/tests/container-a11y.spec.js`,
//    and SL-2'S BACKSTOP IS DISCHARGED. Every Vitest browser project in this repository is
//    Chromium-only, so one engine was the most that tier could ever reach; the conformance
//    package is the artifact that runs three, and it is where the claim lives. The Chromium
//    tier next door is corroboration. This file provides the mechanism and neither tier
//    changes it.
//
// 5. NO PREFERENCE QUERY OF ANY KIND. `A11Y-012` forbids a widget determining reduced motion
//    "by reading its own environment, including by querying a user preference media feature",
//    and `A11Y-011` puts the obligation on the host — so a reduced-motion media query inside
//    this package is a conformance violation and not a nicety. In an embedded deployment the
//    widget's environment is not the learner's: a stepper inside an LMS frame would be reading
//    the LMS's chrome, not the person operating it. Both preferences arrive as pushed
//    properties and `./index.js` applies them as custom-property values inside this widget's
//    own root, so a pushed preference and a platform token are indistinguishable at the point
//    of use — which is what stops a second code path growing for one of them. The studio's
//    `tokens.css` does carry such a query and is CORRECT to, because the studio is the host.
//
// 6. NO TEXT TRUNCATION, ANYWHERE, ON ANYTHING. The ellipsis property appears nowhere in this
//    package and must not be added. A truncated step label is A STEP THE LEARNER CANNOT
//    IDENTIFY, and two steps that clip to the same string are two places in an activity nobody
//    can tell apart. Long labels wrap and the band grows; `overflow-wrap: anywhere` breaks an
//    unbroken token rather than forcing a horizontal scroll.
//
// 7. NO BORDER RADIUS, BECAUSE THERE IS NOTHING TO REFERENCE. `04-UI-SPEC.md` names no radius
//    token: its spacing section enumerates every width exempt from the multiple-of-four rule
//    and a radius is not among them. A rounded corner here would be a hardcoded number inside
//    an otherwise entirely token-referenced stylesheet, and the next widget would copy it.
//
// 8. NO BLOCK SIZE AND NO MAXIMUM INLINE SIZE ON THE SLOT REGION, AND NO INNER SCROLLER
//    (`L-1`, `L-5`, SL-4). The container does not own the child's height, does not measure it,
//    and does not scroll it: A TALL CHILD MAKES A LONGER PAGE. A fixed block size would clip a
//    widget whose height the container cannot know and must not ask about, and a scroller
//    would hide part of somebody else's question behind a gesture.
//
// 9. LOGICAL PROPERTIES ONLY — `inline-size`, `block-size`, `margin-inline`, `padding-block`,
//    `border-inline-start`. The content language arrives from the host and includes Arabic and
//    Hebrew, and in a right-to-left script THE TWO STEP CONTROLS MUST SWAP THEIR VISUAL ORDER
//    WITH THE WRITING DIRECTION. That is what logical properties get for free and what a
//    hardcoded physical direction would get exactly backwards.
//
// 10. AND COLOUR IS NEVER THE ONLY SIGNAL. On this widget the two signals at risk are WHICH
//     STEP YOU ARE ON and WHETHER IT IS LOCKED, and both are carried by TEXT — `Step 2 of 5`
//     and `Locked` — rather than by a filled dot, a hue or an icon. Removing every colour from
//     this container must leave both readable. `Locked` deliberately does NOT take the
//     destructive colour: a locked step is content behaving exactly as its author specified,
//     and colouring it red would tell a learner something went wrong when nothing did, while
//     spending on a routine state a colour that in this system means "your work is not being
//     saved".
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
 * § Color's foreground table and dominant row (17.63:1 on surface); the font stack and the
 * Body role's 16px / 400 / 1.5 from § Typography. The 16px body size is functional rather than
 * aesthetic — below it one major mobile browser zooms the viewport when an input takes focus,
 * and the slot beside these controls holds widgets that are nothing but inputs.
 *
 * SINGLE COLUMN, FULL INLINE SIZE, NO MAXIMUM OF ITS OWN (`L-1`, LY-4). The viewer owns page
 * width; a container owns none of it and must not introduce a second opinion between the
 * viewer and the child.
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
 * The chrome band: the step heading, then the step status line.
 *
 * THE BAND TAKES `--wn-surface-panel` AND THE SLOT REGION TAKES `--wn-surface`, AND THE
 * DIFFERENCE IS FUNCTIONAL RATHER THAN DECORATIVE (LY-3). The learner must be able to tell
 * what belongs to the container from what belongs to the widget inside it; without that
 * separation a child's own controls and the container's read as ONE UNDIFFERENTIATED COLUMN OF
 * BUTTONS, and a learner cannot tell "submit this question" from "go to the next one". The
 * boundary between the two surfaces is `--wn-border` `#6F7784` at `--wn-border-width` `1px`,
 * which clears the 3:1 non-text floor on both (4.52:1 and 4.06:1).
 *
 * THE HEADING TAKES THE HEADING ROLE (20px / 600 / 1.2) AND IS A `<p>`, NOT AN `<h1>`..`<h6>`.
 * A widget cannot know its level in the host document's heading outline, and a container is
 * nested one level deeper than any widget in this line has been — a wrong `aria-level` is
 * worse than no level for a learner navigating by heading, because it silently reports a
 * structure the page does not have. `./index.js` associates it with the step region by an
 * `aria-labelledby` INSIDE the container's own root, which resolves normally.
 *
 * `--wn-fg-muted-strong` `#424A57` ON THE STATUS LINE AT THE LABEL ROLE'S 14px, which under
 * § Typography is NOT WCAG "large text" (that floor is 18.66px bold / 24px regular) and
 * therefore carries the full 7:1 text floor — met at 8.04:1 on the panel surface this line
 * sits on. This is the token the divergence note in this file's header is about.
 *
 * `--wn-space-md` `16px` for the band's padding, `--wn-space-sm` `8px` from the heading to the
 * status line, `--wn-space-xs` `4px` from the position to its `Locked` marker, and
 * `--wn-space-lg` `24px` from the band to the slot region — all § Spacing's own entries for
 * those gaps. NO FIXED BLOCK SIZE, so the heading and the status line wrap within the band and
 * the band grows: the page lengthens and there is no inner scroller.
 */
const BAND = css`
  .band {
    padding: var(--wn-space-md, 16px);
    margin-block-end: var(--wn-space-lg, 24px);
    background-color: var(--wn-surface-panel, #f1f3f5);
    border-block-end: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
  }

  .step-heading {
    margin-block: 0 var(--wn-space-sm, 8px);
    font-size: var(--wn-font-size-heading, 20px);
    font-weight: var(--wn-font-weight-heading, 600);
    line-height: var(--wn-line-height-heading, 1.2);
    overflow-wrap: anywhere;
  }

  .step-heading:focus-visible {
    outline: var(--wn-focus-ring-width, 2px) solid var(--wn-accent, #154a9e);
    outline-offset: var(--wn-focus-ring-offset, 2px);
  }

  .step-status {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wn-space-xs, 4px);
    margin-block: 0;
    font-size: var(--wn-font-size-label, 14px);
    line-height: var(--wn-line-height-body, 1.5);
    color: var(--wn-fg-muted-strong, #424a57);
    overflow-wrap: anywhere;
  }

  .step-locked {
    font-weight: var(--wn-font-weight-label, 600);
  }
`;

/**
 * The slot region, and the wrapper that hides a non-current step.
 *
 * `display: none` ON `.is-hidden` IS THE WHOLE MECHANISM, and every alternative to it is
 * rejected by name in entry 4 of this file's header. The wrapper is the CONTAINER'S OWN node;
 * nothing here selects, styles or reaches through to the assigned child.
 *
 * NO BLOCK SIZE, NO MAXIMUM INLINE SIZE, NO SCROLLER (SL-4). Header entry 8 argues it. The
 * region takes `--wn-surface` `#FFFFFF` from § Color's dominant row because that is the
 * surface a child widget renders against, and the contrast ratios every child's own stylesheet
 * was measured on assume it.
 */
const SLOTS = css`
  .slot-region {
    inline-size: 100%;
    background-color: var(--wn-surface, #ffffff);
  }

  .step.is-hidden {
    display: none;
  }
`;

/**
 * The two step controls.
 *
 * NEUTRAL, NOT ACCENT-FILLED — header entry 1. `--wn-surface` `#FFFFFF` fill, `--wn-border`
 * `#6F7784` boundary at 4.52:1, `--wn-fg` `#16191D` text at 17.63:1, all transcribed from
 * § Color. `--wn-border-subtle` is NOT used and must not be: the contract is explicit that it
 * is for decorative dividers only and never for a control boundary, because it measures 1.65:1
 * against white.
 *
 * `--wn-target-min` `44px` AS A MINIMUM RATHER THAN A SIZE, on both axes, so a wrapped label
 * lengthens the control instead of clipping it. Transcribed with the contract's own honesty
 * attached: WCAG 2.1 puts 44x44 at AAA (2.5.5) and the AA tier this project gates procurement
 * on does NOT require it. It is adopted anyway, and a conformance claim must never present it
 * as an AA obligation met.
 *
 * REFLOW TO 320px WITH NO HORIZONTAL SCROLLING (`L-2`, WCAG 1.4.10, LY-5). `flex-wrap: wrap`
 * is what makes the two controls STACK rather than shrink when they no longer fit beside each
 * other: each keeps its own content size, wraps its label internally, and never drops below
 * the 44px minimum. THERE IS NO FIXED BLOCK SIZE ON THIS ROW, which is what stops WCAG 1.4.12
 * text spacing from breaking it — a user stylesheet raising line height lengthens the controls
 * rather than overflowing them.
 *
 * THE FOCUS RING'S OFFSET IS LOAD-BEARING RATHER THAN DECORATIVE (§ Color, reserved-for entry
 * 1). The 2px gap exposes the surface behind the ring, which is what lets it clear the 3:1
 * non-text floor against the control boundary it sits beside.
 *
 * ONLY THE FOUR PERMITTED PROPERTIES TRANSITION (`A-15`, MO-1), at `--wn-motion-duration`
 * `120ms`, and what they transition is CONTROL CHROME as a pointer passes — never the step
 * change, per header entry 3. The host's reduced-motion preference zeroes the duration inside
 * this widget's root, which is a COMPLETE answer here rather than a partial one: nothing in
 * this package's motion carries information, so a learner who sees none of it can do
 * everything a learner who sees all of it can.
 */
const CONTROLS = css`
  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wn-space-sm, 8px);
    margin-block-start: var(--wn-space-lg, 24px);
  }

  .step-control {
    flex: 1 1 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-inline-size: var(--wn-target-min, 44px);
    min-block-size: var(--wn-target-min, 44px);
    padding-block: var(--wn-space-sm, 8px);
    padding-inline: var(--wn-space-md, 16px);
    font: inherit;
    color: var(--wn-fg, #16191d);
    background-color: var(--wn-surface, #ffffff);
    border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
    cursor: pointer;
    overflow-wrap: anywhere;
    transition:
      opacity var(--wn-motion-duration, 120ms) linear,
      background-color var(--wn-motion-duration, 120ms) linear,
      border-color var(--wn-motion-duration, 120ms) linear,
      outline-color var(--wn-motion-duration, 120ms) linear;
  }

  .step-control:hover {
    background-color: var(--wn-surface-panel, #f1f3f5);
  }

  .step-control:focus-visible {
    outline: var(--wn-focus-ring-width, 2px) solid var(--wn-accent, #154a9e);
    outline-offset: var(--wn-focus-ring-offset, 2px);
  }
`;

/**
 * The score readout.
 *
 * ITS OWN LINE, LAST, AND NEVER FUSED WITH THE POSITION (LY-2, AG-7). It is a status about the
 * whole activity rather than about the step, so putting it first would make it the first thing
 * read on every step change. Keeping it in its own element is AG-7: a single shape encoding
 * progress AND score is `CONTAINER-015`'s conflation drawn instead of computed, which is why
 * there is no progress bar, no ring, no meter and no bar that fills with score in this file.
 *
 * ONE SHORT LINE THAT WRAPS WITHIN THE BAND WITH NO SCROLLER, and the interpolated value is at
 * most four characters — `100%` — by construction, so the overflow case is a long LOCALIZED
 * `Score so far` rather than a long number.
 *
 * `--wn-fg-muted-strong` at the Label role's 14px, which needs and has the full 7:1 floor, and
 * `--wn-space-xl` `32px` from the controls row above it — § Spacing's own entry for that gap.
 */
const SCORE = css`
  .score {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wn-space-xs, 4px);
    margin-block: var(--wn-space-xl, 32px) 0;
    font-size: var(--wn-font-size-label, 14px);
    line-height: var(--wn-line-height-body, 1.5);
    color: var(--wn-fg-muted-strong, #424a57);
    overflow-wrap: anywhere;
  }
`;

/**
 * The two notices, and the muted treatment for an unresolved catalog key.
 *
 * A NOTICE REPLACES THE ENTIRE LAYOUT RATHER THAN SITTING BESIDE IT (`L-0`, E5). The widget has
 * one visual anchor, and a notice rendered next to a partial stepper would be two anchors and a
 * learner working through a sequence nobody published — no chrome band around nothing, and no
 * controls over an empty box.
 *
 * The treatment is the inline-start rail plus the tint, which is the chrome the MCQ's notices
 * and the studio's invalid fields already carry: a learner who has seen one recognises the
 * other, and one treatment is one thing to keep at contrast rather than three. Transcribed from
 * § Color — `--wn-danger-tint` `#FCECEA` as the fill, `--wn-danger` `#8F1E18` as the rail at
 * `--wn-invalid-rail-width` `3px`.
 *
 * THE TINT IS A FILL AND NEVER A BOUNDARY. `--wn-danger-tint` measures 1.15:1 against white,
 * far below the 3:1 non-text floor, and that is not a defect: THE RAIL carries the boundary
 * requirement, at 8.87:1. A future change that drops the rail because the tint "already shows
 * the region" removes the only element meeting WCAG 1.4.11.
 *
 * A MISSING CATALOG KEY RENDERS THE KEY ITSELF, VISIBLY, in `--wn-fg-muted-strong` — never
 * blank and never a hardcoded English fallback (CW-3). A raw key on screen is searchable and
 * obviously wrong; a blank one reads as a design decision. It matters more here than on any
 * sibling widget, because this container is operated entirely through two controls whose
 * visible text IS their accessible name: a blank one is a button whose purpose nobody, sighted
 * or not, can determine.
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
 * whose entire content is the subject of the rule. `test/token-fallbacks.test.js` is that check.
 */
export const styles = css`
  ${BASE}
  ${BAND}
  ${SLOTS}
  ${CONTROLS}
  ${SCORE}
  ${NOTICE}
`;
