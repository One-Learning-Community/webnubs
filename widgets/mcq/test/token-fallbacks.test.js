// The W-2 enforcement: every custom-property reference in the widget's styles carries a
// fallback, and the fallback equals the token's documented default.
//
// WHY THIS IS A TEST RATHER THAN A PARAGRAPH. A constraint enforced by a sentence in a
// document is a convention, and this one fails silently on the one deployment nobody is
// watching: a widget on a genuinely bare page has no token layer, so `var(--wn-fg)` with
// nothing behind it resolves to the initial value and the text collapses at the same moment
// the background does. Every test that happens to have the viewer loaded still passes. The
// repository's own precedent is `packages/eslint-config`'s banned-form list, whose test
// asserts every declared entry fires against a violating fixture; this is the equivalent for
// a rule that lives in CSS rather than in an AST.
//
// THE EXPECTED VALUES ARE TRANSCRIBED FROM `04-UI-SPEC.md` AND ARE NOT DERIVED FROM THE FILE
// UNDER TEST. `packages/studio-editor/test/tokens.test.js` establishes the discipline and
// states the reason: a list read out of the subject is satisfied by any subject. Transcribing
// means deleting a declaration fails here, and changing a fallback to a value the contract
// does not carry fails here too.
//
// ANTI-VACUITY IS THE POINT OF THE SECOND DESCRIBE BLOCK, and it is not optional. The
// positive assertion is "the checker found no violations", which is exactly the sentence a
// checker that never finds anything satisfies forever. So the same checker is run against
// three manufactured violations — a reference with no fallback, a reference whose fallback
// disagrees with the token, and a reference to the studio's weaker secondary-text token — and
// asserted to report each one BY NAME.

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
 * TRANSCRIBED FROM `04-UI-SPEC.md` — the Spacing Scale table with its four exceptions, the
 * Typography block, and the Colour table with its supporting neutrals and tints.
 *
 * THREE VALUES HERE DELIBERATELY DISAGREE WITH `packages/studio-editor/src/tokens.css`, and
 * the disagreement is the contract rather than drift: the secondary text colour, the accent
 * and the destructive colour are all darker in a widget than in the studio, because the
 * studio is an authoring tool held to a 4.5:1 floor and a widget is learner-facing content
 * held to the 7:1 default this project committed to shipping. Copying the studio's numbers
 * over these is the "cleanup" that drops every widget below the documented requirement.
 *
 * `--wn-fg-muted` IS ABSENT FROM THIS TABLE ON PURPOSE. It is the studio's weaker token and
 * a widget must not reference it; its absence here is what makes a reference to it a
 * reported violation rather than a silently accepted one.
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
  // The shared UI sheet's (widget-base `./ui`, 2026-12-14): control radius and the result green.
  '--wn-radius': '8px',
  '--wn-success': '#03587c',
  '--wn-success-tint': '#edf5f8',
});

/**
 * The tokens the MCQ's styles are required to reference.
 *
 * ASSERTED AS A SET RATHER THAN AS A COUNT, which is what makes this fail in both
 * directions: a token disappearing from the stylesheet is as much a defect as a token
 * appearing with a bad fallback, and a count is satisfied by one of each.
 *
 * @type {ReadonlyArray<string>}
 */
const REQUIRED_REFERENCES = Object.freeze([
  '--wn-space-xs',
  '--wn-space-sm',
  '--wn-space-md',
  '--wn-space-lg',
  '--wn-space-xl',
  '--wn-target-min',
  '--wn-border-width',
  '--wn-focus-ring-width',
  '--wn-focus-ring-offset',
  '--wn-invalid-rail-width',
  '--wn-font-sans',
  '--wn-font-size-body',
  '--wn-line-height-body',
  '--wn-font-weight-body',
  '--wn-font-size-label',
  '--wn-line-height-label',
  '--wn-font-weight-label',
  '--wn-font-weight-regular',
  '--wn-font-size-heading',
  '--wn-line-height-heading',
  '--wn-font-weight-heading',
  '--wn-surface',
  '--wn-surface-panel',
  '--wn-accent',
  '--wn-danger',
  '--wn-fg',
  '--wn-fg-muted-strong',
  '--wn-border',
  '--wn-border-subtle',
  '--wn-accent-tint',
  '--wn-danger-tint',
  '--wn-on-accent',
  '--wn-on-danger',
  '--wn-motion-duration',
  '--wn-radius',
  '--wn-success',
  '--wn-success-tint',
]);

