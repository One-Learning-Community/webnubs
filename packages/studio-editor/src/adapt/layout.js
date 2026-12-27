// Form schema in, layout tree out. A data transformation, and a security boundary.
//
// THIS MODULE IMPORTS NO VIEW FRAMEWORK, AND THAT IS A REQUIREMENT RATHER THAN A
// TIDINESS PREFERENCE. It emits a plain tree of plain objects that a renderer
// walks later, which is what lets the whole of the conversion be tested under
// Node, in the project that runs in milliseconds, against a fixture rather than a
// browser. `test/no-plugin-nodes.test.js` walks this file's reachable module graph
// and asserts the claim from source text, so an import added here for convenience
// is a failing test rather than a slow erosion.
//
// A CHANGE TO THIS FILE IS A SECURITY CHANGE. Two properties are enforced here and
// nowhere else, and both are properties of what this function emits rather than of
// what any later code chooses to do with it.
//
// RULE 1 — NO WIDGET-SUPPLIED STRING REACHES AN EXPRESSION POSITION.
//
// The renderer is `FormKitSchema`, used as a layout engine with its plugin never
// installed (D-15/D-16, proven in a real browser by
// `test/formkit-layout-engine.test.js`). Its schema nodes have six positions that
// are compiled rather than displayed, and the list was read out of
// `@formkit/vue@2.1.2 dist/index.mjs` and `@formkit/core@2.1.2 dist/index.mjs`
// rather than out of documentation:
//
//   `if`            — `provider(compile(node.if))`
//   `then` / `else` — the conditional-attribute sugar, compiled the same way
//   `for`           — the iterator expression
//   `bind`          — an attribute object resolved through the same compiler
//   `children`      — when it is a string beginning with `$`
//   any `attrs` or `props` VALUE that is a string beginning with `$`
//
// The last one is the one that matters, because a properties position is usually
// described as inert and is not: `parseAttrs` calls `provider(compile(value))` for
// any string value beginning with `$` and longer than one character. A widget's
// `x-grout.label` reading `$__proto__` or `$config.token`, resolved through a
// catalog and dropped into `props`, would therefore be COMPILED AND EVALUATED
// inside the studio rather than displayed to an author. That is an
// expression-injection surface reached from a JSON file that arrived with a
// widget.
//
// The escape is the library's own and is the first branch of that same loop: a
// key beginning with `__raw__` has the prefix stripped and its value taken
// literally, with no compile step on any path.
//
// SO EVERY KEY THIS ADAPTER EMITS INTO AN `attrs` OR `props` OBJECT IS
// `__raw__`-PREFIXED, WITHOUT EXCEPTION — including the keys whose values are the
// studio's own literals and the keys whose values are booleans, which could not be
// compiled at all. The uniform rule is deliberate and is not tidiness either. A
// rule of the form "prefix the ones that could be compiled" requires every future
// editor to classify a value correctly, and the classification is wrong exactly
// when a value that used to be a studio constant starts being derived from the
// schema. A rule of the form "prefix everything" is checkable by a test that never
// has to know where a string came from, and `test/no-plugin-nodes.test.js` checks
// it that way.
//
// The adapter additionally emits no `if`, no `then`, no `else`, no `for` and no
// `bind` at all. Conditional display is not in this plan; when it arrives, the
// expression must be assembled from fragments written in this repository, and the
// test that asserts those keys are absent is what will force that conversation.
//
// RULE 2 — NODE KINDS COME FROM A CLOSED SET.
//
// An element node is emitted only with a tag from `ELEMENT_TAGS`. A component node
// is emitted only with a name from `BUILTIN_COMPONENTS` or the diagnostic
// component. Neither set contains anything derived from the schema, and the reason
// is in `builtins.js`: an unrecognised component name falls through to resolving a
// globally registered Vue component by name.
//
// THE ONE NODE KIND THAT IS NEVER EMITTED IS THE ONE WHOSE KEY BEGINS WITH THE
// LIBRARY'S OWN SIGIL. `$formkit` is desugared into `{$cmp: 'FormKit', props: …}`
// (`@formkit/core@2.1.2`, `sugar`), and `FormKit` is the wrapper component that
// only works once `app.use(plugin, defaultConfig())` has wired the library's
// input, rule, theme and validation packages into the render path. Emitting one
// node of that kind would therefore re-import the validation engine D-16 requires
// to be absent rather than disabled, and the studio would have two validators with
// two opinions — an author told their content is valid by one and a learner shown
// a failure by the other, which is the divergence SCHEMA-03 exists to prevent.
//
// This module imports `./builtins.js` and `../schema/read.js`.

