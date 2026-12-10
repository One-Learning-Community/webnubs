import { describe, expect, it } from 'vitest';

import { FIRST_EXAMPLE_ID } from '../src/catalog.js';
import { THEMES, parseSelection, selectionHref } from '../src/selection.js';

const PAGE = 'https://one-learning-community.github.io/webnubs/';

describe('parseSelection', () => {
  it('lands on the first example in the default theme when the address names nothing', () => {
    expect(parseSelection(PAGE)).toEqual({
      exampleId: FIRST_EXAMPLE_ID,
      theme: 'default',
      corrected: false,
    });
  });

  it('reads a valid example and theme from a sub-path address', () => {
    expect(parseSelection(`${PAGE}?example=rating/rated&theme=dark`)).toEqual({
      exampleId: 'rating/rated',
      theme: 'dark',
      corrected: false,
    });
  });

  it('falls back on anything it does not know, and says so', () => {
    expect(parseSelection(`${PAGE}?example=nope&theme=neon`)).toEqual({
      exampleId: FIRST_EXAMPLE_ID,
      theme: 'default',
      corrected: true,
    });
    expect(parseSelection(`${PAGE}?theme=dark&example=`).corrected).toBe(true);
  });

  it('offers exactly the two themes', () => {
    expect(THEMES).toEqual(['default', 'dark']);
  });
});

describe('selectionHref', () => {
  it('round-trips through parseSelection, keeping the path', () => {
    const href = selectionHref(`${PAGE}?example=mcq/fresh`, {
      exampleId: 'flashcard/part-way',
      theme: 'dark',
    });
    expect(new URL(href).pathname).toBe('/webnubs/');
    expect(parseSelection(href)).toEqual({
      exampleId: 'flashcard/part-way',
      theme: 'dark',
      corrected: false,
    });
  });

  it('leaves the default theme out of the address', () => {
    expect(selectionHref(PAGE, { exampleId: 'mcq/fresh', theme: 'default' })).toBe(
      `${PAGE}?example=mcq%2Ffresh`,
    );
  });
});
