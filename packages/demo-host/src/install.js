// The install step a demonstration page in this repository runs before it is served: build
// the host-provided runtime into `vendor/`, copy each built widget module in, digest those
// bytes, and write the install record the page hands its viewer. Moved out of
// `apps/viewer-harness/scripts/prepare-artifacts.mjs` so the gallery installs the same way.
// The reasoning for each step is in that script's header and stays there.

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { typeOfSyntax } from '@webnubs/content-validate/tokens';
import { build } from 'vite';

import { browserEntry } from './browser-entry.js';
import { HOST_PROVIDED_MODULES, VENDOR_DIR } from './host-provided.js';

/**
 * Build the shared runtime a page publishes, as one file per specifier.
 *
 * @param {{appRoot: string, outDir: string}} options `appRoot` is the calling app's root, used
 *   as the build's root; `outDir` is where the vendor files land (the app's `public/vendor`).
 * @returns {Promise<void>}
 */
export async function buildHostProvidedModules({ appRoot, outDir }) {
  const litEntry = fileURLToPath(import.meta.resolve('lit'));

  /** @type {Record<string, string>} */
  const entry = {};
  /** @type {Array<{find: RegExp, replacement: string}>} */
  const alias = [];
  for (const module of HOST_PROVIDED_MODULES) {
    const stem = module.file.replace(/\.js$/, () => '');
    // Lit's parts from Lit's own location, under BROWSER conditions: resolving them with Node's
    // require applied the `node` condition, which shipped @lit/reactive-element's node build and
    // its DOM shim (F-93).
    const resolved =
      module.resolvedFrom === 'lit'
        ? browserEntry(module.specifier, litEntry)
        : module.resolvedFrom === 'browser'
          ? browserEntry(module.specifier, fileURLToPath(import.meta.url))
          : fileURLToPath(import.meta.resolve(module.specifier));
    entry[stem] = resolved;
    // EVERY INTERNAL IMPORT IS PINNED TO THE SAME FILE THE ENTRY POINTS AT, and this is a
    // measured correction rather than belt-and-braces. Without it the bundler resolved
    // `@lit/reactive-element` twice — once from this script and once from inside
    // `lit-element`, through two different store paths — and emitted TWO `ReactiveElement`
    // classes: one in the `@lit/reactive-element` entry and one in the chunk `lit` and
    // `lit-element` share. Both satisfy every version range, both look right, and
    // `instanceof` is false across them, which is precisely the failure MODULE-001 exists
    // to prevent and the failure this whole import map exists to demonstrate the absence
    // of. Anchored on both ends, so `lit` does not also match `lit-html`.
    //
    // EMITTED FOR EVERY ROW, INCLUDING THE ONES THAT DO NOT NEED IT, AND THAT IS A CHOICE.
    // The Markdown rows carry no class identity, and `src/parse.js` reaches its tier table
    // through a RELATIVE sibling import that no alias participates in — so a duplicate
    // resolution there would be a wasted byte rather than a broken `instanceof`, and the
    // alias buys nothing. It is emitted anyway so the loop has no special case: a
    // conditional here would mean the next row's author has to know which kind of member
    // theirs is, and the cost of getting the substrate branch wrong is the failure this
    // whole file exists to prevent. Uniformity is cheaper than that judgement call.
    alias.push({
      find: new RegExp(`^${module.specifier.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)}$`),
      replacement: resolved,
    });
  }

  await build({
    root: appRoot,
    // THE APPLICATION'S OWN `vite.config.js` IS NOT READ HERE. The harness's names its pages as
    // `rollupOptions.input`, and merged into this build that input replaced `lib.entry`: the
    // step built the pages into `vendor/`, emptied everything else out of it, and exited 0.
    // Every option this build needs is written below.
    configFile: false,
    logLevel: 'warn',
    // The output directory is INSIDE the public directory, which is the arrangement Vite
    // warns about — a public directory it would otherwise copy verbatim. Nothing is being
    // copied here; this build is what fills that directory. `false` says so.
    publicDir: false,
    resolve: { alias },
    build: {
      target: 'es2022',
      outDir,
      emptyOutDir: true,
      // NOT MINIFIED, AND THAT IS THE POINT OF A HARNESS. This page exists so a person can
      // open it and look at what happened; a minified substrate makes every stack trace on
      // it useless, and nothing about a demonstration page needs the bytes.
      minify: false,
      sourcemap: true,
      lib: { entry, formats: ['es'] },
      rollupOptions: {
        // Nothing is external. This IS the layer that supplies the shared runtime, so there
        // is nobody above it to supply anything.
        external: [],
        output: {
          entryFileNames: '[name].js',
          chunkFileNames: 'shared-[name].js',
        },
      },
    },
  });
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
