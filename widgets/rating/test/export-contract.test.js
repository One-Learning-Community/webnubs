// The module contract a host checks before it registers anything, plus the disciplines that
// are invisible at review time: no display literal, no decorator, no banned insertion form,
// no preference query, and no manifest that describes a module other than this one.
//
// THE CONTRACT IS CHECKED WITH THE HOST'S OWN FUNCTION, not with a restatement of it.
// `checkExportContract` is what `packages/conformance/src/host/register.js` runs against a
// resolved module, and a test that re-derived its rules would be asserting agreement between
// two copies rather than conformance to one. That import also means this file goes red the
// day the host tightens the contract, which is the day it should.
//
// IT IS IMPORTED BY RELATIVE PATH RATHER THAN BY SPECIFIER, on the precedent
// `widgets/mcq/test/export-contract.test.js` and `widgets/flashcard/test/export-contract.test.js`
// both set and for the identical reason: `packages/conformance/package.json` publishes no
// `./host/register` entry. The module is identical either way, and this is a test-only edge —
// nothing in `src/` imports the conformance suite, and `files` in this package's manifest does
// not ship `test`.
//
// WHY A NODE TEST CAN LOAD A LIT ELEMENT AT ALL: this file imports the module and reads its
// exports. It never constructs the element and never renders — `WidgetClass` is a class object
// here and nothing more, which is exactly the reading an administrator does at install time.
// Mounting is the browser project's job, and `test/browser/` is where it happens.
//
// ANTI-VACUITY IS NOT OPTIONAL. Every source-level assertion below has the form "the scan
// found nothing", which is the sentence a scanner that never finds anything satisfies
// forever. Each scan is therefore run against a manufactured violation and asserted to report
// it.
//
// ── WHAT THIS FILE HAS THAT ITS ANALOGS DO NOT, EACH MARKED WHERE IT APPEARS ──
//
// 1. A PREFERENCE-READING SCAN (`A11Y-011`, `A11Y-012`). The Flashcard's copy checks this in
//    its stylesheet test only. This widget's element is where a preference would arrive if it
//    arrived at all — both preferences are pushed properties applied as classes on the root by
//    `preferenceClasses(this)` — so the element is the honest subject as well as the sheet.
// 2. AN EVENT-DECLARATION AGREEMENT CHECK, IN BOTH DIRECTIONS. This one was written because
//    it found something: at the time this file was added, `custom-elements.json` declared NO
//    events and argued the absence from "this widget has no state codec yet", while
//    `src/index.js` had dispatched `webnubs-state-discarded` since the state codec was added. The manifest
//    is emitted into `dist/` and hashed into the same install manifest as the module, so a
//    registry publishes it as fact. It was fixed in the same change that added this file;
//    the assertion is what stops it recurring.
// 3. NO `focus()` ASSERTION, AND THE ABSENCE IS ARGUED RATHER THAN FORGOTTEN. The Flashcard
//    asserts exactly one `.focus()` call site because it has one. This widget has none: the
//    points are native radio inputs, so the platform owns focus entirely and `FOCUS-001` is
//    satisfied by `HTMLElement.prototype.focus`, which a Node test with no DOM cannot see on
//    the class at all. What IS asserted is the property that matters and is visible here —
//    that the module moves focus nowhere on its own initiative.
//
// THE STRIPPER IS NOT A STYLE CHOICE ON THIS FILE, IT IS LOAD-BEARING, AND IT IS MEASURED.
// Counted over `src/index.js` while this file was written: `customElements.define` appears
// once in the raw text and zero times in the comment-stripped text; `import(` once and zero;
// `role=` twice and zero; `result.scored` three times and zero. Four of the scans below would
// have reported a false violation on their first run. See `./strip-comments.js`.

import { readFileSync } from 'node:fs';
import { STATE_DISCARDED_EVENT } from '@webnubs/widget-base/state';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NOTICE_PARTS } from '@webnubs/widget-base/core';
import { createTextResolver } from '@webnubs/widget-base/text';
import { checkExportContract } from '../../../packages/conformance/src/host/register.js';
import * as widget from '../src/index.js';

import { stripComments } from './strip-comments.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');
const SOURCE = readFileSync(join(SRC, 'index.js'), 'utf8');

