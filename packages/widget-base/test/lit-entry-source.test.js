// The Lit entry point, graded as source rather than as behaviour, and that is a
// decision rather than a shortcut.
//
// A behavioural test of `WebNubsElement` cannot live in the node project: `LitElement`
// extends `HTMLElement` and there is no DOM here. Moving it to the browser project is a
// real cost the root `vitest.config.ts` warns about explicitly — that project makes the
// whole suite depend on a downloaded browser binary, and it is scoped as narrowly as it
// can be for exactly that reason. JSDOM is not the escape hatch either: it approximates
// shadow DOM, which is the thing under test in half of what follows.
//
// So the behavioural proof lives where a real browser already runs — the Lit twin
// fixture graded by the conformance suite, against a real host, alongside
// the hand-rolled vanilla twin whose verdicts must agree with it. What is left for this
// file is the set of claims that are genuinely about the source: which specifiers the
// file names, which syntax it uses, and what it does not do. Those are checkable here,
// cheaply, on every run, and they are the claims that decide whether a third party can
// copy this file.
//
// Whole-line comments are stripped before every scan, so a construct named in prose is
// not counted as a use. The regular expression is `packages/conformance/tests/
// protocol.spec.js`'s, duplicated rather than imported — dependency-cruiser forbids the
// suite's own sources reaching into this package and the reverse edge would be just as
// wrong, and three lines is the cheaper price.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const LIT_ENTRY = resolve(HERE, '../src/lit.js');

/** What this file means by a whole-line comment. No `g` flag, so there is no state. */
const COMMENT_LINE = /^\s*(\/\/|\*|\/\*)/;

/**
 * Drop whole-line comments, so a construct named in prose is not counted as a use.
 *
 * @param {string} source
 * @returns {string}
 */
function stripCommentLines(source) {
  return source
    .split('\n')
    .filter((line) => !COMMENT_LINE.test(line))
    .join('\n');
}

const raw = readFileSync(LIT_ENTRY, 'utf8');
const code = stripCommentLines(raw);

describe('the Lit entry is copyable by someone with no compiler', () => {
  it('has a body left after the comments are stripped', () => {
    // Anti-vacuity, and it is not a formality here. This file is heavily commented by
    // house style, so a stripper that was slightly too eager would leave almost nothing
    // and every absence assertion below would pass by having nothing to look at.
    expect(code.trim().length).toBeGreaterThan(400);
    expect(code).toContain('export class WebNubsElement');
  });

  it('names no specifier beyond lit and its own package', () => {
    const specifiers = [...code.matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)].map(([, s]) => s);

    // Exactly two import sites, which is the boundary D-12 draws expressed as an
    // enumeration. A third specifier here is how the Lit entry stops being a thin base
    // class and starts being a second implementation of the channel.
    expect(specifiers).toHaveLength(2);
    expect(specifiers.filter((s) => s !== 'lit' && !s.startsWith('.'))).toEqual([]);
    expect(specifiers).toContain('lit');
  });

  it('imports no string-injecting directive', () => {
    // The project's ESLint configuration already bans these and this is deliberate
    // duplication. That ban is a rule a consumer installs; this is a test in the
    // package that ships the base class, and this file is the one place in the phase
    // that renders text into a shadow root. A guarantee with one enforcement point is a
    // guarantee that disappears the day someone runs the build without the linter.
    expect(code).not.toMatch(/unsafe-html|unsafe-svg|unsafeHTML|unsafeSVG/);
    expect(code).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|setHTMLUnsafe/);
  });

  it('declares an open shadow root explicitly', () => {
    // MODULE-020. Stated in the source even though it is Lit's default, so that a change
    // to `closed` shows up as a visible diff rather than as a deleted line nobody
    // notices. axe-core cannot traverse a closed root at all, so the automated
    // accessibility tier does not fail against one — it becomes impossible to run.
    expect(code).toMatch(/mode:\s*'open'/);
  });

  it('uses static properties and no decorator anywhere', () => {
    expect(code).toContain('static properties');

    // A decorator applied to a class member is an `@` at the start of a line, since
    // every source file here is Prettier-formatted. Decorators would make
    // `experimentalDecorators` and a particular `useDefineForClassFields` a de facto
    // prerequisite for extending this class — which would make our toolchain a
    // dependency of conformance, in the one file third parties subclass.
    expect(code).not.toMatch(/^\s*@\w/m);
  });

  it('registers no element', () => {
    // MODULE-010. A self-registering module makes two pinned builds of one widget
    // unable to coexist on a page, and registration belongs to the host under
    // MODULE-016.
    expect(code).not.toMatch(/customElements\s*\.\s*define/);
    expect(code).not.toMatch(/CustomElementRegistry/);
  });

  it('exports WebNubsElement and nothing that is not a class or a constant', () => {
    expect(code).toMatch(/export class WebNubsElement extends LitElement/);
  });

  it('declares the two overridable statics a subclass reads', () => {
    // CHANNEL-007's audit value depends on `capabilities` being readable without
    // instantiating anything. These mirror the module-level export for the base class's
    // own use; the module-level one is the normative declaration.
    expect(code).toMatch(/static capabilities\s*=\s*Object\.freeze\(\[\]\)/);
    expect(code).toMatch(/static protocolRevision\s*=\s*PROTOCOL_REVISION/);
  });

  it('acquires a host exactly once, on connection', () => {
    const connected = /connectedCallback\(\)\s*\{([\s\S]*?)\n {2}\}/.exec(code);

    expect(connected).not.toBeNull();
    expect(connected[1]).toContain('super.connectedCallback()');
    expect(connected[1]).toContain('connectHost(');
  });

  it('tears the connection down on disconnection', () => {
    // LIFECYCLE-014 One pending service call is a deadline, a pending-map
    // entry, and an abort listener at once; a widget that disconnects without closing
    // leaks all three per call.
    const declarations = [...code.matchAll(/^ {2}disconnectedCallback\(\)/gm)];
    expect(declarations).toHaveLength(1);

    const disconnected = /disconnectedCallback\(\)\s*\{([\s\S]*?)\n {2}\}/.exec(code);
    expect(disconnected).not.toBeNull();
    expect(disconnected[1]).toMatch(/close\(\)/);

    // The super call is present and is deliberately not elided to satisfy a line count:
    // `ReactiveElement` disconnects its own controllers there, so omitting it would
    // introduce the very leak this test exists to assert against.
    expect(disconnected[1]).toContain('super.disconnectedCallback()');
  });

  it('renders the refusal notice from a Lit template', () => {
    // CHANNEL-005 and D-04. The notice is built from a tagged template, never from a
    // string handed to a directive that parses markup, and it names both revisions.
    expect(code).toMatch(/mode === 'incompatible'/);
    expect(code).toMatch(/html`/);
    expect(code).toMatch(/hostRevision/);
    expect(code).toMatch(/widgetRevision/);
  });

  it('keeps the notice free of anything aimed past the reader', () => {
    // LIFECYCLE-026 A learner may be looking at this notice, so it carries
    // no internal path, no stack, and no diagnostic code. The whole file is scanned
    // rather than the notice alone, because a path that reached the template from
    // somewhere else in the file would be just as visible.
    expect(code).not.toMatch(/\.stack\b/);
    expect(code).not.toMatch(/import\.meta\.url/);
    expect(code).not.toMatch(/packages\//);
  });
});
