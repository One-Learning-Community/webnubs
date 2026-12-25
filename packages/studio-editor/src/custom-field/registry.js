// The set of element tag names a custom field may resolve to, fixed at install.
//
// THIS FILE IS AUTHORING-002 AND AUTHORING-004, AND IT IS THE HALF OF SCHEMA-02 THAT
// DECIDES WHAT IS LEGAL. `mount.js` is the half that decides what happens next, and
// the two are separate files because the two are separate failures.
//
// The argument, stated once and in full, because the shape of this file is the
// argument. SCHEMA-02 asks for the ABSENCE of a path rather than a blocked one, and
// the difference is what a reviewer can establish. A blocked path is a check — a
// denylist of schemes, a validator on a URL field, a guard in a loader — and a check
// is a thing that can be wrong, skipped on one of two code paths, or relaxed by
// somebody with a reason. What AUTHORING-002 through AUTHORING-005 describe instead
// is a sequence with no address in it: a host takes a string, looks it up in a set it
// already holds, and creates an element. There is no fetch. There is no dynamic
// `import()`. No value in the sequence is a URL and none of them is concatenated
// into one.
//
// SO THE SET IS FIXED WHEN THE WIDGET IS INSTALLED AND CANNOT GROW AFTERWARDS. A
// browser-tier registry that a page could add to at runtime would be the
// author-supplied-address door reopened one level down: the lookup would then
// validate a name against a list somebody else wrote, which is AUTHORING-004's
// failure exactly. The install verifier derives the list from the bundle's element
// manifest, which the install manifest's content hashes cover (INTEGRITY-001,
// INTEGRITY-002), and this module is handed the result rather than assembling it.
//
// `Object.freeze` ON A `Set` DOES NOT PREVENT `add`, AND THAT IS WHY THE SET IS NOT
// EXPORTED. Freezing an object seals its own properties; `Set.prototype.add` writes
// to an internal slot and is untouched by it, so `Object.freeze(new Set()).add('x')`
// succeeds silently. A frozen set handed out as the registry would therefore be a
// guarantee that reads correctly and is not one. The membership store here lives in
// a closure with no `add` reachable from outside, which is the same guarantee made
// structurally: there is no method to call. The enumerable half is exposed as a
// frozen ARRAY, which is a copy and cannot be a channel back into the store.
//
// A NAME WITHOUT A HYPHEN IS REFUSED WHEN THE REGISTRY IS BUILT, and this is a
// correctness requirement rather than tidiness. `document.createElement` is total:
// handed `script` it builds a script element, handed `iframe` an iframe. Every one of
// those would then be mounted into the studio's own document by the mount path, with
// the studio's own privileges, on the strength of a name in an element manifest. A
// valid custom element name must contain a hyphen and must not be one of the reserved
// hyphenated SVG and MathML names, so the filter is exact rather than a heuristic —
// and a manifest entry that fails it is a packaging defect the registry drops rather
// than a value it passes on to a factory.
//
// This module imports `../schema/read.js`.

import { readOwn } from '../schema/read.js';

/**
 * The property of an installed-widget record holding its custom-field element tags.
 *
 * Written down once, here, because it is the join between this package and the Node
 * install verifier that produces the record. Two spellings of it would be two halves
 * of a contract that agree until one of them is edited, and the symptom would be a
 * registry that is legitimately empty — which renders every custom field as the
 * not-installed error state and looks exactly like a widget that shipped no elements.
 */
export const CUSTOM_FIELD_TAGS_KEY = 'customFieldTags';

/**
 * The install record's member mapping a declared tag to the name the host registered its
 * class under (AUTHORING-005). Absent when the host registered each under its own tag.
 */
export const CUSTOM_FIELD_ELEMENTS_KEY = 'customFieldElements';

/**
 * The hyphenated names the platform reserves, which are valid `PotentialCustomElement`
 * names by the grammar and are not available to a custom element.
 *
 * Enumerated from the HTML standard rather than derived, because the list is closed
 * and short. A registry that admitted one would produce a `document.createElement`
 * call that succeeds and returns an element the browser already owns.
 */
const RESERVED_NAMES = Object.freeze([
  'annotation-xml',
  'color-profile',
  'font-face',
  'font-face-src',
  'font-face-uri',
  'font-face-format',
  'font-face-name',
  'missing-glyph',
]);

