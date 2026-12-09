// CONTAINER-010 asserted over the whole package instead of over one test's inputs.
//
// A behavioural test can show that the container did not compute an aggregate ON THE NUMBERS
// SOME TEST SUPPLIED. It cannot show that the container CANNOT. That is a claim about an
// ABSENCE, and an absence is the one thing a passing behaviour cannot demonstrate — the same
// argument `packages/viewer/test/no-context-in-payload.test.js` makes for its own subject, and
// it is sharper here, because the code path that would compute an aggregate is exactly the one
// no test drives: it does not exist yet.
//
// ── THE FILE'S NAME IS WIDER THAN ITS CLAIM, AND THE GAP IS THE FIRST THING STATED ──
//
// This file is called `no-arithmetic.test.js` and it does NOT prove that there is no arithmetic
// in `widgets/container/src/`. THERE IS. `Math.round(value * 100)` is in `src/index.js` and four
// index moves are in `src/steps.js`, and both are named in those files' own headers as admitted
// limits. Anybody who reads the filename, greps for `*`, finds one, and concludes the gate is
// broken has found the gap between a name and a claim — so the claim is written here, in the
// first paragraph, where they will read it before they reach for the ban.
//
// WHAT THIS GATE PROVES IS UI-SPEC AG-1's OWN OPERATIONAL WORDING: THE PACKAGE PERFORMS NO
// AGGREGATION OVER CHILDREN. No division, no modulo, no compound assignment, no increment or
// decrement, and no `reduce`. `src/steps.js` states the same distinction in its own header —
// "NO ARITHMETIC OVER CHILDREN, WHICH IS A NARROWER AND MORE CHECKABLE CLAIM THAN 'NO
// ARITHMETIC'" — and it states the consequence too: "a scan that failed on `+ 1` would have to
// be weakened until it failed on nothing."
//
// ── THE MULTIPLICATION IS A STATED LIMIT OF THIS GATE, NOT AN EXEMPTION IN IT ──
//
// The distinction is the whole of it. AN EXEMPTION would widen the ban to catch `*` and then
// carve out the one line that trips it. That reads as permission with a hole in it: the next
// reader who needs a second multiplication finds a precedent for adding a second carve-out, and
// carve-outs are how a gate becomes decorative. A STATED LIMIT says what the gate does and does
// not prove, and leaves the ban where it is — `*` was never banned, so there is nothing to
// exempt.
//
// The rounding is in this package BY A DECISION TAKEN AT A BLOCKING CHECKPOINT. `Math.round`
// shipped first in `packages/viewer/src/aggregate.js`; it was moved here because AG-4's
// away-from-the-boundary rule needs to know whether the value was STRICTLY ABOVE ZERO, which
// the rounding itself destroys, so whoever rounds must be whoever renders. Widening the ban to
// catch `*` would turn this gate RED AGAINST CORRECT CODE that a developer decision put there,
// and a gate that is red against correct code is a gate somebody turns off. See
// `{@link wholePercent}` in `src/index.js` for the full argument.
//
// ── AND THE LIMIT IS MEASURED RATHER THAN LEFT AS PROSE ──
//
// A limit stated in a comment rots the first time somebody adds a sixth expression, and nothing
// notices. So the second `describe` below COUNTS the arithmetic the ban does not cover and pins
// it: exactly ONE multiplicative operator in code position across the package, and exactly FOUR
// numeric additive expressions, all four in `src/steps.js`. That is not a licence and not an
// allow-list — nothing is skipped by the ban, because the ban never covered these — it is the
// gate reporting the size of its own blind spot. A sixth expression makes it red, and whoever
// wrote the sixth has to come and state it in the source header the way the first five are
// stated. String concatenation is deliberately NOT pinned: a new diagnostic message is not an
// arithmetic change, and a census that went red on a reworded warning would be the crying-wolf
// failure arriving through the back door.
//
// ── TWO NARROWINGS, EACH ARGUED, AND ONE DELIBERATE NON-NARROWING ──
//
// The naive pattern is "a `/` anywhere in the source". Over this package's real text it reports
// 22 lines, none of which is a division. Both narrowings below remove a class of text in which a
// division operator CANNOT occur, which is why neither can hide one.
//
//   1. COMMENTS, removed by `strip-comments.js`. A division cannot be inside a comment, because
//      a comment is not evaluated. The narrowing is load-bearing here rather than hypothetical:
//      `src/index.js` argues in prose about `/`, about `reduce`, and about accumulation, so the
//      unstripped scan reports the file for documenting the rule it obeys. The proof that this
//      does not admit a real division is the last case in the second `describe`, which puts a
//      division in CODE on a line whose comment names one, and gets exactly one finding.
//
//   2. THE TEXT OF STRING AND TEMPLATE LITERALS, blanked by `maskLiterals` below. A division
//      cannot be inside a string literal, because a string literal is data. This removes every
//      one of the 22: four module specifiers (`'@webnubs/widget-base/lit'`, `'./i18n/en.json'`,
//      `'./steps.js'`, `'./styles.js'`) and eighteen HTML closing tags inside `html` templates.
//      THE MASK KEEPS `${...}` INTERPOLATIONS AS CODE, which is what stops it hiding a real
//      division: `html`<p>${total / n}</p>`` is exactly where somebody would compute an
//      aggregate on the way to rendering it, and the second `describe` proves that case is
//      caught. Blanking whole template literals would have hidden it, which is why the mask is
//      a small state machine rather than a regex over backticks.
//
// AND THE NON-NARROWING: A REGEX LITERAL IS NOT RECOGNISED, AND WILL BE REPORTED AS A DIVISION.
// There is no regex literal anywhere in `widgets/container/src/` today. If one arrives, this
// gate goes red and somebody has to look at it — which is the correct outcome for a package
// whose entire subject is what it does not contain, and strictly better than a heuristic that
// guesses at operator-versus-regex position and guesses wrong in the one direction that
// matters. The mask's `terminated` self-check is what turns a regex containing a quote
// character into a loud failure instead of a silent desync.
//
// ── ANTI-VACUITY, WHICH IS THE HARDER HALF ──
//
// Every assertion in the first `describe` has the form "the scan found nothing", and that is the
// sentence a scan which finds nothing in ANYTHING satisfies forever. So every check runs in both
// directions: against the real sources, where it must report nothing, and against a manufactured
// source carrying exactly ONE violation, where it must report exactly that one. The specificity
// half is asserted too, and it is not decoration — this package has a reactive property called
// `reducedMotion`, which appears three times in the stripped source and which a substring scan
// for `reduce` reports on its first run. This phase has already lost time to a scan whose regex
// matched a catalogue key. A scan that cries wolf gets switched off, and a switched
// off scan and a vacuous one report the same nothing.
//
// ── THE OTHER HALF OF AG-1 IS ASSERTED NEXT DOOR, BY PATH ──
//
// AG-1's prohibition is "no `/`, no `reduce`, no accumulation over children" and it has two
// halves. This file owns the operators. `widgets/container/test/no-child-reach.test.js` owns the
// other one: that nothing in this package can obtain a collection of children to accumulate
// over in the first place. Neither is the rule on its own, and a reader who finds one should be
// able to find the other, so the path is asserted rather than mentioned.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { stripComments } from './strip-comments.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');

