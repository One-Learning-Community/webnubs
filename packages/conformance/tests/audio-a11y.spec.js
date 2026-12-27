// The rendered audio widget, analysed by an accessibility engine in three browser engines: ready
// to play, with its transcript open, on a narrow screen, and when the recording cannot be played.
//
// The widget is SERVED and never imported (CONF-02): this file points the package's own listener
// at the widget's built distribution on disk and drives a browser at it, as
// `tests/rating-a11y.spec.js` does and for the reasons that file gives. The built module, because
// that is what a learner receives.
//
// A green run is a FLOOR and not a certificate: automated analysis reaches a minority of WCAG.
// Two things are out of its reach here and are said plainly. Whether a transcript says what the
// recording says is the author's to get right, and no engine can hear. And nothing here plays
// sound: a headless browser may refuse to, so what is checked is everything around the sound,
// which is names, roles, target size, focus order, the slider's spoken time and contrast.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { startServer } from '../src/server.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const WIDGET = resolve(HERE, '../../../widgets/audio');
const MODULE = resolve(WIDGET, 'dist/webnubs-widget-audio.js');
const BUILT = existsSync(MODULE);
const REQUIRE_ENV = 'WEBNUBS_REQUIRE_AUDIO_WIDGET';

if (process.env[REQUIRE_ENV] === '1' && !BUILT) {
  throw new Error(
    `${REQUIRE_ENV}=1 was set and there is no built widget module at ${MODULE}. Run ` +
      '`pnpm --filter @webnubs/widget-audio build` first; skipping this gate would report ' +
      'success for a check that did not run.',
  );
}

/** The learner-facing contrast floor for text (the project ships 7:1, not AA's 4.5:1). */
const TEXT_CONTRAST_FLOOR = 7;
/** The project's own minimum for a control a learner presses, in CSS pixels. */
const TARGET_FLOOR = 44;

// An address the widget accepts, answered from the package's own example recording.
const AUDIO = 'https://assets.example/three-notes.wav';
const MISSING = 'https://assets.example/missing.wav';
const AUDIO_BYTES = BUILT ? readFileSync(resolve(WIDGET, 'examples/media/three-notes.wav')) : null;
const EXAMPLE = BUILT
  ? JSON.parse(readFileSync(resolve(WIDGET, 'examples/fresh.json'), 'utf8')).config
  : null;

// The recording is an asset, `{src, transcript}`: the example's transcript, at an address this page serves.
const audioAt = (src) => ({ ...EXAMPLE.audio, src });
const configFor = (overrides = {}) => ({ ...EXAMPLE, audio: audioAt(AUDIO), ...overrides });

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
  test.skip(!BUILT, 'the audio widget is not built');
  // Answered the way a file server answers: a browser seeks in a recording by asking for a byte
  // range, and one that gets the whole file back instead may go back to the start.
  await page.route(AUDIO, (route) => {
    const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? '');
    if (range === null) {
      return route.fulfill({
        contentType: 'audio/wav',
        headers: { 'accept-ranges': 'bytes' },
        body: AUDIO_BYTES,
      });
    }
    const start = Number(range[1]);
    const end = range[2] === '' ? AUDIO_BYTES.length - 1 : Number(range[2]);
    return route.fulfill({
      status: 206,
      contentType: 'audio/wav',
      headers: {
        'accept-ranges': 'bytes',
        'content-range': `bytes ${start}-${end}/${AUDIO_BYTES.length}`,
      },
      body: AUDIO_BYTES.subarray(start, end + 1),
    });
  });
  await page.route(MISSING, (route) => route.fulfill({ status: 404 }));
});

async function mount(page, config) {
  await page.goto(`${harness.url}/harness.html`);
  await page.evaluate(async (authored) => {
    const namespace = await import(globalThis.__webnubs.widgetUrl);
    customElements.define(namespace.suggestedTagName, namespace.WidgetClass);
    const element = document.createElement(namespace.suggestedTagName);
    element.id = 'audio';
    element.config = authored;
    element.contentInstanceId = 'a11y-document';
    element.widgetId = 'a11y-audio';
    window.__webnubs.mount.append(element);
    await element.updateComplete;
  }, config);
  await expect(page.locator('#audio')).toBeAttached();
}

/** Run `script(root, argument)` in the page, where `root` is the widget's shadow root. */
async function read(page, script, argument) {
  const root = await page.evaluateHandle(
    () => window.__webnubs.mount.querySelector('#audio').renderRoot,
  );
  try {
    return await root.evaluate(script, argument);
  } finally {
    await root.dispose();
  }
}

