import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const themes = readFileSync(new URL('../src/browser/themes.css', import.meta.url), 'utf8');

describe('the shared themes', () => {
  it('apply on any element, so a page can theme one stage and not its own chrome', () => {
    expect(themes).toMatch(/^\[data-theme='dark'\] \{/m);
    expect(themes).not.toMatch(/:root\[data-theme/);
  });
});
