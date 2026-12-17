// The publish path, and the transaction the render-time refusal depends on.
//
// THE CONFIG AND THE ENTRY'S CONFIG REVISION ARE WRITTEN IN ONE OPERATION, AND THAT IS
// THE WHOLE REASON THIS FILE IS NOT THREE LINES IN A COMPONENT. ENVELOPE-029 makes
// `widgets[].configVersion` the revision the entry's `config` was authored against, and
// MIGRATE-013 and MIGRATE-014 make it one end of the comparison that decides which
// vendor transforms run next time. Write the config without the revision and the stored
// document claims to be at a revision it is no longer at: the next open resolves a chain
// that has already been applied, and applies it again. Write the revision without the
// config and the opposite. Both are silent, both are discovered later, and both put a
// learner in front of content nobody can explain.
//
// So the two move together, on ONE returned object, and `test/open-and-publish.test.js`
// asserts both members of that one object rather than asserting each separately —
// because two assertions about two objects are exactly what a transaction that had come
// apart would still satisfy.
//
// THE GATE RUNS FIRST AND A REFUSAL WRITES NOTHING AT ALL. MIGRATE-044 refuses to
// publish while any field needs attention. Not "writes an unchanged envelope", not
// "writes and marks it draft": nothing. A partial write on the refusal path is the
// mechanism by which a gate becomes advisory.
//
// AND IT NEVER FILLS ANYTHING IN. There is no branch below that supplies, guesses or
// substitutes a value for an unset field, and there must not be one. MIGRATE-040's
// rationale: a plausible default is a wrong answer nobody reviews, published under an
// author's name.
//
// THIS MODULE DOES NOT IMPORT `@webnubs/migrate`. The runner belongs to the open path
// (`./open-content.js`) and running it again on the way out would apply a chain to a
// config that has already been through it.
//
// AND THE SETTINGS MUST BE VALID, NOT ONLY PRESENT. FORM-055 makes accepting content the
// point where settings validity is decided, because no widget checks it again on the
// learner's page. A field that is filled in with a value its schema refuses is not a hole,
// so the needs-attention gate alone would publish it. A missing required field is refused even
// when it has a default: MIGRATE-040 keeps it off the needs-attention list, but a JSON Schema
// `default` does not satisfy `required`, and the server's check refuses it (FORM-026).
//
// This module imports `@webnubs/studio-editor` and `@webnubs/content-validate`, nothing else.

import { validate } from '@webnubs/content-validate';
import { deriveNeedsAttention } from '@webnubs/studio-editor';

/**
 * @typedef {Readonly<{
 *   published: boolean,
 *   envelope: object | null,
 *   needsAttention: ReadonlyArray<object>,
 * }>} PublishResult
 *
 * `envelope` is `null` on a refusal — not the envelope that arrived, and not a copy of
 * it. Returning the old one would make "nothing was written" a claim a caller has to
 * check rather than a value they can see.
 */

/**
 * Publish one widget entry's edited config.
 *
 * @param {object} envelope The content envelope as stored.
 * @param {string} widgetId Which entry of `widgets` is being published.
 * @param {unknown} config The edited config, materialised from the editor.
 * @param {object} formSchema The form schema of the revision the chain converged on.
 * @returns {PublishResult} Frozen.
 */
export function publishContent(envelope, widgetId, config, formSchema) {
  const holes = deriveNeedsAttention(config, formSchema);
  const needsAttention = Object.freeze([...holes, ...invalidSettings(config, formSchema, holes)]);
  if (needsAttention.length > 0) {
    return Object.freeze({ published: false, envelope: null, needsAttention });
  }

  const targetVersion = formSchema?.configVersion;

  return Object.freeze({
    published: true,
    envelope: {
      ...envelope,
      widgets: (envelope?.widgets ?? []).map((entry) =>
        entry?.widgetId === widgetId
          ? // ONE OBJECT LITERAL, BOTH MEMBERS. Written this way rather than as two
            // assignments so that the guarantee is a property of the expression: there
            // is no intermediate state in which one has been written and the other has
            // not, and no later edit can introduce one without deleting a line that
            // says why it is here.
            { ...entry, config, configVersion: targetVersion }
          : entry,
      ),
    },
    needsAttention: Object.freeze([]),
  });
}

/** Keywords that only summarise a failure found deeper down, at the container's pointer. */
const SUMMARY_KEYWORDS = new Set(['properties', 'items', 'prefixItems', 'additionalProperties']);

/**
 * The settings the form schema refuses, one entry per deepest failing pointer (FORM-055).
 *
 * The validator reports a failure at every level it passed through on the way down, so the
 * summary keywords are dropped, and a pointer is dropped when a deeper one under it remains,
 * counting the needs-attention derivation's own:
 * the author is sent to the field that is wrong, not to the group that contains it. A
 * `required` error is placed at the missing property, and a pointer the needs-attention
 * derivation already named is left to it.
 *
 * @param {unknown} config
 * @param {object} formSchema
 * @param {ReadonlyArray<{pointer: string}>} holes
 * @returns {Array<Readonly<{pointer: string, message: string}>>}
 */
function invalidSettings(config, formSchema, holes) {
  const named = new Set(holes.map((entry) => entry.pointer));
  const first = new Map();
  for (const error of validate(config, formSchema).errors ?? []) {
    if (SUMMARY_KEYWORDS.has(error.keyword)) continue;
    const pointer = error.keyword === 'required' ? missingPointer(error) : error.instancePath;
    if (!first.has(pointer)) first.set(pointer, error.message);
  }
  const pointers = [...first.keys()].filter((pointer) => !named.has(pointer));
  const everyPointer = [...named, ...pointers];
  return pointers
    .filter((pointer) => !everyPointer.some((other) => other.startsWith(`${pointer}/`)))
    .map((pointer) => Object.freeze({ pointer, message: first.get(pointer) }));
}

/**
 * Where a `required` error's missing property would be. The validator reports it at the object
 * that lacks it and names the property in its message (`@cfworker/json-schema`, pinned); when
 * no name can be read, the object's own pointer is used.
 *
 * @param {{instancePath: string, message: string}} error
 * @returns {string}
 */
function missingPointer(error) {
  const name = /required property "([^"]*)"/.exec(error.message)?.[1];
  if (name === undefined) return error.instancePath;
  return `${error.instancePath}/${name.replaceAll('~', '~0').replaceAll('/', '~1')}`;
}
