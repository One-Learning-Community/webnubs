// The template shapes, asserted on the templates rather than on a document.
//
// A Lit `TemplateResult` is a frozen array of STATIC strings plus an array of bound
// VALUES, and that split is the security property this package claims: the statics are
// the markup, they are literal text in `src/render.js`, and no author can reach them.
// Asserting on them directly is therefore stronger evidence than mounting the result
// would be — a rendered document shows what came out, while the split shows why nothing
// else could have.
//
// The live-document half is deliberately absent rather than approximated. It lives in
// the MCQ widget's browser tests, where a real question stem is rendered into a real
// shadow root; this package does not carry a browser project of its own to say the same
// thing about a smaller fixture.

import { describe, expect, it } from 'vitest';
import { nothing } from 'lit';
import { parseBlock, parseInline } from '@webnubs/markdown';
import { renderMarkdown } from '../src/render.js';

const ALLOW_ALL = () => true;

const isTemplate = (value) => value !== null && typeof value === 'object' && '_$litType$' in value;

/** Every static string in the template tree, joined. This is the whole of the markup. */
function statics(value) {
  const parts = [];
  const walk = (node) => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (!isTemplate(node)) return;
    parts.push(...node.strings);
    node.values.forEach(walk);
  };
  walk(value);
  return parts.join('');
}

/** Every bound value in the template tree, flattened. This is the whole of the content. */
function values(value) {
  const found = [];
  const walk = (node) => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (!isTemplate(node)) {
      found.push(node);
      return;
    }
    node.values.forEach(walk);
  };
  walk(value);
  return found;
}

const markup = (source, options = { urlPolicy: ALLOW_ALL }) =>
  statics(renderMarkdown(parseBlock(source), options));

