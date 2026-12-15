// The W-2 enforcement for the Container, plus the eight absences its stylesheet is required to
// have and the two presences its layout rests on.
//
// WHY THIS IS A TEST RATHER THAN A PARAGRAPH. A constraint enforced by a sentence in a document is
// a convention, and every rule below fails SILENTLY on the deployment nobody is watching. A widget
// on a genuinely bare page has no token layer, so `var(--wn-fg)` with nothing behind it resolves to
// the initial value and the text collapses at the same moment the background does — and every test
// that happens to have the viewer loaded still passes.
//
// ON A CONTAINER THE CONSEQUENCE IS WORSE THAN ON ANY SIBLING, WHICH IS WHY THE RULE IS RESTATED
// RATHER THAN INHERITED. The whole job of this stylesheet is to make the container's chrome
// DISTINGUISHABLE from the child inside it (LY-3). Collapsed tokens do not merely make the frame
// ugly: they frame a working widget in an invisible frame, and a learner cannot tell "submit this
// question" from "go to the next one" because the two controls have become one undifferentiated
// column of buttons.
//
// THE EXPECTED VALUES ARE TRANSCRIBED FROM THE DESIGN CONTRACT AND ARE NOT DERIVED FROM THE FILE
// UNDER TEST. The contract is the design contract written for the first widget, the MCQ; every
// later widget inherits its tokens and adds none. Every number below was read out of that
// document's own tables
// during this plan — § Spacing Scale and its exceptions, § Typography's two font stacks and four
// roles, § Color's 60/30/10 table and its supporting-neutrals table, and `A-15`'s motion duration —
// including the ones that turned out to match a sibling's file, and NONE was copied from
// `widgets/ordering/test/token-fallbacks.test.js`. A list read out of its subject is satisfied by
// any subject; transcribing means deleting a declaration fails here, and changing a fallback to a
// value the contract does not carry fails here too.
//
// ── THE ABSENCES, EACH CHECKED HERE RATHER THAN REVIEWED ──
//
// The stylesheet's own header argues all of these at length. What is written below is the half a
// scan can hold, with this widget's own case attached where it differs from a sibling's.
//
//   1. NO PREFERENCE MEDIA QUERY OF ANY KIND (`A11Y-012`, UI-SPEC A-18). A widget determining
//      reduced motion by reading its own environment is a conformance violation that works
//      PERFECTLY IN A MANUAL TEST — the reviewer's own machine answers the query and the rendering
//      does the right thing in front of them. In an embedded deployment the widget's environment is
//      not the learner's: a stepper inside an LMS frame would be reading the LMS's chrome.
//   2. NO BORDER RADIUS, BECAUSE NO RADIUS TOKEN EXISTS. Measured against `04-UI-SPEC.md`:
//      § Spacing Scale enumerates the widths exempt from the multiple-of-four rule and a radius is
//      not among them; § Color and § Typography name none either. A rounded corner here would be a
//      hardcoded number inside a stylesheet that is otherwise entirely token-referenced.
//   3. NO TEXT TRUNCATION, IN ANY SPELLING. A truncated step label is A STEP THE LEARNER CANNOT
//      IDENTIFY, and two steps that clip to the same string are two places in an activity nobody
//      can tell apart.
//   4. NO CLIPPED OVERFLOW AND NO INNER SCROLLER (`L-1`, `L-5`, SL-4). THIS IS THE ONE THAT IS
//      THIS PACKAGE'S OWN AND IT IS SHARPER THAN THE SIBLINGS' VERSION: the region being clipped
//      would contain A THIRD-PARTY WIDGET'S SHADOW ROOT. The container does not own the child's
//      height, does not measure it, and does not scroll it — a tall child makes a longer page. A
//      fixed block size would clip a widget whose height the container cannot know and must not ask
//      about, and a scroller would hide part of somebody else's question behind a gesture.
//   5. NO FIXED BLOCK SIZE AND NO MAXIMUM INLINE SIZE OF THE WIDGET'S OWN (`L-1`, LY-4). The viewer
//      owns page width and a container owns none of it; a second opinion between the viewer and the
//      child is exactly what a container must not introduce.
//   6. NO CONTROL IS EVER DISABLED, AT EITHER END OF THE SEQUENCE. No `:disabled` and no
//      `[disabled]`. The obvious rendering — grey out "Previous" on step 1 — is the one that must
//      not be built: a disabled control leaves the tab order, so a keyboard learner cannot reach it
//      to find out why nothing happens, and it answers nothing when activated. The module refuses
//      and ANNOUNCES, which a learner can hear.
//   7. NOTHING ABOUT A STEP CHANGE IS ANIMATED — no transform, no keyframes, no animation
//      property — AND THE REASON IS ONE NO EARLIER WIDGET HAS HAD. The region being animated
//      contains a third-party widget's shadow root, whose layout the container has no contract
//      over; and the DOM change reaches assistive technology IMMEDIATELY while a sighted learner
//      sees it arrive at the end of the transition, so the announcement and the picture disagree
//      for its whole duration. Only the four properties `A-15` permits may transition, and what
//      they transition is control chrome as a pointer passes.
//   8. COLOUR IS NEVER THE ONLY SIGNAL, AND THE TWO SIGNALS AT RISK HERE ARE WHICH STEP YOU ARE ON
//      AND WHETHER IT IS LOCKED. Neither may be a CSS-generated number: no `content:` with a
//      `counter()`. A CSS-generated position is invisible to a screen reader in several engines and
//      unselectable everywhere, and it is the one signal that survives with all colour removed. The
//      element renders both as text.
//
// ── AND TWO PRESENCES, WHOSE FAILURE IS AN ABSENCE OF A DECLARATION ──
//
//   `overflow-wrap: anywhere` — a long unbroken run breaks rather than overflowing. This is what
//   makes absence 4 sustainable: without it, the first long compound an author writes forces a
//   horizontal blowout, and the next person to look at the layout adds `overflow: hidden` and cuts
//   the step label off. Prohibiting the clip without supplying the wrap is prohibiting the symptom.
//
//   `min-block-size: var(--wn-target-min, 44px)` on the step control — a FLOOR and not a size. A
//   floor grows with its content; a fixed size clips it. The 44px is adopted with the contract's
//   own honesty attached: WCAG 2.1 puts 44x44 at AAA (2.5.5) and the AA tier this project gates
//   procurement on does not require it, so a conformance claim must never present it as an AA
//   obligation met.
//
// ── `display: none` IS THE ONE PROHIBITED-LOOKING DECLARATION THAT IS REQUIRED, AND IT IS ASSERTED
// ── PRESENT RATHER THAN EXEMPTED ──
//
// `.step.is-hidden { display: none }` is UI-SPEC SL-2's whole mechanism: rendering runs over the
// flattened tree, so a non-rendered ancestor of a `<slot>` removes the assigned light-DOM nodes
// from the accessibility tree AND from the tab order at once — without the container touching the
// child, which is the point. A prohibition list that happened to forbid it would forbid the
// requirement. So the reveal scan below is written as the siblings write it — a state SELECTOR
// whose body decides visibility — and `.step.is-hidden` is not a state selector, so it is outside
// the rule by construction rather than by an exemption somebody has to maintain. It is additionally
// asserted PRESENT, because its disappearance is the failure nothing else in this file would see.
//
// ANTI-VACUITY IS THE POINT OF THE LAST DESCRIBE BLOCK AND IT IS NOT OPTIONAL. Every positive
// assertion here has the form "the checker found no violations", which is exactly the sentence a
// checker that never finds anything satisfies forever. So the checker is run against manufactured
// defects — several built by damaging the REAL stylesheet rather than a fragment, because a checker
// can be correct on a five-line fragment and still miss the same defect at the bottom of a
// four-hundred-line file — and is asserted to report each one by name.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { UI_CSS } from '@webnubs/widget-base/ui';

