// The W-2 enforcement for the Ordering, plus the five absences this widget's stylesheet is
// required to have, the two presences its whole layout rests on, and the ledger of what it
// renders with no rule at all.
//
// WHY THIS IS A TEST RATHER THAN A PARAGRAPH. A constraint enforced by a sentence in a document
// is a convention, and every rule below fails SILENTLY on the deployment nobody is watching. A
// widget on a genuinely bare page has no token layer, so `var(--wn-fg)` with nothing behind it
// resolves to the initial value and the text collapses at the same moment the background does —
// and every test that happens to have the viewer loaded still passes. This file is the
// transcribed counterpart of `widgets/short-answer/test/token-fallbacks.test.js`, including its
// comment-stripping idiom and its anti-vacuity block.
//
// THE EXPECTED VALUES ARE TRANSCRIBED FROM THE DESIGN CONTRACT AND ARE NOT DERIVED FROM THE FILE
// UNDER TEST. The contract is the design contract written for the first widget, the MCQ; every
// later widget inherits its tokens and adds none. Every number below was read out of that
// document's own tables during this plan,
// including the ones that turned out to match a sibling's file. A list read out of its subject is
// satisfied by any subject; transcribing means deleting a declaration fails here, and changing a
// fallback to a value the contract does not carry fails here too.
//
// ── THE ABSENCES, AND WHY EACH ONE IS CHECKED HERE RATHER THAN REVIEWED ──
//
// The first three are THIS WIDGET'S OWN and are the reason `src/styles.css` was a plan of its own.
// A reorderable list is the first widget in this line whose PRIMARY OPERATION has a visual
// affordance, so it is the first one where a styling decision can remove a learner's ability to
// answer the question at all.
//
//   1. **THE MOVE CONTROLS ARE VISIBLE, NOT REVEALED.** No rule anywhere changes a `display`, a
//      `visibility` or an `opacity` on hover or on focus. A control that appears on hover DOES
//      NOT EXIST for a learner using a touch screen, a switch, a keyboard, or any pointer that
//      does not hover — and "does not exist" is literal, because there is no state in which it is
//      on the page for them. A control that appears only on focus does not exist for anybody who
//      has not already worked out that focusing a row is what reveals the way to move it. This is
//      the entry that can make the widget unanswerable, and it is the one a design pass adds.
//   2. **NO MOTION CONVEYS THE MOVE** (`A-15`, `A-17`). No `transform`, no `animation`, no
//      `@keyframes`, and only the four permitted properties transition. An animated reorder is
//      the obvious thing to build and cannot be built safely here: `A11Y-012` forbids the widget
//      reading the reduced-motion preference from its own environment, so a widget that animated
//      a reorder would be animating for a learner it has not yet been told about. It is also
//      unnecessary — focus stays on the moved item and the host announces the new position — so a
//      transition conveying the move would be the one piece of motion in this line that a learner
//      who saw none of it would miss.
//   3. **NO CONTROL IS DISABLED AT THE END OF THE LIST.** No `:disabled` and no `[disabled]`
//      selector. The obvious rendering — grey out "move earlier" on the first row — is the one
//      that must not be built, for two compounding reasons: a disabled control leaves the tab
//      order, so a keyboard learner cannot reach it to find out why nothing happens; and it
//      answers nothing when activated, which is the silence `A11Y-015`'s rationale rejects. The
//      module refuses and announces instead, which a learner can hear.
//
// The rest are the sibling widgets' with this widget's own case attached.
//
//   4. NO PREFERENCE MEDIA QUERY (`A11Y-012`, UI-SPEC A-18). A widget determining reduced motion
//      by reading its own environment is a conformance violation that works PERFECTLY IN A MANUAL
//      TEST — the reviewer's own machine answers the query and the rendering does the right thing
//      in front of them. In an embedded deployment the widget's environment is not the learner's:
//      a list inside an LMS frame would be reading the LMS's chrome, not the person arranging it.
//   5. NO BORDER RADIUS, BECAUSE NO RADIUS TOKEN EXISTS. Measured against `04-UI-SPEC.md`:
//      § Spacing Scale enumerates the widths exempt from the multiple-of-four rule and a radius is
//      not among them; § Color and § Typography name none either. A rounded corner here would be a
//      hardcoded number inside a stylesheet that is otherwise entirely token-referenced.
//   6. **NO TRUNCATION OF AN ITEM LABEL, IN ANY SPELLING, AND ON THIS WIDGET THAT IS THE
//      SHARPEST VERSION OF THE RULE IN THE LINE.** A truncated label is not a shortened view of
//      the thing being ordered — IT IS A DIFFERENT ITEM. "Boil the water for three minutes" and
//      "Boil the water for thirty minutes" clip to the same string, and a learner who arranges the
//      clipped list has arranged a sequence nobody published, with nothing downstream — not the
//      telemetry, not the score, not the report — able to say so.
//   7. NO CLIPPED OVERFLOW AND NO INNER SCROLL CONTAINER. The clip is entry 6 by another
//      spelling. The scroller is this widget's own: a list of a dozen items is a longer page, not
//      a scroller, because a scroller hides part of the arrangement behind a gesture — truncation
//      wearing a scrollbar — and it hides it from the learner trying to see the whole order at
//      once, which is the entire task. `overflow-x` is exempt and the exemption is measured: the
//      Markdown renderer's preformatted block pairs it with `max-inline-size: 100%`, which is the
//      declaration that stops a wide code block blowing out the layout.
//   8. NO FIXED BLOCK SIZE AND NO MAXIMUM INLINE SIZE OF THE WIDGET'S OWN (`L-1`). The viewer
//      owns page width and the widget owns none of it.
//   9. **COLOUR IS NEVER THE ONLY SIGNAL, AND THE SIGNAL HERE IS POSITION — SO THE POSITION IS
//      NOT GENERATED BY CSS.** No `content:` with a `counter()`. A CSS-generated number is
//      invisible to a screen reader in several engines and unselectable everywhere, and it is the
//      one signal that survives with all colour removed. The element renders it as text.
//
// ── AND TWO PRESENCES, WHICH ARE THIS FILE'S OWN ──
//
//   THE ITEM LABEL WRAPS RATHER THAN CLIPPING, and the row GROWS rather than capping. These are
//   the rules whose failure is an ABSENCE of a declaration, so no prohibition scan can express
//   them and they need their own cases.
//
//     `.item-label { overflow-wrap: anywhere }` — a long unbroken run breaks rather than
//     overflowing. This is what makes absence 7 sustainable: without it, the first long compound
//     an author writes forces a horizontal blowout, and the next person to look at the layout
//     adds `overflow: hidden` and cuts the item off. Prohibiting the clip without supplying the
//     wrap is prohibiting the symptom.
//
//     `.item { min-block-size: var(--wn-target-min, 44px) }` — a FLOOR and not a size. A floor
//     grows with its content; a fixed size clips it. The 44px is adopted with the contract's own
//     honesty attached: WCAG 2.1 puts 44×44 at AAA (2.5.5) and the AA tier this project gates
//     procurement on does not require it, so a conformance claim must never present it as an AA
//     obligation met.
//
// ── THE LEDGER: WHAT THE ELEMENT RENDERS WITH NO RULE AT ALL ──
//
// **THIS IS THE HOLE RECORDED EARLIER AND EXPECTED NOTHING TO CATCH, AND IT IS CLOSED HERE
// RATHER THAN LEFT.** The note read: "nothing currently scheduled will notice — the
// `token-fallbacks.test.js` check checks that custom-property references carry fallbacks, and an absent
// rule has no references." That is exactly right about the check as inherited, and it is a real
// gap in the structural contract: a class the element renders can have no declaration whatsoever
// and every scan in this battery stays green, because every scan reads what IS there.
//
// `src/styles.css` is not this plan's file and is not edited. What is added is the LEDGER: the
// classes the element renders are compared against the classes the stylesheet declares, and the
// difference is asserted to be exactly the two names whose debt `src/index.js` records — `.submit`
// and `.recorded`. A THIRD unstyled class now fails here. So does the SECOND one disappearing,
// which is the point rather than an inconvenience: when a plan that owns `src/styles.css` pays the
// debt, this case goes red at the moment somebody is already editing the stylesheet, and updating
// the ledger is a one-line edit made with the reason in front of them. An exception list that
// silently kept accepting `submit` after a rule existed would be a stale exemption, which is the
// same defect one layer up.
//
// ANTI-VACUITY IS THE POINT OF THE SECOND DESCRIBE BLOCK AND IT IS NOT OPTIONAL. Every positive
// assertion here has the form "the checker found no violations", which is exactly the sentence a
// checker that never finds anything satisfies forever. So the checker is run against manufactured
// defects — including several built by damaging the REAL stylesheet rather than a fragment,
// because a checker can be correct on a five-line fragment and still miss the same defect at the
// bottom of a four-hundred-line file — and is asserted to report each one by name.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { UI_CSS } from '@webnubs/widget-base/ui';

