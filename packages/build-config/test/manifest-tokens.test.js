// A widget's tokens.json becomes its custom-elements.json `cssProperties`, the standard place a
// custom-elements manifest lists the custom properties an element reads.
import { describe, expect, it } from 'vitest';

import { SYNTAX_OF } from '@webnubs/content-validate/tokens';

import { TOKEN_SYNTAX, withTokens } from '../index.js';

const manifest = () => ({
  schemaVersion: '2.1.0',
  modules: [
    {
      kind: 'javascript-module',
      path: 'src/index.js',
      declarations: [
        { kind: 'function', name: 'helper' },
        { kind: 'class', name: 'WidgetClass', customElement: true, members: [] },
      ],
    },
  ],
});

describe('withTokens', () => {
  it("puts the tokens on the custom element's declaration, sorted, with their syntax", () => {
    const merged = withTokens(manifest(), {
      '--b': { type: 'time', description: 'B.', default: '150ms' },
      '--a': { type: 'length', description: 'A.', default: '8px', on: 'ignored-for-lengths' },
    });
    const [, element] = merged.modules[0].declarations;
    expect(element.cssProperties).toEqual([
      { name: '--a', description: 'A.', default: '8px', syntax: '<length>' },
      { name: '--b', description: 'B.', default: '150ms', syntax: '<time>' },
    ]);
    expect(merged.modules[0].declarations[0].cssProperties).toBeUndefined();
  });

  it('leaves the manifest as it was when there are no tokens', () => {
    expect(withTokens(manifest(), undefined)).toEqual(manifest());
  });

  it('does not change the manifest it was given', () => {
    const original = manifest();
    withTokens(original, { '--a': { type: 'number', description: 'A.', default: '1' } });
    expect(original).toEqual(manifest());
  });

  it('uses the same type-to-syntax table as content-validate', () => {
    expect(TOKEN_SYNTAX).toEqual(SYNTAX_OF);
  });
});
