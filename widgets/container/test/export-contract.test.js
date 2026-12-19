// The module contract a host checks before it registers anything, resolved through the PUBLISHED
// EXPORT MAP rather than by reaching into `src/`, plus the externality claim the whole
// one-copy-per-page argument rests on and the manifest agreement that keeps a registry from
// publishing a false description of this element.
//
// THE CONTRACT IS CHECKED WITH THE HOST'S OWN FUNCTION, not with a restatement of it.
// `checkExportContract` is what `packages/conformance/src/host/register.js` runs against a
// resolved module, and a test that re-derived its rules would be asserting agreement between two
// copies rather than conformance to one. That import also means this file goes red the day the
// host tightens the contract, which is the day it should.
//
// IT IS IMPORTED BY RELATIVE PATH RATHER THAN BY SPECIFIER, on the precedent all five earlier
// widgets set and for the identical reason: `packages/conformance/package.json` publishes no
// `./host/register` entry. The module is identical either way, and this is a test-only edge —
// nothing in `src/` imports the conformance suite, and `files` in this package's manifest does not
// ship `test`.
//
// WHY A NODE TEST CAN LOAD A LIT ELEMENT AT ALL: this file imports the module and reads its
// exports. It never constructs the element and never renders — `WidgetClass` is a class object
// here and nothing more, which is exactly the reading an administrator does at install time.
// Mounting is the browser project's job, and `test/browser/` is where it happens.
//
// ── THREE DEPARTURES FROM `widgets/ordering/test/export-contract.test.js`, EACH MARKED WHERE IT
// ── APPEARS RATHER THAN ONLY LISTED HERE ──
//
// A. THE ENTRY IS RESOLVED THROUGH `package.json`'s `exports` MAP AND NOT BY THE RELATIVE PATH
//    `../src/index.js`. Every sibling's copy imports the source directly, which asserts a fact
//    about a file rather than about the package a consumer installs. The failure that distinction
//    catches is real and this package nearly shipped it: the Ordering was first stood up with
//    an `exports` map naming a `src/index.js` that did not exist, and `pnpm build` went down for
//    the whole repository. A map that points at the wrong module is invisible to a test that
//    never reads the map.
//
// B. THERE IS NO COMMENT-STRIPPED SOURCE SCAN IN THIS FILE, AND THE ABSENCE IS A DECISION RATHER
//    THAN A GAP. `widgets/container/test/strip-comments.js` belongs to the scan files and this file
//    does not own it; a second stripper written here would be a second copy of a rule, which is
//    the duplication the house rejects everywhere else. So every scan below whose subject is "the
//    code does not contain X" reads the BUILT MODULE, where a comment cannot exist by
//    construction — the minifier removes them, which is exactly why `src/styles.css` is a plain CSS
//    file the build inlines and minifies, comments gone, rather than a string template that would
//    carry them. `test/no-arithmetic.
//    test.js` and `test/no-child-reach.test.js` own the source-level scans.
//
// C. THE EXTERNALITY ASSERTION IS HERE AS WELL AS IN `single-chunk.test.js`, AND THE OVERLAP IS
//    DELIBERATE. That file asserts the SHAPE of what was emitted; this one asserts the CONTRACT a
//    host reads. The claim they share — that `lit` and `@webnubs/widget-base` are imported rather
//    than contained — is the one whose failure is silent and expensive: two copies of the
//    substrate are two `ReactiveElement` identities and a duplicate-registration hazard on a page
//    that looks like it is working. ON THIS PACKAGE THAT IS NOT A GENERAL ARGUMENT. A container
//    and its children are on ONE page by construction, so a container that bundled the substrate
//    would GUARANTEE the duplication rather than merely risk it. A claim that load-bearing is
//    worth asserting from both directions.
//
// ANTI-VACUITY IS NOT OPTIONAL. Several assertions below have the form "the scan found nothing",
// which is the sentence a scanner that never finds anything satisfies forever. Each such scan is
// run against a manufactured violation and asserted to report it.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { checkExportContract } from '../../../packages/conformance/src/host/register.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(HERE, '..');
const MANIFEST = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8'));
const CEM = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'custom-elements.json'), 'utf8'));

