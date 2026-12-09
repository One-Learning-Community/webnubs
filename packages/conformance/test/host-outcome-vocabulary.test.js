// The five command vocabularies, watched rather than trusted.
//
// ── WHY THIS FILE EXISTS ──
//
// `callAdapter` checks that an adapter's `outcome` is one of the eleven shared `OUTCOMES`
// and nothing else. WHICH COMMAND the word answers is a separate question, and each family
// file answers it with its own module-private closed set: `INSTALL_OUTCOMES`,
// `ENVELOPE_OUTCOMES`, `RENDER_OUTCOMES`, `MIGRATE_OUTCOMES`, `AUTHORING_OUTCOMES`. Five
// copies of a partition of one union.
//
// FIVE COPIES IS A DECISION, NOT AN ACCIDENT, and the decision taken is ADD
// ALONGSIDE, AS ACCEPTED DEBT. The three shipped
// enforcements are structurally different rather than three copies — `install.js` returns
// `undetermined(...)` for the whole family from inside its case loop, `envelope.js` blanks
// per identifier from a `casesFor(id)` filter, `render.js` filters per case in a
// single-identifier family — so a shared helper would have to absorb three shapes to remove
// two copies, and what the guard is actually worth is each file's argued, command-specific
// prose about what THAT family's omission cost, measured.
//
// THE DEBT IS DRIFT, AND THIS FILE IS THE INTEREST PAYMENT. Four drifts are invisible with
// every other test green, and each has a case below:
//
//   1. a word added to `OUTCOMES` with no command claiming it
//   2. a copy admitting a word the union dropped
//   3. a vocabulary declared and never consulted
//   4. a vocabulary WIDENED to admit another command's word
//
// The file claimed all four and carried 1 and 2. Case 3 counted name
// occurrences, so the explanatory comment beside each guard paid the floor on its own and
// deleting the enforcement kept the pin green; it now reads comment-stripped source. Case 4
// was not asserted at all, and it is that earlier finding reopening: a widened vocabulary grades an answer
// to a question nobody asked while every membership and coverage property still holds.
//
// WHAT IS IMPORTED AND WHAT IS RESTATED, AND WHY THEY DIFFER. `OUTCOMES` and `COMMANDS` are
// imported and never restated, because they GROW and a copy falls silently behind — which is
// not hypothetical: the generated `init` README fell behind `OUTCOMES` for a whole release
// for exactly this reason, nothing having derived it from the source. The per-command
// vocabularies are the opposite case. They are CLOSED, so their failure mode is a silent
// widening rather than a silent lag, and the second copy in the `VOCABULARY` ledger is what
// makes a one-place widening red. Import what grows; restate what is closed.
//
// ── THE TWO PROMOTE TRIGGERS ──
//
// The add-alongside decision is not permanent, and these are the conditions that end it.
// Either turns a one-file edit into a five-file edit and makes the copies cost more than the
// per-file prose is worth:
//
//   1. A SEVENTH COMMAND joins `COMMANDS`. Property five below is the assertion that fires.
//   2. THE DESTINATION SEMANTICS CHANGE — a foreign answer ceasing to be a cantTell. There
//      is no assertion for that one; it is a decision a human makes, recorded here so the
//      next reader meets it at the code as well as in the plan.
//
// ── WHY THE SETS ARE PARSED RATHER THAN IMPORTED ──
//
// They stay module-private. Exporting five module-private sets to satisfy a test would widen
// five modules' public surface for the test's convenience, which is the wrong direction.
// `host-cli-contract.test.js` sets the precedent for a structural pin that reads what it
// cannot import, and `host-covers-join.test.js` sets the house style for reading host-tier
// sources from disk and asserting a join across them.
//
// ── WHY THIS IS A NODE TEST AND NOT A PLAYWRIGHT ONE ──
//
// It reads source files. It opens no page, and a browser is not free: the widget suite
// carries a pre-existing WebKit timeout whose trigger is measured at roughly eleven more
// WebKit tests of any shape. See `host-covers-join.test.js` for the same reasoning.

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { OUTCOMES } from '../src/host-tier/adapter.js';
import { COMMANDS } from '../src/host-tier/descriptor.js';

