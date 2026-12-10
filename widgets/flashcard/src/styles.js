// The Flashcard's static styles, and the one rule in them that is a protocol surface rather
// than a preference: EVERY CUSTOM-PROPERTY REFERENCE CARRIES A FALLBACK.
//
// WHY, STATED AS THE FAILURE RATHER THAN AS THE RULE. A widget in a shadow root inherits no
// token layer. On a genuinely bare page — the deployment `04-standalone.md` exists to
// guarantee and the one `STANDALONE-005` makes normative — there is no host and no `:root`
// declaring `--wn-*`. A reference with no fallback resolves to the property's initial value,
// so the text colour collapses at the same moment the background colour does, and the widget
// renders unreadable or invisible. It does that SILENTLY, and it does it on exactly the
// deployment that has nobody watching. Every test that happens to have the viewer loaded
// passes. `test/token-fallbacks.test.js` is the enforcement, and it is proven against
// manufactured violations rather than asserted.
//
// THE FALLBACK VALUE EQUALS THE TOKEN'S DOCUMENTED DEFAULT, transcribed from `05-UI-SPEC.md`
// and, for the tokens this phase inherits, from `04-UI-SPEC.md`. A fallback that disagrees
// with the token is a second palette nobody knows exists: it is invisible wherever the token
// layer is present and it is what a bare page actually renders.
//
// THE VALUES ARE TRANSCRIBED FROM THE DESIGN CONTRACT AND NOT FROM THE STUDIO'S STYLESHEET,
// AND THE TWO DELIBERATELY DISAGREE. The studio is an authoring tool held to a 4.5:1 contrast
// floor, and a widget is learner-facing content held to the 7:1 default this project
// committed to shipping. DO NOT RECONCILE THEM. A tidying pass that copies the studio's
// numbers over these drops every widget's secondary text below the documented requirement, in
// one line that looks like cleanup.
//
// ── THE ONE TOKEN THIS PHASE ADDS ──
//
// `--wn-motion-duration-flip`, documented default `240ms`. It is SEPARATE from
// `--wn-motion-duration` rather than a doubling of it, and the reason is in UI-SPEC's motion
// table: a 180° rotation and a colour fade are not the same perceptual event. At 120ms a
// half-turn reads as a jump cut — the learner sees the front, then the back, and never sees
// that one became the other, which is the entire information the animation carries. Its
// fallback is declared here so that the reduced-motion path has ONE value to zero
// rather than a multiplier to reason about, and so that a platform can flatten the flip
// without flattening every fade.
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
// NO BORDER RADIUS ANYWHERE IN THIS FILE, AND THE ABSENCE IS DELIBERATE RATHER THAN AN
// OVERSIGHT. No radius token exists in this system, and a card is the single most tempting
// place in the entire project to invent one — "cards have rounded corners" is a thing
// everybody knows. Inventing it here would put a hardcoded value into a widget whose whole
// stylesheet is otherwise token-referenced, and the next widget would copy it. If a radius is
// wanted, it is a token with a documented default and a UI-SPEC entry, not a number in a
// stylesheet.
//
// LAYOUT: logical properties only, no fixed block sizes anywhere. The widget fills its
// container's inline size and imposes no maximum of its own (`L-1`) — the viewer owns page
// width and the widget owns none of it. In this widget the temptation to set one is strong,
// because a "card" invites a fixed width. Refuse it.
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
 * The card: the rotation container, the two faces, and the one token this phase adds.
 *
 * THE DEFAULT IS DECLARED AS A FALLBACK AT THE POINT OF USE AND NOWHERE ELSE, which is the
 * convention this whole file follows and is also the only correct way to write it. The
 * tempting alternative — `--wn-motion-duration-flip: var(--wn-motion-duration-flip, 240ms)`
 * on the root — is a custom property referencing itself, which the CSS Variables cycle rule
 * makes invalid at computed-value time. It does not fall back to 240ms; it resolves to
 * guaranteed-invalid and the transition is dropped entirely, silently, on every page
 * including one with a perfectly good token layer.
 *
 * `transform` ON THIS ELEMENT AND NO OTHER (UI-SPEC W-6). Phase 4's rule was that no element
 * animates a transform at all; this is the single stated exception in the project, it is
 * `rotateY` only, and it does not generalise to a future widget by precedent. Every element
 * the MCQ named — buttons, fills, rails, rings — keeps the Phase 4 rule verbatim.
 *
 * ── THE GEOMETRY, AND THE FOUR THINGS THAT FORCE IT (UI-SPEC G-1, L-5, L-7, Pitfall 9) ──
 *
 * 1. THE TWO FACES ARE GRID-STACKED IN ONE CELL, NOT ABSOLUTELY POSITIONED. The usual flip
 *    card takes one face out of flow, which means the container has no height of its own and
 *    a fixed one has to be invented — and `L-5` forbids a fixed card block size outright,
 *    because a locale whose text runs longer then clips. Both faces at `grid-area: 1 / 1`
 *    keeps them stacked AND in flow, so the card's block size is the taller of the two at all
 *    times. The face swap therefore moves nothing: the flip control does not jump mid-flip,
 *    which is what E1's held-out long-text check is looking for.
 * 2. THE PERSPECTIVE IS ON THE PARENT AND IS A LITERAL. `G-1` places it on `.deck`, and the
 *    contract is explicit that it is geometry rather than theme — a platform re-theming the
 *    widget has no business changing the camera distance, and a token would need a `var()`
 *    fallback under W-2 for a value nobody will ever override. Its consequence is worth
 *    stating: `perspective-origin` defaults to the centre of `.deck`, which sits a little
 *    below the card because the control and the navigation row are beneath it, so the
 *    vanishing point reads as the card being slightly below eye level. That is deliberate.
 *    If it ever needs to be exactly card-centred, the change is to move the perspective into
 *    the card's own `transform` — not to add a wrapper element, which would change the tree
 *    `G-1` fixes and which the flip announcement and the flip tests both read.
 * 3. BOTH FACES CARRY A HIDDEN BACKFACE **AND** AN EXPLICIT TRANSFORM, INCLUDING THE FRONT,
 *    WHOSE TRANSFORM IS A ZERO ROTATION. One engine does not treat an untransformed child of
 *    a `preserve-3d` element as participating in the 3D rendering context while two others
 *    do, so the front face would drop out of the context and be painted through the back.
 *    The explicit `rotateY(0deg)` is what includes it. The container is DELIBERATELY NOT
 *    given a hidden backface even though the usual write-up of this workaround says to: the
 *    container is the element being rotated, so hiding its own backface hides it — and on
 *    some engines its subtree with it — at exactly 90°, which turns the flip into a blank.
 *    **NONE OF THIS IS ASSERTABLE BY ANY AUTOMATED CHECK THIS PHASE HAS**, so this comment is
 *    the only place the reasoning lives besides the manual verification list. RESEARCH
 *    records it as assumption A3 — a consensus workaround, not a measurement.
 * 4. THE CONTAINER IS NEVER CLIPPED (`L-7`). Clipping it defeats the rotation on some engines
 *    and silently degrades the flip to a cut — the widget still looks like it works, and the
 *    thing it stops doing is the thing it exists to do. If a stacking problem ever appears,
 *    fix the stacking context. `test/token-fallbacks.test.js` scans for the declaration by
 *    name and has been seen to catch it.
 *
 * ── THE REDUCED-MOTION PATH: THE ANIMATION GOES AND THE FLIP STAYS (`A-18`) ──
 *
 * `.card--static` is applied when the flip's resolved duration is zero, which is what the
 * host's pushed reduced-motion preference produces — `index.js` writes
 * `--wn-motion-duration-flip: 0ms` into this widget's own root, and `flip.js` reads that same
 * resolved value to decide both the timer and this class. ONE NUMBER, TWO CONSUMERS: the
 * timing and the geometry cannot disagree because neither of them owns a second copy.
 *
 * Under it the rotation is **not applied at all** rather than applied over zero duration,
 * because a zero-duration rotation still produces a repaint at a transformed position on some
 * engines. The faces then have no 3D context to hide each other in, so the face that is not
 * showing is hidden by `visibility` instead — keyed on `inert`, which is the attribute the
 * element already sets on it and which the browser tests assert as an ATTRIBUTE rather than as a
 * property precisely because things like this rule read it. `visibility: hidden` still
 * reserves its grid cell, so the card does not change size between the two paths.
 *
 * The static selectors are written at a higher specificity than `.card--flipped` on purpose,
 * so the static rule wins WHEREVER THE FRAGMENTS ARE CONCATENATED. A pair of single-class
 * selectors would be decided by source order, and source order here is the order of four
 * template literals in an export at the bottom of the file — a thing somebody will reorder
 * while tidying, changing a behaviour nothing near it mentions.
 *
 * NO PREFERENCE MEDIA QUERY IS INVOLVED IN ANY OF THIS, and that absence is the requirement
 * rather than an implementation detail. See this file's header.
 */
