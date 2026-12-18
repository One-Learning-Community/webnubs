// The author page in headless Chromium, end to end, against a SCRATCH COPY of the database.
//
//   node --test tests/js/author-page.browser.mjs          (from apps/php-host)
//
// HARD RULE: no probe writes the live DB. The live database is copied READ-ONLY
// (`mode=ro&immutable=1`, sqlite3 `.backup`) into GROUT_SCRATCH_DIR (default: the OS temp
// dir), the copy is asserted to be a different file, and a `php -S` on 127.0.0.1 serves this
// working tree with DB_DATABASE pointed at the copy. Every publish below lands in the copy,
// and the copy is deleted afterwards. The test refuses to run against any other host.
//
// Prerequisites: `php artisan grout:runtime`, `php artisan grout:studio`, and the MCQ
// distribution installed with its form schema (`webnubs:install`), all as recorded in the live
// DB and storage/ that the copy was taken from.
//
// NEVER `page.waitForFunction`. It evaluates a string on a timer inside the page, and under a
// policy with no 'unsafe-eval' the driver's own evaluation can be what the policy refuses
// (packages/conformance/tests/studio-csp.spec.js). Waiting is done with locators,
// `waitForResponse`, and polling from Node.

import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import playwright from 'playwright';

// The studio's own English chrome (no imports), for the preview's status lines, and the
// conformance suite's axe wrapper, both reached by path: grout-host is not a workspace package.
import { CHROME_EN } from '../../../../packages/studio-editor/src/i18n/chrome-en.js';
import { analyseRaw } from '../../../../packages/conformance/src/assertions/index.js';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const WORKSPACE = join(APP, '../..');
const LIVE_DB = join(APP, 'database/database.sqlite');
const AUTHOR_PATH = '/author/content/photosynthesis-demo/widgets/photosynthesis-inputs';
const CONTENT_PATH = '/content/photosynthesis-demo';

/** The viewer's documented operator diagnostic in its no-adapter (preview) mode. */
const NO_ADAPTER_DIAGNOSTIC = '[viewer] no adapter was supplied';

const MCQ_CATALOG = JSON.parse(readFileSync(join(WORKSPACE, 'widgets/mcq/authoring/en.json'), 'utf8'));
const FB_CATALOG = JSON.parse(readFileSync(join(WORKSPACE, 'widgets/fill-blanks/authoring/en.json'), 'utf8'));

/** Every CSP violation any author-page document raised, across every case. */
const authorViolations = [];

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
  scratchDir = mkdtempSync(join(process.env.GROUT_SCRATCH_DIR ?? tmpdir(), 'grout-author-'));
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
      // Its own process group, so the workers go with it.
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
    // The whole group: `php -S` with workers forks, and the parent alone leaves them serving.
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

/**
 * A fresh context and page with the collectors attached: every request (method and path),
 * every console error except the viewer's no-adapter diagnostic, every page error, and every
 * `securitypolicyviolation` the document raises.
 */
async function open() {
  const context = await browser.newContext();
  const page = await context.newPage();
  const requests = [];
  const errors = [];
  const diagnostics = [];

  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin === base) requests.push({ method: request.method(), path: url.pathname });
  });
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (message.text().startsWith(NO_ADAPTER_DIAGNOSTIC)) {
      diagnostics.push(message.text());
      return;
    }
    errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

  // A binding, not a page global: it survives navigation, and calling it evaluates nothing.
  const violations = [];
  await page.exposeFunction('__groutCspViolation', (violation) => {
    violations.push(violation);
    if (new URL(violation.document).pathname.startsWith('/author/content/')) authorViolations.push(violation);
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      window.__groutCspViolation({
        document: event.documentURI,
        directive: event.effectiveDirective,
        blocked: event.blockedURI,
        sample: event.sample,
      });
    });
  });

  return {
    context,
    page,
    requests,
    errors,
    diagnostics,
    violations,
    close: () => context.close(),
  };
}