/** The comment-stripped element source. EVERY source-level scan below reads this, never `SOURCE`. */
const CODE = stripComments(SOURCE);
const STATE_SOURCE = stripComments(readFileSync(join(SRC, 'state.js'), 'utf8'));

const CATALOG = JSON.parse(readFileSync(join(SRC, 'messages/en.json'), 'utf8'));
const MANIFEST = JSON.parse(readFileSync(resolve(HERE, '../custom-elements.json'), 'utf8'));

/**
 * The services a widget may declare, and therefore may call (CHANNEL-008).
 *
 * Four rather than six. The other two members of the closed service surface are
 * host-initiated — preferences are pushed to a widget, and `focus()` is mandatory under
 * FOCUS-001 — so neither is declinable by a widget or refusable by a host.
 */
const DECLARABLE = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** A pinned URL, only ever used as the diagnostic string the host puts in its refusals. */
const PINNED = 'https://cdn.webnubs.invalid/widget-rating/1.0.0/webnubs-widget-rating.js';

describe('export contract — the exports MODULE-011 and CHANNEL-007 require', () => {
  it('exports a WidgetClass that is a constructor', () => {
    expect(typeof widget.WidgetClass).toBe('function');
    expect(Object.getPrototypeOf(widget.WidgetClass)).not.toBe(null);
  });

  it('exports the suggested tag name as a plain string constant, not a computed one', () => {
    // A name that could differ between two reads would be a name an administrator approves at
    // install time and a host registers as something else.
    //
    // NOT ASSERTED THROUGH `Object.getOwnPropertyDescriptor`, AND THE REASON IS A FAILURE THIS
    // CASE PRODUCED ON ITS FIRST RUN. A module namespace object exposes EVERY live binding as
    // an accessor — `descriptor.get` is a function for `WidgetClass` and `capabilities` too —
    // so "has no getter" is false of every correctly written ES module and the check would
    // have been unpassable rather than strict. What is asserted instead is the property that
    // actually matters and is visible from here: the value is a primitive string, two reads
    // agree, and the source declares it as a `const` rather than deriving it.
    expect(widget.suggestedTagName).toBe('webnubs-rating');
    expect(typeof widget.suggestedTagName).toBe('string');
    expect(widget.suggestedTagName).toBe(widget.suggestedTagName);
    expect(CODE).toMatch(/export const suggestedTagName = 'webnubs-rating';/);
  });

  it('satisfies the host’s own export-contract check', () => {
    // The whole contract in one call, run by the function the host runs. It returns the
    // suggested name and throws rather than returning a sentinel, because MODULE-014 requires
    // a host to REJECT a malformed distribution by name rather than invent a tag name and
    // carry on.
    expect(checkExportContract(widget, PINNED)).toBe('webnubs-rating');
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
    // ON `CODE`, AND THIS IS THE CASE THAT PROVES WHY. `customElements.define` appears once in
    // the raw source — inside the header paragraph that explains the module does not call it.
    expect(CODE).not.toContain('customElements.define');
    expect(SOURCE).toContain('customElements.define');
  });

  it('exports exactly the three names, so nothing internal leaked into the surface', () => {
    expect(Object.keys(widget).sort()).toEqual(['WidgetClass', 'capabilities', 'suggestedTagName']);
  });
});