const HERE = dirname(fileURLToPath(import.meta.url));
const STYLES = resolve(HERE, '../src/styles.css');
const ELEMENT = resolve(HERE, '../src/index.js');

/** This widget's own stylesheet alone, for the cases that damage a position in it. */
const OWN_SOURCE = readFileSync(STYLES, 'utf8');
// The widget's own stylesheet and widget-base's shared UI sheet, which it adopts: together they
// are every rule the widget renders with, so the token contract is asserted over both.
const source = `${readFileSync(STYLES, 'utf8')}\n${UI_CSS}`;

/**
 * Every token this contract documents, with its documented default.
 *
 * TRANSCRIBED FROM `04-UI-SPEC.md`. Every value here was read out of the contract's tables —
 * § Spacing Scale and its exceptions, § Typography's two font stacks and four roles, § Color's
 * 60/30/10 table and its foreground table, and `A-15`'s motion duration — and not out of
 * `src/styles.css`; a test that read its expectation from the file under test would assert only
 * that the file equals itself.
 *
 * THE TABLE IS WIDER THAN WHAT THIS WIDGET REFERENCES, AND THE WIDTH IS THE POINT. It is the set
 * of names a widget MAY reference, so a reference to anything outside it is reported as an
 * unknown token — which is both how a typo survives and how the studio's weaker secondary-text
 * token gets pulled into a widget.
 *
 * THREE VALUES HERE DELIBERATELY DISAGREE WITH `packages/studio-editor/src/tokens.css` — the
 * secondary text colour, the accent and the destructive colour are all darker in a widget than in
 * the studio, because the studio is an authoring tool held to a 4.5:1 floor and a widget is
 * learner-facing content held to the 7:1 default this project ships. Copying the studio's numbers
 * over these is the "cleanup" that drops every widget below the documented requirement.
 *
 * `--wn-fg-muted` IS ABSENT FROM THIS TABLE ON PURPOSE, exactly as it is from every analog's. It
 * is the studio's weaker token (`#545c69`, measured 6.75:1 / 6.07:1 / 5.69:1) and a widget must
 * not reference it; its absence is what makes a reference to it a reported violation rather than
 * a silently accepted one.
 *
 * `--wn-motion-duration-flip` IS ALSO ABSENT, on the Rating's reasoning transferred without
 * change: it is the one token `05-UI-SPEC.md` adds, for a 180° rotation this widget does not
 * have. Carrying it here would make a reorder list referencing a flip duration a legal reference,
 * and it is not one — this widget's whole third absence is that no motion conveys the move.
 *
 * @type {Readonly<Record<string, string>>}
 */
const TOKEN_DEFAULTS = Object.freeze({
  // Spacing scale.
  '--wn-space-xs': '4px',
  '--wn-space-sm': '8px',
  '--wn-space-md': '16px',
  '--wn-space-lg': '24px',
  '--wn-space-xl': '32px',
  '--wn-space-2xl': '48px',
  '--wn-space-3xl': '64px',
  // Spacing exceptions: a target minimum, and widths that are not spacing.
  '--wn-target-min': '44px',
  '--wn-border-width': '1px',
  '--wn-border-width-strong': '2px',
  '--wn-focus-ring-width': '2px',
  '--wn-focus-ring-offset': '2px',
  '--wn-invalid-rail-width': '3px',
  // Typography.
  '--wn-font-sans':
    "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  '--wn-font-mono': "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace",
  '--wn-font-size-body': '16px',
  '--wn-line-height-body': '1.5',
  '--wn-font-weight-body': '400',
  '--wn-font-size-label': '14px',
  '--wn-line-height-label': '1.5',
  '--wn-font-weight-label': '600',
  '--wn-font-weight-regular': '400',
  '--wn-font-size-heading': '20px',
  '--wn-line-height-heading': '1.2',
  '--wn-font-weight-heading': '600',
  '--wn-font-size-display': '28px',
  '--wn-line-height-display': '1.2',
  // Colour.
  '--wn-surface': '#ffffff',
  '--wn-surface-panel': '#f1f3f5',
  '--wn-surface-sunken': '#e9ecef',
  '--wn-accent': '#154a9e',
  '--wn-danger': '#8f1e18',
  '--wn-fg': '#16191d',
  '--wn-fg-muted-strong': '#424a57',
  '--wn-border': '#6f7784',
  '--wn-border-subtle': '#c4cad2',
  '--wn-accent-tint': '#eaf1fb',
  '--wn-danger-tint': '#fcecea',
  '--wn-on-accent': '#ffffff',
  '--wn-on-danger': '#ffffff',
  // Motion.
  '--wn-motion-duration': '120ms',
  '--wn-radius': '8px',
  '--wn-success': '#17552a',
  '--wn-success-tint': '#e9f4ec',
});