/**
 * The five commands whose family file carries a closed set, and where to find it.
 *
 * Commands, file names and identifier names only. Outcome words appear in exactly two other
 * places here, both deliberate and both the point of an assertion rather than a convenience
 * copy: `UNCLAIMED` below, and the per-command `VOCABULARY` ledger that closes the earlier finding
 * widening gap — see that case for why a closed vocabulary is restated where the growing
 * union is imported.
 *
 * `validateEnvelope` is graded by `envelope.js` under the identifier `ENVELOPE_OUTCOMES`:
 * the file and the set are named for the requirement family, not for the command word. That
 * is the one place the established style bends, and it is recorded here rather than left to
 * look like a typo.
 */
const FAMILIES = Object.freeze([
  { command: 'install', file: 'install.js', set: 'INSTALL_OUTCOMES' },
  { command: 'validateEnvelope', file: 'envelope.js', set: 'ENVELOPE_OUTCOMES' },
  { command: 'render', file: 'render.js', set: 'RENDER_OUTCOMES' },
  { command: 'migrate', file: 'migrate.js', set: 'MIGRATE_OUTCOMES' },
  { command: 'authoring', file: 'authoring.js', set: 'AUTHORING_OUTCOMES' },
]);

/**
 * The one `OUTCOMES` member no family set claims, and the reason.
 *
 * `records` is the `operatorLog` command's word. `keying.js` grades that command by reading
 * a `records` ARRAY off the response and never reads `response.outcome` at all, so it
 * declares no outcome set and there is nothing for `records` to be a member of.
 *
 * THAT COMMAND IS NAMED HERE RATHER THAN GUARDED, and the distinction is deliberate.
 * Measured while planning this vocabulary check: `assertOperatorRecord`'s `verdictFor` routes every
 * not-happened case to `cantTell` before `holds(kind)` is consulted, so the false-PASS
 * direction the earlier finding describes is unreachable there today. The FAIL direction on the happened
 * path is reachable in principle — a host answering another command's word supplies no
 * `records` array and would be failed for a log it was never asked about — and that is NOT
 * closed by this round. It sits outside the review's scope fence, which names `migrate` and
 * `authoring` only, and it is a candidate for the next tranche.
 *
 * THIS CASE GOING RED BECAUSE A TWELFTH OUTCOME NAME ARRIVED IS THE INTENDED BEHAVIOUR, not
 * a fault in the test. A new word in the shared union needs a command that claims it;
 * otherwise `callAdapter` accepts a word that every family file will route to cantTell, and
 * the union has grown a name that means nothing to anyone.
 */
const UNCLAIMED = 'records';

/** The command `UNCLAIMED` belongs to — the documented sixth, guarded by no closed set. */
const UNGUARDED_COMMAND = 'operatorLog';

/**
 * Every `NAME_OUTCOMES = Object.freeze([...])` declaration in one source, parsed.
 *
 * FROZEN ARRAY, NOT FROZEN SET — an earlier review finding. All five were
 * `Object.freeze(new Set([...]))`, which seals a Set's own properties and leaves
 * `[[SetData]]` untouched: `Object.freeze(new Set(['migrated'])).add('installed')` mutates and
 * `Object.isFrozen` still reports true. Three files' prose leaned on a guarantee the call did
 * not make. A frozen array of strings is genuinely closed, and it is the shape `OUTCOMES` and
 * `COMMANDS` already use — so the five subsets now match the union they are subsets of instead
 * of diverging into a form that only looks stricter.
 *
 * Whitespace-tolerant on purpose: a four-member vocabulary does not fit the repository's
 * hundred-column line, so a declaration may wrap. A reader matching only the single-line form
 * would report that file as declaring no vocabulary at all.
 */
