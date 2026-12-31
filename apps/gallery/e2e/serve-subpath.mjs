// Serve a built site under a sub-path, the way GitHub Pages serves it, so the tests and a
// person walking the page see the same relative paths a visitor does. On its own it serves the
// gallery at its published address, `/webnubs/gallery/`; the docs serve the whole site with
// `--root` and `--prefix`.
//
//   node e2e/serve-subpath.mjs [--port 4719] [--root <dir>] [--prefix /webnubs/gallery/]

import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { extname, join, normalize, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/**
 * @param {string} name
 * @param {string} fallback
 */
const flag = (name, fallback) => {
  const at = process.argv.indexOf(name);
  return at === -1 ? fallback : process.argv[at + 1];
};
const ROOT = resolve(flag('--root', fileURLToPath(new URL('../dist', import.meta.url))));
const PREFIX = flag('--prefix', '/webnubs/gallery/');
const PORT = Number(flag('--port', '4719'));
// `--https` serves with the key and certificate named by GALLERY_TLS_KEY and
// GALLERY_TLS_CERT, which `certificate.mjs` makes for the browser tests.
const HTTPS = process.argv.includes('--https');

if (!existsSync(join(ROOT, 'index.html'))) {
  process.stderr.write(
    `There is no built site at ${ROOT}. For the gallery, run \`pnpm --filter @webnubs/gallery build\` first.\n`,
  );
  process.exit(1);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.map': 'application/json',
  '.woff2': 'font/woff2',
};

/** @type {import('node:http').RequestListener} */
const serve = (request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname);
  if (!path.startsWith(PREFIX)) {
    response.writeHead(302, { location: PREFIX }).end();
    return;
  }
  let file = normalize(join(ROOT, path.slice(PREFIX.length)));
  if (!file.startsWith(ROOT)) {
    response.writeHead(403).end();
    return;
  }
  if (existsSync(file) && statSync(file).isDirectory()) {
    if (!path.endsWith('/')) {
      response.writeHead(301, { location: `${path}/` }).end();
      return;
    }
    file = join(file, 'index.html');
  }
  // GitHub Pages answers `/guide/start` with `guide/start.html`.
  if (!existsSync(file) && extname(file) === '') file = `${file}.html`;
  if (!existsSync(file)) {
    response.writeHead(404).end('not found');
    return;
  }
  response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  response.end(readFileSync(file));
};

const server = HTTPS
  ? createHttpsServer(
      {
        key: readFileSync(/** @type {string} */ (process.env.GALLERY_TLS_KEY)),
        cert: readFileSync(/** @type {string} */ (process.env.GALLERY_TLS_CERT)),
      },
      serve,
    )
  : createServer(serve);
server.listen(PORT, () =>
  process.stdout.write(
    `serving ${ROOT} at ${HTTPS ? 'https' : 'http'}://localhost:${PORT}${PREFIX}\n`,
  ),
);
