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
import { parseAst } from 'vite';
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
  'true-false-solid',
];

/**
 * The stylesheet a widget ships: its own `src/styles.css`, or the one its source imports with
 * `?inline` from another package (true-false-solid takes true-false's).
 * @returns {string | null} the CSS file's path, or null when the widget has none.
 */
function cssSourceOf(name) {
  const own = join(WIDGETS, name, 'src', 'styles.css');
  if (existsSync(own)) return own;
  const src = join(WIDGETS, name, 'src');
  if (!existsSync(src)) return null;
  for (const file of readdirSync(src).filter((f) => f.endsWith('.js') || f.endsWith('.jsx'))) {
    const text = readFileSync(join(src, file), 'utf8');
    const found = text.match(/from\s+['"](@webnubs\/[\w-]+)\/styles\?inline['"]/);
    if (found) {
      const dir = found[1].replace('@webnubs/', '');
      const css = join(ROOT, 'packages', dir, 'src', 'styles.css');
      const widgetCss = join(WIDGETS, dir.replace(/^widget-/, ''), 'src', 'styles.css');
      if (existsSync(css)) return css;
      if (existsSync(widgetCss)) return widgetCss;
    }
  }
  return null;
}

/** The file name of a widget's authoring module in `dist`, from its descriptor, or null. */
function authoringModuleOf(name) {
  const descriptor = join(WIDGETS, name, 'grout.json');
  if (!existsSync(descriptor)) return null;
  const module = JSON.parse(readFileSync(descriptor, 'utf8')).authoring?.module;
  return typeof module === 'string' ? module.replace(/^dist\//, '') : null;
}

const widgets = readdirSync(WIDGETS)
  .filter((name) => cssSourceOf(name) !== null)
  .sort();

/** The first class selector in the stylesheet, comments removed. */
function firstClassSelector(css) {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, ' ');
  const found = code.match(/\.[A-Za-z_][\w-]*/);
  if (!found) throw new Error('no class selector found in styles.css');
  return found[0];
}

/**
 * Every string the module holds: string literals, and each piece of a template literal. Read
 * from the parsed module rather than by pattern, because a fully minified module picks its own
 * quotes, and a stylesheet with a newline in it becomes a template literal whose backticks a
 * pattern cannot pair reliably.
 */
function stringLiterals(code) {
  const found = [];
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node === null || typeof node !== 'object') return;
    if (node.type === 'Literal' && typeof node.value === 'string') found.push(node.value);
    if (node.type === 'TemplateElement') found.push(node.value.cooked ?? node.value.raw);
    for (const value of Object.values(node)) if (value && typeof value === 'object') walk(value);
  };
  walk(parseAst(code));
  return found;
}

describe('widget stylesheets are inlined into the built module', () => {
  it('covers every widget that has a stylesheet, at least the ten known ones', () => {
    expect(widgets.length).toBeGreaterThanOrEqual(10);
    for (const name of REQUIRED) expect(widgets, name).toContain(name);
  });

  describe.each(widgets)('%s', (name) => {
    const dist = join(WIDGETS, name, 'dist');
    const css = readFileSync(cssSourceOf(name), 'utf8');

    /** @returns {string} the built module's text, or a failure that says to build first. */
    function builtModule() {
      if (!existsSync(dist)) {
        throw new Error(`widgets/${name}/dist is missing: run \`pnpm build\` first`);
      }
      // The widget module only. A widget with its own editor control ships a second file, its
      // authoring module, which its descriptor names; that one is not the learner's.
      const authoring = authoringModuleOf(name);
      const modules = readdirSync(dist).filter(
        (f) => f.endsWith('.js') && !f.endsWith('.map') && f !== authoring,
      );
      if (modules.length !== 1) {
        throw new Error(
          `widgets/${name}/dist should hold one widget module, found [${modules.join(', ')}]; run \`pnpm build\``,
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
      // A literal holding the selector followed by its rule. Not a length floor alone: a widget
      // whose view styles live in a `.rozie` <style> block (acme-word-pick) ships a short shell
      // stylesheet of its own.
      const holding = stringLiterals(built).filter((s) => s.includes(`${selector}{`));
      expect(holding.length, `no string literal in the module holds ${selector}`).toBeGreaterThan(
        0,
      );
      for (const literal of holding) expect(literal).not.toContain('/*');
    });
  });
});
