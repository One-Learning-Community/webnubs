// Section coverage: the specification index in, per-prefix requirement counts out.
//
// The point of this module is that a specification section which was planned but
// never written must fail rather than be quietly absent. Nothing else notices
// that hole. `check` passes because the requirement blocks that exist are
// well-formed; `ids` passes because the identifiers that exist are unique;
// `extract --verify-clean` passes because the generated file faithfully reflects
// prose that says nothing. Every gate is green and a declared section has no
// requirements in it.
//
// So the declared set is read from the index table in `spec/README.md` rather
// than from a list in this file. A hardcoded list would have to be edited in the
// same change that adds a document, which means the failure mode is "somebody
// added a row to the index and forgot to write the requirements" — precisely the
// case this exists to catch, and precisely the case a hardcoded list cannot see.
//
// ## Why the table region is located by AST and parsed by delimiter
//
// `remark-parse` is CommonMark, so a GFM table arrives as a `paragraph`, not a
// `table`. Reaching for `remark-gfm` to fix that would add a dependency to a
// package whose extractor deliberately has a small tree, so instead the AST is
// used for the job it is uniquely good at — deciding *which region of the
// document is the index* — and the pipe delimiters are read only inside the
// region it identified.
//
// That distinction is load-bearing rather than pedantic. `spec/README.md`
// contains a prose section titled "A note on the `INTEGRITY` prefix" whose body
// mentions `DIST` in backticks while explaining that `DIST` is deliberately NOT
// a specification prefix. A scan for backticked uppercase tokens over the whole
// file would declare `DIST` a required section, and the gate would then demand
// requirements for a prefix the index explicitly says does not exist here. The
// AST puts that paragraph in a different node, so it is never read.
//
// The same reasoning covers fenced code blocks: a fence is one `code` node, so
// an example table inside one cannot be mistaken for the index. This is the
// property `extract.js` documents at its own head, applied to a second parser.

import path from 'node:path';
import { unified } from 'unified';
import remarkParse from 'remark-parse';

/**
 * A section prefix: uppercase alphanumeric, beginning with a letter. Identical
 * to the `section` pattern in `spec/requirements.schema.json` and to the first
 * capture group of `ID_RE` in `extract.js`. The three must agree — a prefix the
 * index accepts but the schema rejects would be declared, required, and
 * unrepresentable.
 */
export const PREFIX_RE = /^[A-Z][A-Z0-9]*$/;

/** The two header cells that identify the index table. Matched exactly. */
const HEADER_DOCUMENT = 'Document';
const HEADER_PREFIXES = 'Requirement ID prefixes';

/**
 * The index could not be read well enough to say what completeness means.
 * Distinct from a coverage failure: a coverage failure is a fact about the
 * specification, this is the gate reporting that it cannot run.
 */
export class SpecIndexError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SpecIndexError';
  }
}

/**
 * Locate the index table and return its rows, already split into cells.
 *
 * A candidate is accepted only if its *first row* is pipe-delimited and has both
 * required labels as whole cells. Testing for the labels as whole cells of a row,
 * rather than as substrings of the node's text, is what keeps prose out: a
 * paragraph that discusses the index — naming the `Document` and
 * `Requirement ID prefixes` columns in code spans while explaining them — reads
 * as a match under a substring test and has no rows to parse. That is not
 * hypothetical; it is what the first version of this function did, and the
 * `index-no-table.md` fixture now pins it.
 *
 * Requiring both labels rather than one also excludes the "Generated artefacts"
 * table, which likewise has a header row and likewise lists files.
 *
 * @throws {SpecIndexError} If no region matches, or if more than one does. Two
 *   candidate tables means the gate would have to guess which one is
 *   authoritative, and a gate that guesses is a gate that can be wrong quietly.
 */
