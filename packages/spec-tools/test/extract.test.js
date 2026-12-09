// The four structural rules of a requirement block, pinned against real files.
//
// This is the first test file in the repository, so it sets conventions the
// later packages copy:
//
//   - Fixtures are real Markdown files under `test/fixtures/`, not inline
//     template strings. The extractor's whole job is reading documents; a
//     fixture that is a string is a different input shape from the one that
//     ships, and the code-fence case in particular is unreadable inline.
//   - One `describe` block per structural rule, named after the rule. A test
//     name should tell you which guarantee broke without opening the file.
//   - Assertion messages and expectations name the rule rather than the value.
//     `expect(ids).toEqual(['REAL-001'])` over `expect(ids).toHaveLength(1)`:
//     a regression that extracts the fenced block too should fail on identity,
//     not on arithmetic, so the failure output shows what leaked.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { extract, SpecStructureError, TARGETS } from '../src/extract.js';

const FIXTURES = path.join(import.meta.dirname, 'fixtures');

const read = (name) => readFileSync(path.join(FIXTURES, name), 'utf8');
const source = (name) => `packages/spec-tools/test/fixtures/${name}`;

/**
 * Split a document into one chunk per level-4 heading, so a fixture holding two
 * independently broken blocks can have each one tested on its own. `extract`
 * throws on the first violation it meets, which would otherwise leave the
 * second block permanently unexercised.
 */