/**
 * Remove comments, so the scan reads code rather than the prose that explains it.
 *
 * The same stripper serves both languages in this repository: a CSS comment and a JavaScript block
 * comment are the same syntax, and the stylesheet is a plain CSS file whose own comments
 * document its rules at length. The naive version of this scan was found reporting a
 * file as violating the rules it explains, and in a repository whose files argue for their
 * own constraints that is wrong in general rather than once.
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
 * Three kinds of violation, each reported with the token named, because the reader of a
 * failure is somebody who has to find the declaration:
 *
 *   `missing-fallback` — the `STANDALONE-005` violation itself.
 *   `disagrees`        — a fallback that is not the token's documented default. This is the
 *                        subtler one: it is invisible wherever the token layer is present,
 *                        and it is exactly what a bare page renders.
 *   `unknown-token`    — a reference to a name this contract does not document, which is
 *                        both how a typo survives and how the studio's weaker secondary-text
 *                        token gets pulled into a widget.
 *
 * The regex takes the fallback as everything up to the closing parenthesis, which is correct
 * because this stylesheet contains no nested reference. A nested one would need a balanced
 * reader, and the honest response to one appearing is to write that reader rather than to
 * let this quietly stop matching.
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

describe('token-fallbacks', () => {
  const scan = scanTokenReferences(source);

  it('parses rules out of the stylesheet, so an empty or moved file cannot pass vacuously', () => {
    // The stylesheet is a plain CSS file. Count rule bodies in the comment-stripped text and
    // require the selectors of every composed region (base, question, options, markers,
    // controls, feedback, notice) to be present.
    const stripped = stripComments(source);
    expect((stripped.match(/\{/g) ?? []).length).toBeGreaterThan(30);
    for (const selector of [
      ':host',
      '.root',
      '.question',
      '.options',
      '.wn-option.is-correct',
      '.control',
      '.feedback',
      '.notice',
    ]) {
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

  it('keeps the deliberate contrast divergence rather than tidying it away', () => {
    // The widget's secondary text is the darker token. Its presence is asserted directly
    // rather than left to follow from the set above, because the collapse this guards
    // against is one line that looks like cleanup.
    expect(Object.keys(TOKEN_DEFAULTS)).toContain('--wn-fg-muted-strong');
    expect(TOKEN_DEFAULTS['--wn-fg-muted-strong']).toBe('#424a57');
    expect(scan.references.some((reference) => reference.token === '--wn-fg-muted-strong')).toBe(
      true,
    );
  });

  it('states no preference media feature, because reading one is a conformance violation', () => {
    // A11Y-012. In an embedded deployment the widget's environment is not the learner's
    // environment, so both preferences arrive as pushed properties. The studio's stylesheet
    // carries such a query and is correct to; nothing extends that permission to a widget.
    expect(stripComments(source)).not.toMatch(/@media\s*\(\s*prefers-/);
  });
});

describe('token-fallbacks anti-vacuity', () => {
  it('reports nothing for a fragment that is correct, so the checker is not simply noisy', () => {
    const { violations } = scanTokenReferences('a { color: var(--wn-fg, #16191d); }');
    expect(violations).toEqual([]);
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
    // The divergence, enforced from the other side: a widget that reached for the studio's
    // value would be under the documented contrast requirement on its very first surface.
    const { violations } = scanTokenReferences('a { color: var(--wn-fg-muted, #545c69); }');
    expect(violations).toEqual([
      { token: '--wn-fg-muted', kind: 'unknown-token', found: '#545c69' },
    ]);
  });

  it('reports every violation in a fragment rather than stopping at the first', () => {
    const { violations } = scanTokenReferences(
      'a { color: var(--wn-fg); background-color: var(--wn-surface, #000000); }',
    );
    expect(violations.map((violation) => violation.kind)).toEqual([
      'missing-fallback',
      'disagrees',
    ]);
  });

  it('does not count a reference that lives only in a comment', () => {
    const { references } = scanTokenReferences('/* var(--wn-fg) */ a { color: red; }');
    expect(references).toEqual([]);
  });
});
