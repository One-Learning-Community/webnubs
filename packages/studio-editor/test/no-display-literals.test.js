// UI-SPEC I-3, enforced: no component in this package carries a display string.
//
// THE CLAIM THIS PROTECTS IS SCHEMA-04's. A translator localising the studio is
// supposed to be able to do it from the catalogs, and every string that is not in a
// catalog is a string they cannot reach — invisible to them, invisible to any
// tooling that counts coverage, and discovered by a reader of the target language
// rather than by a process. One literal is enough to make "the editor is fully
// localisable" false, and a literal is the single easiest thing in this package to
// add by accident: it is what typing the word does.
//
// So the rule is checked mechanically, over every single-file component's TEMPLATE:
// after the interpolations are removed and the tags are removed, nothing but
// whitespace may remain. Interpolations are exempt because an interpolation is an
// expression, and the expressions that produce visible text here go through the
// chrome resolver or carry a value out of the widget's own schema.
//
// STATIC ATTRIBUTES ARE CHECKED SEPARATELY, because the text-node check cannot see
// them and they are the second way a display string gets in: `placeholder`, `title`,
// `alt` and `aria-label` are all rendered or announced. A BOUND one is required to
// call the resolver, which catches `:aria-label="'Remove'"` — the form that satisfies
// a naive "is it bound" check while being exactly the literal the rule forbids, and
// the standard way an icon button ends up untranslated.
//
// ANTI-VACUITY IS THE WHOLE RISK HERE. Every assertion is an absence: a glob that
// matched nothing, a template extractor that returned '', or a tag stripper that ate
// the document would each report a clean package forever. Three separate positive
// assertions run first, and the checker is then proven against a manufactured
// violation.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '../src');

/** @param {string} directory @returns {string[]} */
function componentsUnder(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return componentsUnder(path);
    return entry.name.endsWith('.vue') ? [path] : [];
  });
}

/**
 * The outer template block.
 *
 * Greedy to the LAST closing tag, because a scoped slot is itself a template and a
 * lazy match would stop at the first inner one — reporting a fragment as the whole
 * component, which is the extractor failure that would make every check below
 * pass on a document it never read.
 *
 * @param {string} source
 * @returns {string}
 */
function templateBlock(source) {
  return /<template>([\s\S]*)<\/template>/.exec(source)?.[1] ?? '';
}

/**
 * What a reader would see, with every interpolation and every tag removed.
 *
 * @param {string} template
 * @returns {string}
 */
function bareText(template) {
  return template
    .replaceAll(/<!--[\s\S]*?-->/g, '')
    .replaceAll(/\{\{[\s\S]*?\}\}/g, '')
    .replaceAll(/<[^>]*>/g, '')
    .trim();
}

/** Attributes whose value is rendered or announced. */
const VISIBLE_ATTRIBUTES = Object.freeze(['placeholder', 'title', 'alt', 'aria-label']);

/**
 * @param {string} template
 * @returns {string[]} The offending attribute occurrences.
 */
function literalAttributes(template) {
  return VISIBLE_ATTRIBUTES.flatMap((name) => {
    const statics = [...template.matchAll(new RegExp(`(?<![:\\w-])${name}="([^"]*)"`, 'g'))].map(
      (match) => `${name}="${match[1]}"`,
    );
    const bound = [...template.matchAll(new RegExp(`:${name}="([^"]*)"`, 'g'))]
      .filter((match) => !match[1].includes('chrome('))
      .map((match) => `:${name}="${match[1]}"`);
    return [...statics, ...bound];
  });
}

const files = componentsUnder(SRC);
const components = files.map((path) => ({
  name: relative(SRC, path),
  template: templateBlock(readFileSync(path, 'utf8')),
}));

describe('the scan found the components before concluding anything about them', () => {
  it('found every single-file component in the package', () => {
    // Nine today: the wrapper, the form root, the seven built-in controls, the
    // diagnostic and the placeholder. A floor rather than an exact count, so that
    // adding one is not a failing test here while a glob that matched nothing is.
    expect(files.length).toBeGreaterThanOrEqual(9);
  });

  it('extracted a real template from each of them', () => {
    const empty = components.filter(({ template }) => template.trim().length < 40);
    expect(empty.map(({ name }) => name)).toEqual([]);
  });

  it('found interpolations to exempt, rather than exempting nothing', () => {
    // The exemption is what the whole check rests on. If no template contained an
    // interpolation, "every visible string is an interpolation" would be trivially
    // true of a package with no visible strings at all.
    const interpolations = components.flatMap(({ template }) => [
      ...template.matchAll(/\{\{[\s\S]*?\}\}/g),
    ]);
    expect(interpolations.length).toBeGreaterThanOrEqual(10);
  });
});

describe('no template carries a display string literal', () => {
  for (const { name, template } of components) {
    it(`${name} has no bare text outside an interpolation`, () => {
      // The remainder is reported rather than counted, so a failure names the words
      // to move into the catalog.
      expect(bareText(template)).toBe('');
    });

    it(`${name} carries no rendered or announced attribute literal`, () => {
      expect(literalAttributes(template)).toEqual([]);
    });
  }
});

describe('the checker fires against a manufactured violation', () => {
  // Proven without touching the files it guards, which is the discipline
  // `assertTotalOverVocabulary` established in `src/adapt/builtins.js`: a check that
  // has never been observed to fail is a check nobody has evidence about.

  it('reports bare text between tags', () => {
    expect(bareText('<template><p>Remove this item?</p></template>')).toBe('Remove this item?');
  });

  it('reports a static announced attribute', () => {
    expect(literalAttributes('<button aria-label="Remove"></button>')).toEqual([
      'aria-label="Remove"',
    ]);
  });

  it('reports a bound attribute holding a literal rather than a resolver call', () => {
    expect(literalAttributes(`<button :aria-label="'Remove'"></button>`)).toEqual([
      `:aria-label="'Remove'"`,
    ]);
  });

  it('accepts a bound attribute that goes through the resolver', () => {
    // The complement, so the rule above is known to distinguish rather than to
    // reject everything.
    expect(literalAttributes(`<button :aria-label="chrome('studio.remove')"></button>`)).toEqual(
      [],
    );
  });

  it('does not mistake an interpolation for a literal', () => {
    expect(bareText("<template><p>{{ chrome('studio.empty.body') }}</p></template>")).toBe('');
  });
});
