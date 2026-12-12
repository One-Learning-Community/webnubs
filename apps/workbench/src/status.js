// The top bar's status pills: whether the settings form is sound, and which locales are behind.

import { localeReport } from './model/labels.js';

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/**
 * Each `authoring/<locale>.json` that parses, by locale.
 *
 * @param {Record<string, {text: string}>} files
 * @returns {Record<string, Record<string, unknown>>}
 */
export function catalogsOf(files) {
  const catalogs = {};
  for (const [path, { text }] of Object.entries(files)) {
    const match = /^authoring\/(.+)\.json$/.exec(path);
    const catalog = match === null ? undefined : parse(text);
    if (match !== null && catalog !== undefined) catalogs[match[1]] = catalog;
  }
  return catalogs;
}

/**
 * @param {{
 *   files: Record<string, {text: string}>,
 *   problems: Record<string, string>,
 *   checks: {schema: unknown[]},
 * }} folder
 * @returns {Array<{tone: 'ok' | 'warn' | 'bad', text: string}>}
 */
export function statusPills({ files, problems, checks }) {
  const pills = [];
  const schema = parse(files['form-schema.json']?.text ?? '');
  if (problems['form-schema.json'] !== undefined || schema === undefined) {
    pills.push({ tone: 'bad', text: "form-schema.json can't be read" });
    return pills;
  }
  const count = checks.schema.length;
  pills.push(
    count === 0
      ? { tone: 'ok', text: 'Settings valid' }
      : { tone: 'bad', text: `${count} ${count === 1 ? 'problem' : 'problems'} in the settings` },
  );
  for (const [locale, { missing }] of Object.entries(localeReport(schema, catalogsOf(files)))) {
    if (missing.length > 0)
      pills.push({ tone: 'warn', text: `${locale}: ${missing.length} missing` });
  }
  return pills;
}

/**
 * Give each problem to the field it is about: the field whose pointer is the longest one that
 * contains the problem's pointer. A problem about the whole form, or a field the list does not
 * show, is `unplaced`.
 *
 * @template {{pointer: string}} P
 * @param {Array<{pointer: string}>} rows
 * @param {P[]} problems
 * @returns {{byField: Record<string, P[]>, unplaced: P[]}}
 */
export function problemsByField(rows, problems) {
  /** @type {Record<string, P[]>} */
  const byField = {};
  /** @type {P[]} */
  const unplaced = [];
  for (const problem of problems) {
    let best = '';
    for (const { pointer } of rows) {
      const contains = problem.pointer === pointer || problem.pointer.startsWith(`${pointer}/`);
      if (contains && pointer.length > best.length) best = pointer;
    }
    if (best === '') unplaced.push(problem);
    else (byField[best] ??= []).push(problem);
  }
  return { byField, unplaced };
}
