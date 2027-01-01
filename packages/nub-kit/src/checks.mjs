// The distribution checks every kit-generated widget runs from its own test suite, and the two conformance
// routes that grade it.
//
//   // test/distribution.test.mjs, in a nub
//   import { describeNubDistribution } from '@webnubs/nub-kit/checks';
//   describeNubDistribution({ dir: new URL('..', import.meta.url) });
//
// ONE COPY, IN THE KIT, NOT ONE PER NUB. A check a nub carries in its own file is a check the
// next nub forgets, or copies from a nub that had already drifted. Each nub makes one call, and
// the obligations live here:
//
// - the form schema passes `@webnubs/form-schema`'s `verifyFormSchema` (FORM-001..041), states
//   a `configVersion`, and every required string carries `minLength: 1`, so an empty stem
//   cannot publish (F-49);
// - every catalog is a flat map of strings with no `//` comment keys, because a host installs
//   a catalog as data and a comment key ships as an entry (F-39, FORM-028), and every
//   `x-grout` label and description key, and the root's name, resolves in `authoring/en.json`
//   (FORM-029, FORM-042);
// - the element manifest parses, ships into `dist/` saying the same thing, declares a custom element
//   and names the three exports a host reads (AUTHORING-004);
// - the built module imports only what a host provides, and queries no preference
//   (MODULE-001, A11Y-012);
// - every example in `examples/` is well formed and its config validates against the nub's own
//   schema, through the same validator the studio and the viewer use (FORM-026), and
//   `examples/default.json`, the config the configured grade mounts, exists.
//
// THE CONFIGURED GRADE IS THE KIT'S REUSABLE F-14 ROUTE. The conformance CLI mounts a leaf
// widget with no config, because the suite refuses to invent a config shape, so on its own it
// can only grade a nub's pre-config notice. `gradeConfigured` hands the suite's own exported
// A11Y-020 tier the demo config, through the suite's own server, exactly as
// `apps/php-host/nubs/webnubs-estimate/test/grade-configured.mjs` does for the zero-import nub. It
// adds no rule configuration and grades nothing the tier would not.
//
// Every check returns a list of problems, each a sentence naming what is wrong and where, so
// the kit's own test can prove each one fails its violation without a browser.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import { validate } from '@webnubs/content-validate';
import { withTokens } from '@webnubs/build-config';
import { verifyFormSchema } from '@webnubs/form-schema';
import { parse } from 'es-module-lexer/js';

import { checkExample, readExample, readExamples } from './examples.mjs';
import { checkTokenUse, checkTokensFile, stylesheetsOf } from './tokens.mjs';

const require = createRequire(import.meta.url);

/** The conformance CLI, resolved through the package, never by a path into this repository. */
const CONFORMANCE_CLI = join(
  dirname(require.resolve('@webnubs/conformance/package.json')),
  'bin',
  'cli.js',
);

/**
 * Every specifier `@webnubs/widget-base` exports, read from its own manifest: `.` gives the
 * package name and `./x` gives `@webnubs/widget-base/x`; `./package.json` is metadata, not a
 * module. Thrown at load rather than returned empty, because an empty list here would refuse
 * every nub with a message about the nub rather than about this file.
 *
 * @returns {string[]}
 */
function widgetBaseSpecifiers() {
  let manifestPath;
  let manifest;
  try {
    manifestPath = require.resolve('@webnubs/widget-base/package.json');
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    throw new Error(
      `the kit could not read @webnubs/widget-base/package.json (${manifestPath ?? 'unresolved'}), ` +
        `so it cannot say which specifiers a host provides: ${error.message}`,
      { cause: error },
    );
  }
  const exported = manifest?.exports;
  if (exported === null || typeof exported !== 'object' || Array.isArray(exported)) {
    throw new Error(
      `${manifestPath} declares no exports map, so no specifier can be derived from it`,
    );
  }
  return Object.keys(exported)
    .filter((key) => key === '.' || (key.startsWith('./') && key !== './package.json'))
    .map((key) => (key === '.' ? manifest.name : `${manifest.name}/${key.slice(2)}`));
}

