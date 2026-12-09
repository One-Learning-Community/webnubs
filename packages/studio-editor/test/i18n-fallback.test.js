// The three tiers, resolved per key: FORM-031 through FORM-034, and FORM-039/040.
//
// The case that carries the file is the second one. A key present only in the
// bundle catalog and a key present in both, resolved through THE SAME resolver
// call, is the difference between per-key resolution and per-catalog resolution —
// and per-catalog passes every test written against a complete catalog, which is
// the only kind of catalog a fixture normally contains. Every catalog in
// `./fixtures/catalogs.js` is deliberately incomplete for that reason.
//
// MUTATION-CHECKED. Making the resolver select one catalog and resolve everything
// against it fails the per-key case; making tier three return `''` fails the
// verbatim case; removing the empty-string rejection from `lookup` fails the
// empty-value case; and merging the two stores fails the separation case. All four
// were run, observed to fail naming the cause, and restored.

import { describe, expect, it } from 'vitest';
import { createResolver, createResolvers } from '../src/i18n/resolve.js';
import {
  NON_OBJECT_CATALOGS,
  bundleCatalog,
  chromeCatalog,
  malformedCatalog,
  platformCatalog,
} from './fixtures/catalogs.js';

/** The resolver a studio session would build for the widget field catalog. */
const fieldResolver = () => createResolver(platformCatalog(), bundleCatalog(), 'en');

describe('the three tiers, in order', () => {
  it('resolves a key present in both catalogs to the platform value', () => {
    expect(fieldResolver()('deck.title.label')).toBe('Deck title (platform)');
  });

  it('resolves a key present only in the bundle catalog to the bundle value', () => {
    // THE SAME RESOLVER, and that is the assertion. An implementation that selected
    // one catalog and resolved everything against it would answer this one and the
    // one above with values from a single store; only per-key resolution answers
    // both from where the key actually is.
    const resolve = fieldResolver();

    expect(resolve('deck.title.label')).toBe('Deck title (platform)');
    expect(resolve('deck.subtitle.label')).toBe('Subtitle (bundle)');
    expect(resolve('deck.cards.label')).toBe('Cards (platform)');
    expect(resolve('deck.summary.label')).toBe('Summary (bundle)');
  });

  it('resolves a key present in neither to the key string, character for character', () => {
    // Strict equality rather than `toContain`, because "contains the key" is
    // satisfied by "Missing translation: deck.notes.label", which is a sentence
    // this file exists to forbid: it is untranslatable, it is not what a translator
    // searches their catalog for, and it is English appearing in a form that has
    // none.
    expect(fieldResolver()('deck.notes.label')).toBe('deck.notes.label');
  });

  it('never falls back to a string from another locale, because it holds none', () => {
    // FORM-033 asserted at the only place it can be: the factory's shape. A
    // resolver is built from the two catalogs for the ACTIVE locale, so an
    // English string cannot reach a Welsh session — there is no parameter it could
    // arrive through and no code path along which it could be chosen.
    expect(createResolver.length).toBe(3);

    const welshSession = createResolver({}, {}, 'cy');
    expect(welshSession('deck.title.label')).toBe('deck.title.label');
  });
});

describe('an empty string is an unresolved key, never a value', () => {
  it('falls through a bundle value that is the empty string, to the key', () => {
    // FORM-034. A translation tool writes the row and nobody fills it in; rendering
    // it blank makes the field look like a design decision rather than a gap.
    expect(fieldResolver()('deck.subtitle.description')).toBe('deck.subtitle.description');
  });

  it('falls through a platform value that is the empty string, to the bundle', () => {
    // The same rule one tier up, and the case that distinguishes "treat empty as
    // absent for this tier" from "treat empty as absent altogether": the bundle has
    // a real string for this key and it must be what renders.
    expect(fieldResolver()('deck.summary.label')).toBe('Summary (bundle)');
  });
});

describe('a malformed catalog degrades key by key', () => {
  it('does not throw, and still resolves the keys it can', () => {
    const resolve = createResolver(malformedCatalog(), bundleCatalog(), 'en');

    // The one usable entry in the malformed catalog wins its key.
    expect(resolve('deck.notes.label')).toBe('Notes (malformed catalog, this one is fine)');
    // A number, an object, a null and an array are each absent FOR THAT KEY, so
    // resolution continues to the bundle rather than the catalog being discarded.
    expect(resolve('deck.title.label')).toBe('Deck title (bundle)');
    expect(resolve('deck.subtitle.label')).toBe('Subtitle (bundle)');
    expect(resolve('deck.summary.label')).toBe('Summary (bundle)');
    expect(resolve('deck.cards.label')).toBe('Cards (bundle)');
  });

  it('treats a catalog that is not an object as absent, whichever tier it is', () => {
    for (const broken of NON_OBJECT_CATALOGS) {
      expect(createResolver(broken, bundleCatalog(), 'en')('deck.title.label')).toBe(
        'Deck title (bundle)',
      );
      expect(createResolver(platformCatalog(), broken, 'en')('deck.subtitle.label')).toBe(
        'deck.subtitle.label',
      );
    }
  });

  it('resolves nothing through the prototype chain', () => {
    // `toString`, `constructor` and `valueOf` are ordinary things for a catalog key
    // to be named, and a plain object answers all three with an inherited member. A
    // resolver that read the value directly would render `[object Object]` or a
    // function's source for `toString`, and would do it for a key nobody typed.
    const resolve = createResolver({}, {}, 'en');

    for (const key of ['toString', 'constructor', 'valueOf', '__proto__', 'hasOwnProperty']) {
      expect(resolve(key)).toBe(key);
    }
  });
});

describe('two catalogs that cannot see each other', () => {
  const resolvers = () =>
    createResolvers({
      field: { platform: platformCatalog(), bundle: bundleCatalog() },
      chrome: { platform: undefined, bundle: chromeCatalog() },
      locale: 'en',
    });

  it('found something through each resolver before concluding anything about neither', () => {
    // Anti-vacuity. Two resolvers that both resolved nothing would satisfy the two
    // separation assertions below perfectly.
    const { field, chrome } = resolvers();

    expect(field('deck.title.label')).toBe('Deck title (platform)');
    expect(chrome('studio.required')).toBe('Required');
  });

  it('leaves a chrome key unresolved by the field resolver', () => {
    // FORM-040's operative half: a translator handed the widget's field catalog is
    // never obliged to touch the studio's own strings, which is only true if the
    // field resolver cannot reach them.
    const { field } = resolvers();

    expect(field('studio.required')).toBe('studio.required');
    expect(field('studio.title.label')).toBe('studio.title.label');
  });

  it('leaves a field key unresolved by the chrome resolver', () => {
    const { chrome } = resolvers();

    expect(chrome('deck.title.label')).toBe('deck.title.label');
  });
});
