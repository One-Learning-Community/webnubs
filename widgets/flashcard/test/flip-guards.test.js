// The three absences `flip.js` documents, scanned in source rather than claimed in prose.
//
// ── WHY THIS FILE EXISTS ──
//
// `flip.js` and `test/browser/flip.test.js` each assert, in their own headers, that a grep
// enforces a property they depend on. Until this file landed, none of those greps existed
// anywhere in the repository. That is the worst shape an unenforced rule can take: a reader
// is told the property is mechanically checked and therefore does not check it by hand, and
// the next edit that inlines the duration or reaches for the media-feature API passes every
// gate. This repository's stated method is that a constraint enforced by a sentence in a
// document is a convention; these were the three sentences that were still conventions.
//
// ── THE THREE PROPERTIES, AND WHY EACH IS LOAD-BEARING ──
//
// 1. NO NUMERIC DURATION IN `flip.js`. The module's whole reason for existing is that a timer
//    and a transition carrying the same number in two places will eventually carry two
//    numbers, and the symptom is a window in which the accessibility tree and the screen
//    disagree — which no test written against either one alone will catch. A constant in that
//    module IS the second copy. The documented default lives in one place only: the `var()`
//    fallback at the point of use in `styles.css`, which is where the cascade can see it.
//
// 2. THE MOTION PREFERENCE IS NOT READ FROM A MEDIA FEATURE. `A11Y-011` delivers it from the
//    HOST as a pushed property. In an embedded deployment the widget's environment is not the
//    learner's environment, so a widget that determined the preference itself would be a
//    conformance violation that works perfectly in a manual test — the single most likely
//    thing for a later edit to "simplify" towards, because the media query is shorter.
//
// 3. INERTNESS IS AN ATTRIBUTE, NEVER THE IDL PROPERTY. The analysis engine the accessibility
//    tier runs reads the ATTRIBUTE, and `styles.css` selects on `[inert]`. A property
//    assignment through a non-reflecting path leaves the attribute absent while the element
//    behaves inertly: a passing widget and a failing gate, in the one place where the two
//    trees are allowed to disagree for 120 milliseconds and nowhere else.
//
// ── SOME SCANS ARE RAW AND SOME ARE STRIPPED, AND WHICH IS WHICH IS THE DESIGN ──
//
// The media-feature scan and the inert-property scan are RAW, over the untouched bytes. Both
// files say so in their own headers and then take care never to name the forbidden form even
// in prose, precisely so the raw scan is available. A stripped scan there would let the next
// edit satisfy the check by putting the violation in a comment first.
//
// The numeric-duration scan is STRIPPED, and it has to be: `flip.js` explains the parser by
// naming `240ms`, `0.24s` and `240.00000000000003` in its comments, so a raw scan reports the
// module as violating the rule it documents — the shape of checker that gets disabled rather
// than fixed. `no-live-region.test.js` draws the same line for the same reason, and the
// stripper both files use lives in `strip-comments.js` — a plain module rather than one test
// file importing another, which would register that file's cases inside this one.
//
// ── AND EVERY ABSENCE HAS ITS MANUFACTURED PRESENCE ──
//
// Every assertion here has the form "the scan found nothing", which is the sentence a scan
// that never finds anything satisfies forever. So the second block damages the real sources
// and requires each scan to catch its own violation by name.

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { stripComments } from './strip-comments.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');
const BROWSER_TESTS = resolve(HERE, 'browser');

/** Every module that could carry a duration, a media feature or an inertness decision. */
const RENDERING_SOURCES = ['index.js', 'styles.css', 'flip.js', 'state.js'];

/** @param {string} name @returns {string} */
const readSource = (name) => readFileSync(join(SRC, name), 'utf8');

