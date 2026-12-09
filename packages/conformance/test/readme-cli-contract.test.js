// The published README is held to the binary it documents.
//
// This package's whole measure is a stranger running one command out of the README
// and getting a per-requirement verdict. That makes the README a machine-checkable
// surface, not prose: a flag it shows that `bin/cli.js` does not declare makes the
// first command a reader copies exit 2 with a usage dump, and a package-surface
// table claiming the binary is "not yet written" tells them to stop reading.
//
// Both properties are asserted here rather than reviewed by eye, so the drift fails
// in CI instead of in someone else's terminal.
//
// Two deliberate constraints:
//
//   1. NOTHING IS IMPORTED FROM `../src`. This spec is about the documented surface.
//      Importing the implementation would let a refactor quietly change what is being
//      checked. The only thing it reads from the package is the binary's own output.
//
//   2. THE USAGE TEXT COMES FROM RUNNING THE BINARY, not from grepping its source.
//      That is the text a stranger actually sees, and producing it proves the binary
//      starts. A usage text that cannot be produced fails here, loudly — it is a
//      worse condition than a drifted flag, not a reason to skip.
//
// This spec lives in `test/` (singular). `packages/conformance/tests/` is the
// Playwright directory; `package.json` `files` lists `tests` and not `test`, so this
// file is repository-only and never ships. That is correct: it runs where the README
// is authored.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

/** Resolved from this file, so the spec does not care where vitest was invoked from. */
const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const README_PATH = join(PACKAGE_ROOT, 'README.md');
const CLI_PATH = join(PACKAGE_ROOT, 'bin', 'cli.js');

/** The two names a README command line can use to mean this package's binary. */
const BINARY_NAMES = ['@webnubs/conformance', 'webnubs-conformance'];

/** The closed vocabulary the surface table's Status column is allowed to use. */
const STATUS_TOKENS = ['present', 'not yet written'];

const README = readFileSync(README_PATH, 'utf8');

/**
 * The binary's own usage text, obtained by running it.
 *
 * `--help` prints USAGE to stdout and exits 0 without launching a browser, so this
 * costs one process start and no downloaded engines.
 *
 * @returns {string}
 */
function readUsageText() {
  try {
    return execFileSync(process.execPath, [CLI_PATH, '--help'], { encoding: 'utf8' });
  } catch (error) {
    throw new Error(
      `Could not read the CLI's usage text by running \`node ${CLI_PATH} --help\`. ` +
        'The usage text is the authority this spec checks the README against, so a binary ' +
        'that cannot print it is a harder failure than any documentation drift.\n\n' +
        `Underlying error: ${String((error && error.message) || error)}`,
      { cause: error },
    );
  }
}

const USAGE_TEXT = readUsageText();

/**
 * The bodies of every fenced code block whose info string is exactly `sh`.
 *
 * @param {string} markdown
 * @returns {string[]} One entry per block, newline-joined lines.
 */
function shellBlocks(markdown) {
  const blocks = [];
  let current = null;
  for (const line of markdown.split('\n')) {
    const fence = /^\s*```(.*)$/.exec(line);
    if (fence) {
      if (current === null) {
        current = fence[1].trim() === 'sh' ? [] : undefined;
      } else {
        if (current !== undefined) blocks.push(current.join('\n'));
        current = null;
      }
      continue;
    }
    if (Array.isArray(current)) current.push(line);
  }
  return blocks;
}

/**
 * Lines inside `sh` blocks that name this package's binary.
 *
 * Selection is per LINE and not per block on purpose. One block in the README pairs
 * `npx playwright install chromium` with the suite command; a block-level match would
 * attribute Playwright's arguments to the suite and check the wrong binary's flags.
 *
 * @param {string} markdown
 * @returns {string[]}
 */
function readmeLinesNamingBinary(markdown) {
  return shellBlocks(markdown)
    .flatMap((body) => body.split('\n'))
    .map((line) => line.trim())
    .filter((line) => BINARY_NAMES.some((name) => line.includes(name)));
}

/**
 * Every long option on a line, without any trailing punctuation.
 *
 * @param {string} line
 * @returns {string[]}
 */
function longOptionsIn(line) {
  return line.match(/--[a-z](?:[a-z0-9-]*[a-z0-9])?/g) ?? [];
}

/**
 * Rows of every Markdown table whose header row carries both `Declared` and `Status`.
 *
 * Located by header row rather than by section heading, so retitling the section
 * cannot silently disable the check. Fenced regions are skipped so an illustrative
 * table in an example could never be mistaken for the real one.
 *
 * @param {string} markdown
 * @returns {{ declared: string, status: string, line: string }[]}
 */
function surfaceTableRows(markdown) {
  const rows = [];
  let inFence = false;
  let inTable = false;

  const cells = (line) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim());

  for (const line of markdown.split('\n')) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    if (!/^\s*\|/.test(line)) {
      inTable = false;
      continue;
    }

    const parsed = cells(line);
    if (!inTable) {
      if (parsed.includes('Declared') && parsed.includes('Status')) inTable = true;
      continue;
    }
    // The header separator, e.g. `| ---- | ---- |`.
    if (parsed.every((cell) => /^:?-{3,}:?$/.test(cell))) continue;

    rows.push({
      declared: parsed[0].replace(/`/g, '').trim(),
      status: parsed[1] ?? '',
      line: line.trim(),
    });
  }
  return rows;
}

