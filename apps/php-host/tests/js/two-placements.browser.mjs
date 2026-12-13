// Two placements on one page, end to end, in Chromium, Firefox and WebKit, against a SCRATCH COPY
// of the database.
//
//   node --test tests/js/two-placements.browser.mjs          (from apps/php-host)
//
// The arrangement of frame-mode.browser.mjs: the live database is copied READ-ONLY into a scratch
// directory, a `php -S` on 127.0.0.1 serves this working tree against the copy through
// tests/js/support/cors-router.php, and the copy is deleted afterwards. Two servers run, one with
// GROUT_ISOLATION=inline and one with frame, so the same page is exercised both ways. The page is
// the local-only /content/{a}/with/{b} route (GROUT_AUTHORING_ENABLED), two placements of the
// player component: the MCQ of photosynthesis-demo and the MCQ (and an estimate) of estimation-demo.
//
// Review focus 1: both mount, the module registers once, each writes state under its own content
// id. State is read back over the HTTP API, with each placement's own token from its data block.
//
// Prerequisites: `webnubs:runtime`, `webnubs:player` and the MCQ installed, as recorded in the live
// DB and public/grout that the copy was taken from.
//
// NEVER `page.waitForFunction`: waiting is polling from node.

import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import playwright from 'playwright';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const LIVE_DB = join(APP, 'database/database.sqlite');
const ANSWERED = { id: 'photosynthesis-demo', widget: 'photosynthesis-inputs' };
const OTHER = { id: 'estimation-demo', widget: 'estimation-seconds-per-day' };
const PAGE_PATH = `/content/${ANSWERED.id}/with/${OTHER.id}`;
const ENGINES = ['chromium', 'firefox', 'webkit'];

let scratchDir;
const servers = {};
const bases = {};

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
  scratchDir = mkdtempSync(join(process.env.GROUT_SCRATCH_DIR ?? tmpdir(), 'grout-two-'));
  const copy = join(scratchDir, 'database.sqlite');
  execFileSync('sqlite3', [`file:${LIVE_DB}?mode=ro&immutable=1`, `.backup '${copy}'`]);
  assert.notEqual(realpathSync(copy), realpathSync(LIVE_DB), 'the scratch copy IS the live database');

  // A third content, in the scratch copy only, whose module is not installed: its placement is
  // refused by the server and must keep the server's words.
  execFileSync('sqlite3', [
    copy,
    `insert into content_instances (public_id, title, schema_version, widgets, created_at, updated_at, conformance)
     select 'refused-demo', 'Refused demo', schema_version,
            replace(widgets, 'widgets/webnubs-widget-mcq.js', 'widgets/not-installed.js'), created_at, updated_at, conformance
     from content_instances where public_id = '${OTHER.id}'`,
  ]);

  for (const isolation of ['inline', 'frame']) {
    const port = await freePort();
    bases[isolation] = `http://127.0.0.1:${port}`;
    servers[isolation] = spawn('php', ['-S', `127.0.0.1:${port}`, '../tests/js/support/cors-router.php'], {
      cwd: join(APP, 'public'),
      env: {
        ...process.env,
        APP_URL: bases[isolation],
        DB_DATABASE: copy,
        GROUT_ISOLATION: isolation,
        GROUT_AUTHORING_ENABLED: 'true',
        SESSION_SECURE_COOKIE: 'false',
        PHP_CLI_SERVER_WORKERS: '4',
      },
      stdio: ['ignore', 'ignore', 'pipe'],
      detached: true,
    });
    servers[isolation].stderr.resume();
  }
  for (const isolation of ['inline', 'frame']) {
    await poll(() => fetch(`${bases[isolation]}/up`).then((r) => r.ok), Boolean, `the ${isolation} server never answered`, 15000);
  }
});

