// Serve the built gallery under `/webnubs/`, the way GitHub Pages serves it, so the tests and
// a person walking the page see the same relative paths a visitor does.
//
//   node e2e/serve-subpath.mjs [--port 4719]

import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { extname, join, normalize, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const DIST = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const PREFIX = '/webnubs/';
const portFlag = process.argv.indexOf('--port');
const PORT = portFlag === -1 ? 4719 : Number(process.argv[portFlag + 1]);
// `--https` serves with the key and certificate named by GALLERY_TLS_KEY and
// GALLERY_TLS_CERT, which `certificate.mjs` makes for the browser tests.
const HTTPS = process.argv.includes('--https');

if (!existsSync(join(DIST, 'index.html'))) {
  process.stderr.write(
    'There is no built gallery. Run `pnpm --filter @webnubs/gallery build` first.\n',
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
};

/** @type {import('node:http').RequestListener} */
const serve = (request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname);
  if (!path.startsWith(PREFIX)) {
    response.writeHead(302, { location: PREFIX }).end();
    return;
  }
  let file = normalize(join(DIST, path.slice(PREFIX.length)));
  if (!file.startsWith(DIST)) {
    response.writeHead(403).end();
    return;
  }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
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
    `gallery: serving dist at ${HTTPS ? 'https' : 'http'}://localhost:${PORT}${PREFIX}\n`,
  ),
);
