// The one prohibition this widget is most likely to violate, scanned in source.
//
// `A11Y-005` forbids a widget creating a live region, including through a role that carries
// implicit live-region semantics. The viewer owns exactly one polite region page-wide, in its
// own node tree, and the granted announcement service is how a widget reaches it.
//
// **A LIVE REGION ON THE SCALE IS THE SINGLE MOST NATURAL WAY TO IMPLEMENT "ANNOUNCE THE
// SELECTION", AND IT IS A CONFORMANCE VIOLATION THAT WORKS PERFECTLY IN A MANUAL TEST.** It is
// what somebody reaching for the obvious solution writes; the choice is announced, the reviewer
// hears it, and nothing looks wrong. Two live regions on a page is two readers racing to speak,
// and the one the host owns is the one that sequences correctly.
//
// ── WHAT THIS FILE IS AND IS NOT ──
//
// IT IS THE CHEAP FAST CHECK. It fails in the second rather than in the minute, and it runs in
// the node project with no browser binary, so it is the one that goes red on a laptop before a
// commit rather than in CI afterwards.
//
// **IT IS NOT THE STRONGER PROOF, AND MUST NOT BE MISTAKEN FOR IT.** A source scan cannot see a
// region composed from a variable, set through an attribute call it does not recognise, or
// introduced by a dependency's template. THE DOM ASSERTION IN `test/browser/notices.test.js`
// IS THE STRONGER ONE — its `rating-live-region-absent` block queries the RENDERED TREE across
// the unconfigured, empty and error states, which is the assertion that cannot be defeated by
// how the attribute was spelled. That file is named here by path so the pair is discoverable
// from either end; the reciprocal note is in its own header. Deleting either in favour of the
// other loses something.
//
// ── THE SUBJECT IS EVERY MODULE THAT RENDERS, NOT `index.js` ──
//
// The prohibition is about the widget's TREE. A region introduced from `styles.css` would be as
// much a violation as one introduced from `index.js`, and `state.js` is scanned too even though
// it renders nothing — it is the module that decides a stored answer was discarded, and a
// discard is the event somebody would most plausibly decide deserves announcing. It reports
// through a DOM event and a console diagnostic instead, which is the shape `STATE-006` gets in
// a widget that may not create a region.
//
// ANTI-VACUITY IS THE POINT OF THE SECOND DESCRIBE BLOCK. Every assertion here has the form
// "the scan found nothing", which is exactly the sentence a scan that never finds anything
// satisfies forever. So each shape is manufactured and asserted to be caught BY NAME.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { stripComments } from './strip-comments.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');

/** The DOM half of this prohibition, named so the pair is discoverable from this end. */
const RENDERED_TREE_ASSERTION = 'test/browser/notices.test.js';

/**
 * Every module in this package's `src/`, because the prohibition is about the widget's TREE and
 * not about one file.
 *
 * LISTED RATHER THAN GLOBBED, deliberately. A glob would silently cover a new module and
 * silently stop covering a renamed one, and the list going stale is a fact worth failing on —
 * which is what the completeness case below asserts.
 */
const RENDERING_SOURCES = ['index.js', 'styles.css', 'state.js'];

