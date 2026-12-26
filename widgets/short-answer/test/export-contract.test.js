// The module contract a host checks before it registers anything, plus the disciplines that
// are invisible at review time: no display literal, no decorator, no banned insertion form, no
// preference query, no manifest that describes a module other than this one — and the two this
// widget owes because it is the one that handles a learner's own words.
//
// THE CONTRACT IS CHECKED WITH THE HOST'S OWN FUNCTION, not with a restatement of it.
// `checkExportContract` is what `packages/conformance/src/host/register.js` runs against a
// resolved module, and a test that re-derived its rules would be asserting agreement between
// two copies rather than conformance to one. That import also means this file goes red the day
// the host tightens the contract, which is the day it should.
//
// IT IS IMPORTED BY RELATIVE PATH RATHER THAN BY SPECIFIER, on the precedent all three earlier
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
// ── WHAT THIS FILE HAS THAT THE RATING'S DOES NOT, EACH MARKED WHERE IT APPEARS ──
//
// 1. THE MARKUP-SINK FLOW SCAN. The learner's own string must never reach `parseBlock`,
//    `parseInline`, `renderMarkdown`, `unsafeHTML` or any other markup path. A version of this is in `test/browser/learner-text.test.js`, and the structural version
//    belongs HERE too. THE TWO ARE NOT REDUNDANT AND NEITHER SUBSUMES THE OTHER: the browser
//    one drives a corpus through a live element and proves the DOM, which is a claim about the
//    strings that were driven; this one reads the module's source and proves there is no path
//    at all, which covers the construct nobody thought to put in the corpus. A change can
//    satisfy one and break the other in both directions — a widget that stopped rendering the
//    answer entirely would pass the DOM assertions and fail nothing, and a refactor that moved
//    the sink call behind a helper would pass this scan and fail the DOM. Running here also
//    costs a second rather than a minute, which is the difference between a check that runs on
//    every save and one that runs when somebody remembers.
// 2. THE CLAMP SCAN. The comment-stripped source of BOTH `src/index.js` and `src/state.js`
//    contains no length clamp on the learner's answer: no `slice(0,`, no `substring(0,`, no
//    `Math.min`/`Math.max`, no `.length >` comparison feeding a cut. Trimming a learner's
//    answer to fit a budget is forbidden outright (`STATE-016`), measurement and refusal are
//    the host's (`STATE-008`, `STATE-011`, `STATE-014`), and this is the file it would be
//    written in — `state.js` in particular, which is where somebody who has just read about
//    the 4096-byte budget will go looking for somewhere to be helpful.
// 3. NO `focus()` ASSERTION AS A CALL-SITE COUNT, and the absence is argued rather than
//    forgotten, on the Rating's reasoning transferred: the control is a native text input, so
//    the platform owns focus entirely and `FOCUS-001` is satisfied by
//    `HTMLElement.prototype.focus`, which a Node test with no DOM cannot see on the class. What
//    IS asserted is the property that matters and is visible here — that the module moves focus
//    nowhere on its own initiative.
//
// THE STRIPPER IS NOT A STYLE CHOICE ON THIS FILE, IT IS LOAD-BEARING, AND IT IS MEASURED.
// Counted over `src/index.js` while this file was written: `result.scored` appears twice in the
// raw text and zero times in the comment-stripped text; `role=` once and zero; `focus()` once
// and zero. Three of the scans below would have reported a false violation on their first run.
// See `./strip-comments.js`, which also records why the count is three here and four there.

import { readFileSync } from 'node:fs';
import { STATE_DISCARDED_EVENT } from '@webnubs/widget-base/state';
import { NOTICE_PARTS } from '@webnubs/widget-base/core';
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
const STATE_SOURCE = readFileSync(join(SRC, 'state.js'), 'utf8');

/** The comment-stripped element source. EVERY source-level scan below reads this, never `SOURCE`. */
const CODE = stripComments(SOURCE);

/** The comment-stripped state codec. Scanned beside `CODE` wherever the rule is about the answer. */
const STATE_CODE = stripComments(STATE_SOURCE);

/**
 * The shared decoder this widget's codec decodes through, comment-stripped: the one function,
 * so the reasons read off it are the ones a stored record can be discarded under.
 */
const SHARED_STATE_CODE = stripComments(
  readFileSync(join(HERE, '../../../packages/widget-base/src/state.js'), 'utf8'),
);
const SHARED_DECODER_CODE =
  SHARED_STATE_CODE.match(/export function decodeStateRecord\([\s\S]*?\n}\n/)?.[0] ?? '';

/**
 * Every discard reason written as a `reason: '…'` literal in a source, sorted, once each.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]}
 */
