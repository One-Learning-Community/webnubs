// Inline mode's integrity end to end, in Chromium, Firefox and WebKit, against a SCRATCH COPY of
// the database.
//
//   node --test tests/js/inline-integrity.browser.mjs          (from apps/php-host)
//
// The frame suite's arrangement (frame-mode.browser.mjs): the live database is copied READ-ONLY
// into a scratch directory, a `php -S` on 127.0.0.1 serves this working tree against the copy with
// GROUT_ISOLATION=inline, and the copy is deleted afterwards. tests/js/support/cors-router.php
// serves one file under /grout/ with a byte its integrity does not describe, when the tamper
// marker names it. The live files are never touched.
//
// Each tampered module is refused, and the page's status line says so: a mapped module through
// boot.js's own catch (F-102), boot.js itself through the boot-failure partial, which listens for
// the script element's `error` event because a script that fails integrity never runs.
//
// A second suite serves the same working tree from a second origin (a second `php -S` through the
// same router, so its /grout/ files carry Access-Control-Allow-Origin) and points the app at it
// with GROUT_ASSETS_URL: the import map's URLs name that origin, and the page still mounts.
//
// Prerequisites: `webnubs:runtime` and `webnubs:player` run and the MCQ installed, as recorded in
// the live DB and public/grout that the copy was taken from.
//
// NEVER `page.waitForFunction`: waiting is polling from node.

import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import playwright from 'playwright';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const LIVE_DB = join(APP, 'database/database.sqlite');
const CONTENT_PATH = '/content/photosynthesis-demo';
const ENGINES = ['chromium', 'firefox', 'webkit'];

let scratchDir;
let server;
let base;
/** The second origin's server and base URL, for the CDN suite. */
let cdnServer;
let cdn;
/** An app server whose assets are configured to the second origin, and its base URL. */
let cdnApp;
let cdnAppBase;
/** A file whose content names a runtime file the router should serve tampered (cors-router.php). */
let tamperMarker;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function poll(read, until, what, deadlineMs = 10000) {
  const end = Date.now() + deadlineMs;
  let last;
  while (Date.now() < end) {
    try {
      last = await read();
      if (until(last)) return last;
    } catch (error) {
      last = String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`${what}: still ${JSON.stringify(last)}`);
}

before(async () => {
  scratchDir = mkdtempSync(join(process.env.GROUT_SCRATCH_DIR ?? tmpdir(), 'grout-inline-'));
  const copy = join(scratchDir, 'database.sqlite');
  execFileSync('sqlite3', [`file:${LIVE_DB}?mode=ro&immutable=1`, `.backup '${copy}'`]);
  assert.notEqual(realpathSync(copy), realpathSync(LIVE_DB), 'the scratch copy IS the live database');

  tamperMarker = join(scratchDir, 'tamper');
  const port = await freePort();
  const cdnPort = await freePort();
  const cdnAppPort = await freePort();
  cdnAppBase = `http://127.0.0.1:${cdnAppPort}`;
  base = `http://127.0.0.1:${port}`;
  cdn = `http://127.0.0.1:${cdnPort}`;
  const spawnServer = (listen, env) =>
    spawn('php', ['-S', `127.0.0.1:${listen}`, '../tests/js/support/cors-router.php'], {
      cwd: join(APP, 'public'),
      env: { ...process.env, DB_DATABASE: copy, SESSION_SECURE_COOKIE: 'false', PHP_CLI_SERVER_WORKERS: '4', ...env },
      stdio: ['ignore', 'ignore', 'pipe'],
      detached: true,
    });
  server = spawnServer(port, { APP_URL: base, GROUT_ISOLATION: 'inline', GROUT_TAMPER_MARKER: tamperMarker });
  // The second origin serves the same files; the app below points its assets at it. Its own
  // pages are never visited, only its /grout/ statics.
  cdnServer = spawnServer(cdnPort, { APP_URL: cdn });
  cdnApp = spawnServer(cdnAppPort, { APP_URL: cdnAppBase, GROUT_ISOLATION: 'inline', GROUT_ASSETS_URL: `${cdn}/grout` });
  for (const child of [server, cdnServer, cdnApp]) child.stderr.resume();
  await poll(() => fetch(`${base}/up`).then((r) => r.ok), Boolean, 'the scratch server never answered', 15000);
  await poll(() => fetch(`${cdn}/up`).then((r) => r.ok), Boolean, 'the second origin never answered', 15000);
  await poll(() => fetch(`${cdnAppBase}/up`).then((r) => r.ok), Boolean, 'the CDN-configured app never answered', 15000);
});

after(async () => {
  for (const child of [server, cdnServer, cdnApp]) {
    if (!child || child.exitCode !== null) continue;
    const killGroup = (signal) => {
      try {
        process.kill(-child.pid, signal);
      } catch {
        // Already gone.
      }
    };
    const exited = new Promise((resolve) => child.once('exit', resolve));
    killGroup('SIGTERM');
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 3000))]);
    killGroup('SIGKILL');
  }
  if (scratchDir) rmSync(scratchDir, { recursive: true, force: true });
});

