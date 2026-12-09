// The security claim of the whole rich-text design, in executed form — and after this phase,
// executed against the ARTEFACT A HOST SERVES rather than only the module a widget bundles.
//
// THIS FILE IS THE EVIDENCE TEXT-001 CITES. `spec/protocol/08-rich-text.md` §1.1 describes it
// by what it asserts: "the reference implementation parses a document containing both a
// block-level and an inline-level raw element, walks the resulting tree, and asserts over the
// set of node types present — not over a rendered string … A second case feeds the
// character-reference-encoded form of the same input and asserts the same result." A later
// reader who moves, renames or thins this file is editing a specification's cited evidence, and
// should say so in the same commit.
//
// THE ENFORCEMENT POINT IS INSTALL-TIME, SERVER-SIDE VERIFICATION, AND STATING THAT IS NOT
// PEDANTRY. TEXT-001 is `Target: host`, because the party that decides which bytes a bare
// specifier resolves to is the party that decides which constructs the tokenizer has — and a
// widget cannot comply with an obligation about a module it does not supply. What makes a
// deployment's parser the parser this file tests is INTEGRITY-001 through INTEGRITY-003 in
// `spec/protocol/03-module-topology.md` §8.1: verification of the supplied module's bytes
// against the manifest, which is the only tier that fails closed. Import-map `integrity` covers
// the window between install and load on the engines that implement it, and is defense in depth
// rather than the guarantee — an engine without support ignores the key silently.
//
// So what this file establishes is precise and worth not overstating: that ONE PARTICULAR
// PARSER, in both the forms this repository publishes, is correctly configured. It cannot
// establish that the parser a given host serves is that one. That is the hash's job.
//
// EVERY ASSERTION IS OVER THE SET OF NODE TYPES PRESENT IN THE PARSED TREE, NEVER OVER A
// RENDERED STRING. That distinction is the point rather than a style preference: a test that
// greps rendered output for `<script>` passes just as happily when the markup was escaped on
// the way out, which is the sanitiser model this project rejects and which TEXT-002 forbids as
// a means of compliance. Asserting that no node of the raw-markup type exists anywhere in the
// tree can only pass if the construct was never tokenized.
//
// ── WHY EVERY CASE RUNS TWICE, AND WHY THE SECOND RUN IS THE BUILT FILE ──
//
// Before this phase a widget bundled its own parser, so the module under test and the module in
// production were the same source. Now a host supplies `dist/parse.js` at a pinned immutable
// URL and the widget imports a bare specifier. A guarantee whose test no longer covers the
// shipped bytes has stopped being asserted — minification, tree-shaking and the `sideEffects`
// declaration all act between `src/` and `dist/`, and none of them is visible from the source.
//
// The source run is KEPT rather than replaced. `packages/content-validate` and
// `packages/studio-editor` resolve this package's `default` export condition, which is `src/`,
// so the source path is production for them too. Both are production; both are tested.
//
// The two runs share one case body. A third entry point can therefore never acquire the
// property by accident and lose it by omission — it acquires it by being added to `PARSERS`,
// which is one edit in one place, and every case follows.
//
// ── WHY THIS FILE RUNS IN THE BROWSER PROJECT ──
//
// `dist/parse.js` CANNOT BE IMPORTED WHERE THERE IS NO DOM. It resolves
// `decode-named-character-reference`'s `browser` export condition to a module that runs
// `document.createElement('i')` at module scope and decodes a named character reference by
// assigning `'&' + name + ';'` to `innerHTML` and reading `textContent` back.
// `packages/markdown/vite.config.js` documents that at length, including why the DOM-free
// variant was measured, verified to work, and not taken (~10 kB brotli on every page, and two
// widget size budgets this phase does not own).
//
// A `document` STUB WOULD NOT BE HONEST IN THIS FILE, WHICH IS THE WHOLE REASON FOR THE BROWSER
// COST. The character-reference case below feeds `&lt;script&gt;` through the tokenizer, so the
// decoder is on the path being asserted. A stub would mean this test proved that a
// hand-written two-entry lookup table in a test file decodes `lt` to `<` — which is not the
// claim. `packages/markdown/test/registry-in-built-bytes.test.js` DOES stub `document`, and the
// difference is exactly this: nothing there parses, so nothing there decodes, and the stub is
// never consulted by anything asserted.
//
// The root `vitest.config.ts` says a file earns the browser project when DOM fidelity is the
// property being asserted. The reason here is adjacent rather than identical and is written
// down so it is not mistaken for the general case: the DOM is not what is under test, it is
// what the artefact under test requires in order to load at all — and it is what a host serves
// this file into.
//
// `dist/` IS GITIGNORED, so on a fresh clone it does not exist and the import below fails.
// `.github/workflows/ci.yml` runs `pnpm build` before `pnpm test` for exactly this reason. The
// failure is caught and rethrown naming the build command, because an uncaught
// `Failed to fetch dynamically imported module` names this test file and sends the reader to
// the wrong place entirely.

