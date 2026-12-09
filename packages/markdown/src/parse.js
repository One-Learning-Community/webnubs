// Two entry points, one tokenizer, one node vocabulary.
//
// `parseBlock` and `parseInline` differ in exactly one argument: which disable
// list they hand the tokenizer. Everything else — the syntax extensions, the
// tree-building extensions, the resulting node types — is shared. That is the
// property which lets both field tiers be rendered by one exhaustive dispatch
// over one closed node set, instead of two renderers that drift apart.
//
// The GFM sub-extensions are imported by name. The umbrella `micromark-extension-gfm`
// package is deliberately NOT used: it also pulls in autolink literals and
// footnotes, both of which D-05 excludes from the v1 subset, plus a tagfilter
// whose entire premise is denylisting HTML tag names — the model this project
// rejects. Importing the umbrella would silently widen a list the specification
// describes as closed.

import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmStrikethrough } from 'micromark-extension-gfm-strikethrough';
import { gfmTable } from 'micromark-extension-gfm-table';
import { gfmTaskListItem } from 'micromark-extension-gfm-task-list-item';
import { gfmStrikethroughFromMarkdown } from 'mdast-util-gfm-strikethrough';
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table';
import { gfmTaskListItemFromMarkdown } from 'mdast-util-gfm-task-list-item';
import { BLOCK_TIER_DISABLE, INLINE_TIER_DISABLE, disableExtension } from './tiers.js';
import { MARKDOWN_VERSION } from './version.js';

// THE MODULE ANNOUNCES ITSELF, AND DELETING THIS LINE DELETES A CONFORMANCE
// VERDICT RATHER THAN A DIAGNOSTIC.
//
// What it is for: once a host supplies this parser at a pinned immutable URL
// instead of every widget bundling its own copy, "exactly one copy per page" is
// a property somebody has to be able to check. There is no way to interrogate a
// page for how many times a module graph was instantiated. The only mechanism
// that works is the one the Lit substrate already uses and that
// `packages/conformance/src/assertions/module-topology.js` already reads: each
// copy pushes its version onto a global array as it initialises, and the length
// of that array is the copy count. D-15 makes registering NORMATIVE — a
// third-party parser implementation has to do it too — so the name
// `groutMarkdownVersions` and the shape below are specification text and must
// not be renamed afterwards.
//
// Why an array of version strings rather than a counter or a boolean: a counter
// says two copies loaded and stops. The array says WHICH two. One copy at 1.2.0
// and one at 2.0.0 is a host serving two pinned URLs and is a manifest problem;
// two copies both at 2.0.0 is one URL fetched through two specifiers and is an
// import-map problem. Those are different bugs, and a number cannot distinguish
// them. The reading assertion also preserves a three-way distinction the shape
// has to support — absent (no parser on the page, a genuine zero), present but
// not an array (a count that cannot be read, reported as `cantTell` rather than
// as zero), and present and countable — so this must be an array from the first
// push and must never be replaced with a scalar.
//
// Why it must not be tree-shaken: a top-level push is a side effect, and a
// bundler told the package has none is entitled to drop it, hoist it, or reorder
// it when no export of this module is referenced. Lit survives the same shape
// only because its push lives in a module whose exports are always used, which
// is a property of Lit's graph and not a guarantee of the flag. So
// `package.json` names this module — both its source path and its built path —
// in a targeted `sideEffects` array instead of declaring a blanket `false`. If
// that array is ever collapsed back to `false`, the copy count starts reading
// zero on pages that demonstrably loaded the parser, and it reads zero quietly.
(globalThis.groutMarkdownVersions ??= []).push(MARKDOWN_VERSION);

/** The three GFM syntax extensions in the D-05 subset. Closed list. */
const SYNTAX_EXTENSIONS = Object.freeze([gfmTable(), gfmStrikethrough(), gfmTaskListItem()]);

/** Their tree-building counterparts, in the same order. */
const MDAST_EXTENSIONS = Object.freeze([
  gfmTableFromMarkdown(),
  gfmStrikethroughFromMarkdown(),
  gfmTaskListItemFromMarkdown(),
]);

/**
 * Parse with a given tier's disable list.
 *
 * @param {string} source
 * @param {ReadonlyArray<string>} disable
 * @returns {import('mdast').Root}
 */
function parseWithTier(source, disable) {
  return fromMarkdown(source ?? '', {
    extensions: [...SYNTAX_EXTENSIONS, disableExtension(disable)],
    mdastExtensions: [...MDAST_EXTENSIONS],
  });
}

/**
 * The `markdown` field constraint — the full D-05 subset.
 *
 * @param {string} source
 * @returns {import('mdast').Root} A tree in which no raw-markup node type can
 *   occur, because the constructs that produce them were never tokenized.
 */
export function parseBlock(source) {
  return parseWithTier(source, BLOCK_TIER_DISABLE);
}

/**
 * The `markdown-inline` field constraint — emphasis, inline code, links, and
 * math, with every block construct disabled.
 *
 * The tokenizer still wraps the result in one `paragraph`, because a paragraph
 * is the container the tokenizer falls back to rather than a construct that can
 * be switched off. This entry point unwraps it, so the returned root's children
 * are phrasing content and a caller cannot accidentally render a block box
 * around a field that is supposed to be a title or a label.
 *
 * @param {string} source
 * @returns {import('mdast').Root}
 */
export function parseInline(source) {
  const tree = parseWithTier(source, INLINE_TIER_DISABLE);
  const children = tree.children.flatMap((child) =>
    child.type === 'paragraph' ? child.children : [child],
  );
  return { ...tree, children };
}
