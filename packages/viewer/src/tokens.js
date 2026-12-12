// Theming tokens on a mounted widget (ENVELOPE-036..039, MODULE-032, A11Y-030).
//
// THE VALUES ARE SET THROUGH THE CSS OBJECT MODEL, NEVER AS A STYLE ATTRIBUTE IN MARKUP.
// `element.style.setProperty` is allowed under `style-src 'self'`; a `style="…"` string written
// into markup is not, and would also be a place for a value to become style text. Each value
// has already been checked against its declared syntax by `resolveTokens`, so what is set is
// one typed value per custom property and nothing else.

import { resolveTokens } from '@webnubs/protocol-types/tokens';

/**
 * The host's token values: per installed module, keyed by its integrity digest like the
 * install record, the values it sets and whether it lets an author's values through.
 *
 * @param {unknown} tokens The `tokens` option, as given.
 * @returns {Map<string, {values?: Record<string, string>, authorTheming?: boolean}>}
 */
export function hostTokens(tokens) {
  if (tokens === undefined || tokens === null) return new Map();
  if (typeof tokens !== 'object' || Array.isArray(tokens)) {
    throw new TypeError(
      "The tokens option is the host's theme values, keyed by each installed module's " +
        'integrity digest: an object of {values, authorTheming} records.',
    );
  }
  const entries = tokens instanceof Map ? [...tokens] : Object.entries(tokens);
  for (const [digest, record] of entries) {
    if (record === null || typeof record !== 'object' || Array.isArray(record)) {
      throw new TypeError(`The tokens option's record for ${digest} must be an object.`);
    }
  }
  return new Map(entries);
}

/**
 * Set the token values that survive on `element`, and remove every declared token that does
 * not, so a value dropped by a preference change (raised contrast) is really gone.
 *
 * @param {HTMLElement} element
 * @param {ReadonlyArray<{name: string, syntax: string}> | undefined} declared From the install
 *   record.
 * @param {{host?: Record<string, string>, author?: unknown, authorTheming?: boolean, contrast?: string}} layers
 * @param {(message: string) => void} [warn] Where each ignored value is reported.
 * @returns {void}
 */
export function applyTokens(element, declared, layers, warn) {
  const { values, diagnostics } = resolveTokens(declared, layers);
  for (const { name } of Array.isArray(declared) ? declared : []) {
    if (typeof name !== 'string') continue;
    if (Object.hasOwn(values, name)) element.style.setProperty(name, values[name]);
    // A host that declined authors' values for this widget (ENVELOPE-038) must not get them
    // through a container either (ENVELOPE-039): `initial` makes the property guaranteed-invalid
    // here, so the widget's own fallback shows instead of the group's inherited value.
    else if (layers.authorTheming === false) element.style.setProperty(name, 'initial');
    else element.style.removeProperty(name);
  }
  if (warn !== undefined) {
    for (const diagnostic of diagnostics) warn(`WebNubs viewer: ${diagnostic}`);
  }
}