after(async () => {
  for (const child of Object.values(servers)) {
    if (child.exitCode !== null) continue;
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

/** The placements' data blocks, read out of the page: content id and bearer token each. */
async function blocks(page) {
  const texts = await page.locator('[data-grout-data]').allTextContents();
  return texts.map((text) => {
    const block = JSON.parse(text);
    return { contentId: block.content?.contentInstanceId ?? block.contentInstanceId, token: block.persistence.token, stateUrl: block.persistence.stateUrl };
  });
}

/** One widget's stored state over the HTTP API, with the placement's own token. */
async function storedState(base, block, widget) {
  const response = await fetch(`${base}/grout/state/${encodeURIComponent(block.contentId)}/${widget}`, {
    headers: { Authorization: `Bearer ${block.token}`, Accept: 'application/json' },
  });
  assert.equal(response.status, 200, `GET state for ${block.contentId}`);
  return response.json();
}

for (const engine of ENGINES) {
  for (const isolation of ['inline', 'frame']) {
    describe(`two placements, ${isolation}, in ${engine}`, () => {
      let browser;
      before(async () => {
        browser = await playwright[engine].launch();
      });
      after(async () => {
        await browser?.close();
      });

      if (engine === 'chromium') {
        it('leaves a placement the server refused with the server\'s reason, and mounts the others', async () => {
          const context = await browser.newContext();
          const page = await context.newPage();
          const errors = [];
          page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
          page.on('pageerror', (error) => errors.push(String(error)));
          await page.goto(`${bases[isolation]}${PAGE_PATH}?also=refused-demo`);

          const statuses = page.locator('[data-grout-status]');
          assert.equal(await statuses.count(), 3);
          const refused = page.locator('[data-grout-placement][data-grout-refused] [data-grout-status]');
          assert.equal(await refused.count(), 1);
          const expected = isolation === 'inline' ? [/^mounted 1 of 1/, /^mounted 2 of 2/] : [/^framed$/, /^framed$/];
          for (const [index, pattern] of expected.entries()) {
            await poll(() => statuses.nth(index).textContent(), (text) => pattern.test(text), `placement ${index} never reached ${pattern}`, 15000);
          }
          const reason = await refused.textContent();
          assert.ok(reason.trim().length > 0, 'the refusal has no reason');
          assert.ok(!reason.startsWith('boot failed'), `the player overwrote the reason: ${reason}`);
          assert.equal(await refused.getAttribute('data-ok'), 'false');
          assert.equal(errors.filter((e) => /no data block/.test(e)).length, 0);
          await context.close();
        });
      }

      it('mounts both, with one live region, and keeps state under each content id', async () => {
        const base = bases[isolation];
        const context = await browser.newContext();
        const page = await context.newPage();
        const errors = [];
        const exchanges = [];
        page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
        page.on('pageerror', (error) => errors.push(String(error)));
        page.on('response', (response) => exchanges.push(response));
        await page.goto(base + PAGE_PATH);

        const statuses = page.locator('[data-grout-status]');
        assert.equal(await statuses.count(), 2);
        assert.equal(await page.locator('[data-grout-placement]').count(), 2);
        // One import map and one boot script, however many placements.
        assert.equal(await page.locator('script[type="importmap"]').count(), 1);
        assert.equal(await page.locator('script[type="module"][src]').count(), 1);
        const expected = isolation === 'inline' ? [/^mounted 1 of 1 widget\(s\)$/, /^mounted 2 of 2 widget\(s\)$/] : [/^framed$/, /^framed$/];
        for (const [index, pattern] of expected.entries()) {
          await poll(() => statuses.nth(index).textContent(), (text) => pattern.test(text), `placement ${index} never reached ${pattern}`, 15000);
          assert.equal(await statuses.nth(index).getAttribute('data-ok'), 'true');
        }
        if (isolation === 'frame') {
          assert.equal(await page.locator('iframe').count(), 2);
          const mounted = await poll(
            async () => {
              const frames = page.frames().filter((f) => f !== page.mainFrame());
              return Promise.all(frames.map((f) => f.evaluate(() => document.querySelector('[data-grout-status]')?.textContent).catch(() => null)));
            },
            (texts) => texts.length === 2 && texts.every((t) => /^mounted \d+ of \d+ widget\(s\)$/.test(t ?? '')),
            'both frames never mounted',
            15000,
          );
          assert.deepEqual(mounted.sort(), ['mounted 1 of 1 widget(s)', 'mounted 2 of 2 widget(s)']);
        }
        assert.equal(await page.locator('[aria-live]').count(), 1);

        const [first, second] = await blocks(page);
        assert.equal(first.contentId, ANSWERED.id);
        assert.equal(second.contentId, OTHER.id);
        assert.notEqual(first.token, second.token);
        assert.deepEqual(await storedState(base, first, ANSWERED.widget), { ok: true, found: false });
        assert.deepEqual(await storedState(base, second, OTHER.widget), { ok: true, found: false });

        // Answer the first placement only.
        const scope = isolation === 'inline' ? page.locator('[data-grout-placement]').first() : page.frameLocator('iframe').first();
        await scope.getByRole('radio', { name: 'Carbon dioxide' }).click();
        await scope.getByRole('button', { name: 'Check answer' }).click();
        await poll(
          () => exchanges.find((r) => r.request().method() === 'PUT' && r.url().includes(`/grout/state/${ANSWERED.id}/`) && r.status() === 200),
          Boolean,
          'no successful state write for the answered placement',
        );

        const written = await storedState(base, first, ANSWERED.widget);
        assert.equal(written.ok, true);
        assert.equal(written.found, true, 'the answered placement stored nothing');
        assert.deepEqual(await storedState(base, second, OTHER.widget), { ok: true, found: false }, 'the other placement gained state');
        assert.equal(
          exchanges.filter((r) => r.request().method() === 'PUT' && r.url().includes(`/grout/state/${OTHER.id}/`)).length,
          0,
          'the other content id was written to',
        );
        assert.deepEqual(errors, []);
        await context.close();
      });
    });
  }
}
