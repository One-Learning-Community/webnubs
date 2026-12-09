// The boundary between the studio's two contrast vocabularies, written out rather than
// inferred.
//
// THE STUDIO CARRIES TWO CONTRAST VOCABULARIES AT ONCE, AND THAT IS A DECISION RATHER
// THAN AN OVERSIGHT. `src/custom-field/bindings.js:125-137` serves AUTHORING-021 — the
// preferences a host pushes at a widget's own AUTHORING control — and its not-preferred
// state is spelled `normal`. A11Y-011 serves the RUNTIME contract and names four states:
// `no-preference`, `more`, `less`, `custom`. D-28 leaves the authoring resolver alone
// deliberately, because it is a different requirement family with a different consumer,
// so both spellings exist and this module is the one place they meet.
//
// THE AUTHORING SPELLING MUST NEVER REACH A WIDGET, and it is a real trap rather than a
// hypothetical one: the authoring resolver is already wired into every editor, its output
// is already on the editor context as `preferences`, and reaching for it here is the
// obvious thing to do. A widget receiving that spelling is receiving a value A11Y-011 does
// not name; every consumer written against the specification tests for `more` and falls
// through, so nothing breaks visibly and the studio quietly stops being a conformant host.
// The mapping below is what stops that, and `test/preview.test.js` asserts it at this
// boundary in both directions.
//
// THE STUDIO IS THE HOST HERE, SO THE STUDIO NORMALISES. D-06 permits a host to report
// only the states it can detect, and requires a WIDGET to treat an unrecognised value as
// the not-preferred one. A host that passed an unrecognised value on would be relying on
// every widget to perform that fallback correctly in order for the host's own claim to
// hold — which is the shape of dependency this project refuses everywhere else. So an
// unrecognised value resolves here, and the readout's map below carries the same fallback
// independently, so the readout and the widget agree about what an unknown value means
// without either one asking the other.
//
// This module imports nothing at all.

/**
 * The four states A11Y-011 names, in the specification's order.
 *
 * The media feature's own vocabulary rather than one of this project's invention, so the
 * property means exactly what the platform means and a later need for `less` or `custom`
 * is a host reporting a state it can now detect rather than a change to the contract.
 */
export const CONTRAST_VALUES = Object.freeze(['no-preference', 'more', 'less', 'custom']);

/** The not-preferred state, as A11Y-011 spells it. */
export const NO_PREFERENCE = 'no-preference';

/**
 * The not-preferred state, as AUTHORING-021's resolver spells it.
 *
 * Named rather than written inline at the one comparison below, because the whole hazard
 * this module exists for is that the two spellings look interchangeable at a glance.
 */
export const AUTHORING_NO_PREFERENCE = 'normal';

/**
 * Which chrome key each contrast value reads out under.
 *
 * A MAP RATHER THAN A CONCATENATION, for `MigrationNotice.vue`'s reason applied to a
 * value that does not originate in this package: a key built by interpolating the value
 * builds a key out of data, and this data arrives from a media query through a host input
 * that D-06 explicitly permits to carry states this studio has not enumerated. A missed
 * key resolves to nothing an author can read, and it resolves to nothing SILENTLY.
 *
 * The fallback is the not-preferred label — the same fallback D-06 requires of a widget —
 * so the readout and the widget say the same thing about a value neither of them knows.
 */
export const CONTRAST_KEYS = Object.freeze({
  'no-preference': 'studio.preview.contrast.no-preference',
  more: 'studio.preview.contrast.more',
  less: 'studio.preview.contrast.less',
  custom: 'studio.preview.contrast.custom',
});

/**
 * Which chrome key each motion state reads out under.
 *
 * A map for the same reason, even though the domain is a boolean and the concatenation
 * would have been a stringified one. The habit is the thing: a two-member map costs one
 * line and is read the same way as the four-member one beside it.
 */
export const MOTION_KEYS = Object.freeze({
  true: 'studio.preview.motion.reduced',
  false: 'studio.preview.motion.full',
});

