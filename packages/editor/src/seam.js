// What to say about one field's value, and what to say about a field with no value.
//
// THE STUDIO HAS EXACTLY ONE CALL SITE INTO THE VALIDATOR AND THIS IS NOT A SECOND ONE.
// `@webnubs/studio-editor`'s `validateField` is that call site — it fixes the dialect
// and the error mode where nothing can forget them, and FORM-026 rests on the studio
// and the viewer running the same bytes. This module calls it. It does not construct a
// verdict, filter one, or decide that a value is acceptable.
//
// WHAT AN ABSENT VALUE MEANS IS THE HOST'S DECISION RATHER THAN THE VALIDATOR'S, AND
// THE STUDIO NOW SHIPS THAT DECISION. It used to be six lines written out here and six
// more in `packages/studio-editor/test/publish-gate.test.js`, each file recording the
// duplication as a decision deferred to a later plan. The later plan promoted it:
// `fieldMessage` is the policy, it lives beside the studio's error templates, and this
// file consumes it. What is left here is the part that is genuinely this application's
// — resolving a JSON Pointer against the schema of the revision the chain converged on,
// and asking the PARENT whether the property is required.
//
// WHY THAT SPLIT IS WHERE IT IS. Pointer resolution differs between embedders and the
// policy does not. A builder that took a schema and a pointer would be a schema
// resolver with a message on the end, and the next embedder — one holding a flat map of
// fields, say — would have to manufacture a schema shape to call it.
//
// This module imports `@webnubs/studio-editor` and nothing else.

import { fieldMessage } from '@webnubs/studio-editor';

/**
 * Build the validation seam for one form schema.
 *
 * @param {object} formSchema The schema of the revision the chain converged on.
 * @param {(key: string) => string} resolveLabel The widget FIELD catalog resolver, so a
 *   message names the field the way the form does. The widget's store and the studio's
 *   are never merged (FORM-039).
 * @param {unknown} [metadata] The envelope's `metadata` block, carried because the
 *   asset-reference constraint joins against `metadata.assets[].source` and reports a
 *   false absence without it.
 * @returns {(pointer: string, value: unknown) => string | null}
 */
export function createSeam(formSchema, resolveLabel, metadata) {
  return function verdict(pointer, value) {
    const subschema = subschemaAt(formSchema, pointer);
    if (subschema === undefined) return null;

    return fieldMessage(subschema, value, {
      required: isRequired(formSchema, pointer),
      resolveLabel,
      fallbackLabel: pointer,
      metadata,
      assetSrc: isAssetSrc(formSchema, pointer),
    });
  };
}

/**
 * Resolve a JSON Pointer to the subschema describing the value at it.
 *
 * INTERNAL REFERENCES ARE FOLLOWED, because a widget describing one repeated item once
 * and pointing at it is the ordinary shape rather than an exotic one — the fixture
 * widget's own schema does not use one, and `packages/studio-editor`'s does, and a
 * resolver that handled only the first would work here and fail on the next widget.
 * Only same-document `$ref` is followed: an external one is an address, and this
 * application resolves none.
 *
 * @param {object} formSchema
 * @param {string} pointer
 * @returns {unknown}
 */
function subschemaAt(formSchema, pointer) {
  // The empty pointer is the whole document (RFC 6901), and it is the parent every
  // top-level field's `required` test asks about.
  if (pointer === '') return formSchema;

  let current = formSchema;
  for (const token of pointer.slice(1).split('/')) {
    current = deref(formSchema, current);
    const key = token.replaceAll('~1', '/').replaceAll('~0', '~');
    // `items` is indexed by a literal and stays a plain read. The PROPERTIES step is
    // indexed by a token that arrived inside authored data, so it goes through
    // `readOwn`.
    current = /^\d+$/.test(key) ? current?.items : readOwn(readOwn(current, 'properties'), key);
  }
  return deref(formSchema, current);
}

/**
 * Read an own **data** property, without invoking anything and without reaching
 * through the prototype chain.
 *
 * `packages/studio-editor/src/schema/read.js` is the original and carries the full
 * argument; this is a local copy because that helper is not on the package barrel and
 * this module imports `@webnubs/studio-editor` and nothing else.
 *
 * The concrete hazard, and why it matters more here than in most files: an author's
 * edit map supplies the pointer, so a token of `constructor` resolves
 * `properties.constructor` to a function on the prototype chain, and a `$ref` of
 * `#/$defs/toString` resolves to another. Both then get read as though they were
 * subschemas. AND THIS FILE IS THE REFERENCE EMBEDDING — it is what an implementer
 * copies to wire their own seam, so a bare index here propagates into every embedding
 * built from it, which is a larger blast radius than this application's own.
 *
 * `'value' in descriptor` is what rejects an accessor: a schema carrying a getter is
 * not JSON, and reading it would run widget-supplied code inside a resolver whose
 * whole premise is that it does not.
 *
 * @param {unknown} source
 * @param {string} key
 * @returns {unknown} The value, or `undefined` when the property is absent, is
 *   inherited, or is an accessor.
 */
function readOwn(source, key) {
  if (source === null || typeof source !== 'object') return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  if (descriptor === undefined || !('value' in descriptor)) return undefined;
  return descriptor.value;
}

/**
 * Follow one same-document `$ref`.
 *
 * @param {object} formSchema
 * @param {unknown} subschema
 * @returns {unknown}
 */
function deref(formSchema, subschema) {
  const ref = subschema?.$ref;
  if (typeof ref !== 'string' || !ref.startsWith('#/$defs/')) return subschema;
  // The same-document restriction is unchanged. The `$defs` lookup goes through
  // `readOwn` because the key is a fragment of an author-visible `$ref` string.
  return readOwn(readOwn(formSchema, '$defs'), ref.slice('#/$defs/'.length));
}

/**
 * Whether the subschema that CONTAINS a pointer declares it required.
 *
 * Asked of the parent rather than of the field, because "required" is a statement a
 * schema makes about its own properties — MIGRATE-040's first condition, and the reason
 * a field cannot answer it about itself.
 *
 * @param {object} formSchema
 * @param {string} pointer
 * @returns {boolean}
 */
/** Whether a pointer names the `src` of an `asset-ref` field (FORM-064). */
function isAssetSrc(formSchema, pointer) {
  if (!pointer.endsWith('/src')) return false;
  const parent = subschemaAt(formSchema, pointer.slice(0, -'/src'.length));
  return readOwn(readOwn(parent, 'x-grout'), 'field') === 'asset-ref';
}

function isRequired(formSchema, pointer) {
  const slash = pointer.lastIndexOf('/');
  const parent = subschemaAt(formSchema, pointer.slice(0, slash));
  const key = pointer
    .slice(slash + 1)
    .replaceAll('~1', '/')
    .replaceAll('~0', '~');
  return Array.isArray(parent?.required) && parent.required.includes(key);
}