function indexTableRows(markdown, indexFile) {
  const tree = unified().use(remarkParse).parse(markdown);
  const matches = [];

  for (const node of tree.children) {
    // `table` is accepted alongside `paragraph` so that switching this package
    // to a GFM parser later changes nothing here: the region is sliced from the
    // source by offset either way.
    if (node.type !== 'paragraph' && node.type !== 'table') continue;

    const region = markdown.slice(node.position.start.offset, node.position.end.offset);
    const rows = region.split('\n').map(splitRow).filter(Boolean);
    if (rows.length === 0) continue;

    const header = rows[0];
    if (header.includes(HEADER_DOCUMENT) && header.includes(HEADER_PREFIXES)) {
      matches.push(rows);
    }
  }

  if (matches.length === 0) {
    throw new SpecIndexError(
      `${indexFile} contains no document index table.\n` +
        `The gate looks for a table whose header row has "${HEADER_DOCUMENT}" and ` +
        `"${HEADER_PREFIXES}" as whole cells. That table is the authoritative list of section ` +
        `prefixes; without it there is no definition of what a complete specification would be, ` +
        `and every declared section would be trivially populated.`,
    );
  }

  if (matches.length > 1) {
    throw new SpecIndexError(
      `${indexFile} contains ${matches.length} candidate index tables.\n` +
        `Exactly one table may carry both a "${HEADER_DOCUMENT}" and a "${HEADER_PREFIXES}" header cell. ` +
        `With two, the authoritative prefix list is whichever one this gate happened to read first.`,
    );
  }

  return matches[0];
}

/**
 * Split one pipe-delimited row into trimmed cells, or return null if the line is
 * not a row. Escaped pipes are not handled; no cell in this table contains one,
 * and a cell that did would be a reason to reach for a real table parser rather
 * than to grow this function.
 */
function splitRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return null;
  return trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

/** The `|---|---|` alignment row, which carries no data. */
function isDelimiterRow(cells) {
  return cells.every((cell) => /^:?-+:?$/.test(cell));
}

