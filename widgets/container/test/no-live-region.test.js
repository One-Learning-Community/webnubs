// A11Y-005 and UI-SPEC AG-5: this container owns no live region, and the host owns the only one.
//
// `A11Y-005` forbids a widget creating a live region, including through a role that carries
// implicit live-region semantics. The viewer owns exactly one polite region page-wide, in its own
// node tree, and the granted announcement service is how a widget reaches it. THAT OWNERSHIP IS A
// PROJECT-WIDE CONSTRAINT AND NOT THIS WIDGET'S PREFERENCE, which matters for how the failure
// reads: a region added here does not make this container louder, it makes the page's single
// ordered queue into two unordered ones.
//
// ── ON A CONTAINER THE PRESSURE ARRIVES FROM A DIRECTION NO SIBLING HAD ──
//
// Every earlier widget in this line is one activity, and the sentence it wants to speak is about
// something the learner just did. A CONTAINER SPEAKS ABOUT SOMETHING THAT HAPPENED TO SOMEBODY
// ELSE. Two surfaces generate that pressure and both are refused in `src/index.js` by name:
//
//   THE AGGREGATE READOUT. It is the number the host recomputes every time any child scores, so
//   it CHANGES WITHOUT THE LEARNER TOUCHING IT — which is the textbook argument for `role=status`
//   and is four lines to add. AG-5 and AN-4 refuse it for a reason of their own on top of
//   `A11Y-005`: the child already announces its own result, so a second announcement is double
//   speech about one fact in a queue `A11Y-006` orders and `A11Y-007` spaces, and the second one
//   displaces something else. `src/index.js` says the aggregate is "a status the learner READS
//   rather than one they are TOLD".
//
//   THE STEP CHANGE AND THE REFUSED MOVE. These DO get announced (SQ-3, SQ-4, AN-3) — through
//   the host's granted service, which is exactly the point. A region here would be the same
//   sentence arriving twice by two routes with no rule for which wins, and the host's route is
//   the only one that can sequence a step announcement against a focus change (`A11Y-008`).
//
// ── THIS SCAN READS THE RAW SOURCE, AND THE DECISION IS THE MODULE'S OWN ──
//
// Every sibling's version of this file scans comment-stripped text. THIS ONE DOES NOT, AND IT IS
// NOT A LAPSE. `src/index.js` arranged for it at `renderScore`, in as many words:
//
//   "No live-region attribute, no live role, and no output element — which carries an implicit
//    status role and is therefore a live region wearing a different name. The three literals are
//    deliberately not spelled here: a source scan for them runs over this file's RAW text,
//    comments included, and a scan that had to exempt the paragraph explaining the rule is a
//    scan with a hole in it."
//
// A RAW SCAN IS STRICTLY STRONGER THAN A STRIPPED ONE. It sees everything the stripped scan sees,
// plus anything hidden in a comment — a commented-out region somebody is one uncomment away from
// restoring, a template kept in a block comment "for later". It also inherits none of the
// stripper's known defect, whose line rule reaches inside string literals. So where a module has
// arranged its own prose to survive the raw scan, taking the weaker one buys nothing.
//
// THE PRICE IS PAID BY THE SOURCE AND IT IS A REAL PRICE, WRITTEN DOWN SO NOBODY UNDOES IT BY
// ACCIDENT. `src/index.js` must go on describing this prohibition WITHOUT SPELLING THE LITERALS
// — "no live-region attribute, no live role, and no output element" rather than the tokens
// themselves. That is a constraint on English, it will feel arbitrary to whoever hits it, and it
// is what this file's strength rests on. The last case below asserts the stripped scan agrees, so
// the choice is a measured one: if the two ever disagree, a literal has appeared in a comment,
// and the failure names which module.
//
// ── THREE LAYERS, AND NONE OF THE THREE REPLACES ANOTHER ──
//
//   1. `widgets/container/test/no-live-region.test.js` — THIS FILE. A scan of the RAW sources. It
//      sees a construct on a code path no test drove, and it sees one in a module that renders
//      nothing.
//   2. `widgets/container/test/browser/notices.test.js` — the RENDERED TREE, queried after real
//      step moves and a real pushed aggregate. It cannot be defeated by how an attribute was
//      spelled, by a value composed from a variable, or by a region added in an `updated` hook.
//   3. `packages/conformance/` — the DEPLOYMENT SHAPE, in three engines, loading the real module
//      over HTTP with no bundling step, with axe-core reaching inside the open shadow root. The
//      container's entry now exists, so the path pinned below is now REQUIRED to exist
//      rather than merely reported — which is what "this case starts proving the whole set on the
//      day it lands" was written to mean.
//
// Deleting any one loses something specific: 1 loses the untested code path, 2 loses the
// spelling-independent proof, 3 loses every engine but Chromium — which is the honest tier
// statement for this package, since every Vitest browser project here runs Chromium only.
//
// ── THIS FILE CARRIES NO ROSTER SELECTOR, AND THAT IS DELIBERATE ──
//
// `test-selectors.json` registers `container-source-has-no-arithmetic` and
// `container-source-never-reaches-a-child` and nothing for this file, on the Ordering's
// precedent: its `no-live-region.test.js` carries none either. The names below are therefore
// plain English rather than a selector, and nothing in the repository selects them by `-t`.
//
// ANTI-VACUITY IS THE POINT OF THE SECOND DESCRIBE BLOCK. Every assertion here has the form "the
// scan found nothing", which is exactly the sentence a scan that never finds anything satisfies
// forever. So each shape is manufactured and asserted to be caught BY NAME, and each case
// asserts the scan reported that shape AND NOTHING ELSE.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { stripComments } from './strip-comments.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');

