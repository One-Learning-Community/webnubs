// The editor's open path, run with node: grout-host's MigrationRunner spawns this.
//
//   node --permission --allow-fs-read=<this script> --allow-fs-read=<@webnubs/editor dist>
//        scripts/run-migrations.mjs <absolute path of @webnubs/editor's dist/open.js>
//   stdin:  {"recordsModule": "data:text/javascript;…" | null, "config": <any>,
//            "declaredVersion": <any>, "targetVersion": <any>}
//   stdout: {"config": <the migrated config>, "warnings": [<the runner's warnings, verbatim>]}
//
// WHY NODE, AND WHY THIS MODULE. MIGRATE-033/034 put the migration runner on the authoring path
// alone, and the editor opens an entry in three steps, all from @webnubs/editor's `open` entry:
// loadInputs takes the records from the migrations entry through recordsFrom; resolveBundle
// refuses a bundle whose schema declares no integer configVersion or whose records are not an
// array; and only a ready bundle reaches openEntry, which runs @webnubs/migrate from the entry's
// configVersion to the installed schema's. This script imports THOSE FUNCTIONS from the editor's
// BUILT open.js, in that order, so a server-side open is the editor's open and not a second
// implementation of it. A bundle resolveBundle refuses is the editor's could-not-be-built state:
// nothing is opened, and this exits non-zero naming the reason.
//
// THE BUILT FILE, NOT THE SOURCE. dist/open.js imports nothing bare (the editor's
// built-entries test holds it to that), so node needs read access to that dist/ and nothing
// else, and no resolve hook.
//
// IT DECIDES NOTHING. It imports the records module, hands it to recordsFrom, resolveBundle and
// openEntry, and prints what openEntry returned. Exit 0 for every runner verdict; non-zero when
// it could not run (stdin not JSON, a module that would not import, a records module refused by
// the permission model) or when resolveBundle refused the bundle, where the editor opens nothing.
// PHP refuses any records URL that is not `data:text/javascript` before this runs, and node's
// permission model denies every file write, child process and worker. Diagnostics go to
// stderr; stdout carries the verdict alone.

import { pathToFileURL } from 'node:url';

console.log = console.info = console.warn = console.debug = console.error;

function fail(reason) {
  process.stderr.write(`run-migrations: ${reason}\n`);
  process.exitCode = 1;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

const describe = (error) => (error instanceof Error ? `${error.code ? `${error.code}: ` : ''}${error.message}` : String(error));

async function main() {
  const [openEntryFile] = process.argv.slice(2);
  if (!openEntryFile) {
    return fail("pass the absolute path of @webnubs/editor's dist/open.js");
  }

  let BUNDLE_STATE;
  let openEntry;
  let recordsFrom;
  let resolveBundle;
  try {
    ({ BUNDLE_STATE, openEntry, recordsFrom, resolveBundle } = await import(pathToFileURL(openEntryFile).href));
  } catch (error) {
    return fail(`could not import the editor's open entry: ${describe(error)}`);
  }

  let input;
  try {
    input = JSON.parse(await readStdin());
  } catch (error) {
    return fail(`stdin is not JSON: ${describe(error)}`);
  }
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return fail('stdin must be {recordsModule, config, declaredVersion, targetVersion}');
  }

  // As loadInputs does: no migrations entry is an empty chain.
  let migrations = [];
  if (input.recordsModule !== null && input.recordsModule !== undefined) {
    if (typeof input.recordsModule !== 'string' || !input.recordsModule.startsWith('data:text/javascript')) {
      return fail('recordsModule must be a data:text/javascript URL');
    }
    try {
      migrations = recordsFrom(await import(input.recordsModule));
    } catch (error) {
      return fail(`the records module could not be imported: ${describe(error)}`);
    }
  }

  // As the editor does: the bundle is resolved and shape-checked before anything opens.
  const resolved = await resolveBundle(
    async () => ({ formSchema: { configVersion: input.targetVersion }, migrations }),
    'the records module',
  );
  if (resolved.state !== BUNDLE_STATE.ready) {
    return fail(`the editor would not open this entry: ${resolved.problem?.artifact}: ${resolved.problem?.reason}`);
  }

  let result;
  try {
    result = openEntry(
      { config: input.config, configVersion: input.declaredVersion },
      resolved.bundle,
    );
  } catch (error) {
    return fail(`openEntry raised: ${describe(error)}`);
  }

  process.stdout.write(JSON.stringify({ config: result.config, warnings: result.warnings }));
}

await main();
