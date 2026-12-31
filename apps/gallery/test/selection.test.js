import { describe, expect, it } from 'vitest';

import { FIRST_EXAMPLE_ID } from '../src/catalog.js';
import { THEMES, parseSelection, selectionHref } from '../src/selection.js';

const PAGE = 'https://one-learning-community.github.io/webnubs/gallery/';

describe('parseSelection', () => {
  it('lands on the first example in the default theme when the address names nothing', () => {
    expect(parseSelection(PAGE)).toEqual({
      exampleId: FIRST_EXAMPLE_ID,
      theme: 'default',
      embed: false,
      corrected: false,
    });
  });

  it('reads a valid example and theme from a sub-path address', () => {
    expect(parseSelection(`${PAGE}?example=rating/rated&theme=dark`)).toEqual({
      exampleId: 'rating/rated',
      theme: 'dark',
      embed: false,
      corrected: false,
    });
  });

  it('falls back on anything it does not know, and says so', () => {
    expect(parseSelection(`${PAGE}?example=nope&theme=neon`)).toEqual({
      exampleId: FIRST_EXAMPLE_ID,
      theme: 'default',
      embed: false,
      corrected: true,
    });
    expect(parseSelection(`${PAGE}?theme=dark&example=`).corrected).toBe(true);
  });

  it('asks for the example alone only when embed is 1', () => {
    expect(parseSelection(`${PAGE}?example=mcq/fresh&embed=1`).embed).toBe(true);
    expect(parseSelection(`${PAGE}?example=mcq/fresh&embed=0`).embed).toBe(false);
    expect(parseSelection(`${PAGE}?example=mcq/fresh`).embed).toBe(false);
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
    expect(new URL(href).pathname).toBe('/webnubs/gallery/');
    expect(parseSelection(href)).toEqual({
      exampleId: 'flashcard/part-way',
      theme: 'dark',
      embed: false,
      corrected: false,
    });
  });

  it('keeps the embed view when asked to', () => {
    const href = selectionHref(PAGE, { exampleId: 'mcq/fresh', theme: 'default', embed: true });
    expect(parseSelection(href).embed).toBe(true);
  });

  it('leaves the default theme out of the address', () => {
    expect(selectionHref(PAGE, { exampleId: 'mcq/fresh', theme: 'default' })).toBe(
      `${PAGE}?example=mcq%2Ffresh`,
    );
  });
});
