// The W-2 enforcement for the Short Answer, plus the five absences this widget's stylesheet is
// required to have and the one presence its whole prohibition rests on.
//
// WHY THIS IS A TEST RATHER THAN A PARAGRAPH. A constraint enforced by a sentence in a document
// is a convention, and every rule below fails SILENTLY on the deployment nobody is watching. A
// widget on a genuinely bare page has no token layer, so `var(--wn-fg)` with nothing behind it
// resolves to the initial value and the text collapses at the same moment the background does —
// and every test that happens to have the viewer loaded still passes. This file is the
// transcribed counterpart of `widgets/rating/test/token-fallbacks.test.js`, including its
// comment-stripping idiom and its anti-vacuity block.
//
// THE EXPECTED VALUES ARE TRANSCRIBED FROM THE DESIGN CONTRACT AND ARE NOT DERIVED FROM THE FILE
// UNDER TEST. The contract is the design contract written for the first widget, the MCQ; every
// later widget inherits its tokens and adds none. A list read out of its subject is satisfied by
// any subject; transcribing means
// deleting a declaration fails here, and changing a fallback to a value the contract does not
// carry fails here too.
//
// ── THE FIVE ABSENCES, AND WHY EACH ONE IS CHECKED HERE RATHER THAN REVIEWED ──
//
//   1. NO PREFERENCE MEDIA QUERY (`A11Y-012`, UI-SPEC A-18). A widget determining reduced motion
//      by reading its own environment is a conformance violation that works PERFECTLY IN A
//      MANUAL TEST — the reviewer's own machine answers the query and the rendering does the
//      right thing in front of them. In an embedded deployment the widget's environment is not
//      the learner's: a field inside an LMS frame would be reading the LMS's chrome, not the
//      person answering the question. Both preferences arrive from the host as pushed
//      properties. The studio's stylesheet carries such a query and is correct to, because the
//      studio is the host; nothing extends that permission here.
//   2. NO BORDER RADIUS, BECAUSE NO RADIUS TOKEN EXISTS. Measured against `04-UI-SPEC.md`:
//      § Spacing Scale enumerates the widths exempt from the multiple-of-four rule and a radius
//      is not among them; § Color and § Typography name none either. A rounded corner here would
//      be a hardcoded number inside a stylesheet that is otherwise entirely token-referenced,
//      and the next widget would copy it. The temptation is real on this widget in a way it is
//      not on the others: a text input and a filled submit button are the two controls every
//      design system in the world rounds.
//   3. **NO TRUNCATION OF THE LEARNER'S OWN TEXT, IN ANY SURFACE THE LEARNER READS. THIS IS THE
//      ENTRY THAT IS THIS WIDGET'S OWN AND IT IS THE SHARPEST VERSION OF THE RULE IN THE LINE.**
//      The Rating's version is about a scale LABEL, which is the author's; truncating it shows a
//      learner a different question. Here the truncated string would be the LEARNER'S ANSWER,
//      rendered back to them in the confirmation region under a heading that says it was
//      recorded. A truncated answer is a different answer, it is asserted to them as the thing
//      that was taken down, and there is no signal anywhere — not on screen, not in the
//      telemetry, not in the stored record — that what they are reading is a prefix. `STATE-016`
//      forbids trimming the stored value; this is the same prohibition arriving through CSS,
//      where no requirement about state can see it.
//   4. NO CLIPPED OVERFLOW. The same rule as 3 by another spelling, and the one somebody reaches
//      for FIRST: an answer with a very long unbroken run in it — a URL, a chemical name, a
//      German compound — pushes the confirmation region wide, and `overflow: hidden` makes the
//      layout look right again while silently cutting the learner's words off. The correct fix
//      is in the presence below.
//   5. NO FIXED BLOCK SIZE AND NO MAXIMUM INLINE SIZE OF THE WIDGET'S OWN (`L-1`). The viewer
//      owns page width and the widget owns none of it. A text field is the element it is most
//      tempting to give a fixed width, and a fixed width on this widget is absence 4 with an
//      extra step.
//
// ── AND ONE PRESENCE, WHICH IS THIS FILE'S OWN ──
//
//   THE LEARNER'S ANSWER IS RENDERED BACK WITH ITS WHITESPACE INTACT AND ITS LONG WORDS WRAPPED
//   RATHER THAN CLIPPED. This is the one rule here whose failure is an ABSENCE of a declaration,
//   so a prohibition scan cannot express it and it needs its own case. Two declarations carry
//   it, and they are two halves of one claim:
//
//     `white-space: pre-wrap` — the answer is shown as the learner typed it. HTML collapses runs
//     of whitespace by default, so without this declaration a learner who indented a line or
//     left a double space is shown something they did not write, in the region that claims to be
//     quoting them back. The stored record and the telemetry payload both keep the original;
//     collapsing it here would make the ONE surface the learner can check disagree with the two
//     they cannot.
//
//     `overflow-wrap: anywhere` — a long unbroken run breaks rather than overflowing. This is
//     what makes absence 4 sustainable: without it, the first URL a learner pastes forces a
//     horizontal blowout, and the next person to look at the layout adds `overflow: hidden` and
//     cuts the answer off. Prohibiting the clip without supplying the wrap is prohibiting the
//     symptom.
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

