// Named substitution into a resolved catalog string, and the line it does not cross.
//
// WHY THIS EXISTS AT ALL, given that `resolve.js` deliberately refuses to grow one.
// That file's decision is recorded and it is right: the RESOLVER interpolates
// exactly `{n}`, through `Intl.NumberFormat`, because a count is the only value
// whose grammatical form the resolver has to reason about — it selects a plural
// category from it. Anything more general there would be a message-format
// implementation, which is a thing to adopt rather than to write.
//
// The studio's own error copy nevertheless carries two placeholders that are not
// counts. UI-SPEC's Copywriting Contract fixes the sentence:
//
//   "{artifact} did not pass validation: {reason}."
//
// and C-1 makes it normative that the copy NAMES THE ARTEFACT, because the whole
// point of that state is to tell an administrator which file to fix. Splitting the
// sentence into three catalog keys so that the values could sit between them is the
// obvious alternative and it is worse: a translator handed "did not pass validation:"
// as a standalone string cannot reorder it, and word order is exactly what changes
// between languages. A fragment is untranslatable in a way a sentence with holes in
// it is not.
//
// WHAT THIS IS NOT, stated so that the next person to need something does not reach
// for this file. It has no plural selection — that is the resolver's, through
// `Intl.PluralRules`, and it must stay there. It has no number, date or currency
// formatting. It has no nesting, no selectors, no escaping and no fallback locale.
// It replaces `{name}` with a string. The moment a caller needs a format
// specification or a selector, the answer is a message-format library and not a
// second regular expression here — and the fact that this file is eight lines long
// is what makes that judgement easy to make.
//
// This module imports nothing.

/**
 * A placeholder: a name in braces. Restricted to word characters so that a brace
 * appearing in ordinary prose is left alone rather than treated as an opening
 * delimiter.
 */
const PLACEHOLDER = /\{(\w+)\}/g;

/**
 * Substitute named values into a resolved string.
 *
 * AN UNKNOWN PLACEHOLDER IS LEFT VERBATIM rather than replaced with an empty
 * string, and it is the same choice `resolve.js` makes about an unresolved key for
 * the same reason. A visible `{artifact}` on screen tells whoever sees it exactly
 * what was not supplied and is searchable. A blank tells nobody anything and reads
 * as the sentence somebody meant to write. Loud beats silent.
 *
 * Values are read through an own-property check. A resolved catalog string is text
 * that may have arrived with a widget, so `{constructor}` is a placeholder a
 * catalog can contain, and `values[name]` would resolve it to a function and
 * stringify it into the sentence.
 *
 * @param {string} template The already-resolved catalog string.
 * @param {Record<string, unknown>} [values]
 * @returns {string} Total: every input returns a string and none throws.
 */
export function fill(template, values) {
  const text = typeof template === 'string' ? template : String(template);
  if (values === null || typeof values !== 'object') return text;

  return text.replaceAll(PLACEHOLDER, (whole, name) => {
    if (!Object.hasOwn(values, name)) return whole;
    const value = values[name];
    // A value that is absent is not a value. Rendering "undefined" inside a
    // sentence is the failure mode this branch exists to refuse.
    return value === null || value === undefined ? whole : String(value);
  });
}
