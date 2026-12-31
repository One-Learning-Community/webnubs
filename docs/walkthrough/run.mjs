// Follow Get started in a new Laravel app, exactly as the page says, and check the result in a
// real browser: the widget shows, an answer is saved, and it is still there after a reload.
//
//   node docs/walkthrough/run.mjs --from local       this checkout, before anything is released
//   node docs/walkthrough/run.mjs --from published   what npm and Packagist serve a tester today
//   ... --keep                                       leave the app there to look at
//
// The commands and files come from the page itself (`steps.js`). This script adds only what a
// tester would already have (a new app) and, for `local`, where the packages come from.
//
// It follows the page twice, because a tester who stops half-way starts again from the top.

import { spawn } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { chromium } from '@playwright/test';

import { walkthroughSteps } from './steps.js';

const DOCS = fileURLToPath(new URL('../', import.meta.url));
const REPO = join(DOCS, '..');
const PAGE = join(DOCS, 'guide/get-started.md');
/** Where the page has the tester open the lesson. */
const PORT = 8000;
const LESSON = `http://localhost:${PORT}/lesson`;
/** Pinned: this is the registry under test, not something to be surprised by. */
const VERDACCIO = 'verdaccio@6.11.6';
/** What the page installs, so what a local registry has to hold. */
const PACKAGES = ['@webnubs/host-runtime', '@webnubs/player', '@webnubs/widget-true-false'];

const say = (line) => process.stdout.write(`${line}\n`);

/** Everything this run started, stopped at the end however it ends. */
const started = [];

/**
 * Run a command to its end, collecting what it prints.
 *
 * @param {string} command
 * @param {{cwd: string, input?: string}} options
 * @returns {Promise<string>}
 */
function run(command, { cwd, input = '' }) {
  return new Promise((done, fail) => {
    const child = spawn('bash', ['-c', command], { cwd, stdio: 'pipe' });
    let output = '';
    child.stdout.on('data', (data) => (output += data));
    child.stderr.on('data', (data) => (output += data));
    child.on('error', fail);
    child.on('close', (code) => {
      if (code === 0) done(output);
      else fail(new Error(`\`${command}\` exited ${code}:\n${output.trim()}`));
    });
    // A command that never reads its input closes it first; that is no failure.
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

/**
 * Start something that keeps running, in a process group of its own, because both `pnpm dlx` and
 * `php artisan serve` start a child that would outlive them.
 */
function start(command, args, cwd) {
  const child = spawn(command, args, { cwd, stdio: 'pipe', detached: true });
  const process_ = { child, output: '', failure: undefined };
  child.stdout.on('data', (data) => (process_.output += data));
  child.stderr.on('data', (data) => (process_.output += data));
  child.on('error', (error) => (process_.failure = error));
  started.push(child);
  return process_;
}

function stop(child) {
  if (child.pid === undefined || child.exitCode !== null) return;
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    // Already gone.
  }
}

/** Wait for an address to answer, or say what the process behind it printed. */
async function answers(url, running, seconds) {
  const until = Date.now() + seconds * 1000;
  while (Date.now() < until) {
    if (running.failure !== undefined) throw running.failure;
    if (running.child.exitCode !== null) break;
    try {
      await fetch(url, { signal: AbortSignal.timeout(2000) });
      return;
    } catch {
      await new Promise((done) => setTimeout(done, 200));
    }
  }
  throw new Error(`nothing answered at ${url}:\n${running.output.trim()}`);
}

/** Listen on a port for a moment: 0 asks for any free one. Rejects when it is taken. */
function claim(port) {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => {
      const { port: got } = /** @type {import('node:net').AddressInfo} */ (server.address());
      server.close(() => done(got));
    });
  });
}

/** A registry holding this checkout's builds of what the page installs. Returns its address. */
async function localRegistry(scratch) {
  const port = await claim(0);
  const url = `http://localhost:${port}`;
  const folder = join(scratch, 'registry');
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    join(folder, 'config.yaml'),
    readFileSync(join(REPO, 'tools/verdaccio/config.yaml'), 'utf8').replaceAll(
      '/verdaccio/',
      `${folder}/`,
    ),
  );
  const filters = PACKAGES.map((name) => `--filter=${name}...`).join(' ');
  const verdaccio = start(
    'pnpm',
    ['dlx', VERDACCIO, '--config', join(folder, 'config.yaml'), '--listen', `localhost:${port}`],
    folder,
  );
  await Promise.all([
    answers(`${url}/-/ping`, verdaccio, 120),
    run(`pnpm turbo run build ${filters}`, { cwd: REPO }),
  ]);
  const only = PACKAGES.map((name) => `--only ${name}`).join(' ');
  await run(`node scripts/publish-local.mjs --no-build --registry ${url} ${only}`, { cwd: REPO });
  return url;
}

/** Point the app's npm and Composer at this checkout, before the first step. */
async function useCheckout(app, registry) {
  writeFileSync(
    join(app, '.npmrc'),
    `${existsSync(join(app, '.npmrc')) ? readFileSync(join(app, '.npmrc'), 'utf8') : ''}\n` +
      `@webnubs:registry=${registry}\n`,
  );
  // A stated version, because a checkout has none and `composer require` wants a stable one.
  const repository = {
    type: 'path',
    url: join(REPO, 'php/laravel'),
    options: { symlink: false, versions: { 'webnubs/laravel': '99.0.0' } },
  };
  await run(`composer config repositories.webnubs '${JSON.stringify(repository)}'`, { cwd: app });
}

