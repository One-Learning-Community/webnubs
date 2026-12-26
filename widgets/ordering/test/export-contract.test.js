// The module contract a host checks before it registers anything, plus the disciplines that
// are invisible at review time: no display literal, no decorator, no banned insertion form, no
// preference query, no manifest that describes a module other than this one — and the two this
// widget owes because it is the one whose whole subject is moving things and the one that has a
// score module sitting next to its element.
//
// THE CONTRACT IS CHECKED WITH THE HOST'S OWN FUNCTION, not with a restatement of it.
// `checkExportContract` is what `packages/conformance/src/host/register.js` runs against a
// resolved module, and a test that re-derived its rules would be asserting agreement between
// two copies rather than conformance to one. That import also means this file goes red the day
// the host tightens the contract, which is the day it should.
//
// IT IS IMPORTED BY RELATIVE PATH RATHER THAN BY SPECIFIER, on the precedent all four earlier
// widgets set and for the identical reason: `packages/conformance/package.json` publishes no
// `./host/register` entry. The module is identical either way, and this is a test-only edge —
// nothing in `src/` imports the conformance suite, and `files` in this package's manifest does
// not ship `test`.
//
// WHY A NODE TEST CAN LOAD A LIT ELEMENT AT ALL: this file imports the module and reads its
// exports. It never constructs the element and never renders — `WidgetClass` is a class object
// here and nothing more, which is exactly the reading an administrator does at install time.
// Mounting is the browser project's job, and `test/browser/` is where it happens.
//
// ANTI-VACUITY IS NOT OPTIONAL. Every source-level assertion below has the form "the scan found
// nothing", which is the sentence a scanner that never finds anything satisfies forever. Each
// scan is therefore run against a manufactured violation and asserted to report it.
//
// ── WHAT THIS FILE HAS THAT THE SHORT ANSWER'S DOES NOT, EACH MARKED WHERE IT APPEARS ──
//
// A. SCAN A — NO DEAD OR POINTER-ONLY DRAG MECHANISM. The comment-stripped sources of
//    `src/index.js` and `@webnubs/widget-base/keys-reorder` name no `aria-grabbed`, no `aria-dropeffect`, no
//    `draggable`, and no `dragstart` / `dragover` / `drop` handler. THIS IS THE WIDGET WHERE
//    ONE WOULD ARRIVE, and it would arrive as a kindness: somebody adds pointer dragging on top
//    of a working keyboard model, because dragging is what a reorder list looks like it should
//    do. The two ARIA properties were DEPRECATED IN ARIA 1.1 WITH NO SUCCESSOR SHIPPED, so a
//    widget carrying them is announcing a capability to a technology that no longer implements
//    it; and the HTML5 drag API is POINTER-ONLY and answers no keyboard question at all. A
//    widget that acquired either would LOOK MORE CAPABLE AND BE LESS SO — the capability it
//    appeared to gain is unavailable to every learner using a keyboard, a switch, or a touch
//    screen, which is the population the explicit-move model exists for.
// B. SCAN B — NO SECOND COPY OF THE ARITHMETIC. The comment-stripped `src/index.js` counts no
//    inversions, performs no normalising division, and neither encodes nor decodes a state
//    record. Those belong to `./score.js` and `./state.js`, each of which carries its own
//    argument and its own exhaustive test. THE FAILURE IS WHAT MAKES THIS STRUCTURAL RATHER
//    THAN A NOTE: two implementations of inversion counting AGREE on the day the second one is
//    written, and they go on agreeing until somebody changes one of them — at which moment the
//    widget and its own test suite disagree about what a learner scored, with nothing anywhere
//    reporting a fault. No behavioural test can catch that, because both copies pass.
// C. NO CLAMP SCAN, AND THE ABSENCE IS ARGUED RATHER THAN FORGOTTEN. The Short Answer's second
//    addition scans for a length clamp on a learner's typed answer. Nothing here is typed: the
//    learner's response is a PERMUTATION OF IDENTIFIERS THE AUTHOR DECLARED, so there is no
//    string of theirs to shorten and no budget anybody would be tempted to shorten it against.
//    The analogous defect on this widget is a stored arrangement REPAIRED rather than
//    discarded, and that lives where the repair would be written — `test/state.test.js`, over
//    the codec that owns the decision.
// D. NO `focus()` CALL-SITE BAN ON THE PACKAGE, WHICH IS THE ONE PLACE THIS BATTERY'S ANALOGS
//    WOULD BE WRONG HERE. Every earlier widget in the line moves focus nowhere; this one moves
//    it deliberately, because a reorder that left focus behind would strand a keyboard learner
//    on the item that took the moved one's place. What is asserted is the narrower and true
//    claim: THE ELEMENT moves focus nowhere on its own initiative. The move belongs to
//    `@webnubs/widget-base/keys-reorder`, and `test/keys-shape.test.js` owns it.
//
// THE STRIPPER IS NOT A STYLE CHOICE ON THIS FILE, IT IS LOAD-BEARING, AND IT IS MEASURED.
// Counted over `src/index.js` while this file was written: `dragstart` appears once in the raw
// text and zero times in the comment-stripped text; `inversion` four times and zero; `focus()`
// twice and zero. Three of the scans below would have reported a false violation on their first
// run. See `./strip-comments.js`, which also records the one literal that runs the other way.

import { readFileSync } from 'node:fs';
import { NOTICE_PARTS } from '@webnubs/widget-base/core';
import { STATE_DISCARDED_EVENT } from '@webnubs/widget-base/state';
import { createTextResolver } from '@webnubs/widget-base/text';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkExportContract } from '../../../packages/conformance/src/host/register.js';
import * as widget from '../src/index.js';

import { stripComments } from './strip-comments.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');
const SOURCE = readFileSync(join(SRC, 'index.js'), 'utf8');
// The reorder keys moved to widget-base on 2026-12-25; every scan of them still runs.
const KEYS_SOURCE = readFileSync(
  join(SRC, '../../../packages/widget-base/src/keys-reorder.js'),
  'utf8',
);
const SCORE_SOURCE = readFileSync(join(SRC, 'score.js'), 'utf8');
const STATE_SOURCE = readFileSync(join(SRC, 'state.js'), 'utf8');

/** The comment-stripped element source. EVERY source-level scan below reads this, never `SOURCE`. */
const CODE = stripComments(SOURCE);

/** The comment-stripped keyboard module. Scanned beside `CODE` for the drag mechanism only. */
const KEYS_CODE = stripComments(KEYS_SOURCE);

/** The comment-stripped score model, so scan B can prove the arithmetic is somewhere. */
const SCORE_CODE = stripComments(SCORE_SOURCE);

/** The comment-stripped state codec, on the same terms. */
const STATE_CODE = stripComments(STATE_SOURCE);

/**
 * The shared record decoder, comment-stripped: `decodeStateRecord`'s own body, which is where
 * the envelope's two discard reasons are written.
 */
const RECORD_DECODER_CODE = (() => {
  const code = stripComments(
    readFileSync(join(SRC, '../../../packages/widget-base/src/state.js'), 'utf8'),
  );
  const start = code.indexOf('export function decodeStateRecord');
  const end = code.indexOf('export function', start + 1);
  return start === -1 ? '' : code.slice(start, end === -1 ? undefined : end);
})();

/**
 * Every discard reason a piece of source can give: its `reason: '…'` literals, sorted.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]}
 */
function reasonLiterals(code) {
  return [
    ...new Set([...code.matchAll(/\breason:\s*'([\w-]+)'/g)].map((match) => match[1])),
  ].sort();
}

const CATALOG = JSON.parse(readFileSync(join(SRC, 'messages/en.json'), 'utf8'));
const MANIFEST = JSON.parse(readFileSync(resolve(HERE, '../custom-elements.json'), 'utf8'));

/**
 * The services a widget may declare, and therefore may call (CHANNEL-008).
 *
 * Four rather than six. The other two members of the closed service surface are host-initiated
 * — preferences are pushed to a widget, and `focus()` is mandatory under FOCUS-001 — so neither
 * is declinable by a widget or refusable by a host.
 */
const DECLARABLE = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** A pinned URL, only ever used as the diagnostic string the host puts in its refusals. */
const PINNED = 'https://cdn.webnubs.invalid/widget-ordering/1.0.0/webnubs-widget-ordering.js';

describe('export contract — the exports MODULE-011 and CHANNEL-007 require', () => {
  it('exports a WidgetClass that is a constructor', () => {
    expect(typeof widget.WidgetClass).toBe('function');
    expect(Object.getPrototypeOf(widget.WidgetClass)).not.toBe(null);
  });

  it('exports the suggested tag name as a plain string constant, not a computed one', () => {
    // A name that could differ between two reads would be a name an administrator approves at
    // install time and a host registers as something else.
    //
    // NOT ASSERTED THROUGH `Object.getOwnPropertyDescriptor`, on a failure recorded
    // on the Rating: a module namespace object exposes EVERY live binding as an accessor, so "has no
    // getter" is false of every correctly written ES module and the check would be unpassable
    // rather than strict. What is asserted instead is the property that actually matters and is
    // visible from here.
    expect(widget.suggestedTagName).toBe('webnubs-ordering');
    expect(typeof widget.suggestedTagName).toBe('string');
    expect(widget.suggestedTagName).toBe(widget.suggestedTagName);
    expect(CODE).toMatch(/export const suggestedTagName = 'webnubs-ordering';/);
  });

  it('satisfies the host’s own export-contract check', () => {
    expect(checkExportContract(widget, PINNED)).toBe('webnubs-ordering');
  });

  it('carries a vendor prefix, which is what MODULE-012 actually requires', () => {
    // The prefix is the requirement; `webnubs-` happens to be ours (MODULE-013). Asserted as
    // "there is a hyphen and something before it" so that a third party copying this file can
    // keep the assertion and change the name.
    const [prefix, ...rest] = widget.suggestedTagName.split('-');
    expect(prefix.length).toBeGreaterThan(0);
    expect(rest.join('-').length).toBeGreaterThan(0);
  });

  it('registers nothing, so the host keeps the naming decision MODULE-019 gives it', () => {
    expect(CODE).not.toContain('customElements.define');
  });

  it('exports exactly the four names, so the temporary shim is gone rather than forgotten', () => {
    // THE HALF THAT IS THIS PACKAGE'S OWN HISTORY RATHER THAN A TRANSCRIPTION. This package was
    // first stood up with two pure modules and no element, and `package.json`'s `exports`
    // map named `src/index.js` — so the missing entry took `pnpm build` down for the whole
    // repository. The stopgap was a module that re-exported `./score.js` and `./state.js` to
    // give the entry a body, and its own header instructed the element's plan to DROP those
    // lines rather than preserve them. This is where "dropped" stops being a claim in a summary.
    //
    // A module that re-exported them would publish a scorer and a codec a host could call
    // directly, which on this widget is worse than on the Short Answer: a host that could call
    // `scoreArrangement` could compute a learner's score outside the widget that owns the model,
    // and report a number the widget never emitted.
    // (`resolveText` left the surface when the base took the string resolver: the module no
    // longer owns one, and the manifest's export list lost it in the same commit.)
    expect(Object.keys(widget).sort()).toEqual(['WidgetClass', 'capabilities', 'suggestedTagName']);
    for (const internal of [
      'scoreArrangement',
      'SCORE_TOLERANCE',
      'encodeState',
      'decodeState',
      'STATE_VERSION',
      'attachReorderKeys',
      'performMove',
      'moveItem',
      'handledKeys',
    ]) {
      expect(Object.keys(widget), `${internal} must not be re-exported`).not.toContain(internal);
    }
  });
});