import { describe, expect, it } from 'vitest';
import * as sourceParser from '../src/parse.js';

/** @type {typeof sourceParser} */
let builtParser;
try {
  builtParser = await import('../dist/parse.js');
} catch (cause) {
  throw new Error(
    'the built parser is missing, so the guarantee cannot be asserted about the bytes a host ' +
      'serves. `packages/markdown/dist` is gitignored; run `pnpm --filter @webnubs/markdown ' +
      'build` (or `pnpm build`) first.',
    { cause },
  );
}

/**
 * The two artefacts this repository publishes, both of which are somebody's production.
 *
 * Named so a failure says WHICH one failed. "produces no raw-markup node for a block field"
 * appearing twice with identical text would be a report nobody can act on.
 *
 * @type {Array<[string, typeof sourceParser]>}
 */
const PARSERS = [
  ['src/parse.js — the module Node consumers resolve', sourceParser],
  ['dist/parse.js — the artefact a host serves', builtParser],
];

/** mdast's raw-markup node type. If one of these exists, the design failed. */
const RAW_MARKUP_NODE_TYPES = ['html'];

/**
 * The closed node vocabulary the D-05 subset can produce. Asserting membership of this set —
 * rather than only the absence of `html` — is what makes the test fail loudly if a future
 * dependency bump introduces a node type nobody has written a renderer case for.
 */
const CLOSED_NODE_VOCABULARY = new Set([
  'root',
  'paragraph',
  'heading',
  'thematicBreak',
  'blockquote',
  'list',
  'listItem',
  'code',
  'definition',
  'table',
  'tableRow',
  'tableCell',
  'text',
  'emphasis',
  'strong',
  'delete',
  'inlineCode',
  'break',
  'link',
  'image',
  'linkReference',
  'imageReference',
]);

/** @returns {Set<string>} every distinct `type` in the tree. */
function nodeTypes(tree) {
  const seen = new Set();
  const walk = (node) => {
    seen.add(node.type);
    for (const child of node.children ?? []) walk(child);
  };
  walk(tree);
  return seen;
}

describe('both parser artefacts were actually loaded', () => {
  // ANTI-VACUITY, AND IT IS NOT THEORETICAL. Every case below asks a parser for a tree and
  // asserts something is ABSENT from it. A `PARSERS` entry whose module failed to expose
  // `parseBlock` would throw rather than pass — but an entry that was silently dropped from the
  // array would take its whole run with it, and a suite that runs one artefact instead of two
  // reports exactly the same green as a suite that runs both.

  it('runs every case against exactly two distinct parser modules', () => {
    expect(PARSERS).toHaveLength(2);
    expect(PARSERS[0][1]).not.toBe(PARSERS[1][1]);
  });

  it('found both entry points on both artefacts', () => {
    for (const [label, parser] of PARSERS) {
      expect(typeof parser.parseBlock, label).toBe('function');
      expect(typeof parser.parseInline, label).toBe('function');
    }
  });
});

