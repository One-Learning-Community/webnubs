// The component library handed to the render library, and why it must be total.
//
// `FormKitSchema` resolves a `$cmp` node's name through this object. WHEN THE NAME
// IS NOT A MEMBER OF IT, it falls through to resolving the name as a globally
// registered component (`@formkit/vue@2.1.2`, `parseNode`, `resolve = true`). That
// fall-through is the reason this file exists as a checked, closed map rather than
// as an object literal at the call site: an incomplete library is a string in a
// widget's schema selecting code in the embedding application. `adapt/builtins.js`
// closes the same hazard from the other end by making every emitted name a literal
// in this repository; a name that is emitted and unmapped reopens it.
//
// SO THE MAP IS ASSERTED TOTAL OVER `COMPONENT_NAMES` AT MODULE LOAD, and the check
// runs in both directions. A missing entry is the fall-through above. An extra
// entry is a name this studio would resolve for a node the adapter cannot emit,
// which is a component reachable only if something else starts building nodes — and
// the point at which that becomes possible is the point at which somebody should
// have to read this comment.
//
// The check is a local function rather than the imported `assertTotalOverVocabulary`
// deliberately. That one's message names FORM-013, FORM-014 and the field-type
// vocabulary, and the remedy it prescribes — a specification minor — is the right
// remedy there and the wrong one here. The vocabulary this map is total over is a
// list of component names, and the remedy is writing a component.
//
// This module imports `./adapt/builtins.js` and the single-file components.

import {
  ASSET_SRC_COMPONENT,
  BUILTIN_COMPONENTS,
  COMPONENT_NAMES,
  DIAGNOSTIC_COMPONENT,
} from './adapt/builtins.js';
import CustomFieldSlot from './CustomFieldSlot.vue';
import StringField from './fields/StringField.vue';
import TextField from './fields/TextField.vue';
import NumberField from './fields/NumberField.vue';
import BooleanField from './fields/BooleanField.vue';
import EnumField from './fields/EnumField.vue';
import UrlField from './fields/UrlField.vue';
import AssetRefField from './fields/AssetRefField.vue';
import AssetSrcField from './fields/AssetSrcField.vue';
import GroupField from './fields/GroupField.vue';
import RepeatField from './fields/RepeatField.vue';
import MarkdownField from './fields/MarkdownField.vue';
import FieldDiagnostic from './fields/FieldDiagnostic.vue';
import SlotField from './fields/SlotField.vue';
import UnbuiltField from './fields/UnbuiltField.vue';

/**
 * The field types whose control this build actually renders.
 *
 * Keyed by FIELD TYPE and mapped through `BUILTIN_COMPONENTS`, rather than keyed by
 * component name directly. Writing `WnStringField` out here as well would be a
 * second place the name lives, and the two would drift the first time one moved.
 *
 * @type {ReadonlyArray<[string, object]>}
 */
const IMPLEMENTED = Object.freeze([
  ['string', StringField],
  ['text', TextField],
  ['number', NumberField],
  ['boolean', BooleanField],
  ['enum', EnumField],
  ['url', UrlField],
  ['asset-ref', AssetRefField],
  ['group', GroupField],
  ['repeat', RepeatField],
  // ONE COMPONENT ON TWO NAMES, AND THIS MAP IS WHERE THAT IS DECIDED RATHER THAN
  // INSIDE THE COMPONENT. `adapt/builtins.js` argues the two Markdown tiers get two
  // names because the editors could differ in what they OFFER an author; UI-SPEC
  // resolves that discretion for this phase in favour of one plain control for both.
  // The names stay two, so a later plan that gives the block tier a different surface
  // edits this list rather than the vocabulary.
  ['markdown', MarkdownField],
  ['markdown-inline', MarkdownField],
  // FORM-013's escape hatch, and the one entry whose component renders no control of the
  // studio's own: it hosts an element the widget shipped. It is in this list on the same
  // terms as every other entry rather than special-cased, because the moment it is an
  // exception it stops being covered by the totality check that makes this file worth
  // having.
  ['custom', CustomFieldSlot],
  ['slot', SlotField],
]);

/**
 * Assert a library covers every name the adapter can emit, and say what is wrong
 * when it does not.
 *
 * Exported so it can be proven to fire against a deliberately short map without
 * breaking the file it guards — the discipline `assertTotalOverVocabulary`
 * established in `adapt/builtins.js`, applied to the other closed set.
 *
 * @param {Record<string, unknown>} library
 * @param {ReadonlyArray<string>} names
 * @returns {void}
 * @throws {Error} Naming every missing and every unknown name.
 */
export function assertLibraryTotal(library, names) {
  const declared = new Set(Object.keys(library));
  const missing = names.filter((name) => !declared.has(name));
  const unknown = [...declared].filter((name) => !names.includes(name));

  if (missing.length === 0 && unknown.length === 0) return;

  throw new Error(
    `The studio component library does not cover every name the layout adapter can emit. ${
      missing.length > 0 ? `Names with no component: ${missing.join(', ')}. ` : ''
    }${
      unknown.length > 0 ? `Components for no emitted name: ${unknown.join(', ')}. ` : ''
    }An unmapped name is not an empty slot: the render library falls through to resolving it as a globally registered component, which is a string in a widget schema selecting code in the host application.`,
  );
}

/**
 * Every component name, mapped.
 *
 * Built by starting from the closed set and filling it, rather than by listing what
 * exists and hoping it matches — so a name added to `COMPONENT_NAMES` arrives here
 * pointing at the placeholder instead of at nothing.
 *
 * @type {Readonly<Record<string, object>>}
 */
export const STUDIO_LIBRARY = Object.freeze(
  Object.assign(
    Object.create(null),
    Object.fromEntries(COMPONENT_NAMES.map((name) => [name, UnbuiltField])),
    Object.fromEntries(
      IMPLEMENTED.map(([field, component]) => [BUILTIN_COMPONENTS[field], component]),
    ),
    { [DIAGNOSTIC_COMPONENT]: FieldDiagnostic, [ASSET_SRC_COMPONENT]: AssetSrcField },
  ),
);

/**
 * The names this build renders with a real control.
 *
 * IT NO LONGER DISTINGUISHES ANYTHING, and saying so is the point of this comment.
 * It was written when some of `COMPONENT_NAMES` had no component, so subtracting it
 * from that list named the outstanding ones. Every name now has a control, so the
 * subtraction is empty for arithmetic reasons and an assertion built on it reads as
 * evidence while proving nothing — a comment claiming a distinction the code no
 * longer draws is the same defect as that assertion, one layer up.
 *
 * The export is kept so that a thirteenth field type has something to be missing
 * from on the day it arrives. The property worth asserting in the meantime is that
 * no name in {@link STUDIO_LIBRARY} resolves to the placeholder, which
 * `test/render-builtins.test.js` checks behind an entry-count floor — because an
 * empty library contains no placeholder either.
 *
 * @type {ReadonlyArray<string>}
 */
export const IMPLEMENTED_COMPONENTS = Object.freeze([
  ...IMPLEMENTED.map(([field]) => BUILTIN_COMPONENTS[field]),
  DIAGNOSTIC_COMPONENT,
  ASSET_SRC_COMPONENT,
]);

// The enforcement, at module load. A library that is short by one name fails at
// import rather than at the first schema that happens to use it — which would be a
// defect discovered by whoever installed that widget.
assertLibraryTotal(STUDIO_LIBRARY, COMPONENT_NAMES);
