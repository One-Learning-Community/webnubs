// The Markdown constraints: what is rejected, and — the part the specification
// pins down explicitly — what is not.

import { describe, expect, it } from 'vitest';
import { checkMarkdown } from '../src/constraints/markdown.js';

describe('anti-vacuity', () => {
  it('accepts ordinary prose and a permitted link, in both tiers', () => {
    // A checker that rejected everything would satisfy every rejection
    // assertion below.
    expect(checkMarkdown('Some **prose**.', '/body', 'markdown').valid).toBe(true);
    expect(checkMarkdown('[a](https://example.org/a)', '/body', 'markdown').valid).toBe(true);
    expect(checkMarkdown('[a](https://example.org/a)', '/title', 'markdown-inline').valid).toBe(
      true,
    );
  });
});

describe('FORM-023 — block syntax in an inline-tier field', () => {
  it('produces no error', () => {
    // TEXT-006 makes the inline tier produce no block-level node, so a `#` never
    // became a heading — the tokenizer produced text. There is nothing to
    // reject, and rejecting anyway would tell an author their content is broken
    // when it is not, and blame them for a tier the widget chose.
    const result = checkMarkdown('# heading\n\n- item\n\n> quote', '/title', 'markdown-inline');
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('produces no error for a fenced code block or a table either', () => {
    const result = checkMarkdown(
      '```js\nx\n```\n\n| a | b |\n| - | - |',
      '/title',
      'markdown-inline',
    );
    expect(result.valid).toBe(true);
  });
});

describe('the link scheme check runs on the decoded tree', () => {
  it('rejects a link whose scheme is written with character references', () => {
    // The authored text contains no substring `javascript:`; the tokenizer
    // decodes `&#106;` to `j`. A check over the source text would find nothing.
    expect(checkMarkdown('[x](&#106;avascript:alert(1))', '/body', 'markdown').valid).toBe(false);
  });

  it('rejects it in the inline tier too', () => {
    expect(checkMarkdown('[x](&#106;avascript:alert(1))', '/title', 'markdown-inline').valid).toBe(
      false,
    );
  });

  it('rejects an image with a disallowed scheme', () => {
    expect(checkMarkdown('![a](&#106;avascript:alert(1))', '/body', 'markdown').valid).toBe(false);
    expect(checkMarkdown('![a](http://example.org/a.png)', '/body', 'markdown').valid).toBe(false);
  });

  it('says what to do about an http target, and names it', () => {
    expect(checkMarkdown('![a](http://localhost/a.png)', '/body', 'markdown').errors[0].message).toBe(
      'The link target "http://localhost/a.png" uses http. It has to use https, even while you are testing on your own machine.',
    );
  });

  it('rejects a link reference DEFINITION, which carries the target', () => {
    // The measured gap that forced the walk to check every node carrying a
    // `url` rather than an enumerated `link`/`image` list: here the `link` node
    // does not exist, the `linkReference` carries no URL, and the `definition`
    // holds the target the renderer resolves.
    const source = '[x][ref]\n\n[ref]: &#106;avascript:alert(1)';
    expect(checkMarkdown(source, '/body', 'markdown').valid).toBe(false);
  });

  it('reports every bad link rather than the first', () => {
    const source = '[a](http://one.example) and [b](javascript:alert(1))';
    expect(checkMarkdown(source, '/body', 'markdown').errors).toHaveLength(2);
  });
});

describe('the diagnostic', () => {
  it('carries the whole authored value and names the offending target', () => {
    const source = '[x](javascript:alert(1))';
    const error = checkMarkdown(source, '/body', 'markdown').errors[0];
    expect(error.value).toBe(source);
    expect(error.instancePath).toBe('/body');
    expect(error.keyword).toBe('markdown');
    // eslint-disable-next-line no-script-url -- asserting the scheme is NAMED in a refusal.
    expect(error.message).toContain('javascript:');
  });

  it('uses the tier as the constraint name', () => {
    const error = checkMarkdown('[x](javascript:1)', '/t', 'markdown-inline').errors[0];
    expect(error.keyword).toBe('markdown-inline');
  });

  it('carries no stack, no exception object, and no schema path', () => {
    for (const error of checkMarkdown('[x](javascript:1)', '/t', 'markdown').errors) {
      expect(Object.keys(error).sort()).toEqual(['instancePath', 'keyword', 'message', 'value']);
    }
  });
});

describe('a non-string value', () => {
  it('is left to the subschema type keyword rather than reported twice', () => {
    expect(checkMarkdown(42, '/body', 'markdown').valid).toBe(true);
    expect(checkMarkdown(null, '/body', 'markdown').valid).toBe(true);
  });
});
