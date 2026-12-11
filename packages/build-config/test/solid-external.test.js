// Solid is host-provided, one copy per page like Lit: two copies split its reactive graph. A
// widget build must therefore leave every `solid-js` specifier external.
import { describe, expect, it } from 'vitest';
import { DEFAULT_EXTERNAL } from '../index.js';

const externalises = (specifier) =>
  DEFAULT_EXTERNAL.some((rule) =>
    typeof rule === 'string' ? rule === specifier : rule.test(specifier),
  );

describe('Solid in the default external list', () => {
  it.each(['solid-js', 'solid-js/web', 'solid-js/store', 'solid-js/html'])(
    'keeps %s external',
    (specifier) => {
      expect(externalises(specifier)).toBe(true);
    },
  );

  it('does not externalise a package that merely starts with the name', () => {
    expect(externalises('solid-js-extras')).toBe(false);
  });
});