/** The other half of AG-1, named by path so the pair is discoverable from this end. */
const CHILD_REACH_ASSERTION = 'no-child-reach.test.js';

/**
 * Every module in this package's `src/`.
 *
 * LISTED RATHER THAN GLOBBED, on the Ordering's rule: a glob silently covers a new module and
 * silently stops covering a renamed one, and the list going stale is a fact worth failing on.
 * The completeness case below is what asserts the list is still the directory. `src/i18n/` is a
 * directory of catalogs rather than modules and holds no code.
 */
const SOURCES = ['index.js', 'steps.js', 'styles.js'];

/**
 * The source with the TEXT of every string and template literal blanked, and interpolations
 * left as code.
 *
 * A SECOND COPY OF THIS FUNCTION LIVES IN `no-child-reach.test.js`, AND THE COUNT IS WRITTEN
 * DOWN RATHER THAN LEFT TO BE DISCOVERED. It is not shared for the reason `strip-comments.js`
 * exists as a plain module: a test file that imported another test file would REGISTER that
 * file's describe blocks inside its own, so every case in it would run twice and a failure
 * would name the wrong file. Moving it into `strip-comments.js` was considered and rejected —
 * that file is a marked transcription of `widgets/ordering/test/strip-comments.js`, every
 * departure in it is annotated against the sibling, and a second exported function would make
 * it stop being a transcription of anything. Two copies inside one package is the thing that
 * file's own header warns about, so the warning is answered here instead of ignored: if a
 * third consumer ever needs this, that is the point at which a `mask-literals.js` beside the
 * stripper becomes the smaller cost, and it must be ONE COPY PER PACKAGE and never a hoist
 * into a workspace package.
 *
 * WHY A STATE MACHINE AND NOT A REGEX. The one thing this must not do is hide code. A regex
 * over backticks would blank an entire `html` template including its `${...}` interpolations,
 * and an interpolation is exactly where an aggregate would be computed on its way to being
 * rendered. So the machine tracks four states and a stack: code, `'`, `"`, and template static
 * text, with `${` pushing back into code and the matching `}` popping out.
 *
 * LENGTH AND LINE COUNT ARE PRESERVED. Blanked characters become spaces and newlines are kept,
 * so a line number in a finding is a line number in the stripped source and a reader can go to
 * it. That matters more than it sounds: a finding a reader cannot locate is a finding they
 * argue with rather than fix.
 *
 * `terminated` IS THE SELF-CHECK AND IT IS NOT OPTIONAL. If the machine ends anywhere but in
 * code state with an empty stack, it desynced — an unbalanced quote, a regex literal containing
 * an apostrophe, or the `strip-comments` line rule reaching into a string that held a `//` and
 * leaving it unterminated. A desynced mask blanks code, and blanked code is a scan that
 * reports nothing while looking healthy, which is this file's whole subject. Every case below
 * asserts it.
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

/** Comment-stripped, literal-masked source for one of this package's modules. */
function maskedSource(name) {
  const stripped = stripComments(readFileSync(join(SRC, name), 'utf8'));
  const { masked, terminated } = maskLiterals(stripped);
  return { masked, stripped, terminated };
}