/**
 * The bare specifiers a built nub may import: the ones a host provides (MODULE-001).
 *
 * DERIVED, NEVER A LIST. `lit` and `@webnubs/markdown` are named; every `@webnubs/widget-base`
 * specifier comes from that package's exports map, because every subpath it exports is
 * host-provided by definition (`./lit`, and the Lit-free runtime subpaths a nub takes its
 * protocol plumbing from). Adding a subpath there edits nothing here. A path the package does
 * not export, such as `@webnubs/widget-base/src/state.js`, is refused.
 *
 * THE MAIN ENTRY `@webnubs/widget-base` IS ALLOWED, AND THAT IS DELIBERATE. It is in the
 * exports map, and every host already maps it: `@webnubs/host-runtime`'s `runtime.json`, both
 * viewer-harness import maps and the conformance harness.
 *
 * EXACT NAMES, NOT PREFIXES, AND `lit/*` IS STILL REFUSED. A host's import map (built from
 * `@webnubs/host-runtime`'s `runtime.json`) maps named specifiers only, so a nub
 * importing `lit/directives/class-map.js` builds, passes a harness that happens to serve it,
 * and then fails to resolve on the host that matters. The kit's generator test once allowed
 * the prefix; this list is the tighter rule, and the template imports nothing else.
 */
export const HOST_PROVIDED = Object.freeze([
  'lit',
  ...widgetBaseSpecifiers(),
  '@webnubs/markdown',
  // The second substrate, host-provided for Lit's reason (one copy per page).
  'solid-js',
  'solid-js/web',
  'solid-js/store',
  'solid-js/html',
]);

/** What a module must not contain, because each is a preference read (A11Y-012). */
const PREFERENCE_READS = Object.freeze([
  'matchMedia(',
  'prefers-reduced-motion',
  'prefers-contrast',
]);

/** The exports a host reads from a nub's module (AUTHORING-004, MODULE-011). */
const REQUIRED_EXPORTS = Object.freeze(['WidgetClass', 'suggestedTagName', 'capabilities']);

// ── Pure checks ─────────────────────────────────────────────────────────────────────────

/** @param {unknown} value */
const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** @param {unknown} schema */
const acceptsString = (schema) =>
  isPlainObject(schema) &&
  (schema.type === 'string' || (Array.isArray(schema.type) && schema.type.includes('string')));

/**
 * Every required string property, anywhere under `properties` and `items`, that does not carry
 * `minLength` of at least 1 (F-49), unless its `enum` or `const` cannot be "". Returns JSON pointers.
 *
 * @param {unknown} schema
 * @param {string} [pointer]
 * @returns {string[]}
 */
function unboundedRequiredStrings(schema, pointer = '') {
  if (!isPlainObject(schema)) return [];
  const found = [];
  const properties = isPlainObject(schema.properties) ? schema.properties : {};
  const required = Array.isArray(schema.required) ? schema.required : [];

  for (const key of required) {
    const property = properties[key];
    if (!acceptsString(property)) continue;
    // An enum or const that cannot be "" already rules out the empty value F-49 is about.
    if (Array.isArray(property.enum) && !property.enum.includes('')) continue;
    if (Object.hasOwn(property, 'const') && property.const !== '') continue;
    if (!(Number.isInteger(property.minLength) && property.minLength >= 1)) {
      found.push(`${pointer}/properties/${key}`);
    }
  }
  for (const [key, property] of Object.entries(properties)) {
    found.push(...unboundedRequiredStrings(property, `${pointer}/properties/${key}`));
  }
  if (Array.isArray(schema.items)) {
    schema.items.forEach((item, index) => {
      found.push(...unboundedRequiredStrings(item, `${pointer}/items/${index}`));
    });
  } else if (isPlainObject(schema.items)) {
    found.push(...unboundedRequiredStrings(schema.items, `${pointer}/items`));
  }
  return found;
}

/**
 * The form schema: the install gate's verdict, a `configVersion`, and F-49.
 *
 * @param {unknown} schema A parsed `form-schema.json`.
 * @returns {string[]}
 */
export function checkFormSchema(schema) {
  const problems = [];
  const verdict = verifyFormSchema(schema);
  if (!verdict.ok) {
    for (const problem of verdict.problems) {
      problems.push(`form-schema.json${problem.instancePath}: ${problem.message}`);
    }
  }
  if (
    isPlainObject(schema) &&
    !(Number.isInteger(schema.configVersion) && schema.configVersion >= 1)
  ) {
    problems.push(
      `form-schema.json: configVersion must be an integer of at least 1, not ${JSON.stringify(schema.configVersion)}.`,
    );
  }
  for (const pointer of unboundedRequiredStrings(schema)) {
    problems.push(
      `form-schema.json${pointer}: a required text field must carry "minLength": 1, or an empty one can publish (F-49).`,
    );
  }
  return problems;
}

