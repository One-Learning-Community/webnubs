// Labels and help text, per locale. The keys come from the schema's `x-grout` annotations; the
// text lives in `authoring/<locale>.json`, one flat object per locale. Edits go through
// json-edit, so each file keeps its own grouping and formatting.

import { removeAt, renameKey, setAt } from './json-edit.js';
import { annotationKeys } from './schema-model.js';

/**
 * Every label and description key the schema needs, sorted.
 *
 * @param {unknown} schema A parsed form schema.
 * @returns {string[]}
 */
export function labelKeys(schema) {
  return [...new Set(annotationKeys(schema))].sort();
}

/**
 * For each locale, the keys its file lacks and the keys it carries that no field uses.
 *
 * @param {unknown} schema
 * @param {Record<string, Record<string, unknown>>} catalogs Parsed `authoring/<locale>.json`, by locale.
 * @returns {Record<string, {missing: string[], unused: string[]}>}
 */
export function localeReport(schema, catalogs) {
  const needed = labelKeys(schema);
  const neededSet = new Set(needed);
  return Object.fromEntries(
    Object.entries(catalogs).map(([locale, catalog]) => {
      const present = catalog !== null && typeof catalog === 'object' ? catalog : {};
      return [
        locale,
        {
          missing: needed.filter((key) => typeof present[key] !== 'string' || present[key] === ''),
          unused: Object.keys(present)
            .filter((key) => !neededSet.has(key))
            .sort(),
        },
      ];
    }),
  );
}

/**
 * Set one entry of a locale file; an empty value removes it, so it shows as missing.
 *
 * @param {string} text The locale file's text.
 * @param {string} key
 * @param {string} value
 * @returns {string}
 */
export function setLabel(text, key, value) {
  return value === '' ? removeAt(text, [key]) : setAt(text, [key], value);
}

/**
 * Rename a key in every locale file that has it.
 *
 * @param {Record<string, string>} texts Locale file texts, by locale.
 * @param {string} from
 * @param {string} to
 * @returns {Record<string, string>}
 */
export function renameLabelKeys(texts, from, to) {
  return Object.fromEntries(
    Object.entries(texts).map(([locale, text]) => {
      const catalog = JSON.parse(text);
      return [locale, Object.hasOwn(catalog, from) ? renameKey(text, [], from, to) : text];
    }),
  );
}
