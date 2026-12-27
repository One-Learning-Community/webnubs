// The closed map from a field-type name to the studio's own component.
//
// THIS MAP IS CLOSED, AND IT IS CLOSED BECAUSE THE VOCABULARY IT DISPATCHES ON IS
// CLOSED. Adding a member is a specification minor — FORM-014 — and not an edit to
// this file. What an edit here can legitimately do is change which component a
// name resolves to; what it cannot do is invent a thirteenth name, because the
// twelve are IMPORTED from `@webnubs/form-schema/vocabulary` rather than restated
// and a name absent from there has nothing to be added to.
//
// The concrete failure the import prevents: a name written out here and nowhere
// else is a field type this studio renders, no install gate has heard of, and no
// other host implements — so a widget authored against it renders in one editor
// and nowhere else, and the widget author has no way to find out in advance. That
// is the same argument `vocabulary.js` makes about its own two sets, applied one
// level down to the thing that consumes them.
//
// The totality check below runs at module load, so a name added to the vocabulary
// without a component here fails at import rather than at the first schema that
// happens to use it. A missing entry that only surfaces when a widget uses the
// name is a defect discovered by a user.
//
// WHY THE COMPONENT NAMES ARE THE STUDIO'S OWN AND NEVER THE WIDGET'S. The render
// library resolves a component node's name through a `library` object and, when
// the name is not a member of it, falls through to resolving it as a globally
// registered Vue component (`@formkit/vue@2.1.2`, `parseNode`: `resolve = true`).
// A component name derived from widget-supplied JSON would therefore be a string
// in a widget's schema that names code in the studio's own application. Every
// name below is a literal in this file.
//
// This module imports only `@webnubs/form-schema/vocabulary`.

import { FIELD_TYPES } from '@webnubs/form-schema/vocabulary';

/**
 * The component the `custom` field type resolves to (FORM-013's escape hatch).
 *
 * Named separately as well as mapped, because it is the one member of the map
 * whose component does not render a control of the studio's own: it hosts a
 * custom element the widget shipped. Every other rule in the adapter that says
 * "from the built-in map" means this one too, and a reader should be able to see
 * that it is not an exception to them.
 */
export const CUSTOM_FIELD_COMPONENT = 'WnCustomFieldSlot';

/**
 * The component that renders a diagnostic in place of a field the adapter could
 * not build.
 *
 * It is deliberately not keyed by a field type: it is what the adapter emits when
 * the field type is the thing that is wrong. Shared Pattern D applies to what it
 * carries — the offending value passes through unrepaired so the studio's copy
 * can name the artefact, and no stack and no internal path goes with it.
 */
export const DIAGNOSTIC_COMPONENT = 'WnFieldDiagnostic';

/**
 * The component that draws an asset's address, with the button that picks one.
 *
 * Not keyed by a field type either. An asset's `src` is a `url` field (FORM-064), and inside
 * an `asset-ref` the adapter emits this in place of the plain address box, because choosing a
 * file fills in the whole asset and not only this member. A literal in this file, like every
 * other name here.
 */
export const ASSET_SRC_COMPONENT = 'WnAssetSrcField';

/**
 * Why the adapter could not build a field.
 *
 * A CLOSED SET OF CODES RATHER THAN A SENTENCE, for the reason `codes.js` gives
 * about failure codes: a reason is a value the studio's chrome branches on to
 * choose its copy, and a vocabulary anyone may extend is one no consumer can
 * exhaustively handle. Prose belongs in the component that renders it, where a
 * translator can reach it through a catalog — a message assembled here would be an
 * untranslatable string literal, which is the thing UI-SPEC I-3 forbids.
 *
 * Seven, and each names a different line for somebody to fix:
 *
 *  - `not-a-subschema` — the position held something that is not an object.
 *  - `missing-field-type` — no `x-grout.field`, which FORM-010 requires.
 *  - `unknown-field-type` — a name outside FORM-013's twelve.
 *  - `unresolvable-ref` — a `$ref` this package does not resolve, or one whose
 *    target is absent.
 *  - `circular-ref` — a `$ref` chain that returns to itself.
 *  - `recursive-schema` — a subschema that contains itself through `properties`,
 *    which describes a form of unbounded depth.
 *  - `repeat-without-items` — a repeatable group with no `items` subschema, so
 *    there is no item to render.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const DIAGNOSTIC_REASONS = Object.freeze({
  notASubschema: 'not-a-subschema',
  missingFieldType: 'missing-field-type',
  unknownFieldType: 'unknown-field-type',
  unresolvableRef: 'unresolvable-ref',
  circularRef: 'circular-ref',
  recursive: 'recursive-schema',
  repeatWithoutItems: 'repeat-without-items',
});

/**
 * The element tag names the adapter is permitted to emit.
 *
 * One, and the fact that it is one is the point rather than an accident of the
 * current design. UI-SPEC L-1 makes the form a single-column stack, so the
 * adapter's whole structural contribution is the stack itself; every other piece
 * of markup belongs to a studio component that owns its own template. A tag name
 * is an element the browser constructs, so an open set here would be a widget's
 * schema choosing what the studio builds.
 *
 * @type {ReadonlyArray<string>}
 */
export const ELEMENT_TAGS = Object.freeze(['div']);

/**
 * The prefix that makes a properties entry literal.
 *
 * VERIFIED AGAINST `@formkit/vue@2.1.2` SOURCE (`dist/index.mjs`, `parseAttrs`),
 * NOT AGAINST ITS DOCUMENTATION, BECAUSE THE SECURITY CLAIM DEPENDS ON IT. That
 * function walks every entry of a node's `attrs` and `props`, and for a string
 * value beginning with `$` and longer than one character it calls
 * `provider(compile(value))` — the library's expression compiler. A properties
 * position is therefore NOT the inert position it is usually described as: a
 * resolved label reading `$config.secret` would be compiled and evaluated rather
 * than displayed.
 *
 * The first branch of that same loop is the escape: a key beginning with
 * `__raw__` has the prefix stripped and its value taken literally, with no
 * compile step on any path. The adapter prefixes EVERY key it emits, without
 * exception — see `layout.js` for why the uniform rule is the one that stays true.
 */
