// The composition pages in headless Chromium, end to end, against a SCRATCH COPY of the database.
//
//   node --test tests/js/compose-page.browser.mjs          (from apps/php-host)
//
// HARD RULE: no probe writes the live DB. The live database is copied READ-ONLY
// (`mode=ro&immutable=1`, sqlite3 `.backup`) into GROUT_SCRATCH_DIR (default: the OS temp
// dir), the copy is asserted to be a different file, the copy alone is migrated (DB_DATABASE
// pointed at it, and the live file's migration table is compared before and after), and a
// `php -S` on 127.0.0.1 serves this working tree against the copy. Every write below lands in
// the copy, and the copy is deleted afterwards. The test refuses to drive any other host.
//
// Prerequisites: `php artisan grout:runtime`, `php artisan grout:studio`, and the six sample
// widgets and webnubs-estimate installed (`webnubs:install`), all as recorded in the live DB and
// storage/ that the copy was taken from.
//
// NEVER `page.waitForFunction` (see author-page.browser.mjs): waiting is done with locators,
// `waitForResponse`, `waitForURL` and polling from Node.

import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import playwright from 'playwright';

// The conformance suite's axe wrapper, reached by path: grout-host is not a workspace package.
import { analyseRaw } from '../../../../packages/conformance/src/assertions/index.js';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const LIVE_DB = join(APP, 'database/database.sqlite');

const ESTIMATE = 'widgets/webnubs-estimate.js';
const TRUE_FALSE = 'widgets/webnubs-widget-true-false.js';
const FILL_BLANKS = 'widgets/webnubs-widget-fill-blanks.js';
/** A true-or-false config its form schema and its own check both accept. */
const TRUE_FALSE_CONFIG = Object.freeze({ statement: 'Water boils at 100 °C at sea level.', answer: true });
const MCQ = 'widgets/webnubs-widget-mcq.js';
const CONTAINER = 'widgets/webnubs-widget-container.js';

/** Every CSP violation any document raised, across every case. */
const allViolations = [];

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

/** The live file's migration table, read-only, so the copy's migrate is proved to touch only the copy. */
const liveMigrations = () =>
  execFileSync('sqlite3', [`file:${LIVE_DB}?mode=ro&immutable=1`, 'select migration from migrations order by id'], { encoding: 'utf8' });