const CARD = css`
  .card {
    display: grid;
    transform-style: preserve-3d;
    transition: transform var(--wn-motion-duration-flip, 240ms) linear;
  }

  .card--flipped {
    transform: rotateY(180deg);
  }

  .card.card--static {
    transform: none;
  }

  .card.card--static .face {
    transform: none;
  }

  .card.card--static .face[inert] {
    visibility: hidden;
  }

  .face {
    grid-area: 1 / 1;
    min-inline-size: 0;
    padding: var(--wn-space-md, 16px);
    border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
    overflow-wrap: anywhere;
  }

  .face--front {
    background-color: var(--wn-surface, #ffffff);
    backface-visibility: hidden;
    transform: rotateY(0deg);
  }

  .face--back {
    background-color: var(--wn-surface-panel, #f1f3f5);
    backface-visibility: hidden;
    transform: rotateY(180deg);
  }

  .face-label {
    margin-block: 0 var(--wn-space-xs, 4px);
    font-size: var(--wn-font-size-label, 14px);
    font-weight: var(--wn-font-weight-label, 600);
    line-height: var(--wn-line-height-label, 1.5);
    color: var(--wn-fg-muted-strong, #424a57);
  }

  .face-content > :first-child {
    margin-block-start: 0;
  }

  .face-content > :last-child {
    margin-block-end: 0;
  }

  .card-image {
    display: block;
    max-inline-size: 100%;
    block-size: auto;
    margin-block-end: var(--wn-space-sm, 8px);
  }

  .image-unavailable {
    margin-block: 0 var(--wn-space-sm, 8px);
    font-size: var(--wn-font-size-label, 14px);
    font-weight: var(--wn-font-weight-regular, 400);
    line-height: var(--wn-line-height-label, 1.5);
    color: var(--wn-fg-muted-strong, #424a57);
  }

  .wn-md__pre {
    max-inline-size: 100%;
    overflow-x: auto;
    padding: var(--wn-space-sm, 8px);
    background-color: var(--wn-surface-panel, #f1f3f5);
  }
`;

