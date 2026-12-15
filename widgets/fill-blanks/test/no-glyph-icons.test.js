// The widget polish (2026-12-14) replaced the text-character icons with widget-base's shared
// icons; none may come back as CSS content.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('the stylesheet draws no icon as a text character', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  for (const glyph of ['✓', '✗', '⠿', '▾']) expect(css).not.toContain(`'${glyph}`);
});
