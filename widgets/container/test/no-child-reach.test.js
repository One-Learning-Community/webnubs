// CONTAINER-005, CONTAINER-017 and UI-SPEC CS-2 asserted from source, at the narrowed boundary.
//
// `test/browser/element.test.js` records every property read and every method call the container
// makes over a full traversal of a real child, which is the stronger proof and the one that
// cannot be defeated by how something was spelled. IT CAN ONLY SEE THE CHILD IT WAS GIVEN AND
// THE CODE PATHS THE TEST DROVE. A reach that lives on a branch no case reaches — a second
// assigned element, a step nobody navigated to, an error path — is invisible to it and visible
// here. That is the division `packages/viewer/test/no-context-in-payload.test.js` states for its
// own subject: an absence is the one thing a passing behaviour cannot demonstrate.
//
// ── THE CLAIM THIS SCAN MAKES IS THE NARROWED ONE, AND TRANSCRIBING THE WIDE ONE WOULD MAKE IT
// ── RED AGAINST CORRECT CODE ON ITS FIRST RUN ──
//
// An earlier revision of `src/index.js`'s header said there was no `assignedElements` in the
// package. THAT WAS NARROWED DELIBERATELY. `CONTAINER-026` requires a container that
// moves focus into a child to call `FOCUS-001`'s method ON IT, so a container forbidden to name
// the element in its slot cannot satisfy the requirement at all — the wide absence was
// affordable only while this package had no focus delegation.
//
// WHAT REMAINS FORBIDDEN IS WHAT THE REQUIREMENT IS ACTUALLY ABOUT: no property read, no method
// but `focus`, no traversal. `assignedElements()` is a method on the container's OWN `<slot>`
// node and answers with what the HOST assigned; it is not a reach into any of them. So this file
// does NOT ban the call. It fences it: the receiver must be a node this container obtained from
// its own root by id, and there must be exactly one such call site.
//
// A scan that banned the literal would go red against a correct module, and a scan that is red
// against correct code is a scan somebody turns off — which reports the same nothing as a scan
// that never worked. That is why the narrowing is asserted rather than the paragraph trusted.
//
// ── THE APPROXIMATION, STATED RATHER THAN IMPLIED ──
//
// THIS FILE DOES NOT PERFORM DATAFLOW ANALYSIS AND DOES NOT CLAIM TO. A general answer to "is
// this expression derived from a child?" needs one, and it is out of scope. The approximation
// has two halves and the first is what makes the second checkable:
//
//   1. THE SOURCES ARE BANNED. Nine ways to obtain, construct or mutate a child are enumerated
//      below and asserted absent — `assignedNodes`, `queryAssignedElements`, `slotchange`,
//      `shadowRoot`, `createElement`, `customElements.define`, a dynamic `import(`, a write to
//      `hidden`, and a write to `slot`. With those gone, the ONLY expression in this package
//      that can yield an element the host put in a slot is `assignedToCurrentStep()`.
//
//   2. SO THE MEMBER-ACCESS RULE IS CHECKABLE AGAINST ONE IDENTIFIER. Each binding of that
//      call's result is found, its block is walked, and every member access on it inside that
//      block must be `focus`. The same is done for the `<slot>` node itself, where the only
//      permitted member is `assignedElements`, and for the ARRAY that call returns, where the
//      permitted members are `length` and an index.
//
// THE SCOPE WALK IS WHAT LETS THE TWO `assigned` BINDINGS BE TOLD APART, AND THEY REALLY DO
// COLLIDE. `offerFocusToCurrentStep` binds `assigned` to a CHILD; `assignedToCurrentStep` binds
// `assigned` to the ARRAY the platform returned, and reads `.length` and `[0]` off it. A
// file-wide scan on the identifier would either report `assigned.length` — correct code, first
// run, scan deleted — or permit `.length` everywhere and lose the rule it exists for. Neither is
// acceptable, so the scope is computed: a binding reaches to the end of its enclosing block or
// to the next rebinding of the same name, whichever comes first.
//
// WHAT THE APPROXIMATION DOES NOT SEE, WRITTEN DOWN BECAUSE A SCAN THAT OVERSTATES WHAT IT
// PROVES IS WORSE THAN ONE THAT STATES ITS LIMIT:
//
//   - A member reached through a computed name — `child[nameFromSomewhere]` — or through
//     `Reflect.get`. `test/browser/element.test.js` sees those and this does not.
//   - A child passed to another function and reached from there. Nothing in this package does
//     that, but nothing here would notice if it started.
//   - A `querySelector` on a receiver other than this widget's own root. It is not banned,
//     because banning it would forbid the container querying ITS OWN root, which is legitimate
//     and merely not done today; the fence is on the child-yielding sources instead.
//   - Anything a dependency does. This scan reads three files.
//
// ── TWO INPUTS, AND THE SPLIT IS DELIBERATE ──
//
// THE LITERAL BANS RUN ON COMMENT-STRIPPED TEXT. THE MEMBER-ACCESS RULES RUN ON MASKED TEXT.
// A Lit boolean attribute binding — `?hidden=${...}` — lives in a template literal's STATIC
// text, so a mask that blanks literal text would blind the ban that exists to catch it. The
// scope walk, on the other hand, counts braces, and the `{` of every CSS rule in `styles.js`
// and every `${` in every `html` template would have to be reasoned about without one. So each
// rule reads the input it can be correct on, and both are stated rather than left to be
// inferred from which variable a case happens to use.
//
// COMMENT-STRIPPING IS LOAD-BEARING HERE AND IT IS MEASURED. `src/index.js` spends its header
// naming every one of these reaches while explaining that it makes none of them. Counted on
// disk: `assignedNodes` once raw and zero stripped, `slotchange` twice and zero, `createElement`
// once and zero, `customElements.define` once and zero, `child.hidden` once and zero. Five rules
// that would each report a false violation on their first run over the raw text.
//
// ── ANTI-VACUITY AND SPECIFICITY, BOTH ASSERTED ──
//
// Every case in the first `describe` is healthy when it finds nothing, which is the sentence a
// scan that finds nothing in ANYTHING satisfies forever. So each rule runs in both directions,
// and the manufactured violations damage the REAL module rather than a five-line fragment,
// because a scan can be correct on a fragment and miss the same defect at the bottom of a
// sixteen-hundred-line file. The specificity control is asserted alongside every one: the scan
// must report the manufactured breach AND NOTHING ELSE. `renderRoot` is this widget's own root
// and is read twice in correct code; `is-hidden` is a CSS class this widget really renders;
// `reducedMotion` is a property it really declares. A scan that reported any of them would be
// switched off in a week, and a switched-off scan reports the same nothing as a broken one.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { stripComments } from './strip-comments.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');

