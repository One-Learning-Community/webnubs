// The workbench against a scratch copy of `widgets/true-false`, through the real CLI: what it
// writes to the folder, what it takes from the folder, and that both tabs pass axe.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { copyWidget } from '../test/helpers/widget-copy.js';

const CLI = fileURLToPath(new URL('../bin/workbench.mjs', import.meta.url));
const PORT = 5491;
const BASE = `http://127.0.0.1:${PORT}/`;

let widget;
let server;
const read = (path) => readFileSync(join(widget.dir, path), 'utf8');

test.beforeAll(async () => {
  widget = copyWidget('true-false');
  server = spawn(process.execPath, [CLI, widget.dir, '--port', String(PORT)], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(
      () => reject(new Error(`the workbench did not start:\n${output}`)),
      90_000,
    );
    const listen = (chunk) => {
      output += chunk;
      if (output.includes('open http')) {
        clearTimeout(timer);
        resolve();
      }
    };
    server.stdout.on('data', listen);
    server.stderr.on('data', listen);
  });
});

test.afterAll(() => {
  server?.kill();
  widget?.remove();
});

test.describe.configure({ mode: 'serial' });

test('adding a field writes form-schema.json and the author form shows it', async ({ page }) => {
  await page.goto(`${BASE}#/form`);
  await page.getByLabel('New field name').first().fill('hint');
  await page.getByRole('button', { name: 'Add field' }).first().click();
  await expect(page.getByRole('heading', { name: 'Field: hint' })).toBeVisible();
  await expect
    .poll(() => JSON.parse(read('form-schema.json')).properties.hint)
    .toMatchObject({
      type: 'string',
      'x-grout': { field: 'string', label: 'webnubs-true-false.hint.label' },
    });
  await page.getByRole('textbox', { name: 'Label, en' }).fill('A hint');
  await page.getByRole('textbox', { name: 'Label, en' }).blur();
  await expect
    .poll(() => JSON.parse(read('authoring/en.json'))['webnubs-true-false.hint.label'])
    .toBe('A hint');
  await expect(page.locator('.wb-column--panel').getByText('A hint')).toBeVisible();
});

test('a hand edit on disk shows on the page', async ({ page }) => {
  await page.goto(`${BASE}#/form/properties/hint`);
  await expect(page.getByLabel('maxLength')).toHaveValue('');
  const schema = read('form-schema.json').replace('"hint": {', '"hint": {\n      "maxLength": 99,');
  writeFileSync(join(widget.dir, 'form-schema.json'), schema);
  await expect(page.getByLabel('maxLength')).toHaveValue('99');
});

test('an edit the disk overtook is not saved, and the page says so', async ({ page }) => {
  await page.goto(`${BASE}#/form/properties/hint`);
  // The file changes somewhere else just as the page saves: the save reaches the server with a
  // base that is no longer on disk.
  const isSchemaSave = (url) =>
    url.pathname === '/__workbench/file' && url.searchParams.get('path') === 'form-schema.json';
  await page.route(isSchemaSave, async (route) => {
    writeFileSync(
      join(widget.dir, 'form-schema.json'),
      read('form-schema.json').replace('"maxLength": 99', '"maxLength": 77'),
    );
    await route.continue();
  });
  await page.getByLabel('maxLength').fill('5');
  await page.getByLabel('maxLength').blur();
  await expect(page.getByRole('status')).toContainText(
    'form-schema.json changed on disk; your last edit was not saved.',
  );
  expect(JSON.parse(read('form-schema.json')).properties.hint.maxLength).toBe(77);
  await expect(page.getByLabel('maxLength')).toHaveValue('77');
});

test('save as variation writes the config and the state the widget saved', async ({ page }) => {
  await page.goto(`${BASE}#/variations/fresh`);
  const stage = page.locator('.wb-stage');
  await stage.getByRole('radio', { name: 'False' }).click();
  await stage.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.locator('.wb-log__list')).toContainText('save');
  await page.getByLabel('Save as a variation').fill('Answered: right');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/#\/variations\/answered-right$/);
  const saved = JSON.parse(read('examples/answered-right.json'));
  expect(saved.label).toBe('Answered: right');
  expect(saved.savedState).toMatchObject({ payload: { response: false, checked: true } });
});

/** A custom property's computed value on the widget on the stage, through the viewer's root. */
const stageToken = (page, name) =>
  page.evaluate((property) => {
    const walk = (node) => {
      for (const element of node.querySelectorAll('*')) {
        if (element.widgetId === 'stage') return element;
        if (element.shadowRoot) {
          const found = walk(element.shadowRoot);
          if (found) return found;
        }
      }
      return null;
    };
    const element = walk(document.querySelector('.wb-stage'));
    return element === null ? null : getComputedStyle(element).getPropertyValue(property).trim();
  }, name);

test('the Tokens panel themes the stage, and a saved variation keeps the tokens', async ({
  page,
}) => {
  await page.goto(`${BASE}#/variations/fresh`);
  await page.getByRole('button', { name: 'Tokens' }).click();
  const radius = page.getByLabel('Corner rounding of controls.');
  await radius.fill('9px');
  await radius.press('Tab');
  await expect.poll(() => stageToken(page, '--wn-radius')).toBe('9px');
  await page.getByLabel('Save as a variation').fill('Rounded');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/#\/variations\/rounded$/);
  expect(JSON.parse(read('examples/rounded.json')).tokens).toEqual({ '--wn-radius': '9px' });
});

test('an edit to tokens.json on disk shows in the Tokens panel', async ({ page }) => {
  await page.goto(`${BASE}#/variations/fresh`);
  await page.getByRole('button', { name: 'Tokens' }).click();
  const tokens = JSON.parse(read('tokens.json'));
  tokens['--wn-radius'].description = 'How round the corners are.';
  writeFileSync(join(widget.dir, 'tokens.json'), `${JSON.stringify(tokens, null, 2)}\n`);
  await expect(page.getByLabel('How round the corners are.')).toBeVisible();
});

test('an example whose token is not of its type is marked', async ({ page }) => {
  const bad = { label: 'Bad', config: JSON.parse(read('examples/fresh.json')).config };
  writeFileSync(
    join(widget.dir, 'examples/bad-token.json'),
    `${JSON.stringify({ ...bad, tokens: { '--wn-radius': 'url(x)' } }, null, 2)}\n`,
  );
  await page.goto(`${BASE}#/variations/bad-token`);
  await expect(page.locator('body')).toContainText('--wn-radius');
});

test('the variations tab passes axe with the Tokens panel open', async ({ page }) => {
  await page.goto(`${BASE}#/variations/fresh`);
  await page.getByRole('button', { name: 'Tokens' }).click();
  await page.waitForTimeout(1000);
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`),
  ).toEqual([]);
});

for (const tab of ['form', 'variations']) {
  test(`the ${tab} tab passes axe`, async ({ page }) => {
    await page.goto(`${BASE}#/${tab}`);
    await page.waitForTimeout(1500);
    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`),
    ).toEqual([]);
  });
}
