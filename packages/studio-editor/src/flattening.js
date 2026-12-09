// What an inline-tier field dropped, reported as a report.
//
// THE TONE RULE IS A HARD CONSTRAINT ON THIS FILE AND ON THE COPY IT RESOLVES, and
// it is written here rather than left to a style guide because the specification
// makes it normative in the negative.
//
// FORM-023: a value in a `markdown-inline` field that contains block-level Markdown
// syntax MUST NOT be treated as invalid. The paragraph that follows it in
// `spec/protocol/11-form-schema.md` §9 says, in the specification's own words,
// "**This paragraph is non-normative and describes an authoring affordance, not a
// verdict.**" It then says what this affordance must never become: "What it must
// never become is a validity outcome. An authoring affordance that could fail would
// make the two sides of the SCHEMA parity guarantee disagree — the studio refusing
// what the renderer accepts — and it would blame an author for a tier the *widget*
// chose. The tier is a property of the field, not a mistake the author made."
//
// SO THIS REPORTS AND NEVER JUDGES. Three consequences, each of which somebody will
// otherwise undo:
//
//  1. The copy is PAST TENSE and describes what happened. It does not say the value
//     is wrong, and it does not say the author did anything.
//  2. The copy must not use the vocabulary that describes a rejected value.
//     `test/flattening.test.js` asserts the RESOLVED string against an explicit list
//     of forbidden words, so a copy edit that reintroduces one fails there rather
//     than being noticed by a reader of the finished product.
//  3. It renders in the muted foreground, beside the control and never in the error
//     position, and it never reaches the live region. A report announced as a status
//     message is a verdict by delivery even if it is not one by wording.
//
// AND THE COMPARISON CALLS THE PARSER'S TWO TIER ENTRY POINTS RATHER THAN
// RE-DERIVING THE DIFFERENCE. `@webnubs/markdown` owns the tier configuration — which
// constructs each tier disables and why — and `packages/content-validate`'s Markdown
// constraint already depends on that ownership: the decoded-URL rule is only correct
// because `characterReference` stays enabled in both tiers. A second statement of the
// difference here would drift from it, and the first symptom of the drift would be a
// report naming something the renderer does not actually drop.
//
// This module imports `@webnubs/markdown`, `./markdown-preview.js` and
// `./i18n/fill.js`.

import { parseBlock, parseInline } from '@webnubs/markdown';
import { NODE_TYPES } from './markdown-preview.js';
import { fill } from './i18n/fill.js';

/**
 * The node types the comparison ignores, and why each one is on the list.
 *
 * `root` is the tree itself and is present in both by construction.
 *
 * `paragraph` IS THE INTERESTING ONE AND ITS EXCLUSION IS A DELIBERATE NARROWING.
 * `tiers.js` records that the inline tier still yields a wrapping paragraph — the
 * paragraph is the tokenizer's container of last resort rather than a construct that
 * can be disabled — and `parseInline` unwraps it. So the block tree has a paragraph
 * for every value, including a one-line one, and the inline tree has none. Comparing
 * them without this exclusion would report "paragraphs were removed" for EVERY value
 * an author typed, which is both untrue and the fastest way to teach somebody to
 * ignore this report.
 *
 * The cost is real and is recorded rather than hidden: a value of two paragraphs does
 * lose its paragraph break in the inline tier, and this report does not say so.
 *
 * @type {ReadonlySet<string>}
 */
const NOT_COMPARED = Object.freeze(new Set(['root', 'paragraph']));

/** The renderer's closed set, for the membership test before a catalog key is built. */
const KNOWN_TYPES = Object.freeze(new Set(NODE_TYPES));

/**
 * What the inline tier drops from a value, relative to the block tier.
 *
 * @param {unknown} value The authored value, unrepaired.
 * @returns {ReadonlyArray<string>} Node types present in the block-tier tree and
 *   absent from the inline-tier one, in the order they first appear in the block
 *   tree — so the report reads in the order an author would find them in their own
 *   text. Empty for a value that loses nothing, and for anything that is not a
 *   string.
 */