/**
 * The operators an aggregation over children is built out of, matched longest-first so one
 * violation produces one finding.
 *
 * ORDER IS THE SPECIFICITY CONTROL. `/=` contains a `/`; matched as two patterns it would be
 * reported once as a compound assignment and once as a division, and a scan that reports a
 * single breach twice is a scan whose first real failure looks like two and gets argued with.
 * One alternation, longest branch first, means the tokeniser consumes `/=` whole.
 *
 * `*` AND `**` ARE ABSENT FROM THIS LIST ON PURPOSE. See the header: the multiplication is a
 * stated limit of this gate rather than an exemption in it, and the census below measures it.
 */
const OPERATOR = /\*\*=|[+\-*/%]=|\+\+|--|\/|%/g;

/** How a matched operator is reported. */
const OPERATOR_KIND = Object.freeze({
  '/': 'division',
  '%': 'modulo',
  '++': 'increment',
  '--': 'increment',
});

/**
 * Every aggregation construct in a masked source, by kind and line.
 *
 * ONE FUNCTION, RUN OVER THE REAL SOURCES AND OVER THE MANUFACTURED VIOLATIONS. A test that
 * restated the rule inside its manufactured cases would be asserting that two copies of the
 * rule agree rather than that one scan works.
 *
 * `reduce` IS MATCHED IN ITS CALL FORM AND THE LIMIT IS STATED: a `reduce` reached through
 * `Reflect.apply` or through a computed member name is not seen here. That is what
 * `test/browser/aggregate-readout.test.js` is for, and it is why this file is one tier of the
 * claim rather than the whole of it.
 *
 * @param {string} masked Comment-stripped, literal-masked source.
 * @returns {Array<{kind: string, line: number, text: string}>}
 */