/** This widget's own stylesheet alone, for the cases that damage a position in it. */
const OWN_SOURCE = readFileSync(STYLES, 'utf8');
// The widget's own stylesheet and widget-base's shared UI sheet, which it adopts: together they
// are every rule the widget renders with, so the token contract is asserted over both.
const source = `${readFileSync(STYLES, 'utf8')}\n${UI_CSS}`;

/**
 * Every token this contract documents, with its documented default.
 *
 * TRANSCRIBED FROM `04-UI-SPEC.md`. Every value here was read out of the contract's tables and
 * not out of `src/styles.css`; a test that read its expectation from the file under test would
 * assert only that the file equals itself.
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
 * have. Carrying it here would make a text field referencing a flip duration a legal reference,
 * and it is not one.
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
 * The tokens the Short Answer's styles are required to reference.
 *
 * ASSERTED AS A SET RATHER THAN AS A COUNT, which is what makes this fail in both directions: a
 * token disappearing from the stylesheet is as much a defect as a token appearing with a bad
 * fallback, and a count is satisfied by one of each.
 *
 * ── THE TWO DIFFERENCES FROM THE RATING'S LIST, AND WHY EACH IS A DECISION ──
 *
 *   `--wn-on-accent` IS HERE AND IS NOT IN THE RATING'S. This widget has the only accent-FILLED
 *   control in the line — the submit button, which is its single visual anchor under UI-SPEC L-0.
 *   A filled control needs a foreground colour that is legible on the fill, and that is exactly
 *   what the token is for. The Rating's list excludes it with the note "no filled control exists
 *   in this widget"; the note is what makes its arrival here a difference rather than a drift.
 *
 *   `--wn-space-xs` IS NOT HERE AND IS IN THE RATING'S. A rating scale lays out a row of points
 *   with the tightest gap in the scale between a radio and its label. This widget's smallest gap
 *   is `sm`: there is no element pair here that sits four pixels apart, and referencing `xs`
 *   anyway would be spending a token to express nothing.
 *
 * NINE DOCUMENTED TOKENS ARE DELIBERATELY NOT IN THIS LIST, each for a reason:
 *
 *   `--wn-border-subtle`   — at 1.65:1 it fails outright as a control boundary, and the field's
 *                            boundary IS the control.
 *   `--wn-border-width-strong` — applied by `index.js` as a pushed-preference declaration under
 *                            `A-19`, not by this stylesheet. The sheet reads `--wn-border-width`
 *                            and the preference re-points it, which is what keeps one code path
 *                            for both.
 *   `--wn-accent-tint`     — the accent is reserved here for the submit fill and the focus ring,
 *                            and neither is a tint.
 *   `--wn-on-danger`       — no destructive control exists. A notice is a tinted panel with a
 *                            rail, not a button.
 *   `--wn-surface-sunken`  — the studio's nested repeat-item surface. Unused at runtime.
 *   `--wn-font-mono`       — nothing here renders code. The prompt's Markdown takes the
 *                            renderer's own class-prefixed treatment, and the learner's answer
 *                            is body text rather than code, however code-like it looks.
 *   `--wn-line-height-label`, `--wn-font-weight-regular` — inherited from the body role rather
 *                            than restated; a restatement would be a second place for one value.
 *   `--wn-space-2xl`, `--wn-space-3xl`, `--wn-font-size-display`, `--wn-line-height-display` —
 *                            nothing in a short-answer field is display-sized or that far apart.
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
  '--wn-space-xl',
  '--wn-space-xs',
  '--wn-success',
  '--wn-success-tint',
  '--wn-surface',
  '--wn-surface-panel',
  '--wn-target-min',
]);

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
 * its own rules at length. The naive version of this scan was found reporting a file as
 * violating the rules it explains, and in a repository whose files argue for their own
 * constraints that is wrong in general rather than once.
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
    requirement: 'UI-SPEC L-3 / STATE-016 — a truncated answer is a different answer',
    pattern: /(?:text-overflow\s*:|-webkit-line-clamp\s*:)/g,
  },
  {
    rule: 'clipped-label',
    requirement: 'UI-SPEC L-3 — hidden overflow cuts the learner’s words off without saying so',
    pattern: /overflow(?:-inline|-block|-x|-y)?\s*:\s*hidden/g,
  },
  {
    // A MAXIMUM INLINE SIZE EXPRESSED AS A LENGTH, WHICH IS NOT THE SAME THING AS A MAXIMUM
    // INLINE SIZE, AND THE DISTINCTION IS A FALSE POSITIVE THE RATING'S COPY OF THIS RULE
    // PRODUCED ON ITS FIRST RUN. Its first version matched `max-inline-size` at all, and fired on
    // `.wn-md__pre { max-inline-size: 100%; overflow-x: auto; }` — the Markdown renderer's
    // preformatted block, where the declaration means "never exceed your container" and is paired
    // with a scroll. That is the OPPOSITE of what `L-1` forbids: `L-1` is about the widget
    // constraining the page, and `100%` constrains the widget to whatever the page gave it.
    //
    // So what is matched is a length: `40ch`, `640px`, `30rem`. A percentage is not a length here
    // and is deliberately not matched. The `ch` unit is worth naming separately on this widget:
    // a width in characters is a width in ENGLISH characters, and the field carries no `size`
    // attribute for the same reason.
    rule: 'fixed-max-inline-size',
    requirement: 'UI-SPEC L-1 — the viewer owns page width and this widget owns none of it',
    pattern: /max-(?:inline-size|width)\s*:[^;{}]*\d+(?:px|rem|em|ch|ex|vw|vmin|vmax|pt|cm|mm|in)/g,
  },
  {
    // The leading class excludes `-`, so `min-block-size` (the 44px target FLOOR, which cannot
    // truncate anything) and `line-height` are not matched. A floor grows with its content; a
    // fixed size clips it.
    rule: 'fixed-block-size',
    requirement: 'UI-SPEC L-1 — a fixed block size clips an answer the moment it runs long',
    pattern: /(?:^|[^-\w])(?:block-size|height)\s*:\s*\d+(?:px|rem|em|vh|vmin|vmax|pt|cm|mm|in)/g,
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
    // the sibling property directly. `--wn-motion-duration` appears four times in the submit
    // button's `transition` alone, and `--wn-accent` four times across the sheet.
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
    // One assertion over the whole prohibition list rather than seven, so adding a rule to the
    // list is enough to enforce it and there is no second place to remember.
    expect(findProhibitedDeclarations(source)).toEqual([]);
  });

  it('renders the learner’s answer with its whitespace intact and its long words wrapped', () => {
    // THE ONE RULE HERE WHOSE FAILURE IS A MISSING DECLARATION, so no prohibition scan can
    // express it. Both halves are asserted because they are two halves of one claim, and each
    // fails differently.
    //
    // Without `white-space: pre-wrap`, HTML collapses runs of whitespace and the confirmation
    // region shows a learner something they did not write, under a heading saying it was
    // recorded — while the stored record and the telemetry payload both keep the original, so
    // the one surface the learner CAN check disagrees with the two they cannot.
    //
    // Without `overflow-wrap: anywhere`, the first pasted URL blows the layout out sideways, and
    // the next person to look at it adds `overflow: hidden` — which is the truncation the whole
    // prohibition list above exists to prevent, arriving as a fix for a symptom.
    const declarations = stripComments(source);
    expect(declarations).toMatch(/\.recorded-answer\s*\{[^}]*white-space:\s*pre-wrap/);
    expect(declarations).toMatch(/\.recorded-answer\s*\{[^}]*overflow-wrap:\s*anywhere/);
    // And the negative half of the same rule, stated separately: the region that holds a
    // learner's words carries no clip of any kind. `findProhibitedDeclarations` says this of the
    // whole sheet; this says it of the rule block by name, so a clip added THERE fails with a
    // message about the answer rather than about the file.
    const [answerRule] = declarations.match(/\.recorded-answer\s*\{[^}]*\}/) ?? [];
    expect(answerRule).toBeTypeOf('string');
    expect(findProhibitedDeclarations(answerRule)).toEqual([]);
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
    // The departure argued at `TOKEN_DEFAULTS`, asserted rather than asserted-about. A text field
    // referencing a flip duration would be referencing a token named after an animation it does
    // not have, and the reference would resolve to nothing on a bare page.
    const { violations } = scanTokenReferences(
      '.field { transition: opacity var(--wn-motion-duration-flip, 240ms) linear; }',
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
    // is manufactured by damaging the real source, and the reference chosen is deliberately the
    // LAST token reference in the stylesheet: at the time this was written it sat at character
    // 4,983 of a 5,118-character comment-stripped file, which is the position a scan that stops
    // early never reaches.
    //
    // THE DAMAGE IS DONE TO THE COMMENT-STRIPPED SOURCE, and the reason is a defect the
    // Flashcard's copy of this case caught on its first run: a stylesheet that EXPLAINS a
    // fallback above the rule carrying it has the literal in prose BEFORE it has it in a
    // declaration, and `String.replace` takes the first occurrence — so damaging the raw source
    // damages a comment, which the scan strips, which makes the case assert that a stylesheet
    // with no defect in it has no defect in it.
    const declarations = stripComments(OWN_SOURCE);
    const target = 'var(--wn-fg-muted-strong, #424a57)';
    expect(declarations.split(target)).toHaveLength(2);
    expect(declarations.lastIndexOf(target)).toBeGreaterThan(declarations.length * 0.9);

    const manufactured = declarations.replace(target, 'var(--wn-fg-muted-strong)');
    expect(manufactured, 'the manufacture must actually change a declaration').not.toBe(
      declarations,
    );

    const { violations } = scanTokenReferences(manufactured);
    expect(violations).toEqual([{ token: '--wn-fg-muted-strong', kind: 'missing-fallback' }]);
  });

  it('catches a fallback changed to the studio’s value in the REAL stylesheet', () => {
    // The other direction, and the one that is invisible in every environment that has a token
    // layer. `--wn-accent` is `#154a9e` in a widget and `#1a5fbf` in the studio; a tidying pass
    // that reconciled them would drop the submit button's fill and the focus ring below the
    // documented contrast and nothing would look wrong.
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
    const manufactured = `${source}\nconst LEAK = css\`@media (prefers-reduced-motion: reduce) { .submit { transition: none; } }\`;\n`;
    const findings = findProhibitedDeclarations(manufactured);
    expect(findings.map((finding) => finding.rule)).toEqual([
      'preference-media-query',
      'any-media-query',
    ]);
    expect(findings[0].requirement).toContain('A11Y-012');
  });

  it('catches a radius, a truncation, a clip and a fixed size, each by its own rule', () => {
    const radius = findProhibitedDeclarations('.field { border-radius: 8px; }');
    expect(radius.map((finding) => finding.rule)).toEqual(['border-radius']);

    const truncation = findProhibitedDeclarations('.recorded-answer { text-overflow: ellipsis; }');
    expect(truncation.map((finding) => finding.rule)).toEqual(['text-truncation']);

    const clipped = findProhibitedDeclarations('.recorded-answer { overflow: hidden; }');
    expect(clipped.map((finding) => finding.rule)).toEqual(['clipped-label']);
    expect(clipped[0].requirement).toContain('L-3');

    const fixed = findProhibitedDeclarations('.entry { max-inline-size: 40ch; }');
    expect(fixed.map((finding) => finding.rule)).toEqual(['fixed-max-inline-size']);
    expect(fixed[0].requirement).toContain('L-1');

    const tall = findProhibitedDeclarations('.field { block-size: 44px; }');
    expect(tall.map((finding) => finding.rule)).toEqual(['fixed-block-size']);
  });

  it('catches the truncation THIS widget would most plausibly grow, on the learner’s own answer', () => {
    // Not a generic case, and not the Rating's. There the clamp lands on an author's scale label.
    // Here it lands on `.recorded-answer` — the region that renders a learner's words back to
    // them — and it is what somebody reaches for the first time an answer runs to four lines and
    // the confirmation region looks untidy. The edit turns a recorded answer into a prefix of one
    // while the heading above it still says the answer was recorded, and nothing downstream
    // disagrees, because the stored record and the payload are both intact.
    const manufactured = `${source}\nconst CLAMP = css\`.recorded-answer { display: -webkit-box; -webkit-line-clamp: 3; overflow: hidden; }\`;\n`;
    const findings = findProhibitedDeclarations(manufactured);
    expect(findings.map((finding) => finding.rule).sort()).toEqual([
      'clipped-label',
      'text-truncation',
    ]);
    expect(findings.find((finding) => finding.rule === 'text-truncation').requirement).toContain(
      'STATE-016',
    );
  });

  it('catches the whitespace collapse spliced into the REAL rule, which no prohibition scan sees', () => {
    // ANTI-VACUITY FOR THE PRESENCE CASE. Both of its assertions have the form "this declaration
    // is here", which is satisfied forever by a regex that matches anything — so the real rule is
    // damaged and the same expressions are asserted to stop matching. Two damages, because the
    // two halves fail independently and a single one would leave the other unproved.
    //
    // ── THE DAMAGE IS APPLIED INSIDE THE RULE BLOCK, AND THAT IS A DEFECT THIS CASE PRODUCED ON
    //    ITS FIRST RUN RATHER THAN A PRECAUTION ──
    //
    // The first version called `String.replace('overflow-wrap: anywhere;', …)` on the whole
    // stylesheet. `String.replace` takes the FIRST occurrence, and this stylesheet has FOUR — the
    // prompt, the hint, the recorded answer and the notice all wrap long words, because all four
    // can receive a string somebody else wrote. So the manufacture damaged `.prompt`, the
    // assertion about `.recorded-answer` went on matching, and the case reported that a rule it
    // had not touched was still intact. It failed loudly here only because the expectation was
    // `not.toMatch`; a case written the other way round would have passed and proved nothing.
    //
    // So the rule block is extracted, damaged, and spliced back — which also means the case fails
    // if `.recorded-answer` is ever renamed, rather than quietly damaging some other selector's
    // declaration and continuing.
    const declarations = stripComments(source);
    const [answerRule] = declarations.match(/\.recorded-answer\s*\{[^}]*\}/) ?? [];
    expect(answerRule, 'the rule block must be findable before it can be damaged').toBeTypeOf(
      'string',
    );
    expect(declarations.split('overflow-wrap: anywhere;').length - 1).toBeGreaterThan(1);

    const collapsed = declarations.replace(
      answerRule,
      answerRule.replace('white-space: pre-wrap;', 'white-space: normal;'),
    );
    expect(collapsed).not.toBe(declarations);
    expect(collapsed).not.toMatch(/\.recorded-answer\s*\{[^}]*white-space:\s*pre-wrap/);

    const unwrapped = declarations.replace(
      answerRule,
      answerRule.replace('overflow-wrap: anywhere;', 'overflow-wrap: normal;'),
    );
    expect(unwrapped).not.toBe(declarations);
    expect(unwrapped).not.toMatch(/\.recorded-answer\s*\{[^}]*overflow-wrap:\s*anywhere/);
    // …and the three sibling wraps are untouched, which is what says the damage landed where it
    // was aimed rather than merely landing somewhere.
    expect(unwrapped.split('overflow-wrap: anywhere;').length - 1).toBe(
      declarations.split('overflow-wrap: anywhere;').length - 2,
    );
  });

  it('does not report a prohibited declaration that lives only in a comment', () => {
    // The stylesheet explains every one of these prohibitions directly above the rule that
    // honours it. Without the stripper the module's own argument would be its own violation.
    expect(findProhibitedDeclarations('/* never border-radius: 8px; here */')).toEqual([]);
    expect(findProhibitedDeclarations('// no text-overflow: ellipsis; anywhere')).toEqual([]);
    // …and the stripper is not a licence to hide one: the same text in a declaration is caught.
    expect(
      findProhibitedDeclarations('// no radius\n.field { border-radius: 8px; }').map((f) => f.rule),
    ).toEqual(['border-radius']);
  });

  it('does not report a legitimate sizing declaration as a fixed size', () => {
    // THE FALSE POSITIVES THIS RULE ACTUALLY PRODUCED IN THE ANALOG, kept as cases rather than
    // fixed and forgotten. Every literal below is verbatim from a stylesheet in this repository.
    // The checker must DISTINGUISH rather than reject everything it is shown, and the first
    // version of the `L-1` rule did not: it reported the Markdown renderer's preformatted block,
    // where `max-inline-size: 100%` beside `overflow-x: auto` is the declaration that stops a
    // wide code block blowing out the layout, as the widget constraining the page.
    expect(findProhibitedDeclarations('.wn-md__pre { max-inline-size: 100%; }')).toEqual([]);
    expect(findProhibitedDeclarations('.root { inline-size: 100%; }')).toEqual([]);
    // A FLOOR IS NOT A CEILING. `min-block-size` is the 44px target minimum, which grows with its
    // content and cannot truncate anything — and on this widget it is what keeps the submit
    // control at the target size without capping it.
    expect(
      findProhibitedDeclarations('.submit { min-block-size: var(--wn-target-min, 44px); }'),
    ).toEqual([]);
    expect(findProhibitedDeclarations('.field { min-inline-size: 0; }')).toEqual([]);
    // And `line-height` contains `height`, which is why the block-size rule excludes a preceding
    // hyphen rather than matching the bare word.
    expect(
      findProhibitedDeclarations('.root { line-height: var(--wn-line-height-body, 1.5); }'),
    ).toEqual([]);
  });
});
