import { describe, expect, it } from 'vitest';
import { parseBlock, parseInline } from '@webnubs/markdown';
import { block, httpsOnly, inline, renderMarkdown } from '../../src/render.js';

const html = (node) => {
  const box = document.createElement('div');
  if (node !== null) box.append(node);
  return box.getHTML();
};

describe('markdown-dom options', () => {
  it('rejects an unknown key, naming it', () => {
    expect(() => renderMarkdown(parseBlock('x'), { isAllowedUrl: () => true })).toThrowError(
      /does not accept the option "isAllowedUrl"/,
    );
  });

  it('rejects a second argument that is not an options object', () => {
    expect(() => renderMarkdown(parseBlock('x'), null)).toThrowError(/options object/);
  });

  it('rejects a classPrefix that is not a string', () => {
    expect(() => renderMarkdown(parseBlock('x'), { classPrefix: 3 })).toThrowError(/classPrefix/);
  });

  it('returns a real DOM node, never a string', () => {
    const node = renderMarkdown(parseBlock('*hi*'));
    expect(node).toBeInstanceOf(Node);
    expect(typeof node).not.toBe('string');
  });

  it('renders a task box as an unticked or ticked disabled box hidden from assistive technology', () => {
    const box = document.createElement('div');
    box.append(renderMarkdown(parseBlock('- [x] done\n- [ ] not')));
    const [done, not] = box.querySelectorAll('input');
    expect(done.checked).toBe(true);
    expect(not.checked).toBe(false);
    expect(done.disabled).toBe(true);
    expect(done.getAttribute('aria-hidden')).toBe('true');
  });

  it('renders markup-looking text as text', () => {
    const node = renderMarkdown(parseInline('a <img src=x onerror=alert(1)> b'));
    expect(html(node)).not.toContain('<img');
    expect(node.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});

describe('the convenience entries', () => {
  it('inline() parses with the inline tier and renders', () => {
    expect(html(inline('# not a heading'))).toBe(
      html(renderMarkdown(parseInline('# not a heading'))),
    );
  });

  it('block() parses with the block tier and renders', () => {
    expect(html(block('# a heading'))).toContain('<h1');
  });

  it('pass options through', () => {
    expect(html(inline('[x](https://a.test)', { urlPolicy: httpsOnly }))).toContain(
      'href="https://a.test"',
    );
    expect(html(inline('[x](https://a.test)'))).not.toContain('href');
  });

  it('give a fresh node on every call', () => {
    expect(inline('same')).not.toBe(inline('same'));
  });
});

describe('httpsOnly', () => {
  it.each([
    ['https://a.test/x', true],
    ['HTTPS://a.test/x', true],
    ['http://a.test/x', false],
    // eslint-disable-next-line no-script-url -- test data: the policy must refuse this address
    ['javascript:alert(1)', false],
    ['data:text/html,x', false],
    ['/relative', false],
    ['not a url', false],
  ])('%s → %s', (url, expected) => {
    expect(httpsOnly(url)).toBe(expected);
  });

  it('answers false for a non-string', () => {
    expect(httpsOnly(undefined)).toBe(false);
  });
});