/**
 * A catalog: a flat map of strings with no `//` comment keys (F-39, FORM-028).
 *
 * @param {unknown} catalog A parsed catalog.
 * @param {string} label Where it came from, for the message.
 * @returns {string[]}
 */
export function checkCatalog(catalog, label) {
  if (!isPlainObject(catalog)) return [`${label}: a catalog must be a JSON object of strings.`];
  const problems = [];
  for (const [key, value] of Object.entries(catalog)) {
    if (key.startsWith('//')) {
      problems.push(
        `${label}: "${key}" is a comment key, and a host installs it as an entry (F-39). Move the note out of the catalog.`,
      );
    } else if (typeof value !== 'string') {
      problems.push(`${label}: "${key}" must be a string, not ${JSON.stringify(value)}.`);
    }
  }
  return problems;
}

/**
 * Every `x-grout` `label` and `description` key in the schema, every sentence its `messages` names
 * (FORM-065), and the root's `name` (FORM-042), resolves in the catalog.
 *
 * @param {unknown} schema
 * @param {Record<string, unknown>} catalog The field catalog, `authoring/en.json`.
 * @returns {string[]}
 */
export function checkCatalogKeys(schema, catalog) {
  const problems = [];
  const visit = (node, pointer) => {
    if (Array.isArray(node)) {
      node.forEach((child, index) => visit(child, `${pointer}/${index}`));
      return;
    }
    if (!isPlainObject(node)) return;
    for (const [key, child] of Object.entries(node)) {
      if (key === 'x-grout' && isPlainObject(child)) {
        const named = (pointer === '' ? ['name'] : ['label', 'description']).map((member) => [
          member,
          child[member],
        ]);
        for (const [rule, catalogKey] of Object.entries(child.messages ?? {})) {
          named.push([`messages/${rule}`, catalogKey]);
        }
        for (const [member, catalogKey] of named) {
          if (catalogKey === undefined) continue;
          if (typeof catalogKey !== 'string' || !Object.hasOwn(catalog ?? {}, catalogKey)) {
            problems.push(
              `form-schema.json${pointer}/x-grout/${member}: "${catalogKey}" is not a key in authoring/en.json.`,
            );
          }
        }
      } else {
        visit(child, `${pointer}/${key}`);
      }
    }
  };
  visit(schema, '');
  return problems;
}

/**
 * The element manifest declares a custom element and the three exports (AUTHORING-004).
 *
 * @param {unknown} manifest A parsed `custom-elements.json`.
 * @returns {string[]}
 */
export function checkElementManifest(manifest) {
  if (!isPlainObject(manifest) || !Array.isArray(manifest.modules)) {
    return ['custom-elements.json: expected an object with a "modules" array.'];
  }
  const problems = [];
  const declarations = manifest.modules.flatMap((module) => module?.declarations ?? []);
  const exports = new Set(
    manifest.modules.flatMap((module) => module?.exports ?? []).map((entry) => entry?.name),
  );

  if (
    !declarations.some(
      (declaration) => declaration?.kind === 'class' && declaration.customElement === true,
    )
  ) {
    problems.push('custom-elements.json: no class declaration carries "customElement": true.');
  }
  for (const name of REQUIRED_EXPORTS) {
    if (!exports.has(name))
      problems.push(`custom-elements.json: the module does not export "${name}".`);
  }
  return problems;
}

/**
 * Every static and dynamic import specifier in a built module.
 *
 * @param {string} source
 * @returns {{specifiers: string[], computed: number}} `computed` counts dynamic imports whose
 *   argument is not a string literal, which no scan can resolve.
 */
function importsOf(source) {
  // A lexer, not a pattern: prose in a string that reads `from "x"` is not an import.
  const [imports] = parse(source);
  const specifiers = [];
  let computed = 0;
  for (const entry of imports) {
    if (entry.d === -2) continue; // import.meta
    if (entry.n === undefined) computed += 1;
    else specifiers.push(entry.n);
  }
  return { specifiers, computed };
}

