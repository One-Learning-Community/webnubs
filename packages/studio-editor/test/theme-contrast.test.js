// The contrast warning's arithmetic: WCAG 2.1's contrast ratio between two colours an author
// can type into a colour input (hex) or have from a default (`rgb()`); anything else is
// unknown, and an unknown pair gets no warning rather than a wrong one.
import { describe, expect, it } from 'vitest';

import { contrastRatio } from '../src/theme/contrast.js';

describe('contrastRatio', () => {
  it('is 21 for black on white, either way round', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBe(21);
    expect(contrastRatio('#fff', '#000')).toBe(21);
  });

  it("measures the widgets' default accent on white", () => {
    expect(contrastRatio('#154a9e', '#ffffff')).toBe(8.38);
  });

  it('reads rgb() and rgba() with full opacity', () => {
    expect(contrastRatio('rgb(0 0 0)', 'rgb(255, 255, 255)')).toBe(21);
  });

  it('is null for a colour it cannot know without a page', () => {
    expect(contrastRatio('Canvas', '#fff')).toBeNull();
    expect(contrastRatio('#fff', 'transparent')).toBeNull();
    expect(contrastRatio('rgba(0, 0, 0, 0.5)', '#fff')).toBeNull();
  });
});