import {
  ASSET_SRC_COMPONENT,
  BUILTIN_COMPONENTS,
  BUILTIN_FIELDS,
  DIAGNOSTIC_COMPONENT,
  DIAGNOSTIC_REASONS,
  ELEMENT_TAGS,
  RAW,
} from './builtins.js';
import { joinPointer, orderedFields, readOwn, resolveRef } from '../schema/read.js';

/** The stack element node's class. A studio literal; no schema reaches it. */
const STACK_CLASS = 'wn-form-stack';

/**
 * The context an author-visible string is resolved through.
 *
 * `resolve` is the widget FIELD catalog's resolver from `../i18n/resolve.js` —
 * never the studio chrome's, and the two are separate stores for the reason
 * FORM-039 and FORM-040 give. The default is the identity function, which is not a
 * placeholder: rendering the key itself is tier three of FORM-031, so an adapter
 * called with no catalogs at all behaves exactly as one called with two empty
 * ones. There is no configuration under which this file renders blank.
 *
 * @typedef {{resolve?: (key: string) => string}} AdaptContext
 */

/** @type {AdaptContext} The stand-in used when a caller passes no context. */
const DEFAULT_CONTEXT = Object.freeze({});

/**
 * schema → context → tree.
 *
 * MEMOISED ON IDENTITY RATHER THAN ON A HASH OF THE DOCUMENT. Hashing a schema
 * would mean walking it to decide whether to walk it, and a hash function over
 * authored JSON is a second thing to get wrong — key order, cycles, and every
 * value JSON can hold but a naive serialiser cannot. A studio holds one parsed
 * schema object per installed widget for the life of a session, so identity is
 * the cheap comparison that is also the correct one.
 *
 * THE CONTEXT IS PART OF THE KEY AND THAT IS NOT OPTIONAL. Resolved display text
 * is baked into the emitted tree, so a cache keyed on the schema alone would hand
 * a Welsh session the form a French one built. Both levels are weak, so neither a
 * schema nor a context is retained by the cache alone. A caller that constructs a
 * fresh context object per call simply never hits the cache, which is a
 * performance outcome and not a correctness one.
 *
 * @type {WeakMap<object, WeakMap<object, ReadonlyArray<object>>>}
 */
const MEMO = new WeakMap();

/**
 * Turn a widget's form schema into the tree the studio renders.
 *
 * The returned tree is deeply frozen. It is shared between every caller that
 * passes the same schema and context, so a consumer that mutated it would corrupt
 * the next caller's form rather than its own — the failure would appear somewhere
 * other than where it was caused, which is the kind this project spends effort
 * making impossible rather than debuggable.
 *
 * TOTAL. Every input produces a tree. A schema that is not an object, a `$ref`
 * that points at nothing, a field type outside the vocabulary and a subschema that
 * contains itself each produce a diagnostic node carrying the offending value
 * verbatim, and never a throw and never a silently empty form. A form that renders
 * nothing tells an author their widget is broken in some way; a form that renders
 * a named diagnostic tells the person who packaged the widget which line to fix.
 *
 * @param {unknown} formSchema The widget's `form-schema.json`, parsed.
 * @param {AdaptContext} [context]
 * @returns {ReadonlyArray<object>} The layout tree: one element node whose
 *   children are the form's fields.
 */
export function adapt(formSchema, context) {
  const key = context ?? DEFAULT_CONTEXT;

  const memoable = formSchema !== null && typeof formSchema === 'object';
  if (memoable) {
    const cached = MEMO.get(/** @type {object} */ (formSchema))?.get(key);
    if (cached !== undefined) return cached;
  }

  const tree = deepFreeze(build(formSchema, key));

  if (memoable) {
    const byContext = MEMO.get(/** @type {object} */ (formSchema)) ?? new WeakMap();
    byContext.set(key, tree);
    MEMO.set(/** @type {object} */ (formSchema), byContext);
  }

  return tree;
}

/**
 * @param {unknown} formSchema
 * @param {AdaptContext} context
 * @returns {object[]}
 */