/**
 * The deck's single column, and the position indicator that does not turn with the card.
 *
 * ONE COLUMN, NO MAXIMUM INLINE SIZE OF THE WIDGET'S OWN (`L-1`). The viewer owns page width
 * and the widget owns none of it. In this widget the temptation to set one is at its
 * strongest, because a "card" invites a fixed width and a centred column looks composed in a
 * screenshot — and then fights every container it is ever placed in. Refuse it.
 *
 * THE POSITION INDICATOR IS OUTSIDE THE ROTATION CONTAINER (`N-5`) and reads `Card {n} of
 * {total}` on both faces at all times. It is the Label role in the muted-strong colour, which
 * at 14px is not WCAG "large text" and therefore takes the full 7:1 floor — met at 8.94:1 on
 * the surface. **It is not accent.** "All the widget's own chrome is accent" is the failure
 * the reserved-for list exists to prevent, and this is the first place it would arrive.
 *
 * The perspective lives here (see `CARD` above for why, and for what its origin does).
 */
const DECK = css`
  .deck {
    display: block;
    perspective: 800px;
  }

  .position {
    margin-block: 0 var(--wn-space-sm, 8px);
    font-size: var(--wn-font-size-label, 14px);
    font-weight: var(--wn-font-weight-label, 600);
    line-height: var(--wn-line-height-label, 1.5);
    color: var(--wn-fg-muted-strong, #424a57);
    overflow-wrap: anywhere;
  }
`;

