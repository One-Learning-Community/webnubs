#!/usr/bin/env node
// Build a nub and install it into grout-host, verified.
//
//   node packages/nub-kit/bin/install-nub.mjs <nub-dir> [--host <php-host-dir>]
//   pnpm --filter <nub> webnubs:install        # the same, from the nub's package script
//
// The flow is grout-host's own, from `apps/php-host/README.md`, and nothing else:
//
//   1. `vite build`, resolved from the nub's own dependencies;
//   2. `webnubs:install <from> --trust-on-first-install`, which reads the nub's `grout.json` for
//      the module, element manifest, form schema, catalogs, name and title;
//   3. `webnubs:manifest widgets/<name>.js`, written to
//      `storage/app/grout/manifests/<name>.json` under the host (gitignored);
//   4. `webnubs:install <from> --manifest=<that file>`, which must print only `verified` rows.
//
// THE HONEST LIMIT (F-03). Step 4 proves the bytes the host serves are the bytes it recorded in
// step 2. It does not prove where those bytes came from: step 2 trusted whatever the build
// produced. For a nub built from this repository on this machine that is the point; for a
// distribution from anywhere else it is not provenance, and nothing here pretends it is.
//
// Every process is spawned with `execFile` and an argument vector, never a shell, so a nub
// directory's name is never parsed as a command (T-r3a-03). The nub's package name must carry a
// vendor prefix (`acme-quiz`, or scoped, `@webnubs/widget-matching`), and the nub must have a form schema and catalogs before anything is spawned. The only file written outside the
// nub's `dist/` is the one manifest export, and the only install record touched is the named
// module's. Nothing here reads a `.env`: `php artisan` reads the host's own configuration.

import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';

import { moduleFileName, oldLayoutProblems } from '../src/checks.mjs';

const run = promisify(execFile);

/** The rows a verified reinstall of a kit nub must print, at least. */
const MIN_VERIFIED_ROWS = 4;

const REPO = resolve(import.meta.dirname, '..', '..', '..');

const USAGE = `usage: install-nub <nub-dir> [--host <php-host-dir>]

Builds the nub, installs it into grout-host with trust-on-first-install, exports the host's
record of it with webnubs:manifest, and reinstalls it verified against that export.
--host defaults to ${join(REPO, 'apps', 'php-host')}.`;

class Refusal extends Error {}

/** @param {string[]} argv */
function parseArgs(argv) {
  let nub = null;
  let host = join(REPO, 'apps', 'php-host');
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    } else if (arg === '--host') {
      host = argv[++index];
      if (host === undefined) throw new Refusal('--host needs a directory.');
    } else if (arg.startsWith('--host=')) {
      host = arg.slice('--host='.length);
    } else if (arg.startsWith('-')) {
      throw new Refusal(`unknown option ${arg}.`);
    } else if (nub === null) {
      nub = arg;
    } else {
      throw new Refusal(`one nub directory only; got ${nub} and ${arg}.`);
    }
  }
  if (nub === null) throw new Refusal('name the nub directory.');
  return { nub: resolve(nub), host: resolve(host) };
}

/** @param {string} dir */
function readNub(dir) {
  const manifestFile = join(dir, 'package.json');
  if (!existsSync(manifestFile)) throw new Refusal(`${dir} has no package.json.`);
  const { name: packageName } = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const name = moduleFileName(packageName);
  if (name === null) {
    throw new Refusal(
      `${dir}: the package name ${JSON.stringify(packageName)} carries no vendor prefix ` +
        '(<vendor>-<lowercase words>, or @<scope>/<lowercase words>; MODULE-012).',
    );
  }
  if (!existsSync(join(dir, 'form-schema.json')))
    throw new Refusal(`${dir} has no form-schema.json.`);
  const moved = oldLayoutProblems(dir);
  if (moved.length > 0) throw new Refusal(`${dir}: ${moved.join(' ')}`);
  if (!existsSync(join(dir, 'authoring')) || !statSync(join(dir, 'authoring')).isDirectory()) {
    throw new Refusal(`${dir} has no authoring/ directory of catalogs.`);
  }
  if (!existsSync(join(dir, 'grout.json')))
    throw new Refusal(`${dir} has no grout.json, the descriptor webnubs:install reads.`);
  return name;
}

