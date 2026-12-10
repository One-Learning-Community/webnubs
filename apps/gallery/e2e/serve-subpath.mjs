// Serve the built gallery under `/webnubs/`, the way GitHub Pages serves it, so the tests and
// a person walking the page see the same relative paths a visitor does.
//
//   node e2e/serve-subpath.mjs [--port 4719]

import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const DIST = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const PREFIX = '/webnubs/';
const portFlag = process.argv.indexOf('--port');
const PORT = portFlag === -1 ? 4719 : Number(process.argv[portFlag + 1]);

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

createServer((request, response) => {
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
}).listen(PORT, () =>
  process.stdout.write(`gallery: serving dist at http://localhost:${PORT}${PREFIX}\n`),
);
