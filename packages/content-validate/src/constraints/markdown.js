// The two Markdown field constraints. This file CALLS the parser; it does not
// re-implement one.
//
// `@webnubs/markdown` owns the tier configuration — which constructs are
// disabled for `markdown` and which for `markdown-inline` — and that
// configuration is the premise of the decoded-URL rule in `./url.js`. A second
// tokenizer here would drift from it, and the first symptom of the drift would
// be a scheme check running against a string the real renderer never produces.
//
// The check has two parts and they are asymmetric on purpose.
//
// PART ONE — the assertion the tokenizer cannot make for itself. Disabling
// `htmlFlow` and `htmlText` guarantees no raw-markup node can exist in the tree,
// which is why this project needs no sanitiser. It guarantees nothing about the
// TARGET of a link, because a link is an ordinary Markdown construct and its URL
// is ordinary text. So the tree is walked and every URL it carries is put
// through the scheme allowlist.
//
// EVERY NODE CARRYING A `url` IS CHECKED, RATHER THAN AN ENUMERATED LIST OF NODE
// TYPES, and that choice was forced by a measurement. The obvious list is `link`
// and `image`. It is incomplete:
//
//     parseBlock('[x][ref]\n\n[ref]: &#106;avascript:alert(1)')
//       ->  definition node, url === 'javascript:alert(1)'
//
// A link reference definition carries the target, the `linkReference` that uses
// it does not, and a walk over `link` and `image` alone finds no URL at all in
// that document while the renderer resolves the reference and renders the link.
// Enumerating node types fails open on every type not in the list, including
// ones a future mdast minor may add; asking whether a node carries a `url` fails
// closed on all of them.
//
// PART TWO — what is NOT rejected, which the specification pins down explicitly.
// FORM-023: a value in a `markdown-inline` field that contains block-level
// Markdown syntax MUST NOT be treated as invalid. See `checkMarkdown` below.

import { parseBlock, parseInline } from '@webnubs/markdown';
import { schemeOf, USE_HTTPS } from './url.js';

/**
 * The `markdown` and `markdown-inline` field constraints.
 *
 * FORM-023 IS WHY THERE IS NO TIER-POLICING BRANCH IN THIS FUNCTION, and its
 * absence is the requirement rather than an omission. A `#` at the start of an
 * inline-tier value never became a heading: TEXT-006 requires the inline tier to
 * produce no block-level node, so the tokenizer produced text. Measured —
 * `parseInline('# heading\n\n- item')` yields two `text` nodes and nothing else.
 * There is no block node to reject, and a validator that rejected the input
 * anyway would be asserting a property the parser already guarantees while
 * telling an author their content is broken when it is not. It would also blame
 * the author for a tier the WIDGET chose.
 *
 * A host may still want to show an author what the inline tier dropped relative
 * to the block tier — that a line they typed as a heading will appear as
 * ordinary text with a `#` in front of it. That is a good thing to build and it
 * is an authoring affordance, not a verdict: made into one, it would have the
 * studio refusing what the renderer accepts, which is FORM-026 broken.
 *
 * @param {unknown} value The authored value, unrepaired.
 * @param {string} instancePath RFC 6901 pointer to where the value sits.
 * @param {'markdown' | 'markdown-inline'} tier
 * @returns {{valid: boolean, errors: ReadonlyArray<{instancePath: string,
 *   keyword: string, value: unknown, message: string}>}}
 */
export function checkMarkdown(value, instancePath, tier) {
  // A non-string is not this constraint's business — the subschema's `type`
  // keyword reports it, and reporting it twice would put two messages on one
  // field for one mistake.
  if (typeof value !== 'string') return { valid: true, errors: [] };

  let tree;
  try {
    tree = tier === 'markdown-inline' ? parseInline(value) : parseBlock(value);
  } catch {
    // The parser is total over strings in practice; this is the same
    // belt-and-braces the entry point applies, and for the same reason — a
    // throw from inside a validator takes down the form that called it.
    return {
      valid: false,
      errors: [
        Object.freeze({
          instancePath,
          keyword: tier,
          value,
          message: 'This value could not be parsed as Markdown.',
        }),
      ],
    };
  }

  const errors = [];
  for (const url of urlsIn(tree)) {
    const { ok, scheme } = schemeOf(url);
    if (ok) continue;

    errors.push(
      Object.freeze({
        instancePath,
        keyword: tier,
        // The whole authored value, unrepaired. The offending URL is named in
        // the message rather than substituted for the value, because the studio
        // highlights the field the author is editing and the field holds the
        // document, not the link.
        value,
        message:
          scheme === null
            ? `The link target "${url}" is not an absolute URL using the https scheme.`
            : scheme === 'http:'
              ? `The link target "${url}" ${USE_HTTPS}`
              : `The link scheme "${scheme}" is not permitted. Links must use https.`,
      }),
    );
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Every URL the tree carries, in document order, except a link reference definition whose
 * label an earlier definition already carries.
 *
 * THAT ONE EXCEPTION MATCHES THE RENDERER. CommonMark says the first definition of a label
 * wins, `@webnubs/markdown-dom` resolves references that way, and a later duplicate is never
 * rendered anywhere. Checking it would refuse content for an address no learner can reach, and
 * a host parsing with a library that keeps only the first definition (most do) could not see it
 * to agree. Every other definition is checked, used or not.
 *
 * @param {unknown} node
 * @returns {string[]}
 */
function urlsIn(node) {
  /** @type {string[]} */
  const found = [];
  /** @type {Set<string>} */
  const defined = new Set();
  /** @type {unknown[]} */
  const stack = [node];

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === null || typeof current !== 'object') continue;

    const record =
      /** @type {{type?: unknown, url?: unknown, identifier?: unknown, children?: unknown}} */ (
        current
      );
    const url = record.url;
    let counted = true;
    if (record.type === 'definition') {
      const identifier =
        typeof record.identifier === 'string' ? record.identifier.toLowerCase() : '';
      counted = !defined.has(identifier);
      defined.add(identifier);
    }
    if (counted && typeof url === 'string') found.push(url);

    const children = record.children;
    if (Array.isArray(children)) {
      for (let index = children.length - 1; index >= 0; index -= 1) stack.push(children[index]);
    }
  }

  return found;
}