/** Open the MCQ's author page and wait until the form is ready (its stem control is there). */
async function openAuthorPage(t) {
  const response = await t.page.goto(`${base}${AUTHOR_PATH}`);
  assert.equal(response.status(), 200);
  const stem = t.page.getByRole('textbox', { name: MCQ_CATALOG['mcq.stem.label'], exact: true });
  await stem.waitFor({ state: 'visible', timeout: 15000 });
  return stem;
}

/** Press Publish and return the PUT's response body (the server's verdict). */
async function publish(page) {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === AUTHOR_PATH),
    page.getByRole('button', { name: 'Publish content' }).click(),
  ]);
  return { status: response.status(), body: await response.json() };
}

/** The content page as a learner sees it: booted, and the text of the widget's shadow root. */
async function renderedContent(t) {
  await t.page.goto(`${base}${CONTENT_PATH}`);
  const status = t.page.locator('[data-grout-status]');
  await status.filter({ hasText: /^mounted / }).waitFor({ timeout: 15000 });
  return { status: await status.textContent() };
}

/** The entry as the server stores it, read from the content page's grout-data by Node. */
async function storedEntry() {
  const html = await (await fetch(`${base}${CONTENT_PATH}`)).text();
  const match = html.match(/<script type="application\/json" data-grout-data>([\s\S]*?)<\/script>/);
  assert.ok(match, 'the content page carries its data block');
  return JSON.parse(match[1]).content.widgets[0];
}

/** Response headers minus content-length, for a fulfilled body of another length. */
const withoutLength = (headers) => Object.fromEntries(Object.entries(headers).filter(([k]) => k.toLowerCase() !== 'content-length'));

/** Let queued work settle, from Node. */
const settle = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms));

/** The id of the focused element's, read without evaluating a string in the page. */
const focusedId = (page) => page.evaluate(() => document.activeElement?.id ?? null);
const focusedText = (page) => page.evaluate(() => document.activeElement?.textContent?.trim() ?? null);

/** A custom property's computed value on the widget inside `rootSelector`, through shadow roots. */
const widgetProperty = (page, rootSelector, name) =>
  page.evaluate(
    ({ rootSelector, name }) => {
      const walk = (root) => {
        for (const el of root.querySelectorAll('*')) {
          if (el.localName.includes('mcq')) return el;
          const inner = el.shadowRoot && walk(el.shadowRoot);
          if (inner) return inner;
        }
        return null;
      };
      const root = document.querySelector(rootSelector);
      const el = root && walk(root);
      return el ? getComputedStyle(el).getPropertyValue(name).trim() : null;
    },
    { rootSelector, name },
  );

/** Run one statement against the scratch copy (never the live DB). */
const scratchSql = (sql) => execFileSync('sqlite3', [join(scratchDir, 'database.sqlite'), sql]);

/** Opens the editor's Theme section and its "More settings"; both start closed. */
async function openTheme(page) {
  const section = page.locator('[data-wn-theme]');
  await section.waitFor({ timeout: 5000 });
  await section.locator('.wn-theme__toggle').first().click();
  await section.locator('.wn-theme__toggle--more').click();
}

