// The two field tiers (D-09) are one tokenizer with two disable lists.
//
// Construct names below were extracted from `micromark-core-commonmark@2.0.3`
// source. The disable mechanism itself was verified in
// `micromark@4.0.2 lib/create-tokenizer.js:415`:
//
//     context.parser.constructs.disable.null.includes(construct.name)
//
// The full disableable core set is: attention, autolink, blockQuote,
// characterEscape, characterReference, codeFenced, codeIndented, codeText,
// definition, hardBreakEscape, headingAtx, htmlFlow, htmlText, labelEnd,
// labelStartImage, labelStartLink, lineEnding, list, setextUnderline,
// thematicBreak.
//
// Two facts a future contributor will otherwise undo:
//
//  1. `characterReference` stays ENABLED in both tiers. Authors legitimately
//     need `&amp;` and `&nbsp;`, so removing the construct would break ordinary
//     prose. That is exactly why the URL scheme allowlist must run on the FULLY
//     DECODED and normalised URL: an entity-encoded scheme is a legal thing for
//     an author to write, so the allowlist cannot assume it is looking at
//     literal text. See TEXT requirements in `spec/protocol/08-rich-text.md`.
//
//  2. The inline tier still yields a single wrapping `paragraph` node. That is
//     not a leak of a block construct — the paragraph is the tokenizer's
//     container of last resort, not a construct that can be disabled — and the
//     inline entry point in `parse.js` unwraps it. Do not attempt to remove it
//     by disabling something.

/**
 * Tier 1 — the `markdown` field constraint (D-05, the full v1 subset).
 *
 * @type {ReadonlyArray<string>}
 */
export const BLOCK_TIER_DISABLE = Object.freeze([
  'htmlFlow', // no raw HTML blocks — no `html` node can exist in the tree
  'htmlText', // no inline raw HTML
  'autolink', // D-05: links stay explicit so the URL allowlist applies uniformly
]);

/**
 * Tier 2 — the `markdown-inline` field constraint (D-09: emphasis, inline code,
 * links, and math; no block constructs).
 *
 * The first three entries are inherited from the block tier; the nine that
 * follow are the core block constructs. The final entry, `table`, is not a core
 * construct — it is contributed by the GFM table extension, which carries
 * `name: 'table'` and is therefore disableable through the same mechanism. It
 * is listed separately because the research's verified list covers
 * `micromark-core-commonmark` only; leaving it out would let the one block
 * construct the subset adds on top of CommonMark through the inline tier.
 *
 * @type {ReadonlyArray<string>}
 */
export const INLINE_TIER_DISABLE = Object.freeze([
  ...BLOCK_TIER_DISABLE,
  'blockQuote',
  'codeFenced',
  'codeIndented',
  'headingAtx',
  'setextUnderline',
  'thematicBreak',
  'list',
  'definition',
  'hardBreakEscape',
  'table', // GFM extension construct, not core — see the note above
]);

/**
 * Wrap a list of construct names as a micromark extension that disables them.
 *
 * @param {ReadonlyArray<string>} names
 * @returns {{disable: {null: ReadonlyArray<string>}}}
 */
export const disableExtension = (names) => ({ disable: { null: names } });
