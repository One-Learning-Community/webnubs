// Section coverage: a declared section that was never written must fail.
//
// Follows the conventions `extract.test.js` set: fixtures are real Markdown
// files under `test/fixtures/`, one `describe` per guarantee, and assertions
// name the thing that broke rather than counting it.
//
// The fixtures are indexes rather than specification documents, and every one of
// them declares prefixes that `valid.md` either does or does not carry. Reusing
// the extractor's own fixture as the specification side means the two halves of
// this gate — what the index declares and what the prose contains — are pinned
// against the same file the extractor is pinned against.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { extract } from '../src/extract.js';
import {
  parseSpecIndex,
  sectionCoverage,
  formatCoverageLine,
  SpecIndexError,
} from '../src/sections.js';

const FIXTURES = path.join(import.meta.dirname, 'fixtures');
const FIXTURE_DIR = 'packages/spec-tools/test/fixtures';

const read = (name) => readFileSync(path.join(FIXTURES, name), 'utf8');
const source = (name) => `${FIXTURE_DIR}/${name}`;

/** The specification side of every case below: FIXTURE-001, FIXTURE-002, SAMPLE-007. */
const records = extract(read('valid.md'), source('valid.md'));

/** Parse an index fixture and compare it against `valid.md`'s requirements. */
function coverageFor(indexName) {
  const { declarations, problems } = parseSpecIndex(read(indexName), source(indexName));
  return { problems, ...sectionCoverage(declarations, records) };
}

describe('reading the declared sections from the index', () => {
  it('declares exactly the prefixes in the index table, each owned by its document', () => {
    const { declarations } = parseSpecIndex(read('index-complete.md'), source('index-complete.md'));
    expect(declarations).toEqual([
      { prefix: 'FIXTURE', document: 'valid.md', documentPath: source('valid.md') },
      { prefix: 'SAMPLE', document: 'valid.md', documentPath: source('valid.md') },
    ]);
  });

  it('ignores a backticked uppercase token in prose before or after the table', () => {
    // The real index has a paragraph about the `DIST` prefix explaining that it
    // is deliberately not a specification prefix. A scan for backticked tokens
    // over the whole document would declare it required, and the gate would then
    // demand requirements for a section the index says does not exist.
    const { declarations } = parseSpecIndex(read('index-complete.md'), source('index-complete.md'));
    const prefixes = declarations.map((d) => d.prefix);
    expect(prefixes).not.toContain('NOTAPREFIX');
    expect(prefixes).not.toContain('ALSONOT');
    // ...and both tokens really are present in the fixture, so the assertions
    // above are not passing because the fixture lost them.
    expect(read('index-complete.md')).toContain('`NOTAPREFIX`');
    expect(read('index-complete.md')).toContain('`ALSONOT`');
  });

  it('does not read an index table written inside a code fence', () => {
    // Identity, not count: a regression that reads inside fences must fail
    // showing FENCED in the diff.
    const { declarations } = parseSpecIndex(read('index-complete.md'), source('index-complete.md'));
    expect(declarations.map((d) => d.prefix)).not.toContain('FENCED');
    expect(read('index-complete.md')).toContain('`FENCED`');
  });

  it('refuses to run when no table carries both required header cells', () => {
    // Not "passes over an empty declared set" — that would be a green check over
    // a gate that never ran.
    expect(() => parseSpecIndex(read('index-no-table.md'), source('index-no-table.md'))).toThrow(
      SpecIndexError,
    );
  });
});

describe('a fully populated index', () => {
  const { coverage, missing, undeclared, duplicated, misfiled } = coverageFor('index-complete.md');

  it('reports a count per declared section matching the fixture', () => {
    expect(coverage).toEqual([
      { prefix: 'FIXTURE', document: 'valid.md', count: 2 },
      { prefix: 'SAMPLE', document: 'valid.md', count: 1 },
    ]);
  });

  it('prints the counts on the success path, not only on failure', () => {
    expect(formatCoverageLine(coverage)).toBe('FIXTURE=2 SAMPLE=1');
  });

  it('reports no problem of any kind', () => {
    expect({ missing, undeclared, duplicated, misfiled }).toEqual({
      missing: [],
      undeclared: [],
      duplicated: [],
      misfiled: [],
    });
  });
});

describe('a section declared in the index but never written', () => {
  const { coverage, missing } = coverageFor('index-missing-section.md');

  it('names the prefix that has no requirements', () => {
    expect(missing.map((d) => d.prefix)).toEqual(['UNWRITTEN']);
  });

  it('names the document the index says owns it, so the failure says where to look', () => {
    expect(missing[0].document).toBe('unwritten.md');
  });

  it('still reports the populated sections, so one edit does not hide the others', () => {
    expect(formatCoverageLine(coverage)).toBe('FIXTURE=2 SAMPLE=1 UNWRITTEN=0');
  });
});

describe('a prefix in use but absent from the index', () => {
  const { undeclared, missing } = coverageFor('index-undeclared.md');

  it('names the prefix and the document it is written in', () => {
    expect(undeclared).toEqual([{ prefix: 'SAMPLE', files: [source('valid.md')] }]);
  });

  it('does not report it as missing, which would be the opposite diagnosis', () => {
    expect(missing).toEqual([]);
  });
});

describe('a prefix attributed to the wrong document', () => {
  const { misfiled, missing } = coverageFor('index-misfiled.md');

  it('names the prefix, the document the index claims, and the document that has it', () => {
    expect(misfiled).toEqual([
      {
        prefix: 'SAMPLE',
        expected: source('elsewhere.md'),
        found: [source('valid.md')],
      },
    ]);
  });

  it('does not report it as missing — the requirements exist, in the wrong place', () => {
    expect(missing).toEqual([]);
  });
});

describe('one prefix declared by two documents', () => {
  const { duplicated } = coverageFor('index-duplicate-prefix.md');

  it('names the prefix and both claimants', () => {
    expect(duplicated).toEqual([{ prefix: 'FIXTURE', documents: ['valid.md', 'second.md'] }]);
  });
});
