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
// `packages/conformance/fixtures/reference-lit-widget/2.0.0/vite.config.js` sets and for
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
import { createTextResolver } from '@webnubs/widget-base/text';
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
    // class and the base declare, read from the merged table.
    //
    // The list is written out rather than counted, because the two halves of it mean
    // different things and a count would let one turn into the other. The first group is
    // HOST-SUPPLIED and arrives as properties under LIFECYCLE-023 and A11Y-002; the second is
    // THIS WIDGET'S OWN and is marked as state precisely so a page cannot assign it — a page
    // that could set `scored` or `retainedScore` from outside could set a learner's result.
    expect(CODE).toContain('static properties');
    // The six host inputs are declared once, by the base, and arrive here through Lit's merged
    // table (`elementProperties`); `observedAttributes` is what finalizes the class. This
    // module's own declaration adds `platformThreshold` and the widget's own state.
    void widget.WidgetClass.observedAttributes;
    expect([...widget.WidgetClass.elementProperties.keys()].sort()).toEqual([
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
    void widget.WidgetClass.observedAttributes;
    const declared = Object.fromEntries(widget.WidgetClass.elementProperties);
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
    expect(PREFIX).toBe('mcq.');
    const keys = Object.keys(CATALOG).filter((key) => !key.startsWith('//'));
    expect(keys.filter((key) => !key.startsWith(PREFIX))).toEqual([]);
  });

  it('resolves a key that is present', () => {
    expect(resolveText('en', 'mcq.check.label')).toBe('Check answer');
  });

  it('resolves a regional tag against its language’s catalog', () => {
    expect(resolveText('en-GB', 'mcq.check.label')).toBe('Check answer');
  });

  it('renders a missing key verbatim, never blank and never in another language', () => {
    // FORM-031 tier three and FORM-033 together. `cy` is a language this bundle ships no
    // catalog for, so an English string reaching a Welsh session would be the failure that
    // looks FINISHED — the one nobody reports.
    expect(resolveText('en', 'mcq.nothing.here')).toBe('mcq.nothing.here');
    expect(resolveText('cy', 'mcq.check.label')).toBe('mcq.check.label');
  });

  it('resolves nothing through the prototype chain', () => {
    // `toString`, `constructor` and `valueOf` are ordinary things for a catalog key to be
    // named, and a language tag arrives from a host. A missing key renders as the key in
    // full, namespace included.
    for (const key of ['toString', 'constructor', 'valueOf', '__proto__', 'hasOwnProperty']) {
      expect(resolveText('en', key)).toBe(`${PREFIX}${key}`);
      expect(resolveText(key, 'mcq.check.label')).toBe('mcq.check.label');
    }
  });

  it('selects a plural category through Intl rather than a comparison with one', () => {
    for (const count of [0, 1, 2, 11]) {
      expect(
        resolveText('en', 'mcq.score.line', { count, values: { correct: 1, total: count } }),
      ).toContain('correct');
    }
  });

  it('substitutes only the names the caller supplied, and leaves the rest standing', () => {
    expect(resolveText('en', 'mcq.attempt.counter', { values: { n: 2, max: 3 } })).toBe(
      'Attempt 2 of 3',
    );
    // An unsupplied placeholder stays visible rather than blanking: a visible `{max}` is a
    // searchable defect, an empty gap is a sentence that reads as finished and says
    // something false.
    expect(resolveText('en', 'mcq.attempt.counter', { values: { n: 2 } })).toBe(
      'Attempt 2 of {max}',
    );
  });

  it('does not throw on an unusable language tag', () => {
    expect(resolveText('not a tag!!', 'mcq.check.label', { count: 1 })).toBe('mcq.check.label');
  });

  it('carries exactly the keys this widget asks for, in both directions', () => {
    // BOTH DIRECTIONS, and the second is the half nobody checks: a stale key is a string a
    // translator is asked to translate for a surface that no longer exists. Three spellings sit
    // between the module's requests and the catalog's keys, all of them this widget's own: the
    // resolver appends a plural CATEGORY to `score.line`; the markers are named in
    // `feedback.js`; and the base asks for the notices and the two console lines itself. Each
    // is normalised to a stem before the sets are compared.
    const keys = Object.keys(CATALOG).filter((key) => !key.startsWith('//'));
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
    const conditional = [...CODE.matchAll(/'((?:verdict)\.(?:pass|fail))'/g)].map(
      (match) => match[1],
    );
    const markers = [
      ...stripComments(readFileSync(join(SRC, 'feedback.js'), 'utf8')).matchAll(
        /'(marker\.[a-z]+)'/g,
      ),
    ].map((match) => match[1]);
    expect(direct.length).toBeGreaterThan(0);
    expect([...new Set(conditional)].sort()).toEqual(['verdict.fail', 'verdict.pass']);
    expect(markers).toHaveLength(3);
    const asked = new Set(
      [...direct, ...conditional, ...markers, ...BASE_KEYS].map((key) => `${PREFIX}${key}`),
    );
    const held = new Set(keys.map(stem));
    expect([...asked].sort()).toEqual([...held].sort());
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

describe('the plumbing the widget core replaced is gone, not merely unused', () => {
  it('has none of the old host, restore, focus or notice machinery in its source', () => {
    for (const gone of [
      'connectHost',
      'createRestore',
      'createTextResolver',
      'createConfigGate',
      'renderWidget',
      'renderNotice',
      'renderRichText',
      'pendingFocus',
      'applyPendingFocus',
      'this.calls',
      'this.restore',
      'this.attemptUnderway',
      'markdown-lit',
    ]) {
      expect(CODE, gone).not.toContain(gone);
    }
  });

  it('reaches every capability through the base, at a real call site', () => {
    // A declared `state.read` is what makes the core read the stored record; `this.save()`
    // writes it, `this.record(` sends telemetry and `this.announce(` speaks.
    expect(CODE).toMatch(/static state = \{[^}]*?\bread\(/);
    expect(CODE).toContain('this.save({ attempt: this.attempt })');
    expect(CODE).toMatch(/this\.record\('/);
    expect(CODE).toMatch(/this\.announce\(/);
  });

  it('declares the unconfigured and empty rules the old element rendered', () => {
    expect(widget.WidgetClass.unconfigured).toBe('invalid');
    expect(widget.WidgetClass.empty({ options: [] })).toBe(true);
    expect(widget.WidgetClass.empty({ options: [{ id: 'a' }] })).toBe(false);
    expect(widget.WidgetClass.empty({})).toBe(false);
  });
});

describe('no learner-chosen text reaches a markup sink — the closed set', () => {
  // THE GUARANTEE. Authored Markdown is the only text this widget turns into DOM nodes, and it
  // does so at exactly three places, each written inline from a local bound once to a value the
  // AUTHOR configured: the stem, an option's label, and the band feedback. What a learner
  // chooses (the selection, the option the keys land on, the stored record) never reaches a
  // sink, and no route exists by which it could: there is no helper taking a parameter, no
  // computed member access, no assignment to the element's own host inputs, and no way to
  // reach the renderer except the one import line. (The sinks are `@webnubs/markdown-dom`'s
  // `block` and `inline`, memoised by `this.memo`; they replaced the `parseBlock` +
  // `renderMarkdown` pair of the Lit renderer.)

  const norm = (code) => code.replace(/\s+/g, ' ');
  const count = (code, pattern) => (code.match(pattern) ?? []).length;

  const HELPERS = ['bands.js', 'feedback.js', 'keys-multiple.js', 'score.js', 'state.js'];
  const helperCode = () =>
    HELPERS.map((name) => [
      name,
      // The multiple-answer keys moved to widget-base on 2026-12-25; they are still scanned.
      stripComments(
        readFileSync(
          name === 'keys-multiple.js'
            ? join(SRC, '../../../packages/widget-base/src', name)
            : join(SRC, name),
          'utf8',
        ),
      ),
    ]);

  /** The body of one method: from its signature to the next method at the same indent. */
  function methodBody(code, signature) {
    const at = code.indexOf(`  ${signature}`);
    if (at === -1) return '';
    const rest = code.slice(at + signature.length);
    const end = rest.search(/\n {2}[A-Za-z]\w*\(.*\) \{\n/);
    return end === -1 ? code.slice(at) : code.slice(at, at + signature.length + end);
  }

  const trimmedLines = (code) => code.split('\n').map((line) => line.trim());
  const lineMatches = (code, pattern) => trimmedLines(code).filter((line) => pattern.test(line));
  /** Every line that names a learner-controlled value. */
  const LEARNER_WORDS =
    /\b(selection|selectedIds|attempt|attemptScore|retainedScore|event|model|value|dataset|target|currentTarget)\b|\.key\b/;
  /** Equal as sets of distinct lines: order and repeats of an allowed line do not matter. */
  const sameSet = (found, allowed) =>
    JSON.stringify([...new Set(found)].sort()) === JSON.stringify([...new Set(allowed)].sort());
  const learnerLines = (code) => lineMatches(code, LEARNER_WORDS);

  /** Primitives that read or write an object without naming the property, or that escape `this`. */
  const REFLECTION_BANS = [
    ['Reflect', /\bReflect\b/g],
    ['Proxy', /\bProxy\b/g],
    ['Object.define*', /Object\.defineP\w+/g],
    ['Object.values/entries/keys', /Object\.(?:values|entries|keys|fromEntries)\b/g],
    ['Object.getOwnProperty*', /Object\.getOwnProperty\w+/g],
    ['Object.assign', /Object\.assign\b/g],
    ['Object.setPrototypeOf, create', /Object\.(?:setPrototypeOf|create|getPrototypeOf)\b/g],
    ['spread of this', /\.\.\.this(?![\w.$])/g],
    ['constructor, prototype, __proto__', /\.constructor\b|\bprototype\b|__proto__/g],
    ['global objects', /\b(?:globalThis|window|document|self|top|parent)\b/g],
    ['Symbol, WeakMap, WeakRef, Map, Set stores', /\b(?:Symbol|WeakMap|WeakRef|Map)\b/g],
    ['getters and setters', /\b(?:get|set)\s+\w+\s*\(/g],
  ];

  const LEARNER_LINES = [
    'write: (model, config) => encodeStateValue(model, policyOf(config)),',
    'read(value, config) {',
    'const result = decodeState(value, optionsOf(config));',
    ': { discarded: false, model: result.model };',
    'selection: { state: true },',
    'attempt: { state: true },',
    'attemptScore: { state: true },',
    'retainedScore: { state: true },',
    'this.selection = [];',
    'this.attempt = 1;',
    'this.attemptScore = undefined;',
    'this.retainedScore = undefined;',
    'this.selection = this.selection.includes(option.id)',
    '? this.selection.filter((id) => id !== option.id)',
    ': [...this.selection, option.id];',
    'this.selection = [option.id];',
    'const score = scoreSelection(this.selection, options);',
    'this.attemptScore = score;',
    'this.retainedScore = applyScorePolicy(this.scorePolicy(), this.retainedScore, score);',
    'const chosen = this.selection.includes(option.id);',
    "this.record('result.scored', { score: this.retainedScore, complete: true });",
    "if (this.scorePolicy() === 'latest' && typeof this.retainedScore === 'number') {",
    'this.attempt += 1;',
    'onConfirmKeyDown(event) {',
    "if (event.key !== 'Escape') return;",
    'event.preventDefault();',
    'this.save({ attempt: this.attempt });',
    'selectedIds: this.selection,',
    'attempt: this.attempt,',
    'retainedScore: this.retainedScore,',
    'restoreState(model) {',
    'this.selection = [...model.selectedIds];',
    'this.attempt = model.attempt;',
    'this.retainedScore = model.retainedScore;',
    'this.scored = model.scored === true;',
    'if (model.selectedIds.length > 0 || model.scored === true) this.resumeAttempt();',
    'if (this.scored) this.attemptScore = scoreSelection(this.selection, this.optionList());',
    "const counter = this.text('attempt.counter', { n: this.attempt, max });",
    'const isFinal = !this.scored && this.attempt >= max;',
    '<p class="meta">${counter}${isFinal ? html` ${this.text(\'attempt.final\')}` : nothing}</p>',
    'if (max !== null && this.attempt >= max) return nothing;',
    'const score = this.formatScore(this.retainedScore);',
    '<div class="confirm" @keydown=${(event) => this.onConfirmKeyDown(event)}>',
    'const found = keys.filter((option) => this.selection.includes(option.id)).length;',
    'const passed = threshold === undefined ? null : this.attemptScore >= threshold;',
    'const band = selectBand(this.derivedBands(), this.attemptScore);',
  ];
  const CONFIG_LINES = [
    'function hasNoOptions(config) {',
    "const options = readOwn(config, 'options');",
    // The one shape the widget insists on itself, read and never written (FORM-055).
    'static extraChecks = (config) =>',
    "Array.isArray(readOwn(config, 'options'))",
    'function optionsOf(config) {',
    "const authored = readOwn(config, 'options');",
    'function policyOf(config) {',
    "const policy = readOwn(config, 'scorePolicy');",
    'write: (model, config) => encodeStateValue(model, policyOf(config)),',
    'read(value, config) {',
    'const result = decodeState(value, optionsOf(config));',
    'return optionsOf(this.config);',
    "return readOwn(this.config, 'multipleAnswer') === true;",
    'return policyOf(this.config);',
    'return attemptLimit(this.config);',
    "const authored = readOwn(this.config, 'feedbackBands');",
    "const stem = readOwn(this.config, 'stem');",
    "readOwn(this.config, 'passThreshold'),",
  ];
  const EVENT_LINES = [
    '@click=${() => this.submitAttempt()}',
    '@click=${() => this.requestRetry()}',
    '@click=${() => this.retry()}',
    '@click=${() => this.cancelRetry()}',
    '@click=${() => this.activateOption(index)}',
    '<div class="confirm" @keydown=${(event) => this.onConfirmKeyDown(event)}>',
    'onConfirmKeyDown(event) {',
    'onActivate: (option, index) => this.activateOption(index),',
  ];
  const DOM_LINES = [
    "const region = root.querySelector('.feedback');",
    "const options = [...root.querySelectorAll('.option')];",
    "return root.querySelector('.control');",
    'const root = this.renderRoot;',
    "const group = root === null || root === undefined ? null : root.querySelector('.options');",
    "this.detachKeys = attach(group, () => root.querySelectorAll('.option'), {",
  ];
  const OPTION_LIST_SITES = [
    'const options = this.optionList();',
    'const options = this.optionList();',
    'if (this.scored) this.attemptScore = scoreSelection(this.selection, this.optionList());',
    'const options = this.optionList();',
    'const options = this.optionList();',
    'const options = this.optionList();',
  ];
  const BANDS_LINES = [
    'this.bands = [];',
    'if (this.bandSource === authored) return this.bands;',
    'this.bands = deriveBands(authored);',
    'this.bands = [];',
    'return this.bands;',
  ];
  const PUSH_LINES = [
    'options.push({ id: option.id, label: option.label, correct: option.correct === true });',
    "if (marker === 'correct' || marker === 'missed') classes.push('option--correct');",
    "if (marker === 'incorrect') classes.push('option--incorrect');",
    'if (marker !== null) classes.push(`is-${marker}`);',
    "else if (chosen && !this.scored) classes.push('is-selected');",
  ];

  /**
   * Every way the closed set can be broken, as a list of the pins that fail. Empty is clean. The
   * checks run on the code it is given, so the same function proves the real module clean and
   * every manufactured violation dirty.
   *
   * @param {string} code Comment-stripped source of `index.js`.
   * @param {Array<[string, string]>} [helpers] Comment-stripped helper modules.
   * @returns {string[]}
   */
  function closedSetViolations(code, helpers = helperCode()) {
    const flat = norm(code);
    const activity = methodBody(code, 'renderActivity() {');
    const failed = [];
    const expect_ = (name, ok) => {
      if (!ok) failed.push(name);
    };

    // (a) The sink calls are exactly these three expressions, each memoised under its own key.
    const sinks = [...flat.matchAll(/\b(block|inline)\(/g)].map((match) => match[1]);
    expect_('three sink calls', sinks.join() === 'block,inline,block');
    for (const call of [
      "this.memo('stem', stemSource, () => block(stemSource, LINKS))",
      'this.memo(`option:${option.id}`, label, () => inline(label, LINKS))',
      'this.memo(`band:${band.from}`, bandText, () => block(bandText, LINKS))',
    ]) {
      expect_(`exact call ${call}`, count(flat, new RegExp(escape(call), 'g')) === 1);
    }

    // (b) Each source is bound once, to the author's configured text and nothing else.
    const bindings = (name) => flat.match(new RegExp(`const ${name} = [^;]*;`, 'g')) ?? [];
    expect_(
      'stem binding',
      bindings('stem').join() === "const stem = readOwn(this.config, 'stem');",
    );
    expect_(
      'stemSource binding',
      bindings('stemSource').join() === "const stemSource = typeof stem === 'string' ? stem : '';",
    );
    expect_(
      'label binding',
      bindings('label').join() ===
        "const label = typeof option.label === 'string' ? option.label : '';",
    );
    expect_(
      'bandText binding',
      bindings('bandText').join() ===
        "const bandText = band !== null && typeof band.feedback === 'string' ? band.feedback : null;",
    );
    // …and the option the label comes from is the configured list's entry, via one reader.
    expect_(
      'option reader',
      count(flat, /options\.push\(\{ id: option\.id, label: option\.label, correct: /g) === 1,
    );

    // (b2) THE BAND REACHES THE SINK ONLY THROUGH `selectBand` OVER THE DERIVED BANDS, and the
    // bands come only from the configured `feedbackBands`. Each link is pinned exactly.
    expect_(
      'band binding',
      count(flat, /const band = selectBand\(this\.derivedBands\(\), this\.attemptScore\);/g) ===
        1 && count(flat, /const band = /g) === 1,
    );
    expect_(
      'bands source',
      count(flat, /const authored = readOwn\(this\.config, 'feedbackBands'\);/g) === 1 &&
        count(flat, /this\.bands = deriveBands\(authored\);/g) === 1,
    );
    expect_('options source', count(flat, /const authored = readOwn\(config, 'options'\);/g) === 1);
    // THE OPTION ROW IS NOT A METHOD: it is the one `options.map` callback, so there is no
    // callable route that hands an option (or an object an attacker built) to the label chain.
    expect_('no renderOption', !/renderOption/.test(code));
    expect_(
      'one options.map callback',
      count(flat, /options\.map\(\(option, index\) => \{/g) === 1 &&
        count(activity, /\.map\(/g) === 1,
    );
    expect_('no Object.fromEntries', count(code, /fromEntries/g) === 0);
    expect_('no computed object key', count(code, /[{,]\s*\[[^\]]*\]\s*:/g) === 0);

    // (c) NO OTHER BINDING OF ANY OF THE NAMES, IN ANY SYNTAX, IS PINNED BY COUNTING TOKENS
    // rather than by listing binding forms: any new binding (destructuring, a parameter, a loop
    // variable, a rename) adds a token and fails here.
    // `stemSource`: its declaration, the memo input and the `block` argument.
    expect_('stemSource tokens', count(code, /\bstemSource\b/g) === 3);
    // `stem`: `const stem`, the `'stem'` configuration key, `typeof stem`, `? stem`, the
    // template's `id="stem"` and `aria-labelledby="stem"`, and the memo key `'stem'`.
    expect_('stem tokens', count(code, /\bstem\b/g) === 7);
    // `bandText`: its declaration, the `=== null` test, the memo input and the `block` argument.
    expect_('bandText tokens', count(code, /\bbandText\b/g) === 4);
    // `label`: the option reader's key and value (2), `const label` and its two reads (3), the
    // memo input and the `inline` argument (2), the `option-label` class (1), and the two
    // `check.label` and `retry.label` catalog keys (2).
    expect_('label tokens', count(code, /\blabel\b/g) === 10);
    // `value` appears only in the stored-record reader: `read(value, config)` and
    // `decodeState(value,`. A third is a new parameter that could carry text.
    expect_('value tokens', count(code, /\bvalue\b/g) === 2);
    // The band and feedback names, counted for the same reason: `band` 7, `bands` 8, `authored` 7,
    // `feedback` 8, `feedbackBands` 1. A new binding or a second object carrying a label or a
    // band adds a token.
    for (const [name, expected] of [
      ['band', 7],
      ['bands', 8],
      ['authored', 7],
      ['feedback', 8],
      ['feedbackBands', 1],
    ]) {
      expect_(`${name} tokens`, count(code, new RegExp(`\\b${name}\\b`, 'g')) === expected);
    }

    // `option` and `options` are counted in `renderActivity` alone, where the row is built: 13 and
    // 4 (the thirteenth is the shared `wn-option` class name). (Elsewhere in the module they are the scoring and keyboard code, which the allowlist
    // below covers line by line.)
    expect_('activity option tokens', count(activity, /\boption\b/g) === 13);
    expect_('activity options tokens', count(activity, /\boptions\b/g) === 4);

    // (h) THE CLASS-LEVEL GUARD: LEARNER INPUT IS READ ON AN ALLOWLIST OF LINES. Every route to a
    // sink starts from something the learner controls: the selection, a key event, the index of
    // the option they activated, the stored record they left behind. Any line of the module that
    // mentions one of those words must be one of the lines below, so a NEW line that reads
    // learner input fails here whatever it builds from it, JSON, a clone, a Map, a getter, an
    // alias in a local. This, and not the token counts, is the real guard; the counts above and
    // the exact bindings are belts that name the sinks' own inputs. Changing a line here is a
    // deliberate act that a reviewer sees.
    expect_('learner-input lines', sameSet(learnerLines(code), LEARNER_LINES));
    // The sources of the option list and the bands, and the only places they are read.
    expect_(
      'no JSON, clone or eval',
      count(code, /\bJSON\b|structuredClone|\beval\b|new Function/g) === 0,
    );
    expect_(
      'optionList call sites',
      sameSet(lineMatches(code, /this\.optionList\(/), OPTION_LIST_SITES),
    );
    expect_(
      'optionList body',
      count(flat, /optionList\(\) \{ return optionsOf\(this\.config\); \}/g) === 1,
    );
    expect_('optionsOf tokens', count(code, /\boptionsOf\b/g) === 3);
    expect_('derivedBands tokens', count(code, /\bderivedBands\b/g) === 2);
    expect_('this.bands lines', sameSet(lineMatches(code, /this\.bands\b/), BANDS_LINES));
    expect_('push lines', sameSet(lineMatches(code, /\.push\(/), PUSH_LINES));

    // (i) THE CONFIG IS READ AND NEVER WRITTEN, on the same terms: every line that names `config` or
    // calls `readOwn(` must be one of the lines below. A route that renames a learner value first
    // (so the learner allowlist cannot see it) and then writes it INTO the configuration object,
    // which `readOwn` returns by reference and which `optionsOf` and `derivedBands` read on the
    // next render, has to name the config to do it, and so fails here. The reflection and
    // introspection primitives that could reach the config or the learner's values without the
    // words are banned outright, as is touching the DOM from anywhere but the allowlisted lines.
    expect_('config-side lines', sameSet(lineMatches(code, /\bconfig\b|readOwn\(/), CONFIG_LINES));
    // Every place a DOM event enters the module: the template handlers and any listener. A handler
    // that renames the event first would not trip the word list, so the handlers are listed.
    expect_(
      'event entry lines',
      sameSet(lineMatches(code, /@\w+=|addEventListener|\bon[A-Z]\w*\s*[:(=]/), EVENT_LINES),
    );
    expect_('dom lines', sameSet(lineMatches(code, /querySelector|renderRoot/), DOM_LINES));
    for (const [name, pattern] of REFLECTION_BANS) {
      expect_(`no ${name}`, count(code, pattern) === 0);
    }
    expect_('saveState only at its definition', count(code, /\bsaveState\b/g) === 1);
    // The base's memo is the other place a node could be put in front of a sink: three calls, the three above.
    expect_('memo calls', count(code, /\bthis\.memo\(/g) === 3);

    // (d) THE RENDERER ITSELF IS PINNED BY COUNTING TOKENS, so it cannot be reached by a route
    // that never writes `block(` or `inline(` (a namespace import with a computed member, a
    // dynamic `import()`, a re-export, a computed key, an alias).
    expect_(
      'exact import',
      (code.match(/^import .*@webnubs\/markdown-dom.*$/gm) ?? []).join() ===
        "import { block, httpsOnly, inline } from '@webnubs/markdown-dom';",
    );
    expect_('no renamed sink', !/\b(?:block|inline)\s+as\b/.test(code));
    // `block`: the import specifier and its two calls. `inline`: the specifier and its one call,
    // plus the `?inline` query on the stylesheet import.
    expect_('block tokens', count(code, /\bblock\b/g) === 3);
    expect_('inline tokens', count(code, /\binline\b/g) === 3);
    // `markdown` appears once: in the `@webnubs/markdown-dom` import specifier.
    expect_('markdown tokens', count(code, /markdown/g) === 1);
    // `import` appears 15 times: the fifteen import lines at the top (lit, markdown-dom,
    // widget-base, widget-base/lit, widget-base/ui, widget-base/state, widget-base/attempts,
    // widget-base/keys-single, bands.js, feedback.js, en.json, widget-base/keys-multiple, score.js,
    // state.js, styles.css?inline). A dynamic `import(` or a sixteenth adds one.
    expect_('import tokens', count(code, /\bimport\b/g) === 15);

    // (e) NO CALLABLE ROUTE: no helper that takes the text as a parameter, and no computed member
    // access at all (`this['render' + 'Question'](...)` is how a method is reached without its
    // name appearing).
    expect_('no renderRichText or renderPrompt', !/renderRichText|renderPrompt/.test(code));
    expect_('no computed this[', count(code, /\bthis\s*\??\.?\s*\[/g) === 0);
    expect_('no computed call', count(code, /\)\s*\[\s*['"`]/g) === 0);

    // (f) THE WIDGET NEVER ASSIGNS ITS OWN HOST-SET INPUTS, which are the other way a value
    // could be put where a render reads it.
    expect_('no this.config assignment', count(code, /\bthis\.config\s*=(?!=)/g) === 0);
    expect_('no Object.assign(this', count(code, /Object\.assign\(\s*this\b/g) === 0);
    expect_('no Reflect.set(this', count(code, /Reflect\.set\(\s*this\b/g) === 0);

    // (g) The files this module imports carry no route to the renderer: none names Markdown and
    // none re-exports anything.
    for (const [name, text] of helpers) {
      expect_(`${name} names markdown`, !text.includes('markdown'));
      expect_(
        `${name} re-exports`,
        !/\bexport\s*(?:\*|\{[^}]*\})\s*(?:as\s+\w+\s*)?from\b/.test(text),
      );
    }
    return failed;
  }

  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  it('is clean on the shipped module', () => {
    expect(closedSetViolations(CODE)).toEqual([]);
  });

  it('feeds each sink only the value its own memo key names', () => {
    // The memo KEY is the identity: the stem has its own, an option's is its id, a band's is
    // its lower bound. Never a position and never the text, so two items with the same words
    // each keep a node of their own.
    expect(count(CODE, /this\.memo\(/g)).toBe(3);
    expect([...CODE.matchAll(/this\.memo\(\s*([^,]+),/g)].map((match) => match[1])).toEqual([
      "'stem'",
      '`option:${option.id}`',
      '`band:${band.from}`',
    ]);
  });

  // ── The pins report a violation when there is one — proven, not assumed ──
  const wrapped = (extra) => `${CODE}\n${extra}\n`;

  it('catches the learner’s selection reaching a sink', () => {
    const damaged = wrapped('class X { r() { return block(this.selection.join(" "), LINKS); } }');
    expect(closedSetViolations(damaged)).toContain('three sink calls');
  });

  it('catches an option’s text reaching a sink through a local', () => {
    const damaged = wrapped(
      'class X { r() { const source = this.optionList()[0].label; return inline(source, LINKS); } }',
    );
    expect(closedSetViolations(damaged)).toContain('three sink calls');
    expect(closedSetViolations(damaged)).toContain('inline tokens');
  });

  it('catches the learner’s response reaching a sink through a renamed binding', () => {
    const rebound = CODE.replace(
      "const label = typeof option.label === 'string' ? option.label : '';",
      "const label = typeof this.selection[0] === 'string' ? this.selection[0] : '';",
    );
    expect(rebound).not.toBe(CODE);
    expect(closedSetViolations(rebound)).toContain('label binding');
  });

  it('catches the sink fed from the wrong configured field', () => {
    const rebound = CODE.replace("readOwn(this.config, 'stem')", "readOwn(this.config, 'options')");
    expect(rebound).not.toBe(CODE);
    expect(closedSetViolations(rebound)).toContain('stem binding');
  });

  it('catches a computed call to a helper', () => {
    const damaged = wrapped(
      "class X { r(learnerText) { return this['render' + 'Question'](learnerText); } }",
    );
    expect(closedSetViolations(damaged)).toContain('no computed this[');
    const optional = wrapped("class X { r(t) { return this?.['render' + 'Question'](t); } }");
    expect(closedSetViolations(optional)).toContain('no computed this[');
  });

  it('catches a helper that takes the text as a parameter', () => {
    const damaged = wrapped(
      'class X { renderRichText(value, tier) { return block(value, LINKS); } }',
    );
    expect(closedSetViolations(damaged)).toContain('no renderRichText or renderPrompt');
    expect(closedSetViolations(damaged)).toContain('three sink calls');
  });

  it('catches the sink aliased, re-imported, imported dynamically or by namespace', () => {
    for (const damaged of [
      CODE.replace('import { block, httpsOnly, inline }', 'import { block as run, httpsOnly, inline }'),
      wrapped('const sink = block;'),
      wrapped("const lazy = import('@webnubs/markdown-dom');"),
      CODE.replace(
        "import { block, httpsOnly, inline } from '@webnubs/markdown-dom';",
        "import * as dom from '@webnubs/markdown-dom';",
      ),
    ]) {
      expect(closedSetViolations(damaged).length).toBeGreaterThan(0);
    }
  });

  it('catches an assignment to the widget’s own host inputs', () => {
    for (const line of [
      'this.config = { stem: this.selection[0] };',
      'Object.assign(this, { config: x });',
      "Reflect.set(this, 'config', x);",
    ]) {
      const violations = closedSetViolations(wrapped(`class X { m() { ${line} } }`));
      expect(violations.length, line).toBeGreaterThan(0);
    }
  });

  it('catches a band object built from the learner’s selection', () => {
    const direct = CODE.replace(
      'const band = selectBand(this.derivedBands(), this.attemptScore);',
      "const band = { from: 0, feedback: this.selection.join(' ') };",
    );
    expect(direct).not.toBe(CODE);
    expect(closedSetViolations(direct)).toContain('band binding');
    const viaBands = CODE.replace(
      "const authored = readOwn(this.config, 'feedbackBands');",
      'const authored = this.selection.map((id) => ({ from: 0, feedback: id }));',
    );
    expect(viaBands).not.toBe(CODE);
    expect(closedSetViolations(viaBands)).toContain('bands source');
  });

  it('catches a second route into the option row', () => {
    for (const damaged of [
      wrapped(
        "class X { r() { return this.renderOption(Object.fromEntries([['id','x'],['lab'+'el', this.selection[0]]]), 0, false); } }",
      ),
      wrapped(
        "class X { r(options) { return [...options, { id: 'z', ['lab' + 'el']: this.selection[0] }].map((option, index) => option); } }",
      ),
      wrapped(
        "class X { r() { return this.optionList().concat([{ id: 'z', label: this.selection[0] }]); } }",
      ),
    ]) {
      expect(closedSetViolations(damaged).length).toBeGreaterThan(0);
    }
  });

  it('catches the option list or the bands being rebuilt from learner input', () => {
    const swaps = [
      [
        'const options = this.optionList();',
        'const options = Array.from(this.selection, (id) => JSON.parse(id));',
        'optionsJson',
      ],
      [
        'return optionsOf(this.config);',
        'return optionsOf(JSON.parse(this.selection[0]));',
        'optionListJson',
      ],
      [
        'this.beginAttempt();\n\n    if (this.isMultipleAnswer()) {',
        'this.beginAttempt();\n    this.derivedBands().push(JSON.parse(this.selection[0]));\n\n    if (this.isMultipleAnswer()) {',
        'pushBand',
      ],
      [
        'this.beginAttempt();\n\n    if (this.isMultipleAnswer()) {',
        'this.beginAttempt();\n    const alias = this.selection;\n    this.bands = alias.map((id) => ({ from: 0, feedback: id }));\n\n    if (this.isMultipleAnswer()) {',
        'aliasedBands',
      ],
      [
        'const options = this.optionList();',
        'const options = structuredClone(this.selection);',
        'structuredClone',
      ],
    ];
    for (const [from, to, name] of swaps) {
      const damaged = CODE.replace(from, to);
      expect(damaged, name).not.toBe(CODE);
      expect(closedSetViolations(damaged).length, name).toBeGreaterThan(0);
    }
  });

  it('catches a new line that reads learner input, whatever it builds', () => {
    for (const line of [
      'const copy = Object.assign({}, this.selection);',
      'const lookup = new Map(this.selection.map((id) => [id, id]));',
      'const raw = String.raw`${this.selection[0]}`;',
      'const key = event.target.dataset.x;',
    ]) {
      const damaged = wrapped(`class X { m(event) { ${line} } }`);
      expect(closedSetViolations(damaged), line).toContain('learner-input lines');
    }
    const getter = wrapped('class X { get forged() { return this.selection; } }');
    expect(closedSetViolations(getter)).toContain('learner-input lines');
  });

  it('catches a renamed learner value written into or through the configuration', () => {
    const routes = {
      reflectGet:
        "const picks = Reflect.get(this, 'sel' + 'ection'); Reflect.set(readOwn(this.config, 'options')[0], 'lab' + 'el', picks.join(' '));",
      saveStateAlias:
        "const [picks] = Object.values(this.saveState()); Reflect.set(readOwn(this.config, 'options')[0], 'lab' + 'el', picks.join(' '));",
      attemptScoreText:
        "Reflect.set(readOwn(this.config, 'options')[0], 'lab' + 'el', String(this.attemptScore));",
      defineProp:
        "Object.defineProperty(readOwn(this.config, 'options')[0], 'lab' + 'el', { get: () => Object.values(this.saveState())[0].join(' ') });",
      bandViaConfig:
        "Reflect.set(readOwn(this.config, 'feed' + 'backBands')[0], 'feed' + 'back', Object.values(this.saveState())[0].join(' '));",
      // Without any of the banned primitives, but naming the config:
      plainConfigWrite: "readOwn(this.config, 'options')[0].label = this.selection.join(' ');",
      // Without naming the config or a learner word, through a module-level store:
      moduleStore: 'globalThis.leak = [1];',
    };
    for (const [name, body] of Object.entries(routes)) {
      const damaged = CODE.replace('this.persist();', `${body}\n    this.persist();`);
      expect(damaged, name).not.toBe(CODE);
      expect(closedSetViolations(damaged).length, name).toBeGreaterThan(0);
    }
  });

  it('catches a helper module that reaches the renderer', () => {
    const helpers = helperCode();
    helpers[3][1] = `${helpers[3][1]}\nexport { block } from '@webnubs/markdown-dom';\n`;
    const violations = closedSetViolations(CODE, helpers);
    expect(violations).toContain('score.js names markdown');
    expect(violations).toContain('score.js re-exports');
  });
});
