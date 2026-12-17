// Build configuration for acme-word-pick. SPIKE: Rozie compiles `WordPick.rozie` to Solid TSX
// first, then Solid's JSX compiler takes it like any other component.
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

export default createWidgetBuildConfig({
  entry: 'src/index.jsx',
  name: 'acme-word-pick',
  root: import.meta.dirname,
  plugins: [Rozie(ROZIE), solid()],
});
