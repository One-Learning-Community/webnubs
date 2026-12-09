// `@webnubs/widget-base/text`: catalog text and writing direction, written once
// (FORM-028, FORM-033, FORM-034, A11Y-010).
//
// Node project, no DOM. The resolver is a plain function over JSON catalogs and a language
// tag the host pushed, and `Intl` is the only platform it touches. What it owes, and what
// each block below grades:
//
// - the catalog is matched on the tag's primary subtag, and a language the nub does not ship
//   resolves to the key verbatim, never to English (FORM-033);
// - an absent or empty entry renders the full key verbatim, never blank (FORM-034);
// - `{name}` placeholders are filled from the caller's values and nothing else;
// - plural candidates come from `Intl.PluralRules`, never from a comparison with one;
// - a host-supplied tag cannot reach through the catalog table's prototype, and nothing
//   here throws.

import { describe, expect, it } from 'vitest';

import { createTextResolver, directionFor } from '../src/text.js';

const en = {
  'webnubs-x.a.b': 'Found',
  'webnubs-x.empty': '',
  'webnubs-x.attempt': 'Attempt {n} of {max}',
  'webnubs-x.twice': '{n} and {n}',
  'webnubs-x.partial': '{n} of {total}',
  'webnubs-x.count.one': 'one item',
  'webnubs-x.count.other': 'many items',
  'webnubs-x.count': 'base',
  'webnubs-x.fallsToOther.other': 'other only',
  'webnubs-x.fallsToOther': 'base only',
  'webnubs-x.baseOnly': 'just the base',
};

const t = createTextResolver({ catalogs: { en }, prefix: 'webnubs-x.', defaultLocale: 'en' });

describe('catalog selection', () => {
  it('matches on the primary subtag, case-insensitively', () => {
    expect(t('en', 'a.b')).toBe('Found');
    expect(t('en-GB', 'a.b')).toBe('Found');
    expect(t('EN', 'a.b')).toBe('Found');
    expect(t('en-Latn-US', 'a.b')).toBe('Found');
  });

  it('renders the key verbatim for a language it does not ship, not English (FORM-033)', () => {
    expect(t('cy', 'a.b')).toBe('webnubs-x.a.b');
    expect(t('fr-CA', 'a.b')).toBe('webnubs-x.a.b');
  });

  it('uses the default locale for a non-string or empty language', () => {
    for (const language of [undefined, null, '', 42, {}, ['en']]) {
      expect(t(language, 'a.b')).toBe('Found');
    }
  });

  it('honours a different default locale', () => {
    const french = createTextResolver({
      catalogs: { fr: { 'a.b': 'Trouvé' } },
      defaultLocale: 'fr',
    });
    expect(french(undefined, 'a.b')).toBe('Trouvé');
    expect(french('en', 'a.b')).toBe('a.b');
  });

  it('defaults the prefix to empty and the default locale to en', () => {
    const plain = createTextResolver({ catalogs: { en: { 'a.b': 'Plain' } } });
    expect(plain(undefined, 'a.b')).toBe('Plain');
    expect(plain('en', 'missing')).toBe('missing');
  });
});

describe('the key itself, verbatim, when nothing resolves (FORM-034)', () => {
  it('prefixes the lookup and the verbatim key', () => {
    expect(t('en', 'a.b')).toBe('Found');
    expect(t('en', 'nope')).toBe('webnubs-x.nope');
  });

  it('treats an empty entry as unresolved', () => {
    expect(t('en', 'empty')).toBe('webnubs-x.empty');
  });

  it('stringifies a non-string key', () => {
    expect(t('en', 42)).toBe('webnubs-x.42');
    expect(t('en', undefined)).toBe('webnubs-x.undefined');
  });

  it('never returns an empty string and never throws, for hostile or malformed tags', () => {
    for (const language of [
      'constructor',
      '__proto__',
      'toString',
      'hasOwnProperty',
      'not a tag!!',
    ]) {
      for (const key of ['a.b', 'nope', 'empty', 'constructor', '__proto__']) {
        let out;
        expect(() => {
          out = t(language, key, { count: 1, values: { n: 1 } });
        }).not.toThrow();
        expect(typeof out).toBe('string');
        expect(out).not.toBe('');
      }
    }
  });

  it('does not reach through the prototype for a tag such as constructor or __proto__', () => {
    const bare = createTextResolver({ catalogs: { en: { constructor: 'x' } } });
    expect(bare('constructor', 'constructor')).toBe('constructor');
    expect(bare('__proto__', 'constructor')).toBe('constructor');
    expect(bare('toString', 'toString')).toBe('toString');
  });

  it('does not reach through a catalog prototype for a key such as toString', () => {
    const bare = createTextResolver({ catalogs: { en: {} } });
    expect(bare('en', 'toString')).toBe('toString');
    expect(bare('en', '__proto__')).toBe('__proto__');
  });

  it('ignores a catalog that is not an object', () => {
    const odd = createTextResolver({ catalogs: { en: 'not a catalog' } });
    expect(odd('en', 'length')).toBe('length');
  });

  it('copies the catalog table at creation', () => {
    const catalogs = { en: { 'a.b': 'Before' } };
    const resolver = createTextResolver({ catalogs });
    catalogs.fr = { 'a.b': 'Après' };
    expect(resolver('fr', 'a.b')).toBe('a.b');
  });
});

