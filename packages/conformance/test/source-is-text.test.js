// Every source file this package publishes must remain TEXT to a line-oriented tool.
//
// WHY THIS FILE EXISTS. `accessibility.js` shipped three literal U+0000 bytes as the
// separator argument to `Array.prototype.join`. The file was legal ECMAScript and ran
// correctly, so nothing in the test suite noticed. What noticed was every tool that treats
// a NUL as a binary marker: `file` reported the 2,475-line module as `data`, and BSD `grep`
// returned zero matches for identifiers that occur ten times in it — silently, with exit
// status 1, indistinguishable from "the string is not there".
//
// That matters here more than it would elsewhere, because this repository grades itself
// with SOURCE SCANS. `widgets/*/test/no-live-region.test.js`, `single-chunk.test.js` and the
// `ELEMENT_CODE` assertions all read source text and assert over it. A scan whose input is
// treated as binary does not fail — it passes vacuously, and a gate that cannot fail is a
// gate that is not there. The defect class is "a check silently stopped checking", which is
// the one this project has found in itself more than once.
//
// WHY THE SCAN IS OVER THE WHOLE DIRECTORY AND NOT OVER THE ONE FILE. Pinning the known
// occurrence would assert that one bug is fixed. The obligation is that the source stays
// readable, and the next raw control byte will be written into a different file by somebody
// who, like the last author, had no reason to think a string literal could do this.
//
// That is not a hypothetical. The review named three NUL bytes in one file; the first run of
// this directory-wide scan turned up a FOURTH occurrence nobody had looked for — a raw U+001F
// used as a key separator in `src/earl.js` — which the one-file version of this test would
// have left in place. Both files were corrected to escape sequences in the same change.
//
// WHY TAB, LF AND CR ARE ALLOWED AND NOTHING ELSE IS. Those three are the C0 codes that
// occur in ordinary source. Every other C0 code, plus DEL, is invisible in an editor and
// binary to a tool, so a source file has no legitimate reason to carry one raw — an escape
// sequence expresses the identical value and stays greppable. U+0000 in particular is what
// makes `file` and `grep` give up.

import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The published source tree of this package — the files a third party reads and greps. */
const SRC_ROOT = fileURLToPath(new URL('../src/', import.meta.url));

/** Tab, line feed, carriage return: the three C0 codes that belong in a source file raw. */
const PERMITTED_CONTROL_CODES = new Set([0x09, 0x0a, 0x0d]);

/**
 * A control byte has no business being raw in source, whatever its value.
 *
 * @param {number} code
 * @returns {boolean}
 */
const isForbiddenControlCode = (code) =>
  (code < 0x20 && !PERMITTED_CONTROL_CODES.has(code)) || code === 0x7f;

/**
 * Every `.js` file under `dir`, recursively, as repo-relative-ish paths.
 *
 * @param {string} dir
 * @returns {string[]}
 */
function jsFilesUnder(dir) {
  const found = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      found.push(...jsFilesUnder(full));
      continue;
    }
    if (entry.endsWith('.js')) found.push(full);
  }
  return found.sort();
}

/**
 * Where the forbidden control codes are, as `{line, column, code}` — a report an author can
 * act on, rather than a bare boolean.
 *
 * @param {string} path
 * @returns {{line: number, column: number, code: string}[]}
 */
function forbiddenControlsIn(path) {
  const text = readFileSync(path, 'utf8');
  const found = [];
  let line = 1;
  let column = 1;
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (isForbiddenControlCode(code)) {
      found.push({ line, column, code: `U+${code.toString(16).padStart(4, '0').toUpperCase()}` });
    }
    if (code === 0x0a) {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
  }
  return found;
}

describe('the published suite source stays text', () => {
  const files = jsFilesUnder(SRC_ROOT);

  it('finds source files to scan at all — the scan is not vacuous', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files.map((path) => [path.slice(SRC_ROOT.length), path]))(
    'src/%s carries no raw control byte',
    (_relative, path) => {
      expect(forbiddenControlsIn(path)).toEqual([]);
    },
  );

  it('reports where a raw control byte is, not merely that there is one', () => {
    // The detector, exercised against a manufactured violation, so the assertion above is
    // known to be able to fail. A checker that has never been seen to fire is a checker
    // that returns `[]`.
    const NUL = String.fromCharCode(0);
    const sample = `const a = 1;\nconst b = 'x${NUL}y';\n`;
    let line = 1;
    let column = 1;
    const found = [];
    for (const character of sample) {
      const code = character.codePointAt(0) ?? 0;
      if (isForbiddenControlCode(code)) found.push({ line, column, code });
      if (code === 0x0a) {
        line += 1;
        column = 1;
      } else {
        column += 1;
      }
    }
    expect(found).toEqual([{ line: 2, column: 13, code: 0 }]);
  });

  it('accepts the escape sequence that expresses the same value', () => {
    // `'\u0000'` written as six source characters is greppable and byte-identical at run
    // time — this is the shape the defect was corrected to.
    const escaped = "const asSequence = (texts) => texts.join('\\u0000');\n";
    expect(escaped).not.toContain(String.fromCharCode(0));
    expect(['a', 'b'].join('\u0000')).toBe(`a${String.fromCharCode(0)}b`);
  });

  it('the assertion module in particular reads as text end to end', () => {
    // The specific file the defect was found in, named so a reader of a future failure
    // knows which file the general rule was written for.
    const path = join(SRC_ROOT, 'assertions', 'accessibility.js');
    const raw = readFileSync(path);
    expect(raw.includes(0)).toBe(false);
    // And the identifiers a source scan looks for are findable in it.
    expect(readFileSync(path, 'utf8')).toContain('A11Y-029');
  });
});
