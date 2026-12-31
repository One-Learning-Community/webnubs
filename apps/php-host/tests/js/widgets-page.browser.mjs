// The Widgets page in headless Chromium, end to end, against a SCRATCH COPY of the database.
//
//   node --test tests/js/widgets-page.browser.mjs          (from apps/php-host)
//
// HARD RULE, as author-page.browser.mjs: no probe writes the live DB. The live database is copied
// READ-ONLY into GROUT_SCRATCH_DIR (default: the OS temp dir), the copy is asserted to be a
// different file, and a `php -S` on 127.0.0.1 serves this working tree with DB_DATABASE pointed
// at the copy. The copy is deleted afterwards.
//
// Prerequisites: `php artisan grout:runtime`, `php artisan grout:studio`, and the MCQ
// distribution installed with its element manifest (so its tokens are recorded), form schema and
// catalog (so its name is read).
//
// NEVER `page.waitForFunction` (see author-page.browser.mjs): waiting is done with locators,
// `waitForResponse`, and polling from Node.

import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import playwright from 'playwright';

import { analyseRaw } from '../../../../packages/conformance/src/assertions/index.js';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const LIVE_DB = join(APP, 'database/database.sqlite');
const PAGE_PATH = '/author/widgets';
const SAVE_PATH = '/author/widgets/theme';
const CONTENT_PATH = '/content/photosynthesis-demo';
const MCQ_PATH = 'widgets/webnubs-widget-mcq.js';

let scratchDir;
let server;
let base;
let browser;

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

async function waitUntilUp(url, deadlineMs = 15000) {
  const end = Date.now() + deadlineMs;
  let last;
  while (Date.now() < end) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
      last = `HTTP ${response.status}`;
    } catch (error) {
      last = String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`the scratch server never answered ${url}: ${last}`);
}

before(async () => {
  scratchDir = mkdtempSync(join(process.env.GROUT_SCRATCH_DIR ?? tmpdir(), 'grout-widgets-'));
  const copy = join(scratchDir, 'database.sqlite');
  execFileSync('sqlite3', [`file:${LIVE_DB}?mode=ro&immutable=1`, `.backup '${copy}'`]);
  assert.notEqual(realpathSync(copy), realpathSync(LIVE_DB), 'the scratch copy IS the live database');

  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  assert.equal(new URL(base).hostname, '127.0.0.1', 'refusing to drive any host but the loopback scratch server');

  server = spawn(
    'php',
    ['-S', `127.0.0.1:${port}`, '../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php'],
    {
      cwd: join(APP, 'public'),
      env: {
        ...process.env,
        DB_DATABASE: copy,
        GROUT_AUTHORING_ENABLED: 'true',
        SESSION_SECURE_COOKIE: 'false',
        PHP_CLI_SERVER_WORKERS: '4',
      },
      stdio: ['ignore', 'ignore', 'pipe'],
      detached: true,
    },
  );
  server.stderr.resume();
  await waitUntilUp(`${base}/up`);

  browser = await playwright.chromium.launch();
});

after(async () => {
  await browser?.close();
  if (server && server.exitCode === null) {
    const killGroup = (signal) => {
      try {
        process.kill(-server.pid, signal);
      } catch {
        // already gone
      }
    };
    const exited = new Promise((resolve) => server.once('exit', resolve));
    killGroup('SIGTERM');
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 3000))]);
    killGroup('SIGKILL');
  }
  if (scratchDir) rmSync(scratchDir, { recursive: true, force: true });
});

/** A fresh page with its console errors and CSP violations collected. */
async function open() {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  const violations = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  await page.exposeFunction('__groutCspViolation', (violation) => violations.push(violation));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      window.__groutCspViolation({ directive: event.effectiveDirective, blocked: event.blockedURI });
    });
  });
  return { page, errors, violations, close: () => context.close() };
}

/** Open the Widgets page and return the MCQ's section once it has mounted. */
async function openWidgetsPage(page) {
  const response = await page.goto(`${base}${PAGE_PATH}`);
  assert.equal(response.status(), 200);
  const mcq = page.locator(`section[data-widget-path="${MCQ_PATH}"]`);
  // Each widget's fields are folded until opened.
  await mcq.locator('summary').click({ timeout: 15000 });
  await mcq.getByRole('checkbox', { name: 'Let authors theme this widget' }).waitFor({ timeout: 15000 });
  return mcq;
}

/** The content page's grout-data, read by Node. */
async function groutData() {
  const html = await (await fetch(`${base}${CONTENT_PATH}`)).text();
  const match = html.match(/<script type="application\/json" data-grout-data>([\s\S]*?)<\/script>/);
  assert.ok(match, 'the content page carries its data block');
  return JSON.parse(match[1]);
}