/**
 * Every CSS time literal in a source that is NOT one of the two permitted forms.
 *
 * THE TWO PERMITTED FORMS, AND WHY THEY ARE NOT EXCEPTIONS TO THE RULE BUT THE RULE ITSELF:
 *
 *   `var(--wn-motion-duration-flip, 240ms)` — the documented default AT ITS POINT OF USE.
 *   This is the one copy of the number the design permits, and it is permitted because the
 *   cascade can see it: `resolveFlipDurationMs` reads the resolved `transition-duration` and
 *   therefore agrees with it by construction. A bare `240ms` in a declaration would be a
 *   number the timer cannot observe.
 *
 *   `--wn-motion-duration-flip: 0ms` — the pushed reduced-motion preference. Zero is not a
 *   duration; it is the absence of one, and `F-6` makes it a different code path rather than
 *   a shorter animation.
 *
 * Both are rewritten away before the scan, so what this function returns is the population
 * the rule forbids and nothing else.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]}
 */
export function unmanagedDurations(code) {
  const withoutPermitted = code
    .replaceAll(/var\(\s*--[\w-]+\s*,\s*\d+(?:\.\d+)?\s*m?s\s*\)/g, 'var(--token,DEFAULT)')
    .replaceAll(/--[\w-]+\s*:\s*0\s*m?s/g, '--token:ZERO');

  return [...withoutPermitted.matchAll(/(?<![\w.-])\d+(?:\.\d+)?\s*m?s(?![\w-])/g)].map((match) =>
    match[0].trim(),
  );
}

/**
 * Every appearance of the flip's own number, in any spelling a timer could use.
 *
 * SEPARATE FROM THE SCAN ABOVE BECAUSE A CONSTANT CARRIES NO UNIT. `const FLIP_MS = 240` is
 * the exact edit `flip.js` exists to prevent and it contains no `ms` for a time-literal scan
 * to find. The half-duration is included because a midpoint constant is the other half of the
 * same mistake, and it is the one a reader would think of as a derivation rather than a copy.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]}
 */
export function durationConstants(code) {
  return [...code.matchAll(/(?<![\w.-])(240|120)(?![\w.-])/g)].map((match) => match[0]);
}

/**
 * Every media-feature read in a source, by name.
 *
 * THE JAVASCRIPT API AND THE CSS AT-RULE BOTH, because they are the same violation reached
 * two ways and a scan for one is a scan a later edit walks around.
 *
 * @param {string} code RAW source, comments and all.
 * @returns {string[]}
 */
export function mediaFeatureReads(code) {
  const found = [];
  if (/matchMedia/i.test(code)) found.push('matchMedia');
  if (/@media/.test(code)) found.push('@media');
  for (const feature of [...code.matchAll(/prefers-[\w-]+/g)]) found.push(feature[0]);
  return found;
}

/**
 * Every use of the inert IDL PROPERTY, as opposed to the attribute.
 *
 * THE FORM IS NOT NAMED ANYWHERE IN THIS FILE'S PROSE EITHER, for the reason the scanned
 * files give: this is a raw scan, so a mention in a comment would satisfy the check it is
 * explaining. It is built from its two halves at runtime instead.
 *
 * The three shapes are a read or write through a member access, a Lit property binding, and
 * an object-literal or assignment form. The attribute spellings — the boolean-attribute
 * binding, `hasAttribute`, `setAttribute`, and the `[inert]` selector — are untouched by all
 * three, which is what makes this a scan for the property rather than a scan for the word.
 *
 * @param {string} code RAW source, comments and all.
 * @returns {string[]}
 */
export function inertPropertyForms(code) {
  const name = `in${'ert'}`;
  const found = [];
  if (new RegExp(`\\.${name}\\b`).test(code)) found.push('member access');
  if (new RegExp(`\\.${name}\\s*=\\s*\\$\\{`).test(code)) found.push('property binding');
  if (new RegExp(`(?<![\\w-])${name}\\s*:`).test(code)) found.push('property literal');
  return found;
}

