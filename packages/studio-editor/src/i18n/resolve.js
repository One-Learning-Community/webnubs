// Three tiers, resolved per key, with no internationalisation framework.
//
// FORM-031 fixes the order: the platform override catalog for the active locale,
// then the widget bundle catalog for the active locale, then the key itself
// rendered verbatim. FORM-032 requires the order to be evaluated per key.
// FORM-033 forbids substituting a string from another locale. FORM-034 forbids
// rendering an empty string for an unresolved key. This file is all four, and it
// is the whole of the studio's string-resolution surface.
//
// TWO FACTS A FUTURE CONTRIBUTOR WILL OTHERWISE UNDO, because every instinct in
// the surrounding ecosystem points the other way.
//
//  1. THE THIRD TIER RENDERS THE KEY ITSELF, VERBATIM. It is deliberately NOT a
//     fallback to a default locale, which is what every internationalisation
//     framework does by default, and it is never blank. Consider what each
//     outcome tells the person looking at it. A raw `flashcard.front.label` where
//     a label should be tells a translator exactly what is missing and gives them
//     a string they can search their catalog for. A blank label tells nobody
//     anything and reads as a design decision. A fallback to English is the worst
//     of the three because it looks FINISHED: a French form with three English
//     labels reads as a completed translation to everyone except the three people
//     who notice, and no process will ever flag it. Loud beats silent, and this is
//     one of the places the preference has to be written down.
//
//     FORM-033 IS SATISFIED STRUCTURALLY RATHER THAN BY A CHECK. The factory takes
//     the two catalogs for the ACTIVE locale and nothing else. There is no
//     argument through which a second locale's catalog could arrive, so there is
//     no code path along which one could be substituted and no check anyone can
//     forget to write. A resolver holds what it was given.
//
//  2. RESOLUTION IS PER KEY, NOT PER CATALOG. A partially translated catalog is
//     the normal state of a translation in progress. An implementation that
//     selected one catalog and resolved everything against it would either lose
//     the translated keys, by falling back wholesale, or lose the missing ones —
//     and it would pass every test written against a complete catalog, which is
//     the only kind of catalog anybody writes a fixture for. Per key means a
//     half-translated form shows every string that has been translated and names
//     every string that has not, which is a form a translator can work from
//     directly.
//
// PLURALS COME FROM THE PLATFORM AND NOT FROM A COMPARISON WITH ONE. Catalogs
// carry category-suffixed keys and `Intl.PluralRules` selects the category. The
// tempting `n === 1 ? a : b` is correct in English and wrong in most of the
// languages SCHEMA-04 exists to serve — Welsh has six categories, Arabic six,
// Polish four — and it is wrong SILENTLY, producing a grammatical form a reader of
// that language sees as broken and a reader of English never sees at all.
//
// AND NO FRAMEWORK. The whole resolution surface is this file. A framework would
// have to be configured to do the unusual thing tier three requires, which is more
// code than what is here, and it would impose itself on every platform embedding
// the editor — which is the dependency the protocol's neutrality constraint exists
// to refuse.
//
// This module imports `../schema/read.js` for its own-property reader, and nothing
// else. A catalog is a JSON file that arrived with a widget, so `catalog[key]`
// would resolve `toString` and `constructor` to inherited members of
// `Object.prototype`. Both are ordinary things for a catalog key to be named.

import { readOwn } from '../schema/read.js';

/**
 * The one placeholder a catalog string may carry, and the reason there is exactly
 * one.
 *
 * A count is the only value the studio interpolates, because a count is the only
 * value whose grammatical form depends on it. Anything more general is a parser: a
 * placeholder syntax that takes a name needs a scope, one that takes a format spec
 * needs a formatter, and at that point this file is a message-format
 * implementation — a thing to adopt rather than to write. If a second placeholder
 * is ever needed, that is the moment to reach for a library, not the moment to add
 * a second regular expression here.
 */
const COUNT_PLACEHOLDER = /\{n\}/g;

/**
 * Look one key up in one catalog.
 *
 * A CATALOG THAT IS NOT AN OBJECT, A KEY THAT IS ABSENT, A VALUE THAT IS NOT A
 * STRING, AND A VALUE THAT IS THE EMPTY STRING ARE ALL "ABSENT FROM THIS TIER",
 * and resolution continues at the next one. A malformed catalog is a packaging
 * fault rather than a reason to fail the editor, and degrading key by key is what
 * keeps the form rendering: an author whose widget shipped a broken catalog still
 * sees every field, with the broken ones naming themselves.
 *
 * The empty string is the case worth stating separately, because it is the one
 * that looks like a value. FORM-034 forbids rendering it for an unresolved key,
 * and a catalog entry of `""` is exactly an unresolved key that a translation tool
 * wrote a row for and nobody filled in. Treating it as present would render blank,
 * which is the silent failure this whole file is arranged against.
 *
 * @param {unknown} catalog
 * @param {string} key
 * @returns {string | undefined}
 */
