// grout-embed.js: the wrapper a page loads to host a grout-host content page in a sandboxed frame.
// ONE FILE, NO IMPORTS: a third party loads it with a plain <script type="module"> or import(), with
// no import map. So its three sources — the embedder, the port host, and the fetch adapter the
// page's own inline mode uses — are bundled here, from one source each.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ENTRY = fileURLToPath(new URL('../resources/embed/grout-embed.js', import.meta.url));

export async function buildEmbed({ workspace, outDir }) {
  const req = createRequire(join(workspace, 'apps/viewer-harness/package.json'));
  const { build } = await import(pathToFileURL(req.resolve('vite')).href);
  await build({
    root: workspace,
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    resolve: { alias: [{ find: /^@webnubs\/widget-base$/, replacement: req.resolve('@webnubs/widget-base') }] },
    build: {
      target: 'es2022',
      outDir,
      emptyOutDir: false,
      minify: false,
      sourcemap: false,
      lib: { entry: { 'grout-embed': ENTRY }, formats: ['es'] },
      rollupOptions: { external: [], output: { entryFileNames: '[name].js', inlineDynamicImports: true } },
    },
  });
}