/**
 * The tokens the Ordering's styles are required to reference.
 *
 * ASSERTED AS A SET RATHER THAN AS A COUNT, which is what makes this fail in both directions: a
 * token disappearing from the stylesheet is as much a defect as a token appearing with a bad
 * fallback, and a count is satisfied by one of each.
 *
 * ── THE TWO DIFFERENCES FROM THE SHORT ANSWER'S LIST, AND WHY EACH IS A DECISION ──
 *
 *   `--wn-space-xs` IS HERE AND IS NOT IN THE SHORT ANSWER'S. That widget's smallest gap is `sm`
 *   and its list says so. This one has a genuine four-pixel gap: the two move controls inside a
 *   row sit `xs` apart, which is the tightest pair in the widget and the one place where a wider
 *   gap would push the row's controls apart without buying anything.
 *
 *   `--wn-on-accent` IS NOT HERE AND IS IN THE SHORT ANSWER'S. That token is for text on an
 *   accent FILL, and its list carries it because the submit button there is filled. THIS WIDGET
 *   HAS NO ACCENT-FILLED CONTROL AT ALL — the accent list is closed at the focus ring, which
 *   `src/styles.css` states in terms — and its submit control has no rule in the stylesheet
 *   whatever. See the ledger at the bottom of this file's header.
 *
 * THIRTEEN DOCUMENTED TOKENS ARE DELIBERATELY NOT IN THIS LIST, each for a reason:
 *
 *   `--wn-border-subtle`   — at 1.65:1 it fails outright as a control boundary, and EVERY ROW
 *                            HERE IS A CONTROL. The contract is explicit that the subtle token is
 *                            for decorative dividers only.
 *   `--wn-border-width-strong` — applied by `index.js` as a pushed-preference declaration under
 *                            `A-19`, not by this stylesheet. The sheet reads `--wn-border-width`
 *                            and the preference re-points it, which is what keeps one code path
 *                            for both.
 *   `--wn-accent-tint`     — the accent is reserved here for the focus ring and nothing else, and
 *                            a ring is not a tint. A tinted "just moved" row would additionally be
 *                            a colour-only signal with a time limit.
 *   `--wn-on-accent`, `--wn-on-danger` — no filled control of either kind exists. A notice is a
 *                            tinted panel with a rail, not a button.
 *   `--wn-surface-sunken`  — the studio's nested repeat-item surface, and the MCQ's disabled row.
 *                            Nothing here is disabled, which is absence 3.
 *   `--wn-font-mono`       — nothing here renders code except through the Markdown renderer's own
 *                            class-prefixed treatment, which brings its own.
 *   `--wn-line-height-label`, `--wn-font-weight-regular` — inherited from the body role rather
 *                            than restated; a restatement would be a second place for one value.
 *   `--wn-space-2xl`, `--wn-space-3xl`, `--wn-font-size-display`, `--wn-line-height-display` —
 *                            nothing in a reorder list is display-sized or that far apart.
 *
 * @type {ReadonlyArray<string>}
 */
const REQUIRED_REFERENCES = Object.freeze([
  '--wn-accent',
  '--wn-accent-tint',
  '--wn-border',
  '--wn-border-subtle',
  '--wn-border-width',
  '--wn-danger',
  '--wn-danger-tint',
  '--wn-fg',
  '--wn-fg-muted-strong',
  '--wn-focus-ring-offset',
  '--wn-focus-ring-width',
  '--wn-font-sans',
  '--wn-font-size-body',
  '--wn-font-size-heading',
  '--wn-font-size-label',
  '--wn-font-weight-body',
  '--wn-font-weight-heading',
  '--wn-font-weight-label',
  '--wn-invalid-rail-width',
  '--wn-line-height-body',
  '--wn-line-height-heading',
  '--wn-motion-duration',
  '--wn-on-accent',
  '--wn-radius',
  '--wn-space-lg',
  '--wn-space-md',
  '--wn-space-sm',
  '--wn-space-xs',
  '--wn-success',
  '--wn-success-tint',
  '--wn-surface',
  '--wn-surface-panel',
  '--wn-target-min',
]);

/**
 * The four properties `A-15` permits to transition, anywhere in this phase.
 *
 * NAMED AS A CLOSED SET RATHER THAN AS A BAN ON `transform`, because the ban and the permission
 * are two different claims and only the second one catches a `transition: inline-size` — which is
 * a layout animation with no `transform` in it, and exactly what somebody writes when they want
 * a row to slide.
 *
 * @type {ReadonlyArray<string>}
 */
const TRANSITIONABLE = Object.freeze([
  'opacity',
  'background-color',
  'border-color',
  'outline-color',
]);

/**
 * The two classes the element renders for which `src/styles.css` declares no rule at all.
 *
 * THIS IS A DEBT LEDGER AND NOT A PERMISSION. `src/styles.css` landed one plan before the element
 * and closed its accent list at "the focus ring, and nothing else in this widget", written for a
 * widget with no commit action. The element then acquired one, because `TELEMETRY-013` needs a
 * moment at which the result of record is final and a reorder has no such moment of its own. So
 * `.submit` and `.recorded` render with no declaration: both are native, both are in the
 * platform's tab order, both carry a published part name a host can reach with `::part`, and
 * neither has this design system's chrome.
 *
 * `src/index.js` records the debt in its own header and refuses the obvious shortcut — giving the
 * submit control the `.move` class — on the ground that a control whose class says it is a move
 * control is a lie the next reader of the stylesheet has to unpick, and it would take the 44px
 * sizing meant for the smallest targets on the page.
 *
 * WHY THE LIST IS ASSERTED EXACTLY RATHER THAN AS A CEILING. A third unstyled class must fail,
 * which is the hole this closes. And the debt being PAID must also fail, so that whoever adds a
 * `.submit` rule is told to delete the name from this list while they are already in the
 * stylesheet with the reason in front of them. A ledger that goes on excusing a name after the
 * excuse expires is a stale exemption, which is the same defect one layer up.
 *
 * @type {ReadonlyArray<string>}
 */
const UNSTYLED_BY_DEBT = Object.freeze(['recorded', 'submit']);

/**
 * Remove comments, so every scan below reads DECLARATIONS rather than the prose that argues for
 * them.
 *
 * THIS IS NOT `./strip-comments.js`, AND THE DIFFERENCE IS DELIBERATE RATHER THAN AN OVERSIGHT.
 * Two things differ, and both matter for a stylesheet. Each comment is replaced with a SPACE
 * rather than with nothing, so removing one cannot weld two declarations into a token that was
 * never written. And a line comment is matched only where one STARTS A LINE, because `//` is not
 * a comment inside a `url()` and a general rule would eat the rest of the line. Pointing this
 * file at the shared stripper would be a consolidation that changes what it measures; the note is
 * in `./strip-comments.js` as well, at the other end.
 *
 * The same stripper serves both languages: a CSS comment and a JavaScript block comment are the
 * same syntax, and this stylesheet is a plain CSS file whose own comments document
 * its own rules at length. The naive version of this scan was once found reporting a file as
 * violating the rules it explains, and in a repository whose files argue for their own
 * constraints that is wrong in general rather than once. `src/styles.css` is 431 lines of which
 * roughly 140 are declarations.
 *
 * @param {string} text
 * @returns {string}
 */
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^[ \t]*\/\/.*$/gm, ' ');
}

/**
 * Collapse whitespace so a multi-line fallback compares equal to the single-line default the
 * contract tabulates. The font stack is the only fallback long enough to wrap, and it DOES wrap
 * in this stylesheet — a comparison that failed on the wrapping would be a comparison about the
 * formatter.
 *
 * @param {string} value
 * @returns {string}
 */
const normalise = (value) => value.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Every custom-property reference in a stylesheet, and every way one can be wrong.
 *
 *   `missing-fallback` — the `STANDALONE-005` violation itself.
 *   `disagrees`        — a fallback that is not the token's documented default. The subtler one:
 *                        invisible wherever the token layer is present, and exactly what a bare
 *                        page renders.
 *   `unknown-token`    — a reference to a name this contract does not document, which is both how
 *                        a typo survives and how the studio's weaker secondary-text token gets
 *                        pulled into a widget.
 *
 * The regex takes the fallback as everything up to the closing parenthesis, which is correct
 * because this stylesheet contains no nested reference. A nested one would need a balanced
 * reader, and the honest response to one appearing is to write that reader rather than to let
 * this quietly stop matching.
 *
 * @param {string} text A stylesheet, or a fragment of one.
 * @returns {{references: Array<{token: string, fallback: string|null}>,
 *   violations: Array<{token: string, kind: string, found?: string, expected?: string}>}}
 */
