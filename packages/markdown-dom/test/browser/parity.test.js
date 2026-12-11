// markdown-dom's rendered markup, pinned as literals over the whole stability corpus.
//
// `parity-golden.json` holds, for every corpus document, tier and URL policy, the exact HTML
// this renderer produced and the `checked` state of every task-list checkbox. The literals
// were captured while the retired Lit renderer (`@webnubs/markdown-lit`) still existed and
// this file still compared the two element for element; they were equal then, so the golden
// is that comparison's result kept after its second side was deleted.
//
// A change here is a change to what learners see. There is no script that regenerates the
// golden, deliberately: moving an entry means editing it by hand in a commit that says which
// renderer branch, tier change or spec minor moved it.
import { describe, expect, it } from 'vitest';
import { parseBlock, parseInline } from '@webnubs/markdown';
import CORPUS from '../../../markdown/test/stability-corpus.json';
import GOLDEN from './parity-golden.json';
import { renderMarkdown } from '../../src/render.js';

function viaDom(tree, options) {
  const box = document.createElement('div');
  const node = renderMarkdown(tree, options);
  if (node !== null) box.append(node);
  return {
    html: box.getHTML(),
    checked: [...box.querySelectorAll('input')].map((input) => input.checked),
  };
}

const POLICIES = [
  ['admit', 'admitting every address', () => true],
  ['refuse', 'refusing every address', () => false],
];
const TIERS = [
  ['block', parseBlock],
  ['inline', parseInline],
];

describe('markdown-dom renders the corpus exactly as pinned', () => {
  it('has a corpus to compare, and a golden entry for each case', () => {
    expect(CORPUS.length).toBeGreaterThanOrEqual(20);
    expect(Object.keys(GOLDEN)).toHaveLength(CORPUS.length * TIERS.length * POLICIES.length + 1);
  });

  for (const [tierName, parse] of TIERS) {
    for (const [policyKey, policyName, urlPolicy] of POLICIES) {
      it.each(CORPUS.map((entry) => [entry.id, entry.source]))(
        `%s, ${tierName} tier, ${policyName}`,
        (id, source) => {
          const pinned = GOLDEN[`${id}|${tierName}|${policyKey}`];
          expect(pinned).toBeDefined();
          expect(viaDom(parse(source), { urlPolicy })).toEqual(pinned);
        },
      );
    }
  }

  it('honours a caller class prefix', () => {
    const tree = parseBlock('# h\n\n[x](https://a.test) ![y](https://a.test/i.png)');
    const options = { urlPolicy: () => false, classPrefix: 'acme' };
    expect(viaDom(tree, options)).toEqual(GOLDEN['class-prefix']);
  });
});
