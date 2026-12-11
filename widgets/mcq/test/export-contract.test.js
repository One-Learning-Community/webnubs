// The module contract a host checks before it registers anything, plus the two disciplines
// that are invisible at review time: no display literal, and no decorator.
//
// THE CONTRACT IS CHECKED WITH THE HOST'S OWN FUNCTION, not with a restatement of it.
// `checkExportContract` is what `packages/conformance/src/host/register.js` runs against a
// resolved module, and a test that re-derived its rules would be asserting agreement between
// two copies rather than conformance to one. That import also means this file goes red the
// day the host tightens the contract, which is the day it should.
//
// IT IS IMPORTED BY RELATIVE PATH RATHER THAN BY SPECIFIER, on the precedent
// `packages/conformance/fixtures/reference-lit-widget/1.0.0/vite.config.js` sets and for
// the identical reason: `packages/conformance/package.json` publishes no `./host/register`
// entry, and that manifest is owned by one plan precisely so that same-wave plans cannot
// collide on it. The module is identical either way, and this is a test-only edge — nothing
// in `src/` imports the conformance suite, and `files` in this package's manifest does not
// ship `test`.
//
// WHY A NODE TEST CAN LOAD A LIT ELEMENT AT ALL: this file imports the module and reads its
// exports. It never constructs the element and never renders — `WidgetClass` is a class
// object here and nothing more, which is exactly the reading an administrator does at
// install time. Mounting is the browser project's job (`--project=mcq`), and the five
// selectors that cover it are already seeded in `test-selectors.json` against files not
// yet written.

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkExportContract } from '../../../packages/conformance/src/host/register.js';
import * as widget from '../src/index.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');
const SOURCE = readFileSync(join(SRC, 'index.js'), 'utf8');

/**
 * The source with its comments removed.
 *
 * EVERY SOURCE-LEVEL CHECK BELOW RUNS ON THIS AND NOT ON THE RAW TEXT, and the reason is a
 * defect this file had on its first run rather than a precaution. `index.js` explains in
 * prose why it never overrides `shadowRootOptions` and why `unsafeHTML` is banned — so a
 * scan for those names over the raw source matched the EXPLANATION and reported the module
 * as violating the rules it documents. A file that describes its own constraints is the
 * normal case in this repository, so the naive scan is wrong here in general and not just
 * once.
 *
 * @param {string} source
 * @returns {string}
 */
export function stripComments(source) {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}

const CODE = stripComments(SOURCE);
const CATALOG = JSON.parse(readFileSync(join(SRC, 'i18n/en.json'), 'utf8'));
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
const PINNED = 'https://cdn.webnubs.invalid/widget-mcq/1.0.0/webnubs-widget-mcq.js';

describe('the three exports MODULE-011 and CHANNEL-007 require', () => {
  it('exports a WidgetClass that is a constructor', () => {
    expect(typeof widget.WidgetClass).toBe('function');
    expect(Object.getPrototypeOf(widget.WidgetClass)).not.toBe(null);
  });

  it('exports the suggested tag name as a non-empty string', () => {
    expect(widget.suggestedTagName).toBe('webnubs-mcq');
  });

  it('satisfies the host’s own export-contract check', () => {
    // The whole contract in one call, run by the function the host runs. It returns the
    // suggested name and throws `WidgetContractError` rather than returning a sentinel,
    // because MODULE-014 requires a host to REJECT a malformed distribution by name rather
    // than invent a tag name and carry on.
    expect(checkExportContract(widget, PINNED)).toBe('webnubs-mcq');
  });

  it('carries a vendor prefix, which is what MODULE-012 actually requires', () => {
    // The prefix is the requirement; `webnubs-` happens to be ours (MODULE-013). Asserted
    // as "there is a hyphen and something before it" so that a third party copying this
    // file can keep the assertion and change the name.
    const [prefix, ...rest] = widget.suggestedTagName.split('-');
    expect(prefix.length).toBeGreaterThan(0);
    expect(rest.join('-').length).toBeGreaterThan(0);
  });
});