function scanTokenReferences(text) {
  const stripped = stripComments(text);
  const references = [];
  const violations = [];

  const pattern = /var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g;
  let match = pattern.exec(stripped);
  while (match !== null) {
    const token = match[1];
    if (token.startsWith('--_')) {
      // A private working value (`--_wn-state` in the shared sheet), never a theme token.
      match = pattern.exec(stripped);
      continue;
    }
    const raw = match[2];
    const fallback = raw === undefined ? null : raw.trim();
    references.push({ token, fallback });

    if (fallback === null || fallback === '') {
      violations.push({ token, kind: 'missing-fallback' });
    } else if (!Object.hasOwn(TOKEN_DEFAULTS, token)) {
      violations.push({ token, kind: 'unknown-token', found: fallback });
    } else if (normalise(fallback) !== normalise(TOKEN_DEFAULTS[token])) {
      violations.push({
        token,
        kind: 'disagrees',
        found: normalise(fallback),
        expected: normalise(TOKEN_DEFAULTS[token]),
      });
    }

    match = pattern.exec(stripped);
  }

  return { references, violations };
}

/**
 * The declarations this stylesheet is required NOT to contain, each with the rule it would
 * violate, so a failure names the requirement rather than a regex.
 *
 * SCANNED OVER COMMENT-STRIPPED SOURCE, which is what lets the module explain each prohibition at
 * length directly above the rule that honours it. A scan over raw source would make the
 * explanation the violation.
 *
 * @type {ReadonlyArray<{rule: string, requirement: string, pattern: RegExp}>}
 */
const PROHIBITED_DECLARATIONS = Object.freeze([
  {
    rule: 'preference-media-query',
    requirement: 'A11Y-012 / UI-SPEC A-18 — the host pushes a preference, the widget never asks',
    pattern: /@media[^{]*\(\s*prefers-[\w-]+/g,
  },
  {
    rule: 'any-media-query',
    requirement: 'UI-SPEC A-18 — no conditional group rule keyed on the environment',
    pattern: /@media\b/g,
  },
  {
    rule: 'border-radius',
    requirement:
      'a radius comes from the --wn-radius token (or is 50%, a circle), never a number in the file',
    pattern: /border(?:-[a-z]+)*-radius\s*:(?![^;]*(?:var\(--wn-radius|\b50%))/g,
  },
  {
    rule: 'text-truncation',
    requirement: 'UI-SPEC L-3 — a truncated item label is a DIFFERENT item, not a shorter one',
    pattern: /(?:text-overflow\s*:|-webkit-line-clamp\s*:)/g,
  },
  {
    rule: 'clipped-label',
    requirement: 'UI-SPEC L-3 — hidden overflow cuts an item’s wording off without saying so',
    pattern: /overflow(?:-inline|-block|-x|-y)?\s*:\s*hidden/g,
  },
  {
    // `overflow-x` IS DELIBERATELY EXEMPT AND THE EXEMPTION IS MEASURED. The Markdown renderer's
    // preformatted block declares `overflow-x: auto` beside `max-inline-size: 100%`, which is the
    // pair that stops a wide code block blowing out the layout — the opposite of hiding the
    // arrangement. What is forbidden is a scroller on the BLOCK axis, which is the one that would
    // put part of the order behind a gesture.
    rule: 'inner-scroll-container',
    requirement: 'UI-SPEC L-1 — a scroller hides part of the arrangement, which is the whole task',
    pattern: /overflow(?:-inline|-block|-y)?\s*:\s*(?:scroll|auto)/g,
  },
  {
    // A MAXIMUM INLINE SIZE EXPRESSED AS A LENGTH, WHICH IS NOT THE SAME THING AS A MAXIMUM
    // INLINE SIZE, AND THE DISTINCTION IS A FALSE POSITIVE THE RATING'S COPY OF THIS RULE
    // PRODUCED ON ITS FIRST RUN. Its first version matched `max-inline-size` at all, and fired on
    // `.wn-md__pre { max-inline-size: 100%; overflow-x: auto; }` — where the declaration means
    // "never exceed your container". That is the OPPOSITE of what `L-1` forbids: `L-1` is about
    // the widget constraining the page, and `100%` constrains the widget to whatever the page
    // gave it. This stylesheet contains that exact rule, so the narrowing is load-bearing here
    // rather than inherited caution.
    rule: 'fixed-max-inline-size',
    requirement: 'UI-SPEC L-1 — the viewer owns page width and this widget owns none of it',
    pattern: /max-(?:inline-size|width)\s*:[^;{}]*\d+(?:px|rem|em|ch|ex|vw|vmin|vmax|pt|cm|mm|in)/g,
  },
  {
    // The leading class excludes `-`, so `min-block-size` (the 44px target FLOOR, which cannot
    // truncate anything) and `line-height` are not matched. A floor grows with its content; a
    // fixed size clips it, and on this widget it would clip a wrapped item label.
    rule: 'fixed-block-size',
    requirement: 'UI-SPEC L-1 — a fixed block size clips a label the moment it wraps',
    pattern: /(?:^|[^-\w])(?:block-size|height)\s*:\s*\d+(?:px|rem|em|vh|vmin|vmax|pt|cm|mm|in)/g,
  },
  {
    rule: 'disabled-control',
    requirement:
      'A11Y-015 — a disabled control leaves the tab order and answers nothing; the module refuses and announces',
    pattern: /:disabled\b|\[disabled\]/g,
  },
  {
    rule: 'css-generated-position',
    requirement:
      'UI-SPEC A-17 — the position is the one signal that survives with all colour removed, so the element renders it as text',
    pattern: /content\s*:[^;{}]*counter\s*\(/g,
  },
  {
    rule: 'move-motion',
    requirement:
      'UI-SPEC A-15 / A-17 — no transform, no keyframes; the reorder is instantaneous and nothing in the motion carries information',
    pattern: /\btransform\s*:|\banimation(?:-[a-z]+)?\s*:|@keyframes\b/g,
  },
]);

/**
 * Report every prohibited declaration found, by rule name.
 *
 * @param {string} text A stylesheet, or a fragment of one.
 * @returns {Array<{rule: string, requirement: string, found: string}>}
 */
function findProhibitedDeclarations(text) {
  const stripped = stripComments(text);
  const findings = [];
  for (const { rule, requirement, pattern } of PROHIBITED_DECLARATIONS) {
    for (const match of stripped.matchAll(pattern)) {
      findings.push({ rule, requirement, found: match[0] });
    }
  }
  return findings;
}

/**
 * Every rule block whose selector is a hover or focus state and whose body changes whether the
 * element can be seen.
 *
 * A SEPARATE FUNCTION RATHER THAN A PATTERN IN THE LIST ABOVE, because the violation is a
 * RELATIONSHIP between a selector and a declaration and not a string. `opacity` is permitted —
 * it is one of the four properties `A-15` allows to transition — and `.move:hover` legitimately
 * changes a background colour. What must not exist is a state selector that decides whether a
 * control is on the page.
 *
 * THE CAPTURED SELECTOR IS TRIMMED BACK TO ITS LAST JAVASCRIPT BOUNDARY, AND THAT IS A DEFECT
 * THE MANUFACTURED CASE BELOW CAUGHT ON ITS FIRST RUN RATHER THAN A PRECAUTION. This stylesheet
 * is a set of tagged templates inside a module, so the text between one rule's closing brace and
 * the next rule's opening brace is not always CSS — it can be `` `; const LIST = css` `` — and a
 * naive capture reports that as part of the selector. The failure it produced was a message
 * naming ```; const HIDE = css`.item:focus-within .item-controls`` instead of the selector,
 * which is the difference between a report a reader acts on and one they have to decode.
 * Backticks and semicolons cannot appear in a CSS selector, so cutting at the last of either is
 * safe for the multi-selector form this sheet genuinely writes.
 *
 * @param {string} text A stylesheet, or a fragment of one.
 * @returns {string[]} The offending selectors, whitespace collapsed.
 */
export function revealedOnInteraction(text) {
  const stripped = stripComments(text);
  return (
    [...stripped.matchAll(/([^{}]+)\{([^}]*)\}/g)]
      .filter(([, selector]) => /:hover|:focus/.test(selector))
      // A tooltip is not a control: widget-base's `.wn-tip::after` shows the printed name of an
      // icon-only control that is always on the page (widget polish, 2026-12-14). The control
      // itself never appears or disappears, which is what this rule is about.
      .filter(
        ([, selector]) =>
          !/^(?:\s*\.wn-tip:(?:hover|focus-visible)::after\s*,?)+$/.test(
            selector.split(/[`;]/).pop() ?? selector,
          ),
      )
      .filter(([, , body]) => /(?:^|[;\s])(?:display|visibility|opacity)\s*:/.test(body))
      .map(([, selector]) => normalise(selector.split(/[`;]/).pop() ?? selector))
  );
}

/**
 * Every property named in a `transition` declaration.
 *
 * `A-15` closes the set at four. A `transition` naming anything else is a layout animation
 * whether or not the word `transform` appears in it, and `transition: inline-size` is what
 * somebody writes when they want a row to slide.
 *
 * @param {string} text A stylesheet, or a fragment of one.
 * @returns {string[]}
 */
export function transitionedProperties(text) {
  const stripped = stripComments(text);
  const found = new Set();
  for (const [, value] of stripped.matchAll(/transition\s*:([^;}]*)/g)) {
    // Custom-property references carry commas inside their own parentheses, so the value is
    // stripped of every `var(…)` before it is split on the comma that separates the layers.
    for (const layer of value.replace(/var\([^()]*\)/g, ' ').split(',')) {
      const [property] = layer.trim().split(/\s+/);
      if (property !== '' && property !== undefined) found.add(property);
    }
  }
  return [...found].sort();
}

/**
 * Every class the element actually renders.
 *
 * BOTH SHAPES, because this element writes both. A static `class="item"` is the common case, and
 * `class="notice-heading ${… ? 'unresolved' : ''}"` is the conditional one — a class applied only
 * when a catalog key fails to resolve, which is a state no ordinary render reaches and exactly
 * the kind a rendered-tree query would miss.
 *
 * Interpolation TOKENS are dropped and interpolated STRING LITERALS are kept, which is the
 * distinction that matters: `${this.foo}` is an expression whose value nothing here can know, and
 * `'unresolved'` is a class name written down.
 *
 * @param {string} code Comment-stripped element source.
 * @returns {string[]}
 */
export function renderedClasses(code) {
  const found = new Set();
  for (const [, value] of code.matchAll(/class="([^"]*)"/g)) {
    for (const token of value.split(/\s+/)) {
      if (/^[a-z][a-z0-9-]*$/.test(token)) found.add(token);
    }
    for (const [, quoted] of value.matchAll(/'([a-z][a-z0-9-]*)'/g)) found.add(quoted);
  }
  return [...found].sort();
}

/**
 * Every class the stylesheet declares a rule for.
 *
 * Read off the SELECTORS of real rule blocks rather than by scanning for dots, so a class named
 * in a comment or inside a property value is not counted as declared. That distinction is the
 * whole point of the ledger: a name that appears in the file and carries no declaration is
 * exactly the state being detected.
 *
 * @param {string} sheet Stylesheet source.
 * @returns {string[]}
 */
export function declaredClasses(sheet) {
  const stripped = stripComments(sheet);
  const found = new Set();
  for (const [, selectors] of stripped.matchAll(/([^{}]+)\{[^}]*\}/g)) {
    for (const [, name] of selectors.matchAll(/\.([a-z][a-z0-9_-]*)/g)) found.add(name);
  }
  return [...found].sort();
}