/** Layer 2: the rendered-tree half, named so the set is discoverable from this end. */
const RENDERED_TREE_ASSERTION = 'browser/notices.test.js';

/** Layer 3: the deployment-shape half, in three engines. Written alongside the conformance spec. */
const CONFORMANCE_ASSERTION = 'packages/conformance/tests/container-a11y.spec.js';

/** Every module in this package's `src/`; the completeness case keeps the list from going stale. */
const SOURCES = ['index.js', 'steps.js', 'styles.css'];

/**
 * The roles that carry implicit live-region semantics.
 *
 * Each maps to a live region without the attribute being written anywhere, which is why a scan
 * for the attribute alone is not enough. `status` is the one that would arrive here: it is what
 * somebody reaches for when a value changes without the learner touching it, and the aggregate
 * readout changes every time any child scores.
 */
const LIVE_ROLES = Object.freeze(['alert', 'status', 'log', 'marquee', 'timer', 'alertdialog']);

/**
 * Every live-region form found in a source, by name.
 *
 * ONE FUNCTION, RUN OVER THE REAL SOURCES AND OVER THE MANUFACTURED VIOLATIONS. A test that
 * restated the rule in its manufactured cases would be asserting agreement between two copies of
 * the rule rather than the behaviour of one scan.
 *
 * @param {string} code Source text. RAW on this widget — see the header.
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
    // not match this widget's `step-status` class — which it renders, and which `styles.css`
    // selects on — and `log` does not match `console.log`, of which this package has three. The
    // shapes covered are a static attribute, a bound one, and a property assignment.
    const quoted = new RegExp(`role\\s*=\\s*["'\`]${role}["'\`]`);
    const bound = new RegExp(`role=\\$\\{[^}]*["'\`]${role}["'\`]`);
    const assigned = new RegExp(`setAttribute\\(\\s*["'\`]role["'\`]\\s*,\\s*["'\`]${role}["'\`]`);
    if (quoted.test(code) || bound.test(code) || assigned.test(code)) found.push(`role=${role}`);
  }

  // `<output>` carries an implicit `status` role, so it is a live region wearing a different
  // name — and it is what somebody reaches for when the thing being rendered is a computed
  // number, which is exactly what the aggregate readout is.
  if (/<output/.test(code)) found.push('output-element');

  return found;
}

/** The raw text of one of this package's modules. */
const rawSource = (name) => readFileSync(join(SRC, name), 'utf8');

