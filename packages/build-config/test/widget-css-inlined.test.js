// Every widget keeps its stylesheet as a plain `src/styles.css`, imported with `?inline` and folded
// into the one ES module at build time. This guards what that build produces: no stray .css file,
// no `?inline` specifier left behind, no CSS comment shipped, and the CSS really is in the module.
//
// It reads each widget's BUILT module, so it needs `pnpm build` first. A missing `dist/` is a
// failure with that instruction, never a skip: a guard that quietly skips when nothing was built
// passes on exactly the day it is needed.
//
// Comment check: bundler annotations (`/* @__PURE__ */`) legitimately contain `/*` elsewhere in
// the module, so it is scoped to the string literal that holds the CSS.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const WIDGETS = join(ROOT, 'widgets');

/** The widgets that must each be covered, so the discovery below cannot pass vacuously. */
const REQUIRED = [
  'container',
  'fill-blanks',
  'flashcard',
  'matching',
  'mcq',
  'ordering',
  'rating',
  'short-answer',
  'true-false',
];

const widgets = readdirSync(WIDGETS)
  .filter((name) => existsSync(join(WIDGETS, name, 'src', 'styles.css')))
  .sort();

/** The first class selector in the stylesheet, comments removed. */
function firstClassSelector(css) {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, ' ');
  const found = code.match(/\.[A-Za-z_][\w-]*/);
  if (!found) throw new Error('no class selector found in styles.css');
  return found[0];
}

/** Every double-quoted JavaScript string literal in the module that is long enough to be CSS. */
function longStringLiterals(code) {
  return code.match(/"(?:[^"\\\n]|\\.)*"/g)?.filter((s) => s.length > 200) ?? [];
}

describe('widget stylesheets are inlined into the built module', () => {
  it('covers every widget that has a src/styles.css, at least the nine known ones', () => {
    expect(widgets.length).toBeGreaterThanOrEqual(9);
    for (const name of REQUIRED) expect(widgets, name).toContain(name);
  });

  describe.each(widgets)('%s', (name) => {
    const dist = join(WIDGETS, name, 'dist');
    const css = readFileSync(join(WIDGETS, name, 'src', 'styles.css'), 'utf8');

    /** @returns {string} the built module's text, or a failure that says to build first. */
    function builtModule() {
      if (!existsSync(dist)) {
        throw new Error(`widgets/${name}/dist is missing: run \`pnpm build\` first`);
      }
      const modules = readdirSync(dist).filter((f) => f.endsWith('.js') && !f.endsWith('.map'));
      if (modules.length !== 1) {
        throw new Error(
          `widgets/${name}/dist should hold one module, found [${modules.join(', ')}]; run \`pnpm build\``,
        );
      }
      return readFileSync(join(dist, modules[0]), 'utf8');
    }

    it('has no .css file in dist', () => {
      builtModule();
      const stray = readdirSync(dist, { recursive: true }).filter((f) =>
        String(f).endsWith('.css'),
      );
      expect(stray).toEqual([]);
    });

    it('has no ?inline specifier in the module', () => {
      expect(builtModule()).not.toContain('?inline');
    });

    it('carries the stylesheet, without any CSS comment inside it', () => {
      const built = builtModule();
      const selector = firstClassSelector(css);
      const holding = longStringLiterals(built).filter((s) => s.includes(selector));
      expect(holding.length, `no string literal in the module holds ${selector}`).toBeGreaterThan(
        0,
      );
      for (const literal of holding) expect(literal).not.toContain('/*');
    });
  });
});