/** The behavioural tier of this same claim, named by path so the pair is discoverable here. */
const RECORDED_TRAVERSAL_ASSERTION = 'browser/element.test.js';

/** Every module in this package's `src/`; the completeness case keeps the list from going stale. */
const SOURCES = ['index.js', 'steps.js', 'styles.js'];

/**
 * The source with the TEXT of every string and template literal blanked, and interpolations left
 * as code.
 *
 * THIS IS THE SECOND COPY IN THIS PACKAGE. The first is in `no-arithmetic.test.js`, and both
 * headers say so rather than leaving the duplication to be discovered. It is not shared for the
 * reason `strip-comments.js` exists as a plain module: a test file importing another test file
 * would REGISTER that file's describe blocks inside its own, so every case would run twice and
 * a failure would name the wrong file. Putting it in `strip-comments.js` was rejected — that
 * file is a marked transcription of `widgets/ordering/test/strip-comments.js` and a second
 * exported function would make it stop being one. A third consumer is the point at which a
 * `mask-literals.js` beside the stripper becomes the smaller cost; it must then be ONE COPY PER
 * PACKAGE and never a hoist into a workspace package, on the boundary rule the stripper states.
 *
 * @param {string} code Comment-stripped source.
 * @returns {{masked: string, terminated: boolean}}
 */