/**
 * The chrome key for a contrast value, with D-06's fallback.
 *
 * @param {unknown} value A contrast value as the element actually holds it.
 * @returns {string} A key that is always one of {@link CONTRAST_KEYS}'s values.
 */
export function contrastKey(value) {
  return typeof value === 'string' && value in CONTRAST_KEYS
    ? CONTRAST_KEYS[value]
    : CONTRAST_KEYS[NO_PREFERENCE];
}

/**
 * The chrome key for a motion state.
 *
 * A non-boolean reads out as not-reduced, which is the same judgement `contrastKey` makes
 * and the same one the widget makes: a value nobody recognises is a value nobody asked
 * for.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function motionKey(value) {
  return value === true ? MOTION_KEYS.true : MOTION_KEYS.false;
}

/**
 * The three properties A11Y-010 and A11Y-011 name, in A11Y-011's vocabulary.
 *
 * THE CONTENT LANGUAGE IS DELIVERED AS THE EDITOR'S LOCALE, AND THIS IS THE WEAKEST LINK
 * IN THE PANEL. It is recorded here rather than left for somebody to discover, because
 * the value looks right and is wrong in a way nothing reports.
 *
 * The content envelope carries no content-language field. `ENVELOPE-*` names none and the
 * harness's envelope has none, so there is nothing better available to ANY host today —
 * this is a gap in the envelope rather than a defect in the studio. But the locale is the
 * AUTHORING INTERFACE's language and A11Y-010 means the CONTENT's, and the two are not
 * the same claim: a French deck authored in an English studio is previewed as English,
 * and a screen reader reads French words with English phonetics, which
 * `spec/protocol/07-accessibility.md` calls out as unintelligible rather than degraded.
 *
 * WHAT KEEPS THIS FROM BEING SILENT is the panel's source line, which tells the author
 * where the delivered values came from. It is this phase's Finding 3 and it has a
 * trigger: the day the envelope carries a content language, this function takes it from
 * there and the locale becomes the second choice rather than the only one. Until then it
 * must not be read as a settled correct answer.
 *
 * @param {{reducedMotion?: boolean, contrast?: string}} preferences The editor's already
 *   resolved preferences — `editor.preferences`, which is AUTHORING-021's resolver's
 *   output and therefore speaks the authoring vocabulary.
 * @param {string} locale The editor's active locale, a BCP-47 tag.
 * @returns {Readonly<{contentLanguage: string, reducedMotion: boolean, contrast: string}>}
 */
export function resolvePreviewPreferences(preferences, locale) {
  return Object.freeze({
    contentLanguage: typeof locale === 'string' ? locale : '',
    // COERCED TO A BOOLEAN RATHER THAN PASSED THROUGH. A11Y-011 says boolean, and a
    // widget that received the characters of one would find them truthy in both
    // directions — the same class of failure as the attribute fallthrough the property
    // push exists to avoid, arriving through the value instead of through the binding.
    reducedMotion: preferences?.reducedMotion === true,
    contrast: toSpecContrast(preferences?.contrast),
  });
}

/**
 * The authoring vocabulary's contrast value in A11Y-011's vocabulary.
 *
 * Three branches and each one is a different fact. The authoring spelling of the
 * not-preferred state is TRANSLATED, because the two vocabularies disagree about that one
 * state and about nothing else. A member of the four is PASSED THROUGH, because the two
 * vocabularies agree about those and translating them would be a second table to keep in
 * step. Anything else — an absent value, or a state a future platform reports that neither
 * vocabulary knows — resolves to the not-preferred one, which is the fallback D-06
 * requires and the only answer this host can honestly make.
 *
 * @param {unknown} value
 * @returns {string} Always a member of {@link CONTRAST_VALUES}.
 */
function toSpecContrast(value) {
  if (value === AUTHORING_NO_PREFERENCE) return NO_PREFERENCE;
  return typeof value === 'string' && CONTRAST_VALUES.includes(value) ? value : NO_PREFERENCE;
}
