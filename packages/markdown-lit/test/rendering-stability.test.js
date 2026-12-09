// Content authored before the parser was externalised renders identically after it.
//
// THIS FILE CARRIES TWO PURPOSES AND THEY ARE NOT THE SAME CLAIM. Keeping them apart is
// the point of this paragraph, because the second one looks like the first and is much
// weaker.
//
//   1. THE COMPARISON. Every corpus document is parsed TWICE — once through
//      `packages/markdown/src/parse.js` and once through `packages/markdown/dist/parse.js`
//      — rendered through the same `renderMarkdown` under the same URL policy, and the
//      two template results are required to be equal in their joined statics and deeply
//      equal in their flattened bound values. This is a MEASUREMENT of a property, not an
//      assertion about one: the same content, the same renderer, the parser reached two
//      different ways, producing the same output. It is what turns "externalising the
//      parser does not change any rendered output" from an assumption into a fact, and
//      neither side of it is a recording of the other.
//
//   2. THE GOLDEN. `rendering-stability-golden.json` holds the joined statics AND the
//      flattened bound values for every corpus document in both tiers. The comparison
//      above proves the two resolutions agree TODAY; it would go on agreeing perfectly
//      if the Markdown subset, a tier's disable list, or the renderer's node table
//      changed, because both sides would move together. The golden is what makes such a
//      change a visible diff instead of a silent re-render.
//
// THE GOLDEN CARRIES THE VALUES AS WELL AS THE STATICS, AND THE PLAN THAT COMMISSIONED
// IT ASKED ONLY FOR THE STATICS. The statics are the markup, and a golden of markup alone
// cannot see the change that matters most here: `&lt;b&gt;` currently decodes to the TEXT
// `<b>` and arrives as a bound value, so a decoding change would move no static at all
// and would move both resolutions together, invisible to purpose 1 and to a statics-only
// golden alike. Serialising the values costs one substitution — Lit's `nothing` sentinel
// is a symbol and is written as a marker string — and buys the half of "renders
// identically" that a markup diff cannot reach.
//
// REGENERATING THE GOLDEN IS A DECISION THAT REQUIRES AN ARGUMENT, AND THERE IS NO SCRIPT
// THAT DOES IT. That absence is deliberate and it is the same discipline the size budgets
// and `notYetAssertedCeiling` are already under: a number a tool rewrites is a number
// nobody defends. When an entry here fails, the failure prints the identifier, the tier
// and both strings; moving the golden means editing one line by hand, in a commit whose
// message says which spec minor, which tier change or which renderer branch moved it. A
// golden regenerated to make a change pass is the failure this arrangement exists to
// prevent.
//
// WHY THE TWO PARSERS ARE IMPORTED BY RELATIVE PATH AND NOT AS `@webnubs/markdown`. That
// specifier is condition-dependent: `browser` resolves to `dist/parse.js` and `default`
// to `src/parse.js`, so the bare specifier would name whichever one the environment
// picked and this file would compare a module with itself — the exact vacuity it exists
// to rule out. Naming both files is what makes the two resolutions two.
//
// WHY THIS FILE IS IN A BROWSER PROJECT WHEN `render.test.js` IS NOT. It asserts on
// template statics and bound values, so the DOM is not what it is about — that is
// `render.test.js`'s argument for staying in the fast project and it holds here too. The
// DOM is what the artefact under comparison requires in order to LOAD: `dist/parse.js`
// resolves `decode-named-character-reference`'s `browser` condition to a module that runs
// `document.createElement('i')` at module scope. A stub was rejected because the corpus
// puts that decoder on the path being compared. `packages/markdown-lit/vitest.config.ts`
// carries the measurement.
//
// THE `statics()` AND `values()` HELPERS ARE TRANSCRIBED FROM `render.test.js` RATHER THAN
// IMPORTED FROM IT. Importing a sibling test file to share a helper makes one file's
// collection depend on the other's, across two projects that run in different
// environments; the two copies are eleven lines each and their drift would be visible as
// a failure here rather than as a silent agreement.

