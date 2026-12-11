// The parser a host serves and the parser the repository's own tooling runs produce the same
// tree. Hosts load `dist/parse.js` (the `browser` export); Node and the spec tooling load
// `src/parse.js` (the `default` export). Every corpus document is parsed through BOTH files, in
// both tiers, and the two mdast trees must be deeply equal.
//
// This is a MEASUREMENT, not a recording: neither side is a copy of the other, so a change to
// the tier disable lists, a sub-extension dropped from the build or a decoder that behaves
// differently in the bundle shows up as a difference here and nowhere else. It replaces the
// comparison that lived in the retired Lit renderer's package, which belonged to this package
// all along.
//
// WHY THIS IS IN THE BROWSER PROJECT. `dist/parse.js` resolves
// `decode-named-character-reference`'s `browser` condition to a module that runs
// `document.createElement('i')` at module scope, so it cannot be imported where there is no
// `document`. A stub was rejected on `no-html.test.js`'s argument: the corpus puts that decoder
// on the path being compared, so a stub would make "the two resolutions agree" partly a
// statement about the stub.
//
// WHY THE CORPUS LIVES HERE. `stability-corpus.json` is shared with
// `packages/markdown-dom/test/browser/parity.test.js`. markdown-dom depends on this package and
// not the reverse, so the shared file sits in the lower package and is imported upward-free.
//
// WHY THE TWO PARSERS ARE IMPORTED BY RELATIVE PATH AND NOT AS `@webnubs/markdown`. That
// specifier is condition-dependent, so the bare name would be whichever file the environment
// picked and this file would compare a module with itself.
import { describe, expect, it } from 'vitest';
import {
  parseBlock as parseBlockFromSource,
  parseInline as parseInlineFromSource,
} from '../src/parse.js';
import {
  parseBlock as parseBlockFromBuilt,
  parseInline as parseInlineFromBuilt,
} from '../dist/parse.js';
import CORPUS from './stability-corpus.json';

// The node types the corpus must exercise, written out: this package cannot import a renderer's
// closed set, and the list is the same 22 types `packages/markdown-dom` renders. A construct
// added to the subset is added here in the same commit.
const NODE_TYPES = [
  'blockquote',
  'break',
  'code',
  'definition',
  'delete',
  'emphasis',
  'heading',
  'image',
  'imageReference',
  'inlineCode',
  'link',
  'linkReference',
  'list',
  'listItem',
  'paragraph',
  'root',
  'strong',
  'table',
  'tableCell',
  'tableRow',
  'text',
  'thematicBreak',
];

// Both tiers: the inline tier is a different disable list over the same tokenizer, so a build
// could leave the block tier identical and move the inline one, or the reverse.
const TIERS = [
  { name: 'block', fromSource: parseBlockFromSource, fromBuilt: parseBlockFromBuilt },
  { name: 'inline', fromSource: parseInlineFromSource, fromBuilt: parseInlineFromBuilt },
];

function nodeTypes(tree) {
  const seen = new Set();
  const walk = (node) => {
    if (node === null || typeof node !== 'object') return;
    if (typeof node.type === 'string') seen.add(node.type);
    for (const child of node.children ?? []) walk(child);
  };
  walk(tree);
  return seen;
}

describe('the comparison is not vacuous', () => {
  // Every assertion below is an equality, and two empty things are equal.
  it('loaded a corpus with entries, each carrying an identifier and a source', () => {
    expect(Array.isArray(CORPUS)).toBe(true);
    expect(CORPUS.length).toBeGreaterThanOrEqual(20);
    for (const entry of CORPUS) {
      expect(typeof entry.id, JSON.stringify(entry)).toBe('string');
      expect(entry.id.length).toBeGreaterThan(0);
      expect(typeof entry.source, entry.id).toBe('string');
    }
    expect(new Set(CORPUS.map((entry) => entry.id)).size).toBe(CORPUS.length);
  });

  it('imported TWO parser modules rather than one resolved twice', () => {
    // Both modules append their version to the page-level registry (MODULE-027). Two entries
    // mean two module graphs were evaluated; one would mean both imports resolved to the same
    // file and every comparison below is a module compared with itself.
    expect(Array.isArray(globalThis.groutMarkdownVersions)).toBe(true);
    expect(globalThis.groutMarkdownVersions.length).toBe(2);
  });

  it('parses at least some documents to non-trivial trees', () => {
    const sizes = CORPUS.map((entry) => parseBlockFromSource(entry.source).children.length);
    expect(sizes.filter((size) => size > 0).length).toBeGreaterThanOrEqual(15);
  });

  it('exercises every node type the renderers have a branch for', () => {
    const seen = new Set();
    for (const entry of CORPUS) {
      for (const tier of TIERS) {
        for (const type of nodeTypes(tier.fromSource(entry.source))) seen.add(type);
      }
    }
    const missing = NODE_TYPES.filter((type) => !seen.has(type));
    expect(
      missing,
      'the corpus no longer exercises every construct the renderers can render, so the ' +
        'comparison below says nothing about the missing ones',
    ).toEqual([]);
  });
});

describe('the served parser and the source parser produce the same tree', () => {
  for (const tier of TIERS) {
    describe(`the ${tier.name} tier`, () => {
      for (const entry of CORPUS) {
        it(`${entry.id} — ${entry.why}`, () => {
          expect(
            tier.fromBuilt(entry.source),
            `${entry.id} (${tier.name}): the artefact a host serves and the source module ` +
              'parsed the same content to different trees.',
          ).toEqual(tier.fromSource(entry.source));
        });
      }
    });
  }
});