describe('no live region — the container creates none anywhere in its tree (A11Y-005, AG-5)', () => {
  for (const name of SOURCES) {
    it(`carries no live-region attribute, no implicitly live role and no output element in ${name}`, () => {
      // RAW, comments included. See the header: the module arranged its prose so this is
      // possible, and this is the assertion that keeps the arrangement honest.
      expect(liveRegionForms(rawSource(name))).toEqual([]);
    });
  }

  it('scanned real source rather than an empty string', () => {
    // Anti-vacuity. If `readFileSync` were pointed at the wrong directory every assertion above
    // would pass over nothing, forever, and the file would look like a suite. Each module is
    // checked with a token only that module has, so a mix-up in the list is a failure too.
    const markers = {
      'index.js': 'export class WidgetClass',
      'steps.js': 'export function readSlotList',
      'styles.css': ':host {',
    };
    for (const [name, marker] of Object.entries(markers)) {
      expect(rawSource(name), name).toContain(marker);
      expect(rawSource(name).length, name).toBeGreaterThan(2000);
    }
  });

  it('scans every module in src/, so the list cannot go stale unnoticed', () => {
    // The failure this prevents is a module added in a later plan that nothing here reads —
    // which is the same silent gap as a scan that never finds anything, arriving by a different
    // route. `src/messages/` is a directory of catalogs and holds no markup.
    const present = readdirSync(SRC)
      .filter((name) => name.endsWith('.js') || name.endsWith('.css'))
      .sort();
    expect(present).toEqual([...SOURCES].sort());
  });

  it('announces through the granted service instead, which is the only channel there is', () => {
    // The complement of the prohibition. "No live region" is also true of a widget that never
    // announces at all, which is a different defect with the same passing scan — and it was real
    // in `widgets/rating` until it was fixed, when `announce` was DECLARED as a capability and
    // never called. On this widget the announced surfaces are the step change and the refused
    // move; the aggregate is deliberately NOT among them (AN-4), so the absence of a fourth
    // announcement is a decision rather than an omission.
    const code = stripComments(rawSource('index.js'));
    // Through the base's `announce`, which calls the granted service and guards a defective
    // host. Exactly two call sites: the step change and the refused move.
    expect(code.match(/this\.announce\(/g)).toHaveLength(2);
    expect(code).toContain("'announce'");
  });

  it('names both other layers by path, so the set is discoverable from this end', () => {
    // Not decoration. Three layers are only a set if a reader who finds one can find the others;
    // a source scan a later reader mistakes for the whole proof is a source scan somebody
    // deletes the browser test in favour of.
    //
    // BOTH LAYERS ARE NOW ASSERTED TO EXIST, AND THE ASYMMETRY THAT USED TO BE HERE IS GONE
    // BECAUSE ITS REASON IS. This case previously required layer 2 and only REPORTED layer 3 —
    // `typeof existsSync(...)` is a boolean whether the file is there or not — because the
    // conformance spec had not been written yet, so requiring it would have
    // made this file red for a reason with nothing to do with live regions. It has since been written.
    // A reference that is pinned but never checked is a reference that goes stale silently,
    // which is the failure this whole case exists to prevent.
    expect(RENDERED_TREE_ASSERTION).toBe('browser/notices.test.js');
    expect(readdirSync(join(HERE, 'browser'))).toContain('notices.test.js');

    expect(CONFORMANCE_ASSERTION).toBe('packages/conformance/tests/container-a11y.spec.js');
    const repoRoot = resolve(HERE, '../../..');
    expect(existsSync(resolve(repoRoot, CONFORMANCE_ASSERTION))).toBe(true);
  });
});

describe('the scan reports a live region when there is one — proven, not assumed', () => {
  it('catches the attribute in a template, bound, and set through an attribute call', () => {
    expect(liveRegionForms('html`<p aria-live="polite">${text}</p>`')).toEqual(['aria-live']);
    expect(liveRegionForms('html`<p aria-live=${politeness}>${text}</p>`')).toEqual(['aria-live']);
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
    // through the aggregate readout rather than through anything anybody thought of as a region.
    for (const role of LIVE_ROLES) {
      expect(liveRegionForms(`html\`<div role="${role}">\``)).toEqual([`role=${role}`]);
    }
    expect(liveRegionForms("html`<div role=${scored ? 'status' : 'presentation'}>`")).toEqual([
      'role=status',
    ]);
    expect(liveRegionForms('node.setAttribute("role", "status");')).toEqual(['role=status']);
  });

  it('catches an output element, which is a live region wearing a different name', () => {
    expect(liveRegionForms('html`<output class="score">${percent}</output>`')).toEqual([
      'output-element',
    ]);
  });

  it('does not report the correct implementation as a violation', () => {
    // The checker must DISTINGUISH rather than reject everything it is shown. All five of these
    // are in `widgets/container/src/` today and each is one loose pattern away from being
    // reported: this widget renders a `step-status` class, `styles.css` selects on it, the slot
    // region carries `role="group"`, and the package makes three `console.log`-family calls.
    expect(liveRegionForms('html`<p class="step-status" part="step-status">`')).toEqual([]);
    expect(liveRegionForms('.step-status { display: flex; }')).toEqual([]);
    expect(liveRegionForms('html`<div class="slot-region" part="slot" role="group">`')).toEqual([]);
    expect(liveRegionForms('console.warn(message); const timerHandle = 2;')).toEqual([]);
    expect(liveRegionForms('html`<p class="step-heading" tabindex="-1">`')).toEqual([]);
  });

  it('catches a region added beside the REAL aggregate readout, which is where one would go', () => {
    // THE SURFACE THIS FILE EXISTS FOR. A scan can be correct on a five-line fragment and still
    // miss the same defect at the bottom of a sixteen-hundred-line file. This manufactures the
    // violation by damaging the module the widget really ships, in the position somebody
    // implementing "announce the score when it changes" would put it: a polite status region
    // wrapped around the number the host recomputes on every child result.
    //
    // THE ANCHOR IS THE READOUT'S OWN OPENING TAG, which carries both its class and its published
    // `part` name and appears exactly once. The `part` name is asserted against
    // `custom-elements.json` elsewhere, so anchoring on it fails loudly if it is renamed rather
    // than silently damaging nothing.
    const real = rawSource('index.js');
    const anchor = '<p class="score" part="score">';
    expect(real, 'the readout must be findable before it can be damaged').toContain(anchor);
    expect(real.split(anchor)).toHaveLength(2);

    const damaged = real.replace(
      anchor,
      '<p class="score" part="score" role="status" aria-live="polite">',
    );
    expect(damaged, 'the manufacture must actually change the source').not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['aria-live', 'role=status']);
  });

  it('catches a region added to the REAL notice, which is the second place one looks right', () => {
    // A notice is the thing that most looks like it wants announcing, and `role="alert"` is what
    // somebody reaches for. It is refused for the same reason as the readout, plus one of its
    // own: an alert region interrupts, and a packaging fault is not an interruption a learner can
    // do anything about.
    const real = rawSource('index.js');
    const anchor = '<div class="notice" part="notice">';
    expect(real).toContain(anchor);

    const damaged = real.replace(anchor, '<div class="notice" part="notice" role="alert">');
    expect(damaged).not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['role=alert']);
  });

  it('catches a region added to the REAL stylesheet, which is the module nobody scans', () => {
    // A stylesheet cannot set an attribute, but it can select on one — and an `[aria-live]` rule
    // is the trace left behind when somebody adds a region and then styles it.
    const real = rawSource('styles.css');
    expect(liveRegionForms(real)).toEqual([]);

    const damaged = `${real}\n[aria-live] {\n  position: absolute;\n}\n`;
    expect(damaged).not.toBe(real);
    expect(liveRegionForms(damaged)).toEqual(['aria-live']);
  });

  it('catches a region added to the REAL step module, which renders nothing and is scanned anyway', () => {
    // `steps.js` builds no DOM, so a region cannot be created from it directly — but it is the
    // module that decides which step is current, and the shortest route from that decision to a
    // screen reader is a string of markup returned alongside it. Scanning it is what makes that
    // route fail here rather than in review.
    const real = rawSource('steps.js');
    expect(liveRegionForms(real)).toEqual([]);

    const damaged = `${real}\nexport const BANNER = '<output aria-live="polite">Step changed</output>';\n`;
    expect(liveRegionForms(damaged)).toEqual(['aria-live', 'output-element']);
  });

  it('catches a region a comment-stripping scan would have missed, which is why this one reads raw', () => {
    // THE MEASURED HALF OF THE RAW-VERSUS-STRIPPED DECISION. A region parked in a block comment
    // is one uncomment away from being a region, and it is exactly what "I will put this back
    // later" leaves behind. The raw scan reports it; the stripped scan does not. Neither is a
    // hypothetical: this is the only difference between the two on this package.
    const parked = '/* const REGION = html`<p role="status" aria-live="polite">${x}</p>`; */';
    expect(liveRegionForms(parked)).toEqual(['aria-live', 'role=status']);
    expect(liveRegionForms(stripComments(parked))).toEqual([]);
  });

  it('agrees with the stripped scan on the real sources, which is what makes the raw choice measured', () => {
    // If these two ever disagree, a literal has appeared in a comment and the source has stopped
    // paying the price the header describes. The failure names the module, so whoever wrote the
    // paragraph knows which one to reword — the constraint is on English and it will feel
    // arbitrary to whoever hits it, which is why it fails loudly rather than being trusted.
    for (const name of SOURCES) {
      const raw = liveRegionForms(rawSource(name));
      const stripped = liveRegionForms(stripComments(rawSource(name)));
      expect(raw, name).toEqual(stripped);
      expect(raw, name).toEqual([]);
    }
  });
});
