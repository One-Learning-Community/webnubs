// Which export of a widget's migrations entry holds its migration records.
//
// The one place the editor decides it, shared by loadInputs (open.js) and any host that upgrades
// settings on a server through this package's `open` entry (grout-host's run-migrations.mjs), so
// the two can never read different bindings. It imports nothing, so node runs it as a page does.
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
