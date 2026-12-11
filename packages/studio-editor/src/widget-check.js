// A widget's own verdict on a config (LIFECYCLE-028), placed against the form's fields.
//
// The widget answers with JSON Pointers into its config. The refusal names each problem by the
// field that holds it, and moves focus there, so each pointer is walked through the form schema
// to the deepest field it reaches: the field itself when it names one, the nearest field above it
// when it names something inside one (a character range in a passage, say), and no field at all
// when it names nothing the form has, in which case only the message is shown.
//
// This module imports `./schema/read.js`.

import { readOwn, resolveRef } from './schema/read.js';

/**
 * One problem, placed.
 *
 * @typedef {Readonly<{
 *   pointer: string,
 *   fieldPointer: string,
 *   labelKey: string | null,
 *   itemPointer: string | null,
 *   itemIndex: number | null,
 *   message: string,
 * }>} WidgetProblemEntry
 *
 * `pointer` is the widget's, verbatim. `fieldPointer` is the field the refusal names and focuses,
 * `""` for none. `labelKey` is that field's catalog key, unresolved, as `deriveNeedsAttention`
 * gives it. `itemPointer` and `itemIndex` name the repeat item the field sits in, or are `null`.
 */

/** RFC 6901 reference tokens of a pointer, unescaped. */
function tokensOf(pointer) {
  if (pointer === '' || !pointer.startsWith('/')) return [];
  return pointer
    .slice(1)
    .split('/')
    .map((token) => token.replaceAll('~1', '/').replaceAll('~0', '~'));
}

/** A subschema with any `$ref` followed, or `undefined`. */
function resolved(subschema, root) {
  const verdict = resolveRef(subschema, root);
  return verdict?.kind === 'schema' ? verdict.schema : undefined;
}

/** The catalog key a subschema declares for its label, or `null` when it is not a field. */
function labelKeyOf(subschema) {
  const label = readOwn(readOwn(subschema, 'x-grout'), 'label');
  return typeof label === 'string' ? label : null;
}

/**
 * Place a widget's problems against the form's fields.
 *
 * @param {ReadonlyArray<{pointer: string, message: string}>} problems
 * @param {unknown} formSchema
 * @returns {WidgetProblemEntry[]} In the widget's order.
 */
export function describeWidgetProblems(problems, formSchema) {
  return problems.map(({ pointer, message }) => {
    let current = resolved(formSchema, formSchema);
    let walked = '';
    let field = { pointer: '', labelKey: null, itemPointer: null, itemIndex: null };
    let item = { pointer: null, index: null };

    for (const raw of pointer.split('/').slice(1)) {
      const token = tokensOf(`/${raw}`)[0];
      const isIndex = /^(0|[1-9]\d*)$/.test(token);
      const next = isIndex
        ? readOwn(current, 'items')
        : readOwn(readOwn(current, 'properties'), token);
      current = resolved(next, formSchema);
      if (current === undefined) break;
      walked += `/${raw}`;
      if (isIndex) item = { pointer: walked, index: Number(token) };
      const labelKey = labelKeyOf(current);
      if (labelKey !== null) {
        const inItem = item.pointer !== null && walked !== item.pointer;
        field = {
          pointer: walked,
          labelKey,
          itemPointer: inItem ? item.pointer : null,
          itemIndex: inItem ? item.index : null,
        };
      }
    }

    return Object.freeze({
      pointer,
      fieldPointer: field.pointer,
      labelKey: field.labelKey,
      itemPointer: field.itemPointer,
      itemIndex: field.itemIndex,
      message,
    });
  });
}