export function aggregationFindings(masked) {
  const found = [];
  const lineAt = (index) => masked.slice(0, index).split('\n').length;
  const textAt = (index) => masked.split('\n')[lineAt(index) - 1].trim();

  for (const match of masked.matchAll(OPERATOR)) {
    const token = match[0];
    const kind = OPERATOR_KIND[token] ?? 'compound-assignment';
    found.push({ kind, line: lineAt(match.index), text: textAt(match.index) });
  }

  // `\s*\(` is what keeps `reducedMotion` — a reactive property this element genuinely declares,
  // present three times in the stripped source — out of the findings. Asserted by name below.
  for (const match of masked.matchAll(/\breduce(?:Right)?\s*\(/g)) {
    found.push({ kind: 'reduce-call', line: lineAt(match.index), text: textAt(match.index) });
  }

  return found.sort((a, b) => a.line - b.line || a.kind.localeCompare(b.kind));
}

/**
 * Every multiplicative and additive operator the ban does NOT cover, classified.
 *
 * THIS IS THE MEASUREMENT OF THE GATE'S BLIND SPOT AND NOT A SECOND BAN. An additive operator
 * whose nearest non-whitespace neighbour on either side is a quote or a backtick is joining two
 * strings; anything else is numeric. The distinction is made on the MASKED source, where a
 * string literal has kept its delimiters and lost its text, so it is a mechanical test rather
 * than a judgement.
 *
 * @param {string} masked Comment-stripped, literal-masked source.
 * @returns {{multiplicative: Array<{line: number, text: string}>, numericAdditive: Array<{line: number, text: string}>, concatenations: number}}
 */
export function admittedArithmetic(masked) {
  const lines = masked.split('\n');
  const lineAt = (index) => masked.slice(0, index).split('\n').length;
  const multiplicative = [];
  const numericAdditive = [];
  let concatenations = 0;

  for (const match of masked.matchAll(/\*\*?|[+-]/g)) {
    const at = match.index;
    // Operators the ban already owns are not the blind spot; skip them so one construct is not
    // counted by two measurements.
    if (/[+\-*/%]=|\+\+|--/.test(masked.slice(at, at + 2))) continue;
    if (masked[at - 1] === '=' || masked[at - 1] === '+' || masked[at - 1] === '-') continue;

    const line = lineAt(at);
    const text = lines[line - 1].trim();
    if (match[0].startsWith('*')) {
      multiplicative.push({ line, text });
      continue;
    }

    const before = masked.slice(0, at).replace(/\s+$/, '').slice(-1);
    const after = masked
      .slice(at + 1)
      .replace(/^\s+/, '')
      .slice(0, 1);
    if (`'"\``.includes(before) || `'"\``.includes(after)) concatenations += 1;
    else numericAdditive.push({ line, text });
  }

  return { multiplicative, numericAdditive, concatenations };
}

describe('container-source-has-no-arithmetic', () => {
  for (const name of SOURCES) {
    it(`container-source-has-no-arithmetic performs no aggregation over children in ${name} (CONTAINER-010)`, () => {
      const { masked, terminated } = maskedSource(name);
      expect(terminated, 'the literal mask desynced, so the scan read damaged input').toBe(true);
      expect(aggregationFindings(masked)).toEqual([]);
    });
  }

  it('container-source-has-no-arithmetic scanned real code rather than an empty string', () => {
    // Anti-vacuity for the stripper AND for the mask. Either could return blanks and every
    // assertion above would pass over nothing, forever, while looking like a suite. Each module
    // is checked with a token only that module has, so a mix-up in the list fails here too.
    //
    // THE SIZE FLOOR IS ON THE STRIPPED TEXT AND NOT ON THE MASKED TEXT, AND THAT IS A
    // MEASUREMENT RATHER THAN A CONVENIENCE. `styles.js` is one `css` template with a short
    // module wrapper around it, so masking its literal text correctly leaves 178 non-whitespace
    // characters of code — under any floor a reader would think reasonable for a 24kB module.
    // A floor on the masked text would therefore have to be set so low that a genuinely blanked
    // `index.js` would clear it, which is the vacuity this case exists to catch. So the floor
    // proves the STRIPPER produced code, and the marker — a declaration, which is code and
    // survives masking — proves the MASK did not eat it.
    const markers = {
      'index.js': 'export class WidgetClass',
      'steps.js': 'export function readSlotList',
      'styles.js': 'export const styles',
    };
    for (const [name, marker] of Object.entries(markers)) {
      const { masked, stripped } = maskedSource(name);
      expect(masked, name).toContain(marker);
      expect(stripped.replaceAll(/\s/g, '').length, name).toBeGreaterThan(500);
    }
  });

  it('container-source-has-no-arithmetic scans every module in src/, so the list cannot go stale', () => {
    const present = readdirSync(SRC)
      .filter((name) => name.endsWith('.js'))
      .sort();
    expect(present).toEqual([...SOURCES].sort());
  });

  it('container-source-has-no-arithmetic names the other half of AG-1 by path', () => {
    // AG-1 is "no `/`, no `reduce`, no accumulation over children". This file owns the
    // operators; the file named here owns the fact that nothing in the package can obtain a
    // collection of children to accumulate over. A reader who found one and not the other would
    // reasonably think this gate was the whole rule.
    expect(CHILD_REACH_ASSERTION).toBe('no-child-reach.test.js');
    expect(readdirSync(HERE)).toContain(CHILD_REACH_ASSERTION);
  });
});

describe('container-source-has-no-arithmetic — the stated limit, measured rather than asserted', () => {
  // NOT AN ALLOW-LIST. Nothing here is skipped by the ban above, because the ban never covered
  // it. This is the gate reporting the size of its own blind spot, so that the blind spot cannot
  // grow without somebody noticing.

  it('container-source-has-no-arithmetic admits exactly one multiplication, and it is the AG-4 rounding', () => {
    const all = SOURCES.flatMap((name) =>
      admittedArithmetic(maskedSource(name).masked).multiplicative.map((hit) => ({
        ...hit,
        name,
      })),
    );
    expect(all).toHaveLength(1);
    expect(all[0].name).toBe('index.js');
    expect(all[0].text).toBe('const rounded = Math.round(value * 100);');
    // If this went red because a SECOND multiplication arrived: do not widen the ban and do not
    // add a carve-out. State the new expression in `src/index.js`'s header the way the rounding
    // is stated, and then change the count here with the argument attached.
  });

  it('container-source-has-no-arithmetic admits exactly four numeric additions, all index moves in steps.js', () => {
    const byFile = Object.fromEntries(
      SOURCES.map((name) => [name, admittedArithmetic(maskedSource(name).masked).numericAdditive]),
    );
    expect(byFile['index.js']).toEqual([]);
    expect(byFile['styles.js']).toEqual([]);
    expect(byFile['steps.js'].map((hit) => hit.text)).toEqual([
      'return index + 1;',
      'if (index >= total) return total - 1;',
      'const candidate = from + 1;',
      'const candidate = from - 1;',
    ]);
    // `src/steps.js`'s own header states why these are not what CONTAINER-010 forbids: moving a
    // cursor along the host-pushed list reaches for no child, reads nothing a child reported,
    // and produces no number a learner is graded on.
  });

  it('container-source-has-no-arithmetic does not pin string concatenation, and says why', () => {
    // The seven `+` in `index.js` join the halves of console diagnostics. Rewording a warning is
    // not an arithmetic change, and a census that went red on it would be the crying-wolf
    // failure arriving by the back door. The count is asserted to be positive so the classifier
    // is proved to be doing the classification rather than returning zero for everything.
    const index = admittedArithmetic(maskedSource('index.js').masked);
    expect(index.concatenations).toBeGreaterThan(0);
    expect(index.numericAdditive).toEqual([]);
  });
});

describe('container-source-has-no-arithmetic — the scan reports a breach when there is one', () => {
  it('container-source-has-no-arithmetic catches a division, and reports exactly one finding', () => {
    const found = aggregationFindings(maskLiterals('const share = scored / total;').masked);
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe('division');
  });

  it('container-source-has-no-arithmetic catches a reduce, and does not catch reducedMotion', () => {
    // THE SPECIFICITY CONTROL THIS PACKAGE ACTUALLY NEEDS. `reducedMotion` is a reactive
    // property this element declares, and it survives comment-stripping three times. A substring
    // scan for `reduce` reports it on the first run, and a scan that reports correct code on its
    // first run is a scan somebody deletes.
    const caught = aggregationFindings(
      maskLiterals('const sum = results.reduce((a, b) => a, 0);').masked,
    );
    expect(caught).toHaveLength(1);
    expect(caught[0].kind).toBe('reduce-call');

    expect(
      aggregationFindings(
        maskLiterals('this.reducedMotion = false; if (this.reducedMotion === true) {}').masked,
      ),
    ).toEqual([]);
  });

  it('container-source-has-no-arithmetic catches accumulation and reports it once, not twice', () => {
    const compound = aggregationFindings(maskLiterals('total += one;').masked);
    expect(compound).toHaveLength(1);
    expect(compound[0].kind).toBe('compound-assignment');

    // `/=` contains a `/`. Reported twice it would make one breach look like two.
    const divideAssign = aggregationFindings(maskLiterals('total /= count;').masked);
    expect(divideAssign).toHaveLength(1);
    expect(divideAssign[0].kind).toBe('compound-assignment');

    const increment = aggregationFindings(maskLiterals('count++;').masked);
    expect(increment).toHaveLength(1);
    expect(increment[0].kind).toBe('increment');
  });

  it('container-source-has-no-arithmetic does not report the constructs this package really contains', () => {
    // The checker must DISTINGUISH rather than reject everything it is shown. All four of these
    // are in `widgets/container/src/` today, and a scan that reported any of them would be red
    // against correct code on the day it landed.
    expect(
      aggregationFindings(maskLiterals("import { styles } from './styles.js';").masked),
    ).toEqual([]);
    expect(
      aggregationFindings(maskLiterals('const a = html`<div class="step"></div>`;').masked),
    ).toEqual([]);
    expect(
      aggregationFindings(maskLiterals('const rounded = Math.round(value * 100);').masked),
    ).toEqual([]);
    expect(aggregationFindings(maskLiterals('return index + 1;').masked)).toEqual([]);
    expect(aggregationFindings(maskLiterals('const total = places.length;').masked)).toEqual([]);
  });

  it('container-source-has-no-arithmetic catches a division inside a template interpolation', () => {
    // THE CASE THE OBVIOUS MASK WOULD HAVE HIDDEN. Blanking whole template literals is one line
    // shorter and would blind the scan to exactly where an aggregate gets computed: on the way
    // into the markup that renders it.
    const found = aggregationFindings(
      maskLiterals('const a = html`<p>${scored / total}</p>`;').masked,
    );
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe('division');

    // And the complement: the closing tag beside it is NOT a division.
    expect(aggregationFindings(maskLiterals('const a = html`<p>${text}</p>`;').masked)).toEqual([]);
  });

  it('container-source-has-no-arithmetic catches a breach in the REAL renderScore, which is where one would go', () => {
    // A scan can be correct on a five-line fragment and still miss the same defect at the bottom
    // of a sixteen-hundred-line file. This manufactures the violation by damaging the module the
    // widget really ships, in the position somebody implementing a container-side aggregate would
    // put it: a mean computed from the children's own results, rendered where the host's number
    // is rendered now.
    //
    // THE ANCHOR IS `renderScore`'s FIRST STATEMENT, which appears exactly once.
    const { stripped } = maskedSource('index.js');
    const anchor = "if (aggregateShape(this.aggregate) !== 'scored') return nothing;";
    expect(stripped, 'the anchor must be findable before it can be damaged').toContain(anchor);
    expect(stripped.split(anchor)).toHaveLength(2);

    const damaged = stripped.replace(
      anchor,
      `${anchor}\n    const mine = this.results.reduce((a, r) => a, 0);`,
    );
    expect(damaged, 'the manufacture must actually change the source').not.toBe(stripped);

    const { masked, terminated } = maskLiterals(damaged);
    expect(terminated).toBe(true);
    const found = aggregationFindings(masked);
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe('reduce-call');
  });

  it('container-source-has-no-arithmetic catches a division added to the REAL wholePercent', () => {
    // The second at-risk surface, and the one that looks most reasonable: turning the host's
    // already-aggregated unit-interval number back into a fraction of something. The moment a
    // denominator appears in this package, the container is deriving the score rather than
    // rendering it.
    const { stripped } = maskedSource('index.js');
    const anchor = 'const rounded = Math.round(value * 100);';
    expect(stripped).toContain(anchor);
    expect(stripped.split(anchor)).toHaveLength(2);

    const damaged = stripped.replace(anchor, 'const rounded = Math.round((value / total) * 100);');
    expect(damaged).not.toBe(stripped);

    const found = aggregationFindings(maskLiterals(damaged).masked);
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe('division');
  });

  it('container-source-has-no-arithmetic catches an accumulator added to the REAL step module', () => {
    // `steps.js` is the module that already does the only additive arithmetic in the package, so
    // it is where a fifth expression would look least out of place — and it is the module a
    // reader who skimmed the census would assume was exempt. It is not: the ban runs over it
    // unchanged, and only the four pinned index moves are outside the ban.
    const { stripped } = maskedSource('steps.js');
    const anchor = 'export function readSlotList(slots) {';
    expect(stripped).toContain(anchor);

    const damaged = `${stripped}\nexport function totalScore(places) {\n  let sum = 0;\n  for (const p of places) sum += 1;\n  return sum;\n}\n`;
    const found = aggregationFindings(maskLiterals(damaged).masked);
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe('compound-assignment');
  });

  it('container-source-has-no-arithmetic catches a division on a line whose comment names one', () => {
    // THE PROOF THAT NARROWING 1 DOES NOT ADMIT A REAL DIVISION. The stripper removes the prose
    // about `/` that makes the naive scan red against a correct module — and it is not a licence
    // to hide one behind that prose, because the code on the same line survives.
    expect(aggregationFindings(maskLiterals(stripComments('// never a / here\n')).masked)).toEqual(
      [],
    );

    const found = aggregationFindings(
      maskLiterals(stripComments('const share = a / b; // never a / here\n')).masked,
    );
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe('division');
  });

  it('container-source-has-no-arithmetic catches a division beside a masked string, so narrowing 2 hides nothing', () => {
    // THE PROOF THAT NARROWING 2 DOES NOT ADMIT A REAL DIVISION. A module specifier and a closing
    // tag are removed; a division standing next to either is not.
    const found = aggregationFindings(
      maskLiterals("import x from './steps.js';\nconst share = a / b;").masked,
    );
    expect(found).toHaveLength(1);
    expect(found[0].kind).toBe('division');
  });

  it('container-source-has-no-arithmetic reports a desynced mask instead of scanning blanks', () => {
    // The failure the `terminated` self-check exists for: an unbalanced quote leaves the machine
    // in a string state, blanking everything after it. A scan over blanks finds nothing and looks
    // healthy, which is the exact defect this whole file is about.
    expect(maskLiterals("const a = 'unterminated;\nconst share = x / y;").terminated).toBe(false);
    expect(maskLiterals('const share = x / y;').terminated).toBe(true);
  });

  it('container-source-has-no-arithmetic notices when the limit census grows', () => {
    // The census is only worth having if it can go red. A second multiplication in the REAL
    // source is manufactured here and the count is asserted to move.
    const { stripped } = maskedSource('index.js');
    const anchor = 'const rounded = Math.round(value * 100);';
    const damaged = stripped.replace(anchor, `${anchor}\n  const doubled = value * 2;`);
    expect(damaged).not.toBe(stripped);
    expect(admittedArithmetic(maskLiterals(stripped).masked).multiplicative).toHaveLength(1);
    expect(admittedArithmetic(maskLiterals(damaged).masked).multiplicative).toHaveLength(2);
  });
});