const HERE = dirname(fileURLToPath(import.meta.url));
const STYLES = resolve(HERE, '../src/styles.css');
const ELEMENT = resolve(HERE, '../src/index.js');

// The widget's own stylesheet and widget-base's shared UI sheet, which it adopts: together they
// are every rule the widget renders with, so the token contract is asserted over both.
const source = readFileSync(STYLES, 'utf8');
/** Everything the widget renders with: its own sheet and widget-base's shared UI sheet. The
 * token scans read this; the structural rules above read this widget's own sheet. */
const RENDERED = `${source}\n${UI_CSS}`;

/**
 * Every token this contract documents, with its documented default.
 *
 * TRANSCRIBED FROM `04-UI-SPEC.md` and not from `src/styles.css`; a test that read its expectation
 * from the file under test would assert only that the file equals itself.
 *
 * THE TABLE IS WIDER THAN WHAT THIS WIDGET REFERENCES, AND THE WIDTH IS THE POINT. It is the set of
 * names a widget MAY reference, so a reference to anything outside it is reported as an unknown
 * token — which is both how a typo survives and how the studio's weaker secondary-text token gets
 * pulled into a widget.
 *
 * THREE VALUES HERE DELIBERATELY DISAGREE WITH `packages/studio-editor/src/tokens.css` — the
 * secondary text colour, the accent and the destructive colour are all darker in a widget than in
 * the studio, because the studio is an authoring tool held to a 4.5:1 floor and a widget is
 * learner-facing content held to the 7:1 default this project ships.
 *
 * `--wn-fg-muted` IS ABSENT FROM THIS TABLE ON PURPOSE. It is the studio's weaker token (`#545c69`,
 * measured 6.75:1 / 6.07:1 / 5.69:1) and a widget must not reference it; its absence is what makes
 * a reference to it a reported violation rather than a silently accepted one. `src/styles.css`'s own
 * header names that divergence and must not be "fixed" back.
 *
 * `--wn-motion-duration-flip` IS ALSO ABSENT, on the Rating's reasoning transferred without change:
 * it is the one token `05-UI-SPEC.md` adds, for a 180-degree rotation this widget does not have.
 * Carrying it here would make a stepper referencing a flip duration a legal reference, and it is
 * not one — this widget's seventh absence is that no motion conveys a step change at all.
 *
 * @type {Readonly<Record<string, string>>}
 */
