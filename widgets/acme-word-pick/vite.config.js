// Build configuration for acme-word-pick. Rozie compiles `WordPick.rozie` to Solid TSX first,
// then Solid's JSX compiler takes it like any other component.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createWidgetBuildConfig } from '@webnubs/build-config';
import Rozie from '@rozie/unplugin/vite';
import solid from 'vite-plugin-solid';

/**
 * Rozie's options, shared with vitest.config.ts.
 *
 * `styleTarget: 'root'` puts the view's `<style>` in the shadow root it renders into, as an
 * adopted sheet, instead of `document.head` (where it would miss the widget and leak onto the
 * host page). `sidecar: false` stops Rozie writing a `.d.rozie.ts` file into `src/` on every build.
 */
export const ROZIE = { target: 'solid', sidecar: false, solid: { styleTarget: 'root' } };

/**
 * Where a view's `<components>` find shared `.rozie` components. Rozie reads a package path there
 * (`@webnubs/markdown-dom/Markdown.rozie`) as a separately published compiled package, so shared
 * components are named through an `@/` alias, which Rozie leaves to the bundler, and the alias
 * points at the installed package's source.
 */
const require = createRequire(import.meta.url);
const sourceOf = (name) => join(dirname(require.resolve(`${name}/package.json`)), 'src');
export const ROZIE_ALIASES = { '@/markdown-dom': sourceOf('@webnubs/markdown-dom') };
export const rozieAliases = {
  name: 'rozie-aliases',
  config: () => ({ resolve: { alias: ROZIE_ALIASES } }),
};

export default createWidgetBuildConfig({
  entry: 'src/index.js',
  name: 'acme-word-pick',
  root: import.meta.dirname,
  plugins: [rozieAliases, Rozie(ROZIE), solid()],
});