/**
 * The roles that carry implicit live-region semantics.
 *
 * `alert`, `status`, `log`, `marquee` and `timer` each map to a live region without the
 * attribute being written anywhere, which is why a scan for the attribute alone is not enough.
 * `alert` is the one that would arrive here: it is what somebody reaches for when a notice
 * replaces the scale, and the notice feels like something worth announcing. It is not this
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

describe('no live region — the widget creates none anywhere in its tree (A11Y-005)', () => {
  for (const name of RENDERING_SOURCES) {
    it(`carries no live-region attribute and no implicitly live role in ${name}`, () => {
      const code = stripComments(readFileSync(join(SRC, name), 'utf8'));
      expect(liveRegionForms(code)).toEqual([]);
    });
  }

  it('scanned real code rather than an empty string', () => {
    // Anti-vacuity for the stripper itself. If it returned '' or stripped code, every assertion
    // above would pass over nothing, forever, and the file would look like a suite.
    const code = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    expect(code).toContain('export class WidgetClass');
    expect(code).toContain('html`');
    expect(code.length).toBeGreaterThan(2000);
  });

  it('scans every module in src/, so the list cannot go stale unnoticed', () => {
    // The failure this prevents is a module added in a later plan that nothing here reads —
    // which is the same silent gap as a scan that never finds anything, arriving by a different
    // route. `messages/` is a directory of catalogs rather than modules and is deliberately not in
    // the list; it holds no markup.
    const present = readdirSync(SRC)
      .filter((name) => name.endsWith('.js') || name.endsWith('.css'))
      .sort();
    expect(present).toEqual([...RENDERING_SOURCES].sort());
  });

  it('announces through the granted service instead, which is the only channel there is', () => {
    // The complement of the prohibition. "No live region" is also true of a widget that never
    // announces at all, which is a different defect with the same passing scan: a screen-reader
    // learner who picks a point and hears nothing. That defect was real in this package until
    // it was fixed — `announce` was DECLARED as a capability and never called — which is exactly
    // why the complement is asserted rather than assumed.
    const code = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    expect(code).toContain('this.announce(');
    expect(code).toContain("'announce'");
  });

  it('reports a discarded record through an event rather than through a region', () => {
    // `STATE-006` requires a discard to be REPORTED, and the closed declarable service surface
    // has no member for it — so the pressure to announce it lands exactly here. The shape this
    // widget uses instead is a composed, bubbling DOM event plus a console diagnostic, and
    // neither is a live region.
    const code = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    // The event is dispatched by the widget core (`@webnubs/widget-base`) when the declared
    // `state.read` answers a discard, so the element's source declares the codec and the event
    // itself is asserted in `test/browser/state-roundtrip.test.js`.
    expect(code).toMatch(/static state = \{[^}]*?\bread[:(]/);
    expect(liveRegionForms(code)).toEqual([]);
  });

  it('names the rendered-tree assertion by path, so the pair is discoverable from this end', () => {
    // Not decoration. The two layers are only a pair if a reader who finds one can find the
    // other; a source scan that a later reader mistakes for the whole proof is a source scan
    // somebody deletes the browser test in favour of.
    expect(RENDERED_TREE_ASSERTION).toBe('test/browser/notices.test.js');
    expect(existsSync(resolve(HERE, RENDERED_TREE_ASSERTION.replace(/^test\//, '')))).toBe(true);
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
    // A scan can be correct on a five-line fragment and still miss the same defect at the bottom
    // of a thirteen-hundred-line file. This manufactures the violation by damaging the actual
    // module the widget ships, at the scale — which is where somebody would really put one,
    // because a changing selection feels like something worth announcing. (The notices are the
    // base's now and are scanned in its own package.)
    const real = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    const damaged = real.replace(
      '<fieldset class="scale" part="scale">',
      '<fieldset class="scale" part="scale" role="alert" aria-live="assertive">',
    );
    expect(damaged, 'the manufacture must actually change the source').not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['aria-live', 'role=alert']);
  });

  it('catches a region added to the REAL stylesheet, which is the module nobody scans', () => {
    // A stylesheet cannot set an attribute, but it can select on one — and a `[aria-live]` rule
    // is the trace left behind when somebody adds a region and then styles it. The scan covers
    // `styles.css` for exactly this, and here it is proved to.
    const real = stripComments(readFileSync(join(SRC, 'styles.css'), 'utf8'));
    const damaged = `${real}\nconst LEAK = css\`[aria-live] { position: absolute; }\`;\n`;
    expect(damaged).not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['aria-live']);
  });

  it('does not report the correct implementation as a violation', () => {
    // The checker must DISTINGUISH rather than reject everything it is shown. `console.log`
    // contains `log`, a variable named `statusLine` contains `status`, and the
    // hidden-from-accessibility attribute is not a live-region attribute — all three are one
    // edit away from this widget.
    expect(liveRegionForms('console.log(x); const statusLine = 1; const timerHandle = 2;')).toEqual(
      [],
    );
    expect(liveRegionForms('html`<div aria-hidden="true" aria-describedby="x">`')).toEqual([]);
    expect(liveRegionForms('html`<div role="presentation">`')).toEqual([]);
    // And the shapes this widget genuinely contains: a radio group in a fieldset names no role
    // at all, because the platform supplies them.
    expect(liveRegionForms('html`<input type="radio" name=${group} .checked=${on}>`')).toEqual([]);
    expect(liveRegionForms('services.announce(message);')).toEqual([]);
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
