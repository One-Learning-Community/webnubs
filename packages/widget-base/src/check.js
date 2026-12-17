// The config check: the widget's own verdict on a config, as a list of problems a host can show
// against the fields that hold them (LIFECYCLE-027..030).
//
// ONE FUNCTION FOR TWO ASKERS. The core's render gate and a host's `checkConfig` call both read
// this, so the activity a learner sees and the verdict an author is shown cannot disagree
// (LIFECYCLE-030). The order: no config, nothing to do (`empty`), then the rules a schema cannot
// state (`extraChecks`).
//
// NO SCHEMA STEP. Whether the settings satisfy the widget's form schema is the host's to decide,
// when it accepts the content (FORM-055), so a widget does not carry a validator to a learner's
// page to ask again. What is left here is what only the widget knows. Because nothing checks
// shape first any more, the widget's own rules can meet a config of any shape, and a rule that
// throws is a refusal (`check.failed`), never an exception.
//
// NO DOM, NO ELEMENT. A host asks before the element is defined (LIFECYCLE-029).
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
 *   empty?: (config: unknown) => boolean,
 *   emptyPointer?: string,
 *   extraChecks?: (config: unknown) => ReadonlyArray<ExtraProblem>,
 *   catalog?: Record<string, string>,
 *   catalogPrefix?: string,
 *   unconfigured?: 'empty' | 'blank' | 'invalid' | 'ready',
 * }} definition
 * @returns {(config: unknown, options?: {locale?: string}) => ConfigProblem[]}
 */
export function createConfigCheck(definition) {
  const { name, empty, emptyPointer = '', extraChecks, catalog, unconfigured } = definition;
  const prefix = definition.catalogPrefix ?? `${name}.`;
  const resolve = createTextResolver({ catalogs: { en: catalog ?? {} }, prefix });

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
    try {
      if (typeof empty === 'function' && empty(config)) return [problem(emptyPointer, 'check.empty')];
      if (typeof extraChecks !== 'function') return [];
      const extra = extraChecks(config);
      return (Array.isArray(extra) ? extra : []).map((entry) =>
        problem(String(entry?.pointer ?? ''), String(entry?.key ?? 'check.invalid'), entry?.values),
      );
    } catch {
      return [problem('', 'check.failed')];
    }
  };
}
