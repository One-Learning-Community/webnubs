// The install step a demonstration page in this repository runs before it is served: copy
// the prebuilt host runtime into `vendor/`, copy each built widget module in, digest those
// bytes, and write the install record the page hands its viewer. Moved out of
// `apps/viewer-harness/scripts/prepare-artifacts.mjs` so the gallery installs the same way.
// The reasoning for each step is in that script's header and stays there.

import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { typeOfSyntax } from '@webnubs/content-validate/tokens';

import { HOST_PROVIDED_MODULES, VENDOR_DIR } from './host-provided.js';

/**
 * Copy the prebuilt host runtime (`@webnubs/host-runtime`'s `dist/`) into `outDir`, every file
 * byte for byte, and return its `runtime.json`. Nothing is built here: every page in this
 * repository serves the same bytes any host gets from the package.
 *
 * @param {string} outDir where the vendor files land (the app's `public/vendor`)
 * @param {{dist?: string}} [options] where the built runtime is; the package's own `dist/` by default
 * @returns {import('@webnubs/host-runtime/src/import-map.js').RuntimeManifest}
 */
export function installHostRuntime(
  outDir,
  { dist = dirname(fileURLToPath(import.meta.resolve('@webnubs/host-runtime/runtime.json'))) } = {},
) {
  // `import.meta.resolve` names the file whether or not it exists, so an unbuilt package is caught
  // here, before anything under `outDir` is removed, and the refusal names the command that fixes it.
  if (!existsSync(join(dist, 'runtime.json'))) {
    throw new Error(
      `installHostRuntime: the host runtime is not built (no ${join(dist, 'runtime.json')}). ` +
        'Run `pnpm --filter @webnubs/host-runtime build`.',
    );
  }
  rmSync(outDir, { recursive: true, force: true });
  cpSync(dist, outDir, { recursive: true });
  return JSON.parse(readFileSync(join(outDir, 'runtime.json'), 'utf8'));
}

/**
 * Copy one built widget module in and digest the bytes that were written.
 *
 * ONE MISSING BUILD IS REFUSED RATHER THAN SKIPPED. A page published without a module serves
 * mount points that all refuse, which looks exactly like an integrity failure — the most
 * expensive possible way to discover that a build step did not run — and a page published
 * with one of several modules looks like a page where one widget is broken, which is worse:
 * it looks like a defect in the widget rather than in the run that installed it.
 *
 * @param {{dist: string, path: string, title: string, packageName: string}} source The built
 *   artifact, the path it is served at under `publicRoot`, its installed title, and the
 *   package whose build produces it.
 * @param {string} publicRoot The app's public directory.
 * @returns {{path: string, integrity: string, title: string, manifestIntegrity?: string, tokens?: Array<{name: string, syntax: string, default: string | undefined}>}}
 *   The install record entry.
 */
export function installWidget(source, publicRoot) {
  if (!existsSync(source.dist)) {
    throw new Error(
      `there is no built widget module at ${source.dist}.\n` +
        `Run \`pnpm --filter ${source.packageName} build\` first, or run this through ` +
        '`pnpm build`, whose task graph builds a package’s dependencies before the package.',
    );
  }

  const target = join(publicRoot, source.path);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source.dist, target);

  // Digested from the bytes that were just written rather than from the source they were
  // copied from, so the record describes what this page will actually serve.
  const bytes = readFileSync(target);
  const integrity = `sha256-${createHash('sha256').update(bytes).digest('hex')}`;
  const entry = { path: source.path, integrity, title: source.title };

  // The element manifest the build emitted beside the module (MODULE-031, MODULE-032). Read
  // once: the digest and the token declarations come from the same bytes, so the record never
  // describes a manifest other than the one that was installed, and a viewer reads the
  // declarations from the record rather than from a file that could change after.
  const manifestFile = join(dirname(source.dist), 'custom-elements.json');
  if (existsSync(manifestFile)) {
    const manifestBytes = readFileSync(manifestFile);
    entry.manifestIntegrity = `sha256-${createHash('sha256').update(manifestBytes).digest('hex')}`;
    const tokens = tokensFromManifest(JSON.parse(manifestBytes.toString('utf8')));
    if (tokens.length > 0) entry.tokens = tokens;
  }
  return entry;
}

/**
 * The theming tokens an element manifest declares: each custom element's `cssProperties`,
 * kept to `name`, `syntax` and `default`, for names beginning `--` with a syntax the
 * specification knows (MODULE-031). Anything else is left out.
 *
 * @param {any} manifest A parsed `custom-elements.json`.
 * @returns {Array<{name: string, syntax: string, default: string | undefined}>}
 */
export function tokensFromManifest(manifest) {
  const tokens = [];
  for (const module of Array.isArray(manifest?.modules) ? manifest.modules : []) {
    for (const declaration of Array.isArray(module?.declarations) ? module.declarations : []) {
      if (declaration?.customElement !== true || !Array.isArray(declaration.cssProperties)) {
        continue;
      }
      for (const property of declaration.cssProperties) {
        if (typeof property?.name !== 'string' || !property.name.startsWith('--')) continue;
        if (typeof property.syntax !== 'string' || typeOfSyntax(property.syntax) === undefined) {
          continue;
        }
        tokens.push({
          name: property.name,
          syntax: property.syntax,
          default: typeof property.default === 'string' ? property.default : undefined,
          // What an authoring tool shows and pairs for its contrast warning.
          ...(typeof property.description === 'string'
            ? { description: property.description }
            : {}),
          ...(typeof property.on === 'string' ? { on: property.on } : {}),
        });
      }
    }
  }
  return tokens;
}

/**
 * Write the install record: what an administrator deliberately installed, keyed by digest.
 *
 * @param {string} publicRoot
 * @param {string} recordPath Relative to `publicRoot`.
 * @param {ReadonlyArray<{path: string, integrity: string, title: string}>} modules
 * @param {string} writtenBy The calling app's script, named in the record's comment.
 * @returns {void}
 */
export function writeInstallRecord(publicRoot, recordPath, modules, writtenBy) {
  writeFileSync(
    join(publicRoot, recordPath),
    `${JSON.stringify(
      {
        $comment:
          'The install record: what an administrator deliberately installed, keyed by the ' +
          `digest of the bytes. Written by ${writtenBy}. Do not edit.`,
        modules,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
}

/**
 * Copy one static file (an image the content names) to where the page serves it.
 *
 * @param {string} source Absolute path of the file.
 * @param {string} publicRoot
 * @param {string} relPath Where it is served, relative to `publicRoot`.
 * @returns {void}
 */
export function copyAsset(source, publicRoot, relPath) {
  if (!existsSync(source)) {
    throw new Error(
      `there is no file at ${source}. Content that names it would render the widget's ` +
        'image-unavailable state instead, which is a real state but not the one the page ' +
        'is published to show.',
    );
  }
  const target = join(publicRoot, relPath);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
}

/**
 * The import map a page carries for the modules above: one top-level `imports` entry per row,
 * in list order. Top-level rather than `scopes`, because a verified widget is imported from a
 * blob URL, whose opaque path no scope prefix can match.
 *
 * @param {string} [prefix] Where the vendor files are, relative to the document.
 * @returns {{imports: Record<string, string>}}
 */
export function importMapFor(prefix = `./${VENDOR_DIR}/`) {
  return {
    imports: Object.fromEntries(
      HOST_PROVIDED_MODULES.map((module) => [module.specifier, `${prefix}${module.file}`]),
    ),
  };
}
