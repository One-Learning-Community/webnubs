// The rendered image hotspots widget, analysed by an accessibility engine in three browser
// engines, in each of its three looks, closed and with a region open.
//
// The widget is SERVED and never imported (CONF-02): this file points the package's own listener
// at the widget's built distribution on disk and drives a browser at it, as
// `tests/rating-a11y.spec.js` does and for the reasons that file gives. The built module, because
// that is what a learner receives.
//
// A green run is a FLOOR and not a certificate: automated analysis reaches a minority of WCAG.
// One thing in particular is out of its reach here and is said plainly: whether a marker or an
// outline can be seen against the author's image. The engine cannot judge colour over a picture,
// so the widget gives every marker and outline its own light and dark edges, and this file checks
// the parts it can measure: names, roles, target size, focus, and the text of what opens.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { startServer } from '../src/server.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const WIDGET = resolve(HERE, '../../../widgets/image-hotspots');
const MODULE = resolve(WIDGET, 'dist/webnubs-widget-image-hotspots.js');
const BUILT = existsSync(MODULE);
const REQUIRE_ENV = 'WEBNUBS_REQUIRE_IMAGE_HOTSPOTS_WIDGET';

if (process.env[REQUIRE_ENV] === '1' && !BUILT) {
  throw new Error(
    `${REQUIRE_ENV}=1 was set and there is no built widget module at ${MODULE}. Run ` +
      '`pnpm --filter @webnubs/widget-image-hotspots build` first; skipping this gate would ' +
      'report success for a check that did not run.',
  );
}

/** The learner-facing contrast floor for text (the project ships 7:1, not AA's 4.5:1). */
const TEXT_CONTRAST_FLOOR = 7;
/** WCAG 2.2's minimum pointer target, in CSS pixels. */
const TARGET_FLOOR = 24;

// An address the widget accepts, answered from the package's own example drawing.
const IMAGE = 'https://assets.example/sailing-boat.svg';
const IMAGE_BYTES = BUILT ? readFileSync(resolve(WIDGET, 'examples/media/sailing-boat.svg')) : null;
const EXAMPLE = BUILT
  ? JSON.parse(readFileSync(resolve(WIDGET, 'examples/fresh.json'), 'utf8')).config
  : null;
const LOOKS = ['targets', 'boxes', 'spotlight'];

// The image is an asset, `{src, alt}`: the example's description, at an address this page serves.
const imageAt = (src) => ({ ...EXAMPLE.image, src });
const configFor = (look, overrides = {}) => ({
  ...EXAMPLE,
  image: imageAt(IMAGE),
  look,
  ...overrides,
});

let harness = null;

test.beforeAll(async () => {
  if (!BUILT) return;
  harness = await startServer({ port: 0, widget: MODULE });
});

test.afterAll(async () => {
  await harness?.close();
  harness = null;
});

test.beforeEach(async ({ page }) => {
  test.skip(!BUILT, 'the image hotspots widget is not built');
  await page.route(IMAGE, (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: IMAGE_BYTES }),
  );
  await page.route('https://assets.example/missing.svg', (route) => route.fulfill({ status: 404 }));
});

async function mount(page, config, { open = null } = {}) {
  await page.goto(`${harness.url}/harness.html`);
  await page.evaluate(
    async ({ authored, openIndex }) => {
      const namespace = await import(globalThis.__webnubs.widgetUrl);
      customElements.define(namespace.suggestedTagName, namespace.WidgetClass);
      const element = document.createElement(namespace.suggestedTagName);
      element.id = 'hotspots';
      element.config = authored;
      element.contentInstanceId = 'a11y-document';
      element.widgetId = 'a11y-hotspots';
      window.__webnubs.mount.append(element);
      await element.updateComplete;
      const image = element.renderRoot.querySelector('img');
      if (image !== null && !image.complete) {
        await new Promise((done) => {
          image.addEventListener('load', done, { once: true });
          image.addEventListener('error', done, { once: true });
        });
      }
      await element.updateComplete;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      if (openIndex !== null) {
        element.renderRoot.querySelectorAll('button.region')[openIndex].click();
        await element.updateComplete;
      }
    },
    { authored: config, openIndex: open },
  );
  await expect(page.locator('#hotspots')).toBeAttached();
}

