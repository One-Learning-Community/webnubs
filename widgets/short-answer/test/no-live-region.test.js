// The one prohibition this widget is most likely to violate, scanned in source.
//
// `A11Y-005` forbids a widget creating a live region, including through a role that carries
// implicit live-region semantics. The viewer owns exactly one polite region page-wide, in its own
// node tree, and the granted announcement service is how a widget reaches it.
//
// **THIS WIDGET HAS TWO SURFACES THAT INVITE THE VIOLATION AND THE OTHER THREE WIDGETS HAVE ONE
// BETWEEN THEM.** A `role="status"` on either is the single most natural way to make a screen
// reader speak it, it works perfectly on the page it is tested on, and it is a conformance
// violation — two live regions on a page is two readers racing to speak, and the one the host
// owns is the one that sequences correctly.
//
//   THE REFUSAL OF AN EMPTY SUBMISSION. A learner presses Submit with nothing typed, a sentence
//   appears under the field, and a sighted learner sees it instantly. Making a screen-reader
//   learner hear it is the whole job of that sentence, and `role="alert"` does it in one
//   attribute. It goes through the announcement service instead.
//
//   THE CONFIRMATION OF A RECORDED ANSWER. Same shape, one step later, and worse in one respect:
//   the confirmation region also renders the learner's own words back to them, so a live region
//   there would make a screen reader re-speak the learner's entire answer at the moment they
//   submitted it — which is both a conformance violation and a bad experience nobody would have
//   chosen deliberately.
//
// ── WHAT THIS FILE IS AND IS NOT ──
//
// IT IS THE CHEAP FAST CHECK. It fails in the second rather than in the minute, and it runs in
// the node project with no browser binary, so it is the one that goes red on a laptop before a
// commit rather than in CI afterwards.
//
// **IT IS NOT THE STRONGER PROOF, AND MUST NOT BE MISTAKEN FOR IT.** A source scan cannot see a
// region composed from a variable, set through an attribute call it does not recognise, or
// introduced by a dependency's template. THE DOM ASSERTION IN `test/browser/notices.test.js` IS
// THE STRONGER ONE — its `short-answer-live-region-absent` block queries the RENDERED TREE, which
// is the assertion that cannot be defeated by how the attribute was spelled. That file is named
// here by path so the pair is discoverable from either end; the reciprocal note is in its own
// header. Deleting either in favour of the other loses something.
//
// ── THE SUBJECT IS EVERY MODULE THAT RENDERS, NOT `index.js` ──
//
// The prohibition is about the widget's TREE. A region introduced from `styles.js` would be as
// much a violation as one introduced from `index.js`, and `state.js` is scanned too even though
// it renders nothing — it is the module that decides a stored answer was discarded, and on THIS
// widget a discard means a learner's own prose has gone. That is the event somebody would most
// plausibly decide deserves announcing, and the pressure is stronger here than on a rating scale
// where the loss is a radio button. It reports through a DOM event and a console diagnostic
// instead, which is the shape `STATE-006` gets in a widget that may not create a region.
//
// ANTI-VACUITY IS THE POINT OF THE SECOND DESCRIBE BLOCK. Every assertion here has the form "the
// scan found nothing", which is exactly the sentence a scan that never finds anything satisfies
// forever. So each shape is manufactured and asserted to be caught BY NAME.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { STATE_DISCARDED_EVENT } from '@webnubs/widget-base/state';

import { stripComments } from './strip-comments.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');

/** The DOM half of this prohibition, named so the pair is discoverable from this end. */
const RENDERED_TREE_ASSERTION = 'test/browser/notices.test.js';

/**
 * Every module in this package's `src/`, because the prohibition is about the widget's TREE and
 * not about one file.
 *
 * LISTED RATHER THAN GLOBBED, deliberately. A glob would silently cover a new module and silently
 * stop covering a renamed one, and the list going stale is a fact worth failing on — which is
 * what the completeness case below asserts. `state.js` arrived with the state codec and is in the list
 * because the completeness case made its arrival a failure until it was.
 */
const RENDERING_SOURCES = ['index.js', 'state.js', 'styles.js'];