describe('token-fallbacks', () => {
  const scan = scanTokenReferences(source);

  it('parses rules out of the stylesheet, so an empty or moved file cannot pass vacuously', () => {
    // The stylesheet is a plain CSS file. Count rule bodies in the comment-stripped text and
    // require the selectors of the widget's base region to be present.
    const stripped = stripComments(source);
    expect((stripped.match(/\{/g) ?? []).length).toBeGreaterThan(15);
    for (const selector of [':host', '.root', '.notice']) {
      expect(stripped, selector).toContain(`${selector} {`);
    }
  });

  it('finds custom-property references at all, so an empty result would be a failure', () => {
    // The first thing a broken scan produces is nothing, and nothing satisfies every assertion
    // below. This case is what stops that reading as a pass.
    expect(scan.references.length).toBeGreaterThan(30);
  });

  it('carries a fallback on every reference (W-2, STANDALONE-005)', () => {
    const missing = scan.violations
      .filter((violation) => violation.kind === 'missing-fallback')
      .map((violation) => violation.token);
    expect(missing).toEqual([]);
  });

  it('carries a fallback equal to the token’s documented default', () => {
    const disagreeing = scan.violations.filter((violation) => violation.kind === 'disagrees');
    expect(disagreeing).toEqual([]);
  });

  it('references no token this contract does not document', () => {
    const unknown = scan.violations
      .filter((violation) => violation.kind === 'unknown-token')
      .map((violation) => violation.token);
    expect(unknown).toEqual([]);
  });

  it('references exactly the SET of tokens the contract requires, so a disappearance fails too', () => {
    const referenced = [...new Set(scan.references.map((reference) => reference.token))].sort();
    expect(referenced).toEqual([...REQUIRED_REFERENCES].sort());
  });

  it('gives every repeated reference to one token the same fallback', () => {
    // The failure mode a table-driven check cannot see: a token referenced eight times with seven
    // correct fallbacks and one stale copy passes the per-reference check above only because each
    // reference is judged against the contract rather than against its siblings — so this states
    // the sibling property directly. `--wn-motion-duration` appears four times in the move
    // control's `transition` alone, and `--wn-surface` four times across the sheet.
    const byToken = new Map();
    for (const { token, fallback } of scan.references) {
      if (!byToken.has(token)) byToken.set(token, new Set());
      byToken.get(token).add(normalise(fallback ?? ''));
    }
    const inconsistent = [...byToken]
      .filter(([, fallbacks]) => fallbacks.size > 1)
      .map(([token, fallbacks]) => `${token} → ${[...fallbacks].join(' | ')}`);
    expect(inconsistent).toEqual([]);
  });

  it('keeps the deliberate contrast divergence rather than tidying it away', () => {
    expect(Object.keys(TOKEN_DEFAULTS)).toContain('--wn-fg-muted-strong');
    expect(TOKEN_DEFAULTS['--wn-fg-muted-strong']).toBe('#424a57');
    expect(scan.references.some((reference) => reference.token === '--wn-fg-muted-strong')).toBe(
      true,
    );
  });

  it('declares none of the prohibited things, and names the rule if it ever does', () => {
    // One assertion over the whole prohibition list rather than eleven, so adding a rule to the
    // list is enough to enforce it and there is no second place to remember.
    // This widget's own choices: the shared sheet styles :disabled for the widgets that disable,
    // and this one never does (no control here is ever disabled).
    expect(findProhibitedDeclarations(OWN_SOURCE)).toEqual([]);
  });

  it('reveals no control on hover or on focus, which is this widget’s first absence', () => {
    // THE RULE THAT CAN MAKE THE WIDGET UNANSWERABLE. A control that appears on hover does not
    // exist for a learner on a touch screen, a switch, or a keyboard. The one thing a state
    // selector may change here is the ring around what is focused.
    expect(revealedOnInteraction(source)).toEqual([]);
    // The complement, so "no reveal" is not satisfied by a stylesheet with no state rules at all:
    // the focus ring is genuinely declared, and it is the whole of what focus changes.
    expect(stripComments(source)).toMatch(/:focus-visible[^{]*\{[^}]*outline:/);
  });

  it('transitions only the four properties A-15 permits', () => {
    // A CLOSED SET RATHER THAN A BAN ON `transform`, because `transition: inline-size` is a layout
    // animation with no `transform` in it and is exactly what somebody writes to make a row slide.
    // The reorder itself is instantaneous; what transitions is a control's own chrome as a pointer
    // passes over it.
    const transitioned = transitionedProperties(source);
    expect(transitioned.length).toBeGreaterThan(0);
    expect(transitioned.filter((property) => !TRANSITIONABLE.includes(property))).toEqual([]);
  });

  it('lets an item label wrap and lets the row grow, which absence 6 depends on', () => {
    // THE TWO RULES HERE WHOSE FAILURE IS A MISSING DECLARATION, so no prohibition scan can
    // express them. Both are asserted because they are two halves of one claim and each fails
    // differently.
    //
    // Without `overflow-wrap: anywhere` on the label, the first long compound an author writes
    // forces a horizontal blowout, and the next person to look at the layout adds
    // `overflow: hidden` — which is the truncation the whole prohibition list exists to prevent,
    // arriving as a fix for a symptom.
    //
    // Without `min-block-size` being a FLOOR, a wrapped label would be clipped by the very
    // declaration that gives the row its 44px target.
    const declarations = stripComments(source);
    expect(declarations).toMatch(/\.item-label\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(declarations).toMatch(/\.item\s*\{[^}]*min-block-size:\s*var\(--wn-target-min, 44px\)/);
    // And the negative half of the same rule, stated separately: the row that holds an author's
    // wording carries no clip of any kind. `findProhibitedDeclarations` says this of the whole
    // sheet; this says it of the rule block by name, so a clip added THERE fails with a message
    // about the item rather than about the file.
    const [labelRule] = declarations.match(/\.item-label\s*\{[^}]*\}/) ?? [];
    expect(labelRule).toBeTypeOf('string');
    expect(findProhibitedDeclarations(labelRule)).toEqual([]);
  });
});

describe('the ledger of what the element renders with no rule at all', () => {
  // THE HOLE RECORDED EARLIER AND EXPECTED NOTHING TO CATCH. Every other scan in this
  // battery reads what IS in the stylesheet, so a class with no declaration whatsoever is
  // invisible to all of them. See this file's header for why the list is exact rather than a
  // ceiling, and why `src/styles.css` is not edited here.

  const CODE = readFileSync(ELEMENT, 'utf8')
    .replaceAll(/\/\*[\s\S]*?\*\//g, '')
    .replaceAll(/\/\/[^\n]*/g, '');

  it('found classes on both sides before concluding anything about the difference', () => {
    // Anti-vacuity, and it is the whole risk here: two extractors that both returned nothing
    // would agree that nothing is unstyled, forever.
    expect(renderedClasses(CODE).length).toBeGreaterThan(10);
    expect(declaredClasses(source).length).toBeGreaterThan(10);
  });

  it('renders exactly two classes the stylesheet declares no rule for, and they are the debt', () => {
    const rendered = renderedClasses(CODE);
    const declared = declaredClasses(source);
    const unstyled = rendered.filter((name) => !declared.includes(name));
    expect(unstyled).toEqual([...UNSTYLED_BY_DEBT]);
  });

  it('records the debt in the element rather than leaving it to be discovered', () => {
    // The ledger above is a fact about two files. This is the assertion that the fact is WRITTEN
    // DOWN where the next reader of either file meets it — which is D-10's requirement and the
    // difference between a known stopgap and a mystery. Matched on the substance rather than on a
    // phrase, so an honest rewording is not a failure.
    //
    // THE WHOLE SOURCE IS THE SUBJECT AND NOT ITS FIRST N CHARACTERS, WHICH IS A DEFECT THIS CASE
    // PRODUCED ON ITS FIRST RUN. The first version read the leading eight thousand characters, on
    // the assumption that a module's debts are recorded in its header. This module's header is
    // longer than that, and the paragraph in question sits at its end — so the case went red
    // against a module that records the debt exactly as required. A slice is a guess about where
    // prose lives; the file is the fact.
    const prose = readFileSync(ELEMENT, 'utf8');
    expect(prose).toContain('styles.css');
    for (const name of UNSTYLED_BY_DEBT) expect(prose).toContain(`.${name}`);
    expect(prose).toMatch(/no (?:declaration|rule|style)/i);
  });

  it('reports a THIRD unstyled class — proven, not assumed', () => {
    // The failure this ledger exists to catch, manufactured over the REAL element source at the
    // position it would really arrive: a new surface rendered before anybody writes its rule.
    const damaged = `${CODE}\nrenderHint() { return html\`<p class="hint" part="hint">x</p>\`; }\n`;
    expect(damaged).not.toBe(CODE);
    const unstyled = renderedClasses(damaged).filter(
      (name) => !declaredClasses(source).includes(name),
    );
    expect(unstyled).toEqual(['hint', 'recorded', 'submit']);
  });

  it('reports the debt being PAID, so the ledger cannot go stale', () => {
    // The other direction, and the one an exception list normally gets wrong. A stylesheet that
    // grew a `.submit` rule would leave this list excusing a name that no longer needs excusing —
    // a stale exemption, which is the same defect the ledger exists to prevent, one layer up.
    const repaired = `${source}\nconst PAID = css\`.submit { color: var(--wn-fg, #16191d); }\`;\n`;
    expect(declaredClasses(repaired)).toContain('submit');
    const unstyled = renderedClasses(CODE).filter(
      (name) => !declaredClasses(repaired).includes(name),
    );
    expect(unstyled).toEqual(['recorded']);
    expect(unstyled).not.toEqual([...UNSTYLED_BY_DEBT]);
  });

  it('counts a class named only in a comment or a property value as undeclared', () => {
    // The distinction that makes the ledger mean something. A stylesheet that MENTIONS `.submit`
    // while explaining that it has no rule must still be reported as having no rule — otherwise
    // the argument for the debt would discharge the debt.
    expect(declaredClasses('/* .submit has no rule here, see the element */')).toEqual([]);
    expect(declaredClasses('// .recorded is deliberately unstyled')).toEqual([]);
    expect(declaredClasses('.submit { color: red; }')).toEqual(['submit']);
  });

  it('reads a conditional class as rendered, which a rendered-tree query would miss', () => {
    // The element no longer renders `unresolved` itself: the notices are the base's, and the
    // base carries no such marker. The extractor must still read a conditional class, or a later
    // widget class applied only in some state would be reported as unstyled forever, so the
    // guard is kept on a fragment.
    expect(renderedClasses(CODE)).not.toContain('unresolved');
    expect(declaredClasses(source)).toContain('unresolved');
    expect(
      renderedClasses(`html\`<p class="notice-body \${bad ? 'unresolved' : ''}">x</p>\``),
    ).toEqual(['notice-body', 'unresolved']);
  });
});

describe('token-fallbacks anti-vacuity', () => {
  it('reports nothing for a fragment that is correct, so the checker is not simply noisy', () => {
    const { violations } = scanTokenReferences('a { color: var(--wn-fg, #16191d); }');
    expect(violations).toEqual([]);
    expect(findProhibitedDeclarations('a { color: var(--wn-fg, #16191d); }')).toEqual([]);
  });

  it('reports a reference with no fallback, naming the token', () => {
    const { violations } = scanTokenReferences('a { color: var(--wn-fg); }');
    expect(violations).toEqual([{ token: '--wn-fg', kind: 'missing-fallback' }]);
  });

  it('reports a fallback that disagrees with the token, naming both values', () => {
    const { violations } = scanTokenReferences('a { color: var(--wn-fg, #ffffff); }');
    expect(violations).toEqual([
      { token: '--wn-fg', kind: 'disagrees', found: '#ffffff', expected: '#16191d' },
    ]);
  });

  it('reports the studio’s weaker secondary-text token as one this contract does not carry', () => {
    const { violations } = scanTokenReferences('a { color: var(--wn-fg-muted, #545c69); }');
    expect(violations).toEqual([
      { token: '--wn-fg-muted', kind: 'unknown-token', found: '#545c69' },
    ]);
  });

  it('reports another widget’s motion token as one this contract does not carry', () => {
    // The departure argued at `TOKEN_DEFAULTS`, asserted rather than asserted-about. A reorder
    // list referencing a flip duration would be referencing a token named after an animation this
    // widget's third absence forbids it from having.
    const { violations } = scanTokenReferences(
      '.item { transition: opacity var(--wn-motion-duration-flip, 240ms) linear; }',
    );
    expect(violations).toEqual([
      { token: '--wn-motion-duration-flip', kind: 'unknown-token', found: '240ms' },
    ]);
  });

  it('does not count a reference that lives only in a comment', () => {
    const { references } = scanTokenReferences('/* var(--wn-fg) */ a { color: red; }');
    expect(references).toEqual([]);
  });

  it('catches a fallback removed from the REAL stylesheet, at the END of the file', () => {
    // A checker can be correct on a five-line fragment and still miss the same defect at the
    // bottom of a four-hundred-line file — a mis-anchored regex is the usual way. So the defect
    // is manufactured by damaging the real source, and the reference chosen is deliberately one
    // in the LAST rule block of the stylesheet.
    //
    // THE DAMAGE IS DONE TO THE COMMENT-STRIPPED SOURCE, and the reason is a defect the
    // Flashcard's copy of this case caught on its first run: a stylesheet that EXPLAINS a
    // fallback above the rule carrying it has the literal in prose BEFORE it has it in a
    // declaration, and `String.replace` takes the first occurrence — so damaging the raw source
    // damages a comment, which the scan strips, which makes the case assert that a stylesheet
    // with no defect in it has no defect in it.
    const declarations = stripComments(OWN_SOURCE);
    const target = 'var(--wn-font-size-label, 14px)';
    expect(declarations.split(target).length - 1).toBeGreaterThan(1);
    expect(declarations.lastIndexOf(target)).toBeGreaterThan(declarations.length * 0.85);

    const at = declarations.lastIndexOf(target);
    const manufactured =
      declarations.slice(0, at) +
      'var(--wn-font-size-label)' +
      declarations.slice(at + target.length);
    expect(manufactured, 'the manufacture must actually change a declaration').not.toBe(
      declarations,
    );

    const { violations } = scanTokenReferences(manufactured);
    expect(violations).toEqual([{ token: '--wn-font-size-label', kind: 'missing-fallback' }]);
  });

  it('catches a fallback changed to the studio’s value in the REAL stylesheet', () => {
    // The other direction, and the one that is invisible in every environment that has a token
    // layer. `--wn-accent` is `#154a9e` in a widget and `#1a5fbf` in the studio; a tidying pass
    // that reconciled them would drop the focus ring below the documented contrast against the
    // row boundary it sits next to, and nothing would look wrong.
    const declarations = stripComments(source);
    const manufactured = declarations.replace(
      'var(--wn-accent, #154a9e)',
      'var(--wn-accent, #1a5fbf)',
    );
    expect(manufactured).not.toBe(declarations);
    const { violations } = scanTokenReferences(manufactured);
    expect(violations).toContainEqual({
      token: '--wn-accent',
      kind: 'disagrees',
      found: '#1a5fbf',
      expected: '#154a9e',
    });
  });

  it('catches a preference media query added to the REAL stylesheet, naming the requirement', () => {
    const manufactured = `${OWN_SOURCE}\nconst LEAK = css\`@media (prefers-reduced-motion: reduce) { .move { transition: none; } }\`;\n`;
    const findings = findProhibitedDeclarations(manufactured);
    expect(findings.map((finding) => finding.rule)).toEqual([
      'preference-media-query',
      'any-media-query',
    ]);
    expect(findings[0].requirement).toContain('A11Y-012');
  });

  it('catches the reveal-on-hover THIS widget would most plausibly grow', () => {
    // NOT A GENERIC CASE. This is the edit a design pass makes to a reorder list — hide the move
    // controls until the row is hovered or focused, because a column of always-visible buttons
    // looks busy — and it is the single change that can make the widget unanswerable for a
    // learner on a touch screen or a switch. Both halves are manufactured, because the two
    // selectors fail independently.
    const hidden = `${source}\nconst HIDE = css\`.item-controls { opacity: 0; }\n.item:hover .item-controls { opacity: 1; }\`;\n`;
    expect(revealedOnInteraction(hidden)).toEqual(['.item:hover .item-controls']);

    const onFocus = `${source}\nconst HIDE = css\`.item:focus-within .item-controls { visibility: visible; }\`;\n`;
    expect(revealedOnInteraction(onFocus)).toEqual(['.item:focus-within .item-controls']);

    // …and the real stylesheet's own state rules are NOT reported, which is what makes the rule
    // discriminate rather than ban every hover.
    expect(
      revealedOnInteraction('.move:hover { background-color: var(--wn-surface-panel); }'),
    ).toEqual([]);
    expect(revealedOnInteraction('.move:focus-visible { outline: 2px solid blue; }')).toEqual([]);
  });

  it('catches an animated reorder, in each of the three shapes it would be written', () => {
    // The second of this widget's own absences. A transform, a keyframe animation, and a
    // transition on a layout property are three different ways to write the same forbidden thing,
    // and only the third has no `transform` in it — which is why the transition rule is a closed
    // permission rather than a ban.
    expect(
      findProhibitedDeclarations('.item { transform: translateY(-44px); }').map((f) => f.rule),
    ).toEqual(['move-motion']);
    expect(
      findProhibitedDeclarations('@keyframes slide { from { top: 0; } }').map((f) => f.rule),
    ).toEqual(['move-motion']);
    expect(
      findProhibitedDeclarations('.item { animation: slide 200ms ease; }').map((f) => f.rule),
    ).toEqual(['move-motion']);
    // The third shape, which the prohibition list cannot see and the closed permission does.
    expect(transitionedProperties('.item { transition: inline-size 200ms linear; }')).toEqual([
      'inline-size',
    ]);
    expect(
      transitionedProperties('.item { transition: inline-size 200ms linear; }').filter(
        (property) => !TRANSITIONABLE.includes(property),
      ),
    ).toEqual(['inline-size']);
  });

  it('reads the real transition’s four properties past their custom-property references', () => {
    // ANTI-VACUITY FOR THE EXTRACTOR, and it is not decoration: every layer of the real
    // declaration is `property var(--wn-motion-duration, 120ms) linear`, and the comma INSIDE
    // that reference is the one a naive split on commas would break on — turning four layers into
    // eight and reporting `120ms)` as a transitioned property.
    expect(transitionedProperties(source)).toEqual([...TRANSITIONABLE].sort());
  });

  it('catches a radius, a truncation, a clip, a scroller, a disabled rule and a fixed size', () => {
    const radius = findProhibitedDeclarations('.item { border-radius: 8px; }');
    expect(radius.map((finding) => finding.rule)).toEqual(['border-radius']);

    const truncation = findProhibitedDeclarations('.item-label { text-overflow: ellipsis; }');
    expect(truncation.map((finding) => finding.rule)).toEqual(['text-truncation']);

    const clipped = findProhibitedDeclarations('.item-label { overflow: hidden; }');
    expect(clipped.map((finding) => finding.rule)).toEqual(['clipped-label']);
    expect(clipped[0].requirement).toContain('L-3');

    const scroller = findProhibitedDeclarations('.items { overflow-y: auto; }');
    expect(scroller.map((finding) => finding.rule)).toEqual(['inner-scroll-container']);

    const disabled = findProhibitedDeclarations('.move:disabled { opacity: 0.4; }');
    expect(disabled.map((finding) => finding.rule)).toEqual(['disabled-control']);
    expect(disabled[0].requirement).toContain('A11Y-015');

    const generated = findProhibitedDeclarations('.item::before { content: counter(step) ". "; }');
    expect(generated.map((finding) => finding.rule)).toEqual(['css-generated-position']);

    const fixed = findProhibitedDeclarations('.items { max-inline-size: 40ch; }');
    expect(fixed.map((finding) => finding.rule)).toEqual(['fixed-max-inline-size']);
    expect(fixed[0].requirement).toContain('L-1');

    const tall = findProhibitedDeclarations('.item { block-size: 44px; }');
    expect(tall.map((finding) => finding.rule)).toEqual(['fixed-block-size']);
  });

  it('catches the truncation THIS widget would most plausibly grow, on an item’s wording', () => {
    // Not a generic case. The clamp lands on `.item-label` — the author's wording for a thing
    // being put in order — and it is what somebody reaches for the first time a step runs to
    // three lines and the column looks ragged. The edit turns two distinguishable steps into two
    // identical rows, and a learner who arranges them has arranged a sequence nobody published.
    const manufactured = `${OWN_SOURCE}\nconst CLAMP = css\`.item-label { display: -webkit-box; -webkit-line-clamp: 2; overflow: hidden; }\`;\n`;
    const findings = findProhibitedDeclarations(manufactured);
    expect(findings.map((finding) => finding.rule).sort()).toEqual([
      'clipped-label',
      'text-truncation',
    ]);
    expect(findings.find((finding) => finding.rule === 'text-truncation').requirement).toContain(
      'DIFFERENT item',
    );
  });

  it('catches the wrap removed from the REAL rule, which no prohibition scan sees', () => {
    // ANTI-VACUITY FOR THE PRESENCE CASE. Its assertions have the form "this declaration is
    // here", which is satisfied forever by a regex that matches anything — so the real rule is
    // damaged and the same expression is asserted to stop matching.
    //
    // ── THE DAMAGE IS APPLIED INSIDE THE RULE BLOCK, WHICH IS A DEFECT AN ANALOG PRODUCED ON ITS
    //    FIRST RUN RATHER THAN A PRECAUTION ──
    //
    // `String.replace` takes the FIRST occurrence, and this stylesheet declares
    // `overflow-wrap: anywhere` FOUR times — the prompt, the instruction, the item label and the
    // notice all wrap long runs, because all four can receive a string somebody else wrote. A
    // whole-sheet replace would damage `.prompt`, leave the `.item-label` assertion matching, and
    // report that a rule it had not touched was still intact.
    const declarations = stripComments(source);
    const [labelRule] = declarations.match(/\.item-label\s*\{[^}]*\}/) ?? [];
    expect(labelRule, 'the rule block must be findable before it can be damaged').toBeTypeOf(
      'string',
    );
    expect(declarations.split('overflow-wrap: anywhere;').length - 1).toBeGreaterThan(1);

    const unwrapped = declarations.replace(
      labelRule,
      labelRule.replace('overflow-wrap: anywhere;', 'overflow-wrap: normal;'),
    );
    expect(unwrapped).not.toBe(declarations);
    expect(unwrapped).not.toMatch(/\.item-label\s*\{[^}]*overflow-wrap:\s*anywhere/);
    // …and the sibling wraps are untouched, which is what says the damage landed where it was
    // aimed rather than merely landing somewhere.
    expect(unwrapped.split('overflow-wrap: anywhere;').length - 1).toBe(
      declarations.split('overflow-wrap: anywhere;').length - 2,
    );
  });

  it('does not report a prohibited declaration that lives only in a comment', () => {
    // The stylesheet explains every one of these prohibitions directly above the rule that
    // honours it, and names several of them — a radius, a truncation, a scroller, a disabled
    // control — while saying it has none. Without the stripper the module's own argument would be
    // its own violation.
    expect(findProhibitedDeclarations('/* never border-radius: 8px; here */')).toEqual([]);
    expect(findProhibitedDeclarations('// no text-overflow: ellipsis; anywhere')).toEqual([]);
    expect(findProhibitedDeclarations('// nothing is :disabled at the ends of the list')).toEqual(
      [],
    );
    // …and the stripper is not a licence to hide one: the same text in a declaration is caught.
    expect(
      findProhibitedDeclarations('// no radius\n.item { border-radius: 8px; }').map((f) => f.rule),
    ).toEqual(['border-radius']);
  });

  it('does not report a legitimate sizing declaration as a fixed size or a scroller', () => {
    // THE FALSE POSITIVES THIS RULE ACTUALLY PRODUCED IN THE ANALOG, kept as cases rather than
    // fixed and forgotten. Every literal below is verbatim from a stylesheet in this repository,
    // and the first is verbatim from THIS one — `.wn-md__pre` is in `src/styles.css`, so the
    // narrowing is load-bearing here rather than inherited.
    expect(findProhibitedDeclarations('.wn-md__pre { max-inline-size: 100%; }')).toEqual([]);
    expect(
      findProhibitedDeclarations('.wn-md__pre { max-inline-size: 100%; overflow-x: auto; }'),
    ).toEqual([]);
    expect(findProhibitedDeclarations('.root { inline-size: 100%; }')).toEqual([]);
    // A FLOOR IS NOT A CEILING. `min-block-size` is the 44px target minimum, which grows with its
    // content and cannot truncate anything — and on this widget it is what keeps every row and
    // every move control at the target size without capping either.
    expect(
      findProhibitedDeclarations('.item { min-block-size: var(--wn-target-min, 44px); }'),
    ).toEqual([]);
    expect(findProhibitedDeclarations('.item-label { min-inline-size: 0; }')).toEqual([]);
    // And `line-height` contains `height`, which is why the block-size rule excludes a preceding
    // hyphen rather than matching the bare word.
    expect(
      findProhibitedDeclarations('.root { line-height: var(--wn-line-height-body, 1.5); }'),
    ).toEqual([]);
  });
});