/**
 * The three controls: one flip, and two neutral navigation buttons.
 *
 * THE ACCENT IS RESERVED FOR EXACTLY TWO THINGS IN THIS WIDGET and the list is closed: the
 * flip control's fill, and the focus ring. The card boundary is not accent, the face label is
 * not accent, the position indicator is not accent, and **Previous and Next are not accent** —
 * they are transparent fill, an ordinary boundary and ordinary text. The MCQ's list had four
 * entries; this widget has no selection state and no correctness state, so two of them have no
 * referent here and are NOT reassigned to something else. A coloured Next button, added the
 * first time somebody decides forward motion deserves emphasis, is what this paragraph is for.
 *
 * THE FOCUS RING'S OFFSET IS LOAD-BEARING RATHER THAN DECORATIVE. On the accent-filled flip
 * control the ring clears the 3:1 non-text floor only because the 2px gap exposes the surface
 * behind it. Removing the offset to "tighten" the ring puts an accent ring on an accent fill.
 *
 * ONLY THE FOUR PERMITTED PROPERTIES TRANSITION HERE (`A-15`), at the ORDINARY duration — the
 * flip duration belongs to the rotation alone. Same timing function as the MCQ, so the system
 * has one easing rather than two.
 *
 * ── THE DIMMED BOUNDARY STATE, AND THE ONE CONTRAST MEASUREMENT THIS PHASE ADDS ──
 *
 * At the ends of the deck, Previous and Next take `aria-disabled` and STAY FOCUSABLE (`N-3`).
 * They are dimmed by `opacity` rather than by substituting a lighter colour, because opacity
 * keeps the boundary and the label in a fixed relationship and needs no new token.
 *
 * `N-4` requires the composited value to be computed rather than assumed, so it was, against
 * `--wn-surface`:
 *
 *   | Opacity | Label on surface | Boundary on surface | Verdict                       |
 *   |--------:|-----------------:|--------------------:|-------------------------------|
 *   |    0.60 |          4.62:1  |             2.24:1  | fails both floors             |
 *   |    0.75 |          7.78:1  |             2.87:1  | label passes, boundary fails  |
 *   |    0.80 |        **9.33:1**|          **3.13:1** | **shipped**                   |
 *
 *   The 7:1 text floor and the 3:1 non-text floor are the documented requirements, and the
 *   BOUNDARY is what rules out the value that looks properly dimmed. WCAG 1.4.11 would exempt an
 *   inactive component's boundary outright; this project does not take the exemption, because
 *   the control is still in the tab order and a learner can still focus it. 0.8 is a subtle
 *   dim, and that is acceptable precisely because the state is already carried by
 *   `aria-disabled` and by the position indicator reading `Card 20 of 20` — the opacity is a
 *   supplementary signal, not the signal.
 *
 * THE NAVIGATION ROW WRAPS RATHER THAN SHRINKING (`L-2`). The flex basis is a literal for the
 * same reason the perspective is: it is the inline size below which two localized labels stop
 * fitting side by side, which is geometry rather than theme. Below it each control takes the
 * full inline size on its own line — which is what a 320px viewport gets, with no media query
 * anywhere and therefore nothing that behaves differently inside an embedded frame.
 */
const CONTROLS = css`
  .flip,
  .previous,
  .next {
    min-block-size: var(--wn-target-min, 44px);
    padding-block: var(--wn-space-sm, 8px);
    padding-inline: var(--wn-space-md, 16px);
    font-family: inherit;
    font-size: var(--wn-font-size-body, 16px);
    font-weight: var(--wn-font-weight-body, 400);
    line-height: var(--wn-line-height-body, 1.5);
    text-align: center;
    overflow-wrap: anywhere;
    cursor: pointer;
    transition:
      opacity var(--wn-motion-duration, 120ms) linear,
      background-color var(--wn-motion-duration, 120ms) linear,
      border-color var(--wn-motion-duration, 120ms) linear,
      outline-color var(--wn-motion-duration, 120ms) linear;
  }

  .flip:focus-visible,
  .previous:focus-visible,
  .next:focus-visible {
    outline: var(--wn-focus-ring-width, 2px) solid var(--wn-accent, #154a9e);
    outline-offset: var(--wn-focus-ring-offset, 2px);
  }

  .flip {
    display: block;
    inline-size: 100%;
    margin-block-start: var(--wn-space-lg, 24px);
    color: var(--wn-on-accent, #ffffff);
    background-color: var(--wn-accent, #154a9e);
    border: var(--wn-border-width, 1px) solid var(--wn-accent, #154a9e);
  }

  .nav {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wn-space-sm, 8px);
    margin-block-start: var(--wn-space-xl, 32px);
  }

  .previous,
  .next {
    flex: 1 1 10rem;
    color: var(--wn-fg, #16191d);
    background-color: transparent;
    border: var(--wn-border-width, 1px) solid var(--wn-border, #6f7784);
  }

  .previous[aria-disabled='true'],
  .next[aria-disabled='true'] {
    opacity: 0.8;
    cursor: default;
  }
`;

/**
 * The two states that replace the deck, and the muted treatment for an unresolved catalog key.
 *
 * BOTH NOTICES REPLACE THE ENTIRE DECK RATHER THAN SITTING BESIDE IT (UI-SPEC L-0). The
 * widget has exactly one visual anchor, and these two states are the only things permitted to
 * displace it. A notice rendered alongside an empty card frame would be two anchors and a
 * learner reading a card that is not there.
 *
 * The danger treatment is the inline-start rail plus the tint, which is the same chrome the
 * MCQ's notices and the studio's invalid fields carry — a learner who has seen one recognises
 * the other, and a single treatment is one thing to keep at contrast rather than three.
 *
 * A missing key renders THE KEY ITSELF, visibly, in the muted-strong colour — never blank and
 * never a hardcoded English fallback. A raw key on screen is searchable and obviously wrong;
 * a blank notice reads as a design decision.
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
  ${DECK}
  ${CARD}
  ${CONTROLS}
  ${NOTICE}
`;