describe('the author page', () => {
  it('A: an edited stem, published, renders on the content page', async () => {
    const t = await open();
    try {
      const marker = `Stem edited by the author-page test ${Date.now()}`;
      const stem = await openAuthorPage(t);

      await stem.fill(marker);
      await stem.blur();
      const { status, body } = await publish(t.page);

      assert.equal(status, 200);
      assert.deepEqual(body, { ok: true });
      await t.page.getByText('Content published.', { exact: true }).waitFor({ state: 'attached', timeout: 5000 });

      const rendered = await renderedContent(t);
      assert.equal(rendered.status, 'mounted 1 of 1 widget(s)');
      await t.page.getByText(marker).waitFor({ timeout: 5000 });

      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });
  it('B: a cleared option id, then Publish: the author is shown and told, and nothing is sent', async () => {
    const t = await open();
    try {
      const before = await storedEntry();
      await openAuthorPage(t);

      // As a person does it: into the field, select all, delete, Tab away, then press Publish.
      const optionId = t.page
        .getByRole('textbox', { name: MCQ_CATALOG['mcq.option.id.label'], exact: true })
        .first();
      await optionId.click();
      await t.page.keyboard.press('ControlOrMeta+A');
      await t.page.keyboard.press('Backspace');
      await t.page.keyboard.press('Tab');
      assert.equal(await optionId.inputValue(), '');

      // Every text the studio's live region takes from here on, recorded in the page.
      await t.page.evaluate(() => {
        const region = document.querySelector('.wn-live-region');
        window.__liveTexts = [];
        new MutationObserver(() => window.__liveTexts.push(region.textContent)).observe(region, {
          childList: true,
          characterData: true,
          subtree: true,
        });
      });
      await t.page.getByRole('button', { name: 'Publish content' }).click();

      // The field's own chrome.
      await t.page.locator('[data-wn-pointer="/options/0/id"] [aria-invalid="true"]').waitFor({ timeout: 5000 });
      const fieldMessage = (await t.page.locator('[data-wn-pointer="/options/0/id"] .wn-field__error-text').textContent()).trim();
      assert.notEqual(fieldMessage, '', 'the field names its error');

      // What a person perceives: a visible summary naming the field, focus on its heading, and
      // the live region speaking.
      const summary = t.page.locator('.wn-editor-refusal');
      await summary.waitFor({ state: 'visible', timeout: 5000 });
      const heading = summary.getByRole('heading', { name: 'Not saved', exact: true });
      assert.ok(await heading.isVisible(), 'the summary has a visible heading');
      const entry = summary.getByRole('button', { name: new RegExp(`^${MCQ_CATALOG['mcq.option.id.label']}: `) });
      assert.equal(await entry.count(), 1, 'the summary names Option ID');
      await settle(200);
      assert.equal(await focusedText(t.page), 'Not saved', 'focus moved to the summary heading');
      const spoken = await t.page.evaluate(() => window.__liveTexts.filter((text) => text.trim() !== ''));
      assert.ok(spoken.length > 0, 'the live region said something after Publish');
      console.log(`# B: live region after Publish ${JSON.stringify(spoken)}; summary ${JSON.stringify((await summary.innerText()).replace(/\s+/g, ' '))}`);

      await entry.click();
      assert.equal(await focusedId(t.page), await optionId.getAttribute('id'), 'activating the entry focuses the field');

      assert.deepEqual(
        t.requests.filter((r) => r.method === 'PUT'),
        [],
        'no PUT was sent',
      );
      assert.deepEqual(await storedEntry(), before, 'the stored entry is unchanged');
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });

  it("H: single braces in a passage are refused by the widget's own check, at the passage, before anything is sent", async () => {
    const t = await open();
    try {
      const path = '/author/content/fill-blanks-demo/widgets/paris-typed';
      const response = await t.page.goto(`${base}${path}`);
      assert.equal(response.status(), 200);
      const passage = t.page.getByRole('textbox', { name: FB_CATALOG['webnubs-fill-blanks.passage.label'], exact: true });
      await passage.waitFor({ state: 'visible', timeout: 15000 });

      await passage.fill('Mend the {fence} before the {hat} blows away.');
      await passage.blur();
      await t.page.getByRole('button', { name: 'Publish content' }).click();

      const refusal = t.page.locator('.wn-refusal');
      await refusal.waitFor({ state: 'visible', timeout: 5000 });
      const heading = (await refusal.locator('.wn-refusal__heading').textContent()).trim();
      assert.equal(heading, CHROME_EN['studio.publish.widgetRefusal.heading.one'].replace('{n}', '1'));
      const entry = refusal.locator('.wn-refusal__link');
      const text = (await entry.textContent()).trim();
      assert.ok(text.startsWith(`${FB_CATALOG['webnubs-fill-blanks.passage.label']}: `), `the entry names the passage: ${text}`);
      assert.match(text, /\{\{/, 'the message shows the double-brace syntax');

      await entry.click();
      assert.equal(await focusedId(t.page), await passage.getAttribute('id'), 'activating the entry focuses the passage');
      assert.deepEqual(t.requests.filter((r) => r.method === 'PUT'), [], 'no PUT was sent');
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });

  it('C: a server refusal is listed by label, focused, and never announced as published', async () => {
    const t = await open();
    try {
      const before = await storedEntry();
      // A tampered client: the PUT leaves with no stem, which the page itself would never send.
      await t.page.route(`${base}${AUTHOR_PATH}`, async (route) => {
        if (route.request().method() !== 'PUT') return route.continue();
        const sent = JSON.parse(route.request().postData());
        delete sent.config.stem;
        return route.continue({ postData: JSON.stringify(sent) });
      });
      const stem = await openAuthorPage(t);

      const { status, body } = await publish(t.page);
      assert.equal(status, 200);
      assert.equal(body.reason, 'needs-attention');

      const heading = t.page.getByRole('heading', { name: 'Not saved', exact: true });
      await heading.waitFor({ timeout: 5000 });
      await settle(200);
      assert.equal(await focusedText(t.page), 'Not saved', 'focus moved to the refusal heading');

      const entry = t.page.getByRole('button', { name: new RegExp(`^${MCQ_CATALOG['mcq.stem.label']}: `) });
      assert.equal(await entry.count(), 1, 'the stem is listed by its catalog label');

      const live = (await t.page.locator('.wn-live-region').allTextContents()).join(' ');
      assert.ok(!live.includes('Content published.'), `nothing announced a publish: "${live}"`);
      assert.equal(await t.page.getByText('Content published.', { exact: true }).count(), 0);

      await entry.click();
      assert.equal(await focusedId(t.page), await stem.getAttribute('id'), 'activating the entry focuses the stem');

      assert.deepEqual(await storedEntry(), before, 'the stored entry is unchanged');
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });
  it('D: the preview renders through the runtime viewer and never reaches the store', async () => {
    const t = await open();
    try {
      const stem = await openAuthorPage(t);
      const preview = t.page.locator('.wn-editor-preview__root');
      const status = t.page.locator('.wn-editor-preview__status');

      assert.match(await preview.locator('xpath=..').innerText(), /nothing you do here is saved/);
      const initial = await stem.inputValue();
      await preview.getByText(initial.replace(/\*\*/g, '').slice(0, 20)).first().waitFor({ timeout: 15000 });

      const marker = `Previewed stem ${Date.now()}`;
      await stem.fill(marker);
      await preview.getByText(marker).waitFor({ timeout: 5000 });

      const optionId = t.page
        .getByRole('textbox', { name: MCQ_CATALOG['mcq.option.id.label'], exact: true })
        .first();
      const id = await optionId.inputValue();
      await optionId.fill('');
      await status.getByText(CHROME_EN['studio.preview.stale.incomplete']).waitFor({ timeout: 5000 });
      assert.equal(await preview.getByText(marker).count(), 1, 'the previous preview stays');

      await optionId.fill(id);
      await status.getByText(CHROME_EN['studio.preview.stale.incomplete']).waitFor({ state: 'detached', timeout: 5000 });
      await preview.getByText(marker).waitFor({ timeout: 5000 });

      await preview.getByRole('radio').first().check();
      await preview.getByRole('button', { name: 'Check answer' }).click();
      await settle(800);

      const store = t.requests.filter((r) => /^\/grout\/(state|events|incidents)\b/.test(r.path));
      assert.deepEqual(store, [], 'the preview sent nothing to the store');
      const viewers = t.requests.filter((r) => r.path.endsWith('/viewer.js')).map((r) => r.path);
      assert.ok(viewers.length >= 1, 'the preview loaded a viewer');
      for (const path of viewers) assert.match(path, /^\/grout\/runtime\/[0-9a-f]{16}\/viewer\.js$/, 'only the runtime build\'s viewer.js');
      console.log(`# preview: ${t.diagnostics.length} no-adapter diagnostic(s) logged as console.error over this session`);
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });

  it('G: a migration chain on open is reported, and its configVersion is refused on publish', async () => {
    const t = await open();
    try {
      const before = await storedEntry();
      const synthetic = 'export const migrations = [{ version: 2, changelog: "Synthetic step for the author-page test", lossy: true, migrate: (c) => c }];';
      let migrationsPath = null;

      await t.page.route(`${base}${AUTHOR_PATH}`, async (route) => {
        if (route.request().method() !== 'GET') return route.continue();
        const response = await route.fetch();
        const html = await response.text();
        const rewritten = html.replace(
          /(<script type="application\/json" id="grout-author-data">)([\s\S]*?)(<\/script>)/,
          (_, open, json, close) => {
            const data = JSON.parse(json);
            const moduleId = new URL(data.files.formSchema).pathname.split('/')[3];
            migrationsPath = `/author/files/${moduleId}/migrations/-/0000000000000000`;
            data.files.migrations = migrationsPath;
            return open + JSON.stringify(data).replaceAll('<', '\\u003c') + close;
          },
        );
        return route.fulfill({ response, body: rewritten, headers: withoutLength(response.headers()) });
      });
      await t.page.route(`${base}/author/files/*/migrations/-/0000000000000000`, (route) =>
        route.fulfill({ status: 200, contentType: 'text/javascript', body: synthetic }),
      );
      await t.page.route(`${base}/author/files/*/form-schema/-/*`, async (route) => {
        const response = await route.fetch();
        const schema = await response.json();
        schema.configVersion = 2;
        return route.fulfill({ response, body: JSON.stringify(schema), headers: withoutLength(response.headers()) });
      });

      await openAuthorPage(t);
      assert.ok(migrationsPath, 'the data block was rewritten');

      await t.page.getByText('Content updated from version 1 to version 2', { exact: true }).waitFor({ timeout: 5000 });
      await t.page.getByRole('button', { name: CHROME_EN['studio.migration.show'] }).click();
      await t.page.getByText('Synthetic step for the author-page test').waitFor({ timeout: 5000 });
      await t.page.getByText(CHROME_EN['studio.migration.lossy']).waitFor({ timeout: 5000 });

      const [put] = await Promise.all([
        t.page.waitForRequest((r) => r.method() === 'PUT' && new URL(r.url()).pathname === AUTHOR_PATH),
        t.page.getByRole('button', { name: 'Publish content' }).click(),
      ]);
      assert.equal(JSON.parse(put.postData()).configVersion, 2);

      await t.page.getByRole('heading', { name: 'Not saved', exact: true }).waitFor({ timeout: 5000 });
      await t.page.locator('.wn-editor-refusal').getByText(/MIGRATE-037/).waitFor({ timeout: 5000 });
      assert.equal(await t.page.getByText('Content published.', { exact: true }).count(), 0);

      assert.deepEqual(await storedEntry(), before, 'the stored entry is unchanged');
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });

  it("I: a theme value previews live, survives a field edit, and is published with the config", async () => {
    const t = await open();
    try {
      const stem = await openAuthorPage(t);
      const section = t.page.locator('[data-wn-theme]');
      await openTheme(t.page);
      const gap = section.locator('[data-wn-token="--wn-space-sm"] input');
      await gap.fill('15px');
      await gap.dispatchEvent('change');
      await settle(800);
      assert.equal(await widgetProperty(t.page, '.wn-editor-preview__root', '--wn-space-sm'), '15px');

      const marker = `Themed stem ${Date.now()}`;
      await stem.fill(marker);
      await t.page.locator('.wn-editor-preview__root').getByText(marker).waitFor({ timeout: 5000 });
      assert.equal(await widgetProperty(t.page, '.wn-editor-preview__root', '--wn-space-sm'), '15px', 'a field edit kept the theme');

      const { status, body } = await publish(t.page);
      assert.equal(status, 200);
      assert.deepEqual(body, { ok: true });
      assert.deepEqual((await storedEntry()).tokens, { '--wn-space-sm': '15px' });
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });

  it("J: with the host's values shown as the starting point, and author theming off, there is no section and a publish keeps the stored theme", async () => {
    const t = await open();
    try {
      scratchSql(
        `insert into widget_themes (path, "values", author_theming, created_at, updated_at) ` +
          `values ('widgets/webnubs-widget-mcq.js', '{"--wn-space-xs":"3px"}', 1, datetime('now'), datetime('now'))`,
      );
      await openAuthorPage(t);
      await openTheme(t.page);
      const row = t.page.locator('[data-wn-theme] [data-wn-token="--wn-space-xs"]');
      await row.getByText('Host value: 3px').waitFor({ timeout: 5000 });
      await settle(800);
      assert.equal(await widgetProperty(t.page, '.wn-editor-preview__root', '--wn-space-xs'), '3px', "the preview has the host's value");

      scratchSql(`update widget_themes set author_theming = 0 where path = 'widgets/webnubs-widget-mcq.js'`);
      const before = (await storedEntry()).tokens;
      const stem = await openAuthorPage(t);
      assert.equal(await t.page.locator('[data-wn-theme]').count(), 0);
      await stem.fill(`Unthemed stem ${Date.now()}`);
      const { body } = await publish(t.page);
      assert.deepEqual(body, { ok: true });
      assert.deepEqual((await storedEntry()).tokens, before, 'the stored theme is untouched');
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      scratchSql(`delete from widget_themes`);
      await t.close();
    }
  });

  it('K: a theme value marked not valid refuses Publish, says why, and sends nothing', async () => {
    const t = await open();
    try {
      await openAuthorPage(t);
      await openTheme(t.page);
      const gap = t.page.locator('[data-wn-theme] [data-wn-token="--wn-space-md"] input');
      await gap.fill('8');
      await gap.dispatchEvent('change');
      const before = t.requests.filter((r) => r.method === 'PUT').length;
      await t.page.getByRole('button', { name: 'Publish content' }).click();
      const heading = t.page.getByRole('heading', { name: 'Not saved' });
      await heading.waitFor({ timeout: 5000 });
      await t.page.getByText('A theme value is marked as not valid').waitFor({ timeout: 5000 });
      await settle(400);
      assert.equal(t.requests.filter((r) => r.method === 'PUT').length, before, 'nothing was sent');
      assert.equal(await t.page.getByText('Content published.', { exact: true }).count(), 0);
    } finally {
      await t.close();
    }
  });

  it('E: the author page is exactly as CSP-strict as the content page, and nothing violated it', async () => {
    const t = await open();
    try {
      const author = await t.page.goto(`${base}${AUTHOR_PATH}`);
      const content = await (await fetch(`${base}${CONTENT_PATH}`)).headers.get('content-security-policy');
      const csp = author.headers()['content-security-policy'];
      const blank = (value) => value.replace(/'nonce-[^']+'/g, "'nonce-X'");

      assert.equal(blank(csp), blank(content));
      const scriptSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src'));
      assert.ok(!scriptSrc.includes("'unsafe-eval'"), scriptSrc);
      assert.ok(!scriptSrc.includes("'unsafe-inline'"), scriptSrc);

      await t.page.getByRole('textbox', { name: MCQ_CATALOG['mcq.stem.label'], exact: true }).waitFor({ timeout: 15000 });
      await settle();
      assert.deepEqual(authorViolations, [], 'no author page raised a CSP violation in cases A to D and G');

      // The anti-vacuity probe, last: an inline script with no nonce must be refused, and
      // the collector must see it.
      await t.page.evaluate(() => {
        const script = document.createElement('script');
        script.textContent = 'window.__groutProbeRan = true;';
        document.head.append(script);
      });
      const end = Date.now() + 5000;
      while (t.violations.length === 0 && Date.now() < end) await settle(50);
      assert.equal(t.violations.length, 1, 'exactly one violation: the probe');
      assert.equal(t.violations[0].directive, 'script-src-elem');
      assert.equal(await t.page.evaluate(() => window.__groutProbeRan === true), false, 'the probe never ran');
    } finally {
      await t.close();
    }
  });

  it('F: axe finds nothing the author page adds', async () => {
    /** Rule ids of violating nodes inside `rootSelector`, by each node's first (light-DOM) selector segment. */
    async function violationsInside(page, rootSelector) {
      const observation = await analyseRaw(page);
      const inside = [];
      const outside = [];
      for (const rule of observation.violatingRules) {
        for (const selector of rule.selectors) {
          const first = Array.isArray(selector) ? (Array.isArray(selector[0]) ? selector[0][0] : selector[0]) : selector;
          const within = await page.evaluate(
            ({ first, rootSelector }) => {
              try {
                const root = document.querySelector(rootSelector);
                const node = document.querySelector(first);
                return Boolean(root && node && root.contains(node));
              } catch {
                return false;
              }
            },
            { first, rootSelector },
          );
          (within ? inside : outside).push(rule.id);
        }
      }
      return { inside: inside.sort(), outside: outside.sort(), passed: observation.passedNodes };
    }

    const t = await open();
    try {
      await openAuthorPage(t);
      await t.page.locator('.wn-editor-preview__root').getByRole('button', { name: 'Check answer' }).waitFor({ timeout: 15000 });
      const ready = await violationsInside(t.page, '.wn-editor-preview__root');
      assert.ok(ready.passed > 0, 'axe inspected nothing');
      assert.deepEqual(ready.outside, [], 'violations the author page adds (ready)');

      // Case C's refusal state.
      await t.page.route(`${base}${AUTHOR_PATH}`, async (route) => {
        if (route.request().method() !== 'PUT') return route.continue();
        const sent = JSON.parse(route.request().postData());
        delete sent.config.stem;
        return route.continue({ postData: JSON.stringify(sent) });
      });
      await publish(t.page);
      await t.page.getByRole('heading', { name: 'Not saved', exact: true }).waitFor({ timeout: 5000 });
      const refused = await violationsInside(t.page, '.wn-editor-preview__root');
      assert.deepEqual(refused.outside, [], 'violations the author page adds (refusal)');

      await t.page.goto(`${base}${CONTENT_PATH}`);
      await t.page.locator('[data-grout-status]').filter({ hasText: /^mounted / }).waitFor({ timeout: 15000 });
      // Whatever axe finds inside the preview is exactly what it finds for the same widget on
      // the content page: the preview is the render path's viewer, so they are one judgement.
      const rendered = await violationsInside(t.page, '[data-grout-viewer]');
      assert.deepEqual(ready.inside, rendered.inside, 'the preview widget is judged as the content page widget is (ready)');
      assert.deepEqual(refused.inside, rendered.inside, 'the preview widget is judged as the content page widget is (refusal)');
      console.log(`# axe: author page outside the preview ${JSON.stringify(ready.outside)} / ${JSON.stringify(refused.outside)}; inside the preview ${JSON.stringify(ready.inside)} / ${JSON.stringify(refused.inside)}; content page inside the viewer element ${JSON.stringify(rendered.inside)}`);
    } finally {
      await t.close();
    }
  });
});
