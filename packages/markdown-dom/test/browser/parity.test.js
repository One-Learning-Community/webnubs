// markdown-dom must render exactly what markdown-lit renders, element for element and
// attribute for attribute, over the whole stability corpus. While both packages exist this is
// the strongest proof the transcription kept every property: the Lit renderer's own tests pin
// its output, and this pins the DOM renderer's output to it.
//
// Two normalisations, applied identically to both sides: comment nodes are removed (Lit's part
// markers), and whitespace-only text is removed from the element types whose Lit templates are
// indented (`ol`, `ul`, `table`, `thead`, `tbody`, `tr`), where text has no meaning.
import { describe, expect, it } from 'vitest';
import { render } from 'lit';
import { parseBlock, parseInline } from '@webnubs/markdown';
import { renderMarkdown as renderLit } from '@webnubs/markdown-lit';
import CORPUS from '../../../markdown-lit/test/rendering-stability-corpus.json';
import { renderMarkdown } from '../../src/render.js';

const STRUCTURAL = new Set(['OL', 'UL', 'TABLE', 'THEAD', 'TBODY', 'TR']);

function normalise(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_TEXT);
  const doomed = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === Node.COMMENT_NODE) doomed.push(node);
    else if (STRUCTURAL.has(node.parentNode?.nodeName) && node.data.trim() === '')
      doomed.push(node);
  }
  for (const node of doomed) node.remove();
  return root;
}

function viaLit(tree, options) {
  const box = document.createElement('div');
  render(renderLit(tree, options), box);
  return normalise(box);
}

function viaDom(tree, options) {
  const box = document.createElement('div');
  const node = renderMarkdown(tree, options);
  if (node !== null) box.append(node);
  return normalise(box);
}

const POLICIES = [
  ['admitting every address', () => true],
  ['refusing every address', () => false],
];
const TIERS = [
  ['block', parseBlock],
  ['inline', parseInline],
];

describe('markdown-dom renders the corpus exactly as markdown-lit does', () => {
  it('has a corpus to compare', () => {
    expect(CORPUS.length).toBeGreaterThanOrEqual(20);
  });

  for (const [tierName, parse] of TIERS) {
    for (const [policyName, urlPolicy] of POLICIES) {
      it.each(CORPUS.map((entry) => [entry.id, entry.source]))(
        `%s, ${tierName} tier, ${policyName}`,
        (id, source) => {
          const lit = viaLit(parse(source), { urlPolicy });
          const dom = viaDom(parse(source), { urlPolicy });
          expect(dom.getHTML()).toBe(lit.getHTML());
          const boxes = (root) => [...root.querySelectorAll('input')].map((box) => box.checked);
          expect(boxes(dom)).toEqual(boxes(lit));
        },
      );
    }
  }

  it('honours a caller class prefix the same way', () => {
    const tree = parseBlock('# h\n\n[x](https://a.test) ![y](https://a.test/i.png)');
    const options = { urlPolicy: () => false, classPrefix: 'acme' };
    expect(viaDom(tree, options).getHTML()).toBe(viaLit(tree, options).getHTML());
  });
});