const TOKEN_DEFAULTS = Object.freeze({
  // Spacing scale — § Spacing Scale's table, all multiples of four.
  '--wn-space-xs': '4px',
  '--wn-space-sm': '8px',
  '--wn-space-md': '16px',
  '--wn-space-lg': '24px',
  '--wn-space-xl': '32px',
  '--wn-space-2xl': '48px',
  '--wn-space-3xl': '64px',
  // Spacing exceptions: a target minimum, and the widths that are not spacing.
  '--wn-target-min': '44px',
  '--wn-border-width': '1px',
  '--wn-border-width-strong': '2px',
  '--wn-focus-ring-width': '2px',
  '--wn-focus-ring-offset': '2px',
  '--wn-invalid-rail-width': '3px',
  // Typography — § Typography's two stacks and its four roles.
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
  // Colour — § Color's 60/30/10 table and its supporting neutrals and tints.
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
  // Motion — `A-15`.
  '--wn-motion-duration': '120ms',
  '--wn-radius': '8px',
  '--wn-success': '#03587c',
  '--wn-success-tint': '#edf5f8',
});

/**
 * The tokens the Container's styles are required to reference.
 *
 * ASSERTED AS A SET RATHER THAN AS A COUNT, which is what makes this fail in both directions: a
 * token disappearing from the stylesheet is as much a defect as a token appearing with a bad
 * fallback, and a count is satisfied by one of each.
 *
 * ── THE THREE DIFFERENCES FROM THE ORDERING'S LIST, AND WHY EACH IS A DECISION ──
 *
 *   `--wn-space-xl` IS HERE AND IS NOT IN THE ORDERING'S. The score readout sits 32px below the
 *   controls row, which is § Spacing's own entry for that gap, and it is the largest gap in this
 *   widget because the score is a statement about the whole activity rather than about the step.
 *
 *   `--wn-danger-tint` AND `--wn-invalid-rail-width` ARE HERE FOR A NOTICE THAT REPLACES THE WHOLE
 *   LAYOUT rather than sitting beside it (`L-0`, E5). A notice next to a partial stepper would be
 *   two anchors and a learner working through a sequence nobody published.
 *
 *   `--wn-on-accent` IS NOT HERE AND IS IN THE SHORT ANSWER'S. That token is for text on an accent
 *   FILL. THIS WIDGET HAS NO ACCENT-FILLED CONTROL AT ALL, AND THAT IS ITS ONE DEPARTURE FROM
 *   `04-UI-SPEC.md` L-0: L-0 gives every widget one primary visual anchor, and this container's
 *   slot holds a widget that already has one. Two accent-filled controls of equal visual weight and
 *   unequal consequence — one answers the question and one leaves it — is the failure. So both step
 *   controls are neutral and the accent is spent on the focus ring and nothing else.
 *
 * SIXTEEN DOCUMENTED TOKENS ARE DELIBERATELY NOT IN THIS LIST, each for a reason:
 *
 *   `--wn-border-subtle`   — at 1.65:1 it fails outright as a control boundary, and the contract is
 *                            explicit that it is for decorative dividers only. `src/styles.css` says
 *                            so in terms, in a comment, which is why the stripper below matters.
 *   `--wn-border-width-strong` — applied by `index.js` as a pushed-preference declaration under
 *                            `A-19`, not by this stylesheet. The sheet reads `--wn-border-width` and
 *                            the preference re-points it, which is what keeps one code path for both.
 *   `--wn-accent-tint`     — the accent is reserved here for the focus ring and nothing else, and a
 *                            ring is not a tint.
 *   `--wn-on-accent`, `--wn-on-danger` — no filled control of either kind exists. A notice is a
 *                            tinted panel with a rail, not a button.
 *   `--wn-surface-sunken`  — the studio's nested repeat-item surface, and the MCQ's disabled row.
 *                            Nothing here is disabled, which is absence 6.
 *   `--wn-font-mono`       — nothing here renders code. This widget renders no prose at all (LY-6).
 *   `--wn-line-height-label`, `--wn-font-weight-regular` — inherited from the body role rather than
 *                            restated; a restatement would be a second place for one value.
 *   `--wn-space-2xl`, `--wn-space-3xl`, `--wn-font-size-display`, `--wn-line-height-display` —
 *                            nothing in a stepper is display-sized or that far apart.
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
 * NAMED AS A CLOSED SET RATHER THAN AS A BAN ON `transform`, because the ban and the permission are
 * two different claims and only the second catches a `transition: inline-size` — which is a layout
 * animation with no `transform` in it, and exactly what somebody writes when they want a step to
 * slide in.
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
 * Remove comments, so every scan below reads DECLARATIONS rather than the prose that argues for
 * them.
 *
 * THIS IS NOT `./strip-comments.js`, AND THE DIFFERENCE IS DELIBERATE RATHER THAN AN OVERSIGHT. Two
 * things differ, and both matter for a stylesheet. Each comment is replaced with a SPACE rather
 * than with nothing, so removing one cannot weld two declarations into a token that was never
 * written. And a line comment is matched only where one STARTS A LINE, because `//` is not a
 * comment inside a `url()` and a general rule would eat the rest of the line. Pointing this file at
 * a shared stripper would be a consolidation that changes what it measures.
 *
 * THE STRIPPER IS LOAD-BEARING ON THIS FILE AND IT IS MEASURED RATHER THAN ASSERTED. `src/styles.css`
 * names `--wn-fg-muted` twice and `--wn-border-subtle` once, in PROSE, to say that neither may be
 * used — and both are absent from `TOKEN_DEFAULTS` and from `REQUIRED_REFERENCES` precisely so that
 * a real reference to either is reported. A scan over the raw text would report the file as
 * violating the rules it explains, which is a failure already measured on earlier widgets and hit
 * again. The case below counts both occurrences.
 *
 * The same stripper serves both languages in this repository: a CSS comment and a JavaScript block
 * comment are the same syntax, and this stylesheet is a plain CSS file whose own comments document
 * its rules at length. `src/styles.css` is about 420 lines of which roughly 120 are declarations.
 *
 * @param {string} text
 * @returns {string}
 */
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^[ \t]*\/\/.*$/gm, ' ');
}