function build(formSchema, context) {
  const resolve = typeof context.resolve === 'function' ? context.resolve : (key) => key;
  const root = resolveRef(formSchema, formSchema);

  const children =
    root === undefined
      ? [diagnostic('', DIAGNOSTIC_REASONS.notASubschema, describeType(formSchema))]
      : root.kind === 'schema'
        ? fieldNodes(root.schema, formSchema, '', { resolve, onPath: new Set([root.schema]) })
        : [diagnostic('', reasonFor(root.kind), root.ref)];

  return [
    {
      $el: ELEMENT_TAGS[0],
      attrs: { [`${RAW}class`]: STACK_CLASS },
      children,
    },
  ];
}

/**
 * The state carried down the walk.
 *
 * `onPath` holds the schema objects between the root and the current node, so a
 * subschema that contains itself is reported once rather than recursed forever. A
 * form schema is authored data and may be cyclic; a walk that hung on one would
 * take the studio with it.
 *
 * @typedef {{resolve: (key: string) => string, onPath: Set<object>}} WalkState
 */

/**
 * Every field of one object subschema, in presentation order.
 *
 * @param {unknown} objectSchema An already-resolved object subschema.
 * @param {unknown} root
 * @param {string} pointer The config pointer of `objectSchema`, within its frame.
 * @param {WalkState} state
 * @returns {object[]}
 */
function fieldNodes(objectSchema, root, pointer, state) {
  return orderedFields(objectSchema).map(({ key, subschema, required }) =>
    fieldNode(subschema, root, joinPointer(pointer, key), key, required, state),
  );
}

/**
 * One field.
 *
 * @param {unknown} subschema
 * @param {unknown} root
 * @param {string} pointer
 * @param {string} propertyKey The name the schema declared this field under.
 * @param {boolean} required
 * @param {WalkState} state
 * @returns {object}
 */
