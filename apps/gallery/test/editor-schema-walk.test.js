import { describe, expect, it } from 'vitest';

import { entryLabel, labelKeyAt } from '../src/editor/schema-walk.js';
import flashcardSchema from '../../../widgets/flashcard/form-schema.json';
import mcqSchema from '../../../widgets/mcq/form-schema.json';

describe('labelKeyAt', () => {
  it('reads a top-level field label', () => {
    expect(labelKeyAt(mcqSchema, '/stem')).toBe('mcq.stem.label');
  });

  it('reads a label inside a repeated item, through a reference', () => {
    expect(labelKeyAt(flashcardSchema, '/cards/1/image/alt')).toMatch(/alt/i);
  });

  it('is null for a pointer the schema has no field at', () => {
    expect(labelKeyAt(mcqSchema, '/nope')).toBeNull();
    expect(labelKeyAt(mcqSchema, '/constructor')).toBeNull();
  });
});

describe('entryLabel', () => {
  const resolve = (/** @type {string} */ key) => `<${key}>`;

  it('is the field label for a top-level field', () => {
    expect(entryLabel(mcqSchema, '/stem', resolve)).toBe('<mcq.stem.label>');
  });

  it('names the item a field sits in, counting from one', () => {
    expect(entryLabel(flashcardSchema, '/cards/1/image', resolve)).toBe(
      '<flashcard.cards.label>, item 2: <flashcard.card.asset.label>',
    );
  });

  it('falls back to the pointer when the schema has no label there', () => {
    expect(entryLabel(mcqSchema, '/nope', resolve)).toBe('/nope');
  });
});
