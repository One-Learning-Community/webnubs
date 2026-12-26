// The module contract a host checks before it registers anything, plus the disciplines that
// are invisible at review time: no display literal, no decorator, no banned insertion form,
// and no control that can become unfocusable while it holds focus.
//
// THE CONTRACT IS CHECKED WITH THE HOST'S OWN FUNCTION, not with a restatement of it.
// `checkExportContract` is what `packages/conformance/src/host/register.js` runs against a
// resolved module, and a test that re-derived its rules would be asserting agreement between
// two copies rather than conformance to one. That import also means this file goes red the
// day the host tightens the contract, which is the day it should.
//
// IT IS IMPORTED BY RELATIVE PATH RATHER THAN BY SPECIFIER, on the precedent
// `widgets/mcq/test/export-contract.test.js` sets and for the identical reason:
// `packages/conformance/package.json` publishes no `./host/register` entry. The module is
// identical either way, and this is a test-only edge — nothing in `src/` imports the
// conformance suite, and `files` in this package's manifest does not ship `test`.
//
// WHY A NODE TEST CAN LOAD A LIT ELEMENT AT ALL: this file imports the module and reads its
// exports. It never constructs the element and never renders — `WidgetClass` is a class
// object here and nothing more, which is exactly the reading an administrator does at install
// time. Mounting is the browser project's job.
//
// ANTI-VACUITY IS NOT OPTIONAL. Every source-level assertion below has the form "the scan
// found nothing", which is the sentence a scanner that never finds anything satisfies
// forever. Each scan is therefore run against a manufactured violation and asserted to report
// it.

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NOTICE_PARTS } from '@webnubs/widget-base/core';
import { createTextResolver } from '@webnubs/widget-base/text';
import { checkExportContract } from '../../../packages/conformance/src/host/register.js';
import * as widget from '../src/index.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');
const SOURCE = readFileSync(join(SRC, 'index.js'), 'utf8');

/**
 * The source with its comments removed.
 *
 * EVERY SOURCE-LEVEL CHECK BELOW RUNS ON THIS AND NOT ON THE RAW TEXT. `index.js` explains in
 * prose why it never overrides the shadow root mode and why the markup-parsing directives are
 * banned — so a scan for those names over the raw source would match the EXPLANATION and
 * report the module as violating the rules it documents. A file that describes its own
 * constraints is the normal case in this repository, so the naive scan is wrong here in
 * general and not just once.
 *
 * @param {string} source
 * @returns {string}
 */
export function stripComments(source) {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}

const CODE = stripComments(SOURCE);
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
const PINNED = 'https://cdn.webnubs.invalid/widget-flashcard/1.0.0/webnubs-widget-flashcard.js';