export const RAW = '__raw__';

/**
 * Field type to component name. Twelve entries, one per member of FORM-013.
 *
 * The four structural observations worth making about the list, since a reader
 * will otherwise wonder whether the shape is deliberate:
 *
 *  - The two Markdown tiers get two components rather than one component with a
 *    tier property. TEXT-005 makes them one tokenizer with two disable lists, and
 *    the editors differ in what they offer an author, not only in what they
 *    accept — a component that branched on a property would be two editors inside
 *    one file.
 *  - `url` and `asset-ref` are separate for the same reason: FORM-024 makes an
 *    asset reference an absolute `https` URL that must also carry an attribution
 *    record, and the control that helps an author satisfy that is a different
 *    control.
 *  - `group` and `repeat` are containers and their components take children. They
 *    are in this map rather than special-cased in the adapter so that the map
 *    stays total over the vocabulary; a map with ten entries and two `if`
 *    branches is a map that has stopped being the thing the totality check
 *    checks.
 *  - `enum` is a single component rather than one per widget-chosen presentation.
 *    FORM-007 forbids deriving presentation from any keyword other than
 *    `x-grout`, and there is no annotation for "render this enum as radios", so
 *    inventing one here would be inventing vocabulary.
 *
 * Null-prototype, so that even an indexing mistake could not reach an inherited
 * member — defence in depth behind the membership test in `layout.js`, which is
 * the actual guarantee.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const BUILTIN_COMPONENTS = Object.freeze(
  Object.assign(Object.create(null), {
    string: 'WnStringField',
    text: 'WnTextField',
    markdown: 'WnMarkdownField',
    'markdown-inline': 'WnMarkdownInlineField',
    number: 'WnNumberField',
    boolean: 'WnBooleanField',
    enum: 'WnEnumField',
    url: 'WnUrlField',
    'asset-ref': 'WnAssetRefField',
    group: 'WnGroup',
    repeat: 'WnRepeatGroup',
    custom: CUSTOM_FIELD_COMPONENT,
    slot: 'WnSlotField',
  }),
);

/**
 * The twelve legal field names as a set, for the membership test that must run
 * before {@link BUILTIN_COMPONENTS} is indexed. Derived from the imported
 * constant, never written out.
 *
 * @type {ReadonlySet<string>}
 */
export const BUILTIN_FIELDS = Object.freeze(new Set(FIELD_TYPES));

/**
 * Every component name this package's adapter can emit.
 *
 * Exported so a test can assert the emitted tree names nothing else, and so the
 * studio's `library` object can be built from it rather than from a second list
 * that would drift from this one.
 *
 * @type {ReadonlyArray<string>}
 */
export const COMPONENT_NAMES = Object.freeze([
  ...new Set([
    ...FIELD_TYPES.map((name) => BUILTIN_COMPONENTS[name]),
    DIAGNOSTIC_COMPONENT,
    ASSET_SRC_COMPONENT,
  ]),
]);

/**
 * Assert a component map covers a vocabulary exactly, and name what is wrong when
 * it does not.
 *
 * EXPORTED SO IT CAN BE TESTED DIRECTLY. The call below runs it against the real
 * map at module load, which is the enforcement; a test of the enforcement that
 * had to break this file to observe the throw would be a test nobody runs twice.
 * Handing it a deliberately short map instead proves the check fires without
 * touching the thing it guards.
 *
 * Both directions are checked. A missing entry is a field type that renders
 * nothing; an extra entry is a component name this studio would resolve for a
 * field type no install gate accepts, which is the thirteenth-name hazard
 * arriving through the map instead of through the vocabulary.
 *
 * @param {Record<string, string>} map
 * @param {ReadonlyArray<string>} vocabulary
 * @returns {void}
 * @throws {Error} Naming every missing and every unknown name.
 */
export function assertTotalOverVocabulary(map, vocabulary) {
  const declared = new Set(Object.keys(map));
  const missing = vocabulary.filter((name) => !declared.has(name));
  const unknown = [...declared].filter((name) => !vocabulary.includes(name));

  if (missing.length === 0 && unknown.length === 0) return;

  // THE MESSAGE IS ONE TEMPLATE LITERAL AND MUST STAY ONE. `no-plugin-nodes.test.js`
  // walks this package's module graph over SOURCE TEXT, matching `from '…'` with a
  // regular expression rather than a parser — the reason for which is in that file
  // and is a good one. Prose that happens to end a fragment with the word "from"
  // immediately before a quote therefore reads to that walk as an import of
  // whatever follows, and the walk reports a bare specifier this module does not
  // have. It did, once, which is how this comment came to exist.
  throw new Error(
    `The built-in field component map has drifted from the protocol vocabulary. ${
      missing.length > 0 ? `Field types with no component: ${missing.join(', ')}. ` : ''
    }${
      unknown.length > 0 ? `Components for no field type: ${unknown.join(', ')}. ` : ''
    }The thirteen names are FORM-013, imported out of @webnubs/form-schema/vocabulary; adding one is a specification minor (FORM-014) rather than an edit to either file.`,
  );
}

// The enforcement. At module load, so the failure arrives at import rather than
// at the first schema that happens to use the name nobody mapped.
assertTotalOverVocabulary(BUILTIN_COMPONENTS, FIELD_TYPES);
