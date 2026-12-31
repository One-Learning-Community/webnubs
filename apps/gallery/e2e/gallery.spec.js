// The built gallery, served under a sub-path, in a real browser: every example shows the state
// its label claims, under the page's content policy, with nothing logged as an error.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { CATALOG, FIRST_EXAMPLE_ID } from '../src/catalog.js';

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

/**
 * The violations in this page's own markup, one line each. A node inside a frame is left out:
 * a frame's contents are the provider's (the video examples embed YouTube's player, whose own
 * markup varies from load to load, and `iframes: false` does not keep this runner out of it).
 * Such a node's target has a step for the frame and another for the node. The frame element
 * itself, its title included, is one step, and is still checked.
 */
function ownViolations(results) {
  return results.violations
    .map((v) => ({ id: v.id, nodes: v.nodes.filter((n) => n.target.length === 1) }))
    .filter((v) => v.nodes.length > 0)
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

const stage = (page) => page.locator('#stage-viewer');

/** Wait until the viewer has mounted the example's widget. */
async function mounted(page) {
  await expect(stage(page).locator('.wn-mount').first()).toBeVisible();
  await expect(stage(page).locator('[part]').first()).toBeAttached();
}

for (const entry of CATALOG) {
  for (const example of entry.examples) {
    test(`${example.id} shows "${example.label}"`, async ({ page }) => {
      const { errors, violations } = await watch(page);
      await page.goto(`./?example=${example.id}`);
      await mounted(page);

      const { present = [], absent = [], text = {}, value = {} } = example.expect;
      for (const selector of present)
        await expect(stage(page).locator(selector).first(), selector).toBeVisible();
      for (const selector of absent)
        await expect(stage(page).locator(selector), selector).toHaveCount(0);
      for (const [selector, want] of Object.entries(text)) {
        await expect(stage(page).locator(selector).first(), selector).toHaveText(want);
      }
      for (const [selector, want] of Object.entries(value)) {
        await expect(stage(page).locator(selector).first(), selector).toHaveValue(want);
      }

      await expect(stage(page).locator('.wn-mount__notice')).toHaveCount(0);
      const edit = page.locator('#panel-edit');
      if (entry.module === 'container' || entry.editable === false) {
        await expect(edit).toBeHidden();
      } else {
        await expect(edit.getByRole('link', { name: 'Edit this' })).toHaveAttribute(
          'href',
          `editor.html?widget=${entry.module}&from=${example.id}`,
        );
      }
      expect(await violations(), 'content policy violations').toEqual([]);
      expect(errors, 'console errors').toEqual([]);
    });
  }
}

test('puts no style element anywhere in the stage, at any depth', async ({ page }) => {
  await page.goto(`./?example=${FIRST_EXAMPLE_ID}`);
  await mounted(page);
  const found = await page.evaluate(() => {
    const styles = [];
    const walk = (root) => {
      for (const element of root.querySelectorAll('*')) {
        if (element.localName === 'style') styles.push(element.textContent.slice(0, 60));
        if (element.shadowRoot) walk(element.shadowRoot);
      }
    };
    walk(/** @type {Element} */ (document.getElementById('stage-viewer')));
    return styles;
  });
  expect(found).toEqual([]);
});

test('says so when the widgets cannot be loaded', async ({ page }) => {
  await page.route('**/install-record.json', (route) => route.fulfill({ status: 404 }));
  await page.goto('./');
  await expect(page.locator('#stage-viewer [role="alert"]')).toHaveText(
    'The gallery could not load its widgets. Reload the page to try again.',
  );
});

test('lands on the first example when the address names none', async ({ page }) => {
  await page.goto('./');
  await mounted(page);
  await expect(page.locator(`a[data-example-id="${FIRST_EXAMPLE_ID}"]`)).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.locator('#stage-heading')).toHaveText('Multiple choice: Fresh');
});

test('corrects an address naming an unknown example or theme', async ({ page }) => {
  await page.goto('./?example=nope&theme=neon');
  await mounted(page);
  expect(new URL(page.url()).search).toBe(`?example=${encodeURIComponent(FIRST_EXAMPLE_ID)}`);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'default');
});

test('keeps one viewer and one live region through rapid choices', async ({ page }) => {
  await page.goto('./');
  await mounted(page);
  for (const id of ['rating/rated', 'flashcard/fresh', 'ordering/rearranged']) {
    await page.locator(`a[data-example-id="${id}"]`).click({ noWaitAfter: true });
  }
  await expect(page.locator('#stage-heading')).toHaveText('Ordering: Rearranged, two out of place');
  await mounted(page);
  await expect(page.locator('[data-wn-live-region]')).toHaveCount(1);
  await expect(stage(page).locator('.wn-mount')).toHaveCount(1);
  await expect(stage(page).locator('[part~="item-label"]').first()).toContainText('looks up');
});

test('goes back to the previous example', async ({ page }) => {
  await page.goto('./?example=rating/fresh');
  await mounted(page);
  await page.locator('a[data-example-id="true-false/fresh"]').click();
  await expect(page.locator('#stage-heading')).toHaveText('True or false: Fresh');
  await page.goBack();
  await expect(page.locator('#stage-heading')).toHaveText('Rating: Fresh');
  await mounted(page);
  await expect(page.locator('#stage-heading')).toBeFocused();
});

