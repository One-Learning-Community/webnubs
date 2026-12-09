// The flattening affordance: what it reports, and what it is forbidden to say.
//
// A PURE COMPARISON, SO IT RUNS UNDER NODE. Nothing here needs a document — the
// affordance is two parses and a set difference, plus a sentence resolved through a
// catalog. The rendered half (muted, not the error element, not the live region) is
// asserted in `test/markdown-field.test.js`, where a document is the only thing that
// can answer it.
//
// THE TWO PROPERTIES THAT MUST NOT BE CONFUSED ARE ASSERTED IN ONE CASE, DELIBERATELY.
// FORM-023 says a value with block syntax in an inline-tier field MUST NOT be treated
// as invalid, and the specification's flattening paragraph says a host MAY
// nevertheless report the difference. Those are compatible only if the report is
// non-empty AND the verdict is clean at the same moment. Two separate cases would
// each pass on an implementation that had collapsed the two — the reporting one on an
// implementation that rejected the value, the validity one on an implementation that
// reported nothing — so they are asserted together, on one value.
//
// THE VOCABULARY CASE ASSERTS THE RESOLVED STRING AGAINST AN EXPLICIT WORD LIST. A
// check on the source constant would be a check on this repository's English only;
// the resolved string is what an author reads, and it is the thing a copy edit
// changes. C-2 is a constraint on the words, so the words are what is checked.

import { describe, expect, it } from 'vitest';
import { validate } from '@webnubs/content-validate';
import { createResolver } from '../src/i18n/resolve.js';
import { CHROME_EN } from '../src/i18n/chrome-en.js';
import { describeFlattening, flattenedTypes } from '../src/flattening.js';

/** The studio's own chrome resolver, as `editor-context.js` builds it. */
const chrome = createResolver(undefined, CHROME_EN, 'en');

/** An inline-tier subschema, so the validator dispatches the tier constraint. */
const inlineSchema = Object.freeze({
  type: 'string',
  'x-grout': { field: 'markdown-inline', label: 'card.strapline.label' },
});

/**
 * A value carrying block syntax an inline-tier field cannot keep: a heading, a list,
 * a fenced code block, a block quote and a rule.
 */
const BLOCKY = [
  '# A heading',
  '',
  '- one',
  '- two',
  '',
  '```',
  'code',
  '```',
  '',
  '> quoted',
  '',
  '---',
].join('\n');

describe('a value with block syntax in an inline-tier field', () => {
  it('produces a non-empty report AND no validation error, at the same time', () => {
    // BOTH HALVES, ON ONE VALUE. See this file's header for why they are not two
    // cases.
    const removed = flattenedTypes(BLOCKY);
    expect(removed.length).toBeGreaterThan(0);

    const verdict = validate(BLOCKY, inlineSchema);
    expect(verdict.errors.map((error) => error.message)).toEqual([]);
    expect(verdict.valid).toBe(true);
  });

  it('names the block constructs the inline tier drops', () => {
    // A LIST RATHER THAN A COUNT, and one that names what the author actually typed.
    // `heading` first, because the report reads in the order the constructs appear in
    // the author's own text.
    const removed = flattenedTypes(BLOCKY);

    expect(removed[0]).toBe('heading');
    expect([...removed].sort()).toEqual(
      ['blockquote', 'code', 'heading', 'list', 'listItem', 'thematicBreak'].sort(),
    );
  });
});

describe('a value with no block syntax', () => {
  it('produces an empty report', () => {
    expect(
      flattenedTypes('Some *emphasis*, some `code`, and a [link](https://example.com).'),
    ).toEqual([]);
  });

  it('produces an empty report for a plain one-line value', () => {
    // THE CASE THE PARAGRAPH EXCLUSION EXISTS FOR. The block tier wraps every value in
    // a paragraph and the inline tier unwraps it, so a comparison that did not exclude
    // `paragraph` would report a loss for every value anybody ever typed — including
    // this one.
    expect(flattenedTypes('just words')).toEqual([]);
  });

  it('produces an empty report for an empty value and for a non-string', () => {
    expect(flattenedTypes('')).toEqual([]);
    expect(flattenedTypes(undefined)).toEqual([]);
    expect(flattenedTypes(42)).toEqual([]);
  });
});

describe('the report’s vocabulary', () => {
  /**
   * The words that describe a REJECTED value, and the words that blame a person.
   *
   * C-2 names the first three explicitly. The rest are here because they are the
   * words a well-meaning copy edit reaches for when it decides the report sounds too
   * mild — and the specification's own sentence is that the tier is "a property of
   * the field, not a mistake the author made".
   */
  const FORBIDDEN = Object.freeze([
    'invalid',
    'error',
    'not allowed',
    'not permitted',
    'must',
    'cannot',
    "can't",
    'fail',
    'reject',
    'wrong',
    'problem',
    'you',
    'your',
  ]);

  const report = describeFlattening(flattenedTypes(BLOCKY), chrome, 'en');

  it('resolved to a real sentence before anything is concluded about its words', () => {
    // ANTI-VACUITY, AND IT IS THE ONE THAT MATTERS: every assertion below is an
    // absence, and the empty string contains none of the forbidden words.
    expect(report.length).toBeGreaterThan(40);
    expect(report).toContain('headings');
    expect(report).toContain('lists');
  });

  it('is written in the past tense', () => {
    expect(report).toContain('were removed');
  });

  it('uses none of the words that describe a rejected value', () => {
    // The offenders are NAMED rather than counted, so a failure says which word to
    // take back out.
    const lowered = report.toLowerCase();
    const found = FORBIDDEN.filter((word) => new RegExp(`\\b${word}\\b`).test(lowered));
    expect(found).toEqual([]);
  });

  it('applies the same rule to every element name the report can contain', () => {
    // The names are a second string the report is assembled from, and a copy edit
    // that put "broken table" in one of them would slip past a check on the sentence
    // alone.
    const names = Object.entries(CHROME_EN)
      .filter(([key]) => key.startsWith('studio.markdown.element.'))
      .map(([, value]) => value.toLowerCase());

    expect(names.length).toBeGreaterThanOrEqual(10);

    const offenders = names.flatMap((name) =>
      FORBIDDEN.filter((word) => new RegExp(`\\b${word}\\b`).test(name)).map(
        (word) => `${word} in "${name}"`,
      ),
    );
    expect(offenders).toEqual([]);
  });

  it('reads in the singular when exactly one construct was dropped', () => {
    const one = describeFlattening(flattenedTypes('# only a heading'), chrome, 'en');
    expect(one).toContain('1 formatting element was removed');
    expect(one).not.toContain('elements were');
  });

  it('is empty when nothing was dropped', () => {
    expect(describeFlattening([], chrome, 'en')).toBe('');
  });

  it('names nothing this studio has no word for', () => {
    // The membership test before the catalog key is built. A type outside the
    // renderer's closed set would compose a key nobody wrote, and the resolver's third
    // tier would put a dotted identifier in the middle of a sentence.
    expect(describeFlattening(['__proto__', 'constructor'], chrome, 'en')).toBe('');
  });
});
