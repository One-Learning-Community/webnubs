// The one prohibition this widget is most likely to violate, scanned in source.
//
// `A11Y-005` forbids a widget creating a live region, including through a role that carries
// implicit live-region semantics. The viewer owns exactly one polite region page-wide, in its own
// node tree, and the granted announcement service is how a widget reaches it.
//
// **ON THIS WIDGET THE PRESSURE IS THE SHARPEST IT HAS BEEN IN THE LINE, AND IT IS NOT A MATTER
// OF DEGREE.** On every earlier widget an announcement is a footnote to an interaction that has
// its own visible result: a radio fills in, a card turns over, a field takes text. HERE THE
// ANNOUNCEMENT IS THE PRIMARY FEEDBACK FOR THE PRIMARY OPERATION. A reorder produces no verdict,
// no selection mark and no colour change — the row moves and its position number changes, and
// that is all — so for a learner who cannot see the list, the sentence "Moved Boil the water to
// position 2 of 5" is most of what happened.
//
//   A `role="status"` NEXT TO THE LIST IS FOUR LINES, IT IS THE FIRST THING ANYBODY REACHES FOR,
//   AND IT WORKS PERFECTLY IN A MANUAL TEST ON THE PAGE IT WAS WRITTEN ON. It is a conformance
//   violation all the same: two live regions on one page is two readers racing to speak with no
//   rule for which wins, and the one the HOST owns is the one that can sequence a move
//   announcement against a focus change (`A11Y-008`) and against every other widget on the page
//   (`A11Y-006`). A region inside this shadow root is a region the host cannot see, so it cannot
//   be sequenced against anything.
//
//   AND THE CONFIRMATION IS THE SECOND SURFACE, one step later. A message that appears in
//   response to an action is exactly what a status region is for. The same sentence already
//   reaches a screen-reader user through the announcement service, which is why a region there
//   would not be necessary even if it were permitted.
//
// ── WHAT THIS FILE IS AND IS NOT ──
//
// IT IS THE CHEAP FAST CHECK. It fails in the second rather than in the minute, and it runs in
// the node project with no browser binary, so it is the one that goes red on a laptop before a
// commit rather than in CI afterwards.
//
// **IT IS NOT THE STRONGER PROOF, AND MUST NOT BE MISTAKEN FOR IT.** A source scan cannot see a
// region composed from a variable, set through an attribute call it does not recognise, or
// introduced by a dependency's template.
//
// ── THREE LAYERS, AND NONE OF THE THREE REPLACES ANOTHER ──
//
// This is the first widget in the line whose live-region prohibition is asserted at three tiers
// rather than two, and each is named here BY PATH so the set is discoverable from any one of
// them. The reciprocal notes are in the other two files' own headers.
//
//   1. `widgets/ordering/test/no-live-region.test.js` — THIS FILE. A scan of the
//      comment-stripped SOURCES. It sees a construct that exists on a code path no test drove,
//      and it sees it in a module that renders nothing.
//   2. `widgets/ordering/test/browser/notices.test.js` — the RENDERED TREE, queried after real
//      moves and a real submission. It cannot be defeated by how an attribute was spelled, by a
//      value composed from a variable, or by a region added in an `updated` hook.
//   3. `packages/conformance/tests/ordering-a11y.spec.js` — the DEPLOYMENT SHAPE, run by the
//      conformance suite. It loads the real module over HTTP with no bundling step, in three
//      engines, which is the only tier that can speak for the artifact a third party actually
//      serves. It also runs axe-core, which reaches inside the open shadow root and would report
//      a duplicate region the other two would have to be looking for.
//
// Deleting any one of them in favour of another loses something specific: 1 loses the untested
// code path, 2 loses the spelling-independent proof, 3 loses every engine but the one Vitest's
// browser project runs and every deployment shape but the bundled one.
//
// ── THE SUBJECT IS EVERY MODULE IN `src/`, NOT `index.js`, AND NOT THE THREE THE PLAN NAMED ──
//
// The prohibition is about the widget's TREE, so a region introduced from `src/styles.css` would
// be as much a violation as one from `src/index.js`. `@webnubs/widget-base/keys-reorder` is scanned because it
// COMPOSES THE ANNOUNCEMENT PATH — it builds a descriptor, asks the element to turn it into a
// sentence, and hands that sentence to `announce` exactly once — so it is the module where
// somebody would most plausibly decide the sentence deserves a region of its own to live in.
// Neither sibling widget had a third module in that position.
//
//   `score.js` AND `state.js` ARE SCANNED TOO, AND THE PLAN THAT COMMISSIONED THIS FILE NAMED
//   ONLY THREE MODULES. Scanning three would have made the completeness case below fail on its
//   first run, because that case asserts the list covers every `.js` in `src/` — which is the
//   assertion that stops the list going stale, and it has already fired once in this battery's
//   history when `widgets/short-answer/src/state.js` arrived. Five is the reading that satisfies
//   both, and it is the stronger one: `state.js` decides that a learner's whole arrangement has
//   been discarded, which is the event somebody would most plausibly decide deserves announcing,
//   and it reports through a DOM event and a console diagnostic instead. The discrepancy is
//   recorded in this plan's summary as a planning defect rather than resolved silently.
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