/** Every backtick-quoted token in a cell, in order. */
function codeSpans(cell) {
  return [...cell.matchAll(/`([^`]+)`/g)].map((match) => match[1].trim());
}

/**
 * Parse the specification index into one declaration per section prefix.
 *
 * @param {string} markdown - The index document source.
 * @param {string} indexFile - Repository-relative path, used to resolve the
 *   document paths in the table and to name the file in error messages.
 * @returns {{declarations: Array<{prefix: string, document: string, documentPath: string}>,
 *            problems: string[]}}
 *   `problems` collects malformed rows rather than throwing on the first, so one
 *   run reports every index defect instead of one per fix.
 * @throws {SpecIndexError} If the index table is absent, ambiguous, or missing a
 *   required column — cases where nothing can be parsed at all.
 */
export function parseSpecIndex(markdown, indexFile) {
  const rows = indexTableRows(markdown, indexFile);

  // Both lookups are guaranteed to succeed: a row is only accepted as the header
  // if it carries both labels as whole cells.
  const header = rows[0];
  const documentColumn = header.indexOf(HEADER_DOCUMENT);
  const prefixColumn = header.indexOf(HEADER_PREFIXES);

  // Columns are located by header text, never by position, so reordering or
  // inserting a column in the index does not silently repoint the gate at the
  // wrong cell.
  const indexDirectory = path.posix.dirname(indexFile);
  const declarations = [];
  const problems = [];

  for (const cells of rows.slice(1)) {
    if (isDelimiterRow(cells)) continue;

    const documentCell = cells[documentColumn] ?? '';
    const prefixCell = cells[prefixColumn] ?? '';

    const [document] = codeSpans(documentCell);
    if (!document) {
      problems.push(
        `${indexFile}: index row "${cells.join(' | ')}" names no document. ` +
          `The document path must be written as a code span so it can be told apart from prose.`,
      );
      continue;
    }

    const prefixes = codeSpans(prefixCell);
    if (prefixes.length === 0) {
      problems.push(
        `${indexFile}: index row for ${document} declares no requirement-ID prefix. ` +
          `A document in the index owns at least one prefix; if it owns none, it does not belong in the index.`,
      );
      continue;
    }

    for (const prefix of prefixes) {
      if (!PREFIX_RE.test(prefix)) {
        problems.push(
          `${indexFile}: ${document} declares prefix "${prefix}", which is not uppercase alphanumeric ` +
            `beginning with a letter. No identifier could ever match it, so the section could never be populated.`,
        );
        continue;
      }
      declarations.push({
        prefix,
        document,
        documentPath: path.posix.join(indexDirectory, document),
      });
    }
  }

  if (declarations.length === 0 && problems.length === 0) {
    throw new SpecIndexError(
      `${indexFile}: the index table has a valid header but no rows declaring a prefix. ` +
        `An empty declared set makes every specification trivially complete.`,
    );
  }

  return { declarations, problems };
}

/**
 * Compare the declared sections against the requirements actually extracted.
 *
 * Four independent ways the index and the prose can disagree, each reported
 * separately because each has a different fix:
 *
 *   missing      a declared prefix with no requirements — the hole this gate exists for
 *   undeclared   requirements under a prefix the index does not list
 *   duplicated   one prefix declared by two documents, which the index forbids
 *   misfiled     a prefix whose requirements are written outside its declared document
 *
 * @param {Array<{prefix: string, document: string, documentPath: string}>} declarations
 * @param {Array<{section: string, source: {file: string}}>} records
 */
export function sectionCoverage(declarations, records) {
  const counts = new Map();
  const filesByPrefix = new Map();

  for (const record of records) {
    counts.set(record.section, (counts.get(record.section) ?? 0) + 1);
    if (!filesByPrefix.has(record.section)) filesByPrefix.set(record.section, new Set());
    filesByPrefix.get(record.section).add(record.source.file);
  }

  const declaredByPrefix = new Map();
  const duplicated = [];
  for (const declaration of declarations) {
    const previous = declaredByPrefix.get(declaration.prefix);
    if (previous) {
      duplicated.push({
        prefix: declaration.prefix,
        documents: [previous.document, declaration.document],
      });
    } else {
      declaredByPrefix.set(declaration.prefix, declaration);
    }
  }

  const missing = [...declaredByPrefix.values()].filter(
    (declaration) => (counts.get(declaration.prefix) ?? 0) === 0,
  );

  const undeclared = [...counts.keys()]
    .filter((prefix) => !declaredByPrefix.has(prefix))
    .sort()
    .map((prefix) => ({ prefix, files: [...filesByPrefix.get(prefix)].sort() }));

  const misfiled = [];
  for (const declaration of declaredByPrefix.values()) {
    const files = filesByPrefix.get(declaration.prefix);
    if (!files) continue;
    const strays = [...files].filter((file) => file !== declaration.documentPath).sort();
    if (strays.length > 0) {
      misfiled.push({
        prefix: declaration.prefix,
        expected: declaration.documentPath,
        found: strays,
      });
    }
  }

  // Sorted by prefix so the count line is stable run to run: a line that
  // reorders itself is a line nobody can diff between two CI runs.
  const coverage = [...declaredByPrefix.values()]
    .map((declaration) => ({
      prefix: declaration.prefix,
      document: declaration.document,
      count: counts.get(declaration.prefix) ?? 0,
    }))
    .sort((a, b) => (a.prefix < b.prefix ? -1 : a.prefix > b.prefix ? 1 : 0));

  return { coverage, missing, undeclared, duplicated, misfiled };
}

/**
 * The one-line per-section count. Printed on success as well as on failure: a
 * document that lost its requirements in an edit shows up here as a number that
 * moved, which is the cheapest signal available and costs one line of output.
 */
export function formatCoverageLine(coverage) {
  return coverage.map(({ prefix, count }) => `${prefix}=${count}`).join(' ');
}