for (const [artefact, { parseBlock, parseInline }] of PARSERS) {
  describe(`raw markup cannot exist in a parsed tree — ${artefact}`, () => {
    const RAW = '<script>alert(1)</script>\n\nHello <b>bold</b> world.\n';

    it('produces no raw-markup node for a block field', () => {
      const types = nodeTypes(parseBlock(RAW));
      for (const banned of RAW_MARKUP_NODE_TYPES) {
        expect(types.has(banned)).toBe(false);
      }
    });

    it('produces no raw-markup node for an inline field', () => {
      const types = nodeTypes(parseInline(RAW));
      for (const banned of RAW_MARKUP_NODE_TYPES) {
        expect(types.has(banned)).toBe(false);
      }
    });

    it('produces only node types in the closed vocabulary', () => {
      const unexpected = [...nodeTypes(parseBlock(RAW))].filter(
        (type) => !CLOSED_NODE_VOCABULARY.has(type),
      );
      expect(unexpected).toEqual([]);
    });

    it('keeps the markup as literal text rather than dropping it', () => {
      // Not a security assertion — a behavioural one, and it is what distinguishes this design
      // from the one TEXT-002 forbids. The disabling is not a filter that deletes the author's
      // input; the characters survive as text and will be escaped by the renderer at
      // DOM-construction time. An implementation that deleted them would be non-conformant
      // twice over: it would fail TEXT-002, and it would lose content.
      const [paragraph] = parseBlock('Hello <b>bold</b> world.').children;
      expect(paragraph.children.map((n) => n.type)).toEqual(['text']);
      expect(paragraph.children[0].value).toContain('<b>bold</b>');
    });
  });

  describe(`the disabling is structural, not lexical — ${artefact}`, () => {
    // If the tokenizer were merely refusing to match the literal characters `<b>`, a
    // character-reference-encoded form would decode after the match attempt and reintroduce
    // markup. It does not: `characterReference` is deliberately still enabled, the entities
    // decode to `<` and `>`, and the result is still a single `text` node — because the HTML
    // constructs are gone from the tokenizer entirely rather than being pattern-matched
    // against.
    //
    // THIS IS THE CASE THAT PUTS THE FILE IN THE BROWSER PROJECT. Against `dist/parse.js` the
    // decoding runs through a real `innerHTML`/`textContent` roundtrip in Chromium — see the
    // header for why a stubbed one would prove something else.
    const ENCODED = '&lt;script&gt;alert(1)&lt;/script&gt;';

    it('yields text, not markup, for an entity-encoded element', () => {
      const types = nodeTypes(parseBlock(ENCODED));
      expect(types.has('html')).toBe(false);
      expect([...types].sort()).toEqual(['paragraph', 'root', 'text']);
    });

    it('decodes the entities, proving character references are still enabled', () => {
      const [paragraph] = parseBlock(ENCODED).children;
      expect(paragraph.children[0].value).toBe('<script>alert(1)</script>');
    });

    it('behaves the same way in the inline tier', () => {
      const types = nodeTypes(parseInline(ENCODED));
      expect(types.has('html')).toBe(false);
      expect([...types].sort()).toEqual(['root', 'text']);
    });
  });

  describe(`autolinks are excluded from the subset (D-05) — ${artefact}`, () => {
    it('leaves a bare bracketed URL as text rather than a link', () => {
      // With `autolink` disabled AND `htmlText` disabled, `<https://…>` is neither a link nor
      // an HTML node — it is text. Both halves matter: disabling autolink alone in a parser
      // that still had inline HTML would turn this into an unparsed tag.
      const types = nodeTypes(parseBlock('<https://example.com>'));
      expect(types.has('link')).toBe(false);
      expect(types.has('html')).toBe(false);
    });
  });

  describe(`empty and whitespace-only input — ${artefact}`, () => {
    const EMPTY_CASES = [
      ['an empty string', ''],
      ['a whitespace-only string', '   \n  \t \n'],
    ];

    for (const [label, source] of EMPTY_CASES) {
      it(`renders empty rather than throwing for ${label} in the block tier`, () => {
        const tree = parseBlock(source);
        expect(tree.type).toBe('root');
        expect(tree.children).toEqual([]);
      });

      it(`renders empty rather than throwing for ${label} in the inline tier`, () => {
        const tree = parseInline(source);
        expect(tree.type).toBe('root');
        expect(tree.children).toEqual([]);
      });
    }
  });
}