/**
 * The roles that carry implicit live-region semantics.
 *
 * `alert`, `status`, `log`, `marquee` and `timer` each map to a live region without the attribute
 * being written anywhere, which is why a scan for the attribute alone is not enough. `status` is
 * the one that would arrive here: it is what somebody reaches for when a confirmation appears
 * beneath a form, and a confirmation feels like something worth announcing. It is not this
 * widget's to announce, and it does not need to be — the same sentence goes to the host's service
 * at the moment the submission happens.
 */
const LIVE_ROLES = Object.freeze(['alert', 'status', 'log', 'marquee', 'timer', 'alertdialog']);

/**
 * Every live-region form found in a source, by name.
 *
 * ONE FUNCTION, RUN OVER THE REAL SOURCES AND OVER THE MANUFACTURED VIOLATIONS. A test that
 * restated the rule in its manufactured cases would be asserting agreement between two copies of
 * the rule rather than the behaviour of one scan.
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
    // The role is matched as a whole quoted value rather than as a substring, so `status` does not
    // match a variable called `statusLine` and `log` does not match `console.log`. The shapes
    // covered are a static attribute, a bound one, and a property assignment.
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
    // And the same for the module added latest, which is the one a stale scan would miss.
    const state = stripComments(readFileSync(join(SRC, 'state.js'), 'utf8'));
    expect(state).toContain('export function decodeState');
    expect(state.length).toBeGreaterThan(500);
  });

  it('scans every module in src/, so the list cannot go stale unnoticed', () => {
    // The failure this prevents is a module added in a later plan that nothing here reads — which
    // is the same silent gap as a scan that never finds anything, arriving by a different route.
    // It has already fired once: `state.js` was added with the state codec and this case is what made
    // adding it to the list above a requirement rather than a courtesy. `i18n/` is a directory of
    // catalogs rather than modules and is deliberately not in the list; it holds no markup.
    const present = readdirSync(SRC)
      .filter((name) => name.endsWith('.js'))
      .sort();
    expect(present).toEqual([...RENDERING_SOURCES].sort());
  });

  it('announces through the granted service instead, which is the only channel there is', () => {
    // The complement of the prohibition. "No live region" is also true of a widget that never
    // announces at all, which is a different defect with the same passing scan: a screen-reader
    // learner who submits an empty field and hears nothing about why nothing happened. That
    // defect was real in `widgets/rating` until it was fixed — `announce` was DECLARED as a
    // capability and never called — which is exactly why the complement is asserted rather than
    // assumed. Both of this widget's two at-risk surfaces are named, so a call removed from one
    // of them fails here even though the other still calls the service.
    const code = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    expect(code).toContain('services.announce(');
    expect(code).toContain("'announce'");
    expect(code).toContain("'shortAnswer.needsAnswer'");
    expect(code).toContain("'shortAnswer.announce.recorded'");
  });

  it('reports a discarded record through an event rather than through a region', () => {
    // `STATE-006` requires a discard to be REPORTED, and the closed declarable service surface
    // has no member for it — so the pressure to announce it lands exactly here, and harder on
    // this widget than on its siblings, because what was discarded is a learner's own sentences
    // rather than a remembered selection. The shape used instead is a composed, bubbling DOM
    // event plus a console diagnostic, and neither is a live region.
    const code = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    // Since F-18 the event is dispatched through `@webnubs/widget-base/state`'s
    // `reportStateDiscard`; either spelling is the event, not a region.
    expect(code).toMatch(/new CustomEvent\(|reportStateDiscard\(/);
    // The name is the runtime's own since F-18, when the dispatch moved into `reportStateDiscard`.
    expect(
      code.includes('webnubs-state-discarded') ||
        (/\breportStateDiscard\(/.test(code) && STATE_DISCARDED_EVENT === 'webnubs-state-discarded'),
    ).toBe(true);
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
    // through the refusal or the confirmation rather than through the announcement.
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

  it('catches a region added to the REAL refusal, which is where one would really go', () => {
    // A scan can be correct on a five-line fragment and still miss the same defect at the bottom
    // of a thousand-line file. This manufactures the violation by damaging the actual module the
    // widget ships, at the hint — the sentence shown when a learner submits nothing, which is the
    // surface `role="alert"` was invented for and the one somebody adds it to first.
    //
    // THE ANCHOR IS THE REFUSAL'S OWN `part` NAME RATHER THAN ITS ELEMENT OR ITS CLASS, and that
    // is a deliberate narrowing rather than convenience. The refusal is rendered as
    // `<p class="hint ${…}" part="hint">`, so its class attribute carries an interpolation and
    // anchoring on the class would mean transcribing a conditional expression into this file —
    // a second copy of a template, drifting the first time the unresolved-key marker changes. The
    // `part` name is the widget's published theming contract and is asserted elsewhere against
    // `custom-elements.json`, so anchoring here fails loudly if it is ever renamed rather than
    // silently damaging nothing.
    const real = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    const anchor = 'part="hint"';
    expect(real, 'the refusal must be findable before it can be damaged').toContain(anchor);
    expect(real.split(anchor)).toHaveLength(2);

    const damaged = real.replace(anchor, `${anchor} role="alert" aria-live="assertive"`);
    expect(damaged, 'the manufacture must actually change the source').not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['aria-live', 'role=alert']);
  });

  it('catches a region added to the REAL confirmation, which is the second at-risk surface', () => {
    // The other of this widget's two. A `role="status"` here would make a screen reader re-speak
    // the learner's whole answer at the moment they submitted it — a conformance violation and a
    // bad experience at once, and one that would look correct to whoever added it.
    const real = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    const anchor = '<div class="recorded" part="recorded">';
    expect(real).toContain(anchor);

    const damaged = real.replace(anchor, '<div class="recorded" part="recorded" role="status">');
    expect(damaged).not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['role=status']);
  });

  it('catches a region added to the REAL stylesheet, which is the module nobody scans', () => {
    // A stylesheet cannot set an attribute, but it can select on one — and a `[aria-live]` rule is
    // the trace left behind when somebody adds a region and then styles it. The scan covers
    // `styles.js` for exactly this, and here it is proved to.
    const real = stripComments(readFileSync(join(SRC, 'styles.js'), 'utf8'));
    const damaged = `${real}\nconst LEAK = css\`[aria-live] { position: absolute; }\`;\n`;
    expect(damaged).not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['aria-live']);
  });

  it('catches a region added to the REAL state codec, which renders nothing and is scanned anyway', () => {
    // `state.js` builds no DOM, so a region cannot be created from it directly — but it is the
    // module that decides a learner's draft has been thrown away, and the shortest route from
    // that decision to a screen reader is a node with `role="alert"` returned alongside the
    // reason. Scanning it is what makes that route fail here rather than in review.
    const real = stripComments(readFileSync(join(SRC, 'state.js'), 'utf8'));
    expect(liveRegionForms(real)).toEqual([]);
    const damaged = `${real}\nexport const NOTICE = '<p role="alert">Your draft was discarded.</p>';\n`;
    expect(damaged).not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['role=alert']);
  });

  it('does not report the correct implementation as a violation', () => {
    // The checker must DISTINGUISH rather than reject everything it is shown. `console.log`
    // contains `log`, a variable named `statusLine` contains `status`, and the
    // hidden-from-accessibility attribute is not a live-region attribute — all three are one edit
    // away from this widget.
    expect(liveRegionForms('console.log(x); const statusLine = 1; const timerHandle = 2;')).toEqual(
      [],
    );
    expect(liveRegionForms('html`<div aria-hidden="true" aria-describedby="x">`')).toEqual([]);
    expect(liveRegionForms('html`<div role="presentation">`')).toEqual([]);
    // And the shapes this widget genuinely contains: a native text input inside a native form
    // names no role at all, because the platform supplies them, and the field's association with
    // the question is a description rather than a region.
    expect(liveRegionForms('html`<input class="field" type="text" aria-describedby="question">`'))
      .toEqual([]);
    expect(liveRegionForms('services.announce(message);')).toEqual([]);
  });

  it('strips a comment that names the prohibition, which is why the raw text is not scanned', () => {
    // The defect this file would have on its first run without the stripper. The element's own
    // header names the attribute in order to forbid it, and names `role="status"` twice while
    // explaining which two surfaces would attract one.
    expect(liveRegionForms(stripComments('// never aria-live here\nconst a = 1;'))).toEqual([]);
    expect(liveRegionForms(stripComments('/* role="alert" is banned */\nconst a = 1;'))).toEqual([]);
    // And the stripper must not be a licence to hide one: the same text in CODE is caught.
    expect(liveRegionForms(stripComments('const a = html`<p aria-live="polite">x</p>`;'))).toEqual([
      'aria-live',
    ]);
  });
});