function reasonLiterals(code) {
  return [...new Set([...code.matchAll(/\breason: '([\w-]+)'/g)].map((match) => match[1]))].sort();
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
const PINNED =
  'https://cdn.webnubs.invalid/widget-short-answer/1.0.0/webnubs-widget-short-answer.js';

describe('export contract — the exports MODULE-011 and CHANNEL-007 require', () => {
  it('exports a WidgetClass that is a constructor', () => {
    expect(typeof widget.WidgetClass).toBe('function');
    expect(Object.getPrototypeOf(widget.WidgetClass)).not.toBe(null);
  });

  it('exports the suggested tag name as a plain string constant, not a computed one', () => {
    // A name that could differ between two reads would be a name an administrator approves at
    // install time and a host registers as something else.
    //
    // NOT ASSERTED THROUGH `Object.getOwnPropertyDescriptor`, on the failure seen earlier:
    // a module namespace object exposes EVERY live binding as an accessor, so "has no
    // getter" is false of every correctly written ES module and the check would be unpassable
    // rather than strict. What is asserted instead is the property that actually matters and is
    // visible from here.
    expect(widget.suggestedTagName).toBe('webnubs-short-answer');
    expect(typeof widget.suggestedTagName).toBe('string');
    expect(widget.suggestedTagName).toBe(widget.suggestedTagName);
    expect(CODE).toMatch(/export const suggestedTagName = 'webnubs-short-answer';/);
  });

  it('satisfies the host’s own export-contract check', () => {
    expect(checkExportContract(widget, PINNED)).toBe('webnubs-short-answer');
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

  it('exports exactly the three names, so nothing internal leaked into the surface', () => {
    // `state.js` IS NOT RE-EXPORTED, WHICH IS THE HALF THIS WIDGET HAS TO CHECK AND THE OTHERS
    // DO NOT NOTICE. `encodeState` and `decodeState` are this module's own business; a
    // module that re-exported them would publish a codec a host could call directly, and a host
    // that called it would be encoding learner state outside the widget that owns the shape.
    expect(Object.keys(widget).sort()).toEqual(['WidgetClass', 'capabilities', 'suggestedTagName']);
    expect(Object.keys(widget)).not.toContain('decodeState');
    expect(Object.keys(widget)).not.toContain('encodeState');
  });
});

describe('the host’s check discriminates, so passing it means something', () => {
  // Every case below is a module the host must REFUSE. Without them, "the real module passes"
  // is equally consistent with a check that accepts anything at all.

  it('refuses a module with no WidgetClass', () => {
    expect(() => checkExportContract({ suggestedTagName: 'acme-short-answer' }, PINNED)).toThrow(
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
      checkExportContract({ WidgetClass: class {}, suggestedTagName: 'shortanswer' }, PINNED),
    ).toThrow(/INVALID_SUGGESTED_TAG_NAME|valid custom/);
  });

  it('refuses a name that would only pass after trimming', () => {
    // MODULE-015: compared as written, with no trim, no normalise and no case fold. A host that
    // accepted ` webnubs-short-answer` would register a name the author did not write, and two
    // hosts trimming differently would disagree about identity.
    expect(() =>
      checkExportContract(
        { WidgetClass: class {}, suggestedTagName: ' webnubs-short-answer' },
        PINNED,
      ),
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
    // THE ASSERTION THAT DISCHARGES THE RECORDED OVERSTATEMENT. Until the codec arrived the
    // module declared `readState` and `writeState` ahead of any code that called them and said
    // so in its header — an install-time record asking an administrator to approve two
    // capabilities the widget did not use. `restoreState` and `persist` now call them, so the
    // record no longer overstates. Asserted at the CALL rather than at the declaration, because
    // the declaration is what was already true.
    expect([...widget.capabilities].sort()).toEqual([...DECLARABLE].sort());
    // THE STATE CALLS GO THROUGH `@webnubs/widget-base/state`'s BOUNDED HELPERS since F-18, which
    // make the call on this widget's services. Either spelling is the capability exercised at a
    // real call site rather than only declared.
    // Since the widget core, reading and writing are the base's: a declared `state.read` is fed
    // by `readState`, and `this.save()` is `writeState`. Telemetry and announcements are the
    // base's `this.record` and `this.announce`.
    expect(CODE).toMatch(/static state = \{[^}]*?\bread\(/);
    expect(CODE).toMatch(/this\.save\(\)/);
    expect(CODE).toMatch(/this\.record\(/);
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
    expect(STATE_CODE).toContain('export function decodeState');
    expect(STATE_CODE.length).toBeGreaterThan(500);
  });

  it('removes a line comment and a block comment', () => {
    // BOTH FORMS, AND THE LINE FORM IS NOT DECORATION HERE. A rule was once reported as
    // violating itself from inside a `//` comment.
    expect(stripComments('const a = 1; // shadowRootOptions\n')).not.toContain('shadowRootOptions');
    expect(stripComments('/* unsafeHTML is banned */\nconst a = 1;')).not.toContain('unsafeHTML');
    expect(stripComments('/* x */ const a = 1; // y').trim()).toBe('const a = 1;');
  });

  it('removes the three literals this module names in prose and does not carry in code', () => {
    // THE MEASUREMENT THE STRIPPER EXISTS FOR, kept as a case rather than as a claim in a
    // header. Each of these appears in `src/index.js` only because the module explains why it
    // does not do the thing.
    for (const named of ['result.scored', 'role=', 'focus()']) {
      expect(SOURCE, `${named} should appear in the prose`).toContain(named);
      expect(CODE, `${named} should not appear in the code`).not.toContain(named);
    }
  });

  it('removes the clamp names the state codec argues against carrying', () => {
    // `state.js`'s header names `Math.min`, `Math.max`, `slice(0,` and `substring(0,` while
    // explaining that none of them is in the file. A raw scan for the clamp would match the
    // paragraph promising there is no clamp, which is this repository's recurring shape.
    for (const named of ['Math.min', 'Math.max', 'slice(0,', 'substring(0,']) {
      expect(STATE_SOURCE, `${named} should appear in the prose`).toContain(named);
      expect(STATE_CODE, `${named} should not appear in the code`).not.toContain(named);
    }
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
 *  - `focus-move` — F-11. The control is a native text input, so focus belongs entirely to the
 *    platform and a widget-initiated move would take the caret from a learner mid-sentence,
 *    which on this widget means mid-word.
 *  - `announcement-debounce` — A11Y-007 targets the HOST, which owns the bounded queue. It is
 *    worth naming that this rule ALSO covers the write path here: `onInput` persists on every
 *    keystroke and argues at length against debouncing that, so a timer added for either reason
 *    is reported by the same scan.
 *  - `hand-rolled-plural` — a count compared to one. Correct in English and silently wrong in
 *    several of the languages this exists to serve; `Intl.PluralRules` is inside the resolver.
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
  // `evaluateAnswer` cannot be reported. `eval` is anchored on a non-word character to the left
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
 * differently from the learner's — a field inside an LMS frame that queried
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

/** The markup paths a learner's string must never reach. */
const MARKUP_SINKS = [
  'parseBlock',
  'parseInline',
  'renderMarkdown',
  'block',
  'inline',
  'unsafeHTML',
];

/**
 * Expressions that hold, or produce, the learner's own string.
 *
 * `this.recorded` is the submitted answer as the template reads it, `.value` is how it is read
 * off the live control, and `recordResponse` is the telemetry path it is handed to. All three
 * spellings are listed because the value is copied at two points — submission and persistence —
 * and a violation could be written against any end of those copies.
 */
const LEARNER_VALUE_TOKENS = ['this.recorded', '.value', 'recordResponse'];

/**
 * Every markup-sink call in a module, with the text of its arguments.
 *
 * Reads forward from each call and balances parentheses rather than matching to the next `)`,
 * because the one real call site in this module is `renderMarkdown(parseBlock(source), …)` — a
 * nested call, which a lazy pattern would truncate at the inner closing bracket and then report
 * as taking no arguments at all.
 *
 * THIS IS THE SAME FUNCTION `test/browser/learner-text.test.js` DECLARES, AND THE DUPLICATION
 * IS DELIBERATE. That file is in the BROWSER project, where `node:fs` does not exist, so it
 * reads its subject through Vite's `?raw` import; this one reads the file. Sharing the function
 * would mean one module imported by two Vitest projects with different resolvers, and the six
 * lines are cheaper than that coupling. The duplication is named here and in
 * `./strip-comments.js` so it is a recorded decision rather than a thing somebody discovers.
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
 * Markup-sink calls whose arguments mention a learner value.
 *
 * A DIRECT-FLOW CHECK, AND ITS REACH IS STATED RATHER THAN OVERSOLD. It sees a learner value
 * handed to a sink; it would not see one first assigned to a local and then handed over. The
 * closed-set case below is what carries the guarantee, and this is the cheap check that fails
 * first and most legibly when somebody writes the obvious violation.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]} One description per violation.
 */
export function directLearnerTextIntoMarkup(code) {
  return sinkCalls(code)
    .filter(({ args }) => LEARNER_VALUE_TOKENS.some((token) => args.includes(token)))
    .map(({ sink, args }) => `${sink}(${args.trim()})`);
}

/**
 * Every shape in which a length clamp on the learner's answer could be written.
 *
 * THE SCAN THIS WIDGET OWES AND NO EARLIER ONE DOES. Trimming a learner's answer to make it fit
 * is forbidden outright: `STATE-016` forbids the shortening, `STATE-017` forbids the partial
 * write, `STATE-008` and `STATE-014` put measurement and refusal on the host, and `STATE-011`
 * forbids refusing what a store has room for. A trimmed answer is a CHANGED answer — the
 * learner is shown, and the report records, something they did not write, and nobody is told.
 *
 * FOUR SHAPES RATHER THAN A `slice` BAN, because `slice` alone is both too narrow and too
 * broad. Too narrow: `substring`, a `Math.min` over a length, and a `.length >` guard feeding a
 * cut are all the same defect. Too broad: `Array.prototype.slice` on a list of parts is not a
 * clamp on a string, so the pattern is anchored at a zero start, which is what a truncation
 * takes and what a general slice usually does not.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]}
 */
export function answerClamps(code) {
  const found = [];
  if (/\.slice\s*\(\s*0\s*,/.test(code)) found.push('slice(0,');
  if (/\.substring\s*\(\s*0\s*,/.test(code)) found.push('substring(0,');
  if (/\.substr\s*\(/.test(code)) found.push('substr(');
  if (/Math\.(min|max)\s*\(/.test(code)) found.push('Math.min/Math.max');
  if (/\.length\s*[<>]=?\s*\w+\s*\?/.test(code)) found.push('length-guarded cut');
  return found;
}

describe('the compiler-independence disciplines', () => {
  it('uses no decorators anywhere in the element source', () => {
    expect(sourceDisciplines(CODE)).not.toContain('decorator');
    expect(sourceDisciplines(STATE_CODE)).not.toContain('decorator');
  });

  it('declares its reactive properties the plain way', () => {
    // "No decorators" is also true of a class with no reactive properties at all, which is not
    // what is being claimed. The list is written out rather than counted, because its two halves
    // mean different things and a count would let one turn into the other. The first group is
    // HOST-SUPPLIED and arrives as properties under LIFECYCLE-023 and A11Y-002; the second is
    // THIS WIDGET'S OWN and is marked as state precisely so a page cannot assign it — a page
    // that could set `recorded` could put words in a learner's mouth on a surface that says
    // those words were recorded.
    expect(CODE).toContain('static properties');
    // The host inputs are declared once, by the base, and arrive here through Lit's merged
    // table (`elementProperties`); `observedAttributes` is what finalizes the class.
    void widget.WidgetClass.observedAttributes;
    expect([...widget.WidgetClass.elementProperties.keys()].sort()).toEqual([
      'config',
      'contentInstanceId',
      'contentLanguage',
      'contrast',
      'needsAnswer',
      'recorded',
      'reducedMotion',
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
    expect(`recorded: ${declared.recorded?.state}`).toBe('recorded: true');
    expect(`needsAnswer: ${declared.needsAnswer?.state}`).toBe('needsAnswer: true');
  });

  it('keeps the restore bookkeeping OUT of the reactive surface', () => {
    // The restore bookkeeping and the "has the learner typed" fact are the widget core's now:
    // the core drops a restore that lands after an action, so the element keeps neither. This
    // widget's own reactive surface stays the two it renders from, and the field's text stays
    // in the control, where a re-render has nothing to overwrite.
    void widget.WidgetClass.observedAttributes;
    const own = Object.keys(widget.WidgetClass.properties ?? {}).sort();
    expect(own).toEqual(['needsAnswer', 'recorded']);
    for (const name of ['restore', 'fieldTouched', 'calls', 'draft']) {
      expect(own).not.toContain(name);
      expect(CODE).not.toContain(`this.${name} =`);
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
  it('uses no banned insertion form and no code-from-string form', () => {
    expect(bannedForms(CODE)).toEqual([]);
    expect(bannedForms(STATE_CODE)).toEqual([]);
  });

  it('reads no preference and no language from its own environment (A11Y-010, A11Y-012)', () => {
    expect(environmentReads(CODE)).toEqual([]);
    expect(environmentReads(STATE_CODE)).toEqual([]);
  });

  it('accepts both preferences as pushed properties instead, which is the complement', () => {
    // "Reads no preference" is also true of a widget that ignores preferences entirely, which is
    // a different defect with the same passing scan: a learner who asked their platform for
    // higher contrast and got the ordinary rendering while every layer above reported the
    // preference as delivered.
    // The base declares both as properties and puts them on the root as classes; this module
    // adds the preference stylesheet that those classes switch.
    void widget.WidgetClass.observedAttributes;
    expect(widget.WidgetClass.elementProperties.has('reducedMotion')).toBe(true);
    expect(widget.WidgetClass.elementProperties.has('contrast')).toBe(true);
    expect(CODE).toContain('preferenceStyleSheet');
  });

  it('moves focus nowhere on its own initiative', () => {
    // The control is a native text input, so focus is the platform's entirely. A widget that
    // moved focus on restore would take the caret out from under a learner mid-word, and on this
    // widget the restore runs on a timer that can land while they are typing.
    expect(sourceDisciplines(CODE)).not.toContain('focus-move');
  });

  it('does not debounce or coalesce, either the announcement or the write', () => {
    // TWO RULES SHARING ONE SCAN, WHICH IS WORTH NAMING BECAUSE ONLY THE FIRST IS THE ANALOG'S.
    // The bounded announcement queue is the HOST's (A11Y-007 targets the host). The write path
    // is this widget's own: `onInput` persists on every keystroke and argues against debouncing
    // that, because a debounce window is a window in which the learner's most recent words are
    // not saved — the host's cost paid with the learner's work.
    expect(sourceDisciplines(CODE)).not.toContain('announcement-debounce');
  });

  it('selects no plural form by comparing a count to one', () => {
    expect(sourceDisciplines(CODE)).toEqual([]);
    expect(sourceDisciplines(STATE_CODE)).toEqual([]);
  });

  it('emits no scored result, which is this widget’s whole telemetry claim', () => {
    // Scanned here as well as in `test/adapter-projection.test.js` because the two catch
    // different things: that one proves nothing scored reaches the adapter, and this proves the
    // string is not in the module at all, including on a branch no test drove. Run on `CODE`:
    // the phrase appears twice in the prose, in the docstring that argues at length for its
    // absence.
    expect(CODE).not.toContain('result.scored');
    expect(SOURCE).toContain('result.scored');
  });
});

describe('no learner value reaches a markup sink — the structural half', () => {
  // ADDITION 1. `test/browser/learner-text.test.js` proves the DOM over a corpus; this proves
  // the SOURCE, and neither replaces the other. See this file's header for why both are kept.

  it('hands no learner value to a markup sink, directly', () => {
    expect(directLearnerTextIntoMarkup(CODE)).toEqual([]);
  });

  it('keeps the markup path a closed set of one author-fed call', () => {
    // THE CHECK THAT CARRIES THE GUARANTEE. The direct-flow scan above cannot see a learner
    // value assigned to a local first. This one does not need to: every markup sink in the
    // module is reached from ONE expression, that expression sits inside `renderPrompt`, and
    // `renderPrompt` has exactly one caller which hands it the AUTHOR's configured prompt. No
    // local aliasing anywhere else can reach a sink, because there is no other sink to reach.
    //
    // Since the widget core the one sink is `@webnubs/markdown-dom`'s `block`, memoised by
    // `this.memo`; it replaced the `parseBlock` + `renderMarkdown` pair of the Lit renderer. It
    // takes a local named `source`, and `source` is derived in one place, from the prompt.
    const calls = sinkCalls(CODE);
    expect(calls.map(({ sink }) => sink)).toEqual(['block']);
    expect(calls[0].args.trim().startsWith('source,')).toBe(true);
    expect(LEARNER_VALUE_TOKENS.some((token) => calls[0].args.includes(token))).toBe(false);

    // The whole chain from the author's configuration to the sink is pinned, not just its end.
    // (a) `prompt` is bound once, to the configured prompt and nothing else;
    expect(CODE.match(/const prompt = [^;]*;/g)).toEqual([
      "const prompt = readOwn(this.config, 'prompt');",
    ]);
    // (b) `source` is bound once, to that and nothing else;
    expect(CODE.match(/const source = [^;]*;/g)).toEqual([
      "const source = typeof prompt === 'string' ? prompt : '';",
    ]);
    // (c) NO OTHER BINDING OF EITHER NAME, IN ANY SYNTAX, IS PINNED BY COUNTING TOKENS rather than
    // by listing binding forms: any new binding (destructuring, a destructured or defaulted
    // parameter, a loop variable, a rename) adds a token and fails here.
    // `source` appears exactly 3 times: its declaration, the `this.memo` argument, and the
    // `block` argument.
    expect(CODE.match(/\bsource\b/g)).toHaveLength(3);
    // `prompt` appears exactly 9 times: `const prompt`, the `'prompt'` key read from the
    // configuration, the two uses in the `source` line (`typeof prompt`, `? prompt`), the
    // template's `class="prompt"` and `part="prompt"`, the `this.memo('prompt', ...)` key, and
    // the two in the widget's own rule that a prompt is present (`'prompt'`, `'/prompt'`), which
    // reads the configuration and feeds no sink.
    expect(CODE.match(/\bprompt\b/g)).toHaveLength(9);
    // The sink cannot be aliased: it is imported by this exact line and never renamed.
    expect(CODE.match(/^import .*@webnubs\/markdown-dom.*$/gm)).toEqual([
      "import { block, httpsOnly } from '@webnubs/markdown-dom';",
    ]);
    expect(CODE).not.toMatch(/\b(?:block|inline)\s+as\b/);
    // (d) THE RENDERER ITSELF IS PINNED BY COUNTING TOKENS, so it cannot be reached by a route that
    // never writes `block(` or a one-line import (a namespace import with a computed member, a
    // dynamic `import()`, a re-export through another file, a computed key).
    // `block` appears exactly 2 times in index.js: the import specifier and the one call.
    expect(CODE.match(/\bblock\b/g)).toHaveLength(2);
    // `markdown` appears exactly once: in the `@webnubs/markdown-dom` import specifier.
    expect(CODE.match(/markdown/g)).toHaveLength(1);
    // `import` appears exactly 9 times: the nine import lines at the top (lit, markdown-dom,
    // widget-base, widget-base/lit, widget-base/ui, widget-base/state, en.json, state.js,
    // styles.css?inline). A dynamic `import(` or a tenth import adds one.
    expect(CODE.match(/\bimport\b/g)).toHaveLength(9);
    // The one JavaScript file this module imports carries no route to the renderer: it does not
    // name Markdown. (The stylesheet is a plain CSS file, which cannot carry one.)
    expect(STATE_CODE).not.toContain('markdown');
  });

  it('keeps the state codec out of the markup tier entirely', () => {
    // The record holds a learner's prose, so `state.js` is the second file where a "preview"
    // could be written. Its one import is the shared record helpers, pinned here as the exact
    // line, and no sink is named in it.
    expect(STATE_CODE.match(/^import [\s\S]*?;$/gm)).toEqual([
      "import { decodeStateRecord, encodeStateRecord, readOwn } from '@webnubs/widget-base/state';",
    ]);
    expect(STATE_CODE.match(/\bimport\b/g)).toHaveLength(1);
    expect(sinkCalls(STATE_CODE)).toEqual([]);
    for (const sink of MARKUP_SINKS) expect(STATE_CODE).not.toContain(sink);
  });
});

describe('no clamp on the learner’s answer — the file it would be written in', () => {
  // ADDITION 2. `STATE-016` forbids the shortening and `STATE-014` puts refusal on the host.
  // This is the scan that fails when somebody who has just read about the 4096-byte budget
  // decides to be helpful.

  it('carries no clamp in the state codec', () => {
    expect(answerClamps(STATE_CODE)).toEqual([]);
  });

  it('carries no clamp in the element', () => {
    expect(answerClamps(CODE)).toEqual([]);
  });

  it('does not measure its own state anywhere, which is the step before the clamp', () => {
    // A widget that could count its own bytes is a widget one line from cutting them. Neither
    // file names the encoder, the budget constant, or the shared measurement helper.
    for (const measure of [
      'TextEncoder',
      'measureStateBytes',
      'STATE_BUDGET_BYTES',
      'byteLength',
    ]) {
      expect(CODE, measure).not.toContain(measure);
      expect(STATE_CODE, measure).not.toContain(measure);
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
    // of a thousand-line file — a mis-anchored regex is the usual way. So the violation is
    // manufactured by damaging the actual module this package ships.
    //
    // THE DAMAGE IS DONE TO THE COMMENT-STRIPPED SOURCE, which is not fastidiousness: the header
    // names several of these literals in prose BEFORE any declaration, and damaging the raw text
    // would damage a comment the scan then strips — after which this case would assert that a
    // clean module is clean.
    const anchor = '<form class="entry" part="entry"';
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
    expect(bannedForms('const evaluateAnswer = (a) => a.trim();')).toEqual([]);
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
    expect(sourceDisciplines('this.renderRoot.querySelector("input").focus();')).toEqual([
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
      ['\n  @state()\n  recorded;\n', 'decorator'],
      ["\nstatic shadowRootOptions = {mode: 'closed'};\n", 'shadow-root-override'],
      ['\nthis.querySelector("input").focus();\n', 'focus-move'],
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
    expect(sourceDisciplines('if (total === 1) return one;')).toEqual([]);
    expect(sourceDisciplines('const focusable = input;')).toEqual([]);
  });

  it('reports a learner value handed to a markup sink, in each shape it would be written', () => {
    // THE SCAN SCANNING SOMETHING WRONG. Three shapes, because they fail differently: the nested
    // call the parenthesis balancing exists for, a bare directive, and the read off the live
    // control.
    const nested = 'renderPrompt() { return renderMarkdown(parseBlock(this.recorded), {}); }';
    const directive = 'render() { return html`<p>${unsafeHTML(this.recorded)}</p>`; }';
    const fromControl = 'render() { return renderMarkdown(parseInline(field.value)); }';

    // Sorted on both sides. The scan walks the SINK LIST and not the source, so its output order
    // is `MARKUP_SINKS`' order rather than the order the calls appear in.
    expect(directLearnerTextIntoMarkup(nested).sort()).toEqual(
      ['renderMarkdown(parseBlock(this.recorded), {})', 'parseBlock(this.recorded)'].sort(),
    );
    expect(directLearnerTextIntoMarkup(directive)).toEqual(['unsafeHTML(this.recorded)']);
    expect(directLearnerTextIntoMarkup(fromControl)).toHaveLength(2);

    // And it does NOT report the real shape, which is what makes a clean result meaningful
    // rather than merely empty.
    expect(
      directLearnerTextIntoMarkup('renderMarkdown(parseBlock(source), { urlPolicy: p })'),
    ).toEqual([]);
  });

  it('injects a learner-fed sink into the REAL element source and reports it there', () => {
    // The fragment cases above are five lines each. This is the same violation at the bottom of
    // the module that ships, which is where a real one would be written.
    const damaged = `${CODE}\nrenderAnswer() { return renderMarkdown(parseBlock(this.recorded)); }\n`;
    expect(damaged).not.toBe(CODE);
    expect(directLearnerTextIntoMarkup(damaged).sort()).toEqual(
      ['renderMarkdown(parseBlock(this.recorded))', 'parseBlock(this.recorded)'].sort(),
    );
    // …and the closed-set check goes red on the same damage, which is the half that carries the
    // guarantee.
    expect(sinkCalls(damaged).length).toBeGreaterThan(sinkCalls(CODE).length);
  });

  it('reports each clamp shape, and injects one into the REAL state codec', () => {
    // Each fragment is the shape the violation would really take in this codec rather than a
    // token that merely matches.
    expect(answerClamps('return answer.slice(0, 4096);')).toEqual(['slice(0,']);
    expect(answerClamps('return answer.substring(0, limit);')).toEqual(['substring(0,']);
    expect(answerClamps('return answer.substr(0, limit);')).toEqual(['substr(']);
    expect(answerClamps('const room = Math.min(answer.length, budget);')).toEqual([
      'Math.min/Math.max',
    ]);
    expect(answerClamps('const a = value.length > budget ? cut(value) : value;')).toEqual([
      'length-guarded cut',
    ]);

    // And over the real bytes, at the position a clamp would actually be added: inside the
    // encoder, at the bottom of the file.
    const damaged = `${STATE_CODE}\nfunction fit(a) { return a.slice(0, 4096); }\n`;
    expect(damaged).not.toBe(STATE_CODE);
    expect(answerClamps(damaged)).toEqual(['slice(0,']);
  });

  it('does not report the slices this repository genuinely writes', () => {
    // The checker must DISTINGUISH. `tag.split('-')[0]` is not a slice at all; a slice with a
    // non-zero start is a window rather than a truncation; and `Array.prototype.slice` copying a
    // list is neither. A rule that called any of these a clamp is a rule the next reader deletes
    // along with the five cases that do work.
    expect(answerClamps("const primary = tag.split('-')[0];")).toEqual([]);
    expect(answerClamps('const rest = items.slice(1);')).toEqual([]);
    expect(answerClamps('const tail = text.slice(from, at - 1);')).toEqual([]);
    expect(answerClamps('const copy = [...list];')).toEqual([]);
  });

  it('reports a judgement injected into the REAL learner catalog, and only that key', () => {
    // The catalog is small enough that a fragment test would prove nothing about it, so the
    // manufacture damages the shipped document. Each phrase is one this widget could plausibly
    // grow the day somebody decides a short-answer field should grade itself — which is the one
    // thing this widget exists not to do.
    for (const [key, value] of [
      ['shortAnswer.announce.recorded', 'That was the correct answer.'],
      ['shortAnswer.error.body', 'You scored 0 for this question.'],
      ['shortAnswer.recorded.heading', 'Well done'],
      ['shortAnswer.needsAnswer', 'That answer is wrong. Try again.'],
    ]) {
      const damaged = { ...CATALOG, [key]: value };
      expect(damaged[key]).not.toBe(CATALOG[key]);
      expect(judgementWords(damaged)).toEqual([key]);
    }
  });

  it('does not report the administrator-facing “check the content” the real catalog carries', () => {
    // The Rating's copy pins the false positive its own catalog produced — "Ask whoever
    // published this content to correct it." This catalog's equivalent sentence is phrased
    // differently and does not trip the narrowed rule; both are kept, because the narrowing is
    // what has to survive a copy into a fourth package and the literal that motivated it is the
    // evidence.
    expect(judgementWords({ k: 'Ask whoever published this content to correct it.' })).toEqual([]);
    expect(judgementWords({ k: CATALOG['shortAnswer.error.body'] })).toEqual([]);
    // …and the judging forms it must still catch, so the narrowing narrowed the rule rather
    // than disabling it.
    expect(judgementWords({ k: 'You picked the correct answer.' })).toEqual(['k']);
    expect(judgementWords({ k: 'You answered incorrectly.' })).toEqual(['k']);
  });

  it('is not defeated by writing the violation inside a comment', () => {
    // The stripper must not become a licence to hide one. Both directions are pinned: the prose
    // is exempt, and the same text in code is caught.
    expect(bannedForms(stripComments('// never innerHTML here\nconst a = 1;'))).toEqual([]);
    expect(bannedForms(stripComments('const a = 1;\nel.innerHTML = b;'))).toEqual(['innerHTML']);
    expect(answerClamps(stripComments('// never answer.slice(0, 4096)\nconst a = 1;'))).toEqual([]);
    expect(answerClamps(stripComments('const a = answer.slice(0, 4096);'))).toEqual(['slice(0,']);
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
   * author's content, or through a text binding of the learner's own answer. A string that is
   * not in a catalog is a string a translator cannot reach, invisible to them and to any tooling
   * that counts coverage.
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
    expect([...CODE.matchAll(/\$\{[\s\S]*?\}/g)].length).toBeGreaterThan(0);
  });

  it('leaves no bare text outside an interpolation', () => {
    expect(templateText(CODE)).toEqual([]);
  });

  it('reports bare text when there is some — proven, not assumed', () => {
    expect(templateText('html`<label>Type your answer here</label>`')).toEqual([
      'Type your answer here',
    ]);
  });

  it('does not mistake a resolver call for a literal', () => {
    expect(templateText('html`<p>${resolveText(lang, "shortAnswer.error.body")}</p>`')).toEqual([]);
  });

  it('reads past a nested template rather than stopping at its backtick', () => {
    const found = templateText('html`<p>${flag ? html`<b>${x}</b>` : nothing}</p>Submit answer`');
    expect(found).toContain('Submit answer');
  });

  it('does not report the punctuation of an interpolation carrying an object literal', () => {
    expect(templateText('html`<p>${t(lang, "k", { values: { n: 1 } })}</p>`')).toEqual([]);
  });
});

/**
 * Every learner-facing string in a catalog that judges the learner's answer, by key.
 *
 * NARROWED AFTER A MEASURED FALSE POSITIVE, WHICH IS WHY IT IS A FUNCTION WITH ITS OWN CASES
 * RATHER THAN AN INLINE REGULAR EXPRESSION. The first version matched a bare
 * `correct` and fired on the Rating's "Ask whoever published this content to correct it." That
 * is an instruction to an administrator about the CONTENT, not a verdict on a learner's answer,
 * and a checker that calls it a violation is a checker whose next reader deletes it along with
 * the four cases that do work. `correct` is therefore matched only in the phrases that judge.
 *
 * THE RULE MATTERS MORE ON THIS WIDGET THAN ON ANY OTHER, which is why it is transcribed rather
 * than dropped as boilerplate. The Rating has no correct point; this widget has one it CANNOT
 * KNOW. A string here that praised or corrected an answer would be the widget asserting in
 * words a judgement it has no means of making — worse than the Rating's case, where the
 * judgement merely does not exist.
 *
 * @param {Record<string, string>} catalog
 * @returns {string[]}
 */
export function judgementWords(catalog) {
  const patterns = [
    /\bcorrect (?:answer|choice|option|response)\b/i,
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
  // The module no longer exports a resolver of its own: the base resolves through the catalog
  // it is given. This is that resolver over this catalog, built with the prefix THIS WIDGET
  // declares and called with unprefixed keys, so a wrong `catalogPrefix` fails these cases.
  const PREFIX = widget.WidgetClass.catalogPrefix;
  const resolveBase = createTextResolver({
    catalogs: { en: CATALOG },
    prefix: PREFIX,
    defaultLocale: 'en',
  });
  const resolveText = (language, key, options) =>
    resolveBase(language, key.startsWith(PREFIX) ? key.slice(PREFIX.length) : key, options);
  const keys = () => Object.keys(CATALOG).filter((key) => !key.startsWith('//'));

  it('carries exactly the keys this widget asks for, in both directions', () => {
    // BOTH DIRECTIONS, and the second is the half nobody checks: a stale key is a string a
    // translator is asked to translate for a surface that no longer exists.
    //
    // NO PLURAL STEM NORMALISATION IS APPLIED HERE, WHERE THE RATING'S COPY NEEDS ONE. Nothing
    // in this catalog is counted, so no key carries a category suffix and the two sides are
    // spelled identically.
    //
    // This module asks for its keys without the prefix (`this.text('field.label')`); the base
    // asks for the error notice and the two console lines itself, so those are named here. The
    // empty notice is not: this widget declares no empty rule, so the base never asks for it.
    const BASE_KEYS = [
      'error.heading',
      'error.body',
      'diagnostic.discarded',
      'diagnostic.notSaved',
    ];
    const own = [...CODE.matchAll(/this\.text\(\s*'([A-Za-z.]+)'/g)].map((m) => m[1]);
    expect(own.length).toBeGreaterThan(0);
    const asked = new Set([...own, ...BASE_KEYS].map((key) => `shortAnswer.${key}`));
    expect([...asked].sort()).toEqual(keys().sort());
  });

  it('is longer than the Rating’s, and the length is the widget', () => {
    // On a rating scale almost everything a learner reads is the AUTHOR'S. Here the author
    // supplies ONE string, the question, and everything else on screen is frame: the field's
    // name, the button, the refusal, the heading over the recorded answer. Asserted as a SET so
    // an eighth surface has to be a decision rather than an accident.
    expect(keys().sort()).toEqual(
      [
        'shortAnswer.announce.recorded',
        'shortAnswer.diagnostic.discarded',
        'shortAnswer.diagnostic.notSaved',
        'shortAnswer.error.body',
        'shortAnswer.error.heading',
        'shortAnswer.field.label',
        'shortAnswer.needsAnswer',
        'shortAnswer.recorded.heading',
        'shortAnswer.submit.label',
      ].sort(),
    );
  });

  it('names no correctness, score or praise anywhere a learner reads', () => {
    expect(judgementWords(CATALOG)).toEqual([]);
  });

  it('interpolates the learner’s own text into no catalog string at all', () => {
    // THE CATALOG COUNTERPART OF THIS WIDGET'S CENTRAL PROHIBITION. A translated sentence with
    // the learner's answer inside it is the widget composing prose around the one string on the
    // page whose contents it did not choose — and the composed sentence would then have to be
    // rendered somewhere, which is a second surface for the markup question to be answered
    // wrongly on. No catalog value on a surface a learner reads carries a placeholder at all.
    // The two console lines are the one exception, and their placeholders are the base's own
    // `{reason}` and `{code}`: operator text, never learner text.
    for (const [key, value] of Object.entries(CATALOG)) {
      if (key.startsWith('//')) continue;
      if (key.startsWith('shortAnswer.diagnostic.')) {
        const placeholders = String(value).match(/\{[a-zA-Z]+\}/g) ?? [];
        expect(placeholders, key).toHaveLength(1);
        expect(['{reason}', '{code}']).toContain(placeholders[0]);
        continue;
      }
      expect(String(value), key).not.toMatch(/\{[a-zA-Z]+\}/);
    }
  });

  it('resolves a key that is present, and a regional tag against its language', () => {
    expect(resolveText('en', 'shortAnswer.error.heading')).toBe(
      'This question could not be loaded',
    );
    expect(resolveText('en-GB', 'shortAnswer.error.heading')).toBe(
      'This question could not be loaded',
    );
  });

  it('renders a missing key verbatim, never blank and never in another language', () => {
    // FORM-031 tier three and FORM-033 together. `cy` is a language this bundle ships no catalog
    // for, so an English string reaching a Welsh session would be the failure that looks
    // FINISHED — the one nobody reports.
    expect(resolveText('en', 'shortAnswer.nothing.here')).toBe('shortAnswer.nothing.here');
    expect(resolveText('cy', 'shortAnswer.error.heading')).toBe('shortAnswer.error.heading');
  });

  it('resolves nothing through the prototype chain', () => {
    for (const key of ['toString', 'constructor', 'valueOf', '__proto__', 'hasOwnProperty']) {
      // A missing key renders as the key in full, namespace included.
      expect(resolveText('en', key)).toBe(`${PREFIX}${key}`);
      expect(resolveText(key, 'shortAnswer.error.heading')).toBe('shortAnswer.error.heading');
    }
  });

  it('keeps the plural branch working even though nothing in this catalog uses it', () => {
    // The unreached-branch decision, asserted rather than described. `resolveText` is a published
    // export whose contract four widgets share; a copy that silently ignored a `count` would be a
    // different function under the same name, and the caller that found out would be a host.
    expect(resolveText('en', 'shortAnswer.example', { count: 2, values: { n: 2 } })).toBe(
      'shortAnswer.example',
    );
    expect(resolveText('en', 'shortAnswer.error.heading', { count: 1 })).toBe(
      'This question could not be loaded',
    );
  });

  it('does not throw on an unusable language tag', () => {
    expect(resolveText('not a tag!!', 'shortAnswer.error.heading', { count: 1 })).toBe(
      'shortAnswer.error.heading',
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
    const published = declaration.cssParts.map((part) => part.name).sort();
    // The three notice parts are the base's, drawn for the error notice.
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
    // That manifest declared no events while the element had dispatched `webnubs-state-discarded`
    // since its state codec landed. This widget's manifest carried the same "declares no events"
    // paragraph, correctly, until this plan added the codec — and was updated in the SAME commit
    // that added the dispatch, which is the whole point of transcribing the assertion here
    // rather than the finding.
    //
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
    const damaged = `${CODE}\nthis.dispatchEvent(new CustomEvent('webnubs-answer-submitted'));\n`;
    expect(dispatchedEventNames(damaged)).toEqual([
      'webnubs-answer-submitted',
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
    // ── THE CLOSED-SET SENTENCE IS PARSED, NOT THE WHOLE DESCRIPTION SCANNED, AND THE
    //    DIFFERENCE IS A FAILURE THIS CASE PRODUCED ON ITS FIRST RUN ──
    //
    // The first version asserted the description did not CONTAIN `unknown-point`, reasoning that
    // copying the Rating's manifest wholesale would have brought its fourth reason along. It went
    // red against the correct manifest: the description names `unknown-point` and
    // `unknown-option` precisely in order to say they are the siblings' and not this widget's,
    // and to explain why. That is the repository's recurring shape — a raw-text scan matching the
    // argument for the absence it is scanning for — arriving somewhere the comment stripper
    // cannot help, because a manifest description is prose all the way down.
    //
    // So the subject is the ENUMERATION rather than the prose around it, and the enumeration is
    // compared against the reasons read off the source: every `reason: '…'` literal in this
    // widget's `state.js` (its own, `compressed`) and in the shared `decodeStateRecord` it
    // decodes through (`unknown-version`, `uninterpretable`). A reason added to either now fails
    // here rather than being quietly undescribed.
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

    expect(STATE_CODE).toContain('decodeStateRecord(value, STATE_VERSION, decodePayload)');
    const ownReasons = reasonLiterals(STATE_CODE);
    const sharedReasons = reasonLiterals(SHARED_DECODER_CODE);
    expect(ownReasons).toEqual(['compressed']);
    expect(sharedReasons).toEqual(['uninterpretable', 'unknown-version']);
    const codecReasons = [...ownReasons, ...sharedReasons].sort();

    expect(described).toEqual(codecReasons);
  });

  it('would notice a fourth reason added to the codec and left undescribed', () => {
    // Anti-vacuity for the pair above. Both extractors return arrays, and two extractors that
    // both returned nothing would agree forever. Each is damaged separately, so a failure names
    // which side stopped working.
    const damagedCodec = `${STATE_CODE}\nconst gone = { discarded: true, reason: 'unknown-point' };\n`;
    expect(damagedCodec).not.toBe(STATE_CODE);
    expect(reasonLiterals(damagedCodec)).toEqual(['compressed', 'unknown-point']);
    expect(reasonLiterals('const x = 1;')).toEqual([]);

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
