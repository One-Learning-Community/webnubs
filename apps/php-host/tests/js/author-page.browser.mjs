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
// DB and storage/ that the copy was taken from. The copy is migrated before the server starts.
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

// The conformance suite's axe wrapper, reached by path: grout-host is not a workspace package.
import { analyseRaw } from '../../../../packages/conformance/src/assertions/index.js';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const WORKSPACE = join(APP, '../..');
const LIVE_DB = join(APP, 'database/database.sqlite');
const AUTHOR_PATH = '/author/content/photosynthesis-demo';
const PUBLISH_PATH = `${AUTHOR_PATH}/publish`;
const CONTENT_PATH = '/content/photosynthesis-demo';

/** The viewer's documented operator diagnostic in its no-adapter (preview) mode. */
const NO_ADAPTER_DIAGNOSTIC = '[viewer] no adapter was supplied';

const MCQ_CATALOG = JSON.parse(readFileSync(join(WORKSPACE, 'widgets/mcq/authoring/en.json'), 'utf8'));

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
  execFileSync('php', ['artisan', 'migrate', '--force', '--no-interaction'], { cwd: APP, env: { ...process.env, DB_DATABASE: copy }, stdio: 'ignore' });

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

/** Press Publish: the page saves the draft (PUT), then publishes it (POST). Answers both verdicts. */
async function publish(page) {
  const [put] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === AUTHOR_PATH),
    page.getByRole('button', { name: 'Publish content' }).click(),
  ]);
  const body = await put.json();
  if (put.status() !== 200 || body.ok !== true) return { status: put.status(), body };
  const post = await page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === PUBLISH_PATH);
  return { status: post.status(), body: await post.json(), saved: body };
}

/** The content page as a learner sees it: booted, and the text of the widget's shadow root. */
async function renderedContent(t) {
  await t.page.goto(`${base}${CONTENT_PATH}`);
  const status = t.page.locator('[data-grout-status]');
  await status.filter({ hasText: /^mounted / }).waitFor({ state: 'attached', timeout: 15000 });
  return { status: await status.textContent() };
}

/** The entry as the server stores it, read from the content page's grout-data by Node. */
async function storedEntry() {
  const html = await (await fetch(`${base}${CONTENT_PATH}`)).text();
  const match = html.match(/<script type="application\/json" data-grout-data>([\s\S]*?)<\/script>/);
  assert.ok(match, 'the content page carries its data block');
  return JSON.parse(match[1]).content.widgets[0];
}

/** Let queued work settle, from Node. */
const settle = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms));