export function maskLiterals(code) {
  const out = code.split('');
  const stack = [];
  let state = 'code';
  let depth = 0;
  const blank = (index) => {
    if (out[index] !== '\n') out[index] = ' ';
  };

  for (let i = 0; i < code.length; i += 1) {
    const c = code[i];

    if (state === 'code') {
      if (c === "'") state = 'single';
      else if (c === '"') state = 'double';
      else if (c === '`') state = 'template';
      else if (c === '{') depth += 1;
      else if (c === '}') {
        if (depth === 0 && stack.length > 0) {
          state = stack.pop();
          depth = stack.pop();
          blank(i);
        } else depth -= 1;
      }
      continue;
    }

    if (state === 'single' || state === 'double') {
      if (c === '\\') {
        blank(i);
        i += 1;
        if (i < code.length) blank(i);
        continue;
      }
      if ((state === 'single' && c === "'") || (state === 'double' && c === '"')) {
        state = 'code';
        continue;
      }
      blank(i);
      continue;
    }

    if (c === '\\') {
      blank(i);
      i += 1;
      if (i < code.length) blank(i);
      continue;
    }
    if (c === '`') {
      state = 'code';
      continue;
    }
    if (c === '$' && code[i + 1] === '{') {
      blank(i);
      blank(i + 1);
      stack.push(depth, 'template');
      depth = 0;
      state = 'code';
      i += 1;
      continue;
    }
    blank(i);
  }

  return { masked: out.join(''), terminated: state === 'code' && stack.length === 0 };
}

/**
 * The nine ways to obtain, construct or mutate a child, each matched in the form it would really
 * be written.
 *
 * `assignedElements` IS NOT ON THIS LIST AND ITS ABSENCE IS THE POINT. It is fenced by
 * {@link fencedCallFindings} instead, on the narrowed boundary this widget established. See the
 * header.
 *
 * `child.hidden = true` IS THE ONE AN IMPLEMENTER ACTUALLY REACHES FOR AND IT IS ON NONE OF
 * `CONTAINER-017`'s THREE ENUMERATED LISTS. That requirement names reading a property, calling a
 * method and traversing a shadow root; SETTING a property is on none of the three, and UI-SPEC
 * CS-2 names this exact expression as the hazard. A step is hidden by styling the container's
 * own wrapper around the slot, never by touching the child.
 */
