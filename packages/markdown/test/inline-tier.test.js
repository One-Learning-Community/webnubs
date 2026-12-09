// Assumption A3, closed.
//
// The construct names in INLINE_TIER_DISABLE were extracted from tokenizer
// source and are therefore trustworthy individually. What was untested is that
// this particular COMBINATION yields exactly the D-09 inline grammar. A test
// that only asserts the exclusion direction would pass for a disable list that
// switches off the entire language; a test that only asserts the inclusion
// direction would pass for a list that switches off nothing. Both directions
// together are what make this a specification of the tier rather than a smoke
// test — and the spec sentences in `08-rich-text.md` are written from it.

import { describe, expect, it } from 'vitest';
import { parseBlock, parseInline } from '../src/parse.js';
import { BLOCK_TIER_DISABLE, INLINE_TIER_DISABLE, disableExtension } from '../src/tiers.js';

/** Every block-level node type the D-05 subset can produce. */
const BLOCK_NODE_TYPES = [
  'blockquote',
  'code',
  'definition',
  'heading',
  'list',
  'listItem',
  'table',
  'tableCell',
  'tableRow',
  'thematicBreak',
];

/** Multi-line input exercising one instance of every block construct. */
const EVERY_BLOCK_CONSTRUCT = [
  '# A heading',
  '',
  '```js',
  'code();',
  '```',
  '',
  '- one',
  '- two',
  '',
  '- [ ] a task',
  '',
  '> a quotation',
  '',
  '---',
  '',
  '| a | b |',
  '| - | - |',
  '| 1 | 2 |',
  '',
  '    an indented code block',
  '',
  '[ref]: https://example.com',
  '',
  'Setext heading',
  '==============',
].join('\n');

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

describe('the inline tier excludes every block construct', () => {
  it('yields no block-level node type for input full of them', () => {
    const present = [...nodeTypes(parseInline(EVERY_BLOCK_CONSTRUCT))];
    const leaked = present.filter((type) => BLOCK_NODE_TYPES.includes(type));
    expect(leaked).toEqual([]);
  });

  it('yields no wrapping paragraph either — the entry point unwraps it', () => {
    expect(nodeTypes(parseInline('a title')).has('paragraph')).toBe(false);
  });

  it('is a real exclusion, not an empty parse — the same input is full of blocks in the block tier', () => {
    // Without this, the assertion above would pass for a disable list that
    // silently produced nothing at all.
    const present = nodeTypes(parseBlock(EVERY_BLOCK_CONSTRUCT));
    const found = BLOCK_NODE_TYPES.filter((type) => present.has(type));
    expect(found).toEqual(BLOCK_NODE_TYPES);
  });
});

describe('the inline tier keeps the constructs D-09 names', () => {
  const KEPT = [
    ['emphasis', 'an *emphasised* word', 'emphasis'],
    ['strong emphasis', 'a **strong** word', 'strong'],
    ['inline code', 'an `inline code` span', 'inlineCode'],
    ['an explicit link', 'a [link](https://example.com) here', 'link'],
    ['strikethrough', 'a ~~struck~~ word', 'delete'],
  ];

  for (const [label, source, expectedType] of KEPT) {
    it(`keeps ${label}`, () => {
      expect(nodeTypes(parseInline(source)).has(expectedType)).toBe(true);
    });
  }

  it('keeps them all at once, with no block node anywhere', () => {
    const present = nodeTypes(
      parseInline('*em* `code` [link](https://example.com) ~~struck~~ **strong**'),
    );
    expect([...present].sort()).toEqual([
      'delete',
      'emphasis',
      'inlineCode',
      'link',
      'root',
      'strong',
      'text',
    ]);
  });
});

describe('both tiers are one tokenizer with two disable lists', () => {
  it('the inline list is the block list plus block constructs', () => {
    expect(INLINE_TIER_DISABLE.slice(0, BLOCK_TIER_DISABLE.length)).toEqual([
      ...BLOCK_TIER_DISABLE,
    ]);
    expect(INLINE_TIER_DISABLE.length).toBeGreaterThanOrEqual(9);
  });

  it('disables raw markup and autolinks in both tiers', () => {
    for (const name of ['htmlFlow', 'htmlText', 'autolink']) {
      expect(BLOCK_TIER_DISABLE).toContain(name);
      expect(INLINE_TIER_DISABLE).toContain(name);
    }
  });

  it('leaves character references enabled in both tiers', () => {
    // Load-bearing: this is the reason the URL allowlist must run on the fully
    // decoded URL. If a future change disables it, that reason evaporates and
    // somebody will "simplify" the allowlist into a literal comparison.
    expect(BLOCK_TIER_DISABLE).not.toContain('characterReference');
    expect(INLINE_TIER_DISABLE).not.toContain('characterReference');
  });

  it('shapes the disable list the way the tokenizer reads it', () => {
    expect(disableExtension(['htmlFlow'])).toEqual({ disable: { null: ['htmlFlow'] } });
  });
});