function requirementBlocks(markdown) {
  return markdown.split(/(?=^#### )/m).filter((chunk) => chunk.startsWith('#### '));
}

/**
 * Run `fn` and return whatever it threw, so a test can assert on the error's
 * `code`, `file`, and `id` rather than only on the fact that something failed.
 * Which rule failed is the useful assertion; "it threw" passes for the wrong
 * reason too easily.
 */
function capture(fn) {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe('a well-formed document', () => {
  const records = extract(read('valid.md'), source('valid.md'));

  it('yields exactly one record per requirement block, in document order', () => {
    expect(records.map((r) => r.id)).toEqual(['FIXTURE-001', 'FIXTURE-002', 'SAMPLE-007']);
  });

  it('derives section and ordinal from the identifier, not from document structure', () => {
    expect(records.map((r) => [r.section, r.ordinal])).toEqual([
      ['FIXTURE', 1],
      ['FIXTURE', 2],
      ['SAMPLE', 7],
    ]);
  });

  it('takes the keyword from the bolded strong node in the blockquote', () => {
    expect(records.map((r) => r.keyword)).toEqual(['MUST', 'SHOULD NOT', 'MAY']);
  });

  it('marks MAY non-normative and every other keyword normative', () => {
    expect(records.map((r) => r.normative)).toEqual([true, true, false]);
  });

  it('points source.line at the identifier heading', () => {
    expect(records.map((r) => r.source)).toEqual([
      { file: source('valid.md'), line: 8 },
      { file: source('valid.md'), line: 28 },
      { file: source('valid.md'), line: 37 },
    ]);
  });

  it('takes the target from the paragraph after the blockquote', () => {
    expect(records.map((r) => r.target)).toEqual(['widget', 'host', 'widget']);
  });

  it('excludes rationale and diagrams under the heading from every requirement text', () => {
    const allText = records.map((r) => r.text).join('\n');
    // Rationale paragraph under FIXTURE-001.
    expect(allText).not.toMatch(/exists to be excluded/);
    // Fenced diagram under FIXTURE-001.
    expect(allText).not.toMatch(/-{4,}>/);
    // Trailing prose under SAMPLE-007.
    expect(allText).not.toMatch(/Trailing prose/);
    // ...and the blockquote itself is present, so the exclusions above are not
    // passing because nothing was extracted at all.
    expect(records[0].text).toBe(
      'A conformant widget MUST expose a focus() method that returns a boolean indicating whether focus was taken.',
    );
  });

  it('excludes the target paragraph from the requirement text', () => {
    // The target sits outside the blockquote, so it is non-normative by the
    // same construction rationale is. If it ever reaches `text`, build metadata
    // has become contract text for every requirement in the specification —
    // which is the converse of the guarantee the blockquote rule exists to make.
    for (const record of records) {
      expect(record.text).not.toMatch(/Target:/);
    }
    expect(records.map((r) => r.target)).toEqual(['widget', 'host', 'widget']);
  });
});

describe('structural rule: missing conformance target', () => {
  const name = 'missing-target.md';
  const blocks = requirementBlocks(read(name));

  it('has three independently broken blocks to test', () => {
    expect(blocks).toHaveLength(3);
  });

  it('throws when nothing at all follows the blockquote', () => {
    const thrown = capture(() => extract(blocks[0], source(name)));
    expect(thrown).toBeInstanceOf(SpecStructureError);
    expect(thrown.code).toBe('MISSING_TARGET');
    expect(thrown.file).toBe(source(name));
    expect(thrown.id).toBe('FIXTURE-030');
  });

  it('throws on a target value outside the closed set of three', () => {
    // An out-of-set value is the same failure as an absent line. A target that
    // is not one of the three names no conformance target, so a record carrying
    // it is a join key pointing at a tier that does not exist.
    const thrown = capture(() => extract(blocks[1], source(name)));
    expect(thrown).toBeInstanceOf(SpecStructureError);
    expect(thrown.code).toBe('MISSING_TARGET');
    expect(thrown.file).toBe(source(name));
    expect(thrown.id).toBe('FIXTURE-031');
  });

  it('throws on a paragraph that reads as a target but carries no bolded label', () => {
    // The case that catches a lift implemented as a string prefix test against
    // the paragraph's text. FIXTURE-032's paragraph begins with the word Target
    // and names a value in the set; what it has not got is a `strong` node, and
    // the label is found by node type or it is not found at all.
    const thrown = capture(() => extract(blocks[2], source(name)));
    expect(thrown).toBeInstanceOf(SpecStructureError);
    expect(thrown.code).toBe('MISSING_TARGET');
    expect(thrown.id).toBe('FIXTURE-032');
  });

  it('throws on the whole document, naming the first block that fails', () => {
    const thrown = capture(() => extract(read(name), source(name)));
    expect(thrown).toBeInstanceOf(SpecStructureError);
    expect(thrown.code).toBe('MISSING_TARGET');
    expect(thrown.message).toContain(source(name));
    expect(thrown.message).toContain('FIXTURE-030');
  });
});

describe('the closed set of conformance targets', () => {
  it('is exactly the two targets of §2 plus §7.2’s third disposition', () => {
    // Identity, not count: a fourth value added to the set must fail showing
    // its own name, and a removed one must fail showing which one went.
    expect([...TARGETS]).toEqual(['widget', 'host', 'specification']);
  });

  it('is frozen, so no caller can widen it at runtime', () => {
    expect(Object.isFrozen(TARGETS)).toBe(true);
  });
});

describe('structural rule: missing blockquote', () => {
  const name = 'missing-blockquote.md';
  const blocks = requirementBlocks(read(name));

  it('throws rather than silently skipping the requirement', () => {
    expect(() => extract(read(name), source(name))).toThrow(SpecStructureError);
  });

  it('names both the source file and the identifier in the message', () => {
    const thrown = capture(() => extract(read(name), source(name)));
    expect(thrown).toBeInstanceOf(SpecStructureError);
    expect(thrown.message).toContain(source(name));
    expect(thrown.message).toContain('FIXTURE-010');
    expect(thrown.code).toBe('MISSING_BLOCKQUOTE');
  });

  it('rejects a paragraph even when that paragraph carries a bolded keyword', () => {
    // FIXTURE-010's paragraph has no bold, so an extractor that accepted any
    // sibling node would still reject it — for the wrong reason, via the
    // keyword rule. FIXTURE-011's paragraph has a bolded MUST, so nothing but
    // the blockquote rule stands between it and a published requirement. This
    // is the case that fails if the blockquote check is ever relaxed.
    const thrown = capture(() => extract(blocks[1], source(name)));
    expect(thrown).toBeInstanceOf(SpecStructureError);
    expect(thrown.code).toBe('MISSING_BLOCKQUOTE');
    expect(thrown.message).toContain('FIXTURE-011');
  });
});

describe('structural rule: missing RFC 2119 keyword', () => {
  const blocks = requirementBlocks(read('missing-keyword.md'));

  it('has two independently broken blocks to test', () => {
    expect(blocks).toHaveLength(2);
  });

  it('throws when the blockquote contains no bold at all', () => {
    const thrown = capture(() => extract(blocks[0], source('missing-keyword.md')));
    expect(thrown).toBeInstanceOf(SpecStructureError);
    expect(thrown.code).toBe('MISSING_KEYWORD');
    expect(thrown.message).toContain('FIXTURE-020');
  });

  it('throws when the bold text is not one of the ten recognised keywords', () => {
    // The case that catches a keyword check written as "is there any strong
    // node". FIXTURE-021 has bold text; it is just not a keyword.
    const thrown = capture(() => extract(blocks[1], source('missing-keyword.md')));
    expect(thrown).toBeInstanceOf(SpecStructureError);
    expect(thrown.code).toBe('MISSING_KEYWORD');
    expect(thrown.message).toContain('FIXTURE-021');
  });
});

describe('structural rule: a requirement inside a code fence', () => {
  const name = 'example-in-code-fence.md';
  const records = extract(read(name), source(name));

  it('extracts the requirement outside the fence and nothing else', () => {
    // Identity, not count: a regression that extracts the fenced block must
    // fail showing FENCED-001 in the diff, not merely a wrong number.
    expect(records.map((r) => r.id)).toEqual(['REAL-001']);
  });

  it('leaves the fenced requirement out even though it is well formed', () => {
    expect(records.map((r) => r.id)).not.toContain('FENCED-001');
    // The fenced block really is present in the source, so the assertion above
    // is not passing because the fixture lost it.
    expect(read(name)).toContain('#### FENCED-001');
  });

  it('reports the surviving requirement at its own heading line', () => {
    expect(records[0].source).toEqual({ file: source(name), line: 16 });
  });
});
