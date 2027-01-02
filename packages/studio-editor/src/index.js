// @webnubs/studio-editor — schema in, form out.
//
// This package is the authoring half of the protocol's proof: it takes a
// widget-supplied form schema and produces the form an author fills in. Four
// things live here and nothing else does — the layout adapter that turns a
// schema into a render tree, the i18n resolver that picks a label, the
// custom-field adapter that lets a widget supply its own control, and the
// studio's own chrome.
//
// Two things it is NOT, stated here because both are easy to add by accident
// and expensive to remove later:
//
//  1. It never validates. Validation is `@webnubs/content-validate`, which runs
//     the widget-supplied schema through a validator that compiles nothing. A
//     second validation path in the editor would be a second answer to "is this
//     content valid", and the two would disagree the first time one of them
//     drifted.
//  2. It never resolves a URL to find a field. Every field type this package can
//     render is known before the form is drawn. Fetching a control definition
//     would make a schema — which is data that arrived with a widget — able to
//     name code to load, and code and content are separate privileges here.
//
// THE EXPORT LIST IS THREE PURE FUNCTIONS AND THE CONSTANTS THAT DESCRIBE WHAT
// THEY EMIT. Nothing here renders. Every module reachable from this barrel is
// testable under Node, imports no view framework, and holds no state beyond the
// adapter's cache — which is what lets the properties this package's security
// claims rest on be asserted in the fast test project against a fixture rather
// than in a browser against a screenshot.
//
// The three, and the boundary each one is:
//
//  - `adapt` turns a widget's form schema into the render tree. It is where "the
//    render library only lays out" and the expression-injection surface are both
//    closed, so a change to it is a security change.
//  - `createResolver` / `createResolvers` pick the string an author reads, in
//    three tiers, per key, from two stores that cannot see each other.
//  - `deriveNeedsAttention` decides whether an author may publish, by asking
//    whether a value is there rather than whether it is any good.
//
// The vocabulary constants are exported so the studio's component `library` and
// its error chrome can be built from the same closed sets the adapter dispatches
// on. A second list beside them would be the two-sources-of-truth arrangement
// `@webnubs/form-schema/vocabulary` exists to prevent, reintroduced one level down.

export { adapt } from './adapt/layout.js';
export {
  BUILTIN_COMPONENTS,
  COMPONENT_NAMES,
  CUSTOM_FIELD_COMPONENT,
  DIAGNOSTIC_COMPONENT,
  DIAGNOSTIC_REASONS,
  ELEMENT_TAGS,
  RAW,
} from './adapt/builtins.js';
export { createResolver, createResolvers } from './i18n/resolve.js';
export { deriveNeedsAttention } from './needs-attention.js';
export { fillDefaults } from './fill-defaults.js';
export { describeWidgetProblems } from './widget-check.js';

// Three more pure things, added when the chrome arrived. They stay on THIS barrel
// rather than on the component one because none of them renders anything and all
// three are testable under Node:
//
//  - `createFieldIds` is the collision-free control-identifier generator, and it is
//    the reason two fields with identical labels get distinct label targets. It is
//    exported because the custom-field adapter has to take its identifier
//    from the same generator as a built-in field, or the two kinds of field can
//    collide with each other.
//  - `fill` is named substitution into an already-resolved catalog string. Read its
//    header before reaching for it: it is deliberately not a message format.
//  - `CHROME_EN` is the studio's own English chrome catalog — the source text an
//    embedder overrides, and the answer to "where did that string come from".
//
// The single-file components are `@webnubs/studio-editor/components`, deliberately.
// See `src/components.js` for why the split is where it is.
export { createFieldIds, descriptionIdFor, errorIdFor } from './field-id.js';
export { fill } from './i18n/fill.js';
export { CHROME_EN } from './i18n/chrome-en.js';