describe('markdown-lit render', () => {
  describe('headings', () => {
    it.each([1, 2, 3, 4, 5, 6])('maps depth %i to its own tag', (depth) => {
      const result = renderMarkdown({
        type: 'root',
        children: [{ type: 'heading', depth, children: [{ type: 'text', value: 'x' }] }],
      });
      expect(statics(result)).toContain(`<h${depth} class=`);
    });

    it.each([0, 7, -1, 1.5, Number.NaN, '2', null, undefined, '1'])(
      'falls back to a paragraph rather than indexing past the table for depth %s',
      (depth) => {
        const result = renderMarkdown({
          type: 'root',
          children: [{ type: 'heading', depth, children: [{ type: 'text', value: 'x' }] }],
        });
        const emitted = statics(result);
        expect(emitted).not.toMatch(/<h\d/);
        // Two paragraph opens: the fallback, and none from the root's own div.
        expect(emitted).toContain('<p class=');
      },
    );

    it('emits no tag name that came from the tree', () => {
      // The stake behind the bounds test. A tag name built from parsed data is a name
      // the browser constructs an element from; here `depth` cannot reach a tag at all,
      // because a tag name is not an expressible binding in a Lit template.
      const result = renderMarkdown({
        type: 'root',
        children: [{ type: 'heading', depth: 'script', children: [] }],
      });
      expect(statics(result)).not.toContain('script');
    });
  });

  describe('block shapes', () => {
    it('renders a paragraph, a quote and a rule', () => {
      expect(markup('a paragraph')).toContain('<p class=');
      expect(markup('> quoted')).toContain('<blockquote class=');
      expect(markup('---')).toContain('<hr class=');
    });

    it('renders an unordered list without a start attribute', () => {
      const emitted = markup('- one\n- two');
      expect(emitted).toContain('<ul class=');
      expect(emitted).toContain('<li class=');
      expect(emitted).not.toContain('start=');
    });

    it('renders an ordered list with the author’s start ordinal as a bound value', () => {
      const result = renderMarkdown(parseBlock('3. third'), { urlPolicy: ALLOW_ALL });
      expect(statics(result)).toContain('<ol class=');
      expect(statics(result)).toContain(' start=');
      expect(values(result)).toContain(3);
    });

    it('renders a task list item as a disabled box hidden from assistive technology', () => {
      const emitted = markup('- [x] done');
      expect(emitted).toContain('<input type="checkbox"');
      expect(emitted).toContain('disabled');
      expect(emitted).toContain('aria-hidden="true"');
    });

    it('omits the box entirely for an ordinary list item', () => {
      expect(markup('- plain')).not.toContain('checkbox');
    });

    it('renders a table head separately from its body', () => {
      const emitted = markup('| a | b |\n| - | - |\n| 1 | 2 |');
      expect(emitted).toContain('<thead>');
      expect(emitted).toContain('<tbody>');
      expect(emitted).toContain('<th>');
      expect(emitted).toContain('<td>');
    });

    it('renders a table with no body rows without inventing one', () => {
      const emitted = markup('| a |\n| - |');
      expect(emitted).toContain('<thead>');
      expect(emitted).toContain('<th>');
      expect(emitted).not.toContain('<td>');
    });
  });

  describe('inline shapes', () => {
    it('renders emphasis, strong, strikethrough, code and a break', () => {
      expect(markup('*a*')).toContain('<em>');
      expect(markup('**a**')).toContain('<strong>');
      expect(markup('~~a~~')).toContain('<del>');
      expect(markup('`a`')).toContain('<code class=');
      expect(markup('a\\\nb')).toContain('<br />');
    });

    it('renders the inline tier without a block box around it', () => {
      // TEXT-006: the tier's own guarantee, and the reason a widget can put a rendered
      // option label inside a control.
      const emitted = statics(renderMarkdown(parseInline('a *label*'), { urlPolicy: ALLOW_ALL }));
      expect(emitted).toContain('<em>');
      expect(emitted).not.toContain('<p class=');
    });
  });

  describe('empty content, which is never an error (TEXT-008)', () => {
    it('renders an empty document as empty content', () => {
      const result = renderMarkdown(parseBlock(''));
      expect(isTemplate(result)).toBe(true);
      expect(result.values).toContain(nothing);
    });

    it('renders a whitespace-only document as empty content', () => {
      const result = renderMarkdown(parseBlock('   \n\n \t \n'));
      expect(isTemplate(result)).toBe(true);
      expect(result.values).toContain(nothing);
    });

    it.each([null, undefined, 'a string', 42, true])(
      'returns the nothing sentinel rather than throwing for %s',
      (input) => {
        expect(renderMarkdown(input)).toBe(nothing);
      },
    );

    it('renders an empty child list as the sentinel rather than an empty string', () => {
      const result = renderMarkdown({ type: 'root', children: [] });
      expect(result.values).toContain(nothing);
      expect(result.values).not.toContain('');
    });

    it('renders an empty code block as the sentinel', () => {
      const result = renderMarkdown({ type: 'root', children: [{ type: 'code', value: '' }] });
      expect(values(result)).toContain(nothing);
    });
  });

  describe('no markup string is formed at any point (TEXT-016)', () => {
    const HOSTILE = [
      'onerror=alert(1)',
      '</p><script>steal()</script>',
      '" onload="x',
      // eslint-disable-next-line no-script-url -- fixture asserted to reach no markup.
      'javascript:alert(1)',
    ];

    it.each(HOSTILE)('keeps %s out of every static string and in a bound value', (payload) => {
      // Fed through four routes an author actually has: prose, a code block, a code
      // span, and link text. Every one of them must arrive as a VALUE — which Lit
      // commits as a text node — and never as part of the markup.
      const source = [
        payload,
        '',
        '```',
        payload,
        '```',
        '',
        `\`${payload}\``,
        '',
        `[${payload}](https://a.test)`,
      ].join('\n');
      const result = renderMarkdown(parseBlock(source), { urlPolicy: ALLOW_ALL });

      expect(statics(result)).not.toContain(payload);
      expect(values(result)).toContain(payload);
    });

    it('binds the whole of a code block’s contents as one value', () => {
      const result = renderMarkdown(parseBlock('```\n<img onerror=x>\n```'));
      expect(statics(result)).not.toContain('<img onerror=x>');
      expect(values(result)).toContain('<img onerror=x>');
    });
  });

  describe('class names', () => {
    it('carries the default prefix as a bound value, never as markup', () => {
      const result = renderMarkdown(parseBlock('a paragraph'));
      expect(statics(result)).not.toContain('wn-md');
      expect(values(result)).toContain('wn-md__p');
    });

    it('threads a caller’s prefix through every emitted class', () => {
      const result = renderMarkdown(parseBlock('# h\n\n> q\n\n- i'), { classPrefix: 'mcq' });
      const emitted = values(result).filter((value) => typeof value === 'string');
      expect(emitted).toContain('mcq__md');
      expect(emitted).toContain('mcq__h');
      expect(emitted).toContain('mcq__quote');
      expect(emitted.filter((value) => value.startsWith('wn-md'))).toEqual([]);
      // And it still never reaches the markup, so the template set stays fixed.
      expect(statics(result)).not.toContain('mcq');
    });

    it('marks a refused link and a refused image with a modifier class', () => {
      const result = renderMarkdown(parseBlock('[a](https://a.test) ![b](https://a.test/i.png)'));
      const emitted = values(result).filter((value) => typeof value === 'string');
      expect(emitted).toContain('wn-md__link wn-md__link--refused');
      expect(emitted).toContain('wn-md__image wn-md__image--refused');
    });

    it('gives a refused image its alt text, which is the part that is safe to show', () => {
      const result = renderMarkdown(parseBlock('![the description](https://a.test/i.png)'));
      expect(values(result)).toContain('the description');
    });

    it('gives a live image an alt attribute even when the author wrote none', () => {
      // `nothing` in an attribute position REMOVES the attribute, and an img with no alt
      // is an accessibility defect. The empty string is the meaningful value here.
      const result = renderMarkdown(parseBlock('![](https://a.test/i.png)'), {
        urlPolicy: ALLOW_ALL,
      });
      expect(statics(result)).toContain(' alt=');
      expect(values(result)).toContain('');
    });
  });

  describe('the options object', () => {
    it('rejects an unknown key, naming it and naming the analog’s spelling', () => {
      expect(() => renderMarkdown(parseBlock('x'), { urlpolicy: ALLOW_ALL })).toThrowError(
        /does not accept the option "urlpolicy"/,
      );
      expect(() => renderMarkdown(parseBlock('x'), { isAllowedUrl: ALLOW_ALL })).toThrowError(
        /isAllowedUrl/,
      );
    });

    it('accepts both known keys together', () => {
      expect(() =>
        renderMarkdown(parseBlock('[a](https://a.test)'), {
          urlPolicy: ALLOW_ALL,
          classPrefix: 'mcq',
        }),
      ).not.toThrow();
    });

    it('rejects a second argument that is not an options object', () => {
      expect(() => renderMarkdown(parseBlock('x'), null)).toThrowError(/must be an options object/);
      expect(() => renderMarkdown(parseBlock('x'), 'urlPolicy')).toThrowError(
        /must be an options object/,
      );
    });

    it('rejects a classPrefix that is not a string', () => {
      expect(() => renderMarkdown(parseBlock('x'), { classPrefix: 7 })).toThrowError(
        /`classPrefix` that is not a string/,
      );
    });
  });
});
