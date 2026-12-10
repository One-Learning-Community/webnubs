import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

// Two pages from one build. The gallery page runs the viewer and imports no Vue; the
// editor page carries Vue, the studio editor, and the widgets it previews.
// `test/page.test.js` checks the gallery page's built graph for Vue.
/**
 * The dev server only: allow inline styles in the served pages' content policy.
 *
 * `vite dev` injects every CSS file as a `<style>` element, which the pages' own policy
 * (`style-src 'self'`) refuses. The build emits CSS files, so the built pages keep the
 * strict policy; `test/page.test.js` holds the source HTML to it.
 *
 * @returns {import('vite').Plugin}
 */
function devStylePolicy() {
  return {
    name: 'gallery-dev-style-policy',
    apply: 'serve',
    transformIndexHtml: (html) => html.replace("style-src 'self';", "style-src 'self' 'unsafe-inline';"),
  };
}

export default defineConfig({
  base: './',
  plugins: [
    devStylePolicy(),
    vue({
      template: {
        compilerOptions: {
          // Widget elements in the preview are custom elements; the studio's own
          // components are `Wn`-prefixed Vue components.
          isCustomElement: (tag) => tag.includes('-') && !tag.startsWith('Wn'),
        },
      },
    }),
  ],
  build: {
    target: 'es2022',
    outDir: 'dist',
    rollupOptions: { input: { index: 'index.html', editor: 'editor.html' } },
    sourcemap: true,
    minify: 'oxc',
  },
});
