// Which export of a widget's migrations entry holds its migration records.
//
// The one place this host decides it, shared by the author page's loadInputs (open.js) and the
// server-side runner the conformance adapters use (scripts/run-migrations.mjs), so the two can
// never read different bindings. It imports nothing, so node runs it exactly as the page does.
//
// The binding is `migrations`, as the reference studio reads it
// (apps/studio-harness/src/bundle-set.js). spec/protocol/13-migrations.md names no binding.

/**
 * The migration records a migrations entry exports.
 *
 * @param {object} module the imported migrations entry's namespace
 * @returns {unknown} its `migrations` export, exactly as exported
 */
export function recordsFrom(module) {
  return module?.migrations;
}