// The studio's ONE call site into `@webnubs/content-validate`. It is on this barrel
// rather than the component one because it renders nothing and imports no view
// framework — and because an embedder wiring the validation seam wants it without
// wanting Vue. See its header for why a second call site is a second answer to "is
// this content valid".
//
// `fieldMessage` joins them because the answer to "what goes under this control" was
// being written out by every embedder instead — the same three-line absent-value
// policy in `apps/studio-harness/src/editor-seam.js` and in this package's own
// publish-gate test, each recording the duplication as a decision deferred. It is
// made here: the FORM's answer for an absence is the host's and belongs beside the
// studio's error templates, not restated wherever a seam is wired.
export { explainConfig, fieldMessage, validateField } from './validate-field.js';

// The migration chain, read into rows. On THIS barrel and not the component one,
// because deciding what a person is told about what happened to their document is a
// question about data: how many changes applied, which revisions the document moved
// between, whether a step declared itself lossy, and whether the endpoints were
// revisions at all. `MigrationNotice.vue` arranges the answer and decides none of it.
//
// It imports `@webnubs/migrate` nowhere. See the module's header for why a shared
// constant is the wrong protection against a sixth `kind` and what is used instead.
export { CHAIN_KINDS, HEADING_MODES, summariseChain } from './migration-chain.js';

// Moving focus to one field, including to a custom field that declines it. On THIS
// barrel rather than the component one: it imports no framework, reads no global at
// module scope, and is the studio's implementation of AUTHORING-023 — a requirement a
// consumer building an authoring surface in some other framework needs and should not
// have to take Vue to get. See the module's header for why the join is a pointer on a
// wrapper rather than an identifier on a custom element host.
export {
  CONTROL_SELECTOR,
  CUSTOM_FIELD_HOST_SELECTOR,
  FIELD_POINTER_ATTRIBUTE,
  FOCUS_OUTCOME,
  focusField,
} from './focus-field.js';

// The flattening affordance and the closed-set Markdown renderer. Both are pure and
// both belong here rather than on the component barrel: `markdown-preview.js` imports
// `vue`'s node constructor but defines no component, and a consumer wanting the
// affordance should not have to take the render library with it.
export { describeFlattening, flattenedTypes } from './flattening.js';

// The custom-field mount path. Three plain modules, on this barrel and not the component
// one, and the placement is the point rather than a filing decision.
//
// SCHEMA-02 asks for the ABSENCE of a path rather than a blocked one, and an absence is
// only checkable if the thing being checked is small enough to read. These three import
// no view framework and no address of any kind: `registry.js` holds the frozen
// install-time set, `mount.js` holds the membership test and the bounded wait, and
// `bindings.js` holds the shape of the property push. `test/no-remote-fields.test.js`
// walks them from source and asserts over what it collects. A consumer implementing the
// authoring surface in some other framework gets all three without taking Vue with them,
// which is the same argument the two-barrel split was made on and the same argument the
// protocol makes about a vanilla implementer.
export {
  createCustomFieldRegistry,
  CUSTOM_FIELD_TAGS_KEY,
  EMPTY_REGISTRY,
  isCustomElementName,
} from './custom-field/registry.js';
export {
  CUSTOM_FIELD_REASONS,
  CUSTOM_FIELD_STATUS,
  customFieldDiagnostic,
  DEFINITION_OUTCOME,
  DEFINITION_WAIT_MS,
  isCustomFieldDefined,
  resolveCustomField,
  whenCustomFieldDefined,
} from './custom-field/mount.js';
export {
  changedValue,
  customFieldBindings,
  FIELD_CHANGE_EVENT,
  FIELD_CHANGE_LISTENER,
  FORCE_PROPERTY,
  PUSHED_PROPERTIES,
  resolvePreferences,
} from './custom-field/bindings.js';

// The authoring channel's studio half: the closed one-member service set, and the host
// that grants it. Both are on this barrel because neither renders anything — the channel
// machinery underneath is `@webnubs/widget-base`'s and is transport-agnostic by
// construction, which is what lets the whole surface be asserted under Node.
export { AUTHORING_SERVICES, PICK_ASSET, PICK_OUTCOME } from './authoring/services.js';
// What a picker's asset comes to once only FORM-064's members are kept, or null.
export { pickedAsset } from './fields/asset-pick.js';
export { AUTHORING_DECLARATION, createAuthoringHost, readDeclaration } from './authoring/host.js';
export { contrastRatio } from './theme/contrast.js';