/**
 * Collapse whitespace so a multi-line fallback compares equal to the single-line default the
 * contract tabulates. The font stack is the only fallback long enough to wrap, and it DOES wrap in
 * this stylesheet — a comparison that failed on the wrapping would be a comparison about the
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
 *   `unknown-token`    — a reference to a name this contract does not document, which is both how a
 *                        typo survives and how the studio's weaker secondary-text token gets pulled
 *                        into a widget.
 *
 * The regex takes the fallback as everything up to the closing parenthesis, which is correct
 * because this stylesheet contains no nested reference. A nested one would need a balanced reader,
 * and the honest response to one appearing is to write that reader rather than to let this quietly
 * stop matching.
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
 * The declarations this stylesheet is required NOT to contain, each with the rule it would violate,
 * so a failure names the requirement rather than a regex.
 *
 * SCANNED OVER COMMENT-STRIPPED SOURCE, which is what lets the module explain each prohibition at
 * length directly above the rule that honours it. A scan over raw source would make the explanation
 * the violation.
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
    requirement:
      'UI-SPEC L-3 — a truncated step label is a step the learner cannot identify, not a shorter one',
    pattern: /(?:text-overflow\s*:|-webkit-line-clamp\s*:)/g,
  },
  {
    // `overflow: hidden` IS FORBIDDEN AND `display: none` IS REQUIRED, WHICH LOOKS LIKE AN
    // INCONSISTENCY AND IS NOT. `display: none` on the container's OWN wrapper removes a
    // non-current step from the flattened tree entirely — from the accessibility tree and from the
    // tab order at once (SL-2). `overflow: hidden` on the slot region would leave a child in both
    // while cutting part of it off the screen, which is the worst of both: present to a screen
    // reader, reachable by Tab, and invisible.
    rule: 'clipped-child',
    requirement: 'UI-SPEC L-5 / SL-4 — a clip cuts part of somebody else’s question off the screen',
    pattern: /overflow(?:-inline|-block|-x|-y)?\s*:\s*hidden/g,
  },
  {
    // `overflow-x` IS DELIBERATELY EXEMPT, on the siblings' measured exemption: a preformatted
    // block pairs `overflow-x: auto` with `max-inline-size: 100%`, which is the pair that stops a
    // wide code block blowing out the layout. What is forbidden is a scroller on the BLOCK axis,
    // which is the one that would put part of a child widget behind a gesture. THIS STYLESHEET
    // CONTAINS NO SUCH RULE TODAY — it renders no prose (LY-6) — so the exemption is carried for
    // the shape rather than because a declaration needs it, and that is said rather than implied.
    rule: 'inner-scroll-container',
    requirement:
      'UI-SPEC SL-4 — a tall child makes a longer page; the container does not scroll it',
    pattern: /overflow(?:-inline|-block|-y)?\s*:\s*(?:scroll|auto)/g,
  },
  {
    // A MAXIMUM INLINE SIZE EXPRESSED AS A LENGTH, WHICH IS NOT THE SAME THING AS A MAXIMUM INLINE
    // SIZE. The Rating's copy of this rule produced a false positive on its first run by matching
    // `max-inline-size: 100%`, where the declaration means "never exceed your container" — the
    // OPPOSITE of what `L-1` forbids. `L-1` is about the widget constraining the page.
    rule: 'fixed-max-inline-size',
    requirement: 'UI-SPEC L-1 / LY-4 — the viewer owns page width and a container owns none of it',
    pattern: /max-(?:inline-size|width)\s*:[^;{}]*\d+(?:px|rem|em|ch|ex|vw|vmin|vmax|pt|cm|mm|in)/g,
  },
  {
    // The leading class excludes `-`, so `min-block-size` (the 44px target FLOOR, which cannot clip
    // anything) and `line-height` are not matched. A floor grows with its content; a fixed size
    // clips it — and here it would clip a widget whose height the container cannot know.
    rule: 'fixed-block-size',
    requirement:
      'UI-SPEC L-1 / SL-4 — a fixed block size clips a child the container cannot measure',
    pattern: /(?:^|[^-\w])(?:block-size|height)\s*:\s*\d+(?:px|rem|em|vh|vmin|vmax|pt|cm|mm|in)/g,
  },
  {
    rule: 'disabled-control',
    requirement:
      'A11Y-015 rationale — a disabled control leaves the tab order and answers nothing; the module refuses and announces',
    pattern: /:disabled\b|\[disabled\]/g,
  },
  {
    rule: 'css-generated-position',
    requirement:
      'UI-SPEC A-17 — the step position is the signal that survives with all colour removed, so the element renders it as text',
    pattern: /content\s*:[^;{}]*counter\s*\(/g,
  },
  {
    rule: 'step-change-motion',
    requirement:
      'UI-SPEC A-15 / A-17, styles.css header entry 3 — the animated region contains a third-party shadow root, and the announcement would disagree with the picture for the whole duration',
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
 * RELATIONSHIP between a selector and a declaration and not a string. `opacity` is permitted — it is
 * one of the four properties `A-15` allows to transition — and `.step-control:hover` legitimately
 * changes a background colour. What must not exist is a state selector that decides whether a
 * control is on the page: a control that appears on hover DOES NOT EXIST for a learner using a touch
 * screen, a switch or a keyboard, and on this widget those two controls are the only way to move.
 *
 * `.step.is-hidden` IS NOT MATCHED AND MUST NOT BE. It carries no `:hover` and no `:focus`, so it is
 * outside this rule by construction rather than by an exemption somebody has to maintain — which
 * matters because it is the one `display` declaration in this file and it is REQUIRED (SL-2).
 *
 * THE CAPTURED SELECTOR IS TRIMMED BACK PAST ANY BACKTICK OR SEMICOLON. The stylesheet used to be a
 * set of tagged templates inside a module, and the text between one rule's closing brace and the
 * next rule's opening brace was then not always CSS. It is a plain CSS file now and the trim is
 * kept because the function is also fed fragments. Backticks and semicolons cannot appear in a CSS
 * selector.
 *
 * @param {string} text A stylesheet, or a fragment of one.
 * @returns {string[]} The offending selectors, whitespace collapsed.
 */
