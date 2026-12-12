// A field rename touches the schema and every locale catalog. It is worked out in full here,
// before anything is written, so a rename either happens everywhere or nowhere.
import { renameKey } from './json-edit.js';
import { listFields, relabelField, renameField } from './schema-model.js';

/**
 * @param {string} schemaText The form schema's text.
 * @param {Record<string, string>} catalogTexts The authoring catalogs' texts, by locale.
 * @param {string} pointer The field's pointer.
 * @param {string} newKey
 * @returns {{schema: string, catalogs: Record<string, string>, pointer: string}} The new
 *   schema, the catalogs that change (by locale) and the field's new pointer.
 * @throws {Error} In plain words, when any part of the rename can't be made.
 */
export function planRename(schemaText, catalogTexts, pointer, newKey) {
  const row = listFields(JSON.parse(schemaText)).find((candidate) => candidate.pointer === pointer);
  if (row === undefined) throw new Error('That field is no longer in the form.');
  const renamed = renameField(schemaText, pointer, newKey);
  if (renamed === schemaText) return { schema: schemaText, catalogs: {}, pointer };
  const newPointer = /** @type {string} */ (
    listFields(JSON.parse(renamed)).find(
      (candidate) => candidate.parentPointer === row.parentPointer && candidate.key === newKey,
    )?.pointer
  );
  const { text: schema, renames } = relabelField(renamed, newPointer, row.key, newKey);
  /** @type {Record<string, string>} */
  const catalogs = {};
  for (const [locale, text] of Object.entries(catalogTexts)) {
    if (renames.length === 0) break;
    let catalog;
    try {
      catalog = JSON.parse(text);
    } catch {
      throw new Error(
        `authoring/${locale}.json isn't valid JSON, so its labels can't follow the rename. Fix it first.`,
      );
    }
    let next = text;
    for (const [from, to] of renames) {
      if (!Object.hasOwn(catalog, from)) continue;
      if (Object.hasOwn(catalog, to)) {
        throw new Error(
          `authoring/${locale}.json already has "${to}", so "${from}" can't be renamed to it. Remove one first.`,
        );
      }
      next = renameKey(next, [], from, to);
    }
    if (next !== text) catalogs[locale] = next;
  }
  return { schema, catalogs, pointer: newPointer };
}