describe('the three exports MODULE-011 and CHANNEL-007 require', () => {
  it('exports a WidgetClass that is a constructor', () => {
    expect(typeof widget.WidgetClass).toBe('function');
    expect(Object.getPrototypeOf(widget.WidgetClass)).not.toBe(null);
  });

  it('exports the suggested tag name as a non-empty string', () => {
    expect(widget.suggestedTagName).toBe('webnubs-flashcard');
  });

  it('satisfies the host’s own export-contract check', () => {
    // The whole contract in one call, run by the function the host runs. It returns the
    // suggested name and throws rather than returning a sentinel, because MODULE-014 requires
    // a host to REJECT a malformed distribution by name rather than invent a tag name and
    // carry on.
    expect(checkExportContract(widget, PINNED)).toBe('webnubs-flashcard');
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
});

describe('the host’s check discriminates, so passing it means something', () => {
  // Every case below is a module the host must REFUSE. Without them, "the real module passes"
  // is equally consistent with a check that accepts anything at all.

  it('refuses a module with no WidgetClass', () => {
    expect(() => checkExportContract({ suggestedTagName: 'acme-flashcard' }, PINNED)).toThrow(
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
      checkExportContract({ WidgetClass: class {}, suggestedTagName: 'flashcard' }, PINNED),
    ).toThrow(/INVALID_SUGGESTED_TAG_NAME|valid custom/);
  });

  it('refuses a name that would only pass after trimming', () => {
    // MODULE-015: compared as written, with no trim, no normalise and no case fold. A host
    // that accepted ` webnubs-flashcard` would register a name the author did not write, and
    // two hosts trimming differently would disagree about identity.
    expect(() =>
      checkExportContract(
        { WidgetClass: class {}, suggestedTagName: ' webnubs-flashcard' },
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
    // The deck reads and writes a position, records advancement, and announces a face. A
    // declaration wider than the calls is a widget asking for more privilege than it uses,
    // which is the thing an install-time review exists to catch.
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
  });

  it('removes a line comment and a block comment', () => {
    expect(stripComments('const a = 1; // shadowRootOptions\n')).not.toContain('shadowRootOptions');
    expect(stripComments('/* unsafeHTML is banned */\nconst a = 1;')).not.toContain('unsafeHTML');
    expect(stripComments('/* x */ const a = 1; // y').trim()).toBe('const a = 1;');
  });
});

describe('the compiler-independence disciplines', () => {
  it('uses no decorators anywhere in the element source', () => {
    // A decorator here would make this repository's `experimentalDecorators` and
    // `useDefineForClassFields` settings a prerequisite for copying this file, which makes our
    // toolchain a dependency of conformance.
    expect(CODE.match(/^\s*@(customElement|property|state|query|eventOptions)\b/gm)).toBe(null);
  });

  it('declares its reactive properties the plain way', () => {
    // "No decorators" is also true of a class with no reactive properties at all, which is not
    // what is being claimed. The list is written out rather than counted, because its two
    // halves mean different things and a count would let one turn into the other. The first
    // group is HOST-SUPPLIED and arrives as properties under LIFECYCLE-023 and A11Y-002; the
    // second is THIS WIDGET'S OWN and is marked as state precisely so a page cannot assign it
    // — a page that could set the card index or the expanded state could desynchronise the
    // accessibility tree from the screen from outside the widget.
    expect(CODE).toContain('static properties');
    // The host inputs are declared once, by the base, and arrive here through Lit's merged
    // table (`elementProperties`); `observedAttributes` is what finalizes the class.
    void widget.WidgetClass.observedAttributes;
    expect([...widget.WidgetClass.elementProperties.keys()].sort()).toEqual([
      'cardIndex',
      'clipFailed',
      'clipPlaying',
      'config',
      'contentInstanceId',
      'contentLanguage',
      'contrast',
      'expanded',
      'facing',
      'imageFailedAt',
      'reducedMotion',
      'staticFlip',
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
    for (const name of ['cardIndex', 'expanded', 'facing', 'staticFlip', 'imageFailedAt']) {
      expect(`${name}: ${declared[name]?.state}`).toBe(`${name}: true`);
    }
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
    // evaluated reports `cantTell` rather than a violation. This phase is the one that builds
    // that tier, so it matters here more than anywhere.
    expect(CODE).not.toContain('shadowRootOptions');
    expect(widget.WidgetClass.shadowRootOptions.mode).toBe('open');
  });

  it('renders through a tagged template and never through a markup-parsing directive', () => {
    for (const banned of ['unsafeHTML', 'unsafeSVG', 'innerHTML', 'outerHTML']) {
      expect(CODE).not.toContain(banned);
    }
  });
});

/**
 * The banned forms, scanned as a function so the anti-vacuity block can run the same scan
 * against a manufactured violation rather than against a second copy of the rule.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]} The banned forms found, by name.
 */
function bannedForms(code) {
  return ['unsafeHTML', 'unsafeSVG', 'innerHTML', 'outerHTML', 'insertAdjacentHTML'].filter(
    (name) => code.includes(name),
  );
}

/**
 * The keyboard interceptions this widget must not have (K-2, K-3).
 *
 * A DIRECTIONAL KEY BELONGS TO THE LEARNER'S ASSISTIVE TECHNOLOGY, and a card whose back face
 * is three paragraphs of prose is exactly the content a screen-reader user navigates with
 * arrow keys. Binding one to "next card" would take the reading cursor away from the learner
 * in the one widget whose content is meant to be read.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]}
 */
function keyInterceptions(code) {
  const names = [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Home',
    'End',
    'PageUp',
    'PageDown',
  ];
  const found = names.filter((name) => new RegExp(`['"\`]${name}['"\`]`).test(code));
  if (/@keydown|@keyup|addEventListener\(\s*['"]key(down|up)['"]/.test(code)) found.push('handler');
  return found;
}

/**
 * The forms that would let a control become unfocusable while it holds focus (N-3, F-12).
 *
 * The disabling attribute destroys the focus of a control that acquires it: a learner tabs to
 * next, activates until the last card, and lands on the document body with no announcement and
 * no idea where they are. The state attribute conveys the same fact, keeps the control in the
 * tab order, and keeps focus alive.
 *
 * `aria-disabled` IS DELIBERATELY NOT MATCHED. The word appears inside it, so a scan for the
 * bare word alone reports the correct implementation as the violation — which is a checker
 * that fails on the only shape that passes.
 *
 * @param {string} code Comment-stripped source.
 * @returns {string[]}
 */
function focusDestroyingForms(code) {
  const found = [];
  // The leading class excludes `-` so `aria-disabled` is not matched, and `.` so a property
  // assignment is reported as the property case rather than as both.
  if (/(^|[^-\w.])disabled\s*=/.test(code)) found.push('disabled-attribute');
  if (/\?disabled\s*=/.test(code)) found.push('disabled-binding');
  if (/\.disabled\s*=/.test(code)) found.push('disabled-property');
  if (/tabindex\s*=\s*['"`]?-1/i.test(code)) found.push('removed-from-tab-order');
  return found;
}

describe('the disciplines a review cannot see', () => {
  it('uses no banned insertion form', () => {
    expect(bannedForms(CODE)).toEqual([]);
  });

  it('intercepts no directional key and installs no key handler', () => {
    // This also discharges the requirement that the card-navigation model must not collide
    // with the flip control's own key handling: there is no collision because there is no key
    // handling — three native buttons handle activation themselves.
    expect(keyInterceptions(CODE)).toEqual([]);
  });

  it('never takes a control out of the tab order or gives it the disabling attribute', () => {
    expect(focusDestroyingForms(CODE)).toEqual([]);
  });

  it('carries the disabled STATE attribute on both navigation controls', () => {
    // The complement of the case above. "No disabling attribute" is also true of a widget that
    // conveys the boundary with nothing at all, which is a different defect with the same
    // passing scan.
    expect([...CODE.matchAll(/aria-disabled=/g)]).toHaveLength(2);
  });

  it('moves focus nowhere on its own initiative, and names the contract’s landing', () => {
    // F-11: focus is never moved by the widget on its own initiative — not on flip, not on
    // navigation, not on state restore. The one place focus moves is the base's protocol
    // `focus()`, which this module steers by declaring the landing: the flip control. The
    // browser test `deck-navigation.test.js` asserts where a `focus()` call lands.
    expect([...CODE.matchAll(/\.focus\(/g)]).toHaveLength(0);
    expect(CODE).not.toContain('focusAfterRender');
    expect(CODE).toMatch(/static focusTarget = '\.flip';/);
    expect(widget.WidgetClass.focusTarget).toBe('.flip');
  });

  it('does not debounce the announcement', () => {
    // F-7: a learner who flips four times fast produces four announcements, and the HOST's
    // bounded queue with per-widget fairness is what handles the burst. A widget-side debounce
    // would be a widget compensating for a host service it is forbidden to assume anything
    // about, on the wrong side of the boundary.
    expect(/debounce|throttle/i.test(CODE)).toBe(false);
  });

  it('renders no completion surface', () => {
    // N-6: reaching the last card produces a dimmed next control and nothing else. The
    // completion flag travels only on a scored result, so a deck emitting progress alone can
    // reach full progress and never signal completion — and an interface that drew a
    // completion screen anyway would assert in pixels a fact its telemetry cannot carry.
    const keys = Object.keys(CATALOG).filter((key) => !key.startsWith('//'));
    expect(keys.filter((key) => /complete|congrat|finish|done|streak/i.test(key))).toEqual([]);
    expect(/congratulat|well done|start over/i.test(CODE)).toBe(false);
  });

  it('selects no plural form by comparing a count to one', () => {
    // Correct in English and silently wrong in several of the languages this exists to serve.
    expect(/[=!]==\s*1\s*\?/.test(CODE)).toBe(false);
  });

  it('gives the image no lazy loading and no covering fit', () => {
    // R-5: the current card's image is the visible one, and lazy-loading the only image on
    // screen delays exactly the thing the learner is waiting for. Cropping a learner's prompt
    // image silently removes the question.
    expect(/loading=|object-fit/.test(CODE)).toBe(false);
    expect(CODE).toContain('decoding="async"');
  });
});

describe('those scans report a violation when there is one — proven, not assumed', () => {
  it('reports each banned insertion form by name', () => {
    expect(bannedForms('el.innerHTML = x;')).toEqual(['innerHTML']);
    expect(bannedForms('html`${unsafeHTML(x)}`')).toEqual(['unsafeHTML']);
    expect(bannedForms('el.insertAdjacentHTML("beforeend", x);')).toEqual(['insertAdjacentHTML']);
  });

  it('reports a directional key and a key handler by name', () => {
    expect(keyInterceptions("if (event.key === 'ArrowRight') next();")).toEqual(['ArrowRight']);
    expect(keyInterceptions("if (event.key === 'End') last();")).toEqual(['End']);
    expect(keyInterceptions('html`<div @keydown=${this.onKeyDown}>`')).toEqual(['handler']);
  });

  it('reports each focus-destroying form by name', () => {
    expect(focusDestroyingForms('html`<button disabled=${atLast}>`')).toEqual([
      'disabled-attribute',
    ]);
    expect(focusDestroyingForms('html`<button ?disabled=${atLast}>`')).toEqual([
      'disabled-attribute',
      'disabled-binding',
    ]);
    expect(focusDestroyingForms('button.disabled = true;')).toEqual(['disabled-property']);
    expect(focusDestroyingForms('html`<button tabindex="-1">`')).toEqual([
      'removed-from-tab-order',
    ]);
  });

  it('does not report the correct implementation as a violation', () => {
    // The checker must DISTINGUISH rather than reject everything it is shown. The word
    // `disabled` appears inside `aria-disabled`, which is the only shape N-3 permits.
    expect(
      focusDestroyingForms("html`<button aria-disabled=${atLast ? 'true' : 'false'}>`"),
    ).toEqual([]);
    expect(keyInterceptions('const home = 1;')).toEqual([]);
    expect(bannedForms('renderMarkdown(tree, { urlPolicy });')).toEqual([]);
  });
});

/**
 * The static text of every `html` template in a source, interpolations removed.
 *
 * A BALANCED SCANNER RATHER THAN A PAIR OF NON-GREEDY EXPRESSIONS. `widgets/mcq/test/
 * export-contract.test.js` records the two defects that motivated it: a nested template inside
 * an interpolation ended the OUTER template early, so every character after it went unscanned
 * — a false NEGATIVE, and the direction that matters, because this check exists to find
 * things; and an object literal inside an interpolation ended the interpolation at its inner
 * brace, leaving punctuation behind as text — a false POSITIVE, and a check that reports
 * non-defects is a check somebody eventually deletes.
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
   * because the expressions producing visible text here go through the resolver. A string that
   * is not in a catalog is a string a translator cannot reach, invisible to them and to any
   * tooling that counts coverage.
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
    expect(templateText('html`<p>Flip card</p>`')).toEqual(['Flip card']);
  });

  it('does not mistake a resolver call for a literal', () => {
    expect(templateText('html`<p>${resolveText(lang, "flashcard.empty.body")}</p>`')).toEqual([]);
  });

  it('reads past a nested template rather than stopping at its backtick', () => {
    const found = templateText('html`<p>${flag ? html`<b>${x}</b>` : nothing}</p>Flip card`');
    expect(found).toContain('Flip card');
  });

  it('does not report the punctuation of an interpolation carrying an object literal', () => {
    expect(templateText('html`<p>${t(lang, "k", { values: { n: 1 } })}</p>`')).toEqual([]);
  });
});

describe('the runtime catalog carries the Copywriting Contract', () => {
  const values = () =>
    Object.entries(CATALOG)
      .filter(([key]) => !key.startsWith('//'))
      .map(([, value]) => value);

  it('holds every string the design contract names', () => {
    const required = [
      'Show back',
      'Show front',
      'Front',
      'Back',
      'Previous card',
      'Next card',
      "This card's image could not be loaded.",
      'This deck has no cards',
      'This deck could not be loaded',
    ];
    expect(required.filter((string) => !values().includes(string))).toEqual([]);
  });

  it('names the flip control for the side it shows next, and carries no expanded state (C-5, revised)', () => {
    // C-5 kept the label constant because a label and an expanded state are two channels for one
    // fact that can contradict ("show front, expanded"). The widget polish (Dan, 2026-12-14) chose
    // the words that say what the control does next and DROPPED THE EXPANDED STATE, so there is
    // one channel again. The face change is still announced as a whole sentence.
    expect(CATALOG['flashcard.flip.show.back']).toBe('Show back');
    expect(CATALOG['flashcard.flip.show.front']).toBe('Show front');
    expect(CATALOG['flashcard.flip.label']).toBeUndefined();
    expect(CODE).not.toMatch(/aria-expanded/);
  });

  it('carries exactly two announcement shapes, each a whole sentence (C-6, A-21)', () => {
    // Never a template plus an interpolated face name. Interpolating a translated word into a
    // translated sentence is a word-order and agreement bug in most of the languages this
    // exists to serve, and it is a SILENT one — the string renders, it is just wrong.
    const announcements = Object.keys(CATALOG).filter((key) =>
      key.startsWith('flashcard.announce.'),
    );
    expect(announcements.sort()).toEqual([
      'flashcard.announce.back.one',
      'flashcard.announce.back.other',
      'flashcard.announce.front.one',
      'flashcard.announce.front.other',
    ]);
    expect(CATALOG['flashcard.announce.template']).toBeUndefined();
  });

  it('is referenced by exactly two announcement keys in the component', () => {
    // The count is the assertion. A third shape is what a widget grows the first time somebody
    // decides one interaction deserves its own sentence, and it is the shape that carries the
    // revealed text.
    // This module asks for its keys without the prefix the base adds (`announce.back`).
    const referenced = [...CODE.matchAll(/'(announce\.[a-z.]+)'/g)].map((match) => match[1]);
    expect(referenced.sort()).toEqual(['announce.back', 'announce.front']);
  });

  it('carries plural-aware position and announcement keys rather than one string', () => {
    expect(CATALOG['flashcard.position.one']).toBeDefined();
    expect(CATALOG['flashcard.position.other']).toBeDefined();
    expect(CATALOG['flashcard.position']).toBeUndefined();
  });

  it('names no announcement that could carry the revealed text', () => {
    // A-22. Both sentences name the face and the position and nothing else, which is what
    // keeps them bounded no matter how much Markdown an author wrote — and a host may drop
    // queued announcements, and the long one is the one that gets dropped.
    for (const key of ['front', 'back']) {
      for (const category of ['one', 'other']) {
        const sentence = CATALOG[`flashcard.announce.${key}.${category}`];
        expect(sentence).toMatch(/^(Front|Back), card \{n\} of \{total\}$/);
      }
    }
  });
});

describe('the string resolver', () => {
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

  it('declares the namespace its catalog keys already carry', () => {
    expect(PREFIX).toBe('flashcard.');
    const keys = Object.keys(CATALOG).filter((key) => !key.startsWith('//'));
    expect(keys.filter((key) => !key.startsWith(PREFIX))).toEqual([]);
  });

  it('resolves a key that is present', () => {
    expect(resolveText('en', 'flashcard.flip.show.back')).toBe('Show back');
  });

  it('resolves a regional tag against its language’s catalog', () => {
    expect(resolveText('en-GB', 'flashcard.flip.show.back')).toBe('Show back');
  });

  it('renders a missing key verbatim, never blank and never in another language', () => {
    // FORM-031 tier three and FORM-033 together. `cy` is a language this bundle ships no
    // catalog for, so an English string reaching a Welsh session would be the failure that
    // looks FINISHED — the one nobody reports.
    expect(resolveText('en', 'flashcard.nothing.here')).toBe('flashcard.nothing.here');
    expect(resolveText('cy', 'flashcard.flip.label')).toBe('flashcard.flip.label');
  });

  it('resolves nothing through the prototype chain', () => {
    for (const key of ['toString', 'constructor', 'valueOf', '__proto__', 'hasOwnProperty']) {
      // A missing key renders as the key in full, namespace included.
      expect(resolveText('en', key)).toBe(`${PREFIX}${key}`);
      expect(resolveText(key, 'flashcard.flip.label')).toBe('flashcard.flip.label');
    }
  });

  it('selects the position’s plural category on the total, through Intl', () => {
    for (const total of [1, 2, 20]) {
      expect(
        resolveText('en', 'flashcard.position', { count: total, values: { n: 1, total } }),
      ).toBe(`1 of ${total}`);
    }
  });

  it('substitutes only the names the caller supplied, and leaves the rest standing', () => {
    expect(resolveText('en', 'flashcard.position', { count: 2, values: { n: 1, total: 2 } })).toBe(
      '1 of 2',
    );
    // An unsupplied placeholder stays visible rather than blanking: a visible `{total}` is a
    // searchable defect, an empty gap is a sentence that reads as finished and says something
    // false.
    expect(resolveText('en', 'flashcard.position', { count: 2, values: { n: 1 } })).toBe(
      '1 of {total}',
    );
  });

  it('does not throw on an unusable language tag', () => {
    expect(resolveText('not a tag!!', 'flashcard.flip.label', { count: 1 })).toBe(
      'flashcard.flip.label',
    );
  });
});

describe('the custom elements manifest agrees with the module', () => {
  // The manifest is hand-written — this package installs no analyser, and adding one would
  // mean a new external dependency for a file this size. Hand-written means it can drift, so
  // the drift is what is checked: a manifest that describes exports the module does not have
  // is worse than no manifest, because a registry publishes it as fact.

  it('is emitted as a build output rather than published beside one unverified', () => {
    const module = MANIFEST.modules[0];
    expect(MANIFEST.schemaVersion).toBe('2.1.0');
    expect(module.path).toBe('src/index.js');
  });

  it('names exactly the module’s own exports, in both directions', () => {
    const declared = MANIFEST.modules[0].exports.map((entry) => entry.name).sort();
    const actual = Object.keys(widget).sort();
    expect(declared).toEqual(actual);
  });

  it('names the same tag name the module suggests', () => {
    const [declaration] = MANIFEST.modules[0].declarations;
    expect(declaration.tagName).toBe(widget.suggestedTagName);
  });

  it('records the custom-element declaration', () => {
    const [declaration] = MANIFEST.modules[0].declarations;
    expect(declaration.customElement).toBe(true);
    expect(declaration.name).toBe('WidgetClass');
  });

  it('describes every field the class declares, and no field it does not', () => {
    // BOTH DIRECTIONS. A manifest missing a property is a consumer that never learns to set
    // it; a manifest naming one that does not exist is a consumer setting a property nothing
    // reads, and neither failure announces itself.
    const [declaration] = MANIFEST.modules[0].declarations;
    const described = declaration.members
      .filter((member) => member.kind === 'field' && member.static !== true)
      .map((member) => member.name)
      .sort();
    void widget.WidgetClass.observedAttributes;
    expect(described).toEqual([...widget.WidgetClass.elementProperties.keys()].sort());
  });

  it('describes the focus method the element contract requires', () => {
    const [declaration] = MANIFEST.modules[0].declarations;
    const methods = declaration.members
      .filter((member) => member.kind === 'method')
      .map((member) => member.name);
    expect(methods).toContain('focus');
  });

  it('publishes every exposed part the template actually exposes', () => {
    // The names are OPTIONAL by contract — a widget that exposes no part at all is fully
    // conformant, and making one mandatory would put a styling hook into the conformance gate.
    // What is checked is that the published list and the template agree, because a published
    // name nothing exposes is a theming contract that silently does nothing.
    const [declaration] = MANIFEST.modules[0].declarations;
    const published = declaration.cssParts.map((part) => part.name).sort();
    // The three notice parts are the base's, drawn for the empty and error notices.
    const exposed = [
      ...new Set([
        ...[...CODE.matchAll(/part="([a-z-]+)"/g)].map((m) => m[1]),
        ...Object.values(NOTICE_PARTS),
        // The recording button is the shared one, drawn by `clipButton` in the base's media
        // module, which names its own part.
        'clip',
      ]),
    ].sort();
    expect(published).toEqual(exposed);
  });
});