/** Set one name in the app's .env, as an editor would. */
function setEnv(app, { name, value }) {
  const path = join(app, '.env');
  const before = readFileSync(path, 'utf8');
  const line = new RegExp(`^${name}=.*$`, 'm');
  writeFileSync(
    path,
    line.test(before)
      ? before.replace(line, () => `${name}=${value}`)
      : `${before}\n${name}=${value}\n`,
  );
}

/** Save one of the page's files in the app. */
function saveFile(app, { source, target }, registry) {
  const to = join(app, target);
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(join(DOCS, source), to);
  // The page's config names no registry, because a tester's widgets come from npm.
  if (target === 'config/webnubs.php' && registry !== null) {
    const config = readFileSync(to, 'utf8');
    const scopes = `'sources' => ['scopes' => ['@webnubs' => ['url' => '${registry}']]],`;
    if (!config.includes('return [\n')) throw new Error(`${source} no longer starts "return ["`);
    writeFileSync(to, config.replace('return [\n', `return [\n    ${scopes}\n\n`));
  }
}

async function follow(steps, app, registry) {
  for (const step of steps) {
    if (step.kind === 'run') {
      say(`  $ ${step.command}`);
      // The install asks before it installs; a person reads what it shows and says yes.
      const input = step.command.includes('webnubs:install') ? 'yes\n' : '';
      const output = await run(step.command, { cwd: app, input });
      if (output.includes('Nothing was installed.')) {
        throw new Error(`\`${step.command}\` installed nothing:\n${output.trim()}`);
      }
    } else if (step.kind === 'env') {
      say(`  .env: ${step.name}=${step.value}`);
      setEnv(app, step);
    } else {
      say(`  save ${step.target}`);
      saveFile(app, step, registry);
    }
  }
}

/** The lesson as a learner has it: answer, reload, and the answer is still there. */
async function checkLesson(app) {
  const server = start('php', ['artisan', 'serve', `--port=${PORT}`], app);
  const browser = await chromium.launch();
  try {
    await answers(LESSON, server, 20);
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`${message.text()} (${message.location().url})`);
    });
    try {
      await page.goto(LESSON);
      await page.getByRole('radio', { name: 'True' }).check({ timeout: 10_000 });
      const saved = page.waitForResponse(
        // Choosing an option saves too. This is the save of the checked answer.
        (response) =>
          response.request().method() === 'PUT' &&
          response.url().includes('/state/') &&
          (response.request().postData() ?? '').includes('"checked":true'),
        { timeout: 10_000 },
      );
      await page.getByRole('button', { name: 'Check answer' }).click();
      const answer = await saved;
      if (!answer.ok()) throw new Error(`saving the answer got HTTP ${answer.status()}`);
      const verdict = page.locator('[part~="verdict"]').first();
      await verdict.waitFor({ timeout: 10_000 });
      const said = (await verdict.innerText()).trim();

      await page.reload();
      await verdict.waitFor({ timeout: 10_000 });
      const kept = (await verdict.innerText()).trim();
      if (kept !== said) throw new Error(`it said "${said}", and after a reload "${kept}"`);
      if (errors.length > 0) throw new Error('the page logged errors');
      say(`  answered, saved, and still there after a reload: "${said}"`);
    } catch (error) {
      const text = await page
        .locator('body')
        .innerText()
        .catch(() => '');
      throw new Error(
        `${error.message}\n--- console\n${errors.join('\n')}\n--- page\n${text.trim()}`,
        { cause: error },
      );
    }
  } finally {
    await browser.close();
    stop(server.child);
  }
}

function options(argv) {
  const at = argv.indexOf('--from');
  const from = at === -1 ? undefined : argv[at + 1];
  if (from !== 'local' && from !== 'published') {
    say('Usage: node docs/walkthrough/run.mjs --from local|published [--keep]');
    process.exit(2);
  }
  return { from, keep: argv.includes('--keep') };
}

const { from, keep } = options(process.argv.slice(2));
const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'webnubs-walkthrough-')));
const app = join(scratch, 'app');
const interrupted = () => {
  started.forEach(stop);
  process.exit(130);
};
process.once('SIGINT', interrupted);
process.once('SIGTERM', interrupted);

try {
  const steps = walkthroughSteps(readFileSync(PAGE, 'utf8'));
  if (steps.length === 0) throw new Error(`${PAGE} has no walkthrough steps`);
  await claim(PORT).catch(() => {
    throw new Error(`port ${PORT} is in use, and the page tells testers to use it. Free it first.`);
  });

  say(`A new Laravel app in ${app}`);
  const [registry] = await Promise.all([
    from === 'local' ? localRegistry(scratch) : null,
    run(`composer create-project laravel/laravel app --no-interaction --quiet`, { cwd: scratch }),
  ]);
  if (registry !== null) await useCheckout(app, registry);

  for (const time of ['Following the page', 'Following it again, from the top']) {
    say(time);
    await follow(steps, app, registry);
    await checkLesson(app);
  }
  say(`walkthrough PASSED (${from})`);
} catch (error) {
  process.stderr.write(`walkthrough FAILED (${from}): ${error.message}\n`);
  process.exitCode = 1;
} finally {
  started.forEach(stop);
  if (keep) say(`The app is still at ${app}`);
  else rmSync(scratch, { recursive: true, force: true, maxRetries: 5 });
}
