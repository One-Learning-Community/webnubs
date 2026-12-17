// Every module this repository ships is fully minified: no comments, no region markers, except
// the licence comments of the libraries it bundles (`@license`, `@preserve`, `/*!`), which their
// licences require to travel with the code (Dan, 2026-12-17).
//
// The factory asks for `oxc`, but Vite 8 turns whitespace removal off for library ES builds
// (Rolldown's `output.minify` becomes `{codegen: false}`), so a module kept its comments and its
// indentation and gzip was left to absorb them. The factory now asks Rolldown for full
// minification itself. This reads the BUILT bytes rather than a config object, because a
// package that overrides `rollupOptions.output` would drop the setting and still pass a config
// assertion. Source maps are published beside each module, so nothing a stack trace needs is lost.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));

/** The packages whose dist this repository builds and ships, besides the widgets. */
const PACKAGES = [
  'packages/host-runtime',
  'packages/player',
  'packages/markdown',
  'packages/viewer',
  'packages/editor',
  'packages/studio-editor',
];

function distDirectories() {
  const widgets = execFileSync('git', ['ls-files', 'widgets/*/package.json'], {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean)
    .map((manifest) => dirname(manifest));
  return [...widgets, ...PACKAGES].map((directory) => join(ROOT, directory, 'dist'));
}

/**
 * What full minification leaves no trace of: a comment line, a doc comment, or a bundler region
 * marker. Indentation is not on the list, because a Lit `html` template keeps its markup's
 * whitespace: it is string content, and the minifier must not touch it.
 */
/** A licence comment, which full minification keeps on purpose. */
const LEGAL = /@license|@preserve|^\/\*\*?!|^\/\/!/;

function unminified(text) {
  const lines = text.split('\n');
  return {
    comments: lines.filter((line) => /^\s*\/\/(?!# sourceMappingURL=)(?!!)/.test(line)).length,
    docs: (text.match(/\/\*\*[\s\S]*?\*\//g) ?? []).filter((comment) => !LEGAL.test(comment)).length,
    regions: lines.filter((line) => line.startsWith('//#region')).length,
  };
}

describe('every shipped module is fully minified', () => {
  const directories = distDirectories();

  it('found built modules to read', () => {
    // Anti-vacuity: a run before any build reads nothing and passes.
    for (const directory of directories) {
      expect(existsSync(directory), `${directory} is not built (run pnpm build)`).toBe(true);
    }
    expect(directories.length).toBeGreaterThanOrEqual(15);
  });

  it('keeps no comments and no region markers', () => {
    const offenders = [];
    for (const directory of directories) {
      for (const name of readdirSync(directory).filter((file) => file.endsWith('.js'))) {
        const path = join(directory, name);
        const { comments, docs, regions } = unminified(readFileSync(path, 'utf8'));
        if (comments > 0 || docs > 0 || regions > 0) {
          offenders.push(
            `${path.slice(ROOT.length)}: ${comments} comment lines, ${docs} doc comments, ${regions} regions`,
          );
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('keeps the licence comments of the libraries it bundles', () => {
    // SortableJS (MIT) is bundled into the editor; Lit (BSD-3-Clause) into the host runtime.
    const editor = readFileSync(join(ROOT, 'packages/editor/dist/editor.js'), 'utf8')
      + readdirSync(join(ROOT, 'packages/editor/dist'))
        .filter((name) => /^shared-.*\.js$/.test(name))
        .map((name) => readFileSync(join(ROOT, 'packages/editor/dist', name), 'utf8'))
        .join('');
    expect(editor).toMatch(/Sortable 1\.15\.7[\s\S]*?@license MIT/);
    const lit = readFileSync(join(ROOT, 'packages/host-runtime/dist/lit-html.js'), 'utf8');
    expect(lit).toContain('SPDX-License-Identifier: BSD-3-Clause');
  });
});
