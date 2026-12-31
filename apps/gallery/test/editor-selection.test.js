import { describe, expect, it } from 'vitest';

import { findExample } from '../src/catalog.js';
import { resolveMedia } from '../src/media.js';
import { editorHref, parseEditorSelection, startingConfig } from '../src/editor/selection.js';

const PAGE = 'https://one-learning-community.github.io/webnubs/gallery/editor.html';

describe('parseEditorSelection', () => {
  it('round-trips through editorHref', () => {
    const href = editorHref(PAGE, { widget: 'flashcard', from: 'flashcard/part-way' });
    expect(parseEditorSelection(href)).toEqual({
      widget: 'flashcard',
      from: 'flashcard/part-way',
      corrected: false,
    });
  });

  it('round-trips Blank', () => {
    const href = editorHref(PAGE, { widget: 'rating', from: 'blank' });
    expect(parseEditorSelection(href)).toEqual({
      widget: 'rating',
      from: 'blank',
      corrected: false,
    });
  });

  it('opens mcq, Blank, with no address and nothing to correct', () => {
    expect(parseEditorSelection(PAGE)).toEqual({ widget: 'mcq', from: 'blank', corrected: false });
  });

  it('turns an unknown widget into mcq, corrected', () => {
    expect(parseEditorSelection(`${PAGE}?widget=nope&from=blank`)).toEqual({
      widget: 'mcq',
      from: 'blank',
      corrected: true,
    });
  });

  it('turns the container into mcq, corrected', () => {
    const parsed = parseEditorSelection(`${PAGE}?widget=container&from=container/fresh`);
    expect(parsed.widget).toBe('mcq');
    expect(parsed.corrected).toBe(true);
  });

  it("turns another widget's example into Blank, corrected", () => {
    expect(parseEditorSelection(`${PAGE}?widget=mcq&from=rating/fresh`)).toEqual({
      widget: 'mcq',
      from: 'blank',
      corrected: true,
    });
  });

  it('drops everything else from the address', () => {
    const href = editorHref(`${PAGE}?theme=dark#x`, { widget: 'mcq', from: 'mcq/fresh' });
    expect(new URL(href).search).toBe('?widget=mcq&from=mcq%2Ffresh');
    expect(new URL(href).hash).toBe('');
  });
});

describe('startingConfig', () => {
  it('is empty for Blank', () => {
    expect(startingConfig('mcq', 'blank', PAGE)).toEqual({});
  });

  it("is the example's config, with images resolved against the page", () => {
    const example = /** @type {any} */ (findExample('flashcard/fresh'));
    const config = startingConfig('flashcard', 'flashcard/fresh', PAGE);
    expect(config).toEqual(resolveMedia(example.config, PAGE));
    expect(config.cards[1].image.src).toBe(
      'https://one-learning-community.github.io/webnubs/gallery/media/request-journey.svg',
    );
  });

  it('is a copy, so editing it leaves the catalog alone', () => {
    const config = startingConfig('mcq', 'mcq/fresh', PAGE);
    config.options.push({ id: 'x' });
    expect(startingConfig('mcq', 'mcq/fresh', PAGE).options).not.toContainEqual({ id: 'x' });
  });
});