const REACH_PATTERNS = Object.freeze([
  ['assignedNodes', /assignedNodes/],
  ['queryAssignedElements', /queryAssignedElements/],
  ['slotchange', /slotchange/],
  ['shadowRoot', /shadowRoot/],
  ['createElement', /createElement/],
  ['customElements.define', /customElements\s*\.\s*define/],
  // A dynamic `import(` constructs a child module. The lookbehind is the specificity control:
  // `import x from '...'` is a static import and is how this package loads its own siblings.
  ['dynamic-import', /(?<![.\w$])import\s*\(/],
  // `?hidden=` is Lit's boolean attribute binding and `.hidden =` is the property write. The
  // negative lookahead keeps `hidden === true` — a READ, which is a different violation caught by
  // the member-access rule — from being reported here as a write.
  ['hidden-write', /[?.]hidden\s*=(?!=)/],
  ['slot-write', /\.slot\s*=(?!=)/],
]);

/**
 * Every enumerated reach vector present in a comment-stripped source, by name.
 *
 * ONE FUNCTION, RUN OVER THE REAL SOURCES AND OVER THE MANUFACTURED VIOLATIONS. A test that
 * restated the rule in its manufactured cases would be asserting that two copies of the rule
 * agree rather than that one scan works.
 *
 * @param {string} stripped Comment-stripped source.
 * @returns {string[]}
 */
export function reachVectors(stripped) {
  return REACH_PATTERNS.filter(([, pattern]) => pattern.test(stripped)).map(([name]) => name);
}

/** The index just past the block containing `from`, or the end of the source. */
function blockEnd(masked, from) {
  let depth = 0;
  for (let i = from; i < masked.length; i += 1) {
    const c = masked[i];
    if (c === '{') depth += 1;
    else if (c === '}') {
      if (depth === 0) return i;
      depth -= 1;
    }
  }
  return masked.length;
}

/**
 * What each slot-derived binding in a masked source is, and what may be read off it.
 *
 * THREE KINDS, BECAUSE THE PACKAGE REALLY HAS THREE. The `<slot>` node the container found in
 * its own root; the ARRAY the platform answered with; and the CHILD itself. Only the third is a
 * child, and only on the third is `focus` the single permitted member.
 */
const BINDINGS = Object.freeze([
  {
    kind: 'slot-node',
    // The fence: a node this container obtained from its OWN root, by the id it rendered.
    pattern: /const\s+(\w+)\s*=\s*this\.renderRoot\.getElementById\(\s*CURRENT_STEP_SLOT_ID\s*\)/g,
    allowed: ['assignedElements'],
    index: false,
  },
  {
    kind: 'assigned-array',
    pattern: /const\s+(\w+)\s*=\s*\w+\.assignedElements\(\s*\)/g,
    allowed: ['length'],
    index: true,
  },
  {
    kind: 'child',
    pattern: /const\s+(\w+)\s*=\s*this\.assignedToCurrentStep\(\s*\)/g,
    allowed: ['focus'],
    index: false,
  },
]);

/**
 * Every member access on a slot-derived binding that its kind does not permit.
 *
 * @param {string} masked Comment-stripped, literal-masked source.
 * @returns {string[]}
 */
export function memberReaches(masked) {
  const found = [];

  for (const { kind, pattern, allowed, index } of BINDINGS) {
    const sites = [...masked.matchAll(new RegExp(pattern.source, 'g'))];
    sites.forEach((site, position) => {
      const name = site[1];
      const from = site.index + site[0].length;
      // A binding reaches to the end of its enclosing block or to the next rebinding of the same
      // name, whichever comes first. The second half is what tells the two `assigned` bindings
      // apart when one shadows the other in a sibling method.
      const rebound = sites
        .slice(position + 1)
        .find((later) => later[1] === name && later.index > site.index);
      const to = Math.min(blockEnd(masked, from), rebound ? rebound.index : masked.length);
      const scope = masked.slice(from, to);

      for (const use of scope.matchAll(new RegExp(`\\b${name}\\s*(?:\\.\\s*(\\w+)|(\\[))`, 'g'))) {
        if (use[2]) {
          if (!index) found.push(`${kind} indexed: ${name}[`);
          continue;
        }
        if (!allowed.includes(use[1])) found.push(`${kind} member: ${name}.${use[1]}`);
      }
    });
  }

  // A member reached straight off the call, with no binding to scope. `focus` is the carve-out
  // here for the same reason it is on the binding.
  for (const use of masked.matchAll(/this\.assignedToCurrentStep\(\s*\)\s*\.\s*(\w+)/g)) {
    if (use[1] !== 'focus') found.push(`child member: assignedToCurrentStep().${use[1]}`);
  }

  return found;
}

/**
 * Every `assignedElements` whose receiver is not a fenced slot node.
 *
 * THE NARROWED BOUNDARY, CHECKED RATHER THAN TRUSTED. The permitted receiver is not a NAME — a
 * rename would defeat that — but a node obtained from this widget's own root by the id it
 * rendered for the current step. Anything else, including a chained call with no binding at all,
 * is a reach.
 *
 * @param {string} masked Comment-stripped, literal-masked source.
 * @returns {string[]}
 */
export function fencedCallFindings(masked) {
  const fenced = new Set(
    [
      ...masked.matchAll(
        /const\s+(\w+)\s*=\s*this\.renderRoot\.getElementById\(\s*CURRENT_STEP_SLOT_ID\s*\)/g,
      ),
    ].map((match) => match[1]),
  );

  const found = [];
  for (const use of masked.matchAll(/(\w+)?(\s*\.\s*)?assignedElements/g)) {
    const receiver = use[2] ? use[1] : null;
    if (receiver === null || !fenced.has(receiver)) {
      found.push(`unfenced assignedElements receiver: ${receiver ?? '(none)'}`);
    }
  }
  return found;
}

/** Comment-stripped and literal-masked text for one of this package's modules. */
function sourceOf(name) {
  const stripped = stripComments(readFileSync(join(SRC, name), 'utf8'));
  const { masked, terminated } = maskLiterals(stripped);
  return { stripped, masked, terminated };
}

describe('container-source-never-reaches-a-child', () => {
  for (const name of SOURCES) {
    it(`container-source-never-reaches-a-child has none of the nine reach vectors in ${name} (CONTAINER-005, CONTAINER-017)`, () => {
      expect(reachVectors(sourceOf(name).stripped)).toEqual([]);
    });

    it(`container-source-never-reaches-a-child reads no member of a slot-derived value but focus in ${name} (CS-2, CS-3)`, () => {
      const { masked, terminated } = sourceOf(name);
      expect(terminated, 'the literal mask desynced, so the scan read damaged input').toBe(true);
      expect(memberReaches(masked)).toEqual([]);
    });
  }

  it('container-source-never-reaches-a-child fences the one assignedElements call to the slot node it rendered', () => {
    // The narrowed boundary, both halves. Every occurrence has a fenced receiver, and there is
    // exactly ONE call site — a second would be a second route to a child, whatever it was for.
    for (const name of SOURCES) {
      expect(fencedCallFindings(sourceOf(name).masked), name).toEqual([]);
    }
    const calls = [...sourceOf('index.js').masked.matchAll(/\w+\.assignedElements\(\s*\)/g)];
    expect(calls).toHaveLength(1);
  });

  it('container-source-never-reaches-a-child scanned real code rather than an empty string', () => {
    // Anti-vacuity for the stripper AND for the mask. Either could return blanks and every
    // assertion above would pass over nothing while looking like a suite. The size floor is on
    // the STRIPPED text because `styles.js` is one `css` template and masking it correctly
    // leaves under two hundred characters of code; the marker is a declaration, which is code
    // and survives masking, so it proves the mask did not eat what the floor measured.
    const markers = {
      'index.js': 'assignedToCurrentStep()',
      'steps.js': 'export function readSlotList',
      'styles.js': 'export const styles',
    };
    for (const [name, marker] of Object.entries(markers)) {
      const { masked, stripped } = sourceOf(name);
      expect(masked, name).toContain(marker);
      expect(stripped.replaceAll(/\s/g, '').length, name).toBeGreaterThan(500);
    }
  });

  it('container-source-never-reaches-a-child scans every module in src/, so the list cannot go stale', () => {
    const present = readdirSync(SRC)
      .filter((name) => name.endsWith('.js'))
      .sort();
    expect(present).toEqual([...SOURCES].sort());
  });

  it('container-source-never-reaches-a-child names the recorded-traversal tier by path', () => {
    // A source scan a later reader mistakes for the whole proof is a source scan somebody
    // deletes the browser test in favour of. That file records every property read and every
    // method call over a full traversal of a real child, which is the half this cannot do.
    expect(RECORDED_TRAVERSAL_ASSERTION).toBe('browser/element.test.js');
    expect(readdirSync(join(HERE, 'browser'))).toContain('element.test.js');
  });
});

describe('container-source-never-reaches-a-child — the scan reports a reach when there is one', () => {
  it('container-source-never-reaches-a-child catches every one of the nine vectors, by name', () => {
    const cases = {
      assignedNodes: 'const kids = slotNode.assignedNodes();',
      queryAssignedElements: '@queryAssignedElements({ slot: "step" }) kids;',
      slotchange: "slot.addEventListener('slotchange', this.onSlotChange);",
      shadowRoot: 'const inner = child.shadowRoot.querySelector("input");',
      createElement: "const el = document.createElement('div');",
      'customElements.define': 'customElements.define(suggestedTagName, WidgetClass);',
      'dynamic-import': "const mod = await import('./child.js');",
      'hidden-write': 'child.hidden = true;',
      'slot-write': "child.slot = 'step-2';",
    };
    for (const [name, source] of Object.entries(cases)) {
      // EXACTLY ONE FINDING PER CASE is the specificity control. A scan that reported the
      // manufactured breach and something else will be turned off the first time it cries wolf.
      expect(reachVectors(source), name).toEqual([name]);
    }
  });

  it('container-source-never-reaches-a-child does not report the constructs this package really contains', () => {
    // All five are in `widgets/container/src/` today, and each is one character away from a
    // pattern that would report it. `renderRoot` is this widget's OWN root and would be caught
    // by a scan for `Root`; `is-hidden` is a class this widget really renders and would be
    // caught by a scan for `hidden`; `hidden === true` is a read rather than a write, so it does
    // not belong to the write rule even though it is a different violation; a static import is
    // how this package loads its own siblings.
    expect(
      reachVectors('const heading = this.renderRoot.getElementById(STEP_HEADING_ID);'),
    ).toEqual([]);
    expect(reachVectors("html`<div class=\"step ${at ? 'is-current' : 'is-hidden'}\">`")).toEqual(
      [],
    );
    expect(reachVectors('if (thing.hidden === true) return;')).toEqual([]);
    expect(reachVectors("import { styles } from './styles.js';")).toEqual([]);
    expect(reachVectors('const total = places.length;')).toEqual([]);
  });

  it('container-source-never-reaches-a-child catches a property read on the child, which is the reach that looks like helpfulness', () => {
    // `CONTAINER-017`'s first list, and the violation an implementer arrives at while trying to
    // be useful: borrowing the child's own title to make the step heading nicer.
    const source = `
      offerFocusToCurrentStep() {
        const assigned = this.assignedToCurrentStep();
        this.heading = assigned.title;
        return assigned.focus() === true;
      }
    `;
    expect(memberReaches(maskLiterals(source).masked)).toEqual(['child member: assigned.title']);
  });

  it('container-source-never-reaches-a-child catches a second method call on the child', () => {
    const source = `
      offerFocusToCurrentStep() {
        const assigned = this.assignedToCurrentStep();
        assigned.scrollIntoView();
        return assigned.focus() === true;
      }
    `;
    expect(memberReaches(maskLiterals(source).masked)).toEqual([
      'child member: assigned.scrollIntoView',
    ]);
  });

  it('container-source-never-reaches-a-child catches a member reached straight off the call', () => {
    expect(
      memberReaches(maskLiterals('const t = this.assignedToCurrentStep().textContent;').masked),
    ).toEqual(['child member: assignedToCurrentStep().textContent']);
    expect(memberReaches(maskLiterals('this.assignedToCurrentStep().focus();').masked)).toEqual([]);
  });

  it('container-source-never-reaches-a-child tells the two colliding `assigned` bindings apart', () => {
    // THE CASE A FILE-WIDE SCAN ON THE IDENTIFIER GETS WRONG IN BOTH DIRECTIONS. Both methods
    // bind `assigned`; in one it is a CHILD and in the other it is the ARRAY the platform
    // returned. `.length` is correct on the array and a violation on the child, and `.focus` is
    // the reverse. Run over the shape the real module has, the scan must report neither.
    const source = `
      class W {
        offerFocusToCurrentStep() {
          const assigned = this.assignedToCurrentStep();
          if (assigned !== null) { return assigned.focus() === true; }
          return false;
        }
        assignedToCurrentStep() {
          const slotNode = this.renderRoot.getElementById(CURRENT_STEP_SLOT_ID);
          const assigned = slotNode.assignedElements();
          return assigned.length === 0 ? null : assigned[0];
        }
      }
    `;
    expect(memberReaches(maskLiterals(source).masked)).toEqual([]);

    // And the discriminating counterfactual: the SAME read moved to the other binding is caught.
    const swapped = source.replace('return assigned.focus() === true;', 'return assigned.length;');
    expect(swapped).not.toBe(source);
    expect(memberReaches(maskLiterals(swapped).masked)).toEqual(['child member: assigned.length']);
  });

  it('container-source-never-reaches-a-child catches assignedElements on a receiver that is not the fenced slot node', () => {
    const unfenced = 'const kids = child.assignedElements();';
    expect(fencedCallFindings(maskLiterals(unfenced).masked)).toEqual([
      'unfenced assignedElements receiver: child',
    ]);

    const chained = 'const kids = this.renderRoot.getElementById(OTHER_ID).assignedElements();';
    expect(fencedCallFindings(maskLiterals(chained).masked)).toHaveLength(1);

    const fenced =
      'const slotNode = this.renderRoot.getElementById(CURRENT_STEP_SLOT_ID);\nconst a = slotNode.assignedElements();';
    expect(fencedCallFindings(maskLiterals(fenced).masked)).toEqual([]);
  });

  it('container-source-never-reaches-a-child catches a reach added to the REAL element, in the place one would go', () => {
    // A scan can be correct on a five-line fragment and still miss the same defect at the bottom
    // of a sixteen-hundred-line file. This damages the module the widget really ships, at the
    // one place that already holds a child: the focus handoff. `child.hidden = true` is UI-SPEC
    // CS-2's named hazard and is on none of `CONTAINER-017`'s three enumerated lists, so it is
    // exactly the reach an implementer arrives at without believing they broke anything.
    const { stripped } = sourceOf('index.js');
    const anchor = 'const assigned = this.assignedToCurrentStep();';
    expect(stripped, 'the anchor must be findable before it can be damaged').toContain(anchor);
    expect(stripped.split(anchor)).toHaveLength(2);

    const damaged = stripped.replace(
      anchor,
      `${anchor}\n    if (assigned !== null) assigned.hidden = false;`,
    );
    expect(damaged, 'the manufacture must actually change the source').not.toBe(stripped);

    expect(reachVectors(damaged)).toEqual(['hidden-write']);
    expect(memberReaches(maskLiterals(damaged).masked)).toEqual(['child member: assigned.hidden']);
    // And the real source, unchanged, reports neither. Without this the case above would pass
    // against a scan that reported everything.
    expect(reachVectors(stripped)).toEqual([]);
    expect(memberReaches(maskLiterals(stripped).masked)).toEqual([]);
  });

  it('container-source-never-reaches-a-child catches a slotchange listener added to the REAL element', () => {
    // The second at-risk surface and the one with the best-sounding motive: keeping the step
    // count in step with what actually mounted. `src/steps.js` rejects it by name — the order is
    // the AUTHORED order and is never re-derived, because a child that failed integrity would
    // silently renumber every step after it and two learners on the same content would be given
    // different numbers for the same question (UI-SPEC SL-3).
    const { stripped } = sourceOf('index.js');
    const anchor = 'const slotNode = this.renderRoot.getElementById(CURRENT_STEP_SLOT_ID);';
    expect(stripped).toContain(anchor);

    const damaged = stripped.replace(
      anchor,
      `${anchor}\n    slotNode.addEventListener('slotchange', () => this.requestUpdate());`,
    );
    expect(damaged).not.toBe(stripped);
    expect(reachVectors(damaged)).toEqual(['slotchange']);
  });

  it('container-source-never-reaches-a-child catches a construction added to the REAL step module', () => {
    // `CONTAINER-005`. `steps.js` is a pure module that imports nothing, so a child constructed
    // there would be the furthest thing from the focus handoff anybody watches — which is why
    // the scan covers every module rather than the one that renders.
    const { stripped } = sourceOf('steps.js');
    const damaged = `${stripped}\nexport function mount(doc, tag) {\n  return doc.createElement(tag);\n}\n`;
    expect(reachVectors(stripped)).toEqual([]);
    expect(reachVectors(damaged)).toEqual(['createElement']);
  });

  it('container-source-never-reaches-a-child catches a hidden write added to the REAL stylesheet module', () => {
    // A stylesheet module cannot touch a child, but it is where the trace of somebody who did
    // would be left — and `styles.js` is the module holding the written rejection of every
    // alternative to styling the container's OWN wrapper. Scanning it is what makes that route
    // fail here rather than in review.
    const { stripped } = sourceOf('styles.js');
    expect(reachVectors(stripped)).toEqual([]);

    const damaged = `${stripped}\nexport function hide(child) {\n  child.hidden = true;\n}\n`;
    expect(reachVectors(damaged)).toEqual(['hidden-write']);
  });

  it('container-source-never-reaches-a-child strips prose that names the reaches, and hides nothing behind it', () => {
    // The defect this file would have on its first run without the stripper. `src/index.js`'s
    // header names five of the nine while explaining that it performs none of them.
    expect(reachVectors(stripComments('// there is no assignedNodes here\n'))).toEqual([]);
    expect(reachVectors(stripComments('/* and no child.hidden = true either */\n'))).toEqual([]);
    // And the stripper is not a licence to hide one: the same text in CODE is caught.
    expect(
      reachVectors(stripComments('child.hidden = true; // and no child.hidden here\n')),
    ).toEqual(['hidden-write']);
  });

  it('container-source-never-reaches-a-child reports a desynced mask instead of scanning blanks', () => {
    // The self-check the member-access rules depend on. A mask left in a string state blanks
    // everything after it, and a scan over blanks finds nothing and looks healthy — which is the
    // exact defect this file is about.
    expect(maskLiterals("const a = 'unterminated;\nconst b = child.title;").terminated).toBe(false);
    expect(maskLiterals('const a = 1;').terminated).toBe(true);
  });
});

// ── THE WIDGET NEVER ASSIGNS ITS OWN HOST INPUTS ──
//
// `config`, `contentLanguage`, `reducedMotion`, `contrast`, `contentInstanceId` and `widgetId`
// are the host's to set. A container that wrote one of them could put a value of its own in front
// of the rest of its code, and the container's whole claim is that it receives facts and decides
// nothing. The base sets their defaults, so the module has no reason to touch them, and this scan
// holds that: no assignment, no `Object.assign(this`, no `Reflect.set(this`. Read on the same
// comment-stripped text as the reach vectors above, and proven against the real module.
const HOST_INPUT_WRITES = [
  /\bthis\.(?:config|contentLanguage|reducedMotion|contrast|contentInstanceId|widgetId)\s*=(?!=)/g,
  /\bObject\.assign\(\s*this\b/g,
  /\bReflect\.set\(\s*this\b/g,
];

/**
 * Every write to a host input found in a module's comment-stripped text.
 *
 * @param {string} code
 * @returns {string[]}
 */
function hostInputWrites(code) {
  return HOST_INPUT_WRITES.flatMap((pattern) => [...code.matchAll(pattern)].map(([hit]) => hit));
}

describe('container-source-never-assigns-a-host-input', () => {
  for (const name of SOURCES) {
    it(`container-source-never-assigns-a-host-input has no this.config =, Object.assign(this or Reflect.set(this in ${name}`, () => {
      expect(hostInputWrites(sourceOf(name).stripped)).toEqual([]);
    });
  }

  it('container-source-never-assigns-a-host-input reports each write spliced into the REAL module', () => {
    const real = sourceOf('index.js').stripped;
    expect(real).toContain('constructor()');
    const damages = {
      'an assignment to config': 'this.config = {};',
      'an assignment to a preference': 'this.reducedMotion = true;',
      'Object.assign(this': 'Object.assign(this, { config: {} });',
      'Reflect.set(this': "Reflect.set(this, 'config', {});",
    };
    for (const [label, line] of Object.entries(damages)) {
      const damaged = real.replace('constructor() {', `constructor() {\n    ${line}`);
      expect(damaged, label).not.toBe(real);
      expect(hostInputWrites(damaged), label).toHaveLength(1);
    }
  });

  it('container-source-never-assigns-a-host-input does not report the writes the module genuinely makes', () => {
    // Its own fields are assigned in the constructor, and a comparison is not an assignment.
    expect(hostInputWrites('this.slots = []; this.currentStep = 0;')).toEqual([]);
    expect(hostInputWrites('if (this.config === null) return;')).toEqual([]);
    expect(hostInputWrites('Object.assign(target, values);')).toEqual([]);
  });
});
