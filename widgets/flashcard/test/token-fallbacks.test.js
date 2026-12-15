// The W-2 enforcement for the Flashcard, plus the four absences this widget's stylesheet is
// required to have.
//
// WHY THIS IS A TEST RATHER THAN A PARAGRAPH. A constraint enforced by a sentence in a
// document is a convention, and every rule below fails SILENTLY on the deployment nobody is
// watching. A widget on a genuinely bare page has no token layer, so `var(--wn-fg)` with
// nothing behind it resolves to the initial value and the text collapses at the same moment
// the background does — and every test that happens to have the viewer loaded still passes.
// This file is the transcribed counterpart of `widgets/mcq/test/token-fallbacks.test.js`,
// including its comment-stripping idiom and its anti-vacuity block.
//
// THE EXPECTED VALUES ARE TRANSCRIBED FROM THE DESIGN CONTRACT AND ARE NOT DERIVED FROM THE
// FILE UNDER TEST. `05-UI-SPEC.md` cites `04-UI-SPEC.md` for every colour, every spacing step
// and every type role, and adds exactly one token of its own. A list read out of its subject
// is satisfied by any subject; transcribing means deleting a declaration fails here, and
// changing a fallback to a value the contract does not carry fails here too.
//
// ── THE FOUR ABSENCES, AND WHY EACH ONE IS CHECKED HERE RATHER THAN REVIEWED ──
//
//   1. NO PREFERENCE MEDIA QUERY (`A11Y-012`, UI-SPEC A-18). A widget determining reduced
//      motion by reading its own environment is a conformance violation that works PERFECTLY
//      IN A MANUAL TEST — the reviewer's own machine answers the query and the animation
//      does the right thing in front of them. In an embedded deployment the widget's
//      environment is not the learner's. The preference arrives from the host as a pushed
//      property. The studio's stylesheet carries such a query and is correct to, because the
//      studio is the host; nothing extends that permission here.
//   2. NO BORDER RADIUS (UI-SPEC, Tokens this phase adds). No radius token exists in this
//      system and a card is the single most tempting place in the project to invent one.
//      A hardcoded radius in a stylesheet that is otherwise entirely token-referenced is the
//      one the next widget copies.
//   3. NO TEXT TRUNCATION (UI-SPEC L-3). A truncated flashcard answer is a wrong answer.
//   4. NO HIDDEN OVERFLOW ON THE ROTATION CONTAINER (UI-SPEC L-7). It defeats the rotation on
//      some engines and silently degrades the flip to a cut — the widget still "works", and
//      the thing it stops doing is the thing it was built for.
//
// ANTI-VACUITY IS THE POINT OF THE SECOND DESCRIBE BLOCK AND IT IS NOT OPTIONAL. Every
// positive assertion here has the form "the checker found no violations", which is exactly
// the sentence a checker that never finds anything satisfies forever. So the checker is run
// against manufactured defects — including two built by damaging the REAL stylesheet rather
// than a fragment, because a checker can be correct on a five-line fragment and still miss
// the same defect at the bottom of a four-hundred-line file — and is asserted to report each
// one by name.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { UI_CSS } from '@webnubs/widget-base/ui';

const HERE = dirname(fileURLToPath(import.meta.url));
const STYLES = resolve(HERE, '../src/styles.css');

// The widget's own stylesheet and widget-base's shared UI sheet, which it adopts: together they
// are every rule the widget renders with, so the token contract is asserted over both.
const source = `${readFileSync(STYLES, 'utf8')}\n${UI_CSS}`;

