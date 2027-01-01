// The editor page, built and served under the sub-path over https, in a real browser.
// Every test watches for content policy violations and console errors, as the gallery's do.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** Collect policy violations and errors from before the first script runs. */
async function watch(page) {
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.addInitScript(() => {
    /** @type {any} */ (window).__violations = [];
    document.addEventListener('securitypolicyviolation', (event) =>
      /** @type {any} */ (window).__violations.push(
        `${event.violatedDirective} ${event.sourceFile}`,
      ),
    );
  });
  return {
    errors,
    violations: () => page.evaluate(() => /** @type {any} */ (window).__violations),
  };
}

let watched;

test.beforeEach(async ({ page }) => {
  watched = await watch(page);
});

test.afterEach(async () => {
  expect(await watched.violations(), 'content policy violations').toEqual([]);
  expect(watched.errors, 'console errors').toEqual([]);
});

const field = (page, pointer) => page.locator(`[data-wn-pointer="${pointer}"]`);
const control = (page, pointer) => field(page, pointer).locator('.wn-control').first();
const preview = (page) => page.locator('.wn-preview');
const status = (page) => page.locator('.editor-status');

/** Wait until the form is up. */
async function formReady(page) {
  await expect(page.locator('.wn-form')).not.toHaveAttribute('aria-busy', 'true');
}

/** Wait until the form is up and the preview has mounted its widget. */
async function ready(page) {
  await formReady(page);
  await expect(preview(page).locator('[part]').first()).toBeAttached();
}

/** Open the gallery example's Edit this link. */
async function editFromGallery(page, id) {
  await page.goto(`./?example=${id}`);
  await page.locator('#panel-edit').getByRole('link', { name: 'Edit this' }).click();
  await expect(page).toHaveURL(/editor\.html/);
  await ready(page);
}

const QUESTION = 'Before your browser can contact a website, what does a **DNS lookup** give it?';

test('Edit this opens the example in the editor, valid', async ({ page }) => {
  await editFromGallery(page, 'mcq/fresh');
  await expect(control(page, '/stem')).toHaveValue(QUESTION);
  await expect(preview(page).locator('[part~="question"]')).toContainText('DNS lookup');
  await expect(status(page)).toHaveText('Ready: this document is valid.');
});

test('a changed question reaches the preview once the field is left', async ({ page }) => {
  await editFromGallery(page, 'mcq/fresh');
  await control(page, '/stem').fill('What does a resolver return?');
  await control(page, '/stem').press('Tab');
  await expect(preview(page).locator('[part~="question"]')).toHaveText(
    'What does a resolver return?',
  );
});

test('a cleared statement is listed as not valid, and the entry goes to the field', async ({
  page,
}) => {
  await editFromGallery(page, 'true-false/fresh');
  await control(page, '/statement').fill('');
  await control(page, '/statement').press('Tab');
  await expect(status(page).locator('p').first()).toHaveText('Not ready yet:');
  const entry = status(page).getByRole('heading', { name: 'Not valid' });
  await expect(entry).toBeVisible();
  await status(page).locator('ul').last().getByRole('button').first().click();
  await expect(control(page, '/statement')).toBeFocused();
});

test('a reload keeps the draft, and Start over restores the example', async ({ page }) => {
  await editFromGallery(page, 'mcq/fresh');
  await control(page, '/stem').fill('Kept across a reload?');
  await control(page, '/stem').press('Tab');
  await page.reload();
  await ready(page);
  await expect(control(page, '/stem')).toHaveValue('Kept across a reload?');
  await expect(page.getByText('You have a draft of this widget.')).toHaveCount(0);

  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(control(page, '/stem')).toHaveValue(QUESTION);
});

test('a draft is not replaced without asking', async ({ page }) => {
  await editFromGallery(page, 'mcq/fresh');
  await control(page, '/stem').fill('My own question');
  await control(page, '/stem').press('Tab');

  await editFromGallery(page, 'mcq/answered-right');
  await expect(page.locator('#editor-conflict-text')).toHaveText(
    'You have a draft of this widget.',
  );
  await expect(control(page, '/stem')).toHaveValue('My own question');

  await expect(page.getByRole('status')).toHaveText('You have a draft of this widget.');

  await page.getByRole('button', { name: 'Replace with Answered: right' }).click();
  await expect(control(page, '/stem')).toHaveValue(QUESTION);
  await expect(page.getByText('You have a draft of this widget.')).toHaveCount(0);
  await expect(page.locator('#editor-from')).toHaveValue('mcq/answered-right');
  await expect(page.locator('#editor-from')).toBeFocused();
});

