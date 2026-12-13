// The open path, and the only module in this package that names the migration runner's
// package. The runner belongs to the authoring path alone (MIGRATE-033/034);
// test/one-module.test.js holds this file to being its only mention, comments included.
//
// loadInputs() fetches the installed module's authoring files from the digest-bearing URLs the
// server put in the page data. openEntry() runs the chain from the entry's declared
// configVersion to the installed schema's (MIGRATE-013/014) and returns the migrated config and
// the applied chain, which the studio's MigrationNotice reports (MIGRATE-046).

import { run } from '@webnubs/migrate';

import { recordsFrom } from './records.js';

/**
 * @param {Response} response
 * @param {string} what
 * @returns {Promise<unknown>}
 */
async function json(response, what) {
  if (!response.ok) throw new Error(`the ${what} could not be loaded (HTTP ${response.status})`);
  return response.json();
}

/**
 * Load the form schema, the active-locale catalog and the migrations entry.
 *
 * The catalog is `{}` when the module installed none for the active locale: no other locale is
 * substituted (FORM-033), and the studio's resolver then renders each key verbatim (FORM-031).
 * The migrations entry is an ES module imported from a SAME-ORIGIN, digest-bearing URL, which
 * `script-src 'self'` admits; a URL from any other origin is refused. With none installed the
 * chain is empty, which MIGRATE-028 reports as nothing to do.
 *
 * @param {{formSchema: string, catalog: string | null, migrations: string | null}} files
 * @returns {Promise<{formSchema: object, migrations: unknown[], catalog: object}>}
 */
export async function loadInputs(files) {
  const init = { credentials: 'same-origin', headers: { Accept: 'application/json' } };

  const [formSchema, catalog] = await Promise.all([
    fetch(files.formSchema, init).then((r) => json(r, 'form schema')),
    files.catalog === null ? {} : fetch(files.catalog, init).then((r) => json(r, 'field catalog')),
  ]);

  let migrations = [];
  if (files.migrations !== null) {
    const url = new URL(files.migrations, location.href);
    if (url.origin !== location.origin) {
      throw new Error('the migrations entry is not on this origin, so it was not loaded');
    }
    migrations = recordsFrom(await import(/* @vite-ignore */ url.href));
  }

  return { formSchema, migrations, catalog };
}

/**
 * Open one widget entry: run the chain from its configVersion to the installed schema's.
 *
 * @param {{config: unknown, configVersion: unknown}} entry
 * @param {{formSchema: {configVersion: number}, migrations: unknown[]}} bundle
 * @returns {{config: unknown, warnings: ReadonlyArray<object>}}
 */
export function openEntry(entry, bundle) {
  return run(bundle.migrations, entry.config, entry.configVersion, bundle.formSchema.configVersion);
}