describe('the README documents the binary that ships', () => {
  it('every flag in a README command that names the binary is declared in the CLI usage text', () => {
    const lines = readmeLinesNamingBinary(README);

    // Anti-vacuity. A pattern that stops matching would report success forever, which
    // is indistinguishable from a check that works — the same reasoning that gives
    // `gate:boundary-selftest` its reason to exist.
    expect(
      lines.length,
      `No line in any fenced \`sh\` block of ${README_PATH} names ${BINARY_NAMES.join(' or ')}. ` +
        'Either the README stopped showing the command it exists to teach, or this ' +
        'extraction has gone vacuous. Both are failures.',
    ).toBeGreaterThan(0);

    const occurrences = lines.flatMap((line) =>
      longOptionsIn(line).map((flag) => ({ flag, line })),
    );

    expect(
      occurrences.length,
      'No long option was extracted from any README command naming the binary. The README ' +
        'documents at least one flag, so an empty set means the extraction stopped matching ' +
        'and this check is passing on nothing.',
    ).toBeGreaterThan(0);

    for (const { flag, line } of occurrences) {
      expect(
        USAGE_TEXT,
        `README.md shows \`${flag}\` in the command:\n\n    ${line}\n\n` +
          `but \`node bin/cli.js --help\` does not list \`${flag}\`. The binary's usage text is ` +
          'the authority — a reader copies the README into a terminal and the parser rejects ' +
          'anything undeclared with exit code 2. Change the README, not the CLI.',
      ).toContain(flag);
    }
  });

  it('the package-surface table describes the package as it is on disk', () => {
    const rows = surfaceTableRows(README);

    expect(
      rows.length,
      `No table in ${README_PATH} has a header row carrying both \`Declared\` and \`Status\`, ` +
        'so no row was checked. The table is located by its header rather than by its ' +
        'heading precisely so a retitled section cannot disable this check silently.',
    ).toBeGreaterThan(0);

    for (const { declared, status, line } of rows) {
      const token = STATUS_TOKENS.find((candidate) =>
        new RegExp(`^${candidate}(?=$|[^A-Za-z])`).test(status),
      );
      expect(
        token,
        `The Status cell for \`${declared}\` reads "${status}". The Status column is a ` +
          `machine-checked contract, not prose: a cell must begin with exactly one of ` +
          `${STATUS_TOKENS.map((t) => `"${t}"`).join(' or ')}, optionally followed by an ` +
          `explanation. Row:\n\n    ${line}`,
      ).toBeDefined();

      const onDisk = existsSync(join(PACKAGE_ROOT, declared));
      if (token === 'present') {
        expect(
          onDisk,
          `README.md marks \`${declared}\` as present, but it does not exist under ` +
            `${PACKAGE_ROOT}. A published surface table naming a path that is not there ` +
            'misrepresents what a conformance claim from this package rests on.',
        ).toBe(true);
      } else {
        expect(
          onDisk,
          `README.md marks \`${declared}\` as "not yet written", but it exists under ` +
            `${PACKAGE_ROOT}. A reader who has just been told to run the binary and then ` +
            'reads that the binary is not yet written has no reason to keep going. Set the ' +
            'Status cell to `present`.',
        ).toBe(false);
      }
    }
  });
});