describe('the host’s check discriminates, so passing it means something', () => {
  // Every case below is a module the host must REFUSE. Without them, "the real module passes"
  // is equally consistent with a check that accepts anything at all.

  it('refuses a module with no WidgetClass', () => {
    expect(() => checkExportContract({ suggestedTagName: 'acme-ordering' }, PINNED)).toThrow(
      /MISSING_WIDGET_CLASS|WidgetClass/,
    );
  });

  it('refuses a module with no suggested tag name', () => {
    expect(() => checkExportContract({ WidgetClass: class {} }, PINNED)).toThrow(
      /MISSING_SUGGESTED_TAG_NAME|suggestedTagName/,
    );
  });

  it('refuses an unprefixed name, which is the MODULE-012 case', () => {
    expect(() =>
      checkExportContract({ WidgetClass: class {}, suggestedTagName: 'ordering' }, PINNED),
    ).toThrow(/INVALID_SUGGESTED_TAG_NAME|valid custom/);
  });

  it('refuses a name that would only pass after trimming', () => {
    // MODULE-015: compared as written, with no trim, no normalise and no case fold. A host that
    // accepted ` webnubs-ordering` would register a name the author did not write, and two hosts
    // trimming differently would disagree about identity.
    expect(() =>
      checkExportContract({ WidgetClass: class {}, suggestedTagName: ' webnubs-ordering' }, PINNED),
    ).toThrow();
  });
});

