// The author page's open path, run with node: grout-host's MigrationRunner spawns this.
//
//   node --permission --allow-fs-read=… scripts/run-migrations.mjs <resources/studio dir> <studio-harness entry>
//   stdin:  {"recordsModule": "data:text/javascript;…" | null, "config": <any>,
//            "declaredVersion": <any>, "targetVersion": <any>}
//   stdout: {"config": <the migrated config>, "warnings": [<the runner's warnings, verbatim>]}
//
// WHY NODE, AND WHY THESE MODULES. MIGRATE-033/034 put the migration runner on the authoring
// path alone, and the author page opens an entry in three steps (AuthorPage.vue): loadInputs
// takes the records from the migrations entry through recordsFrom (records.js); the reference
// studio's resolveBundle (apps/studio-harness/src/bundle.js) refuses a bundle whose schema
// declares no integer configVersion or whose records are not an array; and only a ready bundle
// reaches openEntry, which runs @webnubs/migrate from the entry's configVersion to the installed
// schema's. This script imports THOSE THREE FUNCTIONS, from those files, in that order, so a
// server-side open is the page's open and not a second implementation of it. A bundle
// resolveBundle refuses is the page's could-not-be-built state: nothing is opened, and this
// exits non-zero naming the reason.
//
// RESOLVED EXACTLY AS THE AUTHOR PAGE IS BUILT. grout-host has no node_modules. Every bare
// specifier imported by a module under resources/studio resolves as though
// apps/studio-harness/src/main.js had imported it, which is the rule scripts/build-studio.mjs
// states and applies at build time. A module.registerHooks resolve hook applies it here.
//
// IT DECIDES NOTHING. It imports the records module, hands it to recordsFrom, resolveBundle and
// openEntry, and prints what openEntry returned. Exit 0 for every runner verdict; non-zero when
// it could not run (stdin not JSON, a module that would not import, a records module refused by
// the permission model) or when resolveBundle refused the bundle, where the page opens nothing.
// PHP refuses any records URL that is not `data:text/javascript` before this runs, and node's
// permission model denies every file write, child process and worker. Diagnostics go to
// stderr; stdout carries the verdict alone.

import { registerHooks } from 'node:module';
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
  const [studioDir, harnessEntry] = process.argv.slice(2);
  if (!studioDir || !harnessEntry) {
    return fail('pass the absolute paths of resources/studio and apps/studio-harness/src/main.js');
  }

  const studioUrl = `${pathToFileURL(studioDir).href.replace(/\/$/, '')}/`;
  const harnessUrl = pathToFileURL(harnessEntry).href;

  registerHooks({
    resolve(specifier, context, nextResolve) {
      const bare = !/^(?:[a-z][a-z0-9+.-]*:|\.|\/)/i.test(specifier);
      if (bare && context.parentURL?.startsWith(studioUrl)) {
        return nextResolve(specifier, { ...context, parentURL: harnessUrl });
      }
      return nextResolve(specifier, context);
    },
  });

  let openEntry;
  let recordsFrom;
  let resolveBundle;
  let BUNDLE_STATE;
  try {
    ({ openEntry } = await import(new URL('open.js', studioUrl).href));
    ({ recordsFrom } = await import(new URL('records.js', studioUrl).href));
    ({ BUNDLE_STATE, resolveBundle } = await import(new URL('bundle.js', harnessUrl).href));
  } catch (error) {
    return fail(`could not import the author page's open path: ${describe(error)}`);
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

  // As AuthorPage.vue does: the bundle is resolved and shape-checked before anything opens.
  const resolved = await resolveBundle(
    async () => ({ formSchema: { configVersion: input.targetVersion }, migrations }),
    'the records module',
  );
  if (resolved.state !== BUNDLE_STATE.ready) {
    return fail(`the author page would not open this entry: ${resolved.problem?.artifact}: ${resolved.problem?.reason}`);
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