/**
 * The bytes a host actually serves, read rather than imported.
 *
 * DEPARTURE B'S SUBJECT. A built module carries no comments, so a scan over it cannot report a
 * paragraph that explains a prohibition as a violation of it — the failure the Rating hit, the Ordering hit again, and the shared comment stripper exists for. This file needs no stripper
 * because it never reads a commented source.
 */
const BUILT = readFileSync(join(PACKAGE_ROOT, 'dist', 'webnubs-widget-container.js'), 'utf8');

/**
 * The module a consumer gets, resolved through the published `exports` map.
 *
 * DEPARTURE A. `exports['.']` is a bare string in every widget in this line; the resolution is
 * written out rather than delegated to `import.meta.resolve` so that a map which stopped being a
 * bare string fails HERE, legibly, rather than resolving through a fallback nobody wrote down.
 *
 * @type {Record<string, unknown>}
 */
let widget;

beforeAll(async () => {
  const entry = MANIFEST.exports['.'];
  expect(typeof entry, 'the `.` export must be a bare path, not a conditions object').toBe(
    'string',
  );
  widget = await import(pathToFileURL(resolve(PACKAGE_ROOT, entry)).href);
});

/**
 * The services a widget may declare, and therefore may call (CHANNEL-008).
 *
 * Four rather than six. The other two members of the closed service surface are host-initiated —
 * preferences are pushed to a widget, and `focus()` is mandatory under FOCUS-001 — so neither is
 * declinable by a widget or refusable by a host.
 */
const DECLARABLE = Object.freeze(['readState', 'writeState', 'recordEvent', 'announce']);

/** A pinned URL, only ever used as the diagnostic string the host puts in its refusals. */
const PINNED = 'https://cdn.webnubs.invalid/widget-container/1.0.0/webnubs-widget-container.js';

/**
 * Every module specifier the built file names, in the three positions a specifier can occupy.
 *
 * @param {string} source
 * @returns {string[]}
 */
export function moduleSpecifiers(source) {
  const patterns = [
    /\bfrom\s*["']([^"']*)["']/g,
    /\bimport\s*\(\s*["']([^"']*)["']\s*\)/g,
    /\bimport\s*["']([^"']*)["']/g,
  ];
  const found = new Set();
  for (const pattern of patterns) {
    for (const [, specifier] of source.matchAll(pattern)) found.add(specifier);
  }
  return [...found].sort();
}

/**
 * Fragments present in a bundle that CONTAINS a copy of the substrate, absent from one that
 * imports it.
 *
 * CHOSEN TO SURVIVE MANGLING, WHICH RULES OUT MOST OF THE OBVIOUS CANDIDATES. A local binding
 * name is rewritten by the bundler, so looking for `class ReactiveElement` proves nothing about an
 * inlined copy. Each of these is a property name or a global name the mangler cannot touch without
 * breaking the program:
 *
 *  - `reactiveElementVersions` — the array `@lit/reactive-element` pushes its own version onto,
 *    read off `globalThis`. It exists for exactly the duplicate-copy hazard this assertion is
 *    about: Lit itself warns when that array grows past one entry.
 *  - `elementProperties` — `ReactiveElement`'s static property map, referenced by name across the
 *    class body.
 *  - `connectHost` — imported by name in `packages/widget-base/src/lit.js`, so it appears in any
 *    bundle that inlined the substrate's Lit entry instead of externalising it.
 *
 * The positive control below reads the substrate's own sources and asserts each fragment is
 * genuinely there. Without it, "absent from our bundle" would also be satisfied by a fragment that
 * is absent from everything — the vacuous version of this check, and the one a typo produces.
 *
 * @type {ReadonlyArray<string>}
 */
export const SUBSTRATE_SOURCE_FRAGMENTS = Object.freeze([
  'reactiveElementVersions',
  'elementProperties',
  'connectHost',
]);

/**
 * Every substrate fragment a source carries, by name.
 *
 * @param {string} source
 * @returns {string[]}
 */
export function substrateFragments(source) {
  return SUBSTRATE_SOURCE_FRAGMENTS.filter((fragment) => source.includes(fragment));
}