import { describe, expect, it } from 'vitest';
import { renderMarkdown, NODE_TYPES } from '../src/render.js';
import {
  parseBlock as parseBlockFromSource,
  parseInline as parseInlineFromSource,
} from '../../markdown/src/parse.js';
import {
  parseBlock as parseBlockFromBuilt,
  parseInline as parseInlineFromBuilt,
} from '../../markdown/dist/parse.js';
import CORPUS from './rendering-stability-corpus.json';
import GOLDEN from './rendering-stability-golden.json';

/**
 * The URL policy every render below runs under.
 *
 * ALLOW-ALL, DELIBERATELY, AND IT IS NOT A WEAKENING. `renderMarkdown` defaults to
 * refusing every address, and under that default the link, image, linkReference and
 * imageReference branches all emit the same address-free shape — so four of the
 * renderer's twenty-two node types would be compared in a form that cannot tell them
 * apart. The subject here is whether two parsers produce the same tree, not whether the
 * policy works; the policy has its own tests in `render.test.js`, where refusal is what
 * is being asserted.
 */
const ALLOW_ALL = () => true;

const isTemplate = (value) => value !== null && typeof value === 'object' && '_$litType$' in value;

/** Every static string in the template tree, joined. This is the whole of the markup. */
function statics(value) {
  const parts = [];
  const walk = (node) => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (!isTemplate(node)) return;
    parts.push(...node.strings);
    node.values.forEach(walk);
  };
  walk(value);
  return parts.join('');
}

/** Every bound value in the template tree, flattened. This is the whole of the content. */
function values(value) {
  const found = [];
  const walk = (node) => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (!isTemplate(node)) {
      found.push(node);
      return;
    }
    node.values.forEach(walk);
  };
  walk(value);
  return found;
}

/**
 * The marker a JSON golden stands Lit's `nothing` sentinel behind.
 *
 * A SENTINEL RATHER THAN `null`, so that a branch which stopped emitting `nothing` and
 * started emitting a real `null` is a visible difference rather than an equal one.
 */
const NOTHING = '«nothing»';

/** The bound values in a form a committed JSON file can hold. */
const serialisedValues = (value) =>
  values(value).map((entry) => (typeof entry === 'symbol' ? NOTHING : entry));

/**
 * The two tiers, each with the two resolutions of the parser it must agree across.
 *
 * BOTH TIERS RATHER THAN THE BLOCK ONE ALONE. The inline tier is a different disable
 * list over the same tokenizer, so a build that dropped a sub-extension could leave the
 * block tier identical and move the inline one, or the reverse.
 */
const TIERS = [
  { name: 'block', fromSource: parseBlockFromSource, fromBuilt: parseBlockFromBuilt },
  { name: 'inline', fromSource: parseInlineFromSource, fromBuilt: parseInlineFromBuilt },
];

/** @returns {Set<string>} every distinct `type` in an mdast tree. */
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

const key = (id, tier) => `${id}|${tier}`;