function fieldNode(subschema, root, pointer, propertyKey, required, state) {
  const verdict = resolveRef(subschema, root);
  if (verdict === undefined) {
    return diagnostic(pointer, DIAGNOSTIC_REASONS.notASubschema, propertyKey);
  }
  if (verdict.kind !== 'schema') {
    return diagnostic(pointer, reasonFor(verdict.kind), verdict.ref);
  }

  const schema = verdict.schema;
  if (state.onPath.has(schema)) {
    return diagnostic(pointer, DIAGNOSTIC_REASONS.recursive, propertyKey);
  }

  const annotation = readOwn(schema, 'x-grout');
  const field = readOwn(annotation, 'field');

  // FORM-010 makes the annotation mandatory on any subschema that renders as a
  // field, and the install gate refuses a schema without one. Content reaches a
  // studio by routes that never passed that gate — imported, migrated, or written
  // by hand — so the case is reachable and is reported rather than skipped. A
  // field silently omitted from a form is a value an author cannot supply and
  // cannot see is missing.
  if (typeof field !== 'string') {
    return diagnostic(pointer, DIAGNOSTIC_REASONS.missingFieldType, propertyKey);
  }

  /*
   * The field name is validated against the closed set BEFORE it is used to index
   * the component map. The ordering is the security property rather than a
   * stylistic preference: `x-grout.field` is data that arrived inside the
   * widget's own JSON, and a string like `constructor` or `__proto__` used as an
   * index resolves to something callable on almost any object. Checking first
   * means such a string never reaches an index operation at all. The map is
   * additionally given a null prototype in `builtins.js`, so even an indexing
   * mistake could not reach an inherited member — but that is defence in depth,
   * and this ordering is the guarantee. This reproduces
   * `packages/widget-base/src/grant.js`, which is the repository's canonical
   * statement of the pattern.
   */
  if (!BUILTIN_FIELDS.has(field)) {
    return diagnostic(pointer, DIAGNOSTIC_REASONS.unknownFieldType, field);
  }

  // Only now, with `field` proven to be one of twelve literal strings, is it used
  // as an index.
  const component = BUILTIN_COMPONENTS[field];
  const props = fieldProps(schema, annotation, field, pointer, propertyKey, required, state);

  if (field === 'group') {
    state.onPath.add(schema);
    const children = fieldNodes(schema, root, pointer, state);
    state.onPath.delete(schema);
    return { $cmp: component, props, children };
  }

  if (field === 'asset-ref') {
    // An asset is drawn as a block: its address with the button that picks one, then whichever
    // details the widget declared (FORM-064), each by the control its own field type gets. The
    // address is the one member drawn differently, because choosing a file fills in the whole
    // block; it is told which members the block has, so it keeps only those from a pick.
    state.onPath.add(schema);
    const members = orderedFields(schema).map(({ key }) => key);
    const children = orderedFields(schema).map(({ key, subschema: member, required: needed }) => {
      const node = fieldNode(member, root, joinPointer(pointer, key), key, needed, state);
      if (key !== 'src' || node.$cmp !== BUILTIN_COMPONENTS.url) return node;
      const picking = { ...node.props, [`${RAW}members`]: members };
      // A track is cut down the same way, to the members one track declares.
      const track = resolveRef(
        readOwn(readOwn(readOwn(schema, 'properties'), 'tracks'), 'items'),
        root,
      );
      if (track !== undefined && track.kind === 'schema') {
        picking[`${RAW}trackMembers`] = orderedFields(track.schema).map(({ key: name }) => name);
      }
      if (props[`${RAW}accept`] !== undefined) picking[`${RAW}accept`] = props[`${RAW}accept`];
      return { $cmp: ASSET_SRC_COMPONENT, props: picking };
    });
    state.onPath.delete(schema);
    return { $cmp: component, props, children };
  }

  if (field === 'repeat') {
    state.onPath.add(schema);
    // THE ITEM SUBTREE IS A TEMPLATE AND ITS POINTERS RESTART AT THE ITEM. The
    // adapter is a function of the schema alone and has never seen a config, so it
    // cannot know how many items exist; it emits the item's fields once and the
    // repeat component instantiates them per item. Every pointer inside is
    // therefore relative to one item, and the component composes the absolute one
    // by inserting the index. Stated here because a reader who assumed absolute
    // pointers would read `/term` and look for a top-level field.
    const items = resolveRef(readOwn(schema, 'items'), root);
    const children =
      items === undefined
        ? [diagnostic(pointer, DIAGNOSTIC_REASONS.repeatWithoutItems, propertyKey)]
        : items.kind === 'schema'
          ? fieldNodes(items.schema, root, '', state)
          : [diagnostic(pointer, reasonFor(items.kind), items.ref)];
    state.onPath.delete(schema);
    if (items !== undefined && items.kind === 'schema') {
      const shape = itemShape(items.schema, root);
      props[`${RAW}itemLayout`] = shape.itemLayout;
      props[`${RAW}titlePointer`] = shape.titlePointer;
      props[`${RAW}titleMarkdown`] = shape.titleMarkdown;
      if (shape.titleSlotPointer !== '') props[`${RAW}titleSlotPointer`] = shape.titleSlotPointer;
    }
    return { $cmp: component, props, children };
  }

  return { $cmp: component, props };
}

/**
 * The properties of one field node.
 *
 * EVERY KEY IS `RAW`-PREFIXED. See this file's header for why the rule is uniform
 * rather than applied to the values that need it.
 *
 * @param {object} schema
 * @param {unknown} annotation
 * @param {string} field A proven member of the vocabulary.
 * @param {string} pointer
 * @param {string} propertyKey
 * @param {boolean} required
 * @param {WalkState} state
 * @returns {Record<string, unknown>}
 */
