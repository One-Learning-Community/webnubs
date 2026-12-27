import { describe, expect, it } from 'vitest';

import { findExample } from '../src/catalog.js';
import { editorStatus } from '../src/editor/status.js';
import { editorMetadata } from '../src/editor/document.js';
import { startingConfig } from '../src/editor/selection.js';
import mcqSchema from '../../../widgets/mcq/form-schema.json';
import flashcardSchema from '../../../widgets/flashcard/form-schema.json';
import trueFalseSchema from '../../../widgets/true-false/form-schema.json';

const PAGE = 'https://one-learning-community.github.io/webnubs/editor.html';

describe('editorStatus', () => {
  it('lists the missing required fields of a blank mcq, and is not valid', () => {
    const status = editorStatus({}, mcqSchema, {});
    expect(status.missing.map((entry) => entry.pointer)).toEqual([
      '/stem',
      '/options',
    ]);
    expect(status.missing[0].labelKey).toBe('mcq.stem.label');
    expect(status.invalid).toEqual([]);
    expect(status.valid).toBe(false);
  });

  it('is valid for the fresh mcq example', () => {
    const example = /** @type {any} */ (findExample('mcq/fresh'));
    const status = editorStatus(example.config, mcqSchema, {});
    expect(status).toEqual({ missing: [], invalid: [], valid: true });
  });

  it('is valid for the fresh flashcard example with its asset records', () => {
    const config = startingConfig('flashcard', 'flashcard/fresh', PAGE);
    expect(editorStatus(config, flashcardSchema, editorMetadata(config, PAGE)).valid).toBe(true);
  });

  it('lists an image with no description once, under one heading', () => {
    const config = startingConfig('flashcard', 'flashcard/fresh', PAGE);
    delete config.cards[1].image.alt;
    const status = editorStatus(config, flashcardSchema, editorMetadata(config, PAGE));
    const pointers = [...status.missing, ...status.invalid].map((entry) => entry.pointer);
    expect(pointers.filter((pointer) => pointer === '/cards/1/image/alt')).toHaveLength(1);
    expect(status.valid).toBe(false);
  });

  it('reports only the leaf, not the wrappers the validator cascades through', () => {
    const config = startingConfig('flashcard', 'flashcard/fresh', PAGE);
    delete config.cards[1].image.alt;
    const status = editorStatus(config, flashcardSchema, editorMetadata(config, PAGE));
    // The description is a required member of the image (FORM-064), so it is a missing value
    // like any other, and the image and the card around it are not listed for it.
    expect(status.missing.map((entry) => entry.pointer)).toEqual(['/cards/1/image/alt']);
    expect(status.invalid).toEqual([]);
  });

  // mcq's question has no minimum length, so an empty one is valid content. True or
  // false's statement has one, and is the field the browser test clears.
  it('lists a cleared statement under invalid, with a message', () => {
    const config = {
      .../** @type {any} */ (findExample('true-false/fresh')).config,
      statement: '',
    };
    const status = editorStatus(config, trueFalseSchema, {});
    expect(status.missing).toEqual([]);
    expect(status.invalid.map((entry) => entry.pointer)).toEqual(['/statement']);
    expect(status.invalid[0].message).toMatch(/\S/);
  });

  it('lists an image with no attribution record under invalid', () => {
    const config = startingConfig('flashcard', 'flashcard/fresh', PAGE);
    const status = editorStatus(config, flashcardSchema, {});
    expect(status.invalid.map((entry) => entry.pointer)).toEqual(['/cards/1/image/src']);
  });
});

describe('editorStatus with the envelope', () => {
  it('is not valid when the envelope fails its structure check, though the config is fine', () => {
    const example = /** @type {any} */ (findExample('mcq/fresh'));
    const entry = { widgetId: 'mcq', config: example.config };
    const envelope = { schemaVersion: 1, widgets: [entry, entry] };
    const status = editorStatus(example.config, mcqSchema, {}, envelope);
    expect(status.valid).toBe(false);
    expect(status.invalid).toEqual([
      expect.objectContaining({ pointer: '/widgets/1/widgetId', envelope: true }),
    ]);
  });

  it('is valid with a well-formed envelope', () => {
    const example = /** @type {any} */ (findExample('mcq/fresh'));
    const envelope = { schemaVersion: 1, widgets: [{ widgetId: 'mcq', config: example.config }] };
    expect(editorStatus(example.config, mcqSchema, {}, envelope).valid).toBe(true);
  });
});

describe('editorStatus and a rule about a whole list', () => {
  it('names the list when no mcq option is marked correct, not each option', () => {
    const fresh = /** @type {any} */ (findExample('mcq/fresh')).config;
    const config = {
      ...fresh,
      options: fresh.options.map((/** @type {any} */ option) => ({ ...option, correct: false })),
    };
    const status = editorStatus(config, mcqSchema, {});
    expect(status.invalid.map((entry) => entry.pointer)).toEqual(['/options']);
  });
});

describe('editorStatus and a value required once its asset is there', () => {
  it('lists the description of an image as missing, and nothing for a card with no image', () => {
    const config = startingConfig('flashcard', 'flashcard/fresh', PAGE);
    delete config.cards[1].image.alt;
    const status = editorStatus(config, flashcardSchema, editorMetadata(config, PAGE));
    expect(status.missing).toEqual([
      expect.objectContaining({ pointer: '/cards/1/image/alt' }),
    ]);

    // A card with no image has no description to miss.
    delete config.cards[1].image;
    expect(editorStatus(config, flashcardSchema, editorMetadata(config, PAGE)).valid).toBe(true);
  });
});

describe('editorStatus and an emptied text', () => {
  it('marks a text emptied below its minimum as a missing value', () => {
    const config = startingConfig('flashcard', 'flashcard/fresh', PAGE);
    config.cards[1].image.alt = '';
    const status = editorStatus(config, flashcardSchema, editorMetadata(config, PAGE));
    expect(status.invalid).toEqual([
      expect.objectContaining({ pointer: '/cards/1/image/alt', required: true }),
    ]);
  });
});