describe('flip-source-guards', () => {
  it('writes no numeric duration in flip.js, in any spelling', () => {
    // THE MODULE THAT MUST CONTAIN NO NUMBER. Both scans, because a unitless constant and a
    // time literal are the same defect written two ways and each is invisible to the other's
    // regular expression.
    const code = stripComments(readSource('flip.js'));

    expect(unmanagedDurations(code)).toEqual([]);
    expect(durationConstants(code)).toEqual([]);
  });

  it('keeps the documented default in exactly one place, as a var() fallback at its point of use', () => {
    // THE COMPLEMENT, AND WITHOUT IT THE RULE IS SATISFIED BY DELETING THE DEFAULT ALTOGETHER.
    // The number has to exist somewhere the cascade can see it, or `resolveFlipDurationMs`'s
    // second read resolves nothing and every ordinary page takes the synchronous path.
    const styles = stripComments(readSource('styles.css'));

    expect(styles).toContain('var(--wn-motion-duration-flip, 240ms)');
    expect(durationConstants(styles.replaceAll(/var\([^)]*\)/g, 'var(--token)'))).toEqual([]);
  });

  it('writes no unmanaged duration in any rendering source', () => {
    const offenders = Object.fromEntries(
      RENDERING_SOURCES.map((name) => [name, unmanagedDurations(stripComments(readSource(name)))]),
    );

    // REPORTED PER FILE RATHER THAN COUNTED. "expected 2 to be 0" sends the reader to run the
    // scan again by hand to find out which file and which number.
    expect(offenders).toEqual({
      'index.js': [],
      'styles.css': [],
      'flip.js': [],
      'state.js': [],
    });
  });

  it('reads no media feature anywhere in the widget, scanned RAW', () => {
    // RAW, AND THE FILES ARE WRITTEN SO THAT IT CAN BE. `flip.js` states the prohibition
    // without naming the API, so this scan sees the module's real dependence rather than its
    // account of itself. A stripped scan would let the next edit park the violation in a
    // comment on its way to parking it in the code.
    const offenders = Object.fromEntries(
      RENDERING_SOURCES.map((name) => [name, mediaFeatureReads(readSource(name))]),
    );

    expect(offenders).toEqual({
      'index.js': [],
      'styles.css': [],
      'flip.js': [],
      'state.js': [],
    });
  });

  it('binds inertness as an attribute in the element, and never as the IDL property', () => {
    const element = readSource('index.js');
    const styles = readSource('styles.css');

    // THE POSITIVE FIRST. "No property form" is also true of a widget that never marks a face
    // inert at all, which is a different defect with the same clean scan — and one this
    // widget's whole accessibility story depends on not having.
    expect(element).toContain('?inert=');
    expect(styles).toContain('[inert]');

    expect(inertPropertyForms(element)).toEqual([]);
  });

  it('asserts inertness through the attribute in the browser tests too, scanned RAW', () => {
    // THE ASSERTION SIDE OF THE SAME PROPERTY. A test that read the IDL property would pass
    // against a widget whose attribute never landed — which is exactly the widget the
    // accessibility tier fails — so the test file is held to the rule it is testing.
    const flipTest = readFileSync(join(BROWSER_TESTS, 'flip.test.js'), 'utf8');

    expect(flipTest).toContain("hasAttribute('inert')");
    expect(inertPropertyForms(flipTest)).toEqual([]);
  });
});

