// Frame mode end to end, in Chromium, Firefox and WebKit, against a SCRATCH COPY of the database.
//
//   node --test tests/js/frame-mode.browser.mjs          (from apps/php-host)
//
// Same rules as author-page.browser.mjs: the live database is copied READ-ONLY into a scratch
// directory, a `php -S` on 127.0.0.1 serves this working tree against the copy, and the copy is
// deleted afterwards. The server runs with GROUT_ISOLATION=frame, a 5-second token lifetime (so the
// refresh path is exercised), and tests/js/support/cors-router.php, which gives /grout/ statics the
// Access-Control-Allow-Origin: * that Herd's nginx gives them in frame mode.
//
// Prerequisites: `webnubs:runtime` and `webnubs:player` (grout-embed.js is the player's) and the MCQ installed, as
// recorded in the live DB and storage/ that the copy was taken from.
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
const TTL_SECONDS = 5;
const ENGINES = ['chromium', 'firefox', 'webkit'];

let scratchDir;
let server;
let base;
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
  scratchDir = mkdtempSync(join(process.env.GROUT_SCRATCH_DIR ?? tmpdir(), 'grout-frame-'));
  const copy = join(scratchDir, 'database.sqlite');
  execFileSync('sqlite3', [`file:${LIVE_DB}?mode=ro&immutable=1`, `.backup '${copy}'`]);
  assert.notEqual(realpathSync(copy), realpathSync(LIVE_DB), 'the scratch copy IS the live database');

  tamperMarker = join(scratchDir, 'tamper');
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = spawn('php', ['-S', `127.0.0.1:${port}`, '../tests/js/support/cors-router.php'], {
    cwd: join(APP, 'public'),
    env: {
      ...process.env,
      APP_URL: base,
      DB_DATABASE: copy,
      GROUT_ISOLATION: 'frame',
      GROUT_TOKEN_TTL: String(TTL_SECONDS),
      GROUT_TAMPER_MARKER: tamperMarker,
      SESSION_SECURE_COOKIE: 'false',
      PHP_CLI_SERVER_WORKERS: '4',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
    detached: true,
  });
  server.stderr.resume();
  await poll(() => fetch(`${base}/up`).then((r) => r.ok), Boolean, 'the scratch server never answered', 15000);
});

after(async () => {
  if (server && server.exitCode === null) {
    const killGroup = (signal) => {
      try {
        process.kill(-server.pid, signal);
      } catch {
        // Already gone.
      }
    };
    const exited = new Promise((resolve) => server.once('exit', resolve));
    killGroup('SIGTERM');
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 3000))]);
    killGroup('SIGKILL');
  }
  if (scratchDir) rmSync(scratchDir, { recursive: true, force: true });
});

