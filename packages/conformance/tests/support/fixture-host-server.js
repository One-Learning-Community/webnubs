// A plain static server for the fixture hosts, and why it is not `src/server.js`.
//
// `src/server.js` is the WIDGET tier's harness: it serves a generated harness document, an
// instrumented frame, and a widget root whose containment rules were hardened across four
// rounds of review. A fixture host is none of those things -- it is an ordinary directory of
// ordinary files that the tier reaches over HTTP exactly as it would reach a PHP host.
// Widening the guarded server's job to cover it would put a second set of routes inside the
// file whose whole value is that its routes are narrow.
//
// It binds loopback only, on an ephemeral port, and serves one directory tree for the
// duration of a spec file.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

/**
 * Serve one directory on loopback.
 *
 * @param {string} rootPath The directory to publish.
 * @returns {Promise<{origin: string, close: () => Promise<void>}>}
 */
export async function startFixtureHost(rootPath) {
  const root = resolve(rootPath);
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    // Containment: the resolved target must stay inside the served root. The fixture tree
    // holds deliberately hostile widgets, and a traversal out of it would publish whatever
    // the working copy happens to hold next to them.
    const target = resolve(join(root, normalize(path)));
    if (target !== root && !target.startsWith(root + sep)) {
      response.writeHead(403).end('outside the served root');
      return;
    }
    if (!existsSync(target)) {
      response.writeHead(404).end('not found');
      return;
    }
    const file = statSync(target).isDirectory() ? join(target, 'index.html') : target;
    if (!existsSync(file)) {
      response.writeHead(404).end('not found');
      return;
    }
    response.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    });
    createReadStream(file).pipe(response);
  });

  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
  return {
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise((done) => server.close(done)),
  };
}
