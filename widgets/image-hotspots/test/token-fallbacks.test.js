// The stylesheet's protocol surface: every token reference carries a fallback equal to the
// token's documented default (STANDALONE-005), there is no preference query (A11Y-012), and no
// author text is ever truncated. `widgets/rating/test/token-fallbacks.test.js` carries the long
// form. The kit's own check (see `kit-checks.test.js`) holds `tokens.json` and the stylesheet to
// the same set of names; this file holds the values and the absences.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const strip = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const CSS = strip(readFileSync(resolve(HERE, '../src/styles.css'), 'utf8'));
const JS = strip(readFileSync(resolve(HERE, '../src/index.js'), 'utf8'));
const TOKENS = JSON.parse(readFileSync(resolve(HERE, '../tokens.json'), 'utf8'));

const squash = (text) => text.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')').trim();

/** Every `var(--name ...)` in a text, with its fallback or `null`. Fallbacks may nest brackets. */
function references(text) {
  const found = [];
  let from = 0;
  for (;;) {
    const start = text.indexOf('var(', from);
    if (start === -1) return found;
    let depth = 1;
    let end = start + 4;
    while (end < text.length && depth > 0) {
      if (text[end] === '(') depth += 1;
      if (text[end] === ')') depth -= 1;
      end += 1;
    }
    const inner = text.slice(start + 4, end - 1);
    const comma = inner.indexOf(',');
    found.push({
      name: (comma === -1 ? inner : inner.slice(0, comma)).trim(),
      fallback: comma === -1 ? null : squash(inner.slice(comma + 1)),
    });
    from = start + 4;
  }
}

describe('token references', () => {
  for (const [label, text] of [
    ['the stylesheet', CSS],
    ['the element', JS],
  ]) {
    it(`carry a fallback everywhere in ${label}`, () => {
      const refs = references(text);
      expect(refs.length).toBeGreaterThan(label === 'the stylesheet' ? 20 : 1);
      expect(refs.filter((ref) => ref.fallback === null)).toEqual([]);
    });

    it(`fall back to the documented default in ${label}`, () => {
      const wrong = references(text).filter(
        (ref) => ref.fallback !== squash(String(TOKENS[ref.name]?.default)),
      );
      expect(wrong).toEqual([]);
    });
  }

  it('use no private custom property, which would need a declaration nobody themes', () => {
    expect(CSS.match(/^\s*--[\w-]+\s*:/gm) ?? []).toEqual([]);
  });

  it('catches a fallback removed from the real stylesheet', () => {
    const damaged = CSS.replace('var(--wn-fg, #16191d)', 'var(--wn-fg)');
    expect(damaged).not.toBe(CSS);
    expect(references(damaged).filter((ref) => ref.fallback === null)).toHaveLength(1);
  });
});

describe('absences', () => {
  it('reads no preference from its environment (A11Y-012)', () => {
    expect(CSS).not.toMatch(/prefers-|forced-colors|@media/);
    expect(JS).not.toMatch(/matchMedia|prefers-/);
  });

  it('never truncates text', () => {
    expect(CSS).not.toMatch(/text-overflow|line-clamp/);
  });

  it('positions regions physically, since an image does not mirror', () => {
    expect(CSS).not.toMatch(/inset-inline-start\s*:\s*\d/);
  });
});