function fieldProps(schema, annotation, field, pointer, propertyKey, required, state) {
  const labelKey = readOwn(annotation, 'label');
  const descriptionKey = readOwn(annotation, 'description');

  // FORM-008 requires the label annotation and the install gate refuses a schema
  // without one, so a field arriving here without it is off-gate content. The
  // property key is then the only name in the document that identifies the field,
  // and it is displayed — the same "loud, never blank" rule FORM-034 applies to an
  // unresolved catalog key, one level up. `labelKey` is carried as `null` so the
  // chrome can tell a resolved key from this fallback rather than having to guess.
  const hasLabelKey = typeof labelKey === 'string';

  /** @type {Record<string, unknown>} */
  const props = {
    [`${RAW}pointer`]: pointer,
    [`${RAW}idPart`]: idPart(pointer),
    [`${RAW}field`]: field,
    [`${RAW}required`]: required,
    [`${RAW}labelKey`]: hasLabelKey ? labelKey : null,
    [`${RAW}label`]: state.resolve(hasLabelKey ? labelKey : propertyKey),
  };

  if (typeof descriptionKey === 'string') {
    props[`${RAW}descriptionKey`] = descriptionKey;
    props[`${RAW}description`] = state.resolve(descriptionKey);
  }

  // What an `asset-ref` field accepts (FORM-053): a hint for the embedder's picker, never a check.
  // Only a list of strings on an `asset-ref` field is carried, copied for the same reason an `enum`'s
  // options are; anything else is off-gate content and is left out rather than guessed at.
  const accept = readOwn(annotation, 'accept');
  if (
    (field === 'asset-ref' || field === 'slot') &&
    Array.isArray(accept) &&
    accept.every((entry) => typeof entry === 'string')
  ) {
    props[`${RAW}accept`] = [...accept];
  }

  // Recommended (FORM-061): only an explicit `true`, and never on a required field, which already
  // says more. Advice for the author, never a check (FORM-062).
  if (readOwn(annotation, 'recommended') === true && !required) props[`${RAW}recommended`] = true;

  // Whether a slot field admits a container (FORM-057). Only an explicit `false` keeps one out.
  if (field === 'slot') props[`${RAW}containers`] = readOwn(annotation, 'containers') !== false;

  // The item property a repeat is kept in order of (FORM-059), carried when it is a string.
  const sortBy = readOwn(annotation, 'sortBy');
  if (field === 'repeat' && typeof sortBy === 'string' && sortBy !== '')
    props[`${RAW}sortBy`] = sortBy;

  // The legal values of an `enum` field, carried verbatim.
  //
  // A GAP RECORDED RATHER THAN WORKED AROUND: the presentation vocabulary defines
  // no annotation for a per-option label, so an option is displayed as its own
  // value. Inventing one here would be inventing vocabulary, which FORM-007
  // forbids for exactly the reason that a host that invents it renders a form no
  // other host renders the same way. Adding one is a specification minor.
  //
  // COPIED, NOT REFERENCED. The emitted tree is deeply frozen, and freezing an
  // array borrowed from the caller's schema would freeze part of the caller's
  // schema — an observable side effect of a function documented as a pure
  // transformation, and one that surfaces far away as an assignment that silently
  // does nothing. `@webnubs/content-validate` learned the neighbouring lesson from
  // the other direction: its validator dereferences by MUTATING the schema, so a
  // frozen one throws.
  if (field === 'enum') {
    const values = readOwn(schema, 'enum');
    if (Array.isArray(values)) props[`${RAW}enum`] = [...values];
  }

  // The custom element a `custom` field hosts, carried verbatim and RESOLVED BY
  // NOBODY HERE. This adapter performs no lookup, no fetch and no dynamic import;
  // the slot component tests the tag against the frozen set the install verifier
  // built and renders the error state naming the tag when it is absent. That is
  // SCHEMA-02's "absence of a path" rather than a blocked one.
  if (field === 'custom') {
    const element = readOwn(annotation, 'element');
    props[`${RAW}element`] = typeof element === 'string' ? element : null;
  }

  return props;
}

/** Field types whose presence alone makes an item too big to edit inline. */
const BIG_FIELDS = new Set(['markdown', 'asset-ref', 'repeat', 'slot']);

/** More fields than this and an item gets the list layout. */
const COMPACT_LIMIT = 3;

/**
 * How a repeat's items are laid out, and which field titles an item's row.
 *
 * `list` shows a numbered list of items and one item's form; `compact` puts each item
 * on one row. An item is big, and listed, when it holds a multi-line field (`markdown`,
 * `asset-ref`, a nested `repeat`) or more than three fields. A group is looked inside
 * and counts its children rather than itself, because a group of three strings is
 * three things an author fills in, not one.
 *
 * The title is the first top-level `markdown-inline` field, else the first `string`.
 * Markdown-inline wins because widgets commonly put a string `id` ahead of the text
 * an author would recognise an item by, and guessing from a property name would be
 * a rule no widget author could find written down.
 *
 * @param {object} itemSchema The resolved item object schema.
 * @param {unknown} root The form schema, for `$ref` resolution.
 * @returns {{itemLayout: 'list' | 'compact', titlePointer: string, titleMarkdown: boolean, titleSlotPointer: string}}
 */