export function revealedOnInteraction(text) {
  const stripped = stripComments(text);
  return [...stripped.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter(([, selector]) => /:hover|:focus/.test(selector))
    .filter(([, , body]) => /(?:^|[;\s])(?:display|visibility|opacity)\s*:/.test(body))
    .map(([, selector]) => normalise(selector.split(/[`;]/).pop() ?? selector));
}

/**
 * Every property named in a `transition` declaration.
 *
 * `A-15` closes the set at four. A `transition` naming anything else is a layout animation whether
 * or not the word `transform` appears in it.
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

describe('the stripper the whole file depends on', () => {
  it('leaves the declarations and removes the argument', () => {
    const stripped = stripComments(source);
    expect(stripped).toContain('background-color: var(--wn-surface-panel, #f1f3f5)');
    expect(stripped).toContain('display: none');
    expect(stripped.length).toBeGreaterThan(1000);
    expect(stripped.length).toBeLessThan(source.length);
  });

  it('removes the two tokens this file names in prose to forbid them — MEASURED', () => {
    // THE MEASUREMENT THE STRIPPER EXISTS FOR, kept as a case rather than as a claim in a header.
    // Both of these appear in `src/styles.css` only because the module explains why it does NOT use
    // them, and both are absent from `TOKEN_DEFAULTS` precisely so a real reference is reported. A
    // scan over the raw text would report this file as violating the rules it explains.
    expect(source, '--wn-fg-muted should appear in the prose').toContain('--wn-fg-muted`');
    expect(source, '--wn-border-subtle should appear in the prose').toContain('--wn-border-subtle');

    const stripped = stripComments(source);
    expect(stripped).not.toContain('--wn-border-subtle');
    // `--wn-fg-muted-strong` IS a real reference and survives; the bare `--wn-fg-muted` does not.
    // Asserted as "no reference to the bare name", which is what the scan actually cares about.
    expect(scanTokenReferences(source).references.map(({ token }) => token)).not.toContain(
      '--wn-fg-muted',
    );
  });

  it('replaces a comment with a SPACE so two declarations cannot be welded together', () => {
    // THE PROPERTY THAT DISTINGUISHES THIS STRIPPER FROM THE SHARED ONE. Removing a comment to
    // NOTHING would join `color: red` and `background: blue` into one token that was never written,
    // and the token it produced would then be scanned as though somebody had typed it.
    expect(stripComments('color: red;/* why */background: blue;')).toBe(
      'color: red; background: blue;',
    );
    expect(stripComments('  // a line comment\ncolor: red;')).toBe(' \ncolor: red;');
  });

  it('does not treat `//` inside a value as a line comment', () => {
    // A line comment is matched only where one STARTS A LINE. A general rule would eat the rest of
    // the line after a `url(https://…)`, which is a declaration this stylesheet does not have today
    // and which the next stylesheet to render an image will.
    expect(stripComments('  background: url(https://example.invalid/a.png);')).toContain('a.png');
  });
});

describe('token-fallbacks', () => {
  const scan = scanTokenReferences(RENDERED);

  it('parses rules out of every region of the stylesheet, so a moved or empty file cannot pass vacuously', () => {
    // The stylesheet is a plain CSS file composed of six regions (root, band, slot region, controls,
    // score, notices). Each must contribute at least one rule, found by its own selector, and the
    // total rule count must be non-zero, so every scan below is reading something.
    const stripped = stripComments(source);
    expect((stripped.match(/\{/g) ?? []).length).toBeGreaterThan(15);
    for (const selector of [
      ':host',
      '.band',
      '.slot-region',
      '.step-control',
      '.score',
      '.notice',
    ]) {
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
    // reference is judged against the contract rather than against its siblings. `--wn-surface`
    // appears three times in this sheet and `--wn-motion-duration` four times in one `transition`.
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
    // A tidying pass that collapses `--wn-fg-muted-strong` into `--wn-fg-muted` drops the step
    // position, the `Locked` marker and the score readout below the documented 7:1 requirement, in
    // one line that looks like cleanup.
    expect(Object.keys(TOKEN_DEFAULTS)).toContain('--wn-fg-muted-strong');
    expect(TOKEN_DEFAULTS['--wn-fg-muted-strong']).toBe('#424a57');
    expect(Object.keys(TOKEN_DEFAULTS)).not.toContain('--wn-fg-muted');
    expect(scan.references.some((reference) => reference.token === '--wn-fg-muted-strong')).toBe(
      true,
    );
  });

  it('declares none of the prohibited things, and names the rule if it ever does', () => {
    // One assertion over the whole prohibition list rather than eleven, so adding a rule to the list
    // is enough to enforce it and there is no second place to remember.
    expect(findProhibitedDeclarations(source)).toEqual([]);
  });

  it('reveals no control on hover or on focus', () => {
    // A control that appears on hover does not exist for a learner on a touch screen, a switch or a
    // keyboard — and on this widget the two step controls are the ONLY way to move through the
    // activity, so a reveal rule here does not degrade the experience, it removes it.
    expect(revealedOnInteraction(source)).toEqual([]);
    // The complement, so "no reveal" is not satisfied by a stylesheet with no state rules at all:
    // the focus ring is genuinely declared, and it is the whole of what focus changes.
    expect(stripComments(source)).toMatch(/:focus-visible[^{]*\{[^}]*outline:/);
  });

  it('hides a non-current step with `display: none` on the container’s OWN wrapper', () => {
    // THE ONE PROHIBITED-LOOKING DECLARATION THAT IS REQUIRED, ASSERTED PRESENT. Its disappearance
    // is the failure nothing else in this file would see: `opacity: 0` and `left: -9999px` both
    // leave the child in the accessibility tree and in the tab order, which is a keyboard trap with
    // no visible cause — a learner tabs forward and lands inside a question they cannot see.
    const declarations = stripComments(source);
    expect(declarations).toMatch(/\.step\.is-hidden\s*\{[^}]*display:\s*none/);
    // …and the selector is the CONTAINER'S OWN node. Nothing here selects, styles or reaches
    // through to the assigned child, which is CONTAINER-017 in the stylesheet.
    expect(declarations).not.toMatch(/::slotted/);
    expect(declarations).not.toMatch(/::part/);
  });

  it('transitions only the four properties A-15 permits', () => {
    // A CLOSED SET RATHER THAN A BAN ON `transform`. What transitions here is a control's own chrome
    // as a pointer passes; the step change itself is instantaneous, per the stylesheet's header
    // entry 3.
    const transitioned = transitionedProperties(source);
    expect(transitioned.length).toBeGreaterThan(0);
    expect(transitioned.filter((property) => !TRANSITIONABLE.includes(property))).toEqual([]);
  });

  it('lets a label wrap and lets a control grow, which absence 3 depends on', () => {
    // THE TWO RULES WHOSE FAILURE IS A MISSING DECLARATION, so no prohibition scan can express them.
    //
    // Without `overflow-wrap: anywhere`, the first long compound an author writes forces a
    // horizontal blowout, and the next person to look at the layout adds `overflow: hidden` — the
    // truncation the whole prohibition list exists to prevent, arriving as a fix for a symptom.
    //
    // Without `min-block-size` being a FLOOR, a wrapped control label would be clipped by the very
    // declaration that gives the control its 44px target.
    const declarations = stripComments(source);
    expect(declarations).toMatch(/\.step-heading\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(declarations).toMatch(/\.step-control\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(declarations).toMatch(
      /\.step-control\s*\{[^}]*min-block-size:\s*var\(--wn-target-min, 44px\)/,
    );
  });

  it('uses logical properties so the controls swap with the writing direction', () => {
    // The content language arrives from the host and includes Arabic and Hebrew. A hardcoded
    // physical direction gets the two step controls' visual order exactly backwards in a
    // right-to-left script, and gets it backwards silently.
    const declarations = stripComments(source);
    expect(declarations).toMatch(/border-inline-start:/);
    expect(declarations).toMatch(/margin-block/);
    expect(declarations).toMatch(/padding-inline:/);
    for (const physical of [
      /(?:^|[^-\w])margin-left\s*:/,
      /(?:^|[^-\w])margin-right\s*:/,
      /(?:^|[^-\w])padding-left\s*:/,
      /(?:^|[^-\w])padding-right\s*:/,
      /(?:^|[^-\w])border-left\s*:/,
      /(?:^|[^-\w])border-right\s*:/,
    ]) {
      expect(declarations, `${physical} is a physical direction`).not.toMatch(physical);
    }
  });
});

describe('the checkers report a violation when there is one — proven, not assumed', () => {
  it('reports a missing fallback, a disagreeing one, and an unknown token, by kind', () => {
    expect(scanTokenReferences('a { color: var(--wn-fg); }').violations).toEqual([
      { token: '--wn-fg', kind: 'missing-fallback' },
    ]);
    expect(
      scanTokenReferences('a { color: var(--wn-fg, #000000); }').violations.map((v) => v.kind),
    ).toEqual(['disagrees']);
    expect(
      scanTokenReferences('a { color: var(--wn-fg-muted, #545c69); }').violations.map(
        (v) => v.kind,
      ),
    ).toEqual(['unknown-token']);
  });

  it('accepts the correct reference, so the scan distinguishes rather than rejecting everything', () => {
    expect(scanTokenReferences('a { color: var(--wn-fg, #16191d); }').violations).toEqual([]);
    // …and it accepts the wrapped font stack, which is the only fallback long enough to wrap and is
    // the one a whitespace-sensitive comparison would fail on.
    expect(
      scanTokenReferences(
        "a { font-family: var(\n  --wn-font-sans,\n  system-ui,\n  -apple-system,\n  'Segoe UI',\n  Roboto,\n  'Helvetica Neue',\n  Arial,\n  sans-serif\n); }",
      ).violations,
    ).toEqual([]);
  });

  it('reports the studio’s weaker token spliced into the REAL stylesheet', () => {
    // THE TIDY-UP THIS FILE EXISTS TO CATCH, manufactured at the position it would really be made:
    // somebody notices two nearly identical token names and collapses them.
    const damaged = source.replace(
      'color: var(--wn-fg-muted-strong, #424a57);',
      'color: var(--wn-fg-muted, #545c69);',
    );
    expect(damaged).not.toBe(source);
    const violations = scanTokenReferences(damaged).violations;
    expect(violations.map((v) => `${v.token}:${v.kind}`)).toContain('--wn-fg-muted:unknown-token');
  });

  it('reports a fallback stripped out of the REAL stylesheet', () => {
    const damaged = source.replace(
      'background-color: var(--wn-surface-panel, #f1f3f5);',
      'background-color: var(--wn-surface-panel);',
    );
    expect(damaged).not.toBe(source);
    expect(
      scanTokenReferences(damaged).violations.filter((v) => v.kind === 'missing-fallback'),
    ).toEqual([{ token: '--wn-surface-panel', kind: 'missing-fallback' }]);
  });

  it('reports each prohibited declaration by rule name, in the shape it would be written', () => {
    const named = (text) => findProhibitedDeclarations(text).map(({ rule }) => rule);
    expect(named('@media (prefers-reduced-motion: reduce) { .a { b: c; } }')).toEqual([
      'preference-media-query',
      'any-media-query',
    ]);
    expect(named('.a { border-radius: 4px; }')).toEqual(['border-radius']);
    expect(named('.a { text-overflow: ellipsis; }')).toEqual(['text-truncation']);
    expect(named('.a { overflow: hidden; }')).toEqual(['clipped-child']);
    expect(named('.a { overflow-y: auto; }')).toEqual(['inner-scroll-container']);
    expect(named('.a { max-inline-size: 640px; }')).toEqual(['fixed-max-inline-size']);
    expect(named('.a { block-size: 320px; }')).toEqual(['fixed-block-size']);
    expect(named('.a:disabled { opacity: 0.5; }')).toEqual(['disabled-control']);
    expect(named('.a::before { content: counter(step); }')).toEqual(['css-generated-position']);
    expect(named('.a { transform: translateX(100%); }')).toEqual(['step-change-motion']);
    expect(named('@keyframes slide { from { opacity: 0; } }')).toEqual(['step-change-motion']);
  });

  it('does not report the declarations this stylesheet genuinely contains', () => {
    // The checker must DISTINGUISH. Every one of these is in `src/styles.css` and every one is one
    // edit away from a violation.
    expect(
      findProhibitedDeclarations('.a { min-block-size: var(--wn-target-min, 44px); }'),
    ).toEqual([]);
    expect(findProhibitedDeclarations('.a { line-height: 1.5; }')).toEqual([]);
    expect(findProhibitedDeclarations('.a { inline-size: 100%; }')).toEqual([]);
    expect(findProhibitedDeclarations('.step.is-hidden { display: none; }')).toEqual([]);
    expect(findProhibitedDeclarations('.a { overflow-wrap: anywhere; }')).toEqual([]);
    // …and the exempted one: `max-inline-size: 100%` constrains the WIDGET to its container, which
    // is the opposite of what L-1 forbids.
    expect(findProhibitedDeclarations('.a { max-inline-size: 100%; }')).toEqual([]);
  });

  it('injects each prohibition into the REAL stylesheet and reports it there', () => {
    // A checker can be correct on a five-line fragment and still miss the same defect at the bottom
    // of a four-hundred-line file — a mis-anchored regex is the usual way. The anchor is a real rule
    // and the damage is made where a real change would be made.
    const anchor = '.step.is-hidden {\n  display: none;\n}';
    expect(source, 'the anchor must exist').toContain(anchor);

    for (const [payload, rule] of [
      [
        '.step.is-hidden {\n  display: none;\n  transform: translateX(-100%);\n}',
        'step-change-motion',
      ],
      ['.step.is-hidden {\n  display: none;\n  border-radius: 4px;\n}', 'border-radius'],
      ['.step.is-hidden {\n  display: none;\n  block-size: 400px;\n}', 'fixed-block-size'],
      ['.step.is-hidden {\n  display: none;\n  overflow-y: auto;\n}', 'inner-scroll-container'],
    ]) {
      const damaged = source.replace(anchor, payload);
      expect(damaged, 'the manufacture must change the source').not.toBe(source);
      expect(findProhibitedDeclarations(damaged).map(({ rule: found }) => found)).toEqual([rule]);
    }
  });

  it('reports the hover-reveal that would make this widget unoperable', () => {
    // Manufactured on the real control, because a reveal arrives as an edit to a state rule that
    // already exists rather than as a new block at the end of the file.
    const anchor =
      '.step-control:hover {\n  background-color: var(--wn-surface-panel, #f1f3f5);\n}';
    expect(source).toContain(anchor);
    const damaged = source.replace(
      anchor,
      '.controls .step-control {\n  display: none;\n}\n\n.controls:hover .step-control {\n  display: inline-flex;\n}',
    );
    expect(damaged).not.toBe(source);
    expect(revealedOnInteraction(damaged)).toEqual(['.controls:hover .step-control']);
  });

  it('reports a transition of a property A-15 does not permit', () => {
    expect(transitionedProperties('.a { transition: inline-size 120ms linear; }')).toEqual([
      'inline-size',
    ]);
    const damaged = source.replace(
      'transition:\n    opacity var(--wn-motion-duration, 120ms) linear,',
      'transition:\n    block-size var(--wn-motion-duration, 120ms) linear,\n    opacity var(--wn-motion-duration, 120ms) linear,',
    );
    expect(damaged).not.toBe(source);
    expect(transitionedProperties(damaged)).toContain('block-size');
  });

  it('reports a `::slotted` rule spliced into the REAL stylesheet', () => {
    // CONTAINER-017 IN THE STYLESHEET. A `::slotted` rule is the container styling somebody else's
    // element, which is the coupling this package's whole design is arranged to make unreachable —
    // and it is the single most inviting edit here, because a container that could tidy its
    // children's margins would look better on every page it appears on.
    const damaged = `${source}\n::slotted(*) {\n  margin-block: 0;\n}\n`;
    expect(damaged).not.toBe(source);
    expect(stripComments(damaged)).toContain('::slotted');
    expect(stripComments(source)).not.toContain('::slotted');
  });

  it('reports a physical direction spliced into the REAL stylesheet', () => {
    const damaged = source.replace(
      'padding-inline: var(--wn-space-sm, 8px);',
      'padding-left: var(--wn-space-sm, 8px);',
    );
    expect(damaged).not.toBe(source);
    expect(stripComments(damaged)).toMatch(/(?:^|[^-\w])padding-left\s*:/);
    expect(stripComments(source)).not.toMatch(/(?:^|[^-\w])padding-left\s*:/);
  });

  it('the element renders the step position and the lock marker as TEXT', () => {
    // Absence 8's complement, and the only assertion in this file whose subject is `src/index.js`.
    // "No CSS counter" is also true of a widget that shows no position at all, which is a different
    // defect with the same passing scan.
    const element = readFileSync(ELEMENT, 'utf8');
    expect(element).toContain('step-status');
    expect(element).toContain('step-locked');
    expect(element).toContain("'step.position'");
  });
});