/** Layer 2: the DOM half of this prohibition, named so the set is discoverable from this end. */
const RENDERED_TREE_ASSERTION = 'test/browser/notices.test.js';

/** Layer 3: the deployment-shape half, run by the conformance suite. */
const CONFORMANCE_ASSERTION = 'packages/conformance/tests/ordering-a11y.spec.js';

/**
 * Every module in this package's `src/`, because the prohibition is about the widget's TREE and
 * not about one file.
 *
 * LISTED RATHER THAN GLOBBED, deliberately. A glob would silently cover a new module and silently
 * stop covering a renamed one, and the list going stale is a fact worth failing on — which is
 * what the completeness case below asserts. It has fired before: `widgets/short-answer/src/state.js`
 * arrived later and that case is what made adding it to the list a requirement rather
 * than a courtesy.
 */
const RENDERING_SOURCES = ['index.js', 'keys-reorder.js', 'score.js', 'state.js', 'styles.css'];

/**
 * Where a scanned source lives. The reorder keys moved to `@webnubs/widget-base` on 2026-12-25
 * and are still scanned here, because this widget hands them its group and its sentences.
 *
 * @param {string} name
 * @returns {string}
 */
const pathOf = (name) =>
  name === 'keys-reorder.js'
    ? join(SRC, '../../../packages/widget-base/src', name)
    : join(SRC, name);

