import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const themes = readFileSync(new URL('../src/browser/themes.css', import.meta.url), 'utf8');

describe('the shared themes', () => {
  it('apply on any element, so a page can theme one stage and not its own chrome', () => {
    expect(themes).toMatch(/^\[data-theme='dark'\] \{/m);
    expect(themes).not.toMatch(/:root\[data-theme/);
  });
});

/** WCAG contrast of two `#rrggbb` colours. */
function contrast(a, b) {
  const lum = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('the success colour in every theme', () => {
  const blocks = [...themes.matchAll(/\[data-theme='([a-z-]+)'\]\s*\{([^}]*)\}/g)];
  const value = (body, name) => body.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];

  it('is set wherever danger is, with a tint, and holds 7:1 on the surface and its tint', () => {
    const themed = blocks.filter(([, , body]) => value(body, '--wn-danger'));
    expect(themed.length).toBeGreaterThan(0);
    for (const [, name, body] of themed) {
      const success = value(body, '--wn-success');
      const tint = value(body, '--wn-success-tint');
      expect(success, `${name}: --wn-success`).toBeTruthy();
      expect(tint, `${name}: --wn-success-tint`).toBeTruthy();
      expect(contrast(success, value(body, '--wn-surface')), name).toBeGreaterThanOrEqual(7);
      expect(contrast(success, tint), name).toBeGreaterThanOrEqual(7);
      expect(value(body, '--wn-contrast-more-success'), `${name}: raised contrast`).toBeTruthy();
    }
  });
});