describe('the host’s check discriminates, so passing it means something', () => {
  // Every case below is a module the host must REFUSE. Without them, "the real module passes"
  // is equally consistent with a check that accepts anything at all.

  it('refuses a module with no WidgetClass', () => {
    expect(() => checkExportContract({ suggestedTagName: 'acme-rating' }, PINNED)).toThrow(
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
      checkExportContract({ WidgetClass: class {}, suggestedTagName: 'rating' }, PINNED),
    ).toThrow(/INVALID_SUGGESTED_TAG_NAME|valid custom/);
  });

  it('refuses a name that would only pass after trimming', () => {
    // MODULE-015: compared as written, with no trim, no normalise and no case fold. A host
    // that accepted ` webnubs-rating` would register a name the author did not write, and two
    // hosts trimming differently would disagree about identity.
    expect(() =>
      checkExportContract({ WidgetClass: class {}, suggestedTagName: ' webnubs-rating' }, PINNED),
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
    // The scale reads and writes the chosen point, records the response and the advancement,
    // and announces the selection. A declaration wider than the calls is a widget asking for
    // more privilege than it uses, which is the thing an install-time review exists to catch —
    // and it is a defect this widget shipped with and had to fix, for `announce`.
    expect([...widget.capabilities].sort()).toEqual([...DECLARABLE].sort());
    for (const name of DECLARABLE) expect(CODE).toContain(name);
  });

  it('is the SAME array the class carries, not an equal one', () => {
    // `toBe`, deliberately, and this is the assertion that makes the idiom real. Two arrays
    // that are equal today are two arrays that can diverge tomorrow, and the divergence is
    // silent: the administrator reads one and the host is granted the other.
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
  });

  it('removes a line comment and a block comment', () => {
    expect(stripComments('const a = 1; // shadowRootOptions\n')).not.toContain('shadowRootOptions');
    expect(stripComments('/* unsafeHTML is banned */\nconst a = 1;')).not.toContain('unsafeHTML');
    expect(stripComments('/* x */ const a = 1; // y').trim()).toBe('const a = 1;');
  });

  it('removes the four literals this module names in prose and does not carry in code', () => {
    // THE MEASUREMENT THE STRIPPER EXISTS FOR, kept as a case rather than as a claim in a
    // header. Each of these appears in `src/index.js` only because the module explains why it
    // does not do the thing. A scan over `SOURCE` would report four violations that are the
    // module's own argument.
    for (const named of ['customElements.define', 'import(', 'role=', 'result.scored']) {
      expect(SOURCE, `${named} should appear in the prose`).toContain(named);
      expect(CODE, `${named} should not appear in the code`).not.toContain(named);
    }
  });
});

/**
 * The five source-level disciplines whose violation is the PRESENCE of a construct, found by
 * name.
 *
 * WRITTEN AS ONE FUNCTION SO EACH OF THEM CAN BE PROVED CAPABLE OF FAILING. Each was originally
 * an inline regular expression inside its own case, which meant five scans of the form "found
 * nothing" with no manufactured violation behind any of them — five checkers nobody had
 * evidence about, in a file whose header says that is not allowed. Sharing one function is what
 * makes the anti-vacuity block able to run the SAME scan the assertions run, rather than a
 * second copy of the rule that agrees with it by construction.
 *
 *  - `decorator` — a decorator here would make this repository's `experimentalDecorators` and
 *    `useDefineForClassFields` settings a prerequisite for copying this file, which makes our
 *    toolchain a dependency of conformance. Anchored to the start of a line so a decorator in a
 *    template literal or an email address in prose cannot match.
 *  - `shadow-root-override` — axe-core cannot traverse a closed root at all (MODULE-020).
 *  - `focus-move` — F-11. This widget's points are native radio inputs, so focus belongs
 *    entirely to the platform and a widget-initiated move would take the cursor from a learner.
 *  - `announcement-debounce` — A11Y-007 targets the HOST, which owns the bounded queue. A
 *    widget-side debounce is a widget compensating for a service it may assume nothing about.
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
  if (/static state = \{[^}]*?\bread[:(]/.test(code)) resolved.add(STATE_DISCARDED_EVENT);
  return [...resolved].sort();
}

describe('the compiler-independence disciplines', () => {
  it('uses no decorators anywhere in the element source', () => {
    // A decorator here would make this repository's `experimentalDecorators` and
    // `useDefineForClassFields` settings a prerequisite for copying this file, which makes our
    // toolchain a dependency of conformance.
    expect(sourceDisciplines(CODE)).not.toContain('decorator');
  });

  it('declares its reactive properties the plain way', () => {
    // "No decorators" is also true of a class with no reactive properties at all, which is not
    // what is being claimed. The list is written out rather than counted, because its two
    // halves mean different things and a count would let one turn into the other. The first
    // group is HOST-SUPPLIED and arrives as properties under LIFECYCLE-023 and A11Y-002; the
    // second is THIS WIDGET'S OWN and is marked as state precisely so a page cannot assign it
    // — a page that could set `selectedId` could answer a survey on the learner's behalf, and
    // the recorded event would be indistinguishable from one the learner caused.
    expect(CODE).toContain('static properties');
    // The host inputs are declared once, by the base, and arrive here through Lit's merged
    // table (`elementProperties`); `observedAttributes` is what finalizes the class.
    void widget.WidgetClass.observedAttributes;
    expect([...widget.WidgetClass.elementProperties.keys()].sort()).toEqual([
      'config',
      'contentInstanceId',
      'contentLanguage',
      'contrast',
      'reducedMotion',
      'selectedId',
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
    expect(`selectedId: ${declared.selectedId?.state}`).toBe('selectedId: true');
  });

  it('does not shadow the base class’s own reactive property', () => {
    // `static properties` is an own static field, so declaring one here SHADOWS the base's.
    // Lit collects each class's own declaration while walking the prototype chain, so
    // `connection` survives — but that is a fact worth asserting rather than assuming, because
    // the failure would be a base-class property that silently stopped being reactive and a
    // refusal notice that stopped re-rendering when the connection resolved.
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
    // MODULE-020's open root is INHERITED from the base, which states it explicitly. axe-core
    // cannot traverse a closed root at all, so a closed one does not merely fail the automated
    // accessibility tier — it makes it impossible to run, and a requirement that cannot be
    // evaluated reports `cantTell` rather than a violation.
    expect(sourceDisciplines(CODE)).not.toContain('shadow-root-override');
    expect(widget.WidgetClass.shadowRootOptions.mode).toBe('open');
  });
});

/**
 * The banned forms, scanned as a function so the anti-vacuity block can run the same scan
 * against a manufactured violation rather than against a second copy of the rule.
 *
 * `document.write` AND THE TWO CODE-FROM-STRING FORMS ARE IN THIS LIST AND NOT THE ANALOG'S.
 * They belong to the same rule — a string becoming markup, or a string becoming a program —
 * and the module's own header names them, which is the only reason they are worth scanning
 * for and the exact reason the scan has to run on `CODE`.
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

  // `new Function` and `eval` are matched as CALLS rather than as words, so a comment-stripped
  // identifier like `evaluatePoint` cannot be reported. `eval` is anchored on a non-word
  // character to the left for the same reason.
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
 * as a pushed property, and each of them is a value the widget's own environment would answer
 * differently from the learner's — a rating scale inside an LMS frame that queried
 * `prefers-reduced-motion` would be reading the LMS's chrome, and one that read
 * `document.documentElement.lang` would be reading the LMS's language rather than the
 * content's.
 *
 * THIS IS THE FAILURE THAT WORKS PERFECTLY IN A MANUAL TEST. The reviewer's own machine
 * answers the query, the animation does the right thing in front of them, and the defect only
 * exists for a learner whose preference differs from the embedding page's.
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

describe('the disciplines a review cannot see', () => {
  it('uses no banned insertion form and no code-from-string form', () => {
    expect(bannedForms(CODE)).toEqual([]);
  });

  it('reads no preference and no language from its own environment (A11Y-010, A11Y-012)', () => {
    expect(environmentReads(CODE)).toEqual([]);
  });

  it('accepts both preferences as pushed properties instead, which is the complement', () => {
    // "Reads no preference" is also true of a widget that ignores preferences entirely, which
    // is a different defect with the same passing scan: a learner who asked their platform for
    // higher contrast and got the ordinary rendering while every layer above reported the
    // preference as delivered. That defect was real in this package until it was fixed; this
    // case is what stops it coming back.
    // The base declares both as properties and puts them on the root as classes; this module
    // adds the preference stylesheet that those classes switch.
    void widget.WidgetClass.observedAttributes;
    expect(widget.WidgetClass.elementProperties.has('reducedMotion')).toBe(true);
    expect(widget.WidgetClass.elementProperties.has('contrast')).toBe(true);
    expect(CODE).toContain('preferenceStyleSheet');
  });

  it('moves focus nowhere on its own initiative', () => {
    // The points are native radio inputs, so focus is the platform's entirely — selection
    // follows focus in a radio group without this module doing anything, and a widget that
    // moved focus on restore would move it out from under a learner mid-page.
    expect(sourceDisciplines(CODE)).not.toContain('focus-move');
  });

  it('does not debounce or coalesce the announcement', () => {
    // The bounded queue with per-widget fairness is the HOST's (A11Y-007 targets the host).
    // A widget-side debounce would be a widget compensating for a host service it is
    // forbidden to assume anything about, on the wrong side of the boundary.
    expect(sourceDisciplines(CODE)).not.toContain('announcement-debounce');
  });

  it('selects no plural form by comparing a count to one', () => {
    // Correct in English and silently wrong in several of the languages this exists to serve.
    expect(sourceDisciplines(CODE)).not.toContain('hand-rolled-plural');
  });

  it('finds none of the five at all, which is the claim the five cases above share', () => {
    // Stated once as a whole-list assertion so a rule added to `sourceDisciplines` is enforced
    // by existing, with no second place to remember to call it.
    expect(sourceDisciplines(CODE)).toEqual([]);
  });

  it('emits no scored result, which is this widget’s whole telemetry claim', () => {
    // Scanned here as well as in `test/browser/telemetry.test.js` because the two catch
    // different things: the browser test proves nothing scored was EMITTED over a full pass,
    // and this proves the string is not in the module at all, including on a branch no test
    // drove. Run on `CODE`: the phrase appears three times in the prose, in the docstring that
    // argues at length for its absence.
    expect(CODE).not.toContain('result.scored');
    expect(SOURCE).toContain('result.scored');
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
    // A scan can be correct on a five-line fragment and still miss the same defect at the
    // bottom of a thirteen-hundred-line file — a mis-anchored regex is the usual way. So the
    // violation is manufactured by damaging the actual module this package ships.
    //
    // THE DAMAGE IS DONE TO THE COMMENT-STRIPPED SOURCE, which is not fastidiousness: the
    // header names three of these literals in prose BEFORE any declaration, and
    // `String.replace` takes the first occurrence, so damaging the raw text would damage a
    // comment the scan then strips — and this case would assert that a clean module is clean.
    const anchor = '<div class="points" part="points">';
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
    // The checker must DISTINGUISH rather than reject everything it is shown. Every one of
    // these shapes is either in this widget or one edit away from it.
    expect(bannedForms('renderMarkdown(tree, { urlPolicy });')).toEqual([]);
    expect(bannedForms('const evaluatePoint = (p) => p.id;')).toEqual([]);
    expect(bannedForms('import { html } from "lit";')).toEqual([]);
    expect(bannedForms('this.reimport(x);')).toEqual([]);
    expect(environmentReads('this.reducedMotion = false; this.contrast = "normal";')).toEqual([]);
    expect(environmentReads('const langAttribute = this.contentLanguage;')).toEqual([]);
  });

  it('reports each of the five source disciplines by name', () => {
    // The five that had no probe until this block existed. Each fragment is the shape the
    // violation would really take in this widget rather than a token that merely matches.
    expect(sourceDisciplines('  @property({type: String})\n  contentLanguage;')).toEqual([
      'decorator',
    ]);
    expect(sourceDisciplines("static shadowRootOptions = {mode: 'closed'};")).toEqual([
      'shadow-root-override',
    ]);
    expect(sourceDisciplines('this.renderRoot.querySelector("input").focus();')).toEqual([
      'focus-move',
    ]);
    expect(sourceDisciplines('const announce = debounce(this.say, 200);')).toEqual([
      'announcement-debounce',
    ]);
    expect(sourceDisciplines("const key = total === 1 ? 'one' : 'other';")).toEqual([
      'hand-rolled-plural',
    ]);
  });

  it('injects each of the five into the REAL element source and reports it there', () => {
    // The same five over sixty-odd kilobytes rather than over a fragment. A regular expression
    // anchored with `^` and no `m` flag passes every fragment case above and reports nothing at
    // the bottom of the real file, which is the failure the fragment cases cannot see — and the
    // decorator rule is anchored to a line start, so it is precisely the one at risk.
    for (const [payload, reported] of [
      ['\n  @state()\n  selectedId;\n', 'decorator'],
      ["\nstatic shadowRootOptions = {mode: 'closed'};\n", 'shadow-root-override'],
      ['\nthis.querySelector("input").focus();\n', 'focus-move'],
      ['\nconst say = throttle(this.announceSelection, 200);\n', 'announcement-debounce'],
      ["\nconst k = n === 1 ? 'one' : 'other';\n", 'hand-rolled-plural'],
    ]) {
      const damaged = `${CODE}${payload}`;
      expect(damaged).not.toBe(CODE);
      expect(sourceDisciplines(damaged)).toEqual([reported]);
    }
  });

  it('does not report the shapes this widget genuinely contains', () => {
    // The checker must DISTINGUISH. All four of these are in `src/index.js`: a decorator-looking
    // token inside prose is stripped before the scan, `focus` appears as a word in a comment
    // about the platform owning it, and the resolver's plural handling goes through Intl rather
    // than through a comparison.
    expect(sourceDisciplines('const at = "user@example.org";')).toEqual([]);
    expect(sourceDisciplines('const rules = new Intl.PluralRules(language);')).toEqual([]);
    expect(sourceDisciplines('if (total === 1) return one;')).toEqual([]);
    expect(sourceDisciplines('const focusable = input;')).toEqual([]);
  });

  it('reports a judgement injected into the REAL learner catalog, and only that key', () => {
    // The catalog is small enough that a fragment test would prove nothing about it, so the
    // manufacture damages the shipped document. Each phrase is one this widget could plausibly
    // grow the day somebody decides a survey should congratulate the respondent.
    for (const [key, value] of [
      ['rating.announce.selected.one', 'That was the correct answer, {label}'],
      ['rating.error.body', 'You scored 0 for this question.'],
      ['rating.empty.heading', 'Well done'],
      ['rating.empty.body', 'That answer is wrong. Try again.'],
    ]) {
      const damaged = { ...CATALOG, [key]: value };
      expect(damaged[key]).not.toBe(CATALOG[key]);
      expect(judgementWords(damaged)).toEqual([key]);
    }
  });

  it('does not report the administrator-facing “correct it” the real catalog carries', () => {
    // THE FALSE POSITIVE THIS SCAN ACTUALLY PRODUCED, kept as a case rather than fixed and
    // forgotten. The literal is verbatim from `rating.empty.body`.
    expect(judgementWords({ k: 'Ask whoever published this content to correct it.' })).toEqual([]);
    expect(
      judgementWords({ k: 'The question was published without any answers to pick between.' }),
    ).toEqual([]);
    // …and the judging forms it must still catch, so the narrowing narrowed the rule rather
    // than disabling it.
    expect(judgementWords({ k: 'You picked the correct answer.' })).toEqual(['k']);
    expect(judgementWords({ k: 'You answered incorrectly.' })).toEqual(['k']);
  });

  it('is not defeated by writing the violation inside a comment', () => {
    // The stripper must not become a licence to hide one. Both directions are pinned: the
    // prose is exempt, and the same text in code is caught.
    expect(bannedForms(stripComments('// never innerHTML here\nconst a = 1;'))).toEqual([]);
    expect(bannedForms(stripComments('const a = 1;\nel.innerHTML = b;'))).toEqual(['innerHTML']);
  });
});

/**
 * The static text of every `html` template in a source, interpolations removed.
 *
 * A BALANCED SCANNER RATHER THAN A PAIR OF NON-GREEDY EXPRESSIONS, transcribed from the
 * analogs along with the two defects that motivated it, recorded in
 * `widgets/mcq/test/export-contract.test.js`: a nested template inside an interpolation ended
 * the OUTER template early, so every character after it went unscanned — a false NEGATIVE, and
 * the direction that matters, because this check exists to find things; and an object literal
 * inside an interpolation ended the interpolation at its inner brace, leaving punctuation
 * behind as text — a false POSITIVE, and a check that reports non-defects is a check somebody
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
   * because the expressions producing visible text here go through the resolver or through the
   * author's content. A string that is not in a catalog is a string a translator cannot reach,
   * invisible to them and to any tooling that counts coverage.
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
    expect(templateText('html`<legend>How strongly do you agree?</legend>`')).toEqual([
      'How strongly do you agree?',
    ]);
  });

  it('does not mistake a resolver call for a literal', () => {
    expect(templateText('html`<p>${resolveText(lang, "rating.empty.body")}</p>`')).toEqual([]);
  });

  it('reads past a nested template rather than stopping at its backtick', () => {
    const found = templateText('html`<p>${flag ? html`<b>${x}</b>` : nothing}</p>Strongly agree`');
    expect(found).toContain('Strongly agree');
  });

  it('does not report the punctuation of an interpolation carrying an object literal', () => {
    expect(templateText('html`<p>${t(lang, "k", { values: { n: 1 } })}</p>`')).toEqual([]);
  });
});

/**
 * Every learner-facing string in a catalog that judges the learner's answer, by key.
 *
 * NARROWED AFTER A MEASURED FALSE POSITIVE, WHICH IS WHY IT IS A FUNCTION WITH ITS OWN CASES
 * RATHER THAN AN INLINE REGULAR EXPRESSION. The first version matched a bare `correct` and
 * fired on `rating.empty.body` — "Ask whoever published this content to correct it." That is
 * an instruction to an administrator about the CONTENT, not a verdict on a learner's answer,
 * and a checker that calls it a violation is a checker whose next reader deletes it along with
 * the four cases that do work. `correct` is therefore matched only in the phrases that judge:
 * an answer that is correct, or a learner who is incorrect.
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
    // The announcement is the one place the two sides are spelled differently on purpose. The
    // module asks for `rating.announce.selected` and the catalog holds
    // `rating.announce.selected.one` and `.other`, because the plural category is chosen by
    // `Intl.PluralRules` inside the resolver rather than by the caller. So the module's
    // request is normalised to its stem before the comparison, and the catalog's plural keys
    // are collapsed to theirs.
    const stem = (key) => key.replace(/\.(zero|one|two|few|many|other)$/, '');
    // This module asks for its keys without the prefix (`this.text('announce.selected')`); the
    // base asks for the notices and the two console lines itself, so those are named here.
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
    const own = [...CODE.matchAll(/this\.text\(\s*'([A-Za-z.]+)'/g)].map((match) => match[1]);
    expect(own.length).toBeGreaterThan(0);
    const asked = new Set([...own, ...BASE_KEYS].map((key) => `rating.${key}`));
    const held = new Set(keys().map(stem));
    expect([...asked].sort()).toEqual([...held].sort());
  });

  it('is deliberately short, and the shortness is the widget', () => {
    // Almost everything a learner reads on a rating scale is the AUTHOR'S — the prompt and
    // every point's label come from content and are never localised by this bundle. What
    // remains is the chrome: two notices and one announcement. Asserted as a SET so a fourth
    // surface has to be a decision rather than an accident.
    expect(keys().map(stem).sort()).toEqual(
      [
        'rating.announce.selected',
        'rating.announce.selected',
        'rating.check.empty',
        'rating.diagnostic.discarded',
        'rating.diagnostic.notSaved',
        'rating.empty.body',
        'rating.empty.heading',
        'rating.error.body',
        'rating.error.heading',
      ].sort(),
    );
    function stem(key) {
      return key.replace(/\.(zero|one|two|few|many|other)$/, '');
    }
  });

  it('names no correctness, score or praise anywhere a learner reads', () => {
    // The catalog counterpart of the telemetry claim. A rating has no correct point, so a
    // string that praised or corrected a choice would be this widget asserting in words a
    // judgement its telemetry deliberately does not carry.
    expect(judgementWords(CATALOG)).toEqual([]);
  });

  it('carries one whole announcement sentence per plural category (C-6, A-21)', () => {
    // Never a template plus an interpolated frame word. What IS interpolated is the point's
    // LABEL, which is the author's untranslatable content — so there is no second translated
    // fragment for the frame to disagree with, which is the Flashcard's face-name argument
    // inverted rather than ignored.
    expect(CATALOG['rating.announce.selected.one']).toBe('Selected {label}, {n} of {total}');
    expect(CATALOG['rating.announce.selected.other']).toBe('Selected {label}, {n} of {total}');
    expect(CATALOG['rating.announce.selected']).toBeUndefined();
  });

  it('resolves a key that is present, and a regional tag against its language', () => {
    expect(resolveText('en', 'rating.error.heading')).toBe('This question could not be loaded');
    expect(resolveText('en-GB', 'rating.error.heading')).toBe('This question could not be loaded');
  });

  it('renders a missing key verbatim, never blank and never in another language', () => {
    // FORM-031 tier three and FORM-033 together. `cy` is a language this bundle ships no
    // catalog for, so an English string reaching a Welsh session would be the failure that
    // looks FINISHED — the one nobody reports. The rendered treatment of that verbatim key is
    // asserted in `test/browser/notices.test.js` under `rating-catalog-fallback`; here it is
    // only the string.
    expect(resolveText('en', 'rating.nothing.here')).toBe('rating.nothing.here');
    expect(resolveText('cy', 'rating.error.heading')).toBe('rating.error.heading');
  });

  it('resolves nothing through the prototype chain', () => {
    for (const key of ['toString', 'constructor', 'valueOf', '__proto__', 'hasOwnProperty']) {
      // A missing key renders as the key in full, namespace included.
      expect(resolveText('en', key)).toBe(`${PREFIX}${key}`);
      expect(resolveText(key, 'rating.error.heading')).toBe('rating.error.heading');
    }
  });

  it('selects the announcement’s plural category on the total, through Intl', () => {
    for (const total of [1, 2, 20]) {
      expect(
        resolveText('en', 'rating.announce.selected', {
          count: total,
          values: { label: 'Agree', n: 1, total },
        }),
      ).toBe(`Selected Agree, 1 of ${total}`);
    }
  });

  it('substitutes only the names the caller supplied, and leaves the rest standing', () => {
    // An unsupplied placeholder stays visible rather than blanking: a visible `{total}` is a
    // searchable defect, an empty gap is a sentence that reads as finished and says something
    // false.
    expect(
      resolveText('en', 'rating.announce.selected', {
        count: 2,
        values: { label: 'Agree', n: 1 },
      }),
    ).toBe('Selected Agree, 1 of {total}');
  });

  it('does not throw on an unusable language tag', () => {
    expect(resolveText('not a tag!!', 'rating.error.heading', { count: 1 })).toBe(
      'rating.error.heading',
    );
  });
});

describe('the custom elements manifest agrees with the module', () => {
  // The manifest is hand-written — this package installs no analyser, and adding one would
  // mean a new external dependency for a file this size. Hand-written means it can drift, so
  // the drift is what is checked: a manifest that describes exports the module does not have
  // is worse than no manifest, because a registry publishes it as fact and the build emits it
  // into `dist/` where it is hashed into the same install manifest as the module.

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
    // BOTH DIRECTIONS. A manifest missing a property is a consumer that never learns to set
    // it; a manifest naming one that does not exist is a consumer setting a property nothing
    // reads, and neither failure announces itself.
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
    // THE ASSERTION ADDED BY THIS PLAN, AND IT WENT RED ON ITS FIRST RUN. The manifest
    // declared no events at all and argued the absence from "this widget has no state codec
    // yet"; `src/index.js` had dispatched `webnubs-state-discarded` since the codec was added, when
    // the state codec arrived. STATE-006 requires a discard to be REPORTED, and the closed
    // declarable service surface has no member for it, so a DOM event is the only channel —
    // which makes the event part of the contract a host integrates against and therefore part
    // of what the manifest is for.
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
    // manifest describes every event" true of a module that dispatched a dozen, which is the
    // exact shape of the defect this plan found — a manifest silently behind its module.
    const damaged = `${CODE}\nthis.dispatchEvent(new CustomEvent('webnubs-rating-changed'));\n`;
    expect(dispatchedEventNames(damaged)).toEqual([
      'webnubs-rating-changed',
      'webnubs-state-discarded',
    ]);
    // And the resolution half: a constant is followed to its literal rather than reported as an
    // identifier, which is what the real module needs and what a host reads.
    expect(dispatchedEventNames("const E = 'a-b';\nnew CustomEvent(E, {});")).toEqual(['a-b']);
    expect(dispatchedEventNames('const x = 1;')).toEqual([]);
  });

  it('describes the discard event’s payload and its closed reason set', () => {
    // A host maps a reason to operator-facing copy, so the set is part of the contract. Two
    // are the shared helper's (`decodeStateRecord`) and `unknown-point` is `state.js`'s own.
    // They are named here rather than counted so a fourth has to be described rather than
    // merely allowed, and the two names the earlier flat record used must be gone.
    const [event] = declaration.events;
    expect(event.type.text).toBe('CustomEvent<{reason: string}>');
    for (const reason of ['unknown-version', 'uninterpretable', 'unknown-point']) {
      expect(event.description).toContain(reason);
    }
    for (const retired of ['not-a-record', 'unrecognised-version']) {
      expect(event.description).not.toContain(retired);
    }
    // Every reason `state.js` itself names is described.
    const own = [...STATE_SOURCE.matchAll(/reason: '([a-z-]+)'/g)].map((match) => match[1]);
    expect(own).toEqual(['unknown-point']);
  });

  it('describes no method, because the module defines none', () => {
    // The Flashcard describes `focus`; this widget does not override it, so describing one
    // here would be a manifest promising a method that resolves to `HTMLElement`'s. Asserted
    // rather than left blank so the emptiness reads as a decision.
    expect(declaration.members.filter((member) => member.kind === 'method')).toEqual([]);
    expect(CODE).not.toContain('focus() {');
  });
});
