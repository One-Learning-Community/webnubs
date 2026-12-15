// The shared icon set as data: which icons exist, and that each is drawn only from shapes the
// DOM builder and the Lit helper both know how to make. The rendering is asserted in a real
// document by `ui-dom.test.js`.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ICONS, ICON_NAMES } from '../src/icons.js';

const SOURCE = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), '../src/icons.js'),
  'utf8',
);

describe('the icon set', () => {
  it('names exactly the icons the widgets use', () => {
    expect(ICON_NAMES).toEqual([
      'chevron-left',
      'chevron-right',
      'chevron-down',
      'arrow-up',
      'arrow-down',
      'arrow-left',
      'arrow-right',
      'flip',
      'retry',
      'circle-check',
      'circle-x',
      'circle-check-dashed',
      'grip-vertical',
      'check',
    ]);
    expect(Object.keys(ICONS)).toEqual([...ICON_NAMES]);
  });

  it('draws every icon from paths and circles only, with plain path data', () => {
    for (const name of ICON_NAMES) {
      expect(ICONS[name].length, name).toBeGreaterThan(0);
      for (const [shape, attrs] of ICONS[name]) {
        expect(['path', 'circle'], `${name}: ${shape}`).toContain(shape);
        if (shape === 'path') expect(attrs.d).toMatch(/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/);
        else for (const key of ['cx', 'cy', 'r']) expect(typeof attrs[key]).toBe('number');
      }
    }
  });

  it('is frozen, so a widget cannot redraw an icon for every other widget on the page', () => {
    expect(Object.isFrozen(ICONS)).toBe(true);
    expect(Object.isFrozen(ICONS.check)).toBe(true);
    expect(Object.isFrozen(ICON_NAMES)).toBe(true);
  });

  it('imports nothing', () => {
    expect(SOURCE).not.toMatch(/^\s*import\s/m);
  });
});