test('keeping the draft leaves focus on the starting-point choice', async ({ page }) => {
  await editFromGallery(page, 'mcq/fresh');
  await control(page, '/stem').fill('My own question');
  await control(page, '/stem').press('Tab');

  await editFromGallery(page, 'mcq/answered-right');
  await page.getByRole('button', { name: 'Keep my draft' }).click();
  await expect(control(page, '/stem')).toHaveValue('My own question');
  await expect(page.locator('#editor-from')).toHaveValue('mcq/fresh');
  await expect(page.locator('#editor-from')).toBeFocused();
});

test('says so when a widget cannot be loaded', async ({ page }) => {
  await page.route('**/assets/form-schema-*.js', (route) => route.abort());
  await page.goto('./editor.html?widget=mcq&from=mcq/fresh');
  await expect(page.getByRole('alert')).toHaveText(
    'The editor couldn’t load this widget. Reload the page to try again.',
  );
  // The aborted request is itself logged as an error; that one is expected here.
  watched.errors.length = 0;
});

test('a picked image gets its credit, and the preview shows it', async ({ page, baseURL }) => {
  await editFromGallery(page, 'flashcard/fresh');
  const image = `${baseURL}media/request-journey.svg`;

  await field(page, '/cards/0/image').getByRole('button', { name: 'Choose an asset' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /request’s journey/ })
    .click();
  await expect(control(page, '/cards/0/image')).toHaveValue(image);

  await control(page, '/cards/0/image/alt').fill('A diagram of a request going to a server.');
  await control(page, '/cards/0/image/alt').press('Tab');

  await expect(status(page)).toHaveText('Ready: this document is valid.');
  const document = JSON.parse(await page.locator('.editor-document pre').textContent());
  expect(document.metadata.assets[0].source).toBe(image);
  await expect(preview(page).locator('[part~="card-image"]').first()).toHaveAttribute('src', image);
});

test('a description cleared from an image names the card and says it is required', async ({
  page,
}) => {
  await editFromGallery(page, 'flashcard/fresh');
  // A long list shows one item's form at a time: pick the second card first.
  await field(page, '/cards').locator('.wn-repeat__pick').nth(1).click();
  await control(page, '/cards/1/image/alt').fill('');
  await control(page, '/cards/1/image/alt').press('Tab');
  await expect(status(page).locator('li')).toHaveText([
    'Cards, item 2: Image description: This is required.',
  ]);
});

test('a cancelled picker writes nothing', async ({ page }) => {
  await editFromGallery(page, 'flashcard/fresh');
  await field(page, '/cards/0/image').getByRole('button', { name: 'Choose an asset' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(control(page, '/cards/0/image')).toHaveValue('');
});

test('a stored draft that no longer fits is set aside, with a note', async ({ page }) => {
  await page.goto('./editor.html');
  await page.evaluate(() =>
    localStorage.setItem(
      'webnubs-editor:draft:mcq',
      JSON.stringify({
        v: 1,
        configVersion: 1,
        config: { stem: 'Old', retired: true },
        from: 'mcq/fresh',
      }),
    ),
  );
  await page.goto('./editor.html?widget=mcq&from=mcq/fresh');
  await ready(page);
  await expect(
    page.getByText('Your saved draft no longer fits this widget, so it was set aside.').first(),
  ).toBeVisible();
  await expect(page.getByRole('status')).toHaveText(
    'Your saved draft no longer fits this widget, so it was set aside.',
  );
  await expect(control(page, '/stem')).toHaveValue(QUESTION);
});

test('an unknown widget lands on mcq and corrects the address', async ({ page }) => {
  await page.goto('./editor.html?widget=nope');
  await formReady(page);
  await expect(page.locator('#editor-widget')).toHaveValue('mcq');
  expect(new URL(page.url()).search).toBe('?widget=mcq&from=blank');
});

for (const id of ['mcq/fresh', 'flashcard/fresh']) {
  test(`has no accessibility violations: ${id}`, async ({ page }) => {
    const [widget] = id.split('/');
    await page.goto(`./editor.html?widget=${widget}&from=${id}`);
    await ready(page);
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

test.describe('at phone width', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const id of ['mcq/fresh', 'flashcard/fresh']) {
    test(`${id} fits without scrolling sideways`, async ({ page }) => {
      const [widget] = id.split('/');
      await page.goto(`./editor.html?widget=${widget}&from=${id}`);
      await ready(page);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);
    });
  }
});