export function flattenedTypes(value) {
  if (typeof value !== 'string' || value === '') return Object.freeze([]);

  let block;
  let inline;
  try {
    block = parseBlock(value);
    inline = parseInline(value);
  } catch {
    // The parser is total over strings in practice. This is the same belt-and-braces
    // `content-validate` applies, and for the same reason: an affordance that threw
    // would take down the field it was trying to help with — and, worse, would turn a
    // non-verdict into a failure.
    return Object.freeze([]);
  }

  const survives = typesIn(inline);
  const removed = [];
  for (const type of typesIn(block)) {
    if (NOT_COMPARED.has(type) || survives.has(type)) continue;
    removed.push(type);
  }
  return Object.freeze(removed);
}

/**
 * The sentence an author reads, or `''` when there is nothing to report.
 *
 * THE STRING IS ASSEMBLED HERE AND NOT IN A COMPONENT because UI-SPEC I-3 forbids a
 * display literal in a component and this sentence has two holes in it — a count,
 * which selects the plural category, and a list, which does not. The count goes
 * through the resolver (`Intl.PluralRules`, `Intl.NumberFormat`); the list goes
 * through `fill`. Splitting the sentence into fragments so the values could sit
 * between them is the obvious alternative and it hands a translator pieces they
 * cannot reorder.
 *
 * @param {ReadonlyArray<string>} removed From {@link flattenedTypes}.
 * @param {(key: string, count?: number) => string} chrome The studio chrome resolver.
 * @param {string} [locale] For the list conjunction. A comma-joined list is an
 *   English convention; `Intl.ListFormat` is the platform's answer for every other
 *   language, with the same fallback discipline `i18n/resolve.js` uses for a locale
 *   tag it cannot parse.
 * @returns {string}
 */
export function describeFlattening(removed, chrome, locale = 'en') {
  if (!Array.isArray(removed) || removed.length === 0) return '';

  // MEMBERSHIP BEFORE THE KEY IS BUILT. A type outside the renderer's closed set
  // would compose a catalog key nobody wrote, which resolves to the key itself and
  // puts a dotted identifier in the middle of a sentence. Filtering first means the
  // report names only things this studio has a word for.
  const names = removed
    .filter((type) => KNOWN_TYPES.has(type))
    .map((type) => chrome(`studio.markdown.element.${type}`));

  if (names.length === 0) return '';

  return fill(chrome('studio.markdown.flattened', names.length), { list: conjoin(names, locale) });
}

/**
 * Every node type in a tree, as a set, in nothing in particular — the ORDER comes
 * from the block-tier walk in {@link flattenedTypes}, which is depth-first and
 * therefore document order.
 *
 * @param {unknown} tree
 * @returns {Set<string>}
 */
function typesIn(tree) {
  /** @type {Set<string>} */
  const found = new Set();
  /** @type {unknown[]} */
  const stack = [tree];

  while (stack.length > 0) {
    const node = stack.pop();
    if (node === null || typeof node !== 'object') continue;

    const record = /** @type {{type?: unknown, children?: unknown}} */ (node);
    if (typeof record.type === 'string') found.add(record.type);
    // Reversed, so that popping visits children left to right and the insertion
    // order of the set is document order.
    if (Array.isArray(record.children)) {
      for (let index = record.children.length - 1; index >= 0; index -= 1) {
        stack.push(record.children[index]);
      }
    }
  }

  return found;
}

/**
 * Join names the way the reader's language joins them.
 *
 * @param {string[]} names
 * @param {string} locale
 * @returns {string}
 */
function conjoin(names, locale) {
  try {
    return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(names);
  } catch {
    // An unusable locale tag is a configuration fault rather than a runtime condition
    // an author caused, and a comma-joined list is present and legible. The studio
    // failing to render a field because a locale tag had a typo in it is not.
    return names.join(', ');
  }
}