for (const engine of ENGINES) {
  describe(`frame mode in ${engine}`, () => {
    let browser;
    before(async () => {
      browser = await playwright[engine].launch();
    });
    after(async () => {
      await browser?.close();
    });

    /** A fresh learner (a fresh context), the content page, and everything it does recorded. */
    async function open() {
      const opened = await openUnmounted();
      await poll(() => opened.frame.evaluate(() => document.querySelector('[data-grout-status]')?.dataset.ok), (ok) => ok === 'true', 'the frame never mounted');
      return opened;
    }

    /** As open(), up to the frame booting, without requiring that it mounted. */
    async function openUnmounted() {
      const context = await browser.newContext();
      const page = await context.newPage();
      const errors = [];
      const exchanges = [];
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      page.on('pageerror', (error) => errors.push(String(error)));
      page.on('response', (response) => exchanges.push(response));
      await page.goto(base + CONTENT_PATH);
      await poll(() => page.textContent('[data-grout-status]'), (text) => text === 'framed', 'the outer page never framed');
      const frame = await poll(() => page.frames().find((f) => f !== page.mainFrame()), Boolean, 'no frame');
      return { context, page, frame, errors, exchanges };
    }

    const content = (page) => page.frameLocator('iframe');

    async function answer(page, option) {
      await content(page).getByRole('radio', { name: option }).click();
      await content(page).getByRole('button', { name: 'Check answer' }).click();
    }

    it('mounts the content in a sandboxed frame and runs no viewer outside it', async () => {
      const { context, page, errors } = await open();

      assert.equal(await page.locator('script[type="importmap"]').count(), 1);
      const outerMap = JSON.parse(await page.textContent('script[type="importmap"]'));
      assert.deepEqual(Object.keys(outerMap.imports).sort(), ['@webnubs/player/adapter', '@webnubs/player/embed', '@webnubs/player/port-adapter']);
      assert.equal(await page.getAttribute('iframe', 'sandbox'), 'allow-scripts');
      assert.equal(await page.locator('[aria-live]').count(), 1);
      assert.deepEqual(errors, []);
      await context.close();
    });

    it('saves with the bearer token, announces outside, and restores after a reload', async () => {
      const { context, page, frame, errors, exchanges } = await open();

      await answer(page, 'Water');
      const put = await poll(
        () => exchanges.find((r) => r.request().method() === 'PUT' && r.url().includes('/grout/state/') && r.status() === 200),
        Boolean,
        'no successful state write',
      );
      assert.match((await put.request().allHeaders()).authorization ?? '', /^Bearer grt_[A-Za-z0-9_-]{43}$/);

      const spoken = await poll(() => page.textContent('[data-grout-live-region]'), (text) => text.trim() !== '', 'nothing announced in the outer region');
      assert.ok(spoken.length > 0);

      for (const response of exchanges) {
        const request = response.request();
        if (request.frame() === page.mainFrame() || request.isNavigationRequest()) continue;
        assert.equal((await request.allHeaders()).cookie, undefined, `the frame sent a cookie with ${request.url()}`);
      }

      await page.reload();
      await poll(() => page.textContent('[data-grout-status]'), (text) => text === 'framed', 'the reloaded page never framed');
      await poll(() => content(page).getByRole('radio', { name: 'Water' }).isChecked(), Boolean, 'the answer was not restored');
      assert.deepEqual(errors, []);
      assert.ok(frame);
      await context.close();
    });

    it('recovers from an expired token through the session', async () => {
      const { context, page, errors, exchanges } = await open();
      await new Promise((resolve) => setTimeout(resolve, (TTL_SECONDS + 1) * 1000));

      await answer(page, 'Water');
      const refusal = await poll(
        () => exchanges.find((r) => r.request().method() === 'PUT' && r.url().includes('/grout/state/') && r.status() === 401),
        Boolean,
        'the expired token was not refused',
      );
      await poll(() => exchanges.find((r) => r.url().endsWith('/grout/tokens') && r.status() === 200), Boolean, 'no token refresh');
      const retried = await poll(
        () => exchanges.find((r) => r.request().method() === 'PUT' && r.url().includes('/grout/state/') && r.status() === 200),
        Boolean,
        'the write was not retried',
      );
      const before = (await refusal.request().allHeaders()).authorization;
      const after = (await retried.request().allHeaders()).authorization;
      assert.notEqual(before, after);
      // The refused write is the one console line expected: an engine logs a failed load.
      assert.deepEqual(errors.filter((line) => !/401|Unauthorized/i.test(line)), []);
      await context.close();
    });

    it('refuses a runtime module whose bytes do not match the map', async () => {
      writeFileSync(tamperMarker, 'lit.js');
      try {
        const { context, frame } = await openUnmounted();
        const ok = await poll(() => frame.evaluate(() => document.querySelector('[data-grout-status]')?.dataset.ok), (v) => v === 'true' || v === 'false', 'the frame never reported');
        assert.equal(ok, 'false', 'a tampered lit.js still mounted: the import map integrity was not enforced');
        await context.close();
      } finally {
        rmSync(tamperMarker, { force: true });
      }
    });

    it('refuses a tampered shared chunk that a mapped module imports', async () => {
      writeFileSync(tamperMarker, 'shared-reactive-element.js');
      try {
        const { context, frame } = await openUnmounted();
        const ok = await poll(() => frame.evaluate(() => document.querySelector('[data-grout-status]')?.dataset.ok), (v) => v === 'true' || v === 'false', 'the frame never reported');
        assert.equal(ok, 'false', 'a tampered shared chunk still mounted: it carries no integrity');
        await context.close();
      } finally {
        rmSync(tamperMarker, { force: true });
      }
    });

    it('says so in the frame when a module its boot imports fails integrity', async () => {
      writeFileSync(tamperMarker, 'adapter.js');
      try {
        const { context, frame } = await openUnmounted();
        const ok = await poll(() => frame.evaluate(() => document.querySelector('[data-grout-status]')?.dataset.ok), (v) => v === 'false', 'the frame hung at booting instead of reporting the failure', 15000);
        assert.equal(ok, 'false');
        await context.close();
      } finally {
        rmSync(tamperMarker, { force: true });
      }
    });

    it('says so on the outer page when grout-embed fails integrity', async () => {
      writeFileSync(tamperMarker, 'grout-embed.js');
      try {
        const context = await browser.newContext();
        const page = await context.newPage();
        await page.goto(base + CONTENT_PATH);
        const ok = await poll(() => page.getAttribute('[data-grout-status]', 'data-ok'), (v) => v === 'false', 'the outer page hung at booting instead of reporting the failure', 15000);
        assert.equal(ok, 'false');
        await context.close();
      } finally {
        rmSync(tamperMarker, { force: true });
      }
    });

    it('says so in the frame when frame-boot.js itself fails integrity', async () => {
      writeFileSync(tamperMarker, 'frame-boot.js');
      try {
        // Not openUnmounted(): a frame whose boot never runs never says hello, so the outer page
        // never reads "framed". The frame document itself still loads.
        const context = await browser.newContext();
        const page = await context.newPage();
        await page.goto(base + CONTENT_PATH);
        const frame = await poll(() => page.frames().find((f) => f !== page.mainFrame() && f.url().includes('/frame')), Boolean, 'no frame');
        const ok = await poll(() => frame.evaluate(() => document.querySelector('[data-grout-status]')?.dataset.ok), (v) => v === 'false', 'the frame hung at booting instead of reporting the failure', 15000);
        assert.equal(ok, 'false');
        assert.match(await frame.evaluate(() => document.querySelector('[data-grout-status]').textContent), /boot failed: frame-boot\.js did not load/);
        await context.close();
      } finally {
        rmSync(tamperMarker, { force: true });
      }
    });

    it('says so on the outer page when boot.js itself fails integrity', async () => {
      writeFileSync(tamperMarker, 'boot.js');
      try {
        const context = await browser.newContext();
        const page = await context.newPage();
        await page.goto(base + CONTENT_PATH);
        const ok = await poll(() => page.getAttribute('[data-grout-status]', 'data-ok'), (v) => v === 'false', 'the outer page hung at booting instead of reporting the failure', 15000);
        assert.equal(ok, 'false');
        assert.match(await page.textContent('[data-grout-status]'), /boot failed: boot\.js did not load/);
        await context.close();
      } finally {
        rmSync(tamperMarker, { force: true });
      }
    });

    it('fits the frame to its content', async () => {
      const { context, page, frame } = await open();
      await new Promise((resolve) => setTimeout(resolve, 300));

      const outer = await page.evaluate(() => document.querySelector('iframe').clientHeight);
      const inner = await frame.evaluate(() => document.documentElement.scrollHeight);
      assert.ok(outer >= inner - 1, `the iframe (${outer}px) is shorter than its content (${inner}px)`);
      await context.close();
    });

    it('lets Tab cross into the frame and Shift+Tab back out', async () => {
      const { context, page, frame } = await open();
      await page.focus('a[href*="/operator/"]');

      let inside = false;
      for (let i = 0; i < 10 && !inside; i += 1) {
        await page.keyboard.press('Tab');
        inside =
          (await page.evaluate(() => document.activeElement?.tagName)) === 'IFRAME' &&
          (await frame.evaluate(() => document.hasFocus() && document.activeElement !== document.body));
      }
      assert.ok(inside, 'Tab never reached a control inside the frame');

      let outside = false;
      for (let i = 0; i < 20 && !outside; i += 1) {
        await page.keyboard.press('Shift+Tab');
        outside = (await page.evaluate(() => document.activeElement?.tagName)) !== 'IFRAME';
      }
      assert.ok(outside, 'Shift+Tab never left the frame');
      await context.close();
    });
  });
}
