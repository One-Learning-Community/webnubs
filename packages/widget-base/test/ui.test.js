// The shared stylesheet's text: every token it reads has a fallback equal to the documented
// default, it reads no media feature, it animates only what the motion rule allows, and its
// result colours hold 7:1. What the classes compute to in an engine is `ui-dom.test.js`.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { UI_CSS, UI_TOKEN_DEFAULTS, uiStyleSheet } from '../src/ui.js';

const SOURCE = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), '../src/ui.js'),
  'utf8',
);
const CSS = UI_CSS.replace(/\/\*[\s\S]*?\*\//g, '');

/** WCAG relative luminance of `#rrggbb`. */
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Split on commas outside parentheses: `a, var(--x, 1px), b` is three parts. */
function splitTop(text) {
  const parts = [''];
  let depth = 0;
  for (const ch of text) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) parts.push('');
    else parts[parts.length - 1] += ch;
  }
  return parts;
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('UI_CSS', () => {
  it('gives every token reference a fallback equal to its documented default', () => {
    const refs = [...CSS.matchAll(/var\((--wn-[a-z0-9-]+)\s*(,\s*([^;]*?))?\)(?=[\s;,)])/g)];
    expect(refs.length).toBeGreaterThan(20);
    for (const [, name, , fallback] of refs) {
      expect(fallback, `${name} has no fallback`).toBeTruthy();
      expect(fallback.trim(), name).toBe(UI_TOKEN_DEFAULTS[name]);
    }
    const read = new Set(refs.map(([, name]) => name));
    expect([...read].sort()).toEqual(Object.keys(UI_TOKEN_DEFAULTS).sort());
  });

  it('declares the success colours', () => {
    expect(UI_TOKEN_DEFAULTS['--wn-success']).toBe('#03587c');
    expect(UI_TOKEN_DEFAULTS['--wn-success-tint']).toBe('#edf5f8');
  });

  it('holds 7:1 for result text on the surface and on its own tint', () => {
    const d = UI_TOKEN_DEFAULTS;
    for (const [fg, bg] of [
      [d['--wn-success'], d['--wn-surface']],
      [d['--wn-success'], d['--wn-success-tint']],
      [d['--wn-danger'], d['--wn-surface']],
      [d['--wn-danger'], d['--wn-danger-tint']],
      [d['--wn-fg'], d['--wn-accent-tint']],
      [d['--wn-on-accent'], d['--wn-accent']],
      [d['--wn-accent'], d['--wn-surface']],
    ]) {
      expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(7);
    }
  });

  it('reads no media feature', () => {
    expect(CSS).not.toMatch(/@media/);
  });

  it('transitions only opacity and colours', () => {
    for (const [, value] of CSS.matchAll(/transition(?:-property)?\s*:\s*([^;]+);/g)) {
      for (const part of splitTop(value)) {
        expect(['opacity', 'background-color', 'border-color', 'outline-color']).toContain(
          part.trim().split(/\s+/)[0],
        );
      }
    }
  });

  it('styles classes only: never :host or a bare element', () => {
    for (const [, selector] of CSS.matchAll(/(?:^|})\s*([^{}@]+)\{/g)) {
      for (const part of splitTop(selector)) {
        expect(part.trim(), part).toMatch(/^(\.|:is\(\.|\[dir)/);
      }
    }
  });

  it('gives a plain { cssText } where there is no CSSStyleSheet', () => {
    const sheet = uiStyleSheet();
    expect(sheet.cssText ?? [...sheet.cssRules].map((r) => r.cssText).join('')).toContain('wn-btn');
    expect(uiStyleSheet()).toBe(sheet);
  });

  it('imports nothing', () => {
    expect(SOURCE).not.toMatch(/^\s*import\s/m);
  });
});