test('keeps the theme in the address when chosen', async ({ page }) => {
  await page.goto('./?example=mcq/fresh');
  await page.selectOption('#theme-select', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(new URL(page.url()).searchParams.get('theme')).toBe('dark');
});

for (const theme of ['default', 'dark']) {
  for (const id of [
    'mcq/answered-right',
    'flashcard/fresh',
    'container/fresh',
    'matching/checked-right',
  ]) {
    test(`has no accessibility violations: ${id}, ${theme} theme`, async ({ page }) => {
      await page.goto(`./?example=${id}&theme=${theme}`);
      await mounted(page);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        // A frame's contents are the provider's (the video examples embed YouTube's player, whose
        // own markup varies from load to load). The frame element itself, its title included, is
        // still checked.
        .options({ iframes: false })
        .analyze();
      expect(ownViolations(results)).toEqual([]);
    });
  }
}

/**
 * Every widget root on the page, through any depth of shadow roots: its class list and whether
 * it carries an inline style.
 */
const widgetRoots = (page) =>
  page.evaluate(() => {
    const found = [];
    const walk = (root) => {
      for (const element of root.querySelectorAll('*')) {
        if (element.shadowRoot === null) continue;
        for (const inner of element.shadowRoot.children) {
          if (!inner.classList.contains('root')) continue;
          found.push({
            classes: inner.className,
            styled: inner.hasAttribute('style'),
            // Long-form hex: the build minifies the theme's `#000000` to `#000`.
            surface: getComputedStyle(inner)
              .getPropertyValue('--wn-surface')
              .trim()
              .toLowerCase()
              .replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/, '#$1$1$2$2$3$3'),
          });
        }
        walk(element.shadowRoot);
      }
    };
    walk(document);
    return found;
  });

// Raised contrast keeps the theme and raises it, so every example passes in both themes when
// the learner asks for more contrast. The widgets get the preference from the viewer, which
// reads the media feature; the first assertion proves it arrived, so a pass is not a page that
// simply never raised anything.
for (const theme of ['default', 'dark']) {
  for (const entry of CATALOG) {
    for (const example of entry.examples) {
      test(`raised contrast has no accessibility violations: ${example.id}, ${theme} theme`, async ({
        page,
      }) => {
        await page.emulateMedia({ contrast: 'more' });
        await page.goto(`./?example=${example.id}&theme=${theme}`);
        await mounted(page);
        const roots = await widgetRoots(page);
        expect(roots.length).toBeGreaterThan(0);
        expect(roots.filter((root) => !root.classes.split(' ').includes('contrast-more'))).toEqual(
          [],
        );
        expect(roots.filter((root) => root.styled)).toEqual([]);
        // Every root, a container's children included, takes the theme's raised surface: the
        // dark probe's `--wn-contrast-more-surface`, and white only where there is no theme.
        const surface = theme === 'dark' ? '#000000' : '#ffffff';
        expect(roots.filter((root) => root.surface !== surface)).toEqual([]);
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          // A frame's contents are the provider's (the video examples embed YouTube's player, whose
          // own markup varies from load to load). The frame element itself, its title included, is
          // still checked.
          .options({ iframes: false })
          .analyze();
        expect(ownViolations(results)).toEqual([]);
      });
    }
  }
}

test('keeps the learner’s work when the skip link and Back move within one example', async ({
  page,
}) => {
  await page.goto('./?example=rating/fresh');
  await mounted(page);
  await stage(page).locator('[part~="point"]').nth(2).click();
  await expect(stage(page).locator('[part~="point"] input:checked')).toHaveCount(1);
  await page.keyboard.press('Tab');
  await page.locator('.skip-link').press('Enter');
  await page.goBack();
  await page.waitForTimeout(300);
  await expect(stage(page).locator('[part~="point"] input:checked')).toHaveCount(1);
});

test.describe('at phone width', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const entry of CATALOG) {
    for (const example of entry.examples) {
      test(`${example.id} fits without scrolling sideways`, async ({ page }) => {
        await page.goto(`./?example=${example.id}`);
        await mounted(page);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBe(0);
      });
    }
  }
});

// What the docs' widget pages frame: the example with none of the gallery around it.
test.describe('the embed view', () => {
  const EMBED = './?example=true-false/fresh&embed=1';

  test('shows the example and nothing of the gallery', async ({ page }) => {
    const { errors, violations } = await watch(page);
    await page.goto(EMBED);
    await mounted(page);
    for (const selector of [
      '.skip-link',
      '.gallery-header',
      '#gallery-nav',
      '#panel-purpose',
      '.gallery-panels',
    ]) {
      await expect(page.locator(selector), selector).toBeHidden();
    }
    // Kept for a screen reader, out of sight for everyone else.
    await expect(page.getByRole('heading', { name: 'True or false: Fresh' })).toBeAttached();
    const box = await page.locator('#stage-heading').boundingBox();
    expect(box?.width).toBeLessThanOrEqual(1);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(ownViolations(results)).toEqual([]);
    expect(await violations()).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('stays an embed when the address names an unknown example', async ({ page }) => {
    await page.goto('./?example=nope&embed=1');
    await mounted(page);
    await expect(page.locator('#gallery-nav')).toBeHidden();
    expect(new URL(page.url()).searchParams.get('embed')).toBe('1');
  });

  test('fits a narrow column', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(EMBED);
    await mounted(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});