/** Run `script(root, argument)` in the page, where `root` is the widget's shadow root. */
async function read(page, script, argument) {
  const root = await page.evaluateHandle(
    () => window.__webnubs.mount.querySelector('#hotspots').renderRoot,
  );
  try {
    return await root.evaluate(script, argument);
  } finally {
    await root.dispose();
  }
}

const describeViolations = (violations) =>
  violations
    .map(
      (rule) => `${rule.id}: ${rule.nodes.map((node) => JSON.stringify(node.target)).join(', ')}`,
    )
    .join('\n') || '(none)';

async function expectNoViolations(page, floor) {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, describeViolations(result.violations)).toEqual([]);
  const passed = result.passes.reduce((total, rule) => total + rule.nodes.length, 0);
  expect(passed, 'the engine analysed too little to mean anything').toBeGreaterThanOrEqual(floor);
}

function parseRgb(value) {
  const [r, g, b] = String(value)
    .match(/[\d.]+/g)
    .map(Number);
  return { r, g, b };
}
const toLinear = (channel) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = ({ r, g, b }) =>
  0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
function contrast(a, b) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

for (const look of LOOKS) {
  test.describe(`the ${look} look`, () => {
    test('renders the image and one named button per region', async ({ page }) => {
      await mount(page, configFor(look));
      const rendered = await read(page, (root) => ({
        look: root.querySelector('[data-look]')?.dataset.look,
        image: root.querySelector('img')?.naturalWidth > 0,
        names: [...root.querySelectorAll('button.region')].map((button) =>
          button.textContent.replace(/\s+/g, ' ').trim(),
        ),
      }));
      expect(rendered.look).toBe(look);
      expect(
        rendered.image,
        'the image did not load, so nothing below measured the real layout',
      ).toBe(true);
      expect(rendered.names).toEqual(['1. Mainsail', '2. Jib', '3. Hull', '4. Keel', '5. Rudder']);
    });

    test('has no violations with every region closed', async ({ page }) => {
      await mount(page, configFor(look));
      await expectNoViolations(page, 12);
    });

    test('has no violations with a region open', async ({ page }) => {
      await mount(page, configFor(look), { open: 3 });
      expect(await read(page, (root) => root.querySelector('[part~="popover"]') !== null)).toBe(
        true,
      );
      await expectNoViolations(page, 16);
    });

    test('gives every region a target of at least 24 by 24 pixels', async ({ page }) => {
      const speck = {
        title: 'A speck',
        placement: { x: 60, y: 5, width: 1, height: 1, rounding: 0 },
      };
      await page.setViewportSize({ width: 360, height: 700 });
      await mount(page, configFor(look, { regions: [...EXAMPLE.regions, speck] }));
      const sizes = await read(page, (root) =>
        [...root.querySelectorAll('button.region')].map((button) => {
          const box = button.getBoundingClientRect();
          return Math.min(box.width, box.height);
        }),
      );
      expect(sizes).toHaveLength(6);
      for (const size of sizes) expect(size).toBeGreaterThanOrEqual(TARGET_FLOOR);
    });

    test('is operable from the keyboard: open, close with Escape, focus returns', async ({
      page,
      browserName,
    }) => {
      // WebKit follows macOS: Tab alone skips buttons, and Alt+Tab reaches every control.
      const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
      await mount(page, configFor(look));
      await page.keyboard.press(tab);
      const focused = () =>
        read(page, (root) => root.activeElement?.textContent.replace(/\s+/g, ' ').trim() ?? null);
      expect(await focused()).toBe('1. Mainsail');
      await page.keyboard.press(tab);
      expect(await focused()).toBe('2. Jib');
      await page.keyboard.press('Enter');
      expect(
        await read(page, (root) =>
          root.querySelector('[part~="popover-title"]')?.textContent.trim(),
        ),
      ).toBe('Jib');
      expect(await read(page, (root) => root.activeElement.getAttribute('aria-expanded'))).toBe(
        'true',
      );
      await page.keyboard.press('Escape');
      expect(await read(page, (root) => root.querySelector('[part~="popover"]'))).toBeNull();
      expect(await focused()).toBe('2. Jib');
    });

    test('shows what opened in text that clears the learner-facing contrast floor', async ({
      page,
    }) => {
      await mount(page, configFor(look), { open: 0 });
      const colours = await read(page, (root) => {
        const popover = root.querySelector('[part~="popover"]');
        const style = (node) => getComputedStyle(node);
        return {
          background: style(popover).backgroundColor,
          title: style(root.querySelector('[part~="popover-title"]')).color,
          text: style(root.querySelector('[part~="popover-text"]')).color,
        };
      });
      const background = parseRgb(colours.background);
      expect(contrast(parseRgb(colours.title), background)).toBeGreaterThanOrEqual(
        TEXT_CONTRAST_FLOOR,
      );
      expect(contrast(parseRgb(colours.text), background)).toBeGreaterThanOrEqual(
        TEXT_CONTRAST_FLOOR,
      );
    });

    test('has no violations on a narrow screen with a region open below the image', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      await mount(page, configFor(look), { open: 2 });
      await page.waitForFunction(() => {
        const root = window.__webnubs.mount.querySelector('#hotspots').renderRoot;
        const opened = root.querySelector('[part~="popover"]');
        const image = root.querySelector('img');
        return (
          opened !== null &&
          opened.getBoundingClientRect().top >= image.getBoundingClientRect().bottom - 1
        );
      });
      await expectNoViolations(page, 16);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, 'the page scrolls sideways at 320 pixels').toBeLessThanOrEqual(0);
    });
  });
}

