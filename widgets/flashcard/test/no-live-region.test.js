// The one prohibition this widget is most likely to violate, scanned in source.
//
// `A11Y-005` forbids a widget creating a live region, including through a role that carries
// implicit live-region semantics. The viewer owns exactly one polite region page-wide, in its
// own node tree, and the granted announcement service is how a widget reaches it.
//
// **A LIVE REGION ON THE CARD OR ON A FACE IS THE SINGLE MOST NATURAL WAY TO IMPLEMENT
// "ANNOUNCE THE FLIP", AND IT IS A CONFORMANCE VIOLATION THAT WORKS PERFECTLY IN A MANUAL
// TEST.** It is what somebody reaching for the obvious solution writes; the flip is announced,
// the reviewer hears it, and nothing looks wrong. Two live regions on a page is two readers
// racing to speak, and the one the host owns is the one that sequences correctly.
//
// ── WHY THIS FILE IS NOT CALLED `policy.test.js` ──
//
// The research test map names a policy file for this scan and for the unsafe-insertion one.
// `widgets/mcq/test/policy.test.js` is a file of that name and it tests SCORE-RETENTION
// policy, which this widget does not have — it has no score and nothing to retain. Naming this
// one after it would claim a lineage it does not have, and the next reader would open it
// expecting a policy suite. Its real analogs are the MCQ's export-contract banned-form section
// and its token-fallback ABSENCE scan, and this file is written in that idiom.
//
// ── WHAT THIS FILE IS AND IS NOT ──
//
// IT IS THE CHEAP FAST CHECK. It fails in the second rather than in the minute, and it runs in
// the node project with no browser binary, so it is the one that goes red on a laptop before a
// commit rather than in CI afterwards.
//
// **IT IS NOT THE STRONGER PROOF, AND MUST NOT BE MISTAKEN FOR IT.** A source scan cannot see
// a region composed from a variable, set through an attribute call, or introduced by a
// dependency's template. The DOM assertion in `test/browser/notices.test.js` — and the ones
// added for the flip — query the RENDERED TREE, which is the assertion that cannot be defeated by
// how the attribute was spelled. Deleting either in favour of the other loses something.
//
// ANTI-VACUITY IS THE POINT OF THE SECOND DESCRIBE BLOCK. Every assertion here has the form
// "the scan found nothing", which is exactly the sentence a scan that never finds anything
// satisfies forever. So each shape is manufactured and asserted to be caught BY NAME.

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { stripComments } from './strip-comments.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');

/**
 * Every module that renders anything, because the prohibition is about the widget's TREE and
 * not about one file. A region introduced from `styles.js` would be as much a violation as one
 * introduced from `index.js`, and a scan of a single file would report the widget clean.
 */
const RENDERING_SOURCES = ['index.js', 'styles.js', 'flip.js', 'state.js'];

/**
 * The roles that carry implicit live-region semantics.
 *
 * `alert`, `status`, `log`, `marquee` and `timer` each map to a live region without the
 * attribute being written anywhere, which is why a scan for the attribute alone is not enough.
 * `alert` is the one that would arrive here: it is what somebody reaches for when a notice
 * replaces the deck, and the notice feels like something worth announcing. It is not this
 * widget's to announce, and it does not need to be — the notice is the first and only thing in
 * the root, so reading order carries it.
 */
const LIVE_ROLES = Object.freeze(['alert', 'status', 'log', 'marquee', 'timer', 'alertdialog']);

/**
 * Every live-region form found in a source, by name.
 *
 * ONE FUNCTION, RUN OVER THE REAL SOURCES AND OVER THE MANUFACTURED VIOLATIONS. A test that
 * restated the rule in its manufactured cases would be asserting agreement between two copies
 * of the rule rather than the behaviour of one scan.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]}
 */
export function liveRegionForms(code) {
  const found = [];

  if (/aria-live/.test(code)) found.push('aria-live');
  if (/aria-atomic/.test(code)) found.push('aria-atomic');
  if (/aria-relevant/.test(code)) found.push('aria-relevant');
  if (/aria-busy/.test(code)) found.push('aria-busy');

  for (const role of LIVE_ROLES) {
    // The role is matched as a whole quoted value rather than as a substring, so `status` does
    // not match a variable called `statusLine` and `log` does not match `console.log`. The
    // shapes covered are a static attribute, a bound one, and a property assignment.
    const quoted = new RegExp(`role\\s*=\\s*["'\`]${role}["'\`]`);
    const bound = new RegExp(`role=\\$\\{[^}]*["'\`]${role}["'\`]`);
    const assigned = new RegExp(`setAttribute\\(\\s*["'\`]role["'\`]\\s*,\\s*["'\`]${role}["'\`]`);
    if (quoted.test(code) || bound.test(code) || assigned.test(code)) found.push(`role=${role}`);
  }

  return found;
}