/**
 * The built module imports only host-provided specifiers and reads no preference.
 *
 * @param {string} source The text of `dist/<name>.js`.
 * @returns {string[]}
 */
export function checkBuiltModule(source) {
  const problems = [];
  const { specifiers, computed } = importsOf(source);
  for (const specifier of new Set(specifiers)) {
    if (!HOST_PROVIDED.includes(specifier)) {
      problems.push(
        `the built module imports "${specifier}", which is not host-provided (MODULE-001). ` +
          `A nub may import only ${HOST_PROVIDED.join(', ')}; anything else is bundled or dropped.`,
      );
    }
  }
  if (computed > 0) {
    problems.push(
      `the built module has ${computed} dynamic import(s) of a computed specifier, which no host can pin (MODULE-001).`,
    );
  }
  for (const read of PREFERENCE_READS) {
    if (source.includes(read)) {
      problems.push(
        `the built module contains "${read}": a nub takes its preferences as pushed properties and reads none (A11Y-012).`,
      );
    }
  }
  return problems;
}

/**
 * The demo config validates against the nub's own schema (FORM-026).
 *
 * @param {unknown} config
 * @param {unknown} schema
 * @returns {string[]}
 */
export function checkDemoConfig(config, schema) {
  const verdict = validate(config, schema);
  return verdict.valid
    ? []
    : verdict.errors.map((error) => `demo config${error.instancePath}: ${error.message}`);
}

// ── Files ───────────────────────────────────────────────────────────────────────────────

/** @param {string | URL} dir */
const toPath = (dir) => (dir instanceof URL ? fileURLToPath(dir) : dir);

/** @param {string} file */
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** @param {string} dir */
const jsonFilesIn = (dir) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => name.endsWith('.json') && !name.startsWith('.'))
        .sort()
    : [];

/**
 * A problem list from a thunk that may throw on a missing or malformed file, so a missing file
 * reads as a problem rather than a crash in the middle of a list.
 *
 * @param {() => string[]} run
 * @returns {string[]}
 */