function lookup(catalog, key) {
  if (catalog === null || typeof catalog !== 'object' || Array.isArray(catalog)) return undefined;
  const value = readOwn(catalog, key);
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/**
 * A category selector for one locale.
 *
 * An unusable locale tag makes `Intl.PluralRules` throw a `RangeError`, and that
 * is a packaging or configuration fault rather than a runtime condition an author
 * caused. Falling back to always selecting `other` renders the string a catalog
 * supplies for the general case: grammatically flat in a language with categories,
 * and present, which beats a studio that fails to open because a locale tag had a
 * typo in it.
 *
 * @param {string} locale
 * @returns {(count: number) => string}
 */
function categorySelector(locale) {
  try {
    const rules = new Intl.PluralRules(locale);
    return (count) => rules.select(count);
  } catch {
    return () => 'other';
  }
}

/**
 * A number formatter for one locale, with the same fallback for the same reason.
 *
 * `Intl.NumberFormat` rather than `String(count)` because a count rendered into a
 * sentence is text: it takes the digits, the grouping separator and the decimal
 * separator of the locale the sentence is in. A hand-formatted number is an
 * English number sitting inside a translated string.
 *
 * @param {string} locale
 * @returns {(count: number) => string}
 */
export function numberFormatter(locale) {
  try {
    const format = new Intl.NumberFormat(locale);
    return (count) => format.format(count);
  } catch {
    return (count) => String(count);
  }
}

/**
 * Build a resolver over one pair of catalogs for one locale.
 *
 * @param {unknown} platformCatalog The administrator-supplied override catalog for
 *   the active locale (FORM-035). Not covered by the install manifest's hashes
 *   (FORM-038); its blast radius is display text by construction, because a
 *   key-to-string mapping cannot introduce a field, remove one, change a
 *   constraint, or alter a URL.
 * @param {unknown} bundleCatalog The catalog the widget distribution published
 *   (FORM-028), hashed in the install manifest (FORM-029).
 * @param {string} locale The active locale, from the preferences the host already
 *   delivers under LIFECYCLE-023. It selects a plural category and formats a
 *   count; it never selects a catalog, because both catalogs handed in are already
 *   this locale's.
 * @returns {(key: string, count?: number) => string} Total. Every input returns a
 *   non-empty string, and no input throws.
 */
export function createResolver(platformCatalog, bundleCatalog, locale) {
  const selectCategory = categorySelector(locale);
  const formatCount = numberFormatter(locale);

  return function resolve(key, count) {
    // A non-string key is a mistake in the caller rather than in a catalog, and it
    // is rendered rather than swallowed for the same reason a missing key is.
    const name = typeof key === 'string' ? key : String(key);
    const counted = typeof count === 'number' && Number.isFinite(count);

    // THE CANDIDATE KEYS, AND WHY THE LOOP NESTS THIS WAY ROUND. Each candidate is
    // resolved through both tiers before the next candidate is tried, rather than
    // each tier being searched for both candidates. FORM-031 orders the resolution
    // OF A KEY, and `deck.changes.few` and `deck.changes.other` are two different
    // keys — so this nesting is the requirement applied per key, and the other one
    // would interleave two keys' resolutions.
    //
    // It is also the one that produces correct grammar. Suppose an override
    // catalog translates `deck.changes.other` and not `deck.changes.few`, and the
    // bundle has both. This order gives the bundle's `few`, which is right for a
    // count of three in Welsh. The other order gives the override's `other`, which
    // is the wrong category from the higher-priority source — an override that
    // covered a plural set partially would silently degrade the grammar of every
    // count it did not cover.
    const candidates = counted ? [`${name}.${selectCategory(count)}`, `${name}.other`] : [name];

    for (const candidate of candidates) {
      const found = lookup(platformCatalog, candidate) ?? lookup(bundleCatalog, candidate);
      if (found !== undefined) {
        return counted ? found.replaceAll(COUNT_PLACEHOLDER, formatCount(count)) : found;
      }
    }

    // Tier three. THE BASE KEY, AND VERBATIM — not the category-suffixed candidate
    // that happened to be tried last, and with no placeholder substitution. The
    // base key is the name the caller wrote and the string a translator will search
    // their catalog for; the suffix set is a property of the reader's language
    // rather than of the key. "Verbatim" is FORM-031's own word and a key with a
    // count spliced into it is not the key.
    return name;
  };
}

/**
 * The two resolvers a studio session runs on.
 *
 * TWO STORES, NEVER ONE WITH A NAMESPACE ARGUMENT, and this is what makes
 * SCHEMA-04's claim true rather than nearly true. FORM-039 requires the host's own
 * chrome catalog and a widget's field catalog to be separate stores, and FORM-040
 * requires that a translator localising a widget's editor is never obliged to
 * touch the host's. A single merged store makes it impossible to hand a translator
 * a file containing only their work — they would receive the studio's entire
 * interface along with it — and it lets two widgets collide on a key.
 *
 * A namespace argument on one resolver would be the same store with a convention
 * in front of it: one object, one lookup, and a prefix anybody can forget to pass.
 * Two closures over two objects cannot see each other's keys at all, which is a
 * property rather than a discipline.
 *
 * @param {{field: {platform?: unknown, bundle?: unknown},
 *   chrome: {platform?: unknown, bundle?: unknown}, locale: string}} catalogs
 * @returns {Readonly<{field: (key: string, count?: number) => string,
 *   chrome: (key: string, count?: number) => string}>}
 */
export function createResolvers({ field, chrome, locale }) {
  return Object.freeze({
    field: createResolver(field?.platform, field?.bundle, locale),
    chrome: createResolver(chrome?.platform, chrome?.bundle, locale),
  });
}