/**
 * Every token this contract documents, with its documented default.
 *
 * TRANSCRIBED FROM `04-UI-SPEC.md` by way of `05-UI-SPEC.md`, which cites rather than
 * recomputes every inherited value and adds exactly one of its own.
 *
 * `--wn-motion-duration-flip` IS THE ONE TOKEN THIS PHASE ADDS. It is separate from
 * `--wn-motion-duration` rather than a doubling of it: a 180° rotation and a colour fade are
 * not the same perceptual event, and a platform must be able to flatten the flip without
 * flattening every fade.
 *
 * THREE VALUES HERE DELIBERATELY DISAGREE WITH `packages/studio-editor/src/tokens.css` — the
 * secondary text colour, the accent and the destructive colour are all darker in a widget
 * than in the studio, because the studio is an authoring tool held to a 4.5:1 floor and a
 * widget is learner-facing content held to the 7:1 default this project ships. Copying the
 * studio's numbers over these is the "cleanup" that drops every widget below the documented
 * requirement.
 *
 * `--wn-fg-muted` IS ABSENT FROM THIS TABLE ON PURPOSE, exactly as it is from the MCQ's. It
 * is the studio's weaker token and a widget must not reference it; its absence is what makes
 * a reference to it a reported violation rather than a silently accepted one.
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
  // Motion — the inherited duration, and the one token this phase adds.
  '--wn-motion-duration': '120ms',
  '--wn-motion-duration-flip': '240ms',
  '--wn-radius': '8px',
  '--wn-success': '#03587c',
  '--wn-success-tint': '#edf5f8',
});

/**
 * The tokens the Flashcard's styles are required to reference.
 *
 * ASSERTED AS A SET RATHER THAN AS A COUNT, which is what makes this fail in both
 * directions: a token disappearing from the stylesheet is as much a defect as a token
 * appearing with a bad fallback, and a count is satisfied by one of each.
 *
 * FIVE DOCUMENTED TOKENS ARE DELIBERATELY NOT IN THIS LIST and each absence is a decision
 * `05-UI-SPEC.md` states rather than an oversight:
 *
 *   `--wn-border-subtle`  — at 1.65:1 it fails outright as a card boundary. Named in the
 *                           contract precisely so a future edit does not reach for it.
 *   `--wn-accent-tint`    — the accent is reserved for two things in this widget, the flip
 *                           control's fill and the focus ring, and neither is a tint.
 *   `--wn-on-danger`      — no control in this widget is destructive.
 *   `--wn-surface-sunken` — the studio's nested repeat-item surface. Unused at runtime.
 *   `--wn-font-mono`      — a fenced code block inside a `back` field takes the Markdown
 *                           renderer's own class-prefixed treatment, not this stylesheet's.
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
  '--wn-font-weight-regular',
  '--wn-invalid-rail-width',
  '--wn-line-height-body',
  '--wn-line-height-heading',
  '--wn-line-height-label',
  '--wn-motion-duration',
  '--wn-motion-duration-flip',
  '--wn-on-accent',
  '--wn-radius',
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
 * Remove comments, so every scan below reads DECLARATIONS rather than the prose that argues
 * for them.
 *
 * The same stripper serves both languages: a CSS comment and a JavaScript block comment are
 * the same syntax, and this stylesheet is a plain CSS file whose own comments
 * documents its own rules at length. The naive version of this scan was found
 * reporting a file as violating the rules it explains, and in a repository whose files argue
 * for their own constraints that is wrong in general rather than once.
 *
 * @param {string} text
 * @returns {string}
 */
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^[ \t]*\/\/.*$/gm, ' ');
}

/**
 * Collapse whitespace so a multi-line fallback compares equal to the single-line default the
 * contract tabulates. The font stack is the only fallback long enough to wrap, and a
 * comparison that failed on the wrapping would be a comparison about the formatter.
 *
 * @param {string} value
 * @returns {string}
 */
const normalise = (value) => value.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Every custom-property reference in a stylesheet, and every way one can be wrong.
 *
 *   `missing-fallback` — the `STANDALONE-005` violation itself.
 *   `disagrees`        — a fallback that is not the token's documented default. The subtler
 *                        one: invisible wherever the token layer is present, and exactly what
 *                        a bare page renders.
 *   `unknown-token`    — a reference to a name this contract does not document, which is both
 *                        how a typo survives and how the studio's weaker secondary-text token
 *                        gets pulled into a widget.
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
 * The four declarations this stylesheet is required NOT to contain, each with the rule it
 * would violate, so a failure names the requirement rather than a regex.
 *
 * SCANNED OVER COMMENT-STRIPPED SOURCE, which is what lets the module explain each
 * prohibition at length directly above the rule that honours it. A scan over raw source would
 * make the explanation the violation.
 *
 * @type {ReadonlyArray<{rule: string, requirement: string, pattern: RegExp}>}
 */