describe('export contract — the exports MODULE-011 and CHANNEL-007 require', () => {
  it('resolves through the package’s own export map, which is what a consumer installs', () => {
    // DEPARTURE A, ASSERTED RATHER THAN ONLY DESCRIBED. The map is the thing under test here; the
    // import in `beforeAll` succeeding is the proof it points at a module that exists.
    expect(MANIFEST.exports['.']).toBe('./src/index.js');
    expect(MANIFEST.exports['./package.json']).toBe('./package.json');
    expect(MANIFEST.exports['./migrations']).toBe('./migrations.js');
    expect(Object.keys(MANIFEST.exports).sort()).toEqual(['.', './migrations', './package.json']);
    expect(typeof widget).toBe('object');
  });

  it('exports a WidgetClass that is a constructor', () => {
    expect(typeof widget.WidgetClass).toBe('function');
    expect(Object.getPrototypeOf(widget.WidgetClass)).not.toBe(null);
  });

  it('exports the suggested tag name as a plain string constant, not a computed one', () => {
    // A name that could differ between two reads would be a name an administrator approves at
    // install time and a host registers as something else.
    //
    // NOT ASSERTED THROUGH `Object.getOwnPropertyDescriptor`, on a failure already recorded in
    // the sibling widgets: a module namespace object exposes EVERY live binding as an accessor, so "has no
    // getter" is false of every correctly written ES module and the check would be unpassable
    // rather than strict.
    expect(widget.suggestedTagName).toBe('webnubs-container');
    expect(typeof widget.suggestedTagName).toBe('string');
    expect(widget.suggestedTagName).toBe(widget.suggestedTagName);
  });

  it('satisfies the host’s own export-contract check', () => {
    expect(checkExportContract(widget, PINNED)).toBe('webnubs-container');
  });

  it('carries a vendor prefix, which is what MODULE-012 actually requires', () => {
    // The prefix is the requirement; `webnubs-` happens to be ours (MODULE-013). Asserted as
    // "there is a hyphen and something before it" so that a third party copying this file can keep
    // the assertion and change the name.
    const [prefix, ...rest] = widget.suggestedTagName.split('-');
    expect(prefix.length).toBeGreaterThan(0);
    expect(rest.join('-').length).toBeGreaterThan(0);
  });

  it('registers nothing, so the host keeps the naming decision MODULE-019 gives it', () => {
    // Read off the BUILT bytes (departure B). A registration call cannot hide in a comment there.
    expect(BUILT).not.toContain('customElements.define');
  });

  it('exports exactly the three names, so `./steps.js` stays this widget’s own', () => {
    // `src/steps.js` exports nine helpers — the slot-list reader, the clamp, the two moves, the
    // sequence predicate and the lock predicate among them. NONE of them may be re-exported, and
    // on THIS widget that is sharper than on the Ordering, whose analog worries about a host
    // computing a score outside the widget that owns the model. Here the risk is `readSlotList`
    // and `isLocked`: a host that could call them could derive the step list and the lock state
    // through this module rather than pushing them, which inverts the direction of D-16's licence
    // — the container RECEIVES facts and decides nothing, and a re-exported reader is a route for
    // a page to have the container decide on its behalf.
    expect(Object.keys(widget).sort()).toEqual(['WidgetClass', 'capabilities', 'suggestedTagName']);
    for (const internal of [
      'FIRST_STEP',
      'readOwn',
      'readSlotList',
      'positionOf',
      'clampStep',
      'nextStep',
      'previousStep',
      'hasSequence',
      'isLocked',
      'styles',
    ]) {
      expect(Object.keys(widget), `${internal} must not be re-exported`).not.toContain(internal);
    }
  });
});