describe('flip-source-guards-anti-vacuity', () => {
  // EVERY SCAN ABOVE REPORTS AN EMPTY LIST, AND AN EMPTY LIST IS WHAT A BROKEN SCANNER
  // RETURNS FOREVER. Each case here damages the REAL source — not a five-line fragment, which
  // is where a scanner can be correct and still miss the same defect at the bottom of a
  // six-hundred-line file — and requires the scan to catch it.

  it('catches a duration constant inlined into the timing module', () => {
    const real = stripComments(readSource('flip.js'));
    const damaged = real.replace(
      'export function scheduleFaceSwap',
      'const FLIP_DURATION = 240;\nexport function scheduleFaceSwap',
    );

    expect(damaged, 'the manufacture must actually change the source').not.toBe(real);
    expect(durationConstants(damaged)).toEqual(['240']);
  });

  it('catches a midpoint constant, which is the same mistake wearing a derivation', () => {
    expect(durationConstants('setTimeout(swap, 120);')).toEqual(['120']);
  });

  it('catches a time literal declared outside a var() fallback', () => {
    const real = stripComments(readSource('styles.css'));
    const damaged = real.replace(
      'transition: transform var(--wn-motion-duration-flip, 240ms) linear;',
      'transition: transform 240ms linear;',
    );

    expect(damaged).not.toBe(real);
    expect(unmanagedDurations(damaged)).toEqual(['240ms']);
  });

  it('does not report the two permitted forms as violations', () => {
    // THE SCANNER MUST DISTINGUISH RATHER THAN REJECT EVERYTHING IT IS SHOWN. Both permitted
    // forms are real: the token read is in the widget, and the zeroing declaration now lives in
    // widget-base's shared preferences stylesheet; a scan that flagged them would be deleted
    // within a week.
    expect(
      unmanagedDurations('transition: transform var(--wn-motion-duration-flip, 240ms);'),
    ).toEqual([]);
    expect(unmanagedDurations("declarations.push('--wn-motion-duration-flip:0ms');")).toEqual([]);
    expect(unmanagedDurations('const timeoutMs = elapsed;')).toEqual([]);
  });

  it('catches the media-feature API added to the timing module', () => {
    const real = readSource('flip.js');
    const damaged = real.replace(
      'export function resolveFlipDurationMs',
      'const reduced = () => globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;\n' +
        'export function resolveFlipDurationMs',
    );

    expect(damaged).not.toBe(real);
    expect(mediaFeatureReads(damaged)).toEqual(['matchMedia', 'prefers-reduced-motion']);
  });

  it('catches the at-rule form as well as the scripted one', () => {
    expect(
      mediaFeatureReads('@media (prefers-contrast: more) { .card { border-width: 2px } }'),
    ).toEqual(['@media', 'prefers-contrast']);
  });

  it('catches inertness set through the IDL property in the element', () => {
    const real = readSource('index.js');
    const damaged = real.replace('?inert=${hidden}', `.in${'ert'}=\${hidden}`);

    expect(damaged).not.toBe(real);
    expect(inertPropertyForms(damaged)).toEqual(['member access', 'property binding']);
  });

  it('catches inertness ASSERTED through the IDL property in a browser test', () => {
    const real = readFileSync(join(BROWSER_TESTS, 'flip.test.js'), 'utf8');
    const damaged = real.replace("hasAttribute('inert')", `in${'ert'} === true`);

    expect(damaged).not.toBe(real);
    // `front.hasAttribute('inert')` becomes `front.inert === true` — the exact rewrite the
    // file's header tells a reader not to make, and the one that would still pass every
    // browser assertion while the attribute the analysis engine reads went missing.
    expect(inertPropertyForms(damaged)).toEqual(['member access']);
  });

  it('does not report the attribute spellings as the property', () => {
    // ALL FOUR ATTRIBUTE FORMS ARE IN THE WIDGET OR ITS TESTS TODAY. A scan that could not
    // tell them apart from the property would fire on the correct implementation.
    const attributeForms = [
      'html`<div ?inert=${hidden}>`',
      "face.hasAttribute('inert')",
      "face.setAttribute('inert', '')",
      '.card.card--static .face[inert] { visibility: hidden }',
    ];

    for (const form of attributeForms) expect(inertPropertyForms(form)).toEqual([]);
  });

  it('scanned real sources rather than empty strings', () => {
    // The stripper is imported from another file, so its behaviour here is an assumption
    // until it is asserted. If it ever returned '' every scan above would pass over nothing.
    for (const name of RENDERING_SOURCES) {
      const code = stripComments(readSource(name));
      expect(code.length, `${name} stripped to nothing`).toBeGreaterThan(500);
    }
    expect(stripComments(readSource('flip.js'))).toContain('export function resolveFlipDurationMs');
  });
});
