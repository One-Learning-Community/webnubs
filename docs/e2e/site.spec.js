// The assembled site (the docs with the gallery beneath them), served under `/webnubs/` as
// GitHub Pages serves it, in a real browser.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { DOCUMENTED_WIDGETS } from '../lib/widgets.js';

const DIST = resolve(fileURLToPath(new URL('../.vitepress/dist', import.meta.url)));
const FILES = readdirSync(DIST, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(DIST, join(entry.parentPath, entry.name)));
/** The docs' own pages: the gallery's are its own suite's business. */
const PAGES = FILES.filter((file) => file.endsWith('.html') && !file.startsWith('gallery/'));

const html = (file) => readFileSync(join(DIST, file), 'utf8');

/** The published file that answers a path, the way GitHub Pages finds it. */
function answers(path) {
  if (path === '' || path.endsWith('/')) return `${path}index.html`;
  return FILES.includes(path) ? path : `${path}.html`;
}

test('the home page leads to Get started', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('WebNubs');
  const start = page.locator('.VPHero').getByRole('link', { name: 'Get started' });
  await expect(start).toHaveAttribute('href', '/webnubs/guide/get-started');
});

test('the home page has a widget that works', async ({ page }) => {
  await page.goto('./');
  const example = page.locator('.widget-example').frameLocator('iframe');
  await example.getByRole('radio', { name: 'True' }).check();
  await expect(example.getByRole('radio', { name: 'True' })).toBeChecked();
});

test('the menu opens the gallery', async ({ page }) => {
  await page.goto('./');
  await page.locator('.VPNavBarMenu').getByRole('link', { name: 'Gallery' }).click();
  await expect(page).toHaveURL(/\/webnubs\/gallery\/$/);
  await expect(page.locator('#gallery-nav')).toBeVisible();
  await page.getByRole('link', { name: 'Documentation', exact: true }).click();
  await expect(page).toHaveURL(/\/webnubs\/$/);
});

test('search finds a widget', async ({ page }) => {
  await page.goto('./');
  await page.locator('.VPNavBarSearch').getByRole('button').first().click();
  await page.getByRole('searchbox').fill('true or false');
  await expect(page.locator('.VPLocalSearchBox .result').first()).toBeVisible();
  await expect(
    page.locator('.VPLocalSearchBox .result[href^="/webnubs/widgets/true-false"]').first(),
  ).toBeVisible();
});

test('every internal link has something at the other end', () => {
  const broken = [];
  for (const file of PAGES) {
    for (const [, href] of html(file).matchAll(/\bhref="(\/[^"]*)"/g)) {
      const { pathname, hash } = new URL(href.replaceAll('&amp;', '&'), 'https://x');
      if (!pathname.startsWith('/webnubs/')) {
        broken.push(`${file}: ${href} is outside the site`);
        continue;
      }
      const target = answers(decodeURIComponent(pathname.slice('/webnubs/'.length)));
      if (!FILES.includes(target)) broken.push(`${file}: ${href}`);
      else if (hash !== '' && !html(target).includes(`id="${decodeURIComponent(hash.slice(1))}"`))
        broken.push(`${file}: ${href} (no such heading)`);
    }
  }
  expect([...new Set(broken)]).toEqual([]);
});

test('only the site’s own pages are published', () => {
  // A list of what may be here, so a new folder in `docs/` can't publish itself.
  const allowed = /^(index|404|reference|guide\/[a-z-]+|widgets\/[a-z-]+)\.html$/;
  expect(PAGES.filter((file) => !allowed.test(file))).toEqual([]);
});

test('nothing private or internal is published', () => {
  const found = FILES.filter((file) => !file.startsWith('gallery/')).filter(
    (file) =>
      /superpowers|ui-spec|walkthrough/i.test(file) ||
      (/\.(html|js|json)$/.test(file) && /superpowers|UI-SPEC/.test(html(file))),
  );
  expect(found).toEqual([]);
});

for (const path of [
  '',
  'guide/get-started',
  'guide/other-hosts',
  'reference',
  'widgets/',
  'widgets/true-false',
]) {
  for (const colorScheme of ['light', 'dark']) {
    test(`has no accessibility violations: ${path || 'home'}, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await page.goto(`./${path}`);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        results.violations.map(
          (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
        ),
      ).toEqual([]);
    });
  }
}

test('Get started says which addresses work before its first command', async ({ page }) => {
  await page.goto('./guide/get-started');
  const text = await page.locator('.vp-doc').innerText();
  expect(text.indexOf('http://my-app.test')).toBeGreaterThan(0);
  expect(text.indexOf('http://my-app.test')).toBeLessThan(text.indexOf('composer require'));
});

const sideways = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const { module, title } of DOCUMENTED_WIDGETS) {
  test.describe(`the ${module} page`, () => {
    test('shows the widget working, at its own height', async ({ page }) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.goto(`./widgets/${module}`);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(title);

      const example = page.locator('.widget-example').frameLocator('iframe');
      await expect(example.locator('#stage-viewer .wn-mount').first()).toBeVisible();
      await expect(example.locator('#stage-viewer [part]').first()).toBeAttached();
      await expect(example.locator('.wn-mount__notice')).toHaveCount(0);
      // The frame follows the example, so there is no scrolling within it.
      await expect
        .poll(() =>
          example.locator('html').evaluate((html) => html.scrollHeight - html.clientHeight),
        )
        .toBe(0);
      expect(errors).toEqual([]);
    });

    test('fits a phone, its settings table too', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(`./widgets/${module}`);
      const example = page.locator('.widget-example').frameLocator('iframe');
      await expect(example.locator('#stage-viewer [part]').first()).toBeAttached();
      expect(await sideways(page)).toBe(0);
      expect(
        await page
          .locator('.widget-settings')
          .evaluate((table) => table.scrollWidth - table.clientWidth),
      ).toBe(0);
      expect(
        await example.locator('html').evaluate((html) => html.scrollWidth - html.clientWidth),
      ).toBe(0);
    });
  });
}

test('an example keeps its light surface in the dark theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./widgets/true-false');
  await expect(page.locator('html')).toHaveClass(/dark/);
  const root = page.locator('.widget-example').frameLocator('iframe').locator('html');
  await expect(root).toHaveAttribute('data-theme', 'default');
  expect(await root.evaluate((html) => getComputedStyle(html).backgroundColor)).toBe(
    'rgb(255, 255, 255)',
  );
});