/** The id of the focused element's, read without evaluating a string in the page. */
const focusedId = (page) => page.evaluate(() => document.activeElement?.id ?? null);
const focusedText = (page) => page.evaluate(() => document.activeElement?.textContent?.trim() ?? null);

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

      await t.page.getByRole('button', { name: 'Publish content' }).click();

      // The field's own chrome.
      await t.page.locator('[data-wn-widget] [data-wn-pointer="/options/0/id"] [aria-invalid="true"]').waitFor({ timeout: 5000 });
      const fieldMessage = (await t.page.locator('[data-wn-widget] [data-wn-pointer="/options/0/id"] .wn-field__error-text').textContent()).trim();
      assert.notEqual(fieldMessage, '', 'the field names its error');

      // What a person perceives: a visible summary naming the field, and focus on the field.
      const summary = t.page.locator('.wn-editor-refusal');
      await summary.waitFor({ state: 'visible', timeout: 5000 });
      const heading = summary.getByRole('heading', { name: 'Not saved', exact: true });
      assert.ok(await heading.isVisible(), 'the summary has a visible heading');
      const entry = summary.getByRole('button', { name: new RegExp(`^${MCQ_CATALOG['mcq.option.id.label']}: `) });
      assert.equal(await entry.count(), 1, 'the summary names Option ID, once');
      await settle(200);
      // check() opens the widget holding the problem and focuses the field itself.
      assert.equal(await focusedId(t.page), await optionId.getAttribute('id'), 'focus moved to the field');
      console.log(`# B: summary ${JSON.stringify((await summary.innerText()).replace(/\s+/g, ' '))}`);

      await heading.focus();
      await entry.click();
      assert.equal(await focusedId(t.page), await optionId.getAttribute('id'), 'activating the entry focuses the field');

      assert.deepEqual(
        t.requests.filter((r) => r.method !== 'GET'),
        [],
        'nothing was sent',
      );
      assert.deepEqual(await storedEntry(), before, 'the stored entry is unchanged');
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });

  it('C: a server refusal, at a whole-document pointer, is listed by label, focused, and never announced as published', async () => {
    const t = await open();
    try {
      const before = await storedEntry();
      // A tampered client: the PUT leaves with a stem that is not text, which the page itself would never send.
      await t.page.route(`${base}${AUTHOR_PATH}`, async (route) => {
        if (route.request().method() !== 'PUT') return route.continue();
        const sent = JSON.parse(route.request().postData());
        sent.content.widgets[0].config.stem = 42;
        return route.continue({ postData: JSON.stringify(sent) });
      });
      const stem = await openAuthorPage(t);

      const { status, body } = await publish(t.page);
      assert.equal(status, 200);
      assert.equal(body.reason, 'invalid');
      assert.equal(body.problems[0].pointer, '/widgets/0/config/stem');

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
  it('D: Save draft keeps the edit unpublished; the content page is unchanged until Publish', async () => {
    const t = await open();
    try {
      const before = await storedEntry();
      const marker = `Draft only ${Date.now()}`;
      const stem = await openAuthorPage(t);
      await stem.fill(marker);
      await stem.blur();

      const [put] = await Promise.all([
        t.page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === AUTHOR_PATH),
        t.page.getByRole('button', { name: 'Save draft' }).click(),
      ]);
      assert.equal(put.status(), 200);
      assert.deepEqual(await put.json(), { ok: true });
      const sent = JSON.parse(put.request().postData());
      assert.deepEqual(Object.keys(sent), ['content']);
      assert.equal(sent.content.widgets[0].config.stem, marker);
      await t.page.getByText('Draft saved.', { exact: true }).first().waitFor({ state: 'attached', timeout: 5000 });

      assert.deepEqual(await storedEntry(), before, 'learners still see the published entry');
      await t.page.reload();
      await openAuthorPage(t);
      assert.equal(await t.page.getByRole('textbox', { name: MCQ_CATALOG['mcq.stem.label'], exact: true }).inputValue(), marker, 'the page reopens on the draft');
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });

  it('G: Discard draft asks first, then drops the saved draft and reopens on the published content', async () => {
    const t = await open();
    try {
      const marker = `Discard me ${Date.now()}`;
      const published = (await storedEntry()).config.stem;
      const stem = await openAuthorPage(t);
      await stem.fill(marker);
      await stem.blur();
      await Promise.all([
        t.page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === AUTHOR_PATH),
        t.page.getByRole('button', { name: 'Save draft' }).click(),
      ]);

      await t.page.getByRole('button', { name: 'Discard draft' }).click();
      // Asks first: nothing is sent until the author confirms.
      const keep = t.page.getByRole('button', { name: 'Keep the draft' });
      await keep.waitFor({ timeout: 5000 });
      await keep.click();
      await t.page.getByRole('button', { name: 'Discard draft' }).click();
      // The page reloads itself after a discard; wait for that load rather than racing it.
      const [post] = await Promise.all([
        t.page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === `${AUTHOR_PATH}/discard`),
        t.page.waitForEvent('load'),
        t.page.getByRole('button', { name: 'Discard it' }).click(),
      ]);
      assert.equal(post.status(), 200);
      const reopened = t.page.getByRole('textbox', { name: MCQ_CATALOG['mcq.stem.label'], exact: true });
      await reopened.waitFor({ state: 'visible', timeout: 15000 });
      assert.equal(await reopened.inputValue(), published, 'the page reopens on the published content');
      assert.equal(await t.page.getByRole('button', { name: 'Discard draft' }).count(), 0, 'no draft, no Discard');
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });

  it('E: the author page is exactly as CSP-strict as the content page, and nothing violated it', async () => {
    const t = await open();
    try {
      const author = await t.page.goto(`${base}${AUTHOR_PATH}`);
      const learner = await fetch(`${base}${CONTENT_PATH}`);
      await learner.text(); // an unread body trips an assertion inside Node's own fetch when the socket closes
      const content = learner.headers.get('content-security-policy');
      const csp = author.headers()['content-security-policy'];
      const blank = (value) => value.replace(/'nonce-[^']+'/g, "'nonce-X'");

      assert.equal(blank(csp), blank(content));
      const scriptSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src'));
      assert.ok(!scriptSrc.includes("'unsafe-eval'"), scriptSrc);
      assert.ok(!scriptSrc.includes("'unsafe-inline'"), scriptSrc);

      await t.page.getByRole('textbox', { name: MCQ_CATALOG['mcq.stem.label'], exact: true }).waitFor({ timeout: 15000 });
      await settle();
      assert.deepEqual(authorViolations, [], 'no author page raised a CSP violation in cases A to C');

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
        sent.content.widgets[0].config.stem = 42;
        return route.continue({ postData: JSON.stringify(sent) });
      });
      await publish(t.page);
      await t.page.getByRole('heading', { name: 'Not saved', exact: true }).waitFor({ timeout: 5000 });
      const refused = await violationsInside(t.page, '.wn-editor-preview__root');
      assert.deepEqual(refused.outside, [], 'violations the author page adds (refusal)');

      await t.page.goto(`${base}${CONTENT_PATH}`);
      await t.page.locator('[data-grout-status]').filter({ hasText: /^mounted / }).waitFor({ state: 'attached', timeout: 15000 });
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