/**
 * Is this string a name a custom element may be registered under?
 *
 * Deliberately conservative rather than a transcription of the full
 * `PotentialCustomElementName` production, which admits a large range of non-ASCII
 * code points. The tags this project's own tooling emits and the tags a widget author
 * writes are ASCII, so the narrow rule refuses nothing anybody has, and the wide rule
 * would be a grammar to get subtly wrong in the one function whose job is to be
 * exactly right. A widget that genuinely needs a non-ASCII tag name is a conversation
 * rather than a regular expression.
 *
 * @param {unknown} tag
 * @returns {boolean}
 */
export function isCustomElementName(tag) {
  if (typeof tag !== 'string') return false;
  if (RESERVED_NAMES.includes(tag)) return false;
  return /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/.test(tag);
}

/**
 * Build the registry for one installed widget.
 *
 * @param {unknown} installedWidget The install verifier's record for the widget whose
 *   schema this form was built from. Read through {@link readOwn}, so a record with no
 *   own `customFieldTags` yields an empty registry rather than whatever
 *   `Object.prototype` offers under that name.
 * @returns {{tags: ReadonlyArray<string>, has: (tag: unknown) => boolean,
 *   size: number}} Frozen. `has` is the membership test every caller runs BEFORE the
 *   tag is used for anything at all.
 */
export function createCustomFieldRegistry(installedWidget) {
  const declared = readOwn(installedWidget, CUSTOM_FIELD_TAGS_KEY);
  const legal = Array.isArray(declared) ? declared.filter((tag) => isCustomElementName(tag)) : [];

  // The store, in a closure. Nothing returned below can reach it, so nothing can add
  // to it. See this file's header for why a returned `Set` would not be equivalent.
  const store = new Set(legal);

  // AUTHORING-005: the name the host registered each class under, where it chose one of
  // its own. Kept only for a tag that is in the set, and only when the name could be a
  // custom element at all, so a record cannot point a field at an ordinary element.
  const given = readOwn(installedWidget, CUSTOM_FIELD_ELEMENTS_KEY);
  const names = new Map();
  // Whether the host said which names it registered at all. Where it did, a tag it gave no
  // name for is a tag it registered nothing for, and that is known now rather than after a wait.
  const told = given !== null && typeof given === 'object';
  if (told) {
    for (const tag of store) {
      const name = readOwn(given, tag);
      if (isCustomElementName(name)) names.set(tag, name);
    }
  }

  return Object.freeze({
    /**
     * The legal tags, as a frozen copy. For diagnostics and for tests; the membership
     * question is `has`, which does not walk this.
     */
    tags: Object.freeze([...store]),

    /**
     * Is this tag one the installed widget registered?
     *
     * THE TYPE TEST COMES FIRST AND IS NOT REDUNDANT. The tag arrives inside
     * widget-supplied JSON as `x-grout.element`, so it may be any JSON value at all;
     * `Set.prototype.has` would answer `false` for a non-string anyway, and answering
     * for the right reason is what keeps this readable as the check it is.
     *
     * @param {unknown} tag
     * @returns {boolean}
     */
    has: (tag) => typeof tag === 'string' && store.has(tag),

    size: store.size,

    /**
     * The name this tag's element is registered under on this page: the host's own name
     * for it where the install record gave one, otherwise the tag itself.
     *
     * @param {string} tag A tag `has` has already answered `true` for.
     * @returns {string}
     */
    definedTag: (tag) => names.get(tag) ?? tag,

    /**
     * Did the host register an element for this tag? `true` where the install record carries
     * no names at all (the host registered each class under its own tag, or a caller has
     * none to give), because then only the wait can tell.
     *
     * @param {string} tag A tag `has` has already answered `true` for.
     * @returns {boolean}
     */
    isRegistered: (tag) => !told || names.has(tag),
  });
}

/**
 * The registry a form has before any widget is installed, and the one a form gets when
 * the install record is missing.
 *
 * EMPTY RATHER THAN PERMISSIVE, which is the direction that matters. A studio that
 * fell back to "allow anything" when it could not find an install record would fail
 * open on precisely the path SCHEMA-02 is about, and it would do so in the state
 * hardest to notice: nothing is broken, every custom field renders, and the check has
 * simply stopped running. An empty registry renders every custom field as the
 * not-installed error state, which names the tag and is loud.
 */
export const EMPTY_REGISTRY = createCustomFieldRegistry(undefined);
