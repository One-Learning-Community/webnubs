// Requirement extraction: specification Markdown in, requirement records out.
//
// The extractor parses the Markdown into an mdast tree and walks it. It never
// matches lines. That is the single most load-bearing property of this file:
// `spec/protocol/00-conformance.md` contains a complete, well-formed requirement
// block inside a fenced code block — deliberately, because an author needs to
// see the markup — and a line-matching extractor would extract it as a real
// requirement. A fenced block is a single `code` node in the tree, so an AST
// walk cannot see inside it.
//
// Source pattern: github.com/open-feature/spec (heading + blockquote + bolded
// RFC 2119 keyword). The numbering scheme is deliberately NOT taken from there;
// see spec/protocol/00-conformance.md §4.3.

import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { visit } from 'unist-util-visit';
import { toString } from 'mdast-util-to-string';

/**
 * The requirement identifier format from D-03: a section prefix that is
 * uppercase alphanumeric and begins with a letter, a hyphen, and exactly three
 * digits. Anchored at both ends — a heading whose text is `CONFORM-001 Scope`
 * is not a requirement heading.
 *
 * Enforcing the format here is the cheapest possible place: a malformed
 * identifier can never reach a record, so it can never reach requirements.json,
 * so it can never become a join key anything depends on.
 */
export const ID_RE = /^([A-Z][A-Z0-9]*)-(\d{3})$/;

/**
 * A deliberately permissive pattern used only to tell "someone tried to write a
 * requirement identifier and got the format wrong" apart from "this is an
 * ordinary level-4 heading". A heading matching this but not {@link ID_RE} is
 * reported as malformed rather than silently ignored — the silent-ignore path
 * is how a requirement disappears from the spec without anyone noticing.
 */
const LOOSE_ID_RE = /^([A-Za-z][A-Za-z0-9]*)-(\d+)$/;

/**
 * The ten recognised RFC 2119 keywords. Matching is exact string equality
 * against the text of a `strong` node — never a natural-language search over
 * the requirement prose, which would match the word "must" in a sentence that
 * is describing rather than requiring.
 */
export const RFC2119 = [
  'MUST NOT',
  'MUST',
  'SHALL NOT',
  'SHALL',
  'SHOULD NOT',
  'SHOULD',
  'REQUIRED',
  'RECOMMENDED',
  'MAY',
  'OPTIONAL',
];

/**
 * MAY and OPTIONAL state that a behaviour is permitted. Not exercising a
 * permission is not a conformance failure, so these two carry `normative: false`
 * and the other eight carry `normative: true`.
 */
export const NON_NORMATIVE_KEYWORDS = ['MAY', 'OPTIONAL'];

/**
 * The three conformance target values, from `spec/protocol/00-conformance.md`
 * CONFORM-010. The set closes at three and not at two: §2 fixes exactly two
 * conformance targets, widget and host, and §7.2 records the third disposition,
 * for requirements that bind neither — this specification itself, the parties
 * that make claims against it, and conformance suite implementations. A
 * requirement of that kind is verified by review rather than by the suite.
 *
 * Frozen and exported for the same reason {@link RFC2119} is: the coverage gate
 * joins a requirement to the tier that grades it through this value, so a fourth
 * member is a fourth kind of obligation rather than a spelling, and adding one
 * is a specification change.
 */
export const TARGETS = Object.freeze(['widget', 'host', 'specification']);

/** The bolded label the target paragraph carries, matched as a whole string. */
const TARGET_LABEL = 'Target:';

/** Structural rule identifiers, so a caller can report *which* rule failed. */
export const STRUCTURE_RULES = {
  MISSING_BLOCKQUOTE: 'a requirement heading must be immediately followed by a blockquote',
  MISSING_KEYWORD: 'a requirement blockquote must contain a bolded RFC 2119 keyword',
  MISSING_TARGET:
    'a requirement blockquote must be followed by a bolded Target: paragraph naming one of widget, host, specification',
};

/**
 * A violation of one of the structural rules in
 * `spec/protocol/00-conformance.md` §5.1. Carries the file and the identifier
 * as fields as well as in the message, so the CLI can group and format them
 * without parsing the message back apart.
 */
export class SpecStructureError extends Error {
  constructor(message, { code, file, id }) {
    super(message);
    this.name = 'SpecStructureError';
    this.code = code;
    this.file = file;
    this.id = id;
  }
}

function parseMarkdown(markdown) {
  return unified().use(remarkParse).parse(markdown);
}