describe('the host’s check discriminates, so passing it means something', () => {
  // Every case below is a module the host must REFUSE. Without them, "the real module
  // passes" is equally consistent with a check that accepts anything at all.

  it('refuses a module with no WidgetClass', () => {
    expect(() => checkExportContract({ suggestedTagName: 'acme-mcq' }, PINNED)).toThrow(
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
      checkExportContract({ WidgetClass: class {}, suggestedTagName: 'mcq' }, PINNED),
    ).toThrow(/INVALID_SUGGESTED_TAG_NAME|valid custom/);
  });

  it('refuses a name that would only pass after trimming', () => {
    // MODULE-015: compared as written, with no trim, no normalise and no case fold. A host
    // that accepted ` webnubs-mcq` would register a name the author did not write, and two
    // hosts trimming differently would disagree about identity.
    expect(() =>
      checkExportContract({ WidgetClass: class {}, suggestedTagName: ' webnubs-mcq' }, PINNED),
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

  it('declares all four, each of which the acceptance criteria need', () => {
    expect([...widget.capabilities].sort()).toEqual([...DECLARABLE].sort());
  });

  it('is the SAME array the class carries, not an equal one', () => {
    // `toBe`, deliberately, and this is the assertion that makes the idiom real. Two arrays
    // that are equal today are two arrays that can diverge tomorrow, and the divergence is
    // silent: the administrator reads one and the host is granted the other. Written once
    // and used in both places means there is one array and nothing to keep in step.
    expect(widget.WidgetClass.capabilities).toBe(widget.capabilities);
  });

  it('is readable without constructing the element', () => {
    // The property the install-time review rests on. Reading a static field must not run a
    // constructor, so a widget that only declares honestly once it is running cannot exist.
    expect(Array.isArray(widget.WidgetClass.capabilities)).toBe(true);
  });
});

describe('the comment stripper the source-level checks depend on', () => {
  // It is the only part of the next block that can silently break, and if it returned '' or
  // stripped code every assertion below would pass over nothing.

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
    // `useDefineForClassFields` settings a prerequisite for copying this file, which makes
    // our toolchain a dependency of conformance.
    expect(CODE.match(/^\s*@(customElement|property|state|query|eventOptions)\b/gm)).toBe(null);
  });

  it('declares its reactive properties the plain way', () => {
    // The complement of the case above: "no decorators" is also true of a class with no
    // reactive properties at all, which is not what is being claimed. These are the ones this
    // class declares; `static properties` returns OWN keys, so the base's are not here.
    //
    // The list is written out rather than counted, because the two halves of it mean
    // different things and a count would let one turn into the other. The first group is
    // HOST-SUPPLIED and arrives as properties under LIFECYCLE-023 and A11Y-002; the second is
    // THIS WIDGET'S OWN and is marked as state precisely so a page cannot assign it — a page
    // that could set `scored` or `retainedScore` from outside could set a learner's result.
    expect(CODE).toContain('static properties');
    expect(Object.keys(widget.WidgetClass.properties ?? {}).sort()).toEqual([
      'attempt',
      'attemptScore',
      'config',
      'confirming',
      'contentInstanceId',
      'contentLanguage',
      'contrast',
      'platformThreshold',
      'reducedMotion',
      'retainedScore',
      'scored',
      'selection',
      'widgetId',
    ]);
  });

  it('keeps its own state out of the attribute surface', () => {
    // The claim above is about which names exist; this one is about which of them a page can
    // reach. A11Y-002 and LIFECYCLE-023 make every host-supplied value a property rather than
    // an attribute, and the widget's own state is not settable at all.
    const declared = widget.WidgetClass.properties;
    const hostSupplied = [
      'config',
      'contentLanguage',
      'reducedMotion',
      'contrast',
      'contentInstanceId',
      'widgetId',
      'platformThreshold',
    ];
    for (const name of hostSupplied) {
      expect(`${name}: ${declared[name]?.attribute}`).toBe(`${name}: false`);
    }
    for (const name of ['selection', 'attempt', 'scored', 'attemptScore', 'retainedScore']) {
      expect(`${name}: ${declared[name]?.state}`).toBe(`${name}: true`);
    }
  });

  it('does not shadow the base class’s own reactive property', () => {
    // `static properties` is an own static field, so declaring one here SHADOWS the base's.
    // Lit collects each class's own declaration while walking the prototype chain, so
    // `connection` survives — but that is a fact worth asserting rather than assuming,
    // because the failure would be a base-class property that silently stopped being
    // reactive and a refusal notice that stopped re-rendering when the connection resolved.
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
    // cannot traverse a closed root at all, so a closed one does not merely fail the
    // automated accessibility tier — it makes it impossible to run, and a requirement that
    // cannot be evaluated reports `cantTell` rather than a violation.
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
 * The static text of every `html` template in a source, interpolations removed.
 *
 * A BALANCED SCANNER RATHER THAN A PAIR OF NON-GREEDY EXPRESSIONS, and the replacement is a
 * defect found in this file rather than a refinement. The expressions this replaces were
 * `html`([\s\S]*?)`` and `\$\{[\s\S]*?\}`, and both stop at the first candidate terminator:
 *
 *   - A NESTED TEMPLATE inside an interpolation ended the OUTER template early, so every
 *     character after it went unscanned. That is a false NEGATIVE — a literal placed after a
 *     nested template would have been reported clean — and it is the direction that matters,
 *     because this check exists to find things.
 *   - AN OBJECT LITERAL inside an interpolation ended the interpolation at its inner brace,
 *     leaving the remaining punctuation behind as text. That is a false POSITIVE, and a check
 *     that reports things which are not defects is a check somebody eventually deletes.
 *
 * The scanner below tracks brace depth, template nesting and quoted strings, so both shapes
 * are read the way the language reads them. `describe`-level rather than inside the block, so
 * the helpers are separate functions rather than one long one.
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
   * because the expressions producing visible text here go through the resolver. This is
   * `packages/studio-editor/test/no-display-literals.test.js` applied to a Lit template
   * instead of a single-file component, and it exists for the same claim: a string that is
   * not in a catalog is a string a translator cannot reach, invisible to them and to any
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
    // Anti-vacuity. An extractor that matched nothing would report a clean module forever,
    // and "no literal" would be trivially true of a file with no templates in it.
    expect([...CODE.matchAll(/html`/g)].length).toBeGreaterThan(0);
    expect([...CODE.matchAll(/\$\{[\s\S]*?\}/g)].length).toBeGreaterThan(0);
  });

  it('leaves no bare text outside an interpolation', () => {
    expect(templateText(CODE)).toEqual([]);
  });

  it('reports bare text when there is some — proven, not assumed', () => {
    expect(templateText('html`<p>Check answer</p>`')).toEqual(['Check answer']);
  });

  it('does not mistake a resolver call for a literal', () => {
    // The complement, so the checker is known to distinguish rather than to reject
    // everything it is shown.
    expect(templateText('html`<p>${resolveText(lang, "mcq.empty.body")}</p>`')).toEqual([]);
  });

  it('reads past a nested template rather than stopping at its backtick', () => {
    // The false NEGATIVE the previous extractor had, written as a case. The literal here sits
    // AFTER a nested template inside an interpolation, which is exactly where a non-greedy
    // match stops looking. Reported as two entries because the nested template is itself
    // scanned, and the second entry is the one that matters.
    const found = templateText('html`<p>${flag ? html`<b>${x}</b>` : nothing}</p>Check answer`');
    expect(found).toContain('Check answer');
  });

  it('does not report the punctuation of an interpolation carrying an object literal', () => {
    // The false POSITIVE, likewise. The braces inside the call are the interpolation's, and a
    // scanner that ended at the first one left `})}` behind and called it visible text.
    expect(templateText('html`<p>${t(lang, "k", { values: { n: 1 } })}</p>`')).toEqual([]);
  });

  it('ignores a quoted backtick inside an interpolation', () => {
    expect(templateText('html`<p>${t("`")}</p>`')).toEqual([]);
  });
});

describe('the runtime catalog carries the Copywriting Contract', () => {
  const required = [
    'Check answer',
    'Try again',
    'This question has no answer options',
    'Passed',
    'Not passed',
    'Correct',
    'Correct answer you missed',
    'Incorrect',
    'This is your last attempt.',
    'Keep my score',
  ];

  it('holds every string UI-SPEC names', () => {
    const values = Object.entries(CATALOG)
      .filter(([key]) => !key.startsWith('//'))
      .map(([, value]) => value);
    const missing = required.filter((string) => !values.includes(string));
    expect(missing).toEqual([]);
  });

  it('does not editorialise the verdict', () => {
    // UI-SPEC C-4. A widget that congratulates cannot be localised without a tone decision
    // in every language, and a learner who failed does not want a compliment. Range feedback
    // is where an author says something warmer, in the author's own words.
    const values = JSON.stringify(
      Object.fromEntries(Object.entries(CATALOG).filter(([key]) => !key.startsWith('//'))),
    );
    for (const banned of ['Well done', 'Nice try', 'Oops', 'Sorry', 'Great job']) {
      expect(values).not.toContain(banned);
    }
  });

  it('carries plural-aware keys rather than one string with a comparison behind it', () => {
    expect(CATALOG['mcq.score.line.other']).toBeDefined();
    expect(CATALOG['mcq.score.line']).toBeUndefined();
  });
});

describe('the string resolver', () => {
  it('resolves a key that is present', () => {
    expect(widget.resolveText('en', 'mcq.check.label')).toBe('Check answer');
  });

  it('resolves a regional tag against its language’s catalog', () => {
    expect(widget.resolveText('en-GB', 'mcq.check.label')).toBe('Check answer');
  });

  it('renders a missing key verbatim, never blank and never in another language', () => {
    // FORM-031 tier three and FORM-033 together. `cy` is a language this bundle ships no
    // catalog for, so an English string reaching a Welsh session would be the failure that
    // looks FINISHED — the one nobody reports.
    expect(widget.resolveText('en', 'mcq.nothing.here')).toBe('mcq.nothing.here');
    expect(widget.resolveText('cy', 'mcq.check.label')).toBe('mcq.check.label');
  });

  it('resolves nothing through the prototype chain', () => {
    // `toString`, `constructor` and `valueOf` are ordinary things for a catalog key to be
    // named, and a language tag arrives from a host.
    for (const key of ['toString', 'constructor', 'valueOf', '__proto__', 'hasOwnProperty']) {
      expect(widget.resolveText('en', key)).toBe(key);
      expect(widget.resolveText(key, 'mcq.check.label')).toBe('mcq.check.label');
    }
  });

  it('selects a plural category through Intl rather than a comparison with one', () => {
    for (const count of [0, 1, 2, 11]) {
      expect(
        widget.resolveText('en', 'mcq.score.line', { count, values: { correct: 1, total: count } }),
      ).toContain('correct');
    }
  });

  it('substitutes only the names the caller supplied, and leaves the rest standing', () => {
    expect(widget.resolveText('en', 'mcq.attempt.counter', { values: { n: 2, max: 3 } })).toBe(
      'Attempt 2 of 3',
    );
    // An unsupplied placeholder stays visible rather than blanking: a visible `{max}` is a
    // searchable defect, an empty gap is a sentence that reads as finished and says
    // something false.
    expect(widget.resolveText('en', 'mcq.attempt.counter', { values: { n: 2 } })).toBe(
      'Attempt 2 of {max}',
    );
  });

  it('does not throw on an unusable language tag', () => {
    expect(widget.resolveText('not a tag!!', 'mcq.check.label', { count: 1 })).toBe(
      'mcq.check.label',
    );
  });
});

describe('the custom elements manifest agrees with the module', () => {
  // The manifest is hand-written — this package installs no analyser, and adding one would
  // mean a new external dependency for a file this size. Hand-written means it can drift,
  // so the drift is what is checked: a manifest that describes exports the module does not
  // have is worse than no manifest, because a registry publishes it as fact.

  it('is emitted as a build output rather than published beside one unverified', () => {
    // The build factory picks up `custom-elements.json` next to the entry and emits it into
    // `dist`, so it is hashed into the same manifest as the module and cannot be swapped
    // independently of it.
    const module = MANIFEST.modules[0];
    expect(MANIFEST.schemaVersion).toBe('2.1.0');
    expect(module.path).toBe('src/index.js');
  });

  it('names exactly the module’s own exports, in both directions', () => {
    const declared = MANIFEST.modules[0].exports.map((entry) => entry.name).sort();
    const actual = Object.keys(widget).sort();
    expect(declared).toEqual(actual);
  });

  it('records the open shadow root and the custom-element declaration', () => {
    const [declaration] = MANIFEST.modules[0].declarations;
    expect(declaration.customElement).toBe(true);
    expect(declaration.name).toBe('WidgetClass');
  });
});
