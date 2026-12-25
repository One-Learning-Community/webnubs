// Every reference widget and both nub-kit templates ship a `grout.json` (MODULE-033), and
// it is held to the package beside it: the descriptor is hand-written, so this test is what
// keeps it from drifting off the package's name, files and imports.
//
// EXTERNALS ARE READ FROM THE BUILT MODULE, NOT FROM A BUILD LIST. `@webnubs/build-config`
// externalises by prefix and regex (`/^@webnubs\/widget-base\/.+/`), so there is no fixed
// list to compare against. What a host must resolve is the set of bare specifiers the built
// module imports, and that is what the descriptor lists. The template has no dist, so its
// descriptor is checked against the bare imports in its source that the build would
// externalise.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkDescriptor } from '../src/descriptor.js';
import { DEFAULT_EXTERNAL } from '../../build-config/index.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const read = (/** @type {string} */ path) => JSON.parse(readFileSync(path, 'utf8'));

/** @param {string} text */
function bareImports(text) {
  const found = new Set();
  // Static imports and re-exports start a statement (a line, or after a `;` or `}` in a fully
  // minified module); a dynamic import names its specifier as a literal. A bare `from "x"` inside
  // a bundled string starts no statement, so it is not read.
  const pattern =
    /(?:^|[;}])\s*(?:import|export)\b[^;"'\n]*?\bfrom\s*(["'])([^"']+)\1|(?:^|[;}])\s*import\s*(["'])([^"']+)\3|\bimport\(\s*(["'])([^"']+)\5\s*\)/gm;
  for (const match of text.matchAll(pattern)) {
    const specifier = match[2] ?? match[4] ?? match[6];
    if (!specifier.startsWith('.') && !specifier.startsWith('/') && !/^[a-z]+:/i.test(specifier)) {
      found.add(specifier);
    }
  }
  return found;
}

/** @param {string} specifier */
const isExternal = (specifier) =>
  DEFAULT_EXTERNAL.some((rule) =>
    rule instanceof RegExp ? rule.test(specifier) : rule === specifier,
  );

/** The descriptor's named files, with the role each holds. */
function namedFiles(/** @type {Record<string, any>} */ descriptor) {
  const named = [];
  for (const key of ['module', 'elementManifest', 'formSchema', 'migrations']) {
    if (key in descriptor) named.push(descriptor[key]);
  }
  named.push(...Object.values(descriptor.catalogs ?? {}));
  if (descriptor.authoring) named.push(descriptor.authoring.module);
  return /** @type {string[]} */ (named);
}

/**
 * Every `x-grout.element` a form schema carries, wherever it sits.
 *
 * @param {unknown} node
 * @returns {string[]}
 */
function namedElements(node) {
  if (node === null || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(namedElements);
  const own = /** @type {Record<string, any>} */ (node)['x-grout']?.element;
  return [
    ...(typeof own === 'string' ? [own] : []),
    ...Object.entries(node).flatMap(([key, value]) =>
      key === 'x-grout' ? [] : namedElements(value),
    ),
  ];
}

/** @param {string[]} files @param {string} path */
const covered = (files, path) =>
  files.some((entry) => path === entry || path.startsWith(`${entry.replace(/\/$/, '')}/`));

/**
 * @param {Record<string, any>} descriptor
 * @param {Record<string, any>} pkg
 * @param {string} dir
 */
function holdToPackage(descriptor, pkg, dir) {
  expect(checkDescriptor(descriptor)).toEqual({ valid: true, faults: [] });
  expect(descriptor.name).toBe(pkg.name);
  expect(pkg.files).toContain('grout.json');
  for (const path of namedFiles(descriptor)) {
    expect(covered(pkg.files, path), `${path} is not under package.json "files"`).toBe(true);
  }
  expect(covered(pkg.files, descriptor.module)).toBe(true);
  return dir;
}

/**
 * Hold a distribution's authoring module and form schema to each other (MODULE-042, MODULE-043).
 *
 * @param {string} dir
 * @param {Record<string, any>} descriptor
 * @returns {Set<string>} The authoring module's bare imports; empty when there is none.
 */
function holdAuthoring(dir, descriptor) {
  const imports = new Set();
  if (descriptor.authoring) {
    const authoring = join(dir, descriptor.authoring.module);
    expect(existsSync(authoring), `${descriptor.authoring.module} is not built`).toBe(true);
    const source = readFileSync(authoring, 'utf8');
    for (const specifier of bareImports(source)) imports.add(specifier);
    // One file, which registers nothing. Every way of writing a relative specifier: a `from`
    // clause, a bare `import './x'`, and a dynamic `import('./x')`.
    expect(source, 'the authoring module imports by relative specifier').not.toMatch(
      /\b(?:from|import)\s*\(?\s*['"]\.{1,2}\//,
    );
    expect(source, 'the authoring module registers an element').not.toMatch(
      /customElements\s*\.\s*define\s*\(/,
    );
    expect(source, 'the authoring module has no customFields export').toMatch(
      /export\s+(?:const|let|var)\s+customFields\b|export\s*\{[^}]*\bcustomFields\b/,
    );
  }
  // Every element the form schema names is one the descriptor supplies.
  if (descriptor.formSchema) {
    const supplied = descriptor.authoring?.elements ?? [];
    for (const tag of namedElements(read(join(dir, descriptor.formSchema)))) {
      expect(supplied, `the form schema names <${tag}>`).toContain(tag);
    }
  }
  return imports;
}

const widgets = readdirSync(join(ROOT, 'widgets'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

describe('widgets/*/grout.json', () => {
  it('covers every widget directory', () => {
    expect(widgets.length).toBeGreaterThan(0);
  });

  for (const widget of widgets) {
    it(`${widget}: a valid descriptor, held to its package and its built module`, () => {
      const dir = join(ROOT, 'widgets', widget);
      expect(existsSync(join(dir, 'grout.json')), 'grout.json is missing').toBe(true);
      const descriptor = read(join(dir, 'grout.json'));
      const pkg = read(join(dir, 'package.json'));
      holdToPackage(descriptor, pkg, dir);

      for (const path of namedFiles(descriptor).filter((file) => !file.startsWith('dist/'))) {
        expect(existsSync(join(dir, path)), `${path} does not exist`).toBe(true);
      }
      const built = join(dir, descriptor.module);
      expect(existsSync(built), `${descriptor.module} is not built (run pnpm build)`).toBe(true);
      // The theming tokens are added only to the build's copy of the element manifest
      // (build-config's withTokens), so a widget with tokens.json must name that copy: the
      // root source copy would install with no tokens.
      if (existsSync(join(dir, 'tokens.json'))) {
        const manifestPath = descriptor.elementManifest;
        expect(manifestPath, 'a widget with tokens.json names an element manifest').toBeTypeOf(
          'string',
        );
        const named = join(dir, manifestPath);
        expect(existsSync(named), `${manifestPath} is not built (run pnpm build)`).toBe(true);
        const declared = read(named).modules.flatMap((/** @type {any} */ m) =>
          (m.declarations ?? []).flatMap((/** @type {any} */ d) => d.cssProperties ?? []),
        );
        expect(
          declared.length,
          `${manifestPath} declares no cssProperties; the descriptor names a copy without the tokens`,
        ).toBeGreaterThan(0);
      }
      // One `externals` list for the distribution: the widget module's bare imports and, where
      // there is one, the authoring module's (MODULE-042).
      const importedBy = new Set(bareImports(readFileSync(built, 'utf8')));
      for (const specifier of holdAuthoring(dir, descriptor)) importedBy.add(specifier);
      const imported = [...importedBy].sort();
      expect([...descriptor.externals].sort()).toEqual(imported);
      for (const specifier of imported) expect(isExternal(specifier)).toBe(true);
    });
  }
});

describe('apps/php-host/nubs/*/grout.json', () => {
  // The host's own hand-written sample widgets. One of them, acme-swatch, is the repository's
  // only distribution with an authoring module, so it is what the checks above are run on.
  const nubsDir = join(ROOT, 'apps/php-host/nubs');
  const nubs = readdirSync(nubsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(nubsDir, entry.name, 'grout.json')))
    .map((entry) => entry.name)
    .sort();

  it('includes a distribution with an authoring module', () => {
    expect(nubs.some((nub) => 'authoring' in read(join(nubsDir, nub, 'grout.json')))).toBe(true);
  });

  for (const nub of nubs) {
    it(`${nub}: a valid descriptor whose files exist, held to its authoring module`, () => {
      const dir = join(nubsDir, nub);
      const descriptor = read(join(dir, 'grout.json'));
      expect(checkDescriptor(descriptor)).toEqual({ valid: true, faults: [] });
      for (const path of namedFiles(descriptor)) {
        expect(existsSync(join(dir, path)), `${path} does not exist`).toBe(true);
      }
      const imported = new Set(bareImports(readFileSync(join(dir, descriptor.module), 'utf8')));
      for (const specifier of holdAuthoring(dir, descriptor)) imported.add(specifier);
      expect([...descriptor.externals].sort()).toEqual([...imported].sort());
    });
  }
});

describe('nub-kit template grout.json', () => {
  const NAME = 'acme-true-false';
  const TITLE = 'True false';

  for (const framework of ['lit', 'solid']) {
    it(`${framework}: valid once the placeholders are filled, held to the template package`, () => {
      const dir = join(ROOT, 'packages/nub-kit/template', framework);
      expect(existsSync(join(dir, 'grout.json')), 'grout.json is missing').toBe(true);
      const fill = (/** @type {string} */ text) =>
        text.replaceAll('__NUB_NAME__', NAME).replaceAll('__NUB_TITLE__', TITLE);
      const descriptor = JSON.parse(fill(readFileSync(join(dir, 'grout.json'), 'utf8')));
      const pkg = JSON.parse(fill(readFileSync(join(dir, 'package.json'), 'utf8')));
      holdToPackage(descriptor, pkg, dir);

      expect(descriptor.module).toBe(`dist/${NAME}.js`);
      expect(descriptor.title).toBe(TITLE);
      for (const path of namedFiles(descriptor).filter((file) => !file.startsWith('dist/'))) {
        const present = [dir, join(dir, '..', 'shared')].some((base) =>
          existsSync(join(base, path)),
        );
        expect(present, `${path} is in neither the ${framework} nor the shared template`).toBe(
          true,
        );
      }

      // Every specifier the source imports that the build externalises is declared, and
      // nothing is declared that the build would not externalise.
      const sources = [join(dir, 'src'), join(dir, '..', 'shared', 'src')].flatMap((base) =>
        readdirSync(base)
          .filter((file) => /\.jsx?$/.test(file))
          .map((file) => join(base, file)),
      );
      const direct = new Set(
        sources.flatMap((file) => [...bareImports(readFileSync(file, 'utf8'))]),
      );
      for (const specifier of direct) {
        if (isExternal(specifier)) expect(descriptor.externals).toContain(specifier);
      }
      // The bundled markdown-dom imports the parser, and compiled Solid JSX imports solid-js/web.
      if (direct.has('@webnubs/markdown-dom'))
        expect(descriptor.externals).toContain('@webnubs/markdown');
      if (framework === 'solid') expect(descriptor.externals).toContain('solid-js/web');
      for (const specifier of descriptor.externals) expect(isExternal(specifier)).toBe(true);
    });
  }
});