/**
 * Extract every requirement record from one specification document.
 *
 * @param {string} markdown - The document source.
 * @param {string} sourceFile - Repository-relative path, recorded on each record.
 * @returns {Array<{id: string, section: string, ordinal: number, keyword: string,
 *   normative: boolean, target: string, text: string,
 *   source: {file: string, line: number}}>}
 * @throws {SpecStructureError} On a requirement heading with no immediately
 *   following blockquote, a blockquote with no bolded RFC 2119 keyword, or a
 *   block stating no conformance target from {@link TARGETS}. None is skipped
 *   and none is a warning: a requirement that is silently dropped is worse than
 *   one that fails the build, because the spec still reads as though it applies.
 *   A record with no target is worse still — it is a join key with a hole in it,
 *   and the coverage gate reads that field to find the tier that grades it.
 */
export function extract(markdown, sourceFile) {
  const tree = parseMarkdown(markdown);
  const out = [];

  tree.children.forEach((node, i) => {
    if (node.type !== 'heading' || node.depth !== 4) return;
    const id = toString(node).trim();
    const m = ID_RE.exec(id);
    if (!m) return;

    // ONLY the immediately-following blockquote is normative. Everything else
    // under the heading — rationale, examples, diagrams — is non-normative by
    // construction, which is the whole mitigation for rationale text leaking
    // into requirements.json and being implemented as though it were binding.
    const next = tree.children[i + 1];
    if (!next || next.type !== 'blockquote') {
      throw new SpecStructureError(`${sourceFile}: ${id} has no normative blockquote`, {
        code: 'MISSING_BLOCKQUOTE',
        file: sourceFile,
        id,
      });
    }

    const text = toString(next).replace(/\s+/g, ' ').trim();

    // The keyword is authored as a `strong` node; find it structurally.
    let keyword = null;
    visit(next, 'strong', (s) => {
      const v = toString(s).trim();
      if (RFC2119.includes(v)) keyword ??= v;
    });
    if (!keyword) {
      throw new SpecStructureError(`${sourceFile}: ${id} has no bolded RFC 2119 keyword`, {
        code: 'MISSING_KEYWORD',
        file: sourceFile,
        id,
      });
    }

    // The conformance target sits in the paragraph AFTER the blockquote, never
    // inside it: `text` above is already built, and a target line within the
    // blockquote would make build metadata into normative contract text for
    // every requirement in the specification. Found structurally — the `strong`
    // node by type, not the line by pattern — so a paragraph that merely reads
    // like a target is not one.
    const after = tree.children[i + 2];
    const label = after?.type === 'paragraph' && after.children.find((c) => c.type === 'strong');
    const target = label && toString(after).replace(toString(label), '').trim();
    if (!label || toString(label).trim() !== TARGET_LABEL || !TARGETS.includes(target)) {
      throw new SpecStructureError(`${sourceFile}: ${id} states no conformance target`, {
        code: 'MISSING_TARGET',
        file: sourceFile,
        id,
      });
    }

    out.push({
      id,
      section: m[1],
      ordinal: Number(m[2]),
      keyword,
      normative: !NON_NORMATIVE_KEYWORDS.includes(keyword),
      target,
      text,
      source: { file: sourceFile, line: node.position.start.line },
    });
  });

  return out;
}

/**
 * Survey the level-4 headings of a document without applying the structural
 * rules. Used by the `ids --assert-unique` gate, which has to report a
 * malformed identifier — and a malformed identifier is precisely the thing
 * {@link extract} skips, because it does not match {@link ID_RE}.
 *
 * Never throws. A document with a structural error still yields its identifier
 * survey, so the CLI can report format problems and structure problems in one
 * pass instead of one per run.
 *
 * @param {string} markdown
 * @param {string} sourceFile
 * @returns {{valid: Array<{id: string, line: number}>,
 *            malformed: Array<{id: string, line: number, file: string}>}}
 */
export function collectHeadingIds(markdown, sourceFile) {
  const tree = parseMarkdown(markdown);
  const valid = [];
  const malformed = [];

  for (const node of tree.children) {
    if (node.type !== 'heading' || node.depth !== 4) continue;
    const id = toString(node).trim();
    const line = node.position.start.line;
    if (ID_RE.test(id)) {
      valid.push({ id, line, file: sourceFile });
    } else if (LOOSE_ID_RE.test(id)) {
      malformed.push({ id, line, file: sourceFile });
    }
  }

  return { valid, malformed };
}

/**
 * Total order over requirement records: section prefix alphabetically, then
 * ordinal numerically. Deterministic output is what makes the committed
 * requirements.json diffable and `--verify-clean` meaningful.
 */
export function compareRecords(a, b) {
  if (a.section !== b.section) return a.section < b.section ? -1 : 1;
  if (a.ordinal !== b.ordinal) return a.ordinal - b.ordinal;
  return 0;
}