for (const engine of ENGINES) {
  describe(`inline mode integrity in ${engine}`, () => {
    let browser;
    before(async () => {
      browser = await playwright[engine].launch();
    });
    after(async () => {
      await browser?.close();
    });

    /** A fresh context on the content page, and the status line's verdict once it gives one. */
    async function verdict() {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(base + CONTENT_PATH);
      const ok = await poll(() => page.getAttribute('[data-grout-status]', 'data-ok'), (v) => v === 'true' || v === 'false', 'the page never reported', 15000);
      return { context, page, ok, text: await page.textContent('[data-grout-status]') };
    }

    async function tampered(file) {
      writeFileSync(tamperMarker, file);
      try {
        return await verdict();
      } finally {
        rmSync(tamperMarker, { force: true });
      }
    }

    it('mounts with nothing tampered', async () => {
      const { context, ok } = await verdict();
      assert.equal(ok, 'true');
      await context.close();
    });

    for (const file of ['lit.js', 'shared-reactive-element.js', 'adapter.js']) {
      it(`refuses a tampered ${file} and says so`, async () => {
        const { context, ok } = await tampered(file);
        assert.equal(ok, 'false', `a tampered ${file} still mounted`);
        await context.close();
      });
    }

    it('reports a tampered boot.js, which never runs', async () => {
      const { context, ok, text } = await tampered('boot.js');
      assert.equal(ok, 'false');
      assert.match(text, /boot failed: boot\.js did not load/);
      await context.close();
    });

    it('leaves a mounted page alone when some other element fails to load', async () => {
      const { context, page, ok } = await verdict();
      assert.equal(ok, 'true');
      await page.evaluate(() => new Promise((resolve) => {
        const img = document.createElement('img');
        img.addEventListener('error', resolve);
        img.src = '/no-such-image.png';
        document.body.append(img);
      }));
      assert.equal(await page.getAttribute('[data-grout-status]', 'data-ok'), 'true');
      assert.doesNotMatch(await page.textContent('[data-grout-status]'), /boot failed/);
      await context.close();
    });
  });
}

for (const engine of ENGINES) {
  describe(`runtime on a second origin in ${engine}`, () => {
    let browser;
    before(async () => {
      browser = await playwright[engine].launch();
    });
    after(async () => {
      await browser?.close();
    });

    it('names that origin in the import map and still mounts', async () => {
      const context = await browser.newContext();
      const page = await context.newPage();
      const errors = [];
      const loaded = [];
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      page.on('pageerror', (error) => errors.push(String(error)));
      page.on('response', (response) => loaded.push(response.url()));
      await page.goto(cdnAppBase + CONTENT_PATH);
      await poll(() => page.getAttribute('[data-grout-status]', 'data-ok'), (v) => v === 'true' || v === 'false', 'the page never reported', 15000);
      assert.equal(await page.getAttribute('[data-grout-status]', 'data-ok'), 'true', await page.textContent('[data-grout-status]'));

      const map = JSON.parse(await page.textContent('script[type="importmap"]'));
      assert.equal(map.scopes, undefined, 'the import map uses scopes');
      const urls = Object.values(map.imports);
      assert.ok(urls.length > 0);
      for (const url of urls) assert.ok(url.startsWith(`${cdn}/grout/`), `${url} does not name the second origin`);
      assert.match(await page.getAttribute('script[type="module"][src]', 'src'), new RegExp(`^${cdn}/grout/player/`));
      assert.ok(await page.getAttribute('script[type="module"][src]', 'integrity'), 'boot.js lost its integrity');
      assert.ok(loaded.some((url) => url.startsWith(`${cdn}/grout/runtime/`)), 'nothing was loaded from the second origin');
      assert.equal(loaded.filter((url) => url.startsWith(`${cdnAppBase}/grout/runtime/`) || url.startsWith(`${cdnAppBase}/grout/player/`)).length, 0, 'a runtime file came from the app origin');
      assert.deepEqual(errors, []);
      await context.close();
    });
  });
}