describe('the widget renders no live region anywhere in its tree (A11Y-005, F-8)', () => {
  for (const name of RENDERING_SOURCES) {
    it(`carries no live-region attribute and no implicitly live role in ${name}`, () => {
      const code = stripComments(readFileSync(join(SRC, name), 'utf8'));
      expect(liveRegionForms(code)).toEqual([]);
    });
  }

  it('scanned real code rather than an empty string', () => {
    // Anti-vacuity for the stripper itself. If it returned '' or stripped code, every
    // assertion above would pass over nothing, forever, and the file would look like a suite.
    const code = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    expect(code).toContain('export class WidgetClass');
    expect(code).toContain('html`');
    expect(code.length).toBeGreaterThan(2000);
  });

  it('announces through the granted service instead, which is the only channel there is', () => {
    // The complement of the prohibition. "No live region" is also true of a widget that never
    // announces at all, which is a different defect with the same passing scan: a screen-reader
    // learner who flips a card and hears nothing.
    const code = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    expect(code).toContain('services.announce(');
    expect(code).toContain("'announce'");
  });
});

describe('the scan reports a live region when there is one — proven, not assumed', () => {
  it('catches the attribute in a template', () => {
    expect(liveRegionForms('html`<p aria-live="polite">${text}</p>`')).toEqual(['aria-live']);
  });

  it('catches the attribute bound rather than written', () => {
    expect(liveRegionForms('html`<p aria-live=${politeness}>${text}</p>`')).toEqual(['aria-live']);
  });

  it('catches the attribute set through an attribute call', () => {
    expect(liveRegionForms('node.setAttribute("aria-live", "assertive");')).toEqual(['aria-live']);
  });

  it('catches the supporting attributes a region is usually built with', () => {
    expect(liveRegionForms('html`<p aria-atomic="true" aria-relevant="additions">`')).toEqual([
      'aria-atomic',
      'aria-relevant',
    ]);
    expect(liveRegionForms('html`<div aria-busy="true">`')).toEqual(['aria-busy']);
  });

  it('catches every role with implicit live semantics, by name', () => {
    // The case a scan for the attribute alone misses entirely, and the one that would arrive
    // through a notice rather than through the announcement.
    for (const role of LIVE_ROLES) {
      expect(liveRegionForms(`html\`<div role="${role}">\``)).toEqual([`role=${role}`]);
    }
  });

  it('catches a role bound from an expression and one set through an attribute call', () => {
    expect(liveRegionForms("html`<div role=${flag ? 'alert' : 'presentation'}>`")).toEqual([
      'role=alert',
    ]);
    expect(liveRegionForms('node.setAttribute("role", "status");')).toEqual(['role=status']);
  });

  it('catches a region added to the REAL element source rather than to a fragment', () => {
    // A scan can be correct on a five-line fragment and still miss the same defect at the
    // bottom of a six-hundred-line file. This manufactures the violation by damaging the
    // actual module the widget ships.
    const real = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    const damaged = real.replace(
      '<div class="deck" part="deck">',
      '<div class="deck" part="deck" aria-live="polite">',
    );
    expect(damaged, 'the manufacture must actually change the source').not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['aria-live']);
  });

  it('does not report the correct implementation as a violation', () => {
    // The checker must DISTINGUISH rather than reject everything it is shown. `console.log`
    // contains `log`, a variable named `statusLine` contains `status`, and the hidden-from-
    // accessibility attribute is not a live-region attribute — all three are in this widget.
    expect(liveRegionForms('console.log(x); const statusLine = 1; const timerHandle = 2;')).toEqual(
      [],
    );
    expect(liveRegionForms('html`<div aria-hidden="true" aria-expanded="false">`')).toEqual([]);
    expect(liveRegionForms('html`<div role="presentation">`')).toEqual([]);
  });

  it('strips a comment that names the prohibition, which is why the raw text is not scanned', () => {
    // The defect this file would have on its first run without the stripper. The element's own
    // header names the attribute in order to forbid it.
    expect(liveRegionForms(stripComments('// never aria-live here\nconst a = 1;'))).toEqual([]);
    expect(liveRegionForms(stripComments('/* role="alert" is banned */\nconst a = 1;'))).toEqual(
      [],
    );
    // And the stripper must not be a licence to hide one: the same text in CODE is caught.
    expect(liveRegionForms(stripComments('const a = html`<p aria-live="polite">x</p>`;'))).toEqual([
      'aria-live',
    ]);
  });
});
