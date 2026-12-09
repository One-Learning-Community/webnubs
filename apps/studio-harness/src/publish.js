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
// This module imports `@webnubs/studio-editor` and nothing else.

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
  const needsAttention = deriveNeedsAttention(config, formSchema);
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