function itemShape(itemSchema, root) {
  let count = 0;
  let big = false;
  const seen = new Set();

  /** @param {object} objectSchema */
  const visit = (objectSchema) => {
    if (seen.has(objectSchema)) return;
    seen.add(objectSchema);
    for (const { subschema } of orderedFields(objectSchema)) {
      const verdict = resolveRef(subschema, root);
      if (verdict === undefined || verdict.kind !== 'schema') continue;
      const field = readOwn(readOwn(verdict.schema, 'x-grout'), 'field');
      if (field === 'group') {
        visit(verdict.schema);
        continue;
      }
      count += 1;
      if (BIG_FIELDS.has(field)) big = true;
    }
  };
  visit(itemSchema);

  let markdownTitle = '';
  let stringTitle = '';
  let slotTitle = '';
  for (const { key, subschema } of orderedFields(itemSchema)) {
    const verdict = resolveRef(subschema, root);
    if (verdict === undefined || verdict.kind !== 'schema') continue;
    const field = readOwn(readOwn(verdict.schema, 'x-grout'), 'field');
    if (field === 'markdown-inline' && markdownTitle === '') markdownTitle = joinPointer('', key);
    if (field === 'string' && stringTitle === '') stringTitle = joinPointer('', key);
    if (field === 'slot' && slotTitle === '') slotTitle = joinPointer('', key);
  }

  return {
    itemLayout: big || count > COMPACT_LIMIT ? 'list' : 'compact',
    titlePointer: markdownTitle !== '' ? markdownTitle : stringTitle,
    titleMarkdown: markdownTitle !== '',
    // An item that places a child is named by that child's label, which the entry holds.
    titleSlotPointer: slotTitle,
  };
}

/**
 * A diagnostic in place of a field the adapter could not build.
 *
 * Shared Pattern D: the offending value passes through UNREPAIRED, so the copy the
 * studio renders can name the artefact exactly as it appears in the file somebody
 * has to fix — and it carries no stack and no internal path, because what reaches
 * the studio's error chrome is a structured record of protocol facts rather than
 * an `Error`.
 *
 * `offending` is always a STRING, and the constraint is load-bearing rather than a
 * convention. The tree is deeply frozen, so carrying a value lifted out of the
 * caller's schema would freeze part of the caller's schema; and the one case where
 * the offending thing is not a string — a root that is not an object at all — has
 * nothing useful to carry verbatim anyway, so it carries its JSON type instead.
 *
 * @param {string} pointer
 * @param {string} reason A member of `DIAGNOSTIC_REASONS`.
 * @param {string} offending
 * @returns {object}
 */
function diagnostic(pointer, reason, offending) {
  return {
    $cmp: DIAGNOSTIC_COMPONENT,
    props: {
      [`${RAW}pointer`]: pointer,
      [`${RAW}reason`]: reason,
      [`${RAW}offending`]: offending,
    },
  };
}

/**
 * @param {'unresolvable' | 'circular'} kind
 * @returns {string}
 */
function reasonFor(kind) {
  return kind === 'circular' ? DIAGNOSTIC_REASONS.circularRef : DIAGNOSTIC_REASONS.unresolvableRef;
}

/**
 * The JSON type name of a value, for the one diagnostic whose offender is not a
 * string. `null` and an array are named as themselves rather than as `object`,
 * because "the root of your form schema is an array" is the sentence that ends the
 * investigation and "the root is an object" is the sentence that starts a longer
 * one.
 *
 * @param {unknown} value
 * @returns {string}
 */
function describeType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

/**
 * A stable, DOM-safe fragment derived from a pointer.
 *
 * NOT AN ID. The final `id` is composed by the component, because the adapter
 * cannot know two of the three things it takes: the per-form prefix that keeps two
 * widgets on one page from colliding, and — inside a repeatable group — the item
 * index, which does not exist at the moment this template is built. A counter here
 * would produce an id that is unique in the emitted tree and duplicated on screen
 * the moment a group has two items, which breaks the `<label for>` association
 * UI-SPEC Path 1 depends on, silently, for assistive technology only.
 *
 * @param {string} pointer
 * @returns {string}
 */
function idPart(pointer) {
  return pointer.replaceAll(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+/, '');
}

/**
 * Freeze a tree of plain objects and arrays.
 *
 * Depth-first and cycle-free by construction: everything here was built by this
 * file out of literals and values read from the schema, and the only values read
 * from the schema are strings, booleans, and the `enum` array — none of which can
 * carry a cycle back into the tree.
 *
 * @template T
 * @param {T} value
 * @returns {T}
 */
function deepFreeze(value) {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const entry of Object.values(value)) deepFreeze(entry);
  return value;
}