describe('the Widgets page', () => {
  it("A: a host value and the switch, saved, reach the content page's viewer", async () => {
    const t = await open();
    try {
      const mcq = await openWidgetsPage(t.page);
      const gap = mcq.locator('[data-wn-token="--wn-space-sm"] input');
      // Drawn as the studio's own control: the page carries the studio's tokens.
      assert.notEqual(await gap.evaluate((el) => getComputedStyle(el).borderTopWidth), '0px', 'the input has a border');
      await gap.fill('14px');
      await gap.dispatchEvent('change');
      await mcq.getByRole('checkbox', { name: 'Let authors theme this widget' }).uncheck();

      const [response] = await Promise.all([
        t.page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === SAVE_PATH),
        mcq.getByRole('button', { name: /^Save / }).click(),
      ]);
      assert.equal(response.status(), 200);
      await mcq.getByRole('status').filter({ hasText: 'Saved.' }).waitFor({ timeout: 5000 });

      const data = await groutData();
      const digest = data.content.widgets[0].module.integrity;
      assert.deepEqual(data.tokens[digest], { values: { '--wn-space-sm': '14px' }, authorTheming: false });

      // And the learner's widget is themed with it.
      await t.page.goto(`${base}${CONTENT_PATH}`);
      await t.page.locator('[data-grout-status]').filter({ hasText: /^mounted / }).waitFor({ state: 'attached', timeout: 15000 });
      // The viewer mounts in its own shadow root, and registers the module under a tag of its
      // own; the widget is the custom element under it whose name names the module.
      const value = await t.page.evaluate(() => {
        const walk = (root) => {
          for (const el of root.querySelectorAll('*')) {
            if (el.localName.includes('mcq')) return el;
            const inner = el.shadowRoot && walk(el.shadowRoot);
            if (inner) return inner;
          }
          return null;
        };
        const el = walk(document);
        return el === null ? null : getComputedStyle(el).getPropertyValue('--wn-space-sm').trim();
      });
      assert.equal(value, '14px');
      assert.deepEqual(t.errors.filter((e) => !e.startsWith('[viewer] no adapter')), []);
    } finally {
      await t.close();
    }
  });

  it('B: every label points at one input, and no id repeats, across widgets that share token names', async () => {
    const t = await open();
    try {
      await openWidgetsPage(t.page);
      const { ids, unresolved } = await t.page.evaluate(() => {
        const ids = [...document.querySelectorAll('#studio [id]')].map((el) => el.id);
        const unresolved = [...document.querySelectorAll('#studio label[for]')]
          .filter((label) => document.getElementById(label.htmlFor)?.closest('section') !== label.closest('section'))
          .map((label) => label.htmlFor);
        return { ids, unresolved };
      });
      assert.ok(ids.length > 10, 'the page rendered its inputs');
      assert.equal(new Set(ids).size, ids.length, 'an id repeats');
      assert.deepEqual(unresolved, []);
    } finally {
      await t.close();
    }
  });

  it('C: the page raises no CSP violation and no console error', async () => {
    const t = await open();
    try {
      await openWidgetsPage(t.page);
      await new Promise((resolve) => setTimeout(resolve, 300));
      assert.deepEqual(t.violations, []);
      assert.deepEqual(t.errors, []);
    } finally {
      await t.close();
    }
  });

  it('D: axe finds nothing on the page', async () => {
    const t = await open();
    try {
      await openWidgetsPage(t.page);
      const observation = await analyseRaw(t.page);
      assert.ok(observation.passedNodes > 0, 'axe inspected nothing');
      assert.deepEqual(
        observation.violatingRules.map((rule) => rule.id),
        [],
      );
    } finally {
      await t.close();
    }
  });
  it('E: a value marked not valid is not saved, and the page says so instead of "Saved."', async () => {
    const t = await open();
    try {
      const mcq = await openWidgetsPage(t.page);
      const puts = [];
      t.page.on('request', (request) => {
        if (request.method() === 'PUT') puts.push(request.url());
      });
      const gap = mcq.locator('[data-wn-token="--wn-space-md"] input');
      await gap.fill('8');
      await gap.dispatchEvent('change');
      await mcq.getByRole('button', { name: /^Save / }).click();
      await mcq.getByRole('status').filter({ hasText: /^Not saved: / }).waitFor({ timeout: 5000 });
      assert.deepEqual(puts, []);
      assert.equal(await mcq.locator('h3', { hasText: 'Token values' }).count(), 1, 'the section heading sits under the widget heading');
    } finally {
      await t.close();
    }
  });

  it('F: each widget is folded under a summary of its values, and widgets with nothing to theme come last', async () => {
    const t = await open();
    try {
      const response = await t.page.goto(`${base}${PAGE_PATH}`);
      assert.equal(response.status(), 200);
      const mcq = t.page.locator(`section[data-widget-path="${MCQ_PATH}"]`);
      const summary = mcq.locator('summary');
      await summary.waitFor({ timeout: 15000 });
      // FORM-043: headed by the name the widget gives itself, not its file name.
      assert.equal((await mcq.locator('h2').innerText()).trim(), 'Multiple choice');
      assert.equal(await mcq.locator('details').getAttribute('open'), null, 'folded on load');
      assert.equal(await mcq.getByRole('checkbox', { name: 'Let authors theme this widget' }).isVisible(), false);

      const kinds = await t.page.locator('section[data-widget-path]').evaluateAll((sections) =>
        sections.map((section) => section.querySelector('details') !== null),
      );
      assert.ok(kinds.includes(true) && kinds.includes(false), 'the copy has widgets of both kinds');
      assert.equal(kinds.indexOf(false), kinds.lastIndexOf(true) + 1, 'every themable widget comes first');

      // The copy may already hold values for the MCQ, so count from what the summary says first.
      const counted = async () => {
        const match = (await summary.innerText()).match(/^Theme: (no|\d+) values? set/);
        assert.ok(match, 'the summary counts the values set');
        return match[1] === 'no' ? 0 : Number(match[1]);
      };
      const before = await counted();
      await summary.click();
      const switchBox = mcq.getByRole('checkbox', { name: 'Let authors theme this widget' });
      await switchBox.check();
      assert.doesNotMatch(await summary.innerText(), /authors may not theme it/);
      const row = mcq.locator('[data-wn-token="--wn-space-xs"]');
      await row.getByRole('button', { name: 'Reset' }).click();
      const cleared = await counted();
      const gap = row.locator('input');
      await gap.fill('3px');
      await gap.dispatchEvent('change');
      assert.equal(await counted(), cleared + 1);
      assert.ok(cleared === before || cleared === before - 1);
      await switchBox.uncheck();
      assert.match(await summary.innerText(), /authors may not theme it/);
    } finally {
      await t.close();
    }
  });
});