/**
 * Run one command, print what it said, and throw with that output if it failed.
 *
 * @param {string} label
 * @param {string} file
 * @param {string[]} args
 * @param {string} cwd
 * @returns {Promise<string>} stdout
 */
async function step(label, file, args, cwd) {
  console.log(`\n$ ${label}`);
  try {
    const { stdout, stderr } = await run(file, args, { cwd, maxBuffer: 16 * 1024 * 1024 });
    if (stdout) process.stdout.write(stdout);
    if (stderr) process.stderr.write(stderr);
    return stdout;
  } catch (error) {
    const output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
    throw new Error(
      `${label} failed (exit ${error.code ?? error.signal}):\n${output || error.message}`,
      {
        cause: error,
      },
    );
  }
}

/**
 * The state column of every row in a `webnubs:install` report table.
 *
 * @param {string} output
 * @returns {string[]}
 */
const reportStates = (output) =>
  [...output.matchAll(/^\|\s*(verified|recorded)\s*\|/gm)].map((match) => match[1]);

async function main() {
  const { nub, host } = parseArgs(process.argv.slice(2));
  const name = readNub(nub);
  if (!existsSync(join(host, 'artisan')))
    throw new Refusal(`${host} is not a grout-host: it has no artisan.`);

  const modulePath = `widgets/${name}.js`;
  const from = relative(host, nub) || '.';

  // 1. Build, with the nub's own vite.
  const vitePackage = createRequire(join(nub, 'package.json')).resolve('vite/package.json');
  const viteBin = join(dirname(vitePackage), 'bin', 'vite.js');
  await step(`vite build (${name})`, process.execPath, [viteBin, 'build'], nub);
  if (!existsSync(join(nub, `dist/${name}.js`)))
    throw new Error(`the build did not emit dist/${name}.js.`);

  // 2. Trust on first install: the nub's grout.json names its files; record the digests.
  await step(
    `php artisan webnubs:install ${from} --trust-on-first-install`,
    'php',
    ['artisan', 'webnubs:install', from, '--trust-on-first-install'],
    host,
  );

  // 3. Export the host's record of this one module.
  const exported = await step(
    `php artisan webnubs:manifest ${modulePath}`,
    'php',
    ['artisan', 'webnubs:manifest', modulePath],
    host,
  );
  let manifest;
  try {
    manifest = JSON.parse(exported);
  } catch {
    throw new Error(`webnubs:manifest did not print JSON:\n${exported}`);
  }
  // A listed manifest names a module by its widget name and the file inside the folder.
  const files = Array.isArray(manifest?.modules)
    ? manifest.modules.map((module) => module?.module?.path)
    : [];
  if (files.length !== 1 || basename(String(files[0])) !== `${name}.js`) {
    throw new Error(
      `webnubs:manifest should name exactly ${modulePath}; it listed ${JSON.stringify(files)}.`,
    );
  }
  const manifestDir = join(host, 'storage', 'app', 'grout', 'manifests');
  mkdirSync(manifestDir, { recursive: true });
  const manifestFile = join(manifestDir, `${name}.json`);
  writeFileSync(manifestFile, exported);

  // 4. Reinstall, verified against the export.
  const verified = await step(
    `php artisan webnubs:install ${from} --manifest=${relative(host, manifestFile)}`,
    'php',
    ['artisan', 'webnubs:install', from, `--manifest=${relative(host, manifestFile)}`],
    host,
  );
  const states = reportStates(verified);
  const verifiedRows = states.filter((state) => state === 'verified').length;
  if (states.includes('recorded') || verifiedRows < MIN_VERIFIED_ROWS) {
    throw new Error(
      `the verified reinstall printed ${verifiedRows} verified row(s) and ${
        states.length - verifiedRows
      } recorded row(s); it must print at least ${MIN_VERIFIED_ROWS} and only verified.`,
    );
  }

  console.log(
    `\n${name}: installed into ${host} as ${modulePath}, ${verifiedRows} rows verified against ${relative(host, manifestFile)}.` +
      '\nThat proves the bytes are unchanged since the host recorded them, not where they came from (F-03).',
  );
}

main().catch((error) => {
  if (error instanceof Refusal) {
    console.error(`install-nub: ${error.message}\n\n${USAGE}`);
    process.exitCode = 2;
  } else {
    console.error(`install-nub: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
});