function guarded(run) {
  try {
    return run();
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
}

/** A vendor prefix and at least one more word (MODULE-012), the generator's name rule. */
const VENDOR_NAME = /^[a-z][a-z0-9]*-[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

/**
 * The base name of a nub's built module, `dist/<base>.js`, from its package name. An unscoped
 * name is used as it is (`acme-quiz`); a scoped one drops the `@` and joins scope and name with
 * a hyphen (`@webnubs/widget-matching` → `webnubs-widget-matching`), the same file name the
 * reference widgets build to. Either way the result must carry a vendor prefix. Anything else is
 * `null`.
 *
 * @param {unknown} packageName
 * @returns {string | null}
 */
export function moduleFileName(packageName) {
  if (typeof packageName !== 'string') return null;
  const scoped = /^@([a-z][a-z0-9]*)\/([a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/.exec(packageName);
  const base = scoped === null ? packageName : `${scoped[1]}-${scoped[2]}`;
  return VENDOR_NAME.test(base) ? base : null;
}

/**
 * The nub's package name, from its `package.json`, and the path of its built module.
 *
 * @param {string | URL} dir
 */
export function nubLayout(dir) {
  const root = toPath(dir);
  const { name } = readJson(join(root, 'package.json'));
  assert.equal(typeof name, 'string', `${root}/package.json has no name`);
  const base = moduleFileName(name);
  assert.ok(base !== null, `${root}/package.json: ${name} carries no vendor prefix (MODULE-012)`);
  return { root, name, module: join(root, 'dist', `${base}.js`) };
}

/** What a widget made before the catalog folders were renamed is told. Install reuses these. */
export const OLD_AUTHORING_MESSAGE =
  'i18n/ is now authoring/: rename the folder of form labels and descriptions.';
export const OLD_MESSAGES_MESSAGE =
  'src/i18n/ is now src/messages/: rename the folder of learner strings.';

/**
 * Problems for a widget still on the old catalog layout: `i18n/` with no `authoring/`, and
 * `src/i18n/` with no `src/messages/`.
 *
 * @param {string} root The widget's directory.
 * @returns {string[]}
 */
export function oldLayoutProblems(root) {
  const problems = [];
  if (existsSync(join(root, 'i18n')) && !existsSync(join(root, 'authoring'))) {
    problems.push(OLD_AUTHORING_MESSAGE);
  }
  if (existsSync(join(root, 'src', 'i18n')) && !existsSync(join(root, 'src', 'messages'))) {
    problems.push(OLD_MESSAGES_MESSAGE);
  }
  return problems;
}

/** What a nub still passing `demoConfig` is told. */
export const DEMO_CONFIG_MOVED_MESSAGE =
  'demoConfig now lives in examples/default.json. Move the object there as ' +
  '{"label": "Default", "config": …} and drop it from this call.';

/**
 * Every static check, over a nub's files, as `{name, run}` pairs. `run` returns problems.
 *
 * @param {{dir: string | URL, demoConfig?: unknown}} options `demoConfig` is the old way to
 *   name the demo config; passing it is now a problem that says where it moved.
 * @returns {Array<{name: string, run: () => string[]}>}
 */
export function staticChecks({ dir, demoConfig }) {
  const { root, module } = nubLayout(dir);
  const schema = () => readJson(join(root, 'form-schema.json'));
  const tokensOrUndefined = () =>
    existsSync(join(root, 'tokens.json')) ? readJson(join(root, 'tokens.json')) : undefined;
  const tokens = () => tokensOrUndefined() ?? {};
  const catalogDirs = ['authoring', join('src', 'messages')];

  return [
    {
      name: 'the form schema verifies, states a configVersion and bounds required text (F-49)',
      run: () => guarded(() => checkFormSchema(schema())),
    },
    {
      name: 'every catalog is a flat map of strings with no comment keys (F-39)',
      run: () =>
        guarded(() => {
          const problems = [];
          const moved = oldLayoutProblems(root);
          problems.push(...moved);
          if (!existsSync(join(root, 'authoring', 'en.json')) && moved.length === 0) {
            problems.push('authoring/en.json is missing.');
          }
          for (const catalogDir of catalogDirs) {
            for (const file of jsonFilesIn(join(root, catalogDir))) {
              const label = join(catalogDir, file);
              problems.push(...checkCatalog(readJson(join(root, label)), label));
            }
          }
          return problems;
        }),
    },
    {
      name: 'every x-grout label and description key resolves in authoring/en.json (FORM-029)',
      run: () =>
        guarded(() => {
          // An old-layout widget is told once, by the catalog check, that its folders moved.
          if (oldLayoutProblems(root).length > 0) return [];
          return checkCatalogKeys(schema(), readJson(join(root, 'authoring', 'en.json')));
        }),
    },
    {
      name: 'the element manifest declares the element and its exports, and ships unchanged (AUTHORING-004)',
      run: () =>
        guarded(() => {
          const source = readFileSync(join(root, 'custom-elements.json'));
          const problems = checkElementManifest(JSON.parse(source.toString('utf8')));
          const shipped = join(root, 'dist', 'custom-elements.json');
          if (!existsSync(shipped)) {
            problems.push('dist/custom-elements.json was not emitted: build the nub first.');
          } else if (
            !isDeepStrictEqual(
              readJson(shipped),
              withTokens(JSON.parse(source.toString('utf8')), tokensOrUndefined()),
            )
          ) {
            // Parsed, not byte for byte: `@webnubs/build-config` re-emits the manifest with
            // sorted keys so the build is deterministic, so the bytes differ by design and the
            // content must not. The one addition is tokens.json, as `cssProperties`.
            problems.push(
              'dist/custom-elements.json says something custom-elements.json and tokens.json do not.',
            );
          }
          return problems;
        }),
    },
    {
      name: `the built module imports only host-provided modules and reads no preference (MODULE-001, A11Y-012)`,
      run: () =>
        guarded(() => {
          if (!existsSync(module))
            return [`${relative(root, module)} was not emitted: build the nub first.`];
          return checkBuiltModule(readFileSync(module, 'utf8'));
        }),
    },
    {
      name: 'examples/default.json exists: the demo config the configured grade mounts',
      run: () =>
        guarded(() => {
          const problems = [];
          if (demoConfig !== undefined) problems.push(DEMO_CONFIG_MOVED_MESSAGE);
          if (!existsSync(join(root, 'examples', 'default.json'))) {
            problems.push('examples/default.json is missing.');
          }
          return problems;
        }),
    },
    {
      name: 'every example is well formed and its config validates against the form schema (FORM-026)',
      run: () =>
        guarded(() =>
          readExamples(root).flatMap(({ file, example }) =>
            checkExample(example, schema(), file, tokens()),
          ),
        ),
    },
    {
      name: 'tokens.json declares every custom property the CSS reads, with matching defaults',
      run: () =>
        guarded(() => {
          const declared = tokens();
          const stylesheets = stylesheetsOf(root);
          return [
            ...(existsSync(join(root, 'tokens.json')) ? checkTokensFile(declared) : []),
            ...checkTokenUse(stylesheets, declared),
          ];
        }),
    },
  ];
}

// ── Conformance ─────────────────────────────────────────────────────────────────────────

/** The engines to grade in: `NUB_ENGINES`, comma-separated, else all three. */
export const engines = () =>
  (process.env.NUB_ENGINES ?? 'chromium,firefox,webkit')
    .split(',')
    .map((engine) => engine.trim())
    .filter(Boolean);

/** The uncooperative host's seed: `NUB_SEED`, else a fixed one, so a failure reproduces. */
export const seed = () => process.env.NUB_SEED ?? '260928';

/** The CLI's exit codes that are verdicts. 2, 3 and 4 are not statements about the widget. */
const VERDICT_EXITS = new Set([0, 1]);

/**
 * Run the conformance CLI once and settle with its exit code and output.
 *
 * @param {string[]} args
 * @returns {Promise<{status: number|null, signal: string|null, stdout: string, stderr: string}>}
 */
function runCli(args) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [CONFORMANCE_CLI, ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => (stdout += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk) => (stderr += chunk));
    child.on('error', reject);
    child.on('close', (status, signal) => resolvePromise({ status, signal, stdout, stderr }));
  });
}

/**
 * Whether a package is this project's own, and so may suggest a `webnubs-` tag (MODULE-013).
 * The npm scope decides it: only this project can publish under `@webnubs/`.
 *
 * @param {string} packageName
 */
export const isFirstParty = (packageName) => packageName.startsWith('@webnubs/');

/**
 * The conformance CLI's arguments for one widget-tier run. `hostile-isolated` adds
 * `--hostile --isolated --seed <seed>`; `firstParty` adds `--first-party`, which lifts the
 * reserved-prefix rule for the project's own widgets.
 *
 * @param {{module: string, engine: string, mode: string, json: string, seed: string, firstParty?: boolean}} options
 * @returns {string[]}
 */
export function tierArgs({ module, engine, mode, json, seed: runSeed, firstParty = false }) {
  const args = [module, '--engine', engine, '--json', json];
  if (mode === 'hostile-isolated') args.push('--hostile', '--isolated', '--seed', String(runSeed));
  else if (mode !== 'plain') throw new Error(`unknown widget-tier mode "${mode}"`);
  if (firstParty) args.push('--first-party');
  return args;
}

/**
 * Grade a built module with the conformance CLI's widget tier, in one engine.
 *
 * `mode` is `plain`, or `hostile-isolated`, which adds `--hostile --isolated --seed <seed>`
 * so CHANNEL-020 and CHANNEL-021 are graded rather than reported as not determined. Exit 0 or
 * 1 is a verdict and is read from the `--json` results; exit 2, 3 or 4 is an error, thrown
 * with the suite's stderr, because none of them says anything about the widget.
 *
 * @param {{module: string, engine: string, mode: 'plain'|'hostile-isolated', resultsDir: string, seed?: string, firstParty?: boolean}} options
 * @returns {Promise<{engine: string, mode: string, pass: number, fail: number, cantTell: number, failed: string[], stdout: string}>}
 */
export async function runWidgetTier({
  module,
  engine,
  mode,
  resultsDir,
  seed: runSeed = seed(),
  firstParty = false,
}) {
  mkdirSync(resultsDir, { recursive: true });
  const json = join(resultsDir, `conformance-${engine}-${mode}.json`);
  const run = await runCli(tierArgs({ module, engine, mode, json, seed: runSeed, firstParty }));
  if (!VERDICT_EXITS.has(run.status)) {
    throw new Error(
      `the conformance CLI ended with exit ${run.status ?? run.signal}, which is not a verdict ` +
        `(${engine}, ${mode}):\n${run.stderr || run.stdout}`,
    );
  }

  const results = readJson(json);
  const counts = { pass: 0, fail: 0, cantTell: 0 };
  const failed = [];
  for (const entry of results) {
    if (entry.outcome in counts) counts[entry.outcome] += 1;
    if (entry.outcome === 'fail') failed.push(entry.requirementId);
  }
  return { engine, mode, ...counts, failed, stdout: run.stdout };
}

/**
 * Grade A11Y-020 over the CONFIGURED nub, in each engine, through the suite's own server and
 * its own exported tier (F-14). See the header.
 *
 * @param {{module: string, config: unknown, engines?: string[], seed?: string}} options
 * @returns {Promise<Array<{engine: string, outcome: string, passedNodes: unknown, detail: unknown}>>}
 */
export async function gradeConfigured({
  module,
  config,
  engines: list = engines(),
  seed: runSeed = seed(),
}) {
  // Imported here, not at the top, so the static checks never pay for a browser driver.
  const { default: playwright } = await import('playwright');
  const { startServer } = await import('@webnubs/conformance/server');
  const { assertAutomatedAccessibility } = await import('@webnubs/conformance/assertions');

  const widget = realpathSync(module);
  const widgetRoot = dirname(widget);
  const widgetUrl = `/widget/${widget.slice(widgetRoot.length + 1)}`;
  const server = await startServer({ port: 0, widget, widgetRoot });
  const outcomes = [];
  try {
    for (const engine of list) {
      const browser = await playwright[engine].launch();
      try {
        const context = await browser.newContext({ baseURL: server.url });
        try {
          const result = await assertAutomatedAccessibility(context, widgetUrl, {
            seed: runSeed,
            engine,
            config,
          });
          const detail = result.detail ?? {};
          outcomes.push({
            engine,
            outcome: result.outcome,
            passedNodes: typeof detail === 'string' ? undefined : detail.passedNodes,
            detail,
          });
        } finally {
          await context.close();
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
  return outcomes;
}

// ── The one call a nub makes ────────────────────────────────────────────────────────────

/**
 * Register the distribution suite for a nub: every static check, the widget tier in each
 * engine plain and hostile/isolated, and the configured A11Y-020 grade.
 *
 * @param {{dir: string | URL, demoConfig?: unknown}} options The demo config is
 *   `examples/default.json`; a `demoConfig` here fails a static check that says so.
 */
export function describeNubDistribution({ dir, demoConfig }) {
  const { root, name, module } = nubLayout(dir);
  const resultsDir = join(root, 'test-results');

  describe(`${name}: distribution`, () => {
    for (const check of staticChecks({ dir: root, demoConfig })) {
      test(check.name, () => {
        assert.deepEqual(check.run(), [], check.name);
      });
    }
  });

  describe(`${name}: conformance`, () => {
    for (const engine of engines()) {
      for (const mode of /** @type {const} */ (['plain', 'hostile-isolated'])) {
        test(`widget tier, ${engine}, ${mode}: 0 fail`, async () => {
          const run = await runWidgetTier({
            module,
            engine,
            mode,
            resultsDir,
            firstParty: isFirstParty(name),
          });
          console.log(
            `widget tier ${engine} ${mode}: pass ${run.pass}, fail ${run.fail}, cantTell ${run.cantTell}` +
              (run.failed.length > 0 ? `; failed ${run.failed.join(', ')}` : ''),
          );
          assert.equal(
            run.fail,
            0,
            `${engine} ${mode} failed ${run.failed.join(', ')}\n${run.stdout}`,
          );
          assert.ok(run.pass > 0, `${engine} ${mode} passed nothing, so nothing was graded`);
        });
      }
    }

    test('configured A11Y-020 grade passes in every engine (F-14)', async () => {
      const outcomes = await gradeConfigured({
        module,
        config: readExample(root, 'default').config,
      });
      for (const { engine, outcome, passedNodes, detail } of outcomes) {
        console.log(`configured A11Y-020 ${engine}: ${outcome}, passedNodes ${passedNodes}`);
        if (outcome !== 'pass') console.log(JSON.stringify(detail));
      }
      assert.deepEqual(
        outcomes.map(({ engine, outcome }) => `${engine}: ${outcome}`),
        engines().map((engine) => `${engine}: pass`),
      );
    });
  });
}
