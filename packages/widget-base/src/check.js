// The config check: the widget's own verdict on a config, as a list of problems a host can show
// against the fields that hold them (LIFECYCLE-027..030).
//
// ONE FUNCTION FOR TWO ASKERS. The core's render gate and a host's `checkConfig` call both read
// this, so the activity a learner sees and the verdict an author is shown cannot disagree
// (LIFECYCLE-030). The order is the one the widgets have always checked in: no config, nothing
// to do (`empty`), the schema, then the rules a schema cannot state (`extraChecks`).
//
// NO DOM, NO ELEMENT, NO VALIDATOR IMPORTED. A host asks before the element is defined
// (LIFECYCLE-029), and the validator is the widget's to pass, as it is for the render gate.
//
// This module imports `./text.js` and `./own.js`, nothing else.

import { readOwn } from './own.js';
import { createTextResolver } from './text.js';

/** English text for the problems the base itself reports, when the catalog has none. */
const FALLBACK = Object.freeze({
  'check.missing': 'There are no settings yet.',
  'check.empty': 'This activity has nothing for a learner to do yet.',
  'check.invalid': 'These settings are not valid for this activity.',
  'check.failed': 'The activity could not check these settings.',
});

/**
 * @typedef {{pointer: string, message: string}} ConfigProblem
 * @typedef {{pointer: string, key: string, values?: Record<string, unknown>}} ExtraProblem
 */

/**
 * Build a widget's config check from its definition.
 *
 * @param {{
 *   name: string,
 *   schema?: object,
 *   validate?: (config: unknown, schema: object) => {valid?: unknown, errors?: unknown} | null | undefined,
 *   empty?: (config: unknown) => boolean,
 *   emptyPointer?: string,
 *   extraChecks?: (config: unknown) => ReadonlyArray<ExtraProblem>,
 *   hostDecidedKeywords?: ReadonlyArray<string>,
 *   catalog?: Record<string, string>,
 *   catalogPrefix?: string,
 *   unconfigured?: 'empty' | 'blank' | 'invalid' | 'ready',
 * }} definition
 * @returns {(config: unknown, options?: {locale?: string}) => ConfigProblem[]}
 */
export function createConfigCheck(definition) {
  const {
    name,
    schema,
    validate,
    empty,
    emptyPointer = '',
    extraChecks,
    hostDecidedKeywords = [],
    catalog,
    unconfigured,
  } = definition;
  const prefix = definition.catalogPrefix ?? `${name}.`;
  const resolve = createTextResolver({ catalogs: { en: catalog ?? {} }, prefix });
  const ignored = new Set(hostDecidedKeywords);

  /** Catalog text for a key, else the base's English fallback, else the key. */
  function text(locale, key, values) {
    const resolved = resolve(locale, key, { values });
    if (resolved !== prefix + key) return resolved;
    return readOwn(FALLBACK, key) ?? key;
  }

  return function checkConfig(config, options) {
    const locale = typeof options?.locale === 'string' ? options.locale : undefined;
    const problem = (pointer, key, values) => ({ pointer, message: text(locale, key, values) });

    // A widget that shows its activity before a config (`unconfigured: 'ready'`, the container)
    // has none to wait for, so a missing one is not a problem it refuses (LIFECYCLE-030).
    if (config === null || config === undefined) {
      return unconfigured === 'ready' ? [] : [problem('', 'check.missing')];
    }
    if (typeof empty === 'function' && empty(config)) return [problem(emptyPointer, 'check.empty')];

    const problems = schema === undefined ? [] : schemaProblems(config);
    if (problems === null) return [problem('', 'check.invalid')];
    if (problems.length > 0 || typeof extraChecks !== 'function') return problems;

    try {
      const extra = extraChecks(config);
      return (Array.isArray(extra) ? extra : []).map((entry) =>
        problem(String(entry?.pointer ?? ''), String(entry?.key ?? 'check.invalid'), entry?.values),
      );
    } catch {
      return [problem('', 'check.failed')];
    }
  };

  /**
   * The schema's errors as problems, less the keywords the widget leaves to its host; `null`
   * for a verdict that refuses without saying why (a validator on the older `{valid}` contract).
   *
   * @param {unknown} config
   * @returns {ConfigProblem[] | null}
   */
  function schemaProblems(config) {
    const verdict = validate?.(config, schema);
    const errors = Array.isArray(verdict?.errors) ? verdict.errors : [];
    const kept = errors.filter((error) => !ignored.has(error?.keyword));
    if (kept.length === 0) {
      const refusedSilently = verdict?.valid !== true && errors.length === 0;
      return refusedSilently ? null : [];
    }
    return kept.map((error) => ({
      pointer: typeof error?.instancePath === 'string' ? error.instancePath : '',
      message:
        typeof error?.message === 'string' && error.message !== ''
          ? error.message
          : (FALLBACK['check.invalid'] ?? ''),
    }));
  }
}
