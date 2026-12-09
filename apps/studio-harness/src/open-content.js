// The open path, and the only module in this application that calls the runner.
//
// THE TIER, PLAINLY. Migration is an AUTHORING-path concern. MIGRATE-033 puts the chain
// on the path that opens content for editing; MIGRATE-034 forbids it on the render path,
// and MIGRATE-009 and MIGRATE-011 put a widget's records on an entry point a host's
// render path never resolves at all. So this module is where `@webnubs/migrate` is
// imported and there is no second place — `test/open-and-publish.test.js` walks this
// application's source and asserts the specifier appears in exactly one file, because a
// boundary nobody can check is a boundary that has already moved.
//
// THE RUNNER COMPLETES AS PART OF OPEN. It is called here, before the editor is handed
// anything, so the notice appears WITH the form rather than arriving after it. UI-SPEC
// E4's loading row says so from the other direction: the notice has no loading state of
// its own, and there is nothing to give it one.
//
// AND IT NEVER THROWS, WHICH IS WHY THERE IS NO `try` AROUND IT. MIGRATE-017 makes the
// runner total for every input, including a vendor transform that raises: a `{config,
// warnings}` object comes back or the specification is broken. A guard here would be a
// guard against a case that cannot occur, and it would make a reader think one could.
//
// This module imports `@webnubs/migrate` and nothing else.

import { run } from '@webnubs/migrate';

/**
 * @typedef {Readonly<{
 *   config: unknown,
 *   warnings: ReadonlyArray<object>,
 *   declaredVersion: unknown,
 *   targetVersion: unknown,
 * }>} OpenResult
 */

/**
 * Open one widget entry's content for editing.
 *
 * THE TWO ENDPOINTS ARE READ FROM THE TWO DOCUMENTS THAT OWN THEM, and neither is
 * carried anywhere else. MIGRATE-013 makes the declared revision the ENTRY's
 * `configVersion` (ENVELOPE-029) and MIGRATE-014 makes the target the SCHEMA's
 * (FORM-004). A harness that recorded either in a third place would have a third thing
 * that can drift, and the whole point of the pair is that one says what the stored
 * content claims and the other says what the installed widget understands.
 *
 * @param {object} entry One `widgets[]` entry of a content envelope.
 * @param {object} bundle The resolved widget bundle: `{formSchema, migrations}`.
 * @returns {OpenResult} The config to edit and the chain to report. Frozen; the config
 *   is not, because freezing a value the caller is about to edit would be a mutation of
 *   somebody else's document.
 */
export function openContent(entry, bundle) {
  const declaredVersion = entry?.configVersion;
  const targetVersion = bundle?.formSchema?.configVersion;

  const { config, warnings } = run(
    bundle?.migrations,
    entry?.config,
    declaredVersion,
    targetVersion,
  );

  return Object.freeze({ config, warnings, declaredVersion, targetVersion });
}
