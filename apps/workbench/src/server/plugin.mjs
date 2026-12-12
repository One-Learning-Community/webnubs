// The workbench's dev-server plugin: the page's only way to the widget folder.
//
//   GET    /__workbench/folder              the files, their hashes, the checks, the module
//   PUT    /__workbench/file?path=…         {text, baseHash} → written, or refused (409/403)
//   DELETE /__workbench/file?path=…&base=…  an example
//   GET    /__workbench/examples/media/…    the examples' images, read-only
//
// and three pushes over Vite's socket: `workbench:folder` when a file changes on disk (from the
// page or from anywhere else), `workbench:module` when a new build is installed, and
// `workbench:build-error` when a build fails.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';

import { importMapFor } from '@webnubs/demo-host';

import { ALLOWED, checkFolder, deleteFile, readFolder, writeFile } from './folder.mjs';
import { startRebuild } from './rebuild.mjs';

const PREFIX = '/__workbench/';
const MEDIA = /^examples\/media\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
/** An installed build: `/widgets/<digest>/<file>.js`. */
const INSTALLED = /^\/widgets\/[0-9a-f]{12}\/[A-Za-z0-9][A-Za-z0-9._-]*\.js$/;
const TYPES = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

/** Read a request body as JSON. */
function body(request) {
  return new Promise((resolve, reject) => {
    let text = '';
    request.setEncoding('utf8');
    request.on('data', (chunk) => {
      text += chunk;
      if (text.length > 5_000_000) reject(new Error('request too large'));
    });
    request.on('end', () => {
      try {
        resolve(JSON.parse(text));
      } catch (error) {
        reject(error);
      }
    });
    request.on('error', reject);
  });
}

function send(response, status, value) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json');
  response.setHeader('Cache-Control', 'no-store');
  response.end(JSON.stringify(value));
}

/**
 * @param {{root: string, publicRoot: string}} options `root` is the widget folder; `publicRoot`
 *   is where the vendor modules and the installed widget are served from.
 * @returns {import('vite').Plugin}
 */
export function workbenchPlugin({ root, publicRoot }) {
  /** @type {{path: string, integrity: string, title: string} | null} */
  let module = null;
  /** @type {string | null} */
  let buildError = null;

  const state = () => ({ ...readFolder(root), checks: checkFolder(root), module, buildError });

  return {
    name: 'webnubs-workbench',
    apply: 'serve',

    transformIndexHtml: () => [
      {
        tag: 'script',
        attrs: { type: 'importmap' },
        children: JSON.stringify(importMapFor('/vendor/'), null, 2),
        injectTo: 'head-prepend',
      },
    ],

    async configureServer(server) {
      const push = (event, data) => server.ws.send({ type: 'custom', event, data });

      const rebuild = await startRebuild({
        root,
        publicRoot,
        onInstalled: (entry) => {
          module = entry;
          buildError = null;
          push('workbench:module', entry);
        },
        onError: (text) => {
          buildError = text;
          push('workbench:build-error', text);
        },
      });
      server.httpServer?.on('close', () => {
        rebuild.close();
      });

      // Watch the files the workbench edits, wherever the change comes from.
      let pending = null;
      server.watcher.add([
        join(root, 'form-schema.json'),
        join(root, 'tokens.json'),
        join(root, 'authoring'),
        join(root, 'examples'),
      ]);
      const onChange = (path) => {
        const rel = relative(root, path).split(sep).join('/');
        if (rel.startsWith('..') || !ALLOWED.test(rel)) return;
        clearTimeout(pending);
        pending = setTimeout(() => push('workbench:folder', state()), 50);
      };
      server.watcher.on('change', onChange);
      server.watcher.on('add', onChange);
      server.watcher.on('unlink', onChange);

      // The installed builds. Served here rather than from Vite's public folder, which Vite
      // indexes once at start-up: each rebuild lands at a new address after that.
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://workbench.invalid');
        if (!INSTALLED.test(url.pathname) || request.method !== 'GET') return next();
        const file = join(publicRoot, url.pathname.slice(1));
        if (!existsSync(file) || !statSync(file).isFile()) return send(response, 404, {});
        response.setHeader('Content-Type', 'text/javascript');
        response.setHeader('Cache-Control', 'no-store');
        return createReadStream(file).pipe(response);
      });

      server.middlewares.use(async (request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://workbench.invalid');
        if (!url.pathname.startsWith(PREFIX)) return next();
        const route = url.pathname.slice(PREFIX.length);
        try {
          if (route === 'folder' && request.method === 'GET') return send(response, 200, state());

          if (route === 'file' && request.method === 'PUT') {
            const { text, baseHash } = await body(request);
            const result = writeFile(
              root,
              url.searchParams.get('path') ?? '',
              text,
              baseHash ?? null,
            );
            const status = result.ok ? 200 : result.reason === 'conflict' ? 409 : 403;
            return send(response, status, result);
          }

          if (route === 'file' && request.method === 'DELETE') {
            const result = deleteFile(
              root,
              url.searchParams.get('path') ?? '',
              url.searchParams.get('base') ?? '',
            );
            const status = result.ok ? 200 : result.reason === 'conflict' ? 409 : 403;
            return send(response, status, result);
          }

          if (MEDIA.test(route) && request.method === 'GET') {
            const file = join(root, route);
            if (!existsSync(file) || !statSync(file).isFile()) return send(response, 404, {});
            response.setHeader(
              'Content-Type',
              TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
            );
            response.setHeader('Cache-Control', 'no-store');
            return createReadStream(file).pipe(response);
          }

          return send(response, 404, { error: `no route ${request.method} ${url.pathname}` });
        } catch (error) {
          return send(response, 400, {
            error: error instanceof Error ? error.message : String(error),
          });
        }
      });
    },
  };
}