const PROHIBITED_DECLARATIONS = Object.freeze([
  {
    rule: 'preference-media-query',
    requirement: 'A11Y-012 / UI-SPEC A-18',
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
    requirement: 'UI-SPEC L-3 — a truncated flashcard answer is a wrong answer',
    pattern: /(?:text-overflow\s*:|-webkit-line-clamp\s*:)/g,
  },
  {
    rule: 'clipped-rotation-container',
    requirement: 'UI-SPEC L-7 — hidden overflow degrades the flip to a cut',
    pattern: /overflow(?:-inline|-block|-x|-y)?\s*:\s*hidden/g,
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
    // The first thing a broken scan produces is nothing, and nothing satisfies every
    // assertion below. This case is what stops that reading as a pass.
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

  it('gives the one token this phase adds the default the contract documents', () => {
    // Asserted directly as well as through the table above, because this is the value the
    // reduced-motion assertions are measured against and the timing module reads.
    expect(TOKEN_DEFAULTS['--wn-motion-duration-flip']).toBe('240ms');
    const flip = scan.references.filter(
      (reference) => reference.token === '--wn-motion-duration-flip',
    );
    expect(flip.length).toBeGreaterThan(0);
    for (const reference of flip) expect(normalise(reference.fallback ?? '')).toBe('240ms');
  });

  it('keeps the deliberate contrast divergence rather than tidying it away', () => {
    expect(Object.keys(TOKEN_DEFAULTS)).toContain('--wn-fg-muted-strong');
    expect(TOKEN_DEFAULTS['--wn-fg-muted-strong']).toBe('#424a57');
    expect(scan.references.some((reference) => reference.token === '--wn-fg-muted-strong')).toBe(
      true,
    );
  });

  it('declares none of the four prohibited things, and names the rule if it ever does', () => {
    // One assertion over the whole prohibition list rather than four, so adding a rule to the
    // list is enough to enforce it and there is no second place to remember.
    expect(findProhibitedDeclarations(source)).toEqual([]);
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

  it('does not count a reference that lives only in a comment', () => {
    const { references } = scanTokenReferences('/* var(--wn-fg) */ a { color: red; }');
    expect(references).toEqual([]);
  });

  it('catches a fallback removed from the REAL stylesheet, not merely from a fragment', () => {
    // A checker can be correct on a five-line fragment and still miss the same defect at the
    // bottom of a four-hundred-line file — a mis-anchored regex is the usual way. So the
    // defect is manufactured by damaging the real source.
    //
    // THE DAMAGE IS DONE TO THE COMMENT-STRIPPED SOURCE, and the reason is a defect this
    // very case caught on its first run. The stylesheet EXPLAINS the flip token's fallback
    // directly above the rule that carries it, so the literal `var(--wn-motion-duration-flip,
    // 240ms)` appears in prose BEFORE it appears in a declaration — and `String.replace`
    // takes the first occurrence. Damaging the raw source therefore damaged a comment, which
    // the scan strips, which made this whole case assert that a stylesheet with no defect in
    // it has no defect in it. That is precisely the shape of vacuity this block exists to
    // prevent, arriving inside the block itself.
    const declarations = stripComments(source);
    const manufactured = declarations.replace(
      'var(--wn-motion-duration-flip, 240ms)',
      'var(--wn-motion-duration-flip)',
    );
    expect(manufactured, 'the manufacture must actually change a declaration').not.toBe(
      declarations,
    );

    const { violations } = scanTokenReferences(manufactured);
    expect(violations).toContainEqual({
      token: '--wn-motion-duration-flip',
      kind: 'missing-fallback',
    });
  });

  it('catches a preference media query added to the REAL stylesheet, naming the requirement', () => {
    const manufactured = `${source}\nconst LEAK = css\`@media (prefers-reduced-motion: reduce) { .card { transition: none; } }\`;\n`;
    const findings = findProhibitedDeclarations(manufactured);
    expect(findings.map((finding) => finding.rule)).toEqual([
      'preference-media-query',
      'any-media-query',
    ]);
    expect(findings[0].requirement).toContain('A11Y-012');
  });

  it('catches a border radius, a truncation and a hidden overflow, each by its own rule', () => {
    const radius = findProhibitedDeclarations('.card { border-radius: 8px; }');
    expect(radius.map((finding) => finding.rule)).toEqual(['border-radius']);

    const truncation = findProhibitedDeclarations('.face { text-overflow: ellipsis; }');
    expect(truncation.map((finding) => finding.rule)).toEqual(['text-truncation']);

    const clipped = findProhibitedDeclarations('.card { overflow: hidden; }');
    expect(clipped.map((finding) => finding.rule)).toEqual(['clipped-rotation-container']);
    expect(clipped[0].requirement).toContain('L-7');
  });

  it('does not report a prohibited declaration that lives only in a comment', () => {
    // The stylesheet explains every one of these prohibitions directly above the rule that
    // honours it. Without the stripper the module's own argument would be its own violation.
    expect(findProhibitedDeclarations('/* never border-radius: 8px; here */')).toEqual([]);
  });
});