test.describe('the marker a learner reads the number from', () => {
  test('has number text that clears the contrast floor on its own background', async ({ page }) => {
    await mount(page, configFor('targets'));
    const colours = await read(page, (root) => {
      const marker = getComputedStyle(root.querySelector('[part~="marker"]'));
      return { text: marker.color, background: marker.backgroundColor };
    });
    expect(contrast(parseRgb(colours.text), parseRgb(colours.background))).toBeGreaterThanOrEqual(
      TEXT_CONTRAST_FLOOR,
    );
  });
});

test.describe('an image that does not load', () => {
  test('leaves every region as a list, with no violations, closed and open', async ({ page }) => {
    await mount(page, configFor('boxes', { image: imageAt('https://assets.example/missing.svg') }));
    const rendered = await read(page, (root) => ({
      image: root.querySelector('img'),
      line: root.querySelector('[part~="image-unavailable"]')?.textContent.trim() ?? '',
      regions: root.querySelectorAll('button.region').length,
    }));
    expect(rendered.image).toBeNull();
    expect(rendered.line).toContain('A sailing boat');
    expect(rendered.regions).toBe(5);
    await expectNoViolations(page, 12);
    await read(page, (root) => root.querySelectorAll('button.region')[1].click());
    await expect
      .poll(() => read(page, (root) => root.querySelector('[part~="popover"]') !== null))
      .toBe(true);
    await expectNoViolations(page, 16);
  });
});

test.describe('a learner who has opened some regions', () => {
  test('is told which, without the tick changing a region’s name', async ({ page }) => {
    await mount(page, configFor('targets'), { open: 1 });
    const region = await read(page, (root) => {
      const button = root.querySelectorAll('button.region')[1];
      return {
        name: button.textContent.replace(/\s+/g, ' ').trim(),
        described: root.getElementById(button.getAttribute('aria-describedby'))?.textContent.trim(),
        tick: button.querySelector('svg')?.getAttribute('aria-hidden'),
      };
    });
    expect(region).toEqual({ name: '2. Jib', described: 'Opened', tick: 'true' });
    await expectNoViolations(page, 16);
  });
});