describe('the host’s check discriminates, so passing it means something', () => {
  // Every case below is a module the host must REFUSE. Without them, "the real module passes" is
  // equally consistent with a check that accepts anything at all.

  it('refuses a module with no WidgetClass', () => {
    expect(() => checkExportContract({ suggestedTagName: 'acme-container' }, PINNED)).toThrow(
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
      checkExportContract({ WidgetClass: class {}, suggestedTagName: 'container' }, PINNED),
    ).toThrow(/INVALID_SUGGESTED_TAG_NAME|valid custom/);
  });

  it('refuses a name that would only pass after trimming', () => {
    // MODULE-015: compared as written, with no trim, no normalise and no case fold. A host that
    // accepted ` webnubs-container` would register a name the author did not write, and two hosts
    // trimming differently would disagree about identity.
    expect(() =>
      checkExportContract(
        { WidgetClass: class {}, suggestedTagName: ' webnubs-container' },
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

  it('declares ONE, and the three absences are the widget rather than an omission', () => {
    // THE INVERSION OF THE SIBLINGS' CASE AND THE REASON IT IS WORTH ITS OWN ARGUMENT. Every other
    // widget in this line declares all four and the assertion there is that none is declared ahead
    // of the code that calls it. Here the interesting claim is the other direction: `readState`
    // and `writeState` are absent because a container stores nothing of the learner's
    // (CONTAINER-022, CONTAINER-023), and `recordEvent` is absent because a container answers no
    // question — TELEMETRY-029 forbids a host synthesising a `result.scored` for an attempt in
    // which the widget emitted none, and a container that recorded one would be reporting a score
    // CONTAINER-010 forbids it to have computed.
    //
    // ASSERTED AT THE CALL AS WELL AS AT THE DECLARATION, because the declaration is the thing that
    // could overstate. That exact failure was recorded on the Short Answer.
    expect([...widget.capabilities]).toEqual(['announce']);
    expect(BUILT).toMatch(/announce\s*\(/);
    for (const absent of ['readState', 'writeState', 'recordEvent']) {
      expect(widget.capabilities, `${absent} must not be declared`).not.toContain(absent);
    }
  });

  it('is the SAME array the class carries, not an equal one', () => {
    // `toBe`, deliberately, and this is the assertion that makes the idiom real. Two arrays that
    // are equal today are two arrays that can diverge tomorrow, and the divergence is silent: the
    // administrator reads one and the host is granted the other.
    expect(widget.WidgetClass.capabilities).toBe(widget.capabilities);
  });

  it('is readable without constructing the element', () => {
    expect(Array.isArray(widget.WidgetClass.capabilities)).toBe(true);
  });
});

describe('the reactive surface, declared the plain way', () => {
  it('declares its properties without decorators', () => {
    // A decorator here would make this repository's `experimentalDecorators` and
    // `useDefineForClassFields` settings a prerequisite for copying this file, which makes our
    // toolchain a dependency of conformance. Read off the built bytes, where a decorator would
    // have been compiled into a call the mangler cannot hide.
    //
    // The six host inputs are declared once, by the base, and reach this class through Lit's
    // merged table (`elementProperties`); `observedAttributes` is what finalizes the class. The
    // four below them are this widget's own.
    void widget.WidgetClass.observedAttributes;
    expect(Object.keys(widget.WidgetClass.properties ?? {}).sort()).toEqual([
      'aggregate',
      'currentStep',
      'slotAvailability',
      'slots',
    ]);
    expect([...widget.WidgetClass.elementProperties.keys()].sort()).toEqual([
      'aggregate',
      'config',
      'contentInstanceId',
      'contentLanguage',
      'contrast',
      'currentStep',
      'reducedMotion',
      'slotAvailability',
      'slots',
      'widgetId',
    ]);
  });

  it('keeps every host-supplied fact off the attribute surface', () => {
    void widget.WidgetClass.observedAttributes;
    const declared = Object.fromEntries(widget.WidgetClass.elementProperties);
    for (const name of [
      'config',
      'contentLanguage',
      'reducedMotion',
      'contrast',
      'contentInstanceId',
      'widgetId',
      'slots',
      'slotAvailability',
      'aggregate',
    ]) {
      expect(`${name}: ${declared[name]?.attribute}`).toBe(`${name}: false`);
    }
  });

  it('keeps the step index as state a page cannot assign', () => {
    // SQ-2 fixes the initial step at step 1 ALWAYS — not "the first available step", because
    // choosing a starting point from gating state is a decision and the container decides nothing.
    // A host-settable step would be a route for the page to make that decision through the
    // container's own surface.
    expect(`currentStep: ${widget.WidgetClass.properties.currentStep?.state}`).toBe(
      'currentStep: true',
    );
  });

  it('does not shadow the base class’s own reactive property', () => {
    // `static properties` is an own static field, so declaring one here SHADOWS the base's. Lit
    // collects each class's own declaration while walking the prototype chain, so `connection`
    // survives — but that is a fact worth asserting rather than assuming, because the failure would
    // be a base-class property that silently stopped being reactive and a refusal notice that
    // stopped re-rendering when the connection resolved.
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
    // axe-core cannot traverse a closed root at all (MODULE-020), so the automated accessibility
    // tier — a gating conformance requirement — could not run against it.
    expect(BUILT).not.toContain('shadowRootOptions');
    expect(widget.WidgetClass.shadowRootOptions.mode).toBe('open');
  });
});

describe('the substrate is IMPORTED and not CONTAINED — departure C', () => {
  it('names `lit` and `@webnubs/widget-base/lit` as bare specifiers', () => {
    // A bare specifier is what an import map can re-point at a pinned immutable URL with an
    // `integrity` hash. A relative one is bytes inside this file that no host can substitute and no
    // manifest can pin independently.
    const specifiers = moduleSpecifiers(BUILT);
    expect(specifiers).toContain('lit');
    expect(specifiers).toContain('@webnubs/widget-base/lit');
  });

  it('names EXACTLY those four and nothing else, which is this package’s whole import surface', () => {
    // FOUR MODULES ENTER THIS BUNDLE AND THREE STAY OUTSIDE IT. The three outside are the substrate
    // (`lit`, widget-base's Lit entry, its main entry for the shared preferences sheet, and its `./ui`
    // entry for the shared look since the widget polish);
    // the three inside are `src/index.js`, `src/steps.js` and `src/styles.css` (inlined with `?inline`) plus the JSON
    // catalogue. A third specifier appearing here is a dependency somebody added — and on this
    // package the one that would arrive is `@webnubs/markdown`, which UI-SPEC LY-6 keeps off this
    // dependency path and `.size-limit.json`'s attribution table records as absent.
    expect(moduleSpecifiers(BUILT)).toEqual([
      '@webnubs/widget-base',
      '@webnubs/widget-base/lit',
      '@webnubs/widget-base/ui',
      'lit',
    ]);
  });

  it('carries no copy of the substrate’s own source', () => {
    // THE ASSERTION THE ONE-COPY-PER-PAGE CLAIM RESTS ON. Two copies of the substrate are two
    // `ReactiveElement` identities and a duplicate-registration hazard — on a page that looks like
    // it is working. On a CONTAINER that is not a general argument: a container and its children
    // are on one page BY CONSTRUCTION, so a container that bundled the substrate would guarantee
    // the duplication rather than merely risk it.
    expect(substrateFragments(BUILT)).toEqual([]);
  });

  it('declares both as PEER dependencies, which is how the second copy would arrive', () => {
    // A dependency is how a second copy gets installed. Peer is the declaration that says "the host
    // supplies this", and it is the manifest half of the same claim the bytes above make.
    expect(MANIFEST.peerDependencies).toEqual({
      lit: 'catalog:',
      '@webnubs/widget-base': 'workspace:*',
    });
    expect(MANIFEST.dependencies ?? {}).toEqual({});
  });
});

describe('custom-elements.json describes THIS module and not another', () => {
  // The manifest is emitted into `dist` and hashed into the same install manifest as the module, so
  // a registry publishes this text as fact. The Rating's manifest was once found declaring no
  // events well after its element began dispatching one; the agreement is asserted in BOTH
  // directions here so the same drift cannot occur silently.

  it('names the same tag name the module suggests', () => {
    const declaration = CEM.modules[0].declarations[0];
    expect(declaration.tagName).toBe(widget.suggestedTagName);
    expect(declaration.customElement).toBe(true);
  });

  it('lists exactly the exports the module has, in both directions', () => {
    const named = CEM.modules[0].exports.map((entry) => entry.name).sort();
    expect(named).toEqual(Object.keys(widget).sort());
  });

  it('describes every reactive property and invents none', () => {
    const described = CEM.modules[0].declarations[0].members
      .filter((member) => member.kind === 'field' && member.static !== true)
      .map((member) => member.name)
      .sort();
    void widget.WidgetClass.observedAttributes;
    expect(described).toEqual([...widget.WidgetClass.elementProperties.keys()].sort());
  });

  it('declares ZERO events, and the module dispatches zero — both directions', () => {
    // THE CASE THAT WOULD HAVE CAUGHT THE RATING'S DEFECT. "Declares no events" is the cheap half;
    // the expensive half is that the module genuinely dispatches none, asserted over the BUILT
    // bytes so a dispatch cannot hide behind a comment or a source formatting choice.
    expect(CEM.modules[0].declarations[0].events).toEqual([]);
    expect(BUILT).not.toContain('dispatchEvent');
    expect(BUILT).not.toContain('CustomEvent');
  });

  it('declares exactly the parts the element renders, in both directions', () => {
    const declared = CEM.modules[0].declarations[0].cssParts.map((part) => part.name).sort();
    const rendered = [
      ...new Set([...BUILT.matchAll(/part="([a-z-]+)"/g)].map(([, name]) => name)),
    ].sort();
    expect(declared).toEqual(rendered);
  });

  it('points at a README this package genuinely ships', () => {
    expect(CEM.readme).toBe('README.md');
    expect(MANIFEST.files).toContain('README.md');
    expect(MANIFEST.files).toContain('custom-elements.json');
  });
});

describe('those scans report a violation when there is one — proven, not assumed', () => {
  it('finds every substrate fragment in the substrate’s own source', () => {
    // THE POSITIVE CONTROL. Without it, "absent from our bundle" is equally satisfied by a fragment
    // absent from everything, which is what a typo in the list produces.
    //
    // Resolved through Lit's own entry rather than from this package, because
    // `@lit/reactive-element` is Lit's dependency and not ours — asking for it from here would be
    // asking pnpm's strict layout for a package this widget has no business naming.
    const require = createRequire(import.meta.url);
    const fromLit = createRequire(require.resolve('lit'));
    const substrateSources = [
      readFileSync(fromLit.resolve('@lit/reactive-element'), 'utf8'),
      readFileSync(resolve(PACKAGE_ROOT, '../../packages/widget-base/src/lit.js'), 'utf8'),
      // The Lit entry reaches the host through the core, so an inlined substrate carries both.
      readFileSync(resolve(PACKAGE_ROOT, '../../packages/widget-base/src/core.js'), 'utf8'),
    ].join('\n');

    const missing = SUBSTRATE_SOURCE_FRAGMENTS.filter(
      (fragment) => !substrateSources.includes(fragment),
    );
    expect(missing).toEqual([]);
  });

  it('reports a substrate copy spliced into the REAL built bytes', () => {
    // A scan can be correct on a five-line fragment and still miss the same defect in the middle of
    // a twenty-four-kilobyte file. So the violation is manufactured by damaging the module that
    // ships.
    const damaged = `${BUILT}\nglobalThis.reactiveElementVersions ??= [];\n`;
    expect(damaged).not.toBe(BUILT);
    expect(substrateFragments(damaged)).toEqual(['reactiveElementVersions']);
  });

  it('reports a relative specifier a code split would emit', () => {
    expect(moduleSpecifiers('import("./chunk-abc.js");')).toEqual(['./chunk-abc.js']);
    expect(moduleSpecifiers('import{a as b}from"./other.js";')).toEqual(['./other.js']);
  });

  it('reports a third bare specifier added to the REAL built bytes', () => {
    // The failure this would be: somebody gives the container a prose field, the Markdown parser
    // joins its dependency path, and UI-SPEC LY-6 stops being true — while every behavioural test
    // still passes, because rendering prose works.
    const damaged = `import{parseBlock as p}from"@webnubs/markdown";\n${BUILT}`;
    expect(damaged).not.toBe(BUILT);
    expect(moduleSpecifiers(damaged)).toEqual([
      '@webnubs/markdown',
      '@webnubs/widget-base',
      '@webnubs/widget-base/lit',
      '@webnubs/widget-base/ui',
      'lit',
    ]);
  });

  it('does not report the shapes this bundle genuinely contains', () => {
    // The checker must DISTINGUISH rather than reject everything it is shown.
    expect(substrateFragments('this.requestUpdate();')).toEqual([]);
    expect(substrateFragments('const properties = {};')).toEqual([]);
    expect(moduleSpecifiers('const label = "lit";')).toEqual([]);
  });

  it('the manifest comparison fires against a manufactured drift', () => {
    // The both-directions assertions above are `toEqual` over two derived lists. If either
    // derivation silently returned nothing they would compare nothing and agree, so each derivation
    // is exercised here on an input whose answer is known.
    const parts = [
      ...new Set(
        [...'<p part="score"><p part="notice">'.matchAll(/part="([a-z-]+)"/g)].map(
          ([, name]) => name,
        ),
      ),
    ].sort();
    expect(parts).toEqual(['notice', 'score']);
    expect(parts).not.toEqual(
      CEM.modules[0].declarations[0].cssParts.map((part) => part.name).sort(),
    );
  });
});
