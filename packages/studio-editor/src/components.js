// @webnubs/studio-editor/components — the rendering half.
//
// WHY THIS IS A SECOND BARREL RATHER THAN AN ADDITION TO THE FIRST, which is the
// obvious arrangement and the wrong one.
//
// `src/index.js` is three pure functions and the constants describing what they
// emit. Every module reachable from it is testable under Node in milliseconds,
// imports no view framework, and holds no state beyond the adapter's cache — and
// that is not a tidiness claim, it is what lets this package's security properties
// be asserted against a fixture rather than against a screenshot. Adding a
// single-file component to that barrel would end it in two ways at once. A consumer
// who wanted the layout adapter would be handed Vue and the render library with it.
// And this repository's own `node` test project, which imports the barrel to assert
// its exports, cannot transform a `.vue` file at all: it has no view plugin, by
// design, because a project that transformed components would be a different
// environment from the one every other package is tested in.
//
// So the split is along the line that already existed. Import from the package root
// for the transformations; import from here to render them.
//
// The one consequence worth stating: THIS ENTRY, NOT THE ROOT, IS WHAT A STUDIO PAGE
// ACTUALLY COSTS. It is what transitively imports `FormKitSchema`.

export { default as FormRoot } from './FormRoot.vue';
export { default as FieldChrome } from './FieldChrome.vue';
export { default as LiveRegion } from './LiveRegion.vue';
export { default as CustomFieldSlot } from './CustomFieldSlot.vue';
export { default as MigrationNotice } from './MigrationNotice.vue';
// The widget preview. ON THIS BARREL AND NEVER ON `src/index.js`: it renders, and the root
// barrel's whole claim is that nothing reachable from it does. The three plain modules
// underneath it are not exported at all yet — the panel is the surface an embedder wants,
// and a host runtime exported before anybody outside this package needs it would be a
// published API with no consumer to keep it honest.
export { default as PreviewPanel } from './PreviewPanel.vue';
export { default as PublishBar } from './PublishBar.vue';
export { default as PublishRefusal } from './PublishRefusal.vue';
export { default as ThemeSection } from './theme/ThemeSection.vue';

export { default as StringField } from './fields/StringField.vue';
export { default as TextField } from './fields/TextField.vue';
export { default as NumberField } from './fields/NumberField.vue';
export { default as BooleanField } from './fields/BooleanField.vue';
export { default as EnumField } from './fields/EnumField.vue';
export { default as UrlField } from './fields/UrlField.vue';
export { default as AssetRefField } from './fields/AssetRefField.vue';
export { default as GroupField } from './fields/GroupField.vue';
export { default as RepeatField } from './fields/RepeatField.vue';
export { default as MarkdownField } from './fields/MarkdownField.vue';
export { default as SlotField } from './fields/SlotField.vue';
export { SLOT_HOST, provideSlotHost, useSlotHost } from './slot-host.js';
export { default as FieldDiagnostic } from './fields/FieldDiagnostic.vue';
export { default as UnbuiltField } from './fields/UnbuiltField.vue';

export { assertLibraryTotal, IMPLEMENTED_COMPONENTS, STUDIO_LIBRARY } from './library.js';
export { createAnnouncer } from './announce.js';
export { describeFlattening, flattenedTypes } from './flattening.js';
export { NODE_TYPES, renderMarkdown } from './markdown-preview.js';
export {
  createEditorContext,
  EDITOR_CONTEXT,
  orphanEditorContext,
  useChrome,
  useEditor,
} from './editor-context.js';
export { FIELD_PROPS, useField } from './fields/use-field.js';
// The slot's wiring lives on THIS barrel rather than the pure one because it imports
// `vue`. The three modules underneath it do not, and are on the root barrel — see
// `src/index.js` for why that split matters more here than anywhere else in the package.
export { SLOT_STATE, useCustomFieldSlot } from './custom-field/slot.js';
// The item scope lives on THIS barrel rather than the pure one because it imports
// `vue`: `provide` and `inject` are the framework's, and the pure barrel's whole
// claim is that nothing reachable from it is.
export {
  absolutePointer,
  ITEM_SCOPE,
  itemPointer,
  provideItemScope,
  ROOT_SCOPE,
  useItemScope,
} from './item-scope.js';
export {
  IconAdd,
  IconDisclosure,
  IconError,
  IconGrip,
  IconInfo,
  IconRemove,
  ICONS,
} from './icons.js';