describe('the fixture is not vacuous', () => {
  // EVERY ASSERTION BELOW THIS BLOCK IS AN EQUALITY, AND TWO EMPTY THINGS ARE EQUAL. A
  // corpus that failed to load, a golden that parsed to `{}`, or a pair of imports that
  // resolved to one module would each satisfy the whole file while proving the opposite
  // of what it claims.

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

  it('renders at least one document to non-empty markup', () => {
    // The floor the empty and whitespace-only entries make necessary: a corpus of
    // nothing but those two would compare two empty strings for every case and pass.
    const rendered = CORPUS.map((entry) =>
      statics(renderMarkdown(parseBlockFromSource(entry.source), { urlPolicy: ALLOW_ALL })),
    );
    expect(rendered.some((markup) => markup.length > 0)).toBe(true);
    expect(rendered.filter((markup) => markup.length > 40).length).toBeGreaterThanOrEqual(15);
  });

  it('imported TWO parser modules rather than one resolved twice', () => {
    // THE STRONGEST ANTI-VACUITY CHECK IN THIS FILE, AND IT IS FREE. Both parser modules
    // announce their version into the page-level registry MODULE-027 names, appending
    // rather than replacing. Two entries means two module graphs were evaluated on this
    // page; one would mean the bundler resolved both imports to the same file and every
    // comparison below is a module compared with itself.
    expect(Array.isArray(globalThis.groutMarkdownVersions)).toBe(true);
    expect(globalThis.groutMarkdownVersions.length).toBe(2);
  });

  it('exercises every node type the renderer has a branch for', () => {
    // The corpus's coverage of TEXT-003 asserted against the renderer's own closed set
    // rather than against a list retyped here, which would drift the moment a spec minor
    // added a construct. `NODE_TYPES` is derived from the branch table itself.
    const seen = new Set();
    for (const entry of CORPUS) {
      for (const tier of TIERS) {
        for (const type of nodeTypes(tier.fromSource(entry.source))) seen.add(type);
      }
    }
    const missing = NODE_TYPES.filter((type) => !seen.has(type));
    expect(
      missing,
      'the corpus no longer exercises every construct the renderer can render, so the ' +
        'comparison below says nothing about the missing ones',
    ).toEqual([]);
  });

  it('holds a golden entry for every corpus document in both tiers, and no others', () => {
    const expected = CORPUS.flatMap((entry) => TIERS.map((tier) => key(entry.id, tier.name)));
    expect(Object.keys(GOLDEN).sort()).toEqual([...expected].sort());
    for (const [name, recorded] of Object.entries(GOLDEN)) {
      expect(typeof recorded.statics, name).toBe('string');
      expect(Array.isArray(recorded.values), name).toBe(true);
    }
  });
});

describe('the same content renders identically through both resolutions of the parser', () => {
  for (const tier of TIERS) {
    describe(`the ${tier.name} tier`, () => {
      for (const entry of CORPUS) {
        it(`${entry.id} — ${entry.why}`, () => {
          const fromSource = renderMarkdown(tier.fromSource(entry.source), {
            urlPolicy: ALLOW_ALL,
          });
          const fromBuilt = renderMarkdown(tier.fromBuilt(entry.source), {
            urlPolicy: ALLOW_ALL,
          });

          expect(
            statics(fromBuilt),
            `${entry.id} (${tier.name}): the artefact a host serves and the source module ` +
              'produced different MARKUP for the same content. The statics are literal text ' +
              'in the renderer, so this is a difference in the parsed tree, not in the ' +
              'rendering of it.',
          ).toBe(statics(fromSource));

          expect(
            values(fromBuilt),
            `${entry.id} (${tier.name}): the artefact a host serves and the source module ` +
              'produced the same markup and different CONTENT. Every bound value came out of ' +
              'the parser, so the two trees differ in a leaf rather than in their shape.',
          ).toEqual(values(fromSource));
        });
      }
    });
  }
});

describe('the rendered markup is what it was when the golden was written', () => {
  // The second purpose, kept separate from the first on purpose. See the header.
  for (const tier of TIERS) {
    for (const entry of CORPUS) {
      it(`${entry.id} (${tier.name}) matches the committed golden`, () => {
        const rendered = renderMarkdown(tier.fromSource(entry.source), { urlPolicy: ALLOW_ALL });
        const recorded = GOLDEN[key(entry.id, tier.name)];

        expect(
          statics(rendered),
          `${entry.id} (${tier.name}): the rendered MARKUP has moved away from the golden. ` +
            'This is a real change to what authored content looks like. Regenerating the ' +
            'golden requires an argument — name the spec minor, the tier change or the ' +
            'renderer branch that moved it in the commit message, and edit the entry by hand.',
        ).toBe(recorded.statics);

        expect(
          serialisedValues(rendered),
          `${entry.id} (${tier.name}): the rendered CONTENT has moved away from the golden ` +
            'while the markup stayed put. A change in what a character reference decodes to, ' +
            'or in which text a construct carries, looks exactly like this and moves both ' +
            'resolutions of the parser together — so nothing else in this file can see it.',
        ).toEqual(recorded.values);
      });
    }
  }
});