describe('the capability declaration', () => {
  it('is frozen, so it cannot be widened after an administrator has read it', () => {
    expect(Object.isFrozen(widget.capabilities)).toBe(true);
  });

  it('declares only names a widget is permitted to declare', () => {
    const undeclarable = widget.capabilities.filter((name) => !DECLARABLE.includes(name));
    expect(undeclarable).toEqual([]);
  });

  it('declares all four, each of which this widget genuinely calls', () => {
    // Asserted at the CALL rather than at the declaration, because the declaration is the thing
    // that could overstate. That exact failure was recorded on the Short Answer — two
    // capabilities declared ahead of any code that used them, which is an install-time
    // record asking an administrator to approve a privilege the widget did not exercise.
    expect([...widget.capabilities].sort()).toEqual([...DECLARABLE].sort());
    // THE CALLS GO THROUGH THE BASE. A declared `state.read` is what makes the core read the
    // stored record, `this.save()` writes it, `this.record(` sends telemetry and `this.announce(`
    // speaks, so each capability is exercised at a real call site rather than only declared.
    expect(CODE).toMatch(/static state = \{[^}]*?\bread\(/);
    expect(CODE).toContain('this.save()');
    expect(CODE).toMatch(/this\.record\('/);
    expect(CODE).toMatch(/this\.announce\(/);
  });

  it('is the SAME array the class carries, not an equal one', () => {
    // `toBe`, deliberately, and this is the assertion that makes the idiom real. Two arrays that
    // are equal today are two arrays that can diverge tomorrow, and the divergence is silent:
    // the administrator reads one and the host is granted the other.
    expect(widget.WidgetClass.capabilities).toBe(widget.capabilities);
  });

  it('is readable without constructing the element', () => {
    expect(Array.isArray(widget.WidgetClass.capabilities)).toBe(true);
  });
});

describe('the comment stripper the source-level checks depend on', () => {
  // It is the only part of the next blocks that can silently break, and if it returned '' or
  // stripped code every assertion built on it would pass over nothing.

  it('leaves the code it is supposed to leave', () => {
    expect(CODE).toContain('static properties');
    expect(CODE).toContain('export class WidgetClass');
    expect(CODE).toContain('html`');
    expect(CODE.length).toBeGreaterThan(2000);
    expect(SCORE_CODE).toContain('export function scoreArrangement');
    expect(STATE_CODE).toContain('export function decodeState');
    expect(KEYS_CODE).toContain('export function attachReorderKeys');
  });

  it('removes a line comment and a block comment', () => {
    // BOTH FORMS, AND THE LINE FORM IS NOT DECORATION HERE. The Rating hit a rule reported as
    // violating itself from inside a `//` comment, and this package hit the same thing again.
    expect(stripComments('const a = 1; // shadowRootOptions\n')).not.toContain('shadowRootOptions');
    expect(stripComments('/* unsafeHTML is banned */\nconst a = 1;')).not.toContain('unsafeHTML');
    expect(stripComments('/* x */ const a = 1; // y').trim()).toBe('const a = 1;');
  });

  it('removes the three literals this module names in prose and does not carry in code', () => {
    // THE MEASUREMENT THE STRIPPER EXISTS FOR, kept as a case rather than as a claim in a
    // header. Each of these appears in `src/index.js` only because the module explains why it
    // does not do the thing.
    for (const named of ['dragstart', 'inversion', 'focus()']) {
      expect(SOURCE, `${named} should appear in the prose`).toContain(named);
      expect(CODE, `${named} should not appear in the code`).not.toContain(named);
    }
  });

  it('does NOT remove `result.scored`, which is this package’s own correction', () => {
    // THE LITERAL THE ANALOGS GET WRONG HERE, PINNED SO A TRANSCRIPTION CANNOT REINTRODUCE THE
    // MISTAKE. The Rating's and the Short Answer's copies of this file both assert
    // `result.scored` absent from their stripped element source, because neither widget derives
    // a score. An ordering's score is derivable by construction — the author declared the target
    // — so this widget EMITS it, and `TELEMETRY-038` makes emitting `result.unscored` in the same
    // attempt a violation rather than a belt.
    expect(SOURCE).toContain('result.scored');
    expect(CODE).toContain('result.scored');
    expect(CODE).not.toContain('result.unscored');
  });
});

/**
 * The five source-level disciplines whose violation is the PRESENCE of a construct, found by
 * name.
 *
 * WRITTEN AS ONE FUNCTION SO EACH OF THEM CAN BE PROVED CAPABLE OF FAILING, which is what lets
 * the anti-vacuity block run the SAME scan the assertions run rather than a second copy of the
 * rule that agrees with it by construction.
 *
 *  - `decorator` — a decorator here would make this repository's `experimentalDecorators` and
 *    `useDefineForClassFields` settings a prerequisite for copying this file, which makes our
 *    toolchain a dependency of conformance. Anchored to the start of a line so a decorator in a
 *    template literal or an email address in prose cannot match.
 *  - `shadow-root-override` — axe-core cannot traverse a closed root at all (MODULE-020).
 *  - `focus-move` — F-11, AND ITS SUBJECT HERE IS THE ELEMENT AND NOT THE PACKAGE. This widget
 *    genuinely moves focus, from `@webnubs/widget-base/keys-reorder`, and must: a reorder that left focus behind
 *    would leave a keyboard learner on whichever item took the moved one's place. What the
 *    ELEMENT must not do is move focus on its own initiative — on restore, on render, on a
 *    pushed preference — because each of those lands at a moment the learner did not choose.
 *  - `announcement-debounce` — A11Y-007 targets the HOST, which owns the bounded queue. It also
 *    covers the write path here: `applyMove` persists on every move and argues against
 *    debouncing that, so a timer added for either reason is reported by the same scan.
 *  - `hand-rolled-plural` — a count compared to one. Correct in English and silently wrong in
 *    several of the languages this exists to serve; `Intl.PluralRules` is inside the resolver,
 *    and on this widget the plural branch is genuinely reached — the move announcement counts
 *    the list.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]}
 */
export function sourceDisciplines(code) {
  const found = [];
  if (/^\s*@(customElement|property|state|query|eventOptions)\b/m.test(code))
    found.push('decorator');
  if (code.includes('shadowRootOptions')) found.push('shadow-root-override');
  if (/\.focus\(\)/.test(code)) found.push('focus-move');
  if (/debounce|throttle/i.test(code)) found.push('announcement-debounce');
  if (/[=!]==\s*1\s*\?/.test(code)) found.push('hand-rolled-plural');
  return found;
}

/**
 * The banned forms, scanned as a function so the anti-vacuity block can run the same scan
 * against a manufactured violation rather than against a second copy of the rule.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]} The banned forms found, by name.
 */
export function bannedForms(code) {
  const found = [
    'unsafeHTML',
    'unsafeSVG',
    'innerHTML',
    'outerHTML',
    'insertAdjacentHTML',
    'document.write',
  ].filter((name) => code.includes(name));

  // `new Function` and `eval` are matched as CALLS rather than as words, so an identifier like
  // `evaluateOrder` cannot be reported. `eval` is anchored on a non-word character to the left
  // for the same reason.
  if (/(^|[^.\w$])eval\s*\(/.test(code)) found.push('eval');
  if (/new\s+Function\s*\(/.test(code)) found.push('new Function');
  // A code-split chunk is a specifier a blob module cannot resolve (see `single-chunk.test.js`).
  // Matched as a call with a leading non-identifier so `.import(` and `reimport(` do not hit.
  if (/(^|[^.\w$])import\s*\(/.test(code)) found.push('dynamic import');

  return found;
}

/**
 * Every way this widget could read a preference from its own environment (`A11Y-011`,
 * `A11Y-012`), and every way it could read a language from the document (`A11Y-010`).
 *
 * ONE FUNCTION FOR BOTH, BECAUSE THEY ARE ONE RULE. Each of these is a value the HOST supplies
 * as a pushed property, and each is a value the widget's own environment would answer
 * differently from the learner's — a list inside an LMS frame that queried
 * `prefers-reduced-motion` would be reading the LMS's chrome, and one that read
 * `document.documentElement.lang` would be reading the LMS's language rather than the content's.
 *
 * THIS IS THE FAILURE THAT WORKS PERFECTLY IN A MANUAL TEST. The reviewer's own machine answers
 * the query, the rendering does the right thing in front of them, and the defect only exists
 * for a learner whose preference differs from the embedding page's.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]}
 */
export function environmentReads(code) {
  const found = [];
  if (/prefers-[\w-]+/.test(code)) found.push('preference-media-feature');
  if (/matchMedia\s*\(/.test(code)) found.push('matchMedia');
  if (/navigator\s*\.\s*languages?\b/.test(code)) found.push('navigator.language');
  if (/documentElement\s*\.\s*lang\b/.test(code)) found.push('documentElement.lang');
  if (/document\s*\.\s*dir\b/.test(code)) found.push('document.dir');
  return found;
}

/**
 * ── SCAN A ── Every dead or pointer-only drag mechanism, by name.
 *
 * SIX IDENTIFIERS IN THREE FAMILIES, AND THE REASON FOR THE BAN IS DIFFERENT IN EACH, WHICH IS
 * WHY THEY ARE NOT ONE PATTERN.
 *
 *   `aria-grabbed` and `aria-dropeffect` WERE DEPRECATED IN ARIA 1.1 AND NO SUCCESSOR WAS EVER
 *   SHIPPED. A widget carrying them is not merely using an old spelling: it is announcing a
 *   drag-and-drop affordance to assistive technologies that stopped implementing the properties
 *   years ago, so the announcement reaches nobody and the widget's own author believes it did.
 *
 *   `draggable` IS THE HTML5 ATTRIBUTE, AND THE HTML5 DRAG API IS POINTER-ONLY. It has no
 *   keyboard entry point at all — not one the platform supplies and not one a widget can add
 *   without reimplementing the whole interaction, which is what `@webnubs/widget-base/keys-reorder` already is.
 *
 *   `dragstart` / `dragover` / `drop` ARE THE HANDLERS THAT WOULD CARRY IT. Matched as event
 *   names in the three shapes a Lit element would actually write them — a template binding, an
 *   `addEventListener` argument, and an `on…` property — rather than as bare words, because
 *   "drop" is an ordinary English verb this package's prose uses six times.
 *
 * THE STAKE, IN ONE SENTENCE: a widget that acquired any of these would look more capable and
 * be less so, and the capability it appeared to gain is exactly the one unavailable to the
 * learners the explicit-move model was built for.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]}
 */
export function dragMechanisms(code) {
  const found = [];
  if (/aria-grabbed/.test(code)) found.push('aria-grabbed');
  if (/aria-dropeffect/.test(code)) found.push('aria-dropeffect');
  if (/\bdraggable\b/.test(code)) found.push('draggable');

  for (const event of ['dragstart', 'dragover', 'dragenter', 'dragend', 'drop']) {
    const bound = new RegExp(`@${event}\\s*=`);
    const listened = new RegExp(`addEventListener\\(\\s*["'\`]${event}["'\`]`);
    const property = new RegExp(`\\bon${event}\\b`);
    if (bound.test(code) || listened.test(code) || property.test(code)) found.push(`on:${event}`);
  }

  return found;
}

/**
 * ── SCAN B ── Every shape in which `./score.js`'s or `./state.js`'s work could be duplicated
 * inside the element.
 *
 * THE FAILURE, STATED FIRST, BECAUSE IT IS THE WHOLE REASON THIS IS A STRUCTURAL SCAN. Two
 * copies of inversion counting AGREE on the day the second is written. They keep agreeing while
 * nobody touches either. The day one of them changes — a tolerance, a guard, a different
 * treatment of an unknown identifier — the element scores one way and `test/score.test.js`
 * sweeps the other, and BOTH PASS. No behavioural test can see it, because a behavioural test
 * drives the element and the element is the copy that changed.
 *
 * FOUR SHAPES RATHER THAN ONE, because the duplication would not arrive as a copied function:
 *
 *   `inversion-count`      — the word, in any casing. `./score.js` uses it and the element's
 *                            prose explains that it does not, which is precisely why this runs
 *                            on `CODE`.
 *   `pairwise-comparison`  — the nested-loop shape itself, `x[i] > x[j]`, which is what somebody
 *                            writes when they reimplement the count without naming it.
 *   `max-inversion-formula`— `n * (n - 1) / 2`, the denominator. It has no other use in a widget
 *                            that renders a list.
 *   `state-record-codec`   — `JSON.parse` or `JSON.stringify`, the shared envelope helpers
 *                            called by name, or the record's own literal keys (`stateVersion`,
 *                            `payload`, and the payload's `o`). `./state.js` returns
 *                            `{stateVersion, payload: {o}}` and the HOST performs the only
 *                            encoding on the write path; an element that stringified first would
 *                            produce a record every participant measured differently.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]}
 */
export function duplicatedArithmetic(code) {
  const found = [];
  if (/inversion/i.test(code)) found.push('inversion-count');
  if (/\[\s*[ij]\s*\]\s*[<>]\s*\w+\s*\[\s*[ij]\s*\]/.test(code)) found.push('pairwise-comparison');
  // `[\w.]+` RATHER THAN `\w+`, AND THIS IS A DEFECT THE INJECTION CASE BELOW CAUGHT ON ITS
  // FIRST RUN. `./score.js` writes the denominator over a local, `(n * (n - 1)) / 2`, and the
  // first version of this pattern matched exactly that. A reimplementation inside the element
  // would not have a local to write it over — it would read the length off the array in hand,
  // `(ranks.length * (ranks.length - 1)) / 2` — and `\w` does not match a dot, so the scan
  // reported the real formula and missed the duplicated one. Backwards, in the only direction
  // that matters.
  if (/\*\s*\(\s*[\w.]+\s*-\s*1\s*\)\s*\)?\s*\/\s*2/.test(code))
    found.push('max-inversion-formula');
  if (/JSON\s*\.\s*(parse|stringify)\s*\(/.test(code)) found.push('state-record-codec');
  if (/\b(?:encode|decode)StateRecord\b/.test(code)) found.push('state-record-codec');
  if (/\b(?:stateVersion|payload)\s*:/.test(code)) found.push('state-record-codec');
  if (/\{\s*o\s*:/.test(code)) found.push('state-record-codec');
  return [...new Set(found)];
}

/** The markup paths an item's label must never reach. */
// `block` and `inline` are `@webnubs/markdown-dom`'s two entry points, which replaced the
// `parseBlock` + `renderMarkdown` pair of the Lit renderer; the old names stay listed so a return
// to either is still a sink call.
const MARKUP_SINKS = [
  'parseBlock',
  'parseInline',
  'renderMarkdown',
  'block',
  'inline',
  'unsafeHTML',
];

/**
 * Expressions that hold, or produce, an item's label.
 *
 * `labelFor` is the accessor and a bare `label` is the local every renderer binds it to. Both
 * spellings are listed because the value is copied at three points — the row, the printed
 * control text, and the accessible name — and a violation could be written against any of them.
 *
 * MATCHED AS WHOLE IDENTIFIERS RATHER THAN AS SUBSTRINGS, AND THAT IS A DEFECT THE ANTI-VACUITY
 * CASE BELOW CAUGHT ON ITS FIRST RUN. The first version listed `'label)'` as a token, reasoning
 * that a label handed to a sink is a label at the end of an argument list. It matched
 * `renderMarkdown(parseInline(label))` on the OUTER call and missed it on the inner one, because
 * the inner call's arguments are `label` with no bracket after them — so the scan reported one
 * violation where there are two, and a scan that under-counts is a scan that will one day
 * under-count to zero. A word boundary has no such edge. `\blabel\b` deliberately does not match
 * `labelFor`, which is why both are listed.
 *
 * @type {ReadonlyArray<RegExp>}
 */
const LABEL_TOKENS = Object.freeze([/\blabelFor\b/, /\blabel\b/]);

/**
 * Every markup-sink call in a module, with the text of its arguments.
 *
 * Reads forward from each call and balances parentheses rather than matching to the next `)`,
 * because the one real call site in this module is `renderMarkdown(parseBlock(source), …)` — a
 * nested call, which a lazy pattern would truncate at the inner closing bracket and then report
 * as taking no arguments at all.
 *
 * @param {string} code Comment-stripped source.
 * @returns {Array<{sink: string, args: string}>}
 */
export function sinkCalls(code) {
  const calls = [];
  for (const sink of MARKUP_SINKS) {
    const opening = new RegExp(`\\b${sink}\\s*\\(`, 'g');
    let match = opening.exec(code);
    while (match !== null) {
      let depth = 1;
      let at = match.index + match[0].length;
      const from = at;
      while (at < code.length && depth > 0) {
        if (code[at] === '(') depth += 1;
        if (code[at] === ')') depth -= 1;
        at += 1;
      }
      calls.push({ sink, args: code.slice(from, at - 1) });
      match = opening.exec(code);
    }
  }
  return calls;
}

/**
 * Markup-sink calls whose arguments mention an item's label.
 *
 * A DIRECT-FLOW CHECK, AND ITS REACH IS STATED RATHER THAN OVERSOLD. It sees a label handed to a
 * sink; it would not see one first assigned to a local and then handed over. The closed-set case
 * below is what carries the guarantee, and this is the cheap check that fails first and most
 * legibly when somebody writes the obvious violation.
 *
 * WHY A LABEL MUST NOT BE MARKUP AT ALL, WHICH IS THIS WIDGET'S OWN RULE RATHER THAN THE SHORT
 * ANSWER'S. Every row here is a control carrying two more controls, and a control's accessible
 * name is computed from its contents — so block-tier structure inside a label collapses into one
 * run-on string announced on every focus move through the list. The form schema's comment on
 * that field argues it; this is the structural half.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]} One description per violation.
 */
export function labelIntoMarkup(code) {
  return sinkCalls(code)
    .filter(({ args }) => LABEL_TOKENS.some((token) => token.test(args)))
    .map(({ sink, args }) => `${sink}(${args.trim()})`);
}

describe('the compiler-independence disciplines', () => {
  it('uses no decorators anywhere in the package’s sources', () => {
    for (const [name, code] of [
      ['index.js', CODE],
      ['keys-reorder.js', KEYS_CODE],
      ['score.js', SCORE_CODE],
      ['state.js', STATE_CODE],
    ]) {
      expect(sourceDisciplines(code), name).not.toContain('decorator');
    }
  });

  it('declares its reactive properties the plain way', () => {
    // "No decorators" is also true of a class with no reactive properties at all, which is not
    // what is being claimed. The list is written out rather than counted, because its two halves
    // mean different things and a count would let one turn into the other. The first group is
    // HOST-SUPPLIED and arrives as properties under LIFECYCLE-023 and A11Y-002; the second is
    // THIS WIDGET'S OWN and is marked as state precisely so a page cannot assign it — a page
    // that could set `arrangement` could answer the question on the learner's behalf, and the
    // recorded event would be indistinguishable from one the learner caused.
    expect(CODE).toContain('static properties');
    // The host inputs are declared once, by the base, and arrive here through Lit's merged
    // table (`elementProperties`); `observedAttributes` is what finalizes the class.
    void widget.WidgetClass.observedAttributes;
    expect([...widget.WidgetClass.elementProperties.keys()].sort()).toEqual([
      'arrangement',
      'config',
      'contentInstanceId',
      'contentLanguage',
      'contrast',
      'reducedMotion',
      'submitted',
      'widgetId',
    ]);
  });

  it('keeps its own state out of the attribute surface', () => {
    void widget.WidgetClass.observedAttributes;
    const declared = Object.fromEntries(widget.WidgetClass.elementProperties);
    for (const name of [
      'config',
      'contentLanguage',
      'reducedMotion',
      'contrast',
      'contentInstanceId',
      'widgetId',
    ]) {
      expect(`${name}: ${declared[name]?.attribute}`).toBe(`${name}: false`);
    }
    expect(`arrangement: ${declared.arrangement?.state}`).toBe('arrangement: true');
    expect(`submitted: ${declared.submitted?.state}`).toBe('submitted: true');
  });

  it('keeps the bookkeeping OUT of the reactive surface', () => {
    // `detachKeys` and `keyedList` guard a side effect and are never rendered. Making either
    // reactive would schedule a render for a fact nothing on screen depends on — and `keyedList`
    // holds a DOM NODE, so making it reactive would put a render root's own child onto a surface
    // a page could read.
    void widget.WidgetClass.observedAttributes;
    const declared = [...widget.WidgetClass.elementProperties.keys()];
    for (const name of ['detachKeys', 'keyedList']) {
      expect(declared, name).not.toContain(name);
    }
    // …and they genuinely exist, so this is not true by their absence from the module.
    expect(CODE).toContain('this.detachKeys');
    expect(CODE).toContain('this.keyedList');
    // The plumbing the core replaced is gone, not merely unreactive.
    for (const gone of [
      'this.restore',
      'this.calls',
      'this.attemptUnderway',
      'this.validatedConfig',
      'this.duplicateItemIds',
      'connectHost',
      'createRestore',
      'renderWidget',
      'renderNotice',
      'pendingFocus',
    ]) {
      expect(CODE, gone).not.toContain(gone);
    }
  });

  it('does not shadow the base class’s own reactive property', () => {
    // `static properties` is an own static field, so declaring one here SHADOWS the base's. Lit
    // collects each class's own declaration while walking the prototype chain, so `connection`
    // survives — but that is a fact worth asserting rather than assuming, because the failure
    // would be a base-class property that silently stopped being reactive and a refusal notice
    // that stopped re-rendering when the connection resolved.
    const base = Object.getPrototypeOf(widget.WidgetClass);
    // The base's own reactive surface is the six host inputs (the connection now re-renders
    // through the core). A redeclaration here must keep them properties, never attributes.
    const HOST_INPUTS = [
      'config',
      'contentLanguage',
      'reducedMotion',
      'contrast',
      'contentInstanceId',
      'widgetId',
    ];
    expect(Object.keys(base.properties)).toEqual(expect.arrayContaining(HOST_INPUTS));
    for (const name of HOST_INPUTS) {
      const own = widget.WidgetClass.properties[name];
      if (own !== undefined) expect(`${name}: ${own.attribute}`).toBe(`${name}: false`);
    }
  });

  it('never overrides the shadow root mode', () => {
    expect(sourceDisciplines(CODE)).not.toContain('shadow-root-override');
    expect(widget.WidgetClass.shadowRootOptions.mode).toBe('open');
  });
});

describe('the disciplines a review cannot see', () => {
  it('uses no banned insertion form and no code-from-string form, in any source', () => {
    for (const [name, code] of [
      ['index.js', CODE],
      ['keys-reorder.js', KEYS_CODE],
      ['score.js', SCORE_CODE],
      ['state.js', STATE_CODE],
    ]) {
      expect(bannedForms(code), name).toEqual([]);
    }
  });

  it('reads no preference and no language from its own environment (A11Y-010, A11Y-012)', () => {
    for (const [name, code] of [
      ['index.js', CODE],
      ['keys-reorder.js', KEYS_CODE],
      ['score.js', SCORE_CODE],
      ['state.js', STATE_CODE],
    ]) {
      expect(environmentReads(code), name).toEqual([]);
    }
  });

  it('accepts both preferences as pushed properties instead, which is the complement', () => {
    // "Reads no preference" is also true of a widget that ignores preferences entirely, which is
    // a different defect with the same passing scan: a learner who asked their platform for
    // higher contrast and got the ordinary rendering while every layer above reported the
    // preference as delivered. That was a real defect in `widgets/rating` until it was fixed.
    //
    // The six host inputs are the base's now, so the complement is read off the merged property
    // table: both preferences are properties and never attributes, and this module still applies
    // them through the shared stylesheet.
    void widget.WidgetClass.observedAttributes;
    const declared = Object.fromEntries(widget.WidgetClass.elementProperties);
    for (const name of ['reducedMotion', 'contrast']) {
      expect(`${name}: ${declared[name]?.attribute}`).toBe(`${name}: false`);
    }
    expect(CODE).toContain('preferenceStyleSheet');
  });

  it('moves focus nowhere on its OWN initiative, which is the narrower true claim', () => {
    // DEPARTURE D FROM THIS FILE'S HEADER, ASSERTED RATHER THAN ONLY DESCRIBED. Every earlier
    // widget in this line asserts "no focus move anywhere in the package". That would be FALSE
    // here and asserting it would be asserting a defect: `@webnubs/widget-base/keys-reorder` calls `focus()` on
    // the row that moved, and a reorder that did not would strand a keyboard learner on the item
    // that took its place. So the subject is the ELEMENT — which must not move focus on restore,
    // on render, or on a pushed preference, because none of those is a moment the learner chose.
    expect(sourceDisciplines(CODE)).not.toContain('focus-move');
    // And the complement, so this is not satisfied by a package that never moves focus at all:
    // the module that owns the move genuinely performs one.
    expect(sourceDisciplines(KEYS_CODE)).toContain('focus-move');
  });

  it('does not debounce or coalesce, either the announcement or the write', () => {
    // TWO RULES SHARING ONE SCAN. The bounded announcement queue is the HOST's (A11Y-007 targets
    // the host). The write path is this widget's own: `applyMove` persists on every move and
    // argues against debouncing that, because a debounce window is a window in which the
    // learner's most recent move is not saved — the host's cost paid with the learner's work.
    expect(sourceDisciplines(CODE)).not.toContain('announcement-debounce');
    expect(sourceDisciplines(KEYS_CODE)).not.toContain('announcement-debounce');
  });

  it('selects no plural form by comparing a count to one', () => {
    // AND ON THIS WIDGET THE PLURAL BRANCH IS GENUINELY REACHED, which is where it differs from
    // the Short Answer. The move announcement counts the list — "position 2 of 5" — so the
    // catalog carries `.one` and `.other` and the resolver's `Intl.PluralRules` path runs on
    // every move. A hand-rolled comparison here would be wrong in most of the languages this
    // exists to serve, on the surface a learner who cannot see the list is given.
    expect(sourceDisciplines(CODE)).toEqual([]);
    expect(sourceDisciplines(SCORE_CODE)).toEqual([]);
    expect(sourceDisciplines(STATE_CODE)).toEqual([]);
    // The resolver is `@webnubs/widget-base/text`'s, whose plural path is `Intl.PluralRules`;
    // the module's part is to pass the TOTAL as the count, and that call is pinned here.
    expect(CODE).toMatch(/this\.text\(key, \{[^}]*\}, total\)/);
  });

  it('emits a scored result and never the unscored one, which is TELEMETRY-038', () => {
    // THE INVERSION OF THE SIBLINGS' CASE, AND IT IS THE WIDGET. `TELEMETRY-037` requires
    // `result.unscored` of a widget whose result is final and for which NO SCORE IS DERIVABLE.
    // An ordering's score IS derivable — the author declared the target order — so this widget
    // emits `result.scored`, and emitting both within one attempt is a violation rather than a
    // belt. Scanned here as well as in `test/adapter-projection.test.js` because the two catch
    // different things: that one proves what reaches the adapter, and this proves the string is
    // in the module at all, including on a branch no test drove.
    expect(CODE).toContain("this.record('result.scored'");
    expect(CODE).not.toContain('result.unscored');
  });
});

describe('SCAN A — no dead or pointer-only drag mechanism', () => {
  // ADDITION A. This is the widget where one would be added, and it would be added helpfully.

  it('names no deprecated ARIA drag property and no HTML5 drag attribute, in either module', () => {
    expect(dragMechanisms(CODE)).toEqual([]);
    expect(dragMechanisms(KEYS_CODE)).toEqual([]);
  });

  it('names none in the stylesheet either, which is where the trace would survive', () => {
    // A stylesheet cannot set an attribute, but `[draggable] { cursor: grab; }` is what somebody
    // leaves behind after removing the handler and forgetting the rule. `src/styles.css` is read
    // here rather than in a separate case because the scan is the same one.
    const styles = stripComments(readFileSync(join(SRC, 'styles.css'), 'utf8'));
    expect(dragMechanisms(styles)).toEqual([]);
  });

  it('supplies the keyboard model the drag mechanism would have displaced', () => {
    // THE COMPLEMENT, WITHOUT WHICH "no drag" IS ALSO TRUE OF A WIDGET NOBODY CAN REORDER AT
    // ALL. The controls and the chord both route through one operation, which is
    // `@webnubs/widget-base/keys-reorder`'s Choice 1 — a pointer path and a keyboard path wired separately would
    // drift in the direction nobody tests, because the keyboard path is the one with a test.
    expect(CODE).toContain('performMove');
    expect(CODE).toContain('attachReorderKeys');
    expect(CODE).toContain('reorderOperation');
    expect(KEYS_CODE).toContain('export function performMove');
  });
});

describe('SCAN B — the score and state arithmetic is not duplicated into the element', () => {
  // ADDITION B. A second copy is caught by no behavioural test, because both copies pass.

  it('counts no inversions and performs no normalising division in the element', () => {
    expect(duplicatedArithmetic(CODE)).toEqual([]);
  });

  it('neither encodes nor decodes a state record in the element', () => {
    // The element's `static state` hands the codec's own results to the core: `encodeState` on
    // the way out, `decodeState` against the configured items on the way in. The host performs
    // the only encoding on the path.
    expect(CODE).toContain('write: (order) => encodeState(order)');
    expect(CODE).toContain('return decodeState(value, targetOrder(config));');
    expect(duplicatedArithmetic(CODE)).not.toContain('state-record-codec');
    // And the codec is the shared envelope's, not a second hand-written one.
    expect(STATE_CODE).toContain('encodeStateRecord(STATE_VERSION,');
    expect(STATE_CODE).toContain('decodeStateRecord(value, STATE_VERSION,');
    expect(STATE_CODE).not.toMatch(/JSON\s*\.\s*(parse|stringify)/);
  });

  it('finds the arithmetic where it belongs, so its absence above is a location and not a gap', () => {
    // THE COMPLEMENT, AND IT IS THE HALF THAT MAKES SCAN B MEAN ANYTHING. "The element counts no
    // inversions" is trivially true of a repository that counts none anywhere — which would be a
    // widget that cannot score. Each shape is asserted PRESENT in the module that owns it.
    expect(duplicatedArithmetic(SCORE_CODE)).toContain('inversion-count');
    expect(duplicatedArithmetic(SCORE_CODE)).toContain('pairwise-comparison');
    expect(duplicatedArithmetic(SCORE_CODE)).toContain('max-inversion-formula');
    expect(duplicatedArithmetic(STATE_CODE)).toContain('state-record-codec');
    // …and the element reaches both through a call rather than through a copy.
    expect(CODE).toContain('scoreArrangement(');
  });
});

describe('no label reaches a markup sink — the structural half', () => {
  it('hands no item label to a markup sink, directly', () => {
    expect(labelIntoMarkup(CODE)).toEqual([]);
  });

  it('keeps the markup path a closed set of one author-fed call', () => {
    // THE CHECK THAT CARRIES THE GUARANTEE. The direct-flow scan above cannot see a label
    // assigned to a local first. This one does not need to: every markup sink in the module is
    // reached from ONE expression, written inline in `renderActivity` from locals bound once to
    // the AUTHOR'S configured prompt. There is deliberately NO callable route to the sink (no
    // helper taking a parameter, which a computed or renamed call could hand another string), and
    // no computed member access at all, so no other value can be routed there. (The sink is
    // `@webnubs/markdown-dom`'s `block`, memoised by `this.memo`; it replaced the `parseBlock` +
    // `renderMarkdown` pair of the Lit renderer.)
    const calls = sinkCalls(CODE);
    expect(calls.map(({ sink }) => sink)).toEqual(['block']);

    // It takes the local `source`, not an item label.
    expect(calls[0].args.trim().startsWith('source,')).toBe(true);
    expect(LABEL_TOKENS.some((token) => token.test(calls[0].args))).toBe(false);

    // The whole chain from the author's configuration to the sink is pinned, not just its end.
    // (a) `prompt` is bound once, to the configured prompt and nothing else;
    expect(CODE.match(/const prompt = [^;]*;/g)).toEqual([
      "const prompt = readOwn(this.config, 'prompt');",
    ]);
    // (b) `source` is bound once, to that and nothing else;
    expect(CODE.match(/const source = [^;]*;/g)).toEqual([
      "const source = typeof prompt === 'string' ? prompt : '';",
    ]);
    // (c) the sink call itself is one exact expression, memoised under its own key;
    expect(CODE.match(/this\.memo\([^\n]*block\([^\n]*/g)).toEqual([
      "this.memo('prompt', source, () => block(source, { urlPolicy: httpsOnly }))}",
    ]);
    // (d) NO CALLABLE ROUTE: nothing is named `renderPrompt`, and no computed member access
    // exists in the module (`this['render' + 'Prompt'](...)` is how a helper is reached without
    // its name appearing). Pinned to zero.
    expect(CODE).not.toContain('renderPrompt');
    expect(CODE.match(/\bthis\s*\[/g) ?? []).toHaveLength(0);
    expect(CODE.match(/\bthis\s*\??\.\s*\[/g) ?? []).toHaveLength(0);
    // (e) NO OTHER BINDING OF ANY OF THE NAMES, IN ANY SYNTAX, IS PINNED BY COUNTING TOKENS rather
    // than by listing binding forms: any new binding (destructuring, a destructured or defaulted
    // parameter, a loop variable, a rename) adds a token and fails here.
    // `source` appears exactly 3 times: its declaration, the `this.memo` argument, and the `block`
    // argument.
    expect(CODE.match(/\bsource\b/g)).toHaveLength(3);
    // `prompt` appears exactly 7 times: `const prompt`, the `'prompt'` key read from the
    // configuration, the two uses in the `source` line (`typeof prompt`, `? prompt`), the
    // template's `class="prompt"` and `part="prompt"`, and the `this.memo('prompt', ...)` key.
    expect(CODE.match(/\bprompt\b/g)).toHaveLength(7);
    // `value` appears exactly 2 times, both in the stored-record reader: `read(value, config)`
    // and `decodeState(value,`. A third is a new parameter that could carry text.
    expect(CODE.match(/\bvalue\b/g)).toHaveLength(2);
    // The sink cannot be aliased: it is imported by this exact line and never renamed.
    expect(CODE.match(/^import .*@webnubs\/markdown-dom.*$/gm)).toEqual([
      "import { block, httpsOnly } from '@webnubs/markdown-dom';",
    ]);
    expect(CODE).not.toMatch(/\b(?:block|inline)\s+as\b/);
    // (d) THE RENDERER ITSELF IS PINNED BY COUNTING TOKENS, so it cannot be reached by a route
    // that never writes `block(` or a one-line import (a namespace import with a computed member,
    // a dynamic `import()`, a re-export through another file, a computed key).
    // `block` appears exactly 2 times in index.js: the import specifier and the one call.
    expect(CODE.match(/\bblock\b/g)).toHaveLength(2);
    // `markdown` appears exactly once: in the `@webnubs/markdown-dom` import specifier.
    expect(CODE.match(/markdown/g)).toHaveLength(1);
    // `import` appears exactly 11 times: the eleven import lines at the top (lit, markdown-dom,
    // widget-base, widget-base/lit, widget-base/ui, widget-base/state, en.json,
    // widget-base/keys-reorder, score.js, state.js, styles.css?inline). A dynamic `import(` or a twelfth import adds one.
    expect(CODE.match(/\bimport\b/g)).toHaveLength(11);
    // The JavaScript files this module imports carry no route to the renderer: none names
    // Markdown. (The stylesheet is a plain CSS file, which cannot carry one.)
    for (const [name, code] of [
      ['keys-reorder.js', KEYS_CODE],
      ['score.js', SCORE_CODE],
      ['state.js', STATE_CODE],
    ]) {
      expect(code, name).not.toContain('markdown');
      expect(code, name).not.toMatch(/\bexport\b[^;]*\bfrom\b/);
    }
  });

  it('keeps the three non-rendering modules out of the markup tier entirely', () => {
    for (const [name, code] of [
      ['keys-reorder.js', KEYS_CODE],
      ['score.js', SCORE_CODE],
      ['state.js', STATE_CODE],
    ]) {
      expect(sinkCalls(code), name).toEqual([]);
      for (const sink of MARKUP_SINKS) expect(code, `${name} → ${sink}`).not.toContain(sink);
    }
  });
});

describe('those scans report a violation when there is one — proven, not assumed', () => {
  it('reports each banned insertion form by name', () => {
    expect(bannedForms('el.innerHTML = x;')).toEqual(['innerHTML']);
    expect(bannedForms('html`${unsafeHTML(x)}`')).toEqual(['unsafeHTML']);
    expect(bannedForms('el.insertAdjacentHTML("beforeend", x);')).toEqual(['insertAdjacentHTML']);
    expect(bannedForms('document.write(x);')).toEqual(['document.write']);
  });

  it('reports each code-from-string form by name', () => {
    expect(bannedForms('eval(source);')).toEqual(['eval']);
    expect(bannedForms('const f = new Function("return 1");')).toEqual(['new Function']);
    expect(bannedForms('await import("./chunk.js");')).toEqual(['dynamic import']);
  });

  it('reports each environment read by name', () => {
    expect(environmentReads('@media (prefers-reduced-motion: reduce) { }')).toEqual([
      'preference-media-feature',
    ]);
    expect(environmentReads('const m = matchMedia("(prefers-contrast: more)");')).toEqual([
      'preference-media-feature',
      'matchMedia',
    ]);
    expect(environmentReads('const l = navigator.language;')).toEqual(['navigator.language']);
    expect(environmentReads('const l = document.documentElement.lang;')).toEqual([
      'documentElement.lang',
    ]);
  });

  it('injects each banned form into the REAL element source and reports it', () => {
    // A scan can be correct on a five-line fragment and still miss the same defect at the bottom
    // of a sixteen-hundred-line file — a mis-anchored regex is the usual way. So the violation is
    // manufactured by damaging the actual module this package ships.
    //
    // THE DAMAGE IS DONE TO THE COMMENT-STRIPPED SOURCE, which is not fastidiousness: the header
    // names several of these literals in prose BEFORE any declaration, and damaging the raw text
    // would damage a comment the scan then strips — after which this case would assert that a
    // clean module is clean.
    const anchor = '<ol class="items" part="items">';
    expect(CODE, 'the anchor must exist in the stripped source').toContain(anchor);

    for (const [payload, reported] of [
      ['x.innerHTML = y;', 'innerHTML'],
      ['document.write(y);', 'document.write'],
      ['eval(y);', 'eval'],
      ['new Function("return 1");', 'new Function'],
      ['await import("./chunk.js");', 'dynamic import'],
    ]) {
      const damaged = `${CODE}\n${payload}\n`;
      expect(damaged).not.toBe(CODE);
      expect(bannedForms(damaged)).toEqual([reported]);
    }
  });

  it('injects a preference query into the REAL element source and reports it', () => {
    const damaged = `${CODE}\nconst reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;\n`;
    expect(damaged).not.toBe(CODE);
    expect(environmentReads(damaged)).toEqual(['preference-media-feature', 'matchMedia']);
  });

  it('does not report the correct implementation as a violation', () => {
    // The checker must DISTINGUISH rather than reject everything it is shown. Every one of these
    // shapes is either in this widget or one edit away from it.
    expect(bannedForms('renderMarkdown(tree, { urlPolicy });')).toEqual([]);
    expect(bannedForms('const evaluateOrder = (a) => a.slice();')).toEqual([]);
    expect(bannedForms('import { html } from "lit";')).toEqual([]);
    expect(bannedForms('this.reimport(x);')).toEqual([]);
    expect(environmentReads('this.reducedMotion = false; this.contrast = "normal";')).toEqual([]);
    expect(environmentReads('const langAttribute = this.contentLanguage;')).toEqual([]);
  });

  it('reports each of the five source disciplines by name', () => {
    expect(sourceDisciplines('  @property({type: String})\n  contentLanguage;')).toEqual([
      'decorator',
    ]);
    expect(sourceDisciplines("static shadowRootOptions = {mode: 'closed'};")).toEqual([
      'shadow-root-override',
    ]);
    expect(sourceDisciplines('this.renderRoot.querySelector("li.item").focus();')).toEqual([
      'focus-move',
    ]);
    expect(sourceDisciplines('const save = debounce(this.persist, 400);')).toEqual([
      'announcement-debounce',
    ]);
    expect(sourceDisciplines("const key = total === 1 ? 'one' : 'other';")).toEqual([
      'hand-rolled-plural',
    ]);
  });

  it('injects each of the five into the REAL element source and reports it there', () => {
    // The same five over the whole module rather than over a fragment. A regular expression
    // anchored with `^` and no `m` flag passes every fragment case above and reports nothing at
    // the bottom of the real file, which is the failure the fragment cases cannot see — and the
    // decorator rule is anchored to a line start, so it is precisely the one at risk.
    for (const [payload, reported] of [
      ['\n  @state()\n  arrangement;\n', 'decorator'],
      ["\nstatic shadowRootOptions = {mode: 'closed'};\n", 'shadow-root-override'],
      ['\nthis.querySelector("li.item").focus();\n', 'focus-move'],
      ['\nconst save = throttle(this.persist, 400);\n', 'announcement-debounce'],
      ["\nconst k = n === 1 ? 'one' : 'other';\n", 'hand-rolled-plural'],
    ]) {
      const damaged = `${CODE}${payload}`;
      expect(damaged).not.toBe(CODE);
      expect(sourceDisciplines(damaged)).toEqual([reported]);
    }
  });

  it('does not report the shapes this widget genuinely contains', () => {
    // The checker must DISTINGUISH. All four of these are in or beside `src/index.js`.
    expect(sourceDisciplines('const at = "user@example.org";')).toEqual([]);
    expect(sourceDisciplines('const rules = new Intl.PluralRules(language);')).toEqual([]);
    expect(sourceDisciplines('if (score === 1) judgement = "correct";')).toEqual([]);
    expect(sourceDisciplines('const focusable = row;')).toEqual([]);
  });

  it('SCAN A: reports each drag identifier by name, in the shape it would be written', () => {
    expect(dragMechanisms('html`<li aria-grabbed="false">`')).toEqual(['aria-grabbed']);
    expect(dragMechanisms('html`<ol aria-dropeffect="move">`')).toEqual(['aria-dropeffect']);
    expect(dragMechanisms('html`<li draggable="true">`')).toEqual(['draggable']);
    expect(dragMechanisms('html`<li @dragstart=${this.onDragStart}>`')).toEqual(['on:dragstart']);
    expect(dragMechanisms("list.addEventListener('dragover', this.onDragOver);")).toEqual([
      'on:dragover',
    ]);
    expect(dragMechanisms('row.ondrop = this.onDrop;')).toEqual(['on:drop']);
  });

  it('SCAN A: injects the whole mechanism into the REAL row and reports every part of it', () => {
    // Manufactured at the position it would really be added — on the row, beside the two move
    // controls — rather than appended to the end of the file, because a drag implementation
    // arrives as an edit to the template and not as a stray line.
    const anchor = '<li class="item" part="item" tabindex="-1">';
    expect(CODE, 'the row must be findable before it can be damaged').toContain(anchor);
    expect(CODE.split(anchor)).toHaveLength(2);

    const damaged = CODE.replace(
      anchor,
      '<li class="item" part="item" tabindex="-1" draggable="true" aria-grabbed="false" ' +
        '@dragstart=${this.onDragStart} @dragover=${this.onDragOver} @drop=${this.onDrop}>',
    );
    expect(damaged, 'the manufacture must actually change the source').not.toBe(CODE);
    expect(dragMechanisms(damaged)).toEqual([
      'aria-grabbed',
      'draggable',
      'on:dragstart',
      'on:dragover',
      'on:drop',
    ]);
  });

  it('SCAN A: does not report the ordinary English this package writes six times', () => {
    // THE FALSE POSITIVE THIS SCAN WOULD PRODUCE IF IT MATCHED BARE WORDS, PINNED AS A CASE.
    // "drop", "dropped" and "drops" appear across this package's prose and its code — a stored
    // record is DISCARDED, an event is DROPPED when a host throws — and a rule that called any of
    // those a drag handler is a rule the next reader deletes along with the six that work.
    expect(dragMechanisms('the "ordering" event was dropped by a defective host')).toEqual([]);
    expect(dragMechanisms('const dropped = items.filter(Boolean);')).toEqual([]);
    expect(dragMechanisms('function dropUnknown(ids) { return ids; }')).toEqual([]);
    // And `draggable` as a substring of a longer identifier is not the attribute.
    expect(dragMechanisms('const undraggableRow = row;')).toEqual([]);
  });

  it('SCAN B: reports each duplication shape by name', () => {
    expect(duplicatedArithmetic('let inversions = 0;')).toEqual(['inversion-count']);
    expect(duplicatedArithmetic('if (ranks[i] > ranks[j]) count += 1;')).toEqual([
      'pairwise-comparison',
    ]);
    expect(duplicatedArithmetic('const d = (n * (n - 1)) / 2;')).toEqual(['max-inversion-formula']);
    expect(duplicatedArithmetic('const record = JSON.parse(stored);')).toEqual([
      'state-record-codec',
    ]);
    expect(duplicatedArithmetic('const r = { stateVersion: 1, payload };')).toEqual([
      'state-record-codec',
    ]);
    expect(duplicatedArithmetic('const p = { o: [...order] };')).toEqual(['state-record-codec']);
    expect(duplicatedArithmetic('const r = encodeStateRecord(1, order);')).toEqual([
      'state-record-codec',
    ]);
    expect(duplicatedArithmetic('decodeStateRecord(value, 1, read);')).toEqual([
      'state-record-codec',
    ]);
  });

  it('SCAN B: injects a second copy of the model into the REAL element and reports it', () => {
    // The whole duplication, written the way somebody would actually write it: a private helper
    // at the bottom of the element that scores without calling the module. Every one of the three
    // arithmetic shapes fires, which is what says the scan sees the reimplementation rather than
    // one keyword of it.
    const damaged = `${CODE}
    localScore(order, target) {
      const ranks = order.map((id) => target.indexOf(id));
      let inversions = 0;
      for (let i = 0; i < ranks.length; i += 1) {
        for (let j = i + 1; j < ranks.length; j += 1) {
          if (ranks[i] > ranks[j]) inversions += 1;
        }
      }
      return 1 - inversions / ((ranks.length * (ranks.length - 1)) / 2);
    }
    `;
    expect(damaged).not.toBe(CODE);
    expect(duplicatedArithmetic(damaged).sort()).toEqual([
      'inversion-count',
      'max-inversion-formula',
      'pairwise-comparison',
    ]);
  });

  it('SCAN B: injects a second copy of the RECORD into the REAL element and reports it', () => {
    // The other half, and the one that would arrive as a convenience: an element that builds the
    // stored shape itself so it can "just write it".
    const damaged = `${CODE}\nconst record = JSON.stringify({ stateVersion: 1, payload: { o: [...this.currentOrder()] } });\n`;
    expect(damaged).not.toBe(CODE);
    expect(duplicatedArithmetic(damaged)).toEqual(['state-record-codec']);
    // And without the stringify, so the literal keys alone are what is seen.
    const literal = `${CODE}\nconst record = { stateVersion: 1, payload: { o: [...this.currentOrder()] } };\n`;
    expect(duplicatedArithmetic(literal)).toEqual(['state-record-codec']);
  });

  it('SCAN B: does not report the shapes the element genuinely contains', () => {
    // The checker must DISTINGUISH. The element compares a score to its endpoints, indexes a
    // list, and parses nothing — all three are one edit away from a violation and none is one.
    expect(duplicatedArithmetic('if (score === 1) judgement = "correct";')).toEqual([]);
    expect(duplicatedArithmetic('const label = this.labelFor(id);')).toEqual([]);
    expect(duplicatedArithmetic('const half = total / 2;')).toEqual([]);
    expect(duplicatedArithmetic('const record = encodeState(this.currentOrder());')).toEqual([]);
  });

  it('reports an item label handed to a markup sink, in each shape it would be written', () => {
    // THE SCAN SCANNING SOMETHING WRONG. Three shapes, because they fail differently: the nested
    // call the parenthesis balancing exists for, a bare directive, and the accessor read inline.
    const nested = 'renderItem(id) { return renderMarkdown(parseBlock(this.labelFor(id)), {}); }';
    const directive = 'render() { return html`<span>${unsafeHTML(this.labelFor(id))}</span>`; }';
    const inline = 'render() { return renderMarkdown(parseInline(label)); }';

    // Sorted on both sides. The scan walks the SINK LIST and not the source, so its output order
    // is `MARKUP_SINKS`' order rather than the order the calls appear in.
    expect(labelIntoMarkup(nested).sort()).toEqual(
      ['renderMarkdown(parseBlock(this.labelFor(id)), {})', 'parseBlock(this.labelFor(id))'].sort(),
    );
    expect(labelIntoMarkup(directive)).toEqual(['unsafeHTML(this.labelFor(id))']);
    expect(labelIntoMarkup(inline)).toHaveLength(2);

    // And it does NOT report the real shape, which is what makes a clean result meaningful
    // rather than merely empty.
    expect(labelIntoMarkup('renderMarkdown(parseBlock(source), { urlPolicy: p })')).toEqual([]);
  });

  it('injects a label-fed sink into the REAL element source and reports it there', () => {
    // The fragment cases above are five lines each. This is the same violation at the bottom of
    // the module that ships, which is where a real one would be written — and the form it would
    // take is "authors asked for bold in item labels".
    const damaged = `${CODE}\nrenderRich(id) { return renderMarkdown(parseBlock(this.labelFor(id))); }\n`;
    expect(damaged).not.toBe(CODE);
    expect(labelIntoMarkup(damaged).sort()).toEqual(
      ['renderMarkdown(parseBlock(this.labelFor(id)))', 'parseBlock(this.labelFor(id))'].sort(),
    );
    // …and the closed-set check goes red on the same damage, which is the half that carries the
    // guarantee.
    expect(sinkCalls(damaged).length).toBeGreaterThan(sinkCalls(CODE).length);
  });

  it('reports a label handed to the markdown-dom sinks, which are the ones the element uses', () => {
    // The widget's real sink is `block`, so the same violation is manufactured in ITS spelling:
    // at the bottom of the shipped module, once for each entry point of the renderer.
    for (const sink of ['block', 'inline']) {
      const damaged = `${CODE}\nrenderRich(id) { return ${sink}(this.labelFor(id), {}); }\n`;
      expect(labelIntoMarkup(damaged)).toEqual([`${sink}(this.labelFor(id), {})`]);
      expect(sinkCalls(damaged).length).toBe(sinkCalls(CODE).length + 1);
    }
    // And a label bound to a local first, which the direct-flow scan cannot see: the closed-set
    // pin's token counts are what go red on it.
    const aliased = `${CODE}\nrenderRich(id) { const source = this.labelFor(id); return block(source, {}); }\n`;
    expect(labelIntoMarkup(aliased)).toEqual([]);
    expect(aliased.match(/\bsource\b/g)).not.toHaveLength(3);
    expect(aliased.match(/\bblock\b/g)).not.toHaveLength(2);
  });

  it('reports a judgement injected into the REAL learner catalog, and only that key', () => {
    // The catalog is small enough that a fragment test would prove nothing about it, so the
    // manufacture damages the shipped document. Each phrase is one this widget could plausibly
    // grow the day somebody decides the confirmation should say how well the learner did — which
    // is precisely what `ordering.recorded`'s own catalog note refuses.
    for (const [key, value] of [
      ['ordering.recorded', 'That was the correct order.'],
      ['ordering.submit.label', 'Check my answer and score it'],
      ['ordering.announce.moved.one', 'Moved. That is now in the wrong place.'],
      ['ordering.instruction', 'Put these in order. Well done for trying.'],
    ]) {
      const damaged = { ...CATALOG, [key]: value };
      expect(damaged[key]).not.toBe(CATALOG[key]);
      expect(judgementWords(damaged)).toEqual([key]);
    }
  });

  it('does not report the administrator-facing “correct it” the real catalog carries', () => {
    // THE FALSE POSITIVE THE RATING MEASURED, AND THIS CATALOG CARRIES THE LITERAL VERBATIM.
    // `ordering.empty.body` ends "Ask whoever published this content to correct it." — an
    // instruction to an ADMINISTRATOR about the CONTENT, not a verdict on a learner's answer. A
    // checker that called it a violation is a checker whose next reader deletes it along with the
    // cases that do work, so `correct` is matched only in the phrases that judge.
    expect(judgementWords({ k: 'Ask whoever published this content to correct it.' })).toEqual([]);
    expect(judgementWords({ k: CATALOG['ordering.empty.body'] })).toEqual([]);
    // …and the judging forms it must still catch, so the narrowing narrowed the rule rather
    // than disabling it.
    expect(judgementWords({ k: 'You picked the correct order.' })).toEqual(['k']);
    expect(judgementWords({ k: 'You answered incorrectly.' })).toEqual(['k']);
  });

  it('is not defeated by writing the violation inside a comment', () => {
    // The stripper must not become a licence to hide one. Both directions are pinned for each of
    // the two additions: the prose is exempt, and the same text in code is caught.
    expect(bannedForms(stripComments('// never innerHTML here\nconst a = 1;'))).toEqual([]);
    expect(bannedForms(stripComments('const a = 1;\nel.innerHTML = b;'))).toEqual(['innerHTML']);
    expect(dragMechanisms(stripComments('// no draggable attribute here\nconst a = 1;'))).toEqual(
      [],
    );
    expect(dragMechanisms(stripComments('const a = html`<li draggable="true">`;'))).toEqual([
      'draggable',
    ]);
    expect(
      duplicatedArithmetic(stripComments('// no inversion counting here\nconst a = 1;')),
    ).toEqual([]);
    expect(duplicatedArithmetic(stripComments('let inversions = 0;'))).toEqual(['inversion-count']);
  });
});

/**
 * The static text of every `html` template in a source, interpolations removed.
 *
 * A BALANCED SCANNER RATHER THAN A PAIR OF NON-GREEDY EXPRESSIONS, transcribed from the analogs
 * along with the two defects that motivated it, recorded in
 * `widgets/mcq/test/export-contract.test.js`: a nested template inside an interpolation ended
 * the OUTER template early, so every character after it went unscanned — a false NEGATIVE, and
 * the direction that matters, because this check exists to find things; and an object literal
 * inside an interpolation ended the interpolation at its inner brace, leaving punctuation behind
 * as text — a false POSITIVE, and a check that reports non-defects is a check somebody
 * eventually deletes.
 *
 * BOTH DEFECTS ARE LIVE ON THIS WIDGET RATHER THAN INHERITED AS CAUTION. `renderItem` puts a
 * nested `html` template inside a ternary in an interpolation, and `renderMove` interpolates a
 * call carrying an object literal — so a lazy scanner would fail here in both directions on its
 * first run.
 *
 * @param {string} source
 * @returns {string[]}
 */
function templateBodies(source) {
  const bodies = [];
  const marker = 'html`';
  for (let at = source.indexOf(marker); at !== -1; at = source.indexOf(marker, at + 1)) {
    const body = readTemplateStatics(source, at + marker.length);
    if (body !== null) bodies.push(body);
  }
  return bodies;
}

/**
 * @param {string} source
 * @param {number} from Index just after the opening backtick.
 * @returns {string|null} The static text, or `null` when the template is unterminated.
 */
function readTemplateStatics(source, from) {
  let statics = '';
  let at = from;
  while (at < source.length) {
    const ch = source[at];
    if (ch === '\\') {
      at += 2;
      continue;
    }
    if (ch === '`') return statics;
    if (ch === '$' && source[at + 1] === '{') {
      at = skipInterpolation(source, at + 2);
      continue;
    }
    statics += ch;
    at += 1;
  }
  return null;
}

/**
 * @param {string} source
 * @param {number} from Index just after the opening `${`.
 * @returns {number} Index just after the matching `}`.
 */
function skipInterpolation(source, from) {
  let depth = 1;
  let at = from;
  while (at < source.length) {
    const ch = source[at];
    if (ch === '\\') {
      at += 2;
      continue;
    }
    if (ch === '`') {
      at = skipTemplate(source, at + 1);
      continue;
    }
    if (ch === "'" || ch === '"') {
      at = skipQuoted(source, at + 1, ch);
      continue;
    }
    if (ch === '{') depth += 1;
    if (ch === '}') {
      depth -= 1;
      if (depth === 0) return at + 1;
    }
    at += 1;
  }
  return at;
}

/**
 * @param {string} source
 * @param {number} from Index just after the opening backtick.
 * @returns {number} Index just after the closing backtick.
 */
function skipTemplate(source, from) {
  let at = from;
  while (at < source.length) {
    const ch = source[at];
    if (ch === '\\') {
      at += 2;
      continue;
    }
    if (ch === '`') return at + 1;
    if (ch === '$' && source[at + 1] === '{') {
      at = skipInterpolation(source, at + 2);
      continue;
    }
    at += 1;
  }
  return at;
}

/**
 * @param {string} source
 * @param {number} from Index just after the opening quote.
 * @param {string} quote
 * @returns {number} Index just after the closing quote.
 */
function skipQuoted(source, from, quote) {
  let at = from;
  while (at < source.length) {
    const ch = source[at];
    if (ch === '\\') {
      at += 2;
      continue;
    }
    if (ch === quote) return at + 1;
    at += 1;
  }
  return at;
}

describe('no display string is written as a literal', () => {
  /**
   * Text a reader would see, taken from the `html` tagged templates in the source.
   *
   * The subject is the STATIC text between a template's tags — an interpolation is exempt
   * because the expressions producing visible text here go through the resolver, through the
   * author's content, or through a plain text binding of an item's label. A string that is not
   * in a catalog is a string a translator cannot reach, invisible to them and to any tooling
   * that counts coverage.
   *
   * THE RULE BITES HARDER ON THIS WIDGET THAN ON ANY EARLIER ONE. Four of its catalog strings
   * are the accessible names and printed words of the move controls, and the whole interaction
   * is performed through those controls — so a hardcoded "Move up" is not a cosmetic gap but a
   * widget nobody can translate without a build.
   *
   * @param {string} source
   * @returns {string[]}
   */
  function templateText(source) {
    return templateBodies(source)
      .map((body) => body.replaceAll(/<[^>]*>/g, '').trim())
      .filter((text) => text.length > 0);
  }

  it('found the templates before concluding anything about them', () => {
    // Anti-vacuity. An extractor that matched nothing would report a clean module forever, and
    // "no literal" would be trivially true of a file with no templates in it.
    expect([...CODE.matchAll(/html`/g)].length).toBeGreaterThan(0);
    expect(templateBodies(CODE).length).toBe([...CODE.matchAll(/html`/g)].length);
    expect([...CODE.matchAll(/\$\{[\s\S]*?\}/g)].length).toBeGreaterThan(0);
  });

  it('leaves no bare text outside an interpolation', () => {
    expect(templateText(CODE)).toEqual([]);
  });

  it('reports bare text when there is some — proven, not assumed', () => {
    expect(templateText('html`<button class="move">Move up</button>`')).toEqual(['Move up']);
  });

  it('does not mistake a resolver call for a literal', () => {
    expect(templateText("html`<p>${resolveText(lang, 'ordering.instruction')}</p>`")).toEqual([]);
  });

  it('reads past a nested template rather than stopping at its backtick', () => {
    // The shape `renderItem` genuinely writes: a nested template inside a ternary inside an
    // interpolation. A scanner that stopped at the inner backtick would leave everything after
    // this row unscanned, which is a false negative and the direction that matters.
    const found = templateText(
      'html`<li>${on ? html`<b>${x}</b>` : nothing}</li>Submit this order`',
    );
    expect(found).toContain('Submit this order');
  });

  it('does not report the punctuation of an interpolation carrying an object literal', () => {
    // The shape `renderMove` genuinely writes: `resolveText(lang, key, { values: { label } })`.
    expect(templateText('html`<p>${t(lang, "k", { values: { label: n } })}</p>`')).toEqual([]);
  });
});

/**
 * Every learner-facing string in a catalog that judges the learner's arrangement, by key.
 *
 * NARROWED AFTER A MEASURED FALSE POSITIVE, WHICH IS WHY IT IS A FUNCTION WITH ITS OWN CASES
 * RATHER THAN AN INLINE REGULAR EXPRESSION. The first version matched a bare
 * `correct` and fired on the Rating's "Ask whoever published this content to correct it." That
 * is an instruction to an administrator about the CONTENT, not a verdict on a learner's answer,
 * and a checker that calls it a violation is a checker whose next reader deletes it along with
 * the cases that do work. `correct` is therefore matched only in the phrases that judge.
 *
 * THE LITERAL THAT MOTIVATED THE NARROWING IS IN THIS CATALOG WORD FOR WORD. `ordering.empty.body`
 * ends with exactly that sentence, so on this package the narrowing is load-bearing rather than
 * inherited caution: the un-narrowed rule would go red against a correct catalog.
 *
 * AND THE RULE MATTERS HERE FOR A DIFFERENT REASON THAN ON THE SHORT ANSWER. That widget cannot
 * know whether an answer is right. This one CAN — it computes a score and reports it — and it
 * deliberately does not tell the learner. The confirmation says the order was recorded and says
 * nothing about what it was worth, because this schema carries no feedback field, so a verdict
 * here would be either a bare number with no explanation or a sentence this bundle invented
 * about the author's question.
 *
 * @param {Record<string, string>} catalog
 * @returns {string[]}
 */
export function judgementWords(catalog) {
  const patterns = [
    /\bcorrect (?:answer|choice|option|response|order|sequence)\b/i,
    /\b(?:in)?correctly\b/i,
    /\bincorrect\b/i,
    /\bthat's (?:right|wrong)\b/i,
    /\bwrong\b/i,
    /\bscored?\b/i,
    /\bwell done\b/i,
    /\btry again\b/i,
  ];
  return Object.entries(catalog)
    .filter(([key]) => !key.startsWith('//'))
    .filter(([, value]) => patterns.some((pattern) => pattern.test(String(value))))
    .map(([key]) => key);
}

describe('the runtime catalog and the resolver in front of it', () => {
  const keys = () => Object.keys(CATALOG).filter((key) => !key.startsWith('//'));

  // The module no longer exports a resolver of its own: the base resolves through the catalog it
  // is given. This is that resolver over this catalog, built with the prefix THIS WIDGET declares
  // and called with unprefixed keys, so a wrong `catalogPrefix` fails these cases.
  const PREFIX = widget.WidgetClass.catalogPrefix;
  const resolveBase = createTextResolver({
    catalogs: { en: CATALOG },
    prefix: PREFIX,
    defaultLocale: 'en',
  });
  const resolveText = (language, key, options) =>
    resolveBase(language, key.startsWith(PREFIX) ? key.slice(PREFIX.length) : key, options);

  it('declares the namespace its catalog keys already carry', () => {
    expect(PREFIX).toBe('ordering.');
    expect(keys().filter((key) => !key.startsWith(PREFIX))).toEqual([]);
  });

  it('carries exactly the keys this widget asks for, in both directions', () => {
    // BOTH DIRECTIONS, and the second is the half nobody checks: a stale key is a string a
    // translator is asked to translate for a surface that no longer exists.
    //
    // THREE SPELLINGS SIT BETWEEN THE MODULE'S REQUESTS AND THE CATALOG'S KEYS, ALL OF THEM THIS
    // WIDGET'S OWN. The resolver appends a plural CATEGORY (`.one`, `.other`) for the two
    // announcements; `renderMove` composes `.label` and `.name` onto a key base for the four
    // move-control strings; and the base asks for the notices and the two console lines itself.
    // Each is normalised to a stem before the sets are compared.
    const stem = (key) => key.replace(/\.(zero|one|two|few|many|other)$/, '');
    const BASE_KEYS = [
      'empty.heading',
      'empty.body',
      // The config check's `empty` problem (LIFECYCLE-028), asked for by the base.
      'check.empty',
      'error.heading',
      'error.body',
      'diagnostic.discarded',
      'diagnostic.notSaved',
    ];
    const direct = [...CODE.matchAll(/this\.text\(\s*'([A-Za-z.]+)'/g)].map((match) => match[1]);
    const announced = [...CODE.matchAll(/'(announce\.[a-z]+)'/g)].map((match) => match[1]);
    const controls = [...CODE.matchAll(/'(move\.[a-z]+)'/g)].flatMap((match) => [
      `${match[1]}.label`,
      `${match[1]}.name`,
    ]);
    expect(direct.length).toBeGreaterThan(0);
    expect(announced.sort()).toEqual(['announce.moved', 'announce.refused']);
    expect(controls).toHaveLength(4);
    // The config check's own problem keys (`extraChecks`), resolved as written.
    const checks = [...CODE.matchAll(/key: '(check\.[A-Za-z.]+)'/g)].map((match) => match[1]);
    expect(checks).toEqual(['check.invalid', 'check.items.duplicateId']);
    const asked = new Set(
      [...direct, ...announced, ...controls, ...checks, ...BASE_KEYS].map(
        (key) => `${PREFIX}${key}`,
      ),
    );
    const held = new Set(keys().map(stem));
    expect([...asked].sort()).toEqual([...held].sort());
  });

  it('is the longest runtime catalog in the line, and the length is the widget', () => {
    // On a rating scale nearly everything a learner reads is the AUTHOR'S. Here the author
    // supplies the question and the item labels, and the widget owns everything a learner ACTS
    // through: the standing instruction, four strings for the move controls, the submit control,
    // the confirmation, two announcements in two plural categories each, and the two console lines
    // the base writes. Asserted as a SET so a seventeenth surface has to be a decision rather than an accident.
    expect(keys().sort()).toEqual(
      [
        'ordering.announce.moved.one',
        'ordering.announce.moved.other',
        'ordering.announce.refused.one',
        'ordering.announce.refused.other',
        'ordering.check.empty',
        'ordering.check.invalid',
        'ordering.check.items.duplicateId',
        'ordering.diagnostic.discarded',
        'ordering.diagnostic.notSaved',
        'ordering.empty.body',
        'ordering.empty.heading',
        'ordering.error.body',
        'ordering.error.heading',
        'ordering.instruction',
        'ordering.move.earlier.label',
        'ordering.move.earlier.name',
        'ordering.move.later.label',
        'ordering.move.later.name',
        'ordering.recorded',
        'ordering.submit.label',
      ].sort(),
    );
  });

  it('names no correctness, score or praise anywhere a learner reads', () => {
    expect(judgementWords(CATALOG)).toEqual([]);
  });

  it('names no key chord anywhere, which is `keys-reorder.js`’s Choice 6', () => {
    // A CATALOG ASSERTION STANDING IN FOR A DOCUMENTATION RULE, AND IT IS THIS WIDGET'S OWN. The
    // keyboard module states that its chord is a TECHNIQUE and not normative — it may change, and
    // nothing downstream may pin it. A catalog string naming a key would go false the day it
    // does, silently, in every language, while every test still passed. The instruction points at
    // the controls instead, which are native buttons in the platform's own tab order.
    const copy = keys()
      .map((key) => String(CATALOG[key]))
      .join(' ');
    for (const named of ['Alt', 'Ctrl', 'Control', 'Cmd', 'Arrow', 'Shift']) {
      expect(copy, `the catalog must not name ${named}`).not.toContain(named);
    }
    expect(copy.length).toBeGreaterThan(0);
  });

  it('keeps the accessible name containing the printed label, which WCAG 2.5.3 requires', () => {
    // THE PROPERTY A TRANSLATOR CAN BREAK WITHOUT TOUCHING A LINE OF CODE. The element composes
    // neither string — it resolves one key for the printed words and one for the name — so the
    // containment lives in the catalog, which is where this looks for it. The rendered-tree half
    // is `test/browser/element.test.js`; this is the structural half, and it fails in the second
    // rather than in the minute.
    for (const base of ['ordering.move.earlier', 'ordering.move.later']) {
      const printed = CATALOG[`${base}.label`];
      const name = CATALOG[`${base}.name`];
      expect(typeof printed).toBe('string');
      expect(typeof name).toBe('string');
      expect(name, `${base}.name must contain ${base}.label`).toContain(printed);
      expect(name, `${base}.name must carry the item`).toContain('{label}');
    }
  });

  it('interpolates a placeholder only where the resolver is given values for one', () => {
    // The complement of the substitution rule. A `{label}` in a string the element resolves
    // WITHOUT values would render the brace on screen — visible and searchable, which is the
    // deliberate treatment, but not one any of these strings should need. Each placeholder here
    // is one `renderMove` or `describeMove` supplies.
    // `reason` and `code` are the two console lines' placeholders, which the base supplies.
    const supplied = new Set(['label', 'n', 'total', 'reason', 'code']);
    for (const key of keys()) {
      for (const [, name] of String(CATALOG[key]).matchAll(/\{([a-zA-Z]+)\}/g)) {
        expect(supplied, `${key} names {${name}}, which nothing supplies`).toContain(name);
      }
    }
  });

  it('resolves a key that is present, and a regional tag against its language', () => {
    expect(resolveText('en', 'ordering.error.heading')).toBe('This question could not be loaded');
    expect(resolveText('en-GB', 'ordering.error.heading')).toBe(
      'This question could not be loaded',
    );
  });

  it('renders a missing key verbatim, never blank and never in another language', () => {
    // FORM-031 tier three and FORM-033 together. `cy` is a language this bundle ships no catalog
    // for, so an English string reaching a Welsh session would be the failure that looks
    // FINISHED — the one nobody reports. On this widget a blank one is worse still: the move
    // controls' accessible names come from here, and a blank name is a button whose purpose
    // nobody can determine on a widget operated entirely through those buttons.
    expect(resolveText('en', 'ordering.nothing.here')).toBe('ordering.nothing.here');
    expect(resolveText('cy', 'ordering.error.heading')).toBe('ordering.error.heading');
  });

  it('resolves nothing through the prototype chain', () => {
    for (const key of ['toString', 'constructor', 'valueOf', '__proto__', 'hasOwnProperty']) {
      // A missing key renders as the key in full, namespace included.
      expect(resolveText('en', key)).toBe(`${PREFIX}${key}`);
      expect(resolveText(key, 'ordering.error.heading')).toBe('ordering.error.heading');
    }
  });

  it('uses the plural branch, which on this widget is reached rather than merely kept', () => {
    // WHERE THIS DEPARTS FROM THE SHORT ANSWER, WHOSE COPY ASSERTS THE BRANCH IS KEPT FOR
    // CONTRACT REASONS AND NEVER TAKEN. The move announcement counts the list, so both categories
    // are live, and the category is selected on the TOTAL rather than on the position because the
    // total is the noun the sentence counts.
    expect(
      resolveText('en', 'ordering.announce.moved', {
        count: 1,
        values: { label: 'Boil the water', n: 1, total: 1 },
      }),
    ).toBe('Moved Boil the water to position 1 of 1');
    expect(
      resolveText('en', 'ordering.announce.moved', {
        count: 5,
        values: { label: 'Boil the water', n: 2, total: 5 },
      }),
    ).toBe('Moved Boil the water to position 2 of 5');
  });

  it('does not throw on an unusable language tag', () => {
    expect(resolveText('not a tag!!', 'ordering.error.heading', { count: 1 })).toBe(
      'ordering.error.heading',
    );
  });
});

describe('the custom elements manifest agrees with the module', () => {
  // The manifest is hand-written — this package installs no analyser, and adding one would mean
  // a new external dependency for a file this size. Hand-written means it can drift, so the
  // drift is what is checked: a manifest that describes exports the module does not have is
  // worse than no manifest, because a registry publishes it as fact and the build emits it into
  // `dist/` where it is hashed into the same install manifest as the module.

  const declaration = MANIFEST.modules[0].declarations[0];

  it('is emitted as a build output rather than published beside one unverified', () => {
    expect(MANIFEST.schemaVersion).toBe('2.1.0');
    expect(MANIFEST.modules[0].path).toBe('src/index.js');
  });

  it('names exactly the module’s own exports, in both directions', () => {
    const declared = MANIFEST.modules[0].exports.map((entry) => entry.name).sort();
    expect(declared).toEqual(Object.keys(widget).sort());
  });

  it('names the same tag name the module suggests', () => {
    expect(declaration.tagName).toBe(widget.suggestedTagName);
  });

  it('records the custom-element declaration', () => {
    expect(declaration.customElement).toBe(true);
    expect(declaration.name).toBe('WidgetClass');
  });

  it('describes every field the class declares, and no field it does not', () => {
    // BOTH DIRECTIONS. A manifest missing a property is a consumer that never learns to set it;
    // a manifest naming one that does not exist is a consumer setting a property nothing reads,
    // and neither failure announces itself.
    const described = declaration.members
      .filter((member) => member.kind === 'field' && member.static !== true)
      .map((member) => member.name)
      .sort();
    void widget.WidgetClass.observedAttributes;
    expect(described).toEqual([...widget.WidgetClass.elementProperties.keys()].sort());
  });

  it('publishes every exposed part the template actually exposes', () => {
    // The names are OPTIONAL by contract — a widget that exposes no part at all is fully
    // conformant, and making one mandatory would put a styling hook into the conformance gate.
    // What is checked is that the published list and the template agree, because a published
    // name nothing exposes is a theming contract that silently does nothing.
    //
    // TWO OF THESE ARE DOING MORE WORK HERE THAN ON ANY SIBLING, AND IT IS A DEBT RATHER THAN A
    // FEATURE. `submit` and `recorded` have no rule in `src/styles.css` at all, so `::part(submit)`
    // is currently the only route a host has to give either of them this design system's chrome.
    // `token-fallbacks.test.js` holds the ledger of that debt; this case only asserts the names
    // agree.
    const published = declaration.cssParts.map((part) => part.name).sort();
    // The three notice parts are the base's, drawn for the empty and error notices.
    const exposed = [
      ...new Set([
        ...[...CODE.matchAll(/part="([a-z-]+)"/g)].map((m) => m[1]),
        ...Object.values(NOTICE_PARTS),
      ]),
    ].sort();
    expect(published).toEqual(exposed);
  });

  it('declares every DOM event the module dispatches, and no event it does not', () => {
    // THE ASSERTION ADDED TO THE RATING AFTER ITS MANIFEST WENT STALE.
    // Read off the SOURCE rather than off a list restated here, so a second event added later
    // fails this case instead of quietly not being described.
    const dispatched = dispatchedEventNames(CODE);
    const described = (declaration.events ?? []).map((event) => event.name).sort();
    expect(dispatched).toEqual(['webnubs-state-discarded']);
    expect(described).toEqual(dispatched);
  });

  it('would notice a second event, which is what makes the case above worth having', () => {
    // Anti-vacuity for the extractor. An extractor that returned nothing would make "the
    // manifest describes every event" true of a module that dispatched a dozen.
    const damaged = `${CODE}\nthis.dispatchEvent(new CustomEvent('webnubs-order-submitted'));\n`;
    expect(dispatchedEventNames(damaged)).toEqual([
      'webnubs-order-submitted',
      'webnubs-state-discarded',
    ]);
    // And the resolution half: a constant is followed to its literal rather than reported as an
    // identifier, which is what the real module needs and what a host reads.
    expect(dispatchedEventNames("const E = 'a-b';\nnew CustomEvent(E, {});")).toEqual(['a-b']);
    expect(dispatchedEventNames('const x = 1;')).toEqual([]);
  });

  it('describes the discard event’s payload and its closed reason set', () => {
    // A host maps a reason to operator-facing copy, so the set is part of the contract.
    //
    // ── THE CLOSED-SET SENTENCE IS PARSED, NOT THE WHOLE DESCRIPTION SCANNED ──
    //
    // The Short Answer's copy of this case recorded the failure: a raw scan of the description
    // for a reason the widget does NOT carry goes red, because the description names the
    // siblings' reasons in order to say they are not this widget's. That is the repository's
    // recurring shape arriving where the comment stripper cannot help, because a manifest
    // description is prose all the way down.
    //
    // So the subject is the ENUMERATION rather than the prose around it, and the enumeration is
    // compared against the reasons the code can give, read off the source: the `reason: '…'`
    // literals in `state.js` (this widget's own three) and those in the shared helper's
    // `decodeStateRecord` (the envelope's two). A sixth reason added to either now fails here
    // rather than being quietly undescribed.
    //
    // THE THREE THIS WIDGET ADDS ARE A PROPERTY OF WHAT IS STORED. An arrangement is a
    // PERMUTATION, so it can fail against current content in ways a single stored identifier
    // cannot: it can repeat an identifier, name an item the author deleted, or omit one the
    // author added.
    const [event] = declaration.events;
    expect(event.type.text).toBe('CustomEvent<{reason: string}>');

    const [, enumerated] = event.description.match(/closed set: ([^.]+)\./) ?? [];
    expect(
      enumerated,
      'the description must enumerate the reasons in one parseable clause',
    ).toBeTypeOf('string');
    const described = enumerated
      .split(',')
      .map((reason) => reason.trim())
      .sort();

    const own = reasonLiterals(STATE_CODE);
    const shared = reasonLiterals(RECORD_DECODER_CODE);
    expect(own).toEqual(['duplicate-item', 'missing-item', 'unknown-item']);
    expect(shared).toEqual(['uninterpretable', 'unknown-version']);
    // The widget's decoder passes the helper's result through and adds only its own.
    expect(STATE_CODE).toContain('if (result.discarded) return result;');

    expect(described).toEqual([...own, ...shared].sort());
  });

  it('would notice a sixth reason added to the codec and left undescribed', () => {
    // Anti-vacuity for the case above. Both extractors return arrays, and two extractors that
    // both returned nothing would agree forever. Each is damaged separately, so a failure names
    // which side stopped working.
    const damagedCodec = `${STATE_CODE}\nreturn { reason: 'wrong-length' };\n`;
    expect(reasonLiterals(damagedCodec)).toEqual([
      'duplicate-item',
      'missing-item',
      'unknown-item',
      'wrong-length',
    ]);
    expect(reasonLiterals('const reason = 1;')).toEqual([]);

    const damagedManifest = 'The reasons are a closed set: a, b, c, d. And then prose.';
    expect(
      damagedManifest
        .match(/closed set: ([^.]+)\./)[1]
        .split(',')
        .map((r) => r.trim()),
    ).toEqual(['a', 'b', 'c', 'd']);
  });

  it('describes no method, because the module defines none', () => {
    // Asserted rather than left blank so the emptiness reads as a decision.
    expect(declaration.members.filter((member) => member.kind === 'method')).toEqual([]);
    expect(CODE).not.toContain('focus() {');
  });
});

/**
 * Every DOM event name the module dispatches, with a constant resolved to its literal.
 *
 * The identifier is resolved because the module names the event once and uses the constant
 * everywhere else — asserting on `DISCARD_EVENT` would be asserting on a variable name a host
 * never sees, and the manifest describes what a host integrates against.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]}
 */
export function dispatchedEventNames(code) {
  const named = [
    ...new Set(
      [...code.matchAll(/new CustomEvent\(\s*([A-Z_]+|['"`][\w-]+['"`])/g)].map((match) =>
        match[1].replace(/^['"`]|['"`]$/g, ''),
      ),
    ),
  ];
  const resolved = new Set(
    named.map((name) => {
      if (!/^[A-Z_]+$/.test(name)) return name;
      const assignment = code.match(new RegExp(`${name}\\s*=\\s*['"\`]([\\w-]+)['"\`]`));
      return assignment === null ? name : assignment[1];
    }),
  );
  // THE DISCARD IS DISPATCHED ON THIS ELEMENT BY THE WIDGET CORE: a declared `state.read` that
  // answers a discard is what makes the core report it, so declaring one is this module
  // dispatching the runtime's event. Its name is read from the runtime's one definition rather
  // than restated here.
  if (/static state = \{[^}]*?\bread\(/.test(code)) resolved.add(STATE_DISCARDED_EVENT);
  return [...resolved].sort();
}