describe('placeholders', () => {
  it('fills supplied values', () => {
    expect(t('en', 'attempt', { values: { n: 2, max: 3 } })).toBe('Attempt 2 of 3');
  });

  it('fills a placeholder repeated twice, twice', () => {
    expect(t('en', 'twice', { values: { n: 7 } })).toBe('7 and 7');
  });

  it('leaves an unsupplied placeholder as written', () => {
    expect(t('en', 'partial', { values: { n: 1 } })).toBe('1 of {total}');
  });

  it('leaves the template unchanged for values that are null or a string', () => {
    expect(t('en', 'attempt', { values: null })).toBe('Attempt {n} of {max}');
    expect(t('en', 'attempt', { values: 'n' })).toBe('Attempt {n} of {max}');
    expect(t('en', 'attempt')).toBe('Attempt {n} of {max}');
  });

  it('does no substitution on a fallback key', () => {
    const odd = createTextResolver({ catalogs: { en: {} }, prefix: '{n}.' });
    expect(odd('en', 'missing', { values: { n: 1 } })).toBe('{n}.missing');
  });
});

describe('plurals through Intl.PluralRules', () => {
  it('tries <key>.one, then <key>.other, then <key> for a count of one in en', () => {
    expect(t('en', 'count', { count: 1 })).toBe('one item');
    expect(t('en', 'fallsToOther', { count: 1 })).toBe('other only');
    expect(t('en', 'baseOnly', { count: 1 })).toBe('just the base');
  });

  it('tries <key>.other, then <key> for a count of two', () => {
    expect(t('en', 'count', { count: 2 })).toBe('many items');
    expect(t('en', 'baseOnly', { count: 2 })).toBe('just the base');
  });

  it('adds no candidates for a non-finite or non-number count', () => {
    for (const count of [Number.NaN, Infinity, -Infinity, '1', null]) {
      expect(t('en', 'count', { count })).toBe('base');
    }
  });

  it('uses the other category for an unusable tag, without throwing', () => {
    // `en-!!` selects the `en` catalog by its primary subtag, and `Intl.PluralRules` refuses
    // it, so the `one` entry is passed over for `other`.
    expect(() => new Intl.PluralRules('en-!!')).toThrow();
    expect(t('en-!!', 'count', { count: 1 })).toBe('many items');
  });

  it('renders the base key verbatim when no candidate resolves, not a suffixed one', () => {
    expect(t('en', 'missing', { count: 1 })).toBe('webnubs-x.missing');
  });

  it('substitutes into a plural candidate', () => {
    const counted = createTextResolver({
      catalogs: { en: { 'n.one': '{count} item', 'n.other': '{count} items' } },
    });
    expect(counted('en', 'n', { count: 1, values: { count: 1 } })).toBe('1 item');
    expect(counted('en', 'n', { count: 5, values: { count: 5 } })).toBe('5 items');
  });
});

describe('directionFor', () => {
  it('derives direction from the tag', () => {
    expect(directionFor('en')).toBe('ltr');
    expect(directionFor('ar')).toBe('rtl');
    expect(directionFor('he-IL')).toBe('rtl');
  });

  it('answers auto for an unusable tag', () => {
    expect(directionFor('not a tag!!')).toBe('auto');
  });

  it('falls back to the default locale for a missing or empty tag', () => {
    expect(directionFor(undefined)).toBe('ltr');
    expect(directionFor('')).toBe('ltr');
    expect(directionFor(undefined, 'ar')).toBe('rtl');
  });

  it('never throws', () => {
    for (const language of [null, 42, {}, 'constructor', '__proto__', '']) {
      expect(() => directionFor(language)).not.toThrow();
    }
  });
});

describe('createTextResolver', () => {
  it('returns a function', () => {
    expect(typeof t).toBe('function');
  });

  it('accepts no catalogs and still renders keys verbatim', () => {
    const empty = createTextResolver({});
    expect(empty('en', 'a.b')).toBe('a.b');
    expect(createTextResolver()('en', 'a.b')).toBe('a.b');
  });
});