/** Wait until the browser has read the recording's length (six seconds). */
async function ready(page) {
  await expect
    .poll(() => read(page, (root) => root.querySelector('.time')?.textContent.trim() ?? ''))
    .toBe('0:00 of 0:06');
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

test.describe('a recording ready to play', () => {
  test('names the group by its title and every control by what it does', async ({ page }) => {
    await mount(page, configFor());
    await ready(page);
    const rendered = await read(page, (root) => {
      const group = root.querySelector('[part~="audio"]');
      const slider = root.querySelector('input.scrubber');
      return {
        role: group.getAttribute('role'),
        name: root.getElementById(group.getAttribute('aria-labelledby'))?.textContent.trim(),
        play: root.querySelector('button.play').textContent.trim(),
        slider: slider.getAttribute('aria-label'),
        spoken: slider.getAttribute('aria-valuetext'),
        speed: root.querySelector('select.rate').getAttribute('aria-label'),
        transcript: root.querySelector('button.transcript-toggle').textContent.trim(),
        expanded: root.querySelector('button.transcript-toggle').getAttribute('aria-expanded'),
        browserControls: root.querySelector('audio').controls,
      };
    });
    expect(rendered).toEqual({
      role: 'group',
      name: 'Three notes',
      play: 'Play',
      slider: 'Position in recording',
      spoken: '0:00 of 0:06',
      speed: 'Playback speed',
      transcript: 'Show transcript',
      expanded: 'false',
      browserControls: false,
    });
  });

  test('has no violations', async ({ page }) => {
    await mount(page, configFor());
    await ready(page);
    await expectNoViolations(page, 10);
  });

  test('has no violations with the transcript open, and reads it as text that clears the contrast floor', async ({
    page,
  }) => {
    await mount(page, configFor());
    await ready(page);
    await read(page, (root) => root.querySelector('button.transcript-toggle').click());
    await expect
      .poll(() => read(page, (root) => root.querySelector('.transcript').hidden))
      .toBe(false);
    await expectNoViolations(page, 14);

    const colours = await read(page, (root) => {
      const transcript = root.querySelector('.transcript');
      const style = (node) => getComputedStyle(node);
      return {
        background: style(transcript).backgroundColor,
        heading: style(root.querySelector('.transcript-heading')).color,
        text: style(transcript.querySelector('p:not(.transcript-heading)')).color,
        expanded: root.querySelector('button.transcript-toggle').getAttribute('aria-expanded'),
      };
    });
    expect(colours.expanded).toBe('true');
    const background = parseRgb(colours.background);
    expect(contrast(parseRgb(colours.heading), background)).toBeGreaterThanOrEqual(
      TEXT_CONTRAST_FLOOR,
    );
    expect(contrast(parseRgb(colours.text), background)).toBeGreaterThanOrEqual(
      TEXT_CONTRAST_FLOOR,
    );
  });

  test('shows the time in text that clears the contrast floor', async ({ page }) => {
    await mount(page, configFor());
    await ready(page);
    const colours = await read(page, (root) => ({
      time: getComputedStyle(root.querySelector('.time')).color,
      background: getComputedStyle(root.querySelector('.root')).backgroundColor,
    }));
    expect(contrast(parseRgb(colours.time), parseRgb(colours.background))).toBeGreaterThanOrEqual(
      TEXT_CONTRAST_FLOOR,
    );
  });

  test('gives every control a target of at least 44 pixels, and fits a narrow screen', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await mount(page, configFor());
    await ready(page);
    const sizes = await read(page, (root) =>
      ['button.play', 'select.rate', 'button.transcript-toggle'].map((selector) => {
        const box = root.querySelector(selector).getBoundingClientRect();
        return Math.min(box.width, box.height);
      }),
    );
    for (const size of sizes) expect(size).toBeGreaterThanOrEqual(TARGET_FLOOR);
    await expectNoViolations(page, 10);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, 'the page scrolls sideways at 320 pixels').toBeLessThanOrEqual(0);
  });

  test('is operable from the keyboard, in reading order, and the slider speaks its new time', async ({
    page,
    browserName,
  }) => {
    // WebKit follows macOS: Tab alone skips buttons, and Alt+Tab reaches every control.
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
    await mount(page, configFor());
    await ready(page);
    const focused = () => read(page, (root) => root.activeElement?.className.split(' ')[0] ?? null);

    await page.keyboard.press(tab);
    expect(await focused()).toBe('play');
    await page.keyboard.press(tab);
    expect(await focused()).toBe('scrubber');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect
      .poll(() =>
        read(page, (root) => root.querySelector('input.scrubber').getAttribute('aria-valuetext')),
      )
      .toBe('0:02 of 0:06');
    await page.keyboard.press(tab);
    expect(await focused()).toBe('rate');
    await page.keyboard.press(tab);
    expect(await focused()).toBe('transcript-toggle');
    await page.keyboard.press('Enter');
    await expect
      .poll(() => read(page, (root) => root.querySelector('.transcript').hidden))
      .toBe(false);
    expect(await focused()).toBe('transcript-toggle');
  });
});

test.describe('a recording with no transcript', () => {
  test('draws no transcript control, and has no violations', async ({ page }) => {
    await mount(page, configFor({ audio: { src: AUDIO } }));
    await ready(page);
    expect(await read(page, (root) => root.querySelector('button.transcript-toggle'))).toBeNull();
    await expectNoViolations(page, 8);
  });
});

test.describe('a recording that cannot be played', () => {
  test('says so in place of the controls, keeps the title and transcript, with no violations', async ({
    page,
  }) => {
    await mount(page, configFor({ audio: audioAt(MISSING) }));
    await expect
      .poll(() =>
        read(page, (root) => root.querySelector('[part~="unavailable"]')?.textContent.trim()),
      )
      .toBe('The recording could not be played.');
    const rendered = await read(page, (root) => ({
      controls: root.querySelector('.controls'),
      title: root.querySelector('.title').textContent.trim(),
      transcript: root.querySelector('button.transcript-toggle') !== null,
      liveRegions: root.querySelectorAll('[aria-live], [role="alert"], [role="status"]').length,
    }));
    expect(rendered).toEqual({
      controls: null,
      title: 'Three notes',
      transcript: true,
      liveRegions: 0,
    });
    await expectNoViolations(page, 6);

    const colours = await read(page, (root) => {
      const line = getComputedStyle(root.querySelector('[part~="unavailable"]'));
      return { text: line.color, background: line.backgroundColor };
    });
    expect(contrast(parseRgb(colours.text), parseRgb(colours.background))).toBeGreaterThanOrEqual(
      TEXT_CONTRAST_FLOOR,
    );
  });
});