function declaredSetsIn(source) {
  const declaration = /const\s+([A-Z][A-Z_]*_OUTCOMES)\s*=\s*Object\.freeze\(\s*\[([\s\S]*?)\]/g;
  return [...source.matchAll(declaration)].map((match) => ({
    name: match[1],
    members: [...match[2].matchAll(/'([^']*)'/g)].map((member) => member[1]),
  }));
}

/**
 * Does a `/` at this point open a regex literal rather than divide?
 *
 * The standard heuristic: look back past whitespace at the last significant character. A
 * regex may follow anything that cannot END an expression; division must follow something
 * that can. Getting this wrong in the conservative direction strips a division, which only
 * makes the structural check below stricter.
 */
const opensRegex = (before) => {
  const trimmed = before.replace(/\s+$/, '');
  if (trimmed === '') return true;
  const last = trimmed[trimmed.length - 1];
  if ('(,=:[!&|?{};+-*%^~<>'.includes(last)) return true;
  return /\b(return|throw|typeof|instanceof|in|of|new|delete|void|case|do|else|yield|await)$/.test(
    trimmed,
  );
};

/**
 * A source with its comments removed, so prose cannot satisfy a structural assertion.
 *
 * SCANNED RATHER THAN PATTERN-MATCHED, and the reason is that the regex form failed in both
 * directions at once. `/^[^\n'"`]*\/\/.*$/gm` left a trailing comment
 * standing whenever anything earlier on the line contained a quote — so prose could still
 * satisfy the structural pin, which is the hole this helper exists to close — and it deleted
 * the CODE on any quote-free line carrying a trailing comment, which can only turn a real
 * enforcement invisible. A guard that both under- and over-reaches is worse than none,
 * because it reports confidently either way.
 *
 * This walks the source once, tracking string, template, comment AND regex-literal state.
 *
 * REGEX LITERALS ARE TRACKED, AND THE REASON IS NOT HYPOTHETICAL. An
 * earlier version claimed they were harmless because an empty regex is invalid JavaScript.
 * That is the wrong risk: a regex literal CONTAINING A QUOTE opens a string state that never
 * closes, so everything after it — comments included — survives stripping and the structural
 * check below silently goes back to being one prose can satisfy. `migrate.js` acquired
 * exactly such a literal in the same round this was written, so the gap closed between the
 * finding and the fix.
 *
 * Whether a `/` opens a regex or divides is not decidable from characters alone, so the usual
 * heuristic is used: a `/` begins a regex when the previous significant character is one that
 * cannot end an expression.
 *
 * THE HEURISTIC ERRS IN BOTH DIRECTIONS, AND ONE OF THEM IS LAXER. An
 * earlier version of this comment claimed the only failure mode was a stripped-away division,
 * "which can only make the enforcement check stricter, never laxer". That was wrong.
 * `opensRegex` returning FALSE where a regex does open — after `)`, and after `throw`, which
 * was missing from the keyword list — walks a quote-bearing regex as code, opens a string
 * state that never closes, and lets every comment to end-of-file survive. That is the
 * prose-satisfiable pin re-armed, silently.
 *
 * `throw` is added above, but naming two vectors is not a fix: the next one is unknown. So the
 * failure is made LOUD as well. A walk that ends inside a string literal desynchronised, and
 * `stripped()` refuses rather than returning output no structural claim can rest on.
 *
 * WHAT THAT REFUSAL DOES AND DOES NOT COVER, because an earlier version of this paragraph
 * claimed it covered "every undiscovered vector" and it does not. It catches a desync whenever
 * the quote characters remaining after the desync point do not re-balance the state — which is
 * most sources and not all. An ODD count leaves the walk inside a string at EOF and the refusal
 * fires; an EVEN count closes the runaway state and the walk ends clean, having silently eaten
 * or spared whatever lay between. The parity-even case is pinned below rather than described,
 * so the limit is a measurement in this file instead of a sentence a reader has to trust.
 *
 * Latent rather than live: all five family sources strip without refusing today, which the
 * per-family cases below establish on every run.
 */
const withoutComments = (source) => {
  let out = '';
  let i = 0;
  let quote = null; // "'" | '"' | '`' when inside a string
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (quote !== null) {
      if (ch === '\\') {
        out += ch + (next ?? '');
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    if (ch === '/' && opensRegex(out)) {
      out += ch;
      i += 1;
      let inClass = false;
      while (i < source.length) {
        const c = source[i];
        if (c === '\\') {
          out += c + (source[i + 1] ?? '');
          i += 2;
          continue;
        }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) break;
        else if (c === '\n') break;
        out += c;
        i += 1;
      }
      out += source[i] ?? '';
      i += 1;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    out += ch;
    i += 1;
  }
  return { out, quote };
};

/**
 * `withoutComments`, refusing rather than returning output that cannot be trusted.
 *
 * Every consumer goes through here. A scanner that ended mid-string got lost, and the one
 * thing it must not do is hand back a plausible-looking result: the checks below read its
 * output as a STRUCTURAL claim about the source, and a desynchronised walk turns "the guard
 * is absent" and "a comment mentions the guard" into the same answer.
 */
const stripped = (source) => {
  const { out, quote } = withoutComments(source);
  if (quote !== null) {
    throw new Error(
      'the comment scanner ended inside a string literal, so it desynchronised — most likely ' +
        'on a regex literal the opensRegex heuristic read as division. Its output cannot be ' +
        'trusted as a structural claim about this source.',
    );
  }
  return out;
};

/** The five family sources, read once, keyed by the command they grade. */
const PARSED = FAMILIES.map((family) => {
  const path = fileURLToPath(new URL(`../src/host-tier/${family.file}`, import.meta.url));
  const source = readFileSync(path, 'utf8');
  // Declarations are parsed from COMMENT-STRIPPED source for the same reason the
  // enforcement check reads stripped source: a doc comment containing
  // `const FOO_OUTCOMES = Object.freeze(['x'])` would otherwise be counted as a
  // declaration. The direction is fail-closed, so this was brittleness rather than a
  // hole — but the rule is 'prose cannot satisfy a structural claim', and it applies to
  // both structural checks or to neither.
  return { ...family, source, declared: declaredSetsIn(stripped(source)) };
});

describe('the per-command outcome vocabularies', () => {
  it('gives each of the five family files exactly one closed set, named for its family', () => {
    // Five files, five vocabularies. A file with two has grown a second vocabulary nobody
    // arbitrates between; a file with none has lost its guard, which is the state
    // `migrate.js` and `authoring.js` were in before that guard was added.
    for (const family of PARSED) {
      expect(
        family.declared.map((entry) => entry.name),
        `${family.file} must declare exactly one frozen outcome vocabulary`,
      ).toEqual([family.set]);
    }
  });

  it('lists every family file that declares a vocabulary', () => {
    // `expect(PARSED).toHaveLength(5)` stood here and could not fail: PARSED is FAMILIES
    // mapped over a five-element frozen literal, so it asserted a literal against itself
    //. The real property is the one it looked like it was making — that
    // FAMILIES has not fallen behind the directory. A sixth family file declaring a
    // vocabulary nothing in this file watches is exactly the drift this suite exists for.
    const dir = fileURLToPath(new URL('../src/host-tier/', import.meta.url));
    const declaring = readdirSync(dir)
      .filter((file) => file.endsWith('.js'))
      .filter((file) => declaredSetsIn(stripped(readFileSync(dir + file, 'utf8'))).length > 0);
    expect(
      declaring.sort(),
      'a host-tier file declares an outcome vocabulary that FAMILIES does not list, so none ' +
        'of the properties in this file watch it',
    ).toEqual(FAMILIES.map((family) => family.file).sort());
  });

  it('draws every member of every set from the shared OUTCOMES union', () => {
    // A command cannot admit a word the transport would reject as a shape fault: the set
    // would be declaring a vocabulary no adapter could ever answer in.
    expect(OUTCOMES.length, 'OUTCOMES is empty, so this case measures nothing').toBeGreaterThan(0);
    for (const family of PARSED) {
      const [declared] = family.declared;
      expect(declared.members.length, `${declared.name} is empty`).toBeGreaterThan(0);
      const foreign = declared.members.filter((member) => !OUTCOMES.includes(member));
      expect(foreign, `${declared.name} admits words that are not in OUTCOMES`).toEqual([]);
    }
  });

  it('strips comments without eating code, in both directions', () => {
    // The helper the structural pin below depends on, pinned itself. Its regex predecessor
    // failed open on the first line and closed on the second, and
    // both failures are silent at the call site — one reports prose as enforcement, the
    // other reports enforcement as absent.
    const failedOpen = `const label = 'x'; // MIGRATE_OUTCOMES.includes( in a comment\n`;
    expect(
      stripped(failedOpen),
      'a trailing comment must be stripped even when the code before it contains a quote',
    ).not.toContain('MIGRATE_OUTCOMES.includes(');
    const failedClosed = `if (!SET.includes(x)) return 1; // trailing note\n`;
    expect(
      stripped(failedClosed),
      'stripping a trailing comment must not take the code on its line with it',
    ).toContain('SET.includes(x)');
    // A comment marker inside a string is not a comment.
    expect(stripped(`const s = '// not a comment';\n`)).toContain('// not a comment');
  });

  it('is not defeated by a regex literal containing a quote', () => {
    // The concrete shape of an earlier review finding, and not hypothetical: `migrate.js` holds
    // a disclosure pattern whose character class contains both quote marks. Untracked, that
    // literal opens a string state that never closes and every comment after it survives —
    // which would quietly return the structural check below to one prose can satisfy.
    const withRegex =
      'const P = /(^|[\\s"\'(])x/;\n' + '// SET_OUTCOMES.includes( in a comment\nconst y = 1;\n';
    const walked = stripped(withRegex);
    expect(
      walked,
      'a comment after a regex literal containing a quote must still be stripped',
    ).not.toContain('SET_OUTCOMES.includes(');
    expect(walked, 'the code around it must survive').toContain('const y = 1;');
    // Division must not be mistaken for a regex opener and swallow the rest of the line.
    expect(stripped('const r = a / b; // note\nconst z = 2;\n')).toContain('const z = 2;');
  });

  it('refuses rather than returning output from a desynchronised walk', () => {
    // The backstop for every vector nobody has found. `opensRegex` errs in
    // both directions and one of them is laxer: read a quote-bearing regex as division and
    // the string state never closes, so every comment to end-of-file survives and the
    // enforcement check silently accepts prose again. Naming the two known vectors — `)` and
    // `throw` — does not cover the next one; refusing on a walk that ended mid-string does.
    expect(() => stripped('const s = "unterminated;\n')).toThrow(/desynchronised/);
    // And the vector that motivated it: a regex after `throw`, which the keyword list missed.
    expect(() => stripped('function f(s){ throw /["\']/.test(s); }\n')).not.toThrow();
    expect(
      stripped('function f(s){ throw /["\']/.test(s); }\n// SET_OUTCOMES.includes(x)\n'),
      'a comment after a regex following `throw` must still be stripped',
    ).not.toContain('SET_OUTCOMES.includes(');
  });

  it('does NOT catch a desynchronised walk whose remaining quotes re-balance it', () => {
    // The limit, pinned. An earlier review round reproduced against the shipped helpers: `)` makes
    // `opensRegex` read the following `/` as division, so the quote inside the regex opens a
    // string state that never legitimately closes — and a later lone `"` closes it by accident.
    // The walk then ends clean, the comment between them survives, and the enforcement check
    // below would accept a source whose guard had been DELETED.
    //
    // This case asserts the CURRENT behaviour, not the desired one. It exists so the claim
    // above stays honest and so a future fix — a structural check on the stripped output, or a
    // real tokeniser — turns it red and is noticed rather than landing silently.
    const rebalanced =
      'const p = (x) => (x) /["\']/.test(x);\n' +
      '// SET_OUTCOMES.includes( in a comment\n' +
      'const r = /["]/;\n' +
      'export const grade = () => 1;\n';
    let walked = null;
    expect(() => {
      walked = stripped(rebalanced);
    }, 'if this now throws, the refusal has been made total and the comment above must say so').not.toThrow();
    expect(
      walked,
      'the comment survives the strip, so prose could satisfy the structural pin — this is the ' +
        'documented parity limit, not a passing property',
    ).toContain('SET_OUTCOMES.includes(');
  });

  it('consults every set in the file that declares it', () => {
    // A declared set that is never read is a vocabulary nobody enforces — the argument
    // stated and not applied, which is the whole shape of an earlier review finding.
    //
    // THIS COUNTED NAME OCCURRENCES AND A COMMENT PAID THE FLOOR.
    // Every one of the five files mentions its set exactly three times — declaration, an
    // explanatory comment, enforcement — so deleting the enforcement line left two, met the
    // ">= 2" floor, and every property stayed green. The comment kept the pin quiet about
    // the guard being gone. Structure is now read from source with comments stripped, so
    // prose cannot satisfy a structural claim.
    for (const family of PARSED) {
      const code = stripped(family.source);
      const enforced = new RegExp(`${family.set}\\s*\\.includes\\s*\\(`).test(code);
      expect(
        enforced,
        `${family.set} is declared in ${family.file} but never used as a membership test in ` +
          'executable code; a set that is declared and never consulted enforces nothing',
      ).toBe(true);
    }
  });

  it('admits, for each command, exactly the words that command answers with', () => {
    // THE WIDENING GAP. Every other property here is satisfied by a
    // family set that GROWS to admit another command's word: `MIGRATE_OUTCOMES` gaining
    // 'installed' keeps all members inside `OUTCOMES`, keeps the set non-empty, and changes
    // no coverage total because `install` already claims that word. A migrate subject
    // answering 'installed' would then be graded rather than reported as unanswered — which
    // is an earlier review finding itself, reopened, invisible to the pin written to carry it.
    //
    // WHY THIS ONE IS RESTATED WHEN `OUTCOMES` AND `COMMANDS` ARE IMPORTED. The union is
    // imported because it GROWS and a restatement would silently fall behind it, which is
    // exactly how the generated README drifted. A per-command vocabulary is the opposite
    // case: it is closed, and the failure mode is a silent widening rather than a silent
    // lag. A second copy is the point here — it makes changing a closed vocabulary a
    // deliberate two-place edit and turns an accidental one-place widening red. Membership
    // is still checked against the imported union above, so a word invented in both places
    // at once is still caught.
    const VOCABULARY = Object.freeze({
      install: ['installed', 'rejected'],
      validateEnvelope: ['valid', 'invalid'],
      render: ['rendered', 'invalid'],
      migrate: ['migrated'],
      authoring: ['opened', 'needsAttention', 'published', 'refused'],
    });
    for (const family of PARSED) {
      const [declared] = family.declared;
      expect(
        [...declared.members].sort(),
        `${declared.name} has changed. A closed vocabulary is edited in two places on ` +
          'purpose: if this widening is intended, update this ledger in the same commit and ' +
          'say in the message which command now answers the added word. If it is not ' +
          'intended, a command is about to grade an answer to a question nobody asked',
      ).toEqual([...VOCABULARY[family.command]].sort());
    }
    // The ledger covers all five, so a sixth family file cannot arrive unpinned.
    expect(Object.keys(VOCABULARY).sort()).toEqual(FAMILIES.map((f) => f.command).sort());
  });

  it(`covers every OUTCOMES member except ${UNCLAIMED}, which belongs to ${UNGUARDED_COMMAND}`, () => {
    const claimed = new Set(PARSED.flatMap((family) => family.declared[0].members));
    const unclaimed = OUTCOMES.filter((outcome) => !claimed.has(outcome));
    expect(
      unclaimed,
      `every outcome name must be claimed by a command, except "${UNCLAIMED}" — see this ` +
        `file's UNCLAIMED note for why ${UNGUARDED_COMMAND} has no closed set and why the ` +
        'fail direction there is named rather than closed by this round. A name appearing ' +
        'here that is not "records" is a word `callAdapter` accepts and every family file ' +
        'routes to cantTell',
    ).toEqual([UNCLAIMED]);
  });

  it('holds COMMANDS at six — five guarded families and the documented sixth', () => {
    // THE PROMOTE TRIGGER. A seventh command is the condition under which copying this guard
    // a sixth time costs more than the per-file prose is worth, and the add-alongside
    // decision has to be revisited rather than extended.
    expect(COMMANDS).toHaveLength(6);
    const guarded = FAMILIES.map((family) => family.command);
    for (const command of guarded) {
      expect(COMMANDS, `${command} has a family file but is not in COMMANDS`).toContain(command);
    }
    expect(
      COMMANDS.filter((command) => !guarded.includes(command)),
      'exactly one command may be without a closed set, and it is the documented one',
    ).toEqual([UNGUARDED_COMMAND]);
  });
});