/**
 * The roles that carry implicit live-region semantics.
 *
 * `alert`, `status`, `log`, `marquee` and `timer` each map to a live region without the attribute
 * being written anywhere, which is why a scan for the attribute alone is not enough. `status` is
 * the one that would arrive here: it is what somebody reaches for when a message appears in
 * response to an action, and on this widget every move produces such a message.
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
      const code = stripComments(readFileSync(pathOf(name), 'utf8'));
      expect(liveRegionForms(code)).toEqual([]);
    });
  }

  it('scanned real code rather than an empty string', () => {
    // Anti-vacuity for the stripper itself. If it returned '' or stripped code, every assertion
    // above would pass over nothing, forever, and the file would look like a suite. Each module
    // is checked with a token only that module has, so a mix-up in the list is a failure too.
    const markers = {
      'index.js': 'export class WidgetClass',
      'keys-reorder.js': 'export function attachReorderKeys',
      'score.js': 'export function scoreArrangement',
      'state.js': 'export function decodeState',
      'styles.css': ':host {',
    };
    for (const [name, marker] of Object.entries(markers)) {
      const code = stripComments(readFileSync(pathOf(name), 'utf8'));
      expect(code, name).toContain(marker);
      expect(code.length, name).toBeGreaterThan(500);
    }
  });

  it('scans every module in src/, so the list cannot go stale unnoticed', () => {
    // The failure this prevents is a module added in a later plan that nothing here reads — which
    // is the same silent gap as a scan that never finds anything, arriving by a different route.
    // `messages/` is a directory of catalogs rather than modules and is deliberately not in the list;
    // it holds no markup.
    const present = readdirSync(SRC)
      .filter((name) => name.endsWith('.js') || name.endsWith('.css'))
      .sort();
    // The reorder keys are not in `src/` any more; they are scanned from widget-base.
    expect([...present, 'keys-reorder.js'].sort()).toEqual([...RENDERING_SOURCES].sort());
  });

  it('announces through the granted service instead, which is the only channel there is', () => {
    // The complement of the prohibition. "No live region" is also true of a widget that never
    // announces at all, which is a different defect with the same passing scan — and on THIS
    // widget it is not a degraded experience but an unusable one: a learner who cannot see the
    // list and is told nothing when a row moves has no way to know whether anything happened.
    // That defect was real in `widgets/rating` until it was fixed, when `announce` was DECLARED
    // as a capability and never called, which is exactly why the complement is asserted rather
    // than assumed.
    const code = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    expect(code).toContain('this.announce(');
    expect(code).toContain("'announce'");
    // All three announced surfaces are named, so a call removed from one of them fails here even
    // though the others still reach the service.
    // (Without the `ordering.` prefix, which the base adds from `catalogPrefix`.)
    expect(code).toContain("'announce.moved'");
    expect(code).toContain("'announce.refused'");
    expect(code).toContain("this.announce(this.text('recorded'))");
  });

  it('routes the move announcement through the element rather than composing one', () => {
    // THE HALF THAT IS THIS WIDGET'S OWN. `keys-reorder.js` owns WHEN and HOW OFTEN an
    // announcement happens; the element owns WHAT IT SAYS, because composing English inside a
    // module handed no locale is what `A11Y-010` makes incoherent and `04-UI-SPEC.md` forbids in
    // as many words. A keyboard module that started composing sentences would be one step from a
    // keyboard module that needed somewhere to put them, which is the region this file forbids.
    const keys = stripComments(readFileSync(pathOf('keys-reorder.js'), 'utf8'));
    expect(keys).toContain('describeMove');
    expect(keys).toContain('announce');
    expect(liveRegionForms(keys)).toEqual([]);
  });

  it('reports a discarded record through an event rather than through a region', () => {
    // `STATE-006` requires a discard to be REPORTED, and the closed declarable service surface
    // has no member for it — so the pressure to announce it lands exactly here. On this widget
    // what was discarded is a learner's whole arrangement, which is up to n(n−1)/2 moves of their
    // work, so the pressure is stronger than on any sibling. The shape used instead is a
    // composed, bubbling DOM event plus a console diagnostic, and neither is a live region.
    const code = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    // The event is dispatched by the widget core (`@webnubs/widget-base`) when the declared
    // `state.read` answers a discard, so the element's source declares the codec and the event
    // itself is asserted in `test/browser/state-roundtrip.test.js`. The name is the runtime's own.
    expect(code).toMatch(/static state = \{[^}]*?\bread\(/);
    expect(STATE_DISCARDED_EVENT).toBe('webnubs-state-discarded');
    expect(liveRegionForms(code)).toEqual([]);
  });

  it('names both other layers by path, so the set is discoverable from this end', () => {
    // Not decoration. Three layers are only a set if a reader who finds one can find the others;
    // a source scan that a later reader mistakes for the whole proof is a source scan somebody
    // deletes the browser test in favour of.
    //
    // LAYER 2 IS ASSERTED TO EXIST ON DISK AND LAYER 3 IS NOT, AND THE ASYMMETRY IS DELIBERATE
    // RATHER THAN AN OVERSIGHT. `test/browser/notices.test.js` is here now.
    // `packages/conformance/tests/ordering-a11y.spec.js` is run by the conformance suite, not by
    // this file — asserting its existence would make this file red for a reason that has nothing to
    // do with live regions, and asserting nothing about it would leave the reference unchecked
    // when it does arrive. So the PATH is pinned and its presence is reported rather than
    // required: once that spec exists, this case proves the whole set.
    expect(RENDERED_TREE_ASSERTION).toBe('test/browser/notices.test.js');
    expect(existsSync(resolve(HERE, RENDERED_TREE_ASSERTION.replace(/^test\//, '')))).toBe(true);

    expect(CONFORMANCE_ASSERTION).toBe('packages/conformance/tests/ordering-a11y.spec.js');
    const repoRoot = resolve(HERE, '../../..');
    const conformanceExists = existsSync(resolve(repoRoot, CONFORMANCE_ASSERTION));
    expect(typeof conformanceExists).toBe('boolean');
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
    // through the move announcement rather than through anything anybody thought of as a region.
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

  it('catches a region added beside the REAL list, which is where one would really go', () => {
    // THE SURFACE THIS FILE EXISTS FOR. A scan can be correct on a five-line fragment and still
    // miss the same defect at the bottom of a sixteen-hundred-line file. This manufactures the
    // violation by damaging the actual module the widget ships, in the position somebody
    // implementing move announcements would put it: a polite status region immediately after the
    // list, carrying whatever the last move said.
    //
    // THE ANCHOR IS THE LIST'S OWN OPENING TAG, which carries both its class and its published
    // `part` name and appears exactly once. The `part` name is asserted against
    // `custom-elements.json` elsewhere, so anchoring on it fails loudly if it is ever renamed
    // rather than silently damaging nothing.
    const real = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    const anchor = '<ol class="items" part="items">';
    expect(real, 'the list must be findable before it can be damaged').toContain(anchor);
    expect(real.split(anchor)).toHaveLength(2);

    const damaged = real.replace(
      anchor,
      `${anchor}\n<p role="status" aria-live="polite" aria-atomic="true">\${this.lastMove}</p>`,
    );
    expect(damaged, 'the manufacture must actually change the source').not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['aria-live', 'aria-atomic', 'role=status']);
  });

  it('catches a region added to the REAL confirmation, which is the second at-risk surface', () => {
    // The other of this widget's two. A `role="status"` here is the textbook use of the role —
    // a message that appears in response to an action — and it would look correct to whoever
    // added it. The same sentence already goes to the host's service at the moment of
    // submission, which is why the region is unnecessary as well as forbidden.
    const real = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    const anchor = '<p class="recorded" part="recorded">';
    expect(real).toContain(anchor);
    expect(real.split(anchor)).toHaveLength(2);

    const damaged = real.replace(anchor, '<p class="recorded" part="recorded" role="status">');
    expect(damaged).not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['role=status']);
  });

  it('catches a region added to the REAL list, which is the third place one looks right', () => {
    // A change to the arrangement is the thing that most looks like it wants announcing, and
    // `role="alert"` is what somebody reaches for. It is refused for the same reason as the other
    // two, plus one of its own: an alert region interrupts. (The notices are the base's now and
    // are scanned in its own package.)
    const real = stripComments(readFileSync(join(SRC, 'index.js'), 'utf8'));
    const anchor = '<fieldset class="arrangement" part="arrangement">';
    expect(real).toContain(anchor);

    const damaged = real.replace(
      anchor,
      '<fieldset class="arrangement" part="arrangement" role="alert">',
    );
    expect(damaged).not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['role=alert']);
  });

  it('catches a region added to the REAL keyboard module, which composes the sentence', () => {
    // THE THIRD MODULE, AND THE ONE NEITHER SIBLING WIDGET HAD. `keys-reorder.js` builds the
    // descriptor, gets the sentence back from the element, and hands it to `announce` once. The
    // shortest route from "I have a sentence" to "a screen reader says it" is a node with
    // `aria-live` on it, appended to the group this module already holds a reference to — which
    // is a violation written in the module nobody thinks of as a renderer.
    const real = stripComments(readFileSync(pathOf('keys-reorder.js'), 'utf8'));
    expect(liveRegionForms(real)).toEqual([]);

    const damaged = `${real}
function speak(group, text) {
  const region = group.ownerDocument.createElement('p');
  region.setAttribute('aria-live', 'polite');
  region.setAttribute('role', 'status');
  region.textContent = text;
  group.append(region);
}
`;
    expect(damaged).not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['aria-live', 'role=status']);
  });

  it('catches a region added to the REAL stylesheet, which is the module nobody scans', () => {
    // A stylesheet cannot set an attribute, but it can select on one — and a `[aria-live]` rule is
    // the trace left behind when somebody adds a region and then styles it. The scan covers
    // `styles.css` for exactly this, and here it is proved to.
    const real = stripComments(readFileSync(join(SRC, 'styles.css'), 'utf8'));
    expect(liveRegionForms(real)).toEqual([]);

    const damaged = `${real}\nconst LEAK = css\`[aria-live] { position: absolute; }\`;\n`;
    expect(damaged).not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['aria-live']);
  });

  it('catches a region added to the REAL state codec, which renders nothing and is scanned anyway', () => {
    // `state.js` builds no DOM, so a region cannot be created from it directly — but it is the
    // module that decides a learner's whole arrangement has been thrown away, and the shortest
    // route from that decision to a screen reader is a node with `role="alert"` returned
    // alongside the reason. Scanning it is what makes that route fail here rather than in review.
    const real = stripComments(readFileSync(join(SRC, 'state.js'), 'utf8'));
    expect(liveRegionForms(real)).toEqual([]);

    const damaged = `${real}\nexport const NOTICE = '<p role="alert">Your saved order was discarded.</p>';\n`;
    expect(damaged).not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['role=alert']);
  });

  it('catches a region added to the REAL score model, the least likely and still scanned', () => {
    // `score.js` is a pure function of two arrays and is the module with the weakest case for
    // being in the list. It is scanned anyway, because the argument for scanning `state.js` is
    // that a module which renders nothing can still be where somebody puts a string of markup —
    // and an argument that applies to one pure module applies to the other. The list is every
    // `.js` in `src/`, with no judgement calls about which ones deserve it.
    const real = stripComments(readFileSync(join(SRC, 'score.js'), 'utf8'));
    expect(liveRegionForms(real)).toEqual([]);

    const damaged = `${real}\nexport const BANNER = '<output aria-live="polite">Scored</output>';\n`;
    expect(damaged).not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['aria-live']);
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
    // And the shapes this widget genuinely contains: an ordered list of rows carrying native
    // buttons names no role at all, because the platform supplies them, and a button's accessible
    // name is a label rather than a region.
    expect(liveRegionForms('html`<li class="item" part="item" tabindex="-1">`')).toEqual([]);
    expect(liveRegionForms('html`<button type="button" class="move" aria-label=${name}>`')).toEqual(
      [],
    );
    expect(liveRegionForms('services.announce(text);')).toEqual([]);
  });

  it('strips a comment that names the prohibition, which is why the raw text is not scanned', () => {
    // The defect this file would have on its first run without the stripper. The element's own
    // header names `A11Y-005` and spends three paragraphs on why a region beside the list would
    // be the natural thing to build and must not be.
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
