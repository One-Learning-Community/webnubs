// A second origin for the browser tests: a plain HTTP server on another localhost port, serving
// test/fixtures/remote/ with CORS, as a CDN would serve the runtime and widget modules. The
// editor's preview must render a widget from it with nothing assuming the page's own origin.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const REMOTE = fileURLToPath(new URL('./fixtures/remote/', import.meta.url));

export default async function setup(project) {
  const server = createServer((request, response) => {
    const name = new URL(request.url, 'http://x').pathname.replace(/^\/+/, '');
    response.setHeader('Access-Control-Allow-Origin', '*');
    if (!/^[\w-]+\.js$/.test(name)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const body = readFileSync(`${REMOTE}${name}`);
      response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const widget = readFileSync(`${REMOTE}widget.js`);
  project.provide('remoteBase', `http://127.0.0.1:${port}/`);
  project.provide('remoteWidgetIntegrity', `sha256-${createHash('sha256').update(widget).digest('hex')}`);
  return () => new Promise((resolve) => server.close(resolve));
}
