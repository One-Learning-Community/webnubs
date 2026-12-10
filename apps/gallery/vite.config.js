import { defineConfig } from 'vite';

// `base: './'` keeps every built path relative, so the same build serves from a domain root
// in development and from `/webnubs/` on GitHub Pages.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    outDir: 'dist',
    rollupOptions: { input: { index: 'index.html' } },
    sourcemap: true,
    minify: 'oxc',
  },
});
