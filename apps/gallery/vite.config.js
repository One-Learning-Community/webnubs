import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

// Two pages from one build. The gallery page runs the viewer and imports no Vue; the
// editor page carries Vue, the studio editor, and the widgets it previews.
// `test/page.test.js` checks the gallery page's built graph for Vue.
export default defineConfig({
  base: './',
  plugins: [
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
