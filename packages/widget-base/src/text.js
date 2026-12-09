// `@webnubs/widget-base/text`: a nub's display text and writing direction, written once.
//
// HOST-PROVIDED AND LIT-FREE. Served by the host through its import map like the rest of this
// package's runtime subpaths (MODULE-001, MODULE-023), externalised by a widget build rather
// than bundled, and importing nothing but `./own.js`. A plain `HTMLElement` nub uses it
// without inheriting a framework; `test/subpaths-import-nothing.test.js` asserts that from
// source. Its unit tests are `test/text.test.js`.
//
// Moved in 260928-tq0 from the MCQ's `resolveText`, `catalogFor`, `pluralCategory`,
// `substitute` and `directionFor` (`widgets/mcq/src/index.js`), which the true/false nub and
// the kit's template each carried a variant of. The reasoning moved with it, compressed:
//
// - LOUD BEATS SILENT (FORM-034). An absent or empty entry renders the full key, verbatim. A
//   raw `mcq.check.label` where a button label should be is searchable and names exactly what
//   is missing; a blank button reads as a design decision.
// - NO ENGLISH FALLBACK (FORM-033). The tag is matched on its primary subtag, so `en-GB`
//   resolves against `en`. That is a match on the LANGUAGE, not a fallback: a language the nub
//   does not ship resolves to the key. A French activity with three English buttons looks
//   finished to everyone except the people it fails.
// - PLURALS NEVER BY COMPARING WITH ONE. `n === 1 ? a : b` is right in English and silently
//   wrong in Welsh, Arabic and Polish. Categories come from `Intl.PluralRules`.
// - NOT A MESSAGE-FORMAT IMPLEMENTATION. `{name}` placeholders are filled from values the
//   caller supplied, and nothing else: no scope, no format specifiers, no expressions. A
//   syntax needing those is a parser, and a parser is a library to adopt, not a function to
//   grow here. An unsupplied placeholder stays standing, on the same reasoning as the key.
//
// The language is the one the host pushed (A11Y-010), and the catalogs are the nub's own
// bundled JSON (FORM-028), passed in. Both indexes are untrusted strings, so every read is an
// own-property read and the table is a frozen null-prototype copy: `constructor` or
// `__proto__` as a tag resolves to nothing.

import { readOwn } from './own.js';

/**
 * @typedef {object} TextOptions
 * @property {number} [count] Selects a plural candidate through `Intl.PluralRules`.
 * @property {Record<string, string | number>} [values] Fills `{name}` placeholders.
 */

/**
 * The tag to use: the pushed one, or the default when none was pushed.
 *
 * @param {unknown} language
 * @param {string} defaultLocale
 * @returns {string}
 */
function tagOf(language, defaultLocale) {
  return typeof language === 'string' && language !== '' ? language : defaultLocale;
}

/**
 * The plural category for a count, or `other` for a tag `Intl` refuses.
 *
 * An unusable tag is a packaging or configuration fault rather than a runtime condition, and
 * `other` is the category a catalog supplies for the general case: grammatically flat, and
 * present, which beats a widget that fails to render because a tag had a typo in it.
 *
 * @param {string} tag
 * @param {number} count
 * @returns {string}
 */
function pluralCategory(tag, count) {
  try {
    return new Intl.PluralRules(tag).select(count);
  } catch {
    return 'other';
  }
}

/**
 * Replace `{name}` placeholders from a supplied map. Values that are not an object leave the
 * template as it is.
 *
 * @param {string} template
 * @param {unknown} values
 * @returns {string}
 */
function substitute(template, values) {
  if (values === null || typeof values !== 'object') return template;
  let out = template;
  for (const [name, value] of Object.entries(values)) {
    out = out.split(`{${name}}`).join(String(value));
  }
  return out;
}

/**
 * Build a nub's text resolver.
 *
 * @param {{catalogs?: Record<string, object>, prefix?: string, defaultLocale?: string}} [init]
 *   `catalogs` maps a primary language subtag to that language's catalog JSON. `prefix` is the
 *   nub's key namespace (for example `webnubs-true-false.`), prepended to every key looked up and
 *   to every key rendered verbatim. `defaultLocale` is used when no language was pushed.
 * @returns {(language: unknown, key: unknown, options?: TextOptions) => string}
 *   Resolves one display string. It does not throw, and it renders the full key when nothing
 *   resolves, so it is never empty unless both the key and the prefix are.
 */
export function createTextResolver({ catalogs, prefix = '', defaultLocale = 'en' } = {}) {
  /** @type {Record<string, object>} */
  const table = Object.create(null);
  if (catalogs !== null && typeof catalogs === 'object') {
    for (const language of Object.keys(catalogs)) {
      const catalog = readOwn(catalogs, language);
      if (catalog !== null && typeof catalog === 'object') table[language.toLowerCase()] = catalog;
    }
  }
  Object.freeze(table);
  const namespace = typeof prefix === 'string' ? prefix : '';
  const fallbackLocale =
    typeof defaultLocale === 'string' && defaultLocale !== '' ? defaultLocale : 'en';

  /**
   * @param {string} tag
   * @returns {object}
   */
  function catalogFor(tag) {
    const found = readOwn(table, tag.split('-')[0].toLowerCase());
    return found !== null && typeof found === 'object' ? found : {};
  }

  return function resolveText(language, key, options) {
    const name = namespace + (typeof key === 'string' ? key : String(key));
    const tag = tagOf(language, fallbackLocale);
    const catalog = catalogFor(tag);
    const count = options?.count;
    const counted = typeof count === 'number' && Number.isFinite(count);

    // Each candidate is resolved fully before the next is tried: `x.one` and `x.other` are two
    // different keys.
    const candidates = counted ? [`${name}.${pluralCategory(tag, count)}`, `${name}.other`] : [];
    candidates.push(name);

    for (const candidate of candidates) {
      const found = readOwn(catalog, candidate);
      if (typeof found === 'string' && found !== '') return substitute(found, options?.values);
    }

    // The BASE key, verbatim: not the suffixed candidate tried last, and with no substitution.
    // It is the name a translator searches their catalog for.
    return name;
  };
}

/**
 * The writing direction for a content language (A11Y-020's `dir` half).
 *
 * DERIVED FROM THE TAG THE HOST PUSHED, NEVER FROM THE DOCUMENT, whose direction describes the
 * surrounding interface rather than this content. `auto` when the platform cannot answer for
 * the tag: weaker than the locale's own answer, and much better than assuming left-to-right
 * for every language nobody enumerated.
 *
 * @param {unknown} language
 * @param {string} [defaultLocale]
 * @returns {'ltr' | 'rtl' | 'auto'}
 */
export function directionFor(language, defaultLocale = 'en') {
  const tag = tagOf(language, defaultLocale);
  try {
    const locale = new Intl.Locale(tag);
    const info = typeof locale.getTextInfo === 'function' ? locale.getTextInfo() : locale.textInfo;
    const direction = readOwn(info, 'direction');
    if (direction === 'ltr' || direction === 'rtl') return direction;
  } catch {
    // An unusable tag is a configuration fault, not a direction. Fall through.
  }
  return 'auto';
}
