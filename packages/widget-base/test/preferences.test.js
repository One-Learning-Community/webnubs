// The shared preferences stylesheet: the class names a widget puts on its root, and the rules
// those classes switch on. What the rules compute to in a real engine is proven in the widgets'
// browser tests (true-false carries the full set); this file pins the text and the helper.

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import * as main from '../src/index.js';
import { PREFERENCE_CSS, preferenceClasses, preferenceStyleSheet } from '../src/preferences.js';

describe('preferenceClasses', () => {
  it.each([
    [{}, ''],
    [{ reducedMotion: true }, 'reduced-motion'],
    [{ contrast: 'more' }, 'contrast-more'],
    [{ reducedMotion: true, contrast: 'more' }, 'reduced-motion contrast-more'],
    [{ reducedMotion: false, contrast: 'no-preference' }, ''],
  ])('%o gives %j', (element, expected) => {
    expect(preferenceClasses(element)).toBe(expected);
  });

  it.each(['less', 'custom', 'no-preference', 'normal', 'MORE', 1, null, undefined])(
    'contrast %j raises nothing',
    (contrast) => {
      expect(preferenceClasses({ contrast })).toBe('');
    },
  );

  it.each(['true', 1, null])('reducedMotion %j is not true', (reducedMotion) => {
    expect(preferenceClasses({ reducedMotion })).toBe('');
  });
});

/** The declarations inside the first rule whose selector is exactly `selector`. */
function rule(selector) {
  const start = PREFERENCE_CSS.indexOf(`${selector} {`);
  expect(start, `no rule for ${selector}`).toBeGreaterThanOrEqual(0);
  const body = PREFERENCE_CSS.slice(
    PREFERENCE_CSS.indexOf('{', start) + 1,
    PREFERENCE_CSS.indexOf('}', start),
  );
  return Object.fromEntries(
    body
      .split(';')
      .map((line) => line.replace(/\/\*[\s\S]*?\*\//g, '').trim())
      .filter(Boolean)
      .map((line) => {
        const colon = line.indexOf(':');
        return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
      }),
  );
}

describe('PREFERENCE_CSS', () => {
  it('captures the theme on the host, with black on white when there is none', () => {
    const host = rule(':host');
    expect(host['--_wn-pref-fg']).toBe('var(--wn-contrast-more-fg, var(--wn-fg, #000000))');
    expect(host['--_wn-pref-surface']).toBe(
      'var(--wn-contrast-more-surface, var(--wn-surface, #ffffff))',
    );
    expect(host['--_wn-pref-accent']).toBe('var(--wn-contrast-more-accent, var(--wn-accent))');
    expect(host['--_wn-pref-danger']).toBe('var(--wn-contrast-more-danger, var(--wn-danger))');
    expect(host['--_wn-pref-success']).toBe('var(--wn-contrast-more-success, var(--wn-success))');
  });

  it('raises the root: full-strength text and borders, strong border width', () => {
    const more = rule('.root.contrast-more');
    expect(more['--wn-fg']).toBe('var(--_wn-pref-fg)');
    expect(more['--wn-surface']).toBe('var(--_wn-pref-surface)');
    for (const token of [
      '--wn-fg-muted',
      '--wn-fg-muted-strong',
      '--wn-border',
      '--wn-border-subtle',
    ]) {
      expect(more[token], token).toBe('var(--_wn-pref-fg)');
    }
    expect(more['--wn-accent']).toBe('var(--_wn-pref-accent)');
    expect(more['--wn-danger']).toBe('var(--_wn-pref-danger)');
    expect(more['--wn-success']).toBe('var(--_wn-pref-success)');
    expect(more['--wn-border-width']).toBe('var(--wn-border-width-strong, 2px)');
  });

  it('zeroes both durations under reduced motion', () => {
    const still = rule('.root.reduced-motion');
    expect(still['--wn-motion-duration']).toBe('0ms');
    expect(still['--wn-motion-duration-flip']).toBe('0ms');
  });

  it('never has a root rule refer to the property it sets (a cycle CSS throws away)', () => {
    for (const selector of ['.root.contrast-more', '.root.reduced-motion']) {
      for (const [property, value] of Object.entries(rule(selector))) {
        expect(value, `${selector} ${property}`).not.toContain(`var(${property})`);
        expect(value, `${selector} ${property}`).not.toContain(`var(${property},`);
      }
    }
  });
});

describe('the module', () => {
  it('gives a plain { cssText } where there is no CSSStyleSheet, so a widget still loads and registers', () => {
    // Lit's Node build supplies a stand-in custom element registry, so defining a widget in
    // Node reads its styles; Lit passes any style value through there, and server renderers
    // read `cssText`.
    expect(typeof globalThis.CSSStyleSheet).toBe('undefined');
    const stand = preferenceStyleSheet();
    expect(stand).toEqual({ cssText: PREFERENCE_CSS });
    expect(Object.isFrozen(stand)).toBe(true);
    expect(preferenceStyleSheet()).toBe(stand);
  });

  it('is re-exported from the main entry', () => {
    expect(main.preferenceClasses).toBe(preferenceClasses);
    expect(main.preferenceStyleSheet).toBe(preferenceStyleSheet);
    expect(main.PREFERENCE_CSS).toBe(PREFERENCE_CSS);
  });
});

describe('what the widgets publish about it', () => {
  // A widget's custom-elements.json ships in its package and is what a host or theme author
  // reads. It must not promise the old forced black-on-white.
  const widgets = fileURLToPath(new URL('../../../widgets/', import.meta.url));
  const manifests = readdirSync(widgets, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${widgets}${entry.name}/custom-elements.json`);

  it('finds the manifests (the scan works)', () => {
    expect(manifests.length).toBeGreaterThanOrEqual(9);
  });

  it.each(manifests)('%s does not describe raised contrast as forcing black or white', (path) => {
    const text = readFileSync(path, 'utf8');
    expect(text).not.toMatch(/foreground to black|surface to white|#000000|#ffffff/i);
  });
});
