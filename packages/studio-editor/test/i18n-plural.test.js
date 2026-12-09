// Plural categories, in languages that have more than two of them.
//
// EVERY COUNT BELOW EXCEPT ONE IS `other` IN ENGLISH. That is the point of the
// file. An `n === 1 ? singular : plural` helper answers every English fixture
// correctly and is wrong in Welsh at zero, two, three and six, and wrong in Polish
// at two and five — and it is wrong silently, producing a grammatical form that a
// reader of the language sees as broken and a reader of English never sees at all.
// A test written in English cannot distinguish the two implementations, so this
// one is not written in English.
//
// The categories were confirmed against `Intl.PluralRules` under this repository's
// pinned Node before the assertions were written, rather than taken from memory:
//   cy → zero one two few many other, with select(0)=zero, (2)=two, (3)=few, (6)=many
//   pl → one few many other, with select(2)=few, (5)=many
//
// MUTATION-CHECKED. Replacing the selector with `count === 1 ? 'one' : 'other'`
// fails the Welsh and Polish cases and passes every English one; removing the
// `other`-category fallback fails the incomplete-set case. Both were run, observed
// to fail, and restored.

import { describe, expect, it } from 'vitest';
import { createResolver } from '../src/i18n/resolve.js';
import { polishPluralCatalog, welshPluralCatalog } from './fixtures/catalogs.js';

const welsh = () => createResolver(undefined, welshPluralCatalog(), 'cy');
const polish = () => createResolver(undefined, polishPluralCatalog(), 'pl');

describe('the category comes from the platform, in a language that has six', () => {
  it('selects zero, one, two, few and many in Welsh — four of them `other` in English', () => {
    const resolve = welsh();

    expect(resolve('deck.cards.count', 0)).toBe('dim cardiau');
    expect(resolve('deck.cards.count', 1)).toBe('1 cerdyn');
    expect(resolve('deck.cards.count', 2)).toBe('2 gerdyn');
    expect(resolve('deck.cards.count', 3)).toBe('3 cherdyn');
    expect(resolve('deck.cards.count', 6)).toBe('6 chardiau');
    // And the general case, which is what English would have given for all of the
    // above.
    expect(resolve('deck.cards.count', 11)).toBe('11 cerdyn');
  });

  it('selects few and many in Polish, on counts English calls other', () => {
    const resolve = polish();

    expect(resolve('deck.cards.count', 1)).toBe('1 karta');
    expect(resolve('deck.cards.count', 2)).toBe('2 karty');
    expect(resolve('deck.cards.count', 5)).toBe('5 kart');
  });

  it('formats the count for the locale rather than splicing an English number in', () => {
    // A count inside a sentence is text: it takes the digits and the grouping
    // separator of the language the sentence is in. Polish groups with a narrow
    // no-break space, so this assertion fails against `String(count)`.
    const formatted = new Intl.NumberFormat('pl').format(12345);

    expect(polish()('deck.cards.count', 12345)).toBe(`${formatted} kart`);
    expect(formatted).not.toBe('12345');
  });
});

describe('an incomplete plural set falls back before the key does', () => {
  it('falls back to the other-category key when the selected category is absent', () => {
    // `deck.changes.count` carries only `.other`. A count of three in Welsh selects
    // `few`, which is not there — and the answer is the general-case string rather
    // than a raw key, because a catalog that covers the common case is more useful
    // than one that is treated as covering nothing.
    expect(welsh()('deck.changes.count', 3)).toBe('3 newid');
    expect(welsh()('deck.changes.count', 0)).toBe('0 newid');
  });

  it('reaches tier three when neither the category nor the other key is present', () => {
    // And renders THE BASE KEY, not the category-suffixed candidate that happened
    // to be tried last, and with no count spliced into it. `deck.missing.count` is
    // what a translator searches their catalog for; `deck.missing.count.few` is a
    // fact about the reader's language rather than about the key.
    const resolve = welsh();

    expect(resolve('deck.missing.count', 3)).toBe('deck.missing.count');
    expect(resolve('deck.missing.count', 1)).toBe('deck.missing.count');
  });
});

describe('the resolver stays total when the locale is unusable', () => {
  it('does not throw on a malformed locale tag, and resolves the general case', () => {
    // `Intl.PluralRules` throws a RangeError on this. A studio that failed to open
    // because a configuration file had a typo in a locale tag would be refusing to
    // show an author the document they need to fix.
    expect(() => new Intl.PluralRules('not a locale tag')).toThrow(RangeError);

    const resolve = createResolver(undefined, welshPluralCatalog(), 'not a locale tag');

    expect(resolve('deck.cards.count', 3)).toBe('3 cerdyn');
    expect(resolve('deck.changes.count', 3)).toBe('3 newid');
  });
});

describe('a count is only consulted when one is given', () => {
  it('resolves the unsuffixed key when no count is passed', () => {
    const resolve = createResolver(
      undefined,
      { 'deck.plain': 'plain string', 'deck.plain.other': 'suffixed string' },
      'cy',
    );

    expect(resolve('deck.plain')).toBe('plain string');
    expect(resolve('deck.plain', 1)).toBe('suffixed string');
  });

  it('ignores a count that is not a finite number', () => {
    // `NaN` and `Infinity` reach `Intl.PluralRules` from arithmetic on a length
    // nobody checked. Treating them as "no count given" resolves the unsuffixed key
    // rather than selecting a category from a value that has none.
    const resolve = createResolver(
      undefined,
      { 'deck.plain': 'plain string', 'deck.plain.other': 'suffixed string' },
      'cy',
    );

    for (const count of [Number.NaN, Number.POSITIVE_INFINITY, '3', null]) {
      expect(resolve('deck.plain', count)).toBe('plain string');
    }
  });
});
