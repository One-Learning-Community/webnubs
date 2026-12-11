// The closed set, asserted over the SET rather than over a count.
//
// The discipline is `packages/eslint-config/test/ban-rules.test.js`'s: a check that can
// only fail in one direction is half a check. Every assertion in this file compares two
// sets, so it goes red when a renderer case DISAPPEARS and red when the parser gains a
// node type that has NO case. A count would pass a swap.
//
// NOTHING HERE RESTATES THE VOCABULARY AS A LITERAL LIST. `NODE_TYPES` is derived from
// the renderer map's own keys; the fixture table is compared against it in both
// directions and then EXECUTED, so a fixture that claims to produce a type it does not
// produce fails rather than padding the set; and the construct table's keys are
// computed from `@webnubs/markdown`'s two tier configurations, so a construct added to
// a tier arrives here as a missing key with a name on it.

import { describe, expect, it } from 'vitest';
import { parseBlock, parseInline } from '@webnubs/markdown';
import { BLOCK_TIER_DISABLE, INLINE_TIER_DISABLE } from '@webnubs/markdown/tiers';
import { NODE_TYPES, renderMarkdown } from '../../src/render.js';

const ALLOW_ALL = () => true;

/** Every node type in a tree, in document order of first appearance. */
function typesIn(tree) {
  const seen = new Set();
  const walk = (node) => {
    if (node === null || typeof node !== 'object') return;
    if (typeof node.type === 'string') seen.add(node.type);
    if (Array.isArray(node.children)) node.children.forEach(walk);
  };
  walk(tree);
  return seen;
}

const sorted = (values) => [...values].sort();

/**
 * One source per node type, keyed by the type it must produce.
 *
 * The keys are compared against `NODE_TYPES` before any of them is used, so this table
 * cannot drift from the renderer in either direction, and each entry is then parsed and
 * checked — so it cannot claim a type it does not produce either.
 */
const PRODUCERS = Object.freeze({
  root: 'anything at all',
  paragraph: 'a paragraph',
  heading: '# a heading',
  thematicBreak: '---',
  blockquote: '> quoted',
  list: '- an item',
  listItem: '- an item',
  code: '```\nfenced\n```',
  inlineCode: 'an `inline` span',
  text: 'plain words',
  emphasis: '*emphasised*',
  strong: '**strong**',
  delete: '~~struck~~',
  break: 'before\\\nafter',
  link: '[label](https://a.test)',
  image: '![alt](https://a.test/i.png)',
  linkReference: '[label][r]\n\n[r]: https://a.test',
  imageReference: '![alt][r]\n\n[r]: https://a.test/i.png',
  definition: '[r]: https://a.test',
  table: '| a | b |\n| - | - |\n| 1 | 2 |',
  tableRow: '| a | b |\n| - | - |\n| 1 | 2 |',
  tableCell: '| a | b |\n| - | - |\n| 1 | 2 |',
});

/**
 * One source per construct the BLOCK tier keeps and the INLINE tier drops.
 *
 * The key set is DERIVED — it is the difference between the two tier disable lists — so
 * widening the subset by one construct fails the first assertion below with that
 * construct's name in the diff, which is TEXT-014 for the tier configuration rather
 * than for the renderer.
 */
const BLOCK_ONLY_CONSTRUCTS = Object.freeze(
  INLINE_TIER_DISABLE.filter((name) => !BLOCK_TIER_DISABLE.includes(name)),
);

const CONSTRUCT_FIXTURES = Object.freeze({
  blockQuote: { source: '> quoted', types: ['blockquote'] },
  codeFenced: { source: '```\nfenced\n```', types: ['code'] },
  codeIndented: { source: '    indented', types: ['code'] },
  headingAtx: { source: '# atx', types: ['heading'] },
  setextUnderline: { source: 'setext\n======', types: ['heading'] },
  thematicBreak: { source: '---', types: ['thematicBreak'] },
  list: { source: '- item', types: ['list', 'listItem'] },
  definition: { source: '[r]: https://a.test', types: ['definition'] },
  hardBreakEscape: { source: 'before\\\nafter', types: ['break'] },
  table: { source: '| a |\n| - |\n| 1 |', types: ['table', 'tableRow', 'tableCell'] },
});

/**
 * One source per construct the BLOCK tier itself disables.
 *
 * Derived the same way, and asserting the other half of property 2: these produce no
 * node the renderer would have to have a branch for, because the tokenizer never
 * tokenized them. `htmlFlow` and `htmlText` are why there is no `html` case.
 */
const DISABLED_CONSTRUCT_FIXTURES = Object.freeze({
  htmlFlow: '<div onclick="x">raw block</div>',
  htmlText: 'a <em onmouseover="x">raw span</em> b',
  autolink: '<https://a.test>',
});