before(async () => {
  scratchDir = mkdtempSync(join(process.env.GROUT_SCRATCH_DIR ?? tmpdir(), 'grout-compose-'));
  const copy = join(scratchDir, 'database.sqlite');
  execFileSync('sqlite3', [`file:${LIVE_DB}?mode=ro&immutable=1`, `.backup '${copy}'`]);
  assert.notEqual(realpathSync(copy), realpathSync(LIVE_DB), 'the scratch copy IS the live database');

  // The copy, and only the copy, gets this task's schema.
  const liveBefore = liveMigrations();
  execFileSync('php', ['artisan', 'migrate', '--force', '--no-interaction'], {
    cwd: APP,
    env: { ...process.env, DB_DATABASE: copy },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  assert.equal(liveMigrations(), liveBefore, 'migrating the copy changed the live migration table');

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

/** A fresh context and page, collecting console errors, page errors and CSP violations. */
async function open() {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];

  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

  // A binding, not a page global: it survives navigation, and calling it evaluates nothing.
  const violations = [];
  await page.exposeFunction('__groutCspViolation', (violation) => {
    violations.push(violation);
    allViolations.push(violation);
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

  // Every operation's answer, captured as it passes: the page reloads or navigates on success,
  // after which a response body can no longer be read.
  const answers = [];
  await page.route(
    (url) => url.pathname.startsWith('/author/content'),
    async (route) => {
      const request = route.request();
      if (!['POST', 'PUT'].includes(request.method())) return route.continue();
      const response = await route.fetch();
      const text = await response.text();
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
      answers.push({ method: request.method(), path: new URL(request.url()).pathname, status: response.status(), body });
      return route.fulfill({ response, body: text });
    },
  );

  return { context, page, errors, violations, answers, close: () => context.close() };
}

/** Let queued work settle, from Node. */
const settle = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));

/** The focused element, described without evaluating a string in the page. */
const focused = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return {
      id: el?.id ?? null,
      tag: el?.tagName ?? null,
      text: el?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
      widgetId: el?.closest('[data-widget-id]')?.dataset.widgetId ?? null,
      focusTarget: el?.hasAttribute('data-focus-target') ?? false,
    };
  });

/** Poll from Node until the focused element satisfies `test`. */
async function focusSettles(page, test, what, deadlineMs = 5000) {
  const end = Date.now() + deadlineMs;
  let last;
  while (Date.now() < end) {
    try {
      last = await focused(page);
      if (test(last)) return last;
    } catch (error) {
      // The operation's reload is in flight; its document is not there to ask yet.
      if (!String(error).includes('Execution context was destroyed')) throw error;
    }
    await settle(50);
  }
  assert.fail(`focus never reached ${what}; it is on ${JSON.stringify(last)}`);
}

/** The widget ids in the list, in order. */
const listed = (page) =>
  page.locator('#widget-list > li[data-widget-id]').evaluateAll((items) => items.map((item) => item.dataset.widgetId));

/** Press a control from the keyboard and wait for the operation it starts to be answered. */
async function pressAndAnswer(t, locator, pathSuffix) {
  await locator.focus();
  const seen = t.answers.length;
  await t.page.keyboard.press('Enter');
  const end = Date.now() + 15000;
  while (Date.now() < end) {
    const answer = t.answers.slice(seen).find((a) => a.path.endsWith(pathSuffix));
    if (answer) return answer;
    await settle(50);
  }
  assert.fail(`no answer from ${pathSuffix}`);
}

/**
 * Press Publish and answer the publish itself: Publish first posts a dry run, whose answer carries
 * the draft's `check` data and `revision` (LIFECYCLE-031), then the publish bound to it.
 */
async function publishAndAnswer(t) {
  await t.page.getByRole('button', { name: 'Publish', exact: true }).focus();
  const seen = t.answers.length;
  await t.page.keyboard.press('Enter');
  const end = Date.now() + 15000;
  while (Date.now() < end) {
    const answer = t.answers.slice(seen).find((a) => a.path.endsWith('/publish') && !('check' in (a.body ?? {})));
    if (answer) return answer;
    await settle(50);
  }
  assert.fail('no answer from the publish');
}

/** Create content from the index page, by keyboard; answers the compose page's path. */
async function createFromIndex(t, title) {
  await t.page.goto(`${base}/author`);
  const input = t.page.getByRole('textbox', { name: 'Title', exact: true });
  await input.fill(title);
  const { body } = await pressAndAnswer(t, input, '/author/content');
  assert.equal(body.ok, true, JSON.stringify(body));
  const path = new URL(body.url).pathname;
  await t.page.waitForURL(`${base}${path}`);
  await focusSettles(t.page, (f) => f.id === 'compose-heading', 'the new page\'s heading');
  return path;
}

/** Add a widget by keyboard: choose its module, name it, press Add. Answers its widgetId. */
async function addByKeyboard(t, module, name) {
  const form = t.page.locator('form[data-op="add"]');
  await form.getByRole('combobox', { name: 'Module', exact: true }).selectOption(module);
  await form.getByRole('textbox', { name: /^Name/ }).fill(name);
  const { body } = await pressAndAnswer(t, form.getByRole('button', { name: 'Add widget', exact: true }), '/widgets');
  assert.equal(body.ok, true, JSON.stringify(body));
  await focusSettles(t.page, (f) => f.widgetId === body.focus && f.focusTarget, `the heading of ${body.focus}`);
  return body.focus;
}

/** Configure one entry through the author page's real save endpoint, in this browser session. */
async function configure(t, contentId, widgetId, config) {
  const data = JSON.parse(await t.page.locator('#grout-compose-data').textContent());
  const response = await t.page.request.put(`${base}/author/content/${contentId}/widgets/${widgetId}`, {
    data: JSON.stringify({ config, configVersion: 1 }),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': data.csrfToken },
  });
  assert.equal(response.status(), 200);
  assert.deepEqual(await response.json(), { ok: true });
}

/** Open the content page and read its status line once it has mounted. */
async function mountedStatus(page, path) {
  await page.goto(`${base}${path.replace('/author/content/', '/content/')}`);
  const status = page.locator('[data-grout-status]');
  await status.filter({ hasText: /^mounted / }).waitFor({ timeout: 15000 });
  return { text: await status.textContent(), ok: await status.getAttribute('data-ok') };
}

describe('the composition pages', () => {
  it('A: create content, add a widget by keyboard, configure it, publish, and it mounts', async () => {
    const t = await open();
    try {
      const path = await createFromIndex(t, 'Earth facts');
      // The estimate has no form schema, so Add names it instead of offering it.
      const modules = await t.page.locator('form[data-op="add"]').getByRole('combobox', { name: 'Module', exact: true }).locator('option').evaluateAll((options) => options.map((o) => o.value));
      assert.ok(!modules.includes(ESTIMATE), 'the estimate is not offered');
      assert.match(await t.page.locator('section[aria-labelledby="add-heading"]').innerText(), /Not offered: .*\(widgets\/webnubs-estimate\.js\)\. It was installed without an authoring form/);

      const fact = await addByKeyboard(t, TRUE_FALSE, 'Boiling point');
      await configure(t, path.split('/')[3], fact, TRUE_FALSE_CONFIG);
      await t.page.reload();

      const { body } = await publishAndAnswer(t);
      assert.deepEqual(body, { ok: true });
      await focusSettles(t.page, (f) => f.id === 'publish-heading', 'the Publish heading');

      const status = await mountedStatus(t.page, path);
      assert.equal(status.text, 'mounted 1 of 1 widget(s)');
      assert.equal(status.ok, 'true');
      assert.deepEqual(t.violations, [], 'CSP violations');
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });

  it('B: reorder, duplicate, a refused rename, a refused publish and a remove, all from the keyboard', async () => {
    const t = await open();
    try {
      await createFromIndex(t, 'Case B');
      const estimate = await addByKeyboard(t, TRUE_FALSE, 'Seconds estimate');
      const mcq = await addByKeyboard(t, MCQ, 'Pick the gas');
      const item = (id) => t.page.locator('#widget-list > li').filter({ has: t.page.locator(`[data-focus-target]`, { hasText: new RegExp(`^${id} `) }) });

      // Move up, from the keyboard: focus lands on the moved widget's heading.
      const { body: moved } = await pressAndAnswer(t, item(mcq).getByRole('button', { name: `Move up ${mcq}`, exact: true }), '/move');
      assert.deepEqual(moved, { ok: true, focus: mcq });
      const onMoved = await focusSettles(t.page, (f) => f.widgetId === mcq && f.focusTarget, 'the moved heading');
      assert.match(onMoved.text, new RegExp(`^${mcq} \\(position 1 of 2\\)$`));
      assert.deepEqual(await listed(t.page), [mcq, estimate]);

      // Duplicate: the copy is right after its source, and focus lands on it.
      const { body: duplicated } = await pressAndAnswer(t, item(mcq).getByRole('button', { name: `Duplicate ${mcq}`, exact: true }), '/duplicate');
      const copy = duplicated.focus;
      assert.match(copy, /^pick-the-gas-[a-z][a-z0-9]{3}$/);
      await focusSettles(t.page, (f) => f.widgetId === copy && f.focusTarget, 'the copy\'s heading');
      assert.deepEqual(await listed(t.page), [mcq, copy, estimate]);

      // Rename the copy to the original's id: refused, and a person SEES it: a visible summary
      // with focus on it, naming the rule.
      const copyItem = item(copy);
      await copyItem.locator('summary').focus();
      await t.page.keyboard.press('Enter');
      await copyItem.getByRole('textbox', { name: 'New widget id' }).fill(mcq);
      const { body: renamed } = await pressAndAnswer(t, copyItem.getByRole('button', { name: `Rename ${copy}`, exact: true }), '/rename');
      assert.equal(renamed.rule, 'ENVELOPE-007');
      const summary = t.page.locator('#compose-refusal');
      await summary.waitFor({ state: 'visible', timeout: 5000 });
      await focusSettles(t.page, (f) => f.id === 'compose-refusal', 'the refusal summary');
      assert.match(await summary.innerText(), /ENVELOPE-007/);
      assert.deepEqual(await listed(t.page), [mcq, copy, estimate], 'nothing changed');

      // Publish while both MCQs need attention: refused, summarised, focused, and linked to the
      // MCQ's editor.
      const { body: refused } = await publishAndAnswer(t);
      assert.equal(refused.rule, 'MIGRATE-044');
      await focusSettles(t.page, (f) => f.id === 'compose-refusal', 'the refusal summary');
      assert.equal(await summary.getByRole('heading', { name: 'Not published', exact: true }).count(), 1);
      assert.match(await summary.innerText(), /MIGRATE-044/);
      const editor = summary.getByRole('link', { name: `Edit ${mcq}`, exact: true }).first();
      assert.equal(new URL(await editor.getAttribute('href')).pathname, `/author/content/${new URL(t.page.url()).pathname.split('/')[3]}/widgets/${mcq}`);

      // A transport fault is shown too: the session expired (419), focus on the summary.
      await t.page.route(`${base}/author/content/*/duplicate`, (route) => route.fulfill({ status: 419, contentType: 'application/json', body: '{"message":"CSRF token mismatch."}' }));
      await item(estimate).getByRole('button', { name: `Duplicate ${estimate}`, exact: true }).focus();
      await t.page.keyboard.press('Enter');
      await focusSettles(t.page, (f) => f.id === 'compose-refusal', 'the refusal summary after a 419');
      assert.match(await summary.innerText(), /session or its security token expired/);
      await t.page.unroute(`${base}/author/content/*/duplicate`);

      // Remove the copy: focus lands on the Widgets heading.
      const { body: removed } = await pressAndAnswer(t, item(copy).getByRole('button', { name: `Remove ${copy}`, exact: true }), '/remove');
      assert.deepEqual(removed, { ok: true, focus: null });
      await focusSettles(t.page, (f) => f.id === 'widgets-heading', 'the Widgets heading');
      assert.deepEqual(await listed(t.page), [mcq, estimate]);

      assert.deepEqual(t.violations, [], 'CSP violations');
      assert.deepEqual(t.errors.filter((e) => !e.includes('419')), [], 'console errors');
    } finally {
      await t.close();
    }
  });

  it('C: the brief\'s flow: two leaves, reorder, duplicate, a labelled and gated container, publish, and 4 of 4 mount', async () => {
    const t = await open();
    try {
      const composePath = await createFromIndex(t, 'Case C');
      const contentId = composePath.split('/')[3];
      const mcq = await addByKeyboard(t, MCQ, 'Pick the gas');
      const estimate = await addByKeyboard(t, TRUE_FALSE, 'Estimate it');
      const item = (id) => t.page.locator('#widget-list > li').filter({ has: t.page.locator('[data-focus-target]', { hasText: new RegExp(`^${id} `) }) });

      // Reorder by keyboard, then duplicate the MCQ.
      await pressAndAnswer(t, item(estimate).getByRole('button', { name: `Move up ${estimate}`, exact: true }), '/move');
      await focusSettles(t.page, (f) => f.widgetId === estimate && f.focusTarget, 'the moved heading');
      const { body: duplicated } = await pressAndAnswer(t, item(mcq).getByRole('button', { name: `Duplicate ${mcq}`, exact: true }), '/duplicate');
      const copy = duplicated.focus;
      await focusSettles(t.page, (f) => f.widgetId === copy && f.focusTarget, 'the copy\'s heading');
      assert.deepEqual(await listed(t.page), [estimate, mcq, copy]);

      // Add a container, both policies chosen, from the keyboard.
      const containerForm = t.page.locator('form[data-op="add"][data-container]');
      await containerForm.getByRole('combobox', { name: 'Container module', exact: true }).selectOption(CONTAINER);
      await containerForm.getByRole('textbox', { name: /^Container name/ }).fill('Unit steps');
      await containerForm.getByRole('combobox', { name: 'Aggregation policy', exact: true }).selectOption('mean');
      await containerForm.getByRole('combobox', { name: 'Unattempted-child policy', exact: true }).selectOption('count-as-zero');
      const { body: added } = await pressAndAnswer(t, containerForm.getByRole('button', { name: 'Add container', exact: true }), '/widgets');
      const steps = added.focus;
      await focusSettles(t.page, (f) => f.widgetId === steps && f.focusTarget, 'the container\'s heading');

      // Its editor: two slots, added and moved from the keyboard.
      await item(steps).getByRole('link', { name: `Edit container ${steps}`, exact: true }).focus();
      await t.page.keyboard.press('Enter');
      await t.page.waitForURL(`${base}/author/content/${contentId}/containers/${steps}`);
      const editorUrl = t.page.url();
      const slotRows = t.page.locator('#slot-rows > li');
      const addSlot = t.page.getByRole('button', { name: 'Add a slot', exact: true });

      await addSlot.focus();
      await t.page.keyboard.press('Enter');
      await focusSettles(t.page, (f) => f.tag === 'SELECT', 'the new slot\'s child control');
      await slotRows.nth(0).getByRole('combobox', { name: 'Child widget' }).selectOption(estimate);
      await slotRows.nth(0).getByRole('textbox', { name: 'Label' }).fill('Estimate it');

      await addSlot.focus();
      await t.page.keyboard.press('Enter');
      await slotRows.nth(1).getByRole('combobox', { name: 'Child widget' }).selectOption(mcq);
      await slotRows.nth(1).getByRole('textbox', { name: 'Label' }).fill('Pick the gas');

      await slotRows.nth(1).getByRole('button', { name: 'Move slot up', exact: true }).focus();
      await t.page.keyboard.press('Enter');
      const movedTo = await focused(t.page);
      assert.equal(movedTo.tag, 'INPUT', 'focus follows the moved row to its label');
      assert.equal(await slotRows.nth(0).getByRole('textbox', { name: 'Label' }).inputValue(), 'Pick the gas');

      const { body: saved } = await pressAndAnswer(t, t.page.getByRole('button', { name: 'Save container', exact: true }), '/container');
      assert.equal(saved.ok, true, JSON.stringify(saved));
      await focusSettles(t.page, (f) => f.id === 'container-heading', 'the editor heading');

      // A gate over the SAVED slots: "Estimate it" is available when "Pick the gas" is responded.
      await t.page.getByRole('button', { name: 'Add a gate', exact: true }).focus();
      await t.page.keyboard.press('Enter');
      const gate = t.page.locator('#gate-rows > li').first();
      await gate.getByRole('combobox', { name: 'Slot', exact: true }).selectOption({ label: 'Estimate it' });
      await gate.getByRole('combobox', { name: 'is available when slot' }).selectOption({ label: 'Pick the gas' });
      await gate.getByRole('combobox', { name: 'has aspect' }).selectOption('responded');
      await gate.getByRole('combobox', { name: 'equal to' }).selectOption('true');
      const { body: gated } = await pressAndAnswer(t, t.page.getByRole('button', { name: 'Save container', exact: true }), '/container');
      assert.equal(gated.ok, true, JSON.stringify(gated));
      await focusSettles(t.page, (f) => f.id === 'container-heading', 'the editor heading');

      const editorAxe = await analyseRaw(t.page);
      assert.ok(editorAxe.passedNodes > 0, 'axe inspected nothing');
      assert.deepEqual(editorAxe.violatingRules.map((r) => r.id), [], 'axe on the container editor');

      // Configure both MCQs through part 2's real save endpoint, in this browser session.
      const data = JSON.parse(await t.page.locator('#grout-compose-data').textContent());
      const valid = (stem) => ({
        config: {
          stem,
          multipleAnswer: false,
          options: [
            { id: 'co2', label: 'Carbon dioxide', correct: true },
            { id: 'water', label: 'Water', correct: false },
          ],
        },
        configVersion: 1,
      });
      await configure(t, contentId, estimate, TRUE_FALSE_CONFIG);
      for (const [id, stem] of [[mcq, 'Which gas do plants take in?'], [copy, 'Which gas do we breathe out?']]) {
        const response = await t.page.request.put(`${base}/author/content/${contentId}/widgets/${id}`, {
          data: JSON.stringify(valid(stem)),
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': data.csrfToken },
        });
        assert.equal(response.status(), 200);
        assert.deepEqual(await response.json(), { ok: true });
      }

      // Publish from the composition page, and the content page mounts all four.
      await t.page.goto(`${base}${composePath}`);
      const composeAxe = await analyseRaw(t.page);
      assert.ok(composeAxe.passedNodes > 0, 'axe inspected nothing');
      assert.deepEqual(composeAxe.violatingRules.map((r) => r.id), [], 'axe on the composition page');
      const { body: published } = await publishAndAnswer(t);
      assert.deepEqual(published, { ok: true });
      await focusSettles(t.page, (f) => f.id === 'publish-heading', 'the Publish heading');

      const status = await mountedStatus(t.page, composePath);
      assert.equal(status.text, 'mounted 4 of 4 widget(s)');
      assert.equal(status.ok, 'true');
      assert.ok(editorUrl.includes('/containers/'));

      assert.deepEqual(t.errors, [], 'console errors');
      assert.deepEqual(allViolations, [], 'no CSP violation on any page in cases A to C');
    } finally {
      await t.close();
    }
  });
  it("D: Publish asks each widget its own check, and single braces in a passage are refused with the widget's words and an edit link", async () => {
    const t = await open();
    try {
      const path = await createFromIndex(t, 'Case D');
      const contentId = path.split('/')[3];
      const blanks = await addByKeyboard(t, FILL_BLANKS, 'Mend the fence');
      // The form schema cannot check blank markers, so the server accepts this save.
      await configure(t, contentId, blanks, { passage: 'Mend the {fence} before the {hat} blows away.' });
      await t.page.reload();

      const publishes = () => t.answers.filter((a) => a.path.endsWith('/publish'));
      await t.page.getByRole('button', { name: 'Publish', exact: true }).focus();
      await t.page.keyboard.press('Enter');
      const summary = t.page.locator('#compose-refusal');
      await focusSettles(t.page, (f) => f.id === 'compose-refusal', 'the refusal summary');
      const text = await summary.innerText();
      assert.match(text, /widget-check/);
      assert.match(text, new RegExp(`${blanks} /passage: widget-check\\. .*\\{\\{`));
      const edit = summary.getByRole('link', { name: `Edit ${blanks}`, exact: true });
      assert.equal(new URL(await edit.getAttribute('href')).pathname, `/author/content/${contentId}/widgets/${blanks}`);
      assert.equal(publishes().length, 1, 'only the dry run reached the server');
      assert.equal(typeof publishes()[0].body.revision, 'string', 'the dry run answered a revision');

      // Fixed, it publishes, and mounts.
      await configure(t, contentId, blanks, { passage: 'Mend the {{fence}} before the {{hat}} blows away.' });
      await t.page.reload();
      const { body } = await publishAndAnswer(t);
      assert.deepEqual(body, { ok: true });
      await focusSettles(t.page, (f) => f.id === 'publish-heading', 'the Publish heading');
      const status = await mountedStatus(t.page, path);
      assert.equal(status.text, 'mounted 1 of 1 widget(s)');
      assert.deepEqual(t.violations, [], 'CSP violations');
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });

  it('E: an entry the host could not resolve to a loadable module is refused by name, never published unchecked', async () => {
    const t = await open();
    try {
      const path = await createFromIndex(t, 'Case E');
      const contentId = path.split('/')[3];
      const fact = await addByKeyboard(t, TRUE_FALSE, 'Boiling point');
      await configure(t, contentId, fact, TRUE_FALSE_CONFIG);
      await t.page.reload();

      // The host names an entry it could not resolve (a module recorded without a served path,
      // which CompositionTest covers server-side); the page must refuse it rather than skip it.
      const sent = [];
      await t.page.route(`${base}/author/content/${contentId}/publish`, async (route) => {
        const body = JSON.parse(route.request().postData() ?? '{}');
        sent.push(body);
        const response = await route.fetch();
        const answer = await response.json();
        if (body.dryRun === true && answer.ok === true) {
          answer.check.unresolved = [{ widgetId: 'ghost-entry', message: 'no content-addressed served path' }];
        }
        return route.fulfill({ response, json: answer });
      });

      await t.page.getByRole('button', { name: 'Publish', exact: true }).focus();
      await t.page.keyboard.press('Enter');
      const summary = t.page.locator('#compose-refusal');
      await focusSettles(t.page, (f) => f.id === 'compose-refusal', 'the refusal summary');
      assert.match(await summary.innerText(), /ghost-entry.*widget-check\. The widget could not be loaded to check its settings \(no content-addressed served path\)/);
      assert.deepEqual(sent, [{ dryRun: true }], 'only the dry run reached the server');
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });

  it('F: a dry run that answers no revision publishes nothing, rather than an unbound draft', async () => {
    const t = await open();
    try {
      const path = await createFromIndex(t, 'Case F');
      const contentId = path.split('/')[3];
      const fact = await addByKeyboard(t, TRUE_FALSE, 'Boiling point');
      await configure(t, contentId, fact, TRUE_FALSE_CONFIG);
      await t.page.reload();

      // The draft vanished between page load and the dry run (published from another tab): a
      // following `{}` would publish whatever draft exists by then, which nobody checked.
      const sent = [];
      await t.page.route(`${base}/author/content/${contentId}/publish`, async (route) => {
        const body = JSON.parse(route.request().postData() ?? '{}');
        sent.push(body);
        const response = await route.fetch();
        const answer = await response.json();
        if (body.dryRun === true && answer.ok === true) answer.revision = null;
        return route.fulfill({ response, json: answer });
      });

      await t.page.getByRole('button', { name: 'Publish', exact: true }).focus();
      await t.page.keyboard.press('Enter');
      await focusSettles(t.page, (f) => f.id === 'compose-refusal', 'the refusal summary');
      assert.match(await t.page.locator('#compose-refusal').innerText(), /no draft to publish/);
      assert.deepEqual(sent, [{ dryRun: true }], 'only the dry run reached the server');
      assert.deepEqual(t.errors, [], 'console errors');
    } finally {
      await t.close();
    }
  });

});