describe('markdown-dom exhaustive dispatch', () => {
  it('has a case for every node type in the fixture table, and no case without one', () => {
    // Both directions in one assertion. A branch deleted from the renderer leaves a key
    // here with nothing to match; a branch added without a fixture leaves a NODE_TYPES
    // entry with nothing to match. Either way the diff names the type.
    expect(sorted(Object.keys(PRODUCERS))).toEqual(sorted(NODE_TYPES));
  });

  it('is not vacuous: the set is non-empty and frozen', () => {
    expect(NODE_TYPES.length).toBeGreaterThanOrEqual(20);
    expect(Object.isFrozen(NODE_TYPES)).toBe(true);
  });

  it.each(Object.entries(PRODUCERS))('really produces %s from its fixture', (type, source) => {
    // The table cannot lie. Without this, a fixture could be any string at all and the
    // set comparison above would still pass — a restated list wearing a test's clothes.
    expect([...typesIn(parseBlock(source))]).toContain(type);
  });

  it('renders every fixture without reaching the unknown-type throw', () => {
    for (const source of Object.values(PRODUCERS)) {
      expect(() => renderMarkdown(parseBlock(source), { urlPolicy: ALLOW_ALL })).not.toThrow();
    }
  });

  it('produces exactly the closed set over the whole corpus, and nothing outside it', () => {
    const produced = new Set();
    for (const source of Object.values(PRODUCERS)) {
      for (const type of typesIn(parseBlock(source))) produced.add(type);
    }
    // Set equality, so a type the parser emits with no branch fails here and a branch
    // no fixture reaches fails here too.
    expect(sorted(produced)).toEqual(sorted(NODE_TYPES));
  });

  it('renders the inline tier out of the same closed set', () => {
    // TEXT-007: one tokenizer, two disable lists, ONE node vocabulary. If the inline
    // tier could produce a type the block tier cannot, this renderer would need a
    // second set and the two would drift.
    const produced = new Set();
    for (const source of Object.values(PRODUCERS)) {
      for (const type of typesIn(parseInline(source))) produced.add(type);
      expect(() => renderMarkdown(parseInline(source), { urlPolicy: ALLOW_ALL })).not.toThrow();
    }
    expect(sorted(produced).filter((type) => !NODE_TYPES.includes(type))).toEqual([]);
  });

  it('carries a fixture for every construct the block tier keeps and the inline tier drops', () => {
    // DERIVED FROM THE TIER CONFIGURATION, not restated. Adding a construct to the
    // subset means adding it to INLINE_TIER_DISABLE so the inline tier still excludes
    // it — and that arrives here as a key with no fixture, naming the construct.
    expect(sorted(Object.keys(CONSTRUCT_FIXTURES))).toEqual(sorted(BLOCK_ONLY_CONSTRUCTS));
    expect(BLOCK_ONLY_CONSTRUCTS.length).toBeGreaterThanOrEqual(10);
  });

  it.each(Object.entries(CONSTRUCT_FIXTURES))(
    'renders every node type the %s construct produces',
    (name, { source, types }) => {
      const produced = typesIn(parseBlock(source));
      for (const type of types) {
        expect([...produced]).toContain(type);
        expect(NODE_TYPES).toContain(type);
      }
      expect(() => renderMarkdown(parseBlock(source), { urlPolicy: ALLOW_ALL })).not.toThrow();
    },
  );

  it('carries a fixture for every construct the block tier itself disables', () => {
    expect(sorted(Object.keys(DISABLED_CONSTRUCT_FIXTURES))).toEqual(sorted(BLOCK_TIER_DISABLE));
  });

  it.each(Object.entries(DISABLED_CONSTRUCT_FIXTURES))(
    'produces no unrenderable node from the disabled %s construct',
    (name, source) => {
      const produced = typesIn(parseBlock(source));
      expect([...produced]).not.toContain('html');
      expect(sorted(produced).filter((type) => !NODE_TYPES.includes(type))).toEqual([]);
      // Anti-vacuity: the fixture parsed to something. A source that produced an empty
      // tree would satisfy every assertion above by having nothing in it.
      expect([...produced]).toContain('text');
    },
  );

  it('fails loudly on a node type it has no branch for', () => {
    // FED A SYNTHETIC UNKNOWN TYPE, so the exhaustiveness is proven without breaking
    // the file it guards. Transcribed from the analog: `html` is the type that cannot
    // occur, which makes it the right one to prove the throw with.
    expect(() =>
      renderMarkdown({ type: 'root', children: [{ type: 'html', value: '<img onerror=x>' }] }),
    ).toThrowError(/no branch for the node type "html"/);
  });

  it('names the type in the message whatever the type is', () => {
    expect(() => renderMarkdown({ type: 'footnoteReference' })).toThrowError(
      /no branch for the node type "footnoteReference"/,
    );
    expect(() => renderMarkdown({ type: 42 })).toThrowError(/no branch for the node type 42/);
    expect(() => renderMarkdown({ children: [] })).toThrowError(
      /no branch for the node type undefined/,
    );
  });

  it('throws on an inherited property name rather than treating it as a branch', () => {
    // The renderer map has a null prototype AND the membership test runs before the
    // index. Either alone would leave one of these reaching an inherited function.
    for (const type of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
      expect(() => renderMarkdown({ type })).toThrowError(/no branch for the node type/);
    }
  });

  it('throws from inside a subtree, not only at the root', () => {
    // A dispatch that only checked the root would pass every case above.
    const nested = {
      type: 'root',
      children: [
        { type: 'blockquote', children: [{ type: 'paragraph', children: [{ type: 'html' }] }] },
      ],
    };
    expect(() => renderMarkdown(nested)).toThrowError(/no branch for the node type "html"/);
  });
});

describe('markdown-dom node vocabulary', () => {
  // Written out here on purpose, as the one place the vocabulary is a literal: the set the
  // retired Lit renderer rendered, which this renderer was transcribed from. Widening the
  // subset means editing this list in the same commit, with a spec minor behind it.
  it('is the pinned closed set', () => {
    expect(sorted(NODE_TYPES)).toEqual([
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
    ]);
  });
});
